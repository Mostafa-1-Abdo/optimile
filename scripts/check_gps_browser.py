"""Local V2 GPS acceptance. Real Chromium geolocation API with synthetic fixes.

Only bundled fictional Cairo data is used. No personal location, external tiles,
provider traffic calls, or physical movement are required.
"""
from __future__ import annotations

import argparse
import base64
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]


def check(chromium_path=None, port=8786):
    from playwright.sync_api import sync_playwright

    address = f"http://127.0.0.1:{port}"
    with tempfile.TemporaryFile() as log:
        server = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "src.serving.v2_api:app",
             "--host", "127.0.0.1", "--port", str(port)],
            cwd=ROOT, env={**os.environ, "OPTIMILE_TOMTOM_KEY": "",
                          "OPTIMILE_PUBLIC_DEMO": "0",
                          "OPTIMILE_PUBLIC_LIVE_TRAFFIC": "0",
                          "OPTIMILE_TRAFFIC_BUDGET_PATH": ""},
            stdout=log, stderr=subprocess.STDOUT)
        try:
            for _ in range(160):
                try:
                    with urlopen(address + "/ready", timeout=1) as response:
                        if response.status == 200:
                            break
                except OSError:
                    time.sleep(.25)
            else:
                raise RuntimeError("Local V2 bundle/server not ready.")
            with sync_playwright() as p:
                options = {"headless": True}
                if chromium_path:
                    options.update(executable_path=chromium_path,
                        args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
                browser = p.chromium.launch(**options)
                context = browser.new_context(
                    viewport={"width": 375, "height": 812}, is_mobile=True,
                    has_touch=True, reduced_motion="reduce",
                    permissions=["geolocation"],
                    geolocation={"latitude": 30.05, "longitude": 31.25, "accuracy": 4})
                page = context.new_page()
                issues, posts = [], []
                page.on("pageerror", lambda error: issues.append(str(error)))
                page.on("request", lambda req: posts.append(req.url) if req.method == "POST" else None)
                # A deterministic mocked online tile keeps the Street layer available
                # without transmitting location or requesting external services.
                tile = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN49voDAAV8AsKYqwbEAAAAAElFTkSuQmCC")
                page.route("https://tile.openstreetmap.org/**",
                           lambda r: r.fulfill(status=200, content_type="image/png", body=tile))
                page.goto(address, wait_until="domcontentloaded")
                page.wait_for_function("OfflineDispatch.ready && !!navigator.serviceWorker.controller && !document.querySelector('#run').disabled", timeout=90000)
                assert page.locator("#gps-card").is_hidden()
                page.locator("#route").select_option("EGSIM_00137")
                page.locator("#vehicles").fill("1")
                page.locator("#run").click()
                page.wait_for_function("!!OfflineDispatch.get()?.plan && !document.querySelector('#dynamic-start').disabled", timeout=120000)
                page.locator("#dynamic-start").click()
                page.wait_for_function("!!OfflineDispatch.get()?.active && !document.querySelector('#dynamic-complete').disabled", timeout=120000)
                page.wait_for_function("!document.querySelector('#gps-toggle').disabled")
                assert page.locator("#gps-card").is_visible()
                # Derive synthetic GPS coordinates along the actual planned leg, not
                # an arbitrary pixel or real phone location.
                fixture = page.evaluate("""() => {
                  const s=OfflineDispatch.get().active;
                  const v=s.fleet.find(v=>v.vehicle===document.querySelector('#dynamic-vehicle').value);
                  const r=s.map.paths.find(r=>r.vehicle===v.vehicle);
                  const p=NavigationGeometry.prepare(r,v.schedule);
                  if(p.nextDistance<100) throw Error('Expected a >100m demo leg');
                  return {start:p.path[0], second:NavigationGeometry.remaining(p,40).path[0],
                    third:NavigationGeometry.remaining(p,65).path[0], pending:s.metrics.pending};
                }""")
                def position(point):
                    # Chromium injects the location into navigator.geolocation.
                    context.set_geolocation({"longitude":point[0],"latitude":point[1],"accuracy":4})

                def state(name):
                    page.wait_for_function("s=>document.querySelector('#gps-card').dataset.state===s", arg=name, timeout=15000)

                def distance():
                    result = page.locator("#gps-next-distance").inner_text().split()
                    return float(result[0]) * (1000 if result[1]=="km" else 1)

                position(fixture["start"])
                page.locator("#street-map").click()
                assert page.locator("#map-wrap").get_attribute("data-mode") == "street"
                page.locator("#gps-toggle").click()
                state("matched")
                assert page.locator(".gps-position-marker").count() == 1
                assert page.locator("#map-wrap").get_attribute("data-mode") == "street"
                original = distance()
                before = len(posts)
                page.wait_for_timeout(1100)
                position(fixture["second"])
                page.wait_for_function("start=>{const [n,u]=document.querySelector('#gps-next-distance').textContent.split(' ');return Number(n)*(u==='km'?1000:1)<start-15}", arg=original, timeout=15000)
                after = distance()
                context.set_geolocation({"longitude":fixture["second"][0],
                    "latitude":fixture["second"][1],"accuracy":150})
                state("inaccurate")
                assert page.locator("#gps-replan").is_disabled()
                assert distance() == after
                assert len(posts) == before, "GPS unexpectedly posted to the API"
                assert page.evaluate("OfflineDispatch.get().active.metrics.pending") == fixture["pending"]
                page.wait_for_timeout(1100)
                position([fixture["start"][0]+.02,fixture["start"][1]+.02])
                state("offroute")
                assert distance() == after, "Off-route fix consumed progress"
                # The real service worker and browser offline mode are active.
                context.set_offline(True)
                page.wait_for_function("document.querySelector('#map-wrap').dataset.mode === 'offline'")
                page.wait_for_timeout(1100)
                position(fixture["third"])
                state("matched")
                assert page.locator("#gps-replan").is_disabled()
                assert distance() <= after
                assert len(posts) == before
                assert page.evaluate("OfflineDispatch.get().active.metrics.pending") == fixture["pending"]
                # Language changes and narrow viewports must not hide controls.
                page.locator("#language").click()
                assert page.locator("html").get_attribute("dir") == "rtl"
                assert page.locator("#gps-toggle").inner_text() == "إيقاف GPS"
                for width in (320, 375, 820, 1366):
                    page.set_viewport_size({"width":width,"height":812})
                    page.wait_for_timeout(150)
                    assert page.locator("#gps-card").evaluate("el=>el.scrollWidth<=el.clientWidth+1"), width
                    assert page.locator("#map").evaluate("el=>el.clientHeight>=220"), width
                page.set_viewport_size({"width":375,"height":812})
                page.locator("#fullscreen").click()
                assert page.locator("#gps-toggle").is_visible()
                assert page.locator("#map").evaluate("el=>el.clientHeight>=220")
                page.locator("#fullscreen").click()
                page.locator("#gps-toggle").click()
                state("idle")
                assert page.locator(".gps-position-marker").count() == 0
                # Restarting GPS must also respect a manually chosen Offline layer.
                context.set_offline(False)
                page.wait_for_function("OfflineDispatch.online()")
                page.locator("#offline-map").click()
                page.locator("#gps-toggle").click()
                state("matched")
                assert page.locator("#map-wrap").get_attribute("data-mode") == "offline"
                page.locator("#gps-toggle").click()
                state("idle")
                # A driver can activate GPS after leaving the depot. Choose a
                # real road-graph vertex from a later leg, far from the active leg.
                def offroute_point():
                    return page.evaluate("""() => {
                      const s=OfflineDispatch.get().active, v=s.fleet[0],
                        p=NavigationGeometry.prepare(s.map.paths[0],v.schedule);
                      const candidate=p.path.slice(p.end+1).find(point=>
                        NavigationGeometry.distance(point,p.path[0])>250 &&
                        NavigationGeometry.project(p,{lng:point[0],lat:point[1],accuracy:4,time:Date.now()}).kind==="offroute");
                      if(!candidate)throw Error("No suitable late-start road point");
                      return candidate;
                    }""")
                late=offroute_point()
                position(late)
                page.locator("#gps-toggle").click()
                state("offroute")
                assert not page.locator("#gps-auto").is_checked()
                page.wait_for_function("!document.querySelector('#gps-replan').disabled")
                rev=page.evaluate("OfflineDispatch.get().active.revision")
                manual_posts=len(posts)
                page.locator("#gps-replan").click()
                page.wait_for_function("r=>OfflineDispatch.get().active.revision===r+1",arg=rev,timeout=120000)
                assert len(posts)==manual_posts+1
                def verify_origin(point):
                    result=page.evaluate("""point=>{
                      const s=OfflineDispatch.get().active, origin=s.stops.find(x=>x.vehicle_origin);
                      return {metres:NavigationGeometry.distance([origin.lng,origin.lat],point),
                        completed:s.completed.length,pending:s.metrics.pending,
                        first:s.fleet[0].schedule[0].order,path:s.map.paths[0].path[0]};
                    }""",point)
                    assert result["metres"]<1, result
                    assert result["completed"]==0 and result["pending"]==fixture["pending"] and result["first"]==1
                    assert abs(result["path"][0]-point[0])<1e-6 and abs(result["path"][1]-point[1])<1e-6
                verify_origin(late)
                # Start a new foreground tracking session; opt in to automatic
                # reroutes. Sustained off-route fixes trigger exactly one replan.
                page.locator("#gps-toggle").click()
                state("idle")
                page.locator("#gps-toggle").click()
                state("matched")
                page.locator("#gps-auto").check()
                auto_point=offroute_point()
                page.wait_for_timeout(1100)
                position(auto_point)
                state("offroute")
                rev=page.evaluate("OfflineDispatch.get().active.revision")
                auto_posts=len(posts)
                page.wait_for_timeout(8500)
                position(auto_point)
                page.wait_for_function("r=>OfflineDispatch.get().active.revision===r+1",arg=rev,timeout=120000)
                verify_origin(auto_point)
                assert len(posts)==auto_posts+1
                page.locator("#gps-toggle").click()
                state("idle")
                context.set_offline(True)
                # Reload while offline: dispatch remains, GPS must be opt-in
                # every page load; no last fix persisted.
                page.reload(wait_until="domcontentloaded")
                page.wait_for_function("!!OfflineDispatch.get()?.active && !document.querySelector('#gps-card').hidden", timeout=60000)
                assert page.locator("#gps-toggle").get_attribute("aria-pressed") == "false"
                assert page.locator("#gps-next-distance").inner_text() == "—"
                assert page.locator(".gps-position-marker").count() == 0
                # Denied permission is recoverable without touching dispatch.
                page.evaluate("""()=>{navigator.geolocation.watchPosition=(ok,err)=>{
                  setTimeout(()=>err({code:1}),0);return 999;};}""")
                page.locator("#gps-toggle").click()
                state("denied")
                assert page.locator("#gps-toggle").get_attribute("aria-pressed") == "false"
                assert page.locator("#dynamic-complete").is_enabled()
                assert not issues, issues
                browser.close()
            print("PASS: Street/Offline selection, connectivity fallback, foreground GPS, route progress, off-route/low-accuracy hold, offline fix, RTL/fullscreen, no passive GPS POST, late-start manual replan, opt-in auto replan, opt-in after reload, denied permission.")
        finally:
            server.terminate()
            try:
                server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                server.kill(); server.wait()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium-path")
    parser.add_argument("--port", type=int, default=8786)
    args = parser.parse_args()
    check(args.chromium_path, args.port)
