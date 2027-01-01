"""Traffic presentation and offline disclosure with fictional road data.

No real provider calls: an isolated local fixture uses a synthetic snapshot.
"""
from datetime import datetime, timezone
from unittest.mock import patch
import os
from scripts.check_product_ui import settings_toggle, fixture_server, PNG


def check():
    from playwright.sync_api import sync_playwright
    from src.simulation import traffic
    from src.serving import v2_api

    def snapshot(graph):
        return {"source":"tomtom","sampled_at":datetime.now(timezone.utc).isoformat(),
                "attempted":1,"readings":[{"shape":[graph["coords"][0].tolist(),graph["coords"][1].tolist()],
                    "confidence":.99,"multiplier":2.,"closed":False}]}

    with fixture_server() as address, sync_playwright() as p:
        opts={"headless":True}
        if executable:=os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            opts.update(executable_path=executable,args=["--no-sandbox"])
        browser=p.chromium.launch(**opts)
        context=browser.new_context(viewport={"width":1366,"height":768},reduced_motion="reduce")
        page=context.new_page()
        errors=[]
        requests=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.on("request",lambda r:requests.append(r.url) if r.method=="POST" and r.url.endswith("/event") else None)
        page.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))

        def start(url):
            page.goto(url)
            page.wait_for_function("!document.querySelector('#run').disabled")
            page.locator("#offline-map").click()
            page.locator("#vehicles").fill("1")
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            page.locator("#dynamic-start").click()
            page.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled")
            if not page.locator("#dynamic-traffic").get_attribute("open"):
                page.locator("#dynamic-traffic > summary").click()

        def wait_state(text):
            page.wait_for_function("s=>document.querySelector('#dynamic-traffic-state').textContent===s",arg=text)

        try:
            start(address+"/?traffic_test=1&workspace=classic")
            wait_state("Static estimates")
            assert page.locator("#dynamic-auto").is_disabled()
            assert "Static road estimates" in page.locator("#dynamic-live-info").inner_text()
            assert "not configured" in page.locator("#dynamic-live-info").inner_text()
            page.locator("#dynamic-test-traffic > summary").click()
            page.locator("#dynamic-pick-traffic").click()
            assert page.locator("#dynamic-pick-traffic").get_attribute("aria-pressed")=="true"
            page.wait_for_timeout(250)
            position=page.evaluate("DispatchMap.projectPoint(30.05,31.245)")
            page.locator("#map").click(position=position)
            page.wait_for_function("!document.querySelector('#dynamic-apply-traffic').disabled")
            assert page.locator("#dynamic-pick-traffic").inner_text()=="Change congestion area"
            with page.expect_response(lambda r:r.url.endswith("/event") and r.request.method=="POST") as applied:
                page.locator("#dynamic-apply-traffic").click()
            assert applied.value.json()["traffic"]["source"]=="simulated"
            wait_state("Test congestion")
            assert "Test congestion active" in page.locator("#dynamic-live-info").inner_text()
            assert "Simulated congestion" in page.locator("#map-data-scope").inner_text()

            # An offline user can still inspect the reason; no mutation can be sent.
            page.locator("#dynamic-traffic > summary").click()
            context.set_offline(True)
            wait_state("Paused")
            page.locator("#dynamic-traffic > summary").click()
            assert "paused" in page.locator("#dynamic-live-info").inner_text()
            assert all(page.locator("#"+id).is_disabled() for id in (
                "dynamic-auto","dynamic-pick-traffic","dynamic-radius","dynamic-slowdown",
                "dynamic-apply-traffic","dynamic-clear-traffic"))
            before=len(requests)
            settings_toggle(page, "#language")
            wait_state("متوقف مؤقتًا")
            assert "تحديثات المرور المباشرة" in page.locator("#dynamic-live-info").inner_text()
            page.set_viewport_size({"width":320,"height":740})
            assert page.evaluate("document.documentElement.scrollWidth===innerWidth")
            settings_toggle(page, "#language")
            assert len(requests)==before
            context.set_offline(False)
            wait_state("Test congestion")
            page.wait_for_function("!document.querySelector('#dynamic-clear-traffic').disabled")
            with page.expect_response(lambda r:r.url.endswith("/event") and r.request.method=="POST") as cleared:
                page.locator("#dynamic-clear-traffic").click()
            assert cleared.value.json()["traffic"]["source"]=="static"
            wait_state("Static estimates")
            page.on("dialog",lambda d:d.accept())
            page.locator("#dynamic-end").click()
            page.locator("#action-confirm-submit").click()
            page.wait_for_function("document.querySelector('#dynamic-controls').hidden")
            # Real local API, but its only traffic source is this mocked snapshot.
            page.set_viewport_size({"width":1366,"height":768})
            with patch.dict(os.environ,{"OPTIMILE_TOMTOM_KEY":"MOCK-NOT-A-REAL-KEY"}), patch.object(traffic,"fetch_tomtom",side_effect=snapshot) as mocked:
                start(address+"/?workspace=classic")
                wait_state("Sampled live traffic")
                assert mocked.call_count==1
                assert page.locator("#dynamic-auto").is_checked()
                assert "Last update" in page.locator("#dynamic-live-info").inner_text()
                assert page.locator("#dynamic-test-traffic").is_hidden()
                # Browser clock alone expires the displayed snapshot without
                # changing backend clock or contacting any provider.
                page.clock.install(time=datetime.now(timezone.utc))
                page.clock.fast_forward(901000)
                wait_state("Previous traffic estimate")
                assert "Previous traffic estimate" in page.locator("#map-data-scope").inner_text()
                # Exhaust only the fictional local budget. The previous
                # snapshot remains visible but must not advertise fresh updates.
                with patch.object(v2_api.LIVE_TRAFFIC_CACHE,"cap",0):
                    page.locator("#dynamic-refresh").click()
                    wait_state("Refresh limit reached")
                    assert page.locator("#dynamic-live").is_disabled()
                    page.wait_for_function("!document.querySelector('#dynamic-auto').disabled")
                    assert "Refresh limit reached" in page.locator("#dynamic-live-info").inner_text()
                    assert "Automatic traffic updates paused." in page.locator("#dynamic-live-info").inner_text()
                # Disable the live mode and confirm the existing API clears it.
                with page.expect_response(lambda r:r.url.endswith("/event") and r.request.method=="POST") as stopped:
                    page.locator("#dynamic-auto").uncheck()
                assert stopped.value.json()["traffic"]["source"]=="static"
                wait_state("Static estimates")
                assert mocked.call_count==1
            assert not errors,errors
            print("PASS: static, simulated, offline-readable, translated, sampled and expired traffic states; exact stop/switch-off, no real provider.")
        finally:
            browser.close()


def check_planner_refresh():
    """The auto-refresh must update estimates without resetting a review."""
    import csv
    import json
    from pathlib import Path
    from playwright.sync_api import sync_playwright
    from src.simulation import traffic
    from src.serving import v2_api

    stamp=[1000000]
    cache=traffic.LiveTrafficCache(clock=lambda:stamp[0])
    def snapshot(graph):
        return {"source":"tomtom","sampled_at":datetime.now(timezone.utc).isoformat(),
                "attempted":1,"readings":[{"shape":[graph["coords"][0].tolist(),graph["coords"][1].tolist()],
                    "confidence":.95,"multiplier":1.4,"closed":False}]}
    with fixture_server() as address, sync_playwright() as p, \
         patch.dict(os.environ,{"OPTIMILE_TOMTOM_KEY":"MOCK-NOT-A-REAL-KEY"}), \
         patch.object(traffic,"fetch_tomtom",side_effect=snapshot) as mocked, \
         patch.object(v2_api,"LIVE_TRAFFIC_CACHE",cache):
        opts={"headless":True}
        if executable:=os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            opts.update(executable_path=executable,args=["--no-sandbox"])
        browser=p.chromium.launch(**opts)
        page=browser.new_page(viewport={"width":1366,"height":768},reduced_motion="reduce",accept_downloads=True)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))
        try:
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("!document.querySelector('#run').disabled")
            page.locator("#offline-map").click()
            page.locator("#vehicles").fill("6")
            page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill("1")
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            assert mocked.call_count==1
            page.locator("#vehicle-filter").select_option("Vehicle 1")
            row=page.locator("#stops-table tr").first
            selected=row.get_attribute("data-stop")
            page.locator("#stop-filter").fill(selected)
            # Downloads explicitly say all, so they must contain the full fleet
            # and not silently export the one currently visible row.
            assert page.locator("#download-csv").inner_text()=="Export all CSV"
            with page.expect_download() as csv_download:
                page.locator("#download-csv").click()
            with open(csv_download.value.path(),encoding="utf-8",newline="") as stream:
                rows=list(csv.DictReader(stream))
            assert len(rows)==2 and {r["vehicle"] for r in rows}=={"Vehicle 1","Vehicle 2"}
            assert selected in {r["stop_id"] for r in rows}
            with page.expect_download() as json_download:
                page.locator("#download").click()
            data=json.loads(Path(json_download.value.path()).read_text())
            assert {r["vehicle"] for r in data["routes"]}=={"Vehicle 1","Vehicle 2"}
            assert len([s for s in data["stops"] if not s.get("depot")])==2
            assert "dynamic_seed" not in data and "driver_token" not in data
            page.locator(".leaflet-control-zoom-in").click()
            page.wait_for_timeout(250)
            row.focus()
            position=page.evaluate("DispatchMap.projectPoint(30.05,31.245)")
            # Advance only isolated fake provider time, then invoke the
            # production timer's normal refresh path; no external request.
            stamp[0]+=601
            page.evaluate("plannerDueAt=Date.now()-1")
            with page.expect_response(lambda r:r.url.endswith("/api/v2/plan") and r.request.method=="POST",timeout=30000):
                page.evaluate("plannerTrafficTick()")
            page.wait_for_function("document.querySelector('#notice').textContent==='Live travel estimates refreshed.'")
            assert page.locator("#vehicle-filter").input_value()=="Vehicle 1"
            assert page.locator("#stop-filter").input_value()==selected
            assert page.locator("#map-wrap").get_attribute("data-vehicle-filter")=="Vehicle 1"
            assert page.locator("#metric-stops").inner_text()=="1"
            assert row.evaluate("e=>e===document.activeElement")
            assert page.evaluate("DispatchMap.projectPoint(30.05,31.245)")==position
            assert mocked.call_count==2
            assert not errors,errors
            print("PASS: refresh preserves vehicle, search, keyboard focus and map view; filtered export contains both vehicles.")
        finally:
            browser.close()


if __name__=="__main__":
    check()
    check_planner_refresh()
