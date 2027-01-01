"""Two-browser Driver Mode acceptance using a tiny synthetic dispatch.

Runs the real driver HTML/JS and API from local loopback; no model downloads,
device GPS, external maps, live traffic, or production data are used.
"""
from __future__ import annotations
from scripts.check_product_ui import settings_toggle

import base64
import json
import os
import socket
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from time import sleep
from unittest.mock import patch
from urllib.request import Request, urlopen

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import uvicorn

import sys
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from src.localization.schema import TravelMatrix
from src.serving.dynamic_api import register_dynamic_routes
from src.simulation.dynamic import dispatch_seed
from test_dynamic_dispatch import fixture_manifest, graph_fixture
WEB = ROOT / "src" / "serving" / "v2_web"


def check():
    from playwright.sync_api import sync_playwright
    manifest = fixture_manifest()
    graph=graph_fixture()
    seed=dispatch_seed(manifest,[3000,3000],[
        ("Vehicle 1",[manifest.depot.node_id,"a"],"#258acc"),
        ("Vehicle 2",[manifest.depot.node_id,"b"],"#8a44dd"),
    ],False)
    with TemporaryDirectory() as folder, patch.dict(os.environ,{
        "OPTIMILE_PUBLIC_DEMO":"1","OPTIMILE_FLEET_GPS_SHARING":"0","OPTIMILE_TOMTOM_KEY":""
    }), patch("src.simulation.dynamic._artifact",return_value={}), patch(
        "src.simulation.dynamic.predict_travel_matrix",
        side_effect=lambda m,base,p: TravelMatrix(m.node_ids,base.values,"model_prediction","fixture")
    ), patch("src.simulation.dynamic.predict_service",side_effect=lambda m,p:
        replace(m,stops=tuple(replace(s,planned_service_seconds=60) for s in m.stops))):
        app=FastAPI()
        @app.get("/driver")
        def home():
            return FileResponse(WEB/"driver.html",headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer"})
        @app.get("/brand/logo-{theme}.png")
        def logo(theme:str):
            return FileResponse(ROOT/"assets"/("logo-dark.png" if theme=="dark" else "logo-light.png"))
        @app.get("/api/v2/basemap")
        def basemap():
            return {"areas":[],"roads":{}}
        app.mount("/static/v2",StaticFiles(directory=WEB),name="web")
        register_dynamic_routes(app,lambda:None,lambda:graph,checkpoint_key_path=lambda:Path(folder)/"recovery.key")
        sock=socket.socket()
        sock.bind(("127.0.0.1",0))
        address=f"http://127.0.0.1:{sock.getsockname()[1]}"
        server=uvicorn.Server(uvicorn.Config(app,log_level="error"))
        thread=Thread(target=server.run,kwargs={"sockets":[sock]},daemon=True)
        thread.start()
        def request(path,body=None,method=None):
            value=None if body is None else json.dumps(body).encode()
            with urlopen(Request(address+path,data=value,method=method,headers={"Content-Type":"application/json"}),timeout=15) as r:
                return json.loads(r.read())
        try:
            for _ in range(200):
                if server.started: break
                sleep(.05)
            else: raise RuntimeError("Fixture server not ready")
            active=request("/api/v2/dynamic/start",{"seed":seed})
            base="/api/v2/dynamic/"+active["session_id"]
            tokens=[request(base+"/drivers/invite",{"vehicle":f"Vehicle {n}"})["token"] for n in (1,2)]
            with sync_playwright() as p:
                browser=p.chromium.launch(headless=True, **({"executable_path": os.environ["OPTIMILE_TEST_CHROMIUM"], "args":["--no-sandbox"]} if os.environ.get("OPTIMILE_TEST_CHROMIUM") else {}))
                contexts=[browser.new_context(viewport={"width":375,"height":812},is_mobile=True,has_touch=True), browser.new_context(viewport={"width":1366,"height":768})]
                pages=[c.new_page() for c in contexts]
                errors=[]
                tiles=[]
                mock_tile=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')
                def serve_tile(route):
                    tiles.append(route.request.url)
                    route.fulfill(status=200,content_type='image/png',body=mock_tile)
                for page,token in zip(pages,tokens):
                    page.on("pageerror",lambda error:errors.append(str(error)))
                    page.route("https://tile.openstreetmap.org/**",serve_tile)
                    page.goto(address+"/driver#token="+token)
                    page.wait_for_function("!document.querySelector('#driver-content').hidden")
                    assert "#token=" not in page.url
                    assert page.locator("#driver-gps").is_hidden()
                    assert page.locator("#driver-map").evaluate("el=>el.clientHeight>=250")
                    assert page.evaluate("""() => {
                      const map=document.querySelector('#driver-map-card'), metrics=document.querySelector('.driver-kpis');
                      return map.parentElement===metrics.parentElement &&
                             metrics.getBoundingClientRect().top>=map.getBoundingClientRect().bottom-1;
                    }""")

                a,b=pages
                retry_ctx=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
                retry=retry_ctx.new_page()
                retry.on("pageerror",lambda error:errors.append(str(error)))
                retry.route("https://tile.openstreetmap.org/**",serve_tile)
                first={"pending":True}
                def one_failure(route):
                    if first.pop("pending",False):
                        route.fulfill(status=503,content_type="application/json",body='{"detail":"Fixture unavailable"}')
                    else: route.continue_()
                retry.route("**/api/v2/driver/sharing",one_failure)
                retry.goto(address+"/driver#token="+tokens[1])
                retry.wait_for_function("document.querySelector('#driver-title').textContent==='Connection unavailable'")
                assert retry.locator("#driver-access-retry").is_enabled()
                assert retry.locator("#driver-content").is_hidden()
                assert not retry.evaluate("location.hash")
                retry.locator("#driver-access-retry").click()
                retry.wait_for_function("!document.querySelector('#driver-content').hidden")
                assert retry.locator("#driver-title").inner_text()=="Vehicle 2"
                assert retry.locator("#driver-access-retry").is_hidden()
                retry_ctx.close()
                a.bring_to_front()
                a.wait_for_function("document.querySelectorAll('#driver-map .leaflet-tile-loaded').length>0")
                a.locator("#driver-expand").focus()
                a.keyboard.press("Tab")
                assert a.locator("#driver-skip-map").evaluate("e=>document.activeElement===e")
                a.keyboard.press("Enter")
                assert a.locator("#driver-map-after").evaluate("e=>document.activeElement===e")
                assert a.locator("#driver-map .route-marker[role=button][aria-label]").count()==1
                assert tiles and all("token=" not in url for url in tiles)
                assert a.locator("#driver-street").get_attribute("aria-pressed")=="true"
                a.locator("#driver-offline").click()
                assert a.locator("#driver-offline").get_attribute("aria-pressed")=="true"
                a.locator("#driver-street").click()
                # Mobile Safari fallback, including exit via its visible action.
                a.evaluate("document.querySelector('#driver-map-card').requestFullscreen = undefined")
                a.locator("#driver-expand").click()
                a.wait_for_function("document.querySelector('#driver-map-card').classList.contains('expanded-driver-map') && document.querySelector('#driver-map').clientHeight>550")
                assert a.locator("#driver-expand").get_attribute("aria-pressed")=="true"
                assert a.locator("#driver-map-card").get_attribute("aria-modal")=="true"
                for _ in range(18):
                    a.keyboard.press("Tab")
                    assert a.evaluate("document.activeElement.closest('#driver-map-card')!==null")
                a.keyboard.press("Escape")
                a.wait_for_function("!document.body.classList.contains('driver-map-expanded')")
                assert a.locator("#driver-map-card").get_attribute("aria-modal") is None
                assert a.locator("#driver-expand").evaluate("el=>document.activeElement===el")
                assert a.locator("#driver-expand").get_attribute("aria-pressed")=="false"
                # Desktop native fullscreen or its reliable viewport fallback.
                b.bring_to_front()
                b.locator("#driver-expand").click()
                b.wait_for_function("document.querySelector('#driver-expand').getAttribute('aria-pressed')==='true' && document.querySelector('#driver-map').clientHeight>550")
                b.locator("#driver-expand").click()
                b.wait_for_function("document.querySelector('#driver-expand').getAttribute('aria-pressed')==='false'")
                settings_toggle(b, "#driver-theme")
                assert b.locator("html").get_attribute("data-theme")=="light"
                assert b.locator("#driver-logo").get_attribute("src").endswith("logo-light.png")
                settings_toggle(b, "#driver-theme")
                settings_toggle(b, "#language")
                assert b.locator("html").get_attribute("dir")=="rtl"
                assert b.locator("#driver-map").evaluate("el=>el.clientWidth<=document.documentElement.clientWidth")
                settings_toggle(b, "#language")
                a.bring_to_front()
                assert a.locator("#driver-title").inner_text()=="Vehicle 1"
                assert b.locator("#driver-title").inner_text()=="Vehicle 2"
                assert a.locator("#driver-next-stop").inner_text()=="a"
                assert b.locator("#driver-next-stop").inner_text()=="b"
                assert a.locator("#driver-sequence li").count()==1
                assert b.locator("#driver-sequence li").count()==1
                a.locator("#driver-sim").click()
                a.wait_for_function("document.querySelector('#driver-shared').textContent.includes('Sharing fictional')")
                for _ in range(100):
                    status=request(base+"/drivers")["vehicles"]
                    if status[0]["position"]: break
                    sleep(.1)
                else: raise RuntimeError("Fictional fix did not reach dispatcher")
                assert status[0]["position"]["source"]=="simulation" and status[1]["position"] is None
                a.locator("#driver-stop").click()
                for _ in range(100):
                    if request(base+"/drivers")["vehicles"][0]["position"] is None: break
                    sleep(.1)
                else: raise RuntimeError("Stale shared position not cleared")
                a.on("dialog",lambda d:d.accept())
                a.locator("#driver-complete").click()
                a.locator("#driver-completion-submit").click()
                a.wait_for_function("document.querySelector('#driver-pending').textContent==='0'")
                assert request(base)["metrics"]["pending"]==1
                assert b.locator("#driver-pending").inner_text()=="1"
                # A dispatcher revocation disables the driver without affecting the other device.
                b.bring_to_front()
                b.evaluate("document.querySelector('#driver-map-card').requestFullscreen=undefined")
                b.locator("#driver-expand").click()
                b.wait_for_function("document.querySelector('#driver-map-card').classList.contains('expanded-driver-map')")
                # Revocation must also close the fallback and release inert background.
                request(base+"/drivers/Vehicle%202",method="DELETE")
                b.wait_for_function("document.querySelector('#driver-content').hidden",timeout=20000)
                assert b.locator("#driver-expand").get_attribute("aria-pressed")=="false"
                assert b.locator("#driver-map-card").get_attribute("aria-modal") is None
                assert b.locator("#driver-status").is_visible()
                assert b.evaluate("!document.querySelector('#settings-open').closest('[inert]')")
                assert b.locator("#driver-title").inner_text()=="Driver link unavailable"
                assert b.locator("#driver-access-retry").is_hidden()
                assert b.locator("#driver-next-stop").text_content()=="—"
                assert b.locator("#driver-sequence li").count()==0
                assert b.evaluate("document.querySelector('.driver-controls').getBoundingClientRect().left>innerWidth/4")
                if os.environ.get("OPTIMILE_ACCESS_SCREENSHOTS"): b.screenshot(path="../revoked-driver-after.png")
                invalid=contexts[0].new_page()
                invalid.goto(address+"/driver")
                invalid.wait_for_function("document.querySelector('#driver-title').textContent==='Open your driver link'")
                assert invalid.locator("#driver-access-retry").is_hidden()
                assert invalid.locator("#driver-content").is_hidden()
                assert invalid.locator("#driver-title").evaluate("e=>e.getBoundingClientRect().left >= 0")
                settings_toggle(invalid, "#language")
                assert invalid.locator("#driver-title").inner_text()=="افتح رابط السائق"
                settings_toggle(invalid, "#language")
                if os.environ.get("OPTIMILE_ACCESS_SCREENSHOTS"): invalid.screenshot(path="../invalid-driver-after.png")

                assert not errors, errors
                browser.close()
            request(base,method="DELETE")
            print("PASS: mobile and desktop driver isolation, street/offline map, native/fallback expand and exit, theme, RTL, private links, consent, tracking, completion, revocation.")
        finally:
            server.should_exit=True
            thread.join(timeout=10)
            sock.close()


if __name__=="__main__":
    check()
