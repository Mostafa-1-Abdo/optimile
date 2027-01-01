"""Driver capability isolation, consent, revocation and dispatch synchronization."""
import importlib.util
import os
import unittest
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from src.localization.schema import TravelMatrix
from src.serving.dynamic_api import register_dynamic_routes
from src.simulation.dynamic import dispatch_seed
from test_dynamic_dispatch import graph_fixture, fixture_manifest


@unittest.skipUnless(importlib.util.find_spec("ortools") is not None, "OR-Tools required")
class FleetTrackingTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.key = Path(self.temp.name) / "key"
        self.graph = graph_fixture()
        m = fixture_manifest()
        self.seed = dispatch_seed(m, [3000, 3000], [
            ("Vehicle 1", [m.depot.node_id, "a"], "#258acc"),
            ("Vehicle 2", [m.depot.node_id, "b"], "#8a44dd"),
        ], False)
        self.env = patch.dict(os.environ, {"OPTIMILE_TOMTOM_KEY":"",
            "OPTIMILE_PUBLIC_DEMO":"1", "OPTIMILE_FLEET_GPS_SHARING":"1"})
        patchers = [
            self.env,
            patch("src.simulation.dynamic._artifact", return_value={}),
            patch("src.simulation.dynamic.predict_travel_matrix", side_effect=lambda man, base, p:
                TravelMatrix(man.node_ids, base.values, "model_prediction", "fixture")),
            patch("src.simulation.dynamic.predict_service", side_effect=lambda man, p:
                replace(man, stops=tuple(replace(s, planned_service_seconds=60) for s in man.stops))),
        ]
        for p in patchers:
            p.start()
            self.addCleanup(p.stop)
        self.client = self.make_client()
        response = self.client.post("/api/v2/dynamic/start", json={"seed":self.seed})
        self.assertEqual(response.status_code, 200, response.text)
        self.started = response.json()
        self.base = "/api/v2/dynamic/" + self.started["session_id"]

    def make_client(self):
        app = FastAPI()
        register_dynamic_routes(app, lambda:None, lambda:self.graph,
                                checkpoint_key_path=lambda:self.key)
        client = TestClient(app)
        self.addCleanup(client.close)
        return client

    def invite(self, vehicle="Vehicle 1"):
        response = self.client.post(self.base+"/drivers/invite",json={"vehicle":vehicle})
        self.assertEqual(response.status_code,200,response.text)
        self.assertEqual(response.headers.get("Cache-Control"),"no-store")
        self.assertEqual(response.json()["vehicle"],vehicle)
        return {"Authorization":"Bearer "+response.json()["token"]}

    def test_driver_views_are_scoped_and_completion_is_revision_checked(self):
        one=self.invite()
        two=self.invite("Vehicle 2")
        self.assertEqual(self.client.get("/api/v2/driver").status_code,401)
        response=self.client.get("/api/v2/driver",headers=one)
        self.assertEqual(response.status_code,200,response.text)
        self.assertEqual(response.headers.get("Cache-Control"),"no-store")
        a=response.json()
        b=self.client.get("/api/v2/driver",headers=two).json()
        self.assertEqual([r["stop_id"] for r in a["schedule"]],["a"])
        self.assertEqual([r["stop_id"] for r in b["schedule"]],["b"])
        self.assertNotIn("checkpoint",a);self.assertNotIn("session_id",a)
        self.assertNotIn("fleet",a)
        self.assertNotIn("Vehicle 2",response.text)
        self.assertEqual(self.client.get("/api/v2/dynamic/"+one["Authorization"][7:]).status_code,404)
        wrong=self.client.post("/api/v2/driver/complete",headers=one,
                               json={"revision":a["revision"],"stop_id":"b"})
        self.assertEqual(wrong.status_code,409)
        result=self.client.post("/api/v2/driver/complete",headers=one,
                                json={"revision":a["revision"],"stop_id":"a"})
        self.assertEqual(result.status_code,200,result.text)
        self.assertEqual(result.json()["pending"],0)
        self.assertEqual(self.client.get(self.base).json()["metrics"]["pending"],1)
        self.assertEqual(self.client.post("/api/v2/driver/complete",headers=one,
                                         json={"revision":a["revision"],"stop_id":"a"}).status_code,409)
        self.assertEqual(self.client.get("/api/v2/driver",headers=two).json()["pending"],1)
        self.assertEqual(self.client.get(self.base+"/drivers").json()["revision"],1)

    def test_fictional_tracking_consent_rate_limit_expiry_and_revoke(self):
        with patch("src.serving.fleet_tracking.monotonic",return_value=1000) as clock:
            one=self.invite()
            self.assertEqual(self.client.post("/api/v2/driver/simulate-position",headers=one).status_code,403)
            real=self.client.post("/api/v2/driver/sharing",headers=one,json={"mode":"gps"})
            self.assertEqual(real.status_code,403)
            start=self.client.post("/api/v2/driver/sharing",headers=one,json={"mode":"simulation"})
            self.assertEqual(start.status_code,200,start.text)
            update=self.client.post("/api/v2/driver/simulate-position",headers=one)
            self.assertEqual(update.status_code,200,update.text)
            self.assertEqual(update.json()["position"]["source"],"simulation")
            fleet=self.client.get(self.base+"/drivers").json()
            self.assertEqual(fleet["vehicles"][0]["position"]["source"],"simulation")
            self.assertIsNone(fleet["vehicles"][1]["position"])
            self.assertTrue(fleet["vehicles"][0]["online"])
            self.assertEqual(self.client.post("/api/v2/driver/simulate-position",headers=one).status_code,429)
            clock.return_value=1062
            fleet=self.client.get(self.base+"/drivers").json()
            self.assertIsNone(fleet["vehicles"][0]["position"])
            self.assertEqual(fleet["vehicles"][0]["sharing_mode"],"off")
            again=self.invite()
            self.assertEqual(self.client.get("/api/v2/driver",headers=one).status_code,401)
            self.assertEqual(self.client.get("/api/v2/driver",headers=again).status_code,200)
            res=self.client.delete(self.base+"/drivers/Vehicle%201")
            self.assertEqual(res.status_code,200)
            self.assertEqual(self.client.get("/api/v2/driver",headers=again).status_code,401)

    def test_explicit_private_gps_sharing_clears_on_stop_and_outside_coverage(self):
        with patch.dict(os.environ,{"OPTIMILE_PUBLIC_DEMO":"0","OPTIMILE_FLEET_GPS_SHARING":"1"}), \
             patch("src.serving.fleet_tracking.monotonic",return_value=1000) as clock:
            one=self.invite()
            fix={"lat":30.05,"lng":31.245,"accuracy_m":4,"fix_age_seconds":0}
            self.assertTrue(self.client.get("/api/v2/driver",headers=one).json()["gps_allowed"])
            self.assertEqual(self.client.post("/api/v2/driver/position",headers=one,json=fix).status_code,403)
            permission=self.client.post("/api/v2/driver/sharing",headers=one,json={"mode":"gps"})
            self.assertEqual(permission.status_code,200)
            response=self.client.post("/api/v2/driver/position",headers=one,json=fix)
            self.assertEqual(response.status_code,200,response.text)
            self.assertEqual(response.json()["position"]["source"],"gps")
            self.assertEqual(self.client.get(self.base+"/drivers").json()["vehicles"][0]["position"]["lat"],30.05)
            self.assertEqual(self.client.post("/api/v2/driver/position",headers=one,json={**fix,"accuracy_m":101}).status_code,422)
            clock.return_value=1004
            self.assertEqual(self.client.post("/api/v2/driver/position",headers=one,json={**fix,"lat":0}).status_code,422)
            self.assertIsNone(self.client.get(self.base+"/drivers").json()["vehicles"][0]["position"])
            clock.return_value=1008
            self.assertEqual(self.client.post("/api/v2/driver/position",headers=one,json=fix).status_code,200)
            self.client.post("/api/v2/driver/sharing",headers=one,json={"mode":"off"})
            self.assertIsNone(self.client.get(self.base+"/drivers").json()["vehicles"][0]["position"])
            self.assertEqual(self.client.post("/api/v2/driver/position",headers=one,json=fix).status_code,403)

    def test_checkpoint_does_not_restore_driver_tokens_or_locations(self):
        one=self.invite()
        self.client.post("/api/v2/driver/sharing",headers=one,json={"mode":"simulation"})
        self.client.post("/api/v2/driver/simulate-position",headers=one)
        current=self.client.get(self.base).json()
        self.assertNotIn("driver_links",current)
        self.assertNotIn("position",current)
        another=self.make_client()
        recovered=another.post("/api/v2/dynamic/resume",json={"checkpoint":current["checkpoint"]})
        self.assertEqual(recovered.status_code,200,recovered.text)
        self.assertEqual(another.get("/api/v2/driver",headers=one).status_code,401)
        self.assertFalse(another.get(self.base+"/drivers").json()["vehicles"][0]["invited"])
        self.client.delete(self.base)
        self.assertEqual(self.client.get("/api/v2/driver",headers=one).status_code,401)

    def test_driver_metrics_and_replan_are_scoped_and_private(self):
        one=self.invite()
        two=self.invite("Vehicle 2")
        before=self.client.get("/api/v2/driver",headers=one).json()
        other=self.client.get("/api/v2/driver",headers=two).json()
        self.assertEqual(before["metrics"]["remaining_drive_seconds"],sum(r["drive_seconds"] for r in before["schedule"]))
        self.assertEqual(before["metrics"]["remaining_service_seconds"],sum(r["service_seconds"] for r in before["schedule"]))
        self.assertEqual(len(before["stop_path_indices"]),before["pending"])
        self.assertFalse(before["replan_allowed"])
        fix={"revision":before["revision"],"lat":30.05,"lng":31.245,"accuracy_m":4,"fix_age_seconds":1,"elapsed_seconds":30}
        self.assertEqual(self.client.post("/api/v2/driver/replan",headers=one,json=fix).status_code,403)
        with patch.dict(os.environ,{"OPTIMILE_PUBLIC_DEMO":"0"}):
            denied=self.client.post("/api/v2/driver/replan",headers=one,json={**fix,"vehicle":"Vehicle 2"})
            self.assertEqual(denied.status_code,422)
            result=self.client.post("/api/v2/driver/replan",headers=one,json=fix)
            self.assertEqual(result.status_code,200,result.text)
            updated=result.json()
            self.assertEqual(updated["pending"],before["pending"])
            self.assertEqual(updated["completed"],before["completed"])
            self.assertEqual(updated["origin"],{"lat":30.05,"lng":31.245})
            self.assertIsNone(updated["position"])
            self.assertEqual(updated["revision"],before["revision"]+1)
            after=self.client.get("/api/v2/driver",headers=two).json()
            for field in ("path","schedule","metrics","origin","pending","completed"):
                self.assertEqual(after[field],other[field],field)
            self.assertEqual(self.client.post("/api/v2/driver/replan",headers=one,json=fix).status_code,409)

    def test_driver_entrypoint_prevents_referrer_leaks(self):
        from src.serving.v2_api import app
        with TestClient(app) as client:
            html=client.get("/driver")
            self.assertEqual(html.status_code,200)
            self.assertIn("no-store",html.headers["Cache-Control"])
            self.assertEqual(html.headers["Referrer-Policy"],"no-referrer")
            self.assertIn("Driver Mode",html.text)
            self.assertIn("/static/v2/driver.js",html.text)


if __name__ == "__main__":
    unittest.main()
