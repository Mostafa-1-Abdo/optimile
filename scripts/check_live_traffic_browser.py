"""Mocked-provider browser check for live mode. Never uses a real API key."""
from __future__ import annotations
import argparse
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
MOCK_SERVER = """
import sys
from datetime import datetime, timezone
import numpy as np
import uvicorn
from src.serving.v2_api import app
from src.simulation import traffic
def fake_snapshot(graph):
    coords=graph['coords']
    starts,ends=coords[graph['rows']],coords[graph['cols']]
    length=np.linalg.norm((ends-starts)*traffic.scale_for(graph),axis=1)
    i=int(np.argmax(length))
    return {'source':'tomtom','sampled_at':datetime.now(timezone.utc).isoformat(),
            'attempted':1,'readings':[{'shape':[starts[i].tolist(),ends[i].tolist()],
                'confidence':0.99,'multiplier':2.,'closed':False}]}
traffic.fetch_tomtom = fake_snapshot
uvicorn.run(app,host='127.0.0.1',port=int(sys.argv[1]))
"""

def check(chromium_path=None, port=8777, screenshot_dir=None):
    from playwright.sync_api import sync_playwright
    address=f"http://127.0.0.1:{port}"
    with tempfile.TemporaryFile() as log:
        server=subprocess.Popen([sys.executable,"-c",MOCK_SERVER,str(port)],cwd=ROOT,
                                stdout=log, stderr=subprocess.STDOUT,
                                env={**os.environ,"OPTIMILE_TOMTOM_KEY":"FAKE-MOCKED-NOT-A-KEY"})
        try:
            for _ in range(100):
                try: urlopen(address+"/health", timeout=1).close(); break
                except OSError: time.sleep(.25)
            else: raise RuntimeError("Local mock server failed to start")
            with sync_playwright() as p:
                options={"headless":True}
                if chromium_path:
                    options.update(executable_path=chromium_path,args=["--no-sandbox","--no-zygote","--disable-dev-shm-usage"])
                browser=p.chromium.launch(**options)
                page=browser.new_page(viewport={"width":1366,"height":768},reduced_motion="reduce")
                issues=[]; events=[]
                page.on("pageerror",lambda e:issues.append(str(e)))
                page.on("request", lambda r: events.append(r.post_data_json) if "/dynamic/" in r.url and r.url.endswith("/event") else None)
                page.route("https://tile.openstreetmap.org/**",lambda r:r.abort())
                page.clock.install()
                page.goto(address)
                page.wait_for_function("document.getElementById('map-wrap').dataset.routeState==='preview'")
                page.locator("#run").click()
                page.wait_for_function("document.getElementById('map-wrap').dataset.routeState==='complete'",timeout=90000)
                page.locator("#dynamic-start").click()
                page.wait_for_function("document.getElementById('map-wrap').dataset.routeState==='dynamic'",timeout=90000)
                page.locator("#dynamic-traffic > summary").click()
                assert not page.locator("#dynamic-test-traffic").is_visible()
                assert not page.locator("#dynamic-radius").is_visible()
                assert not page.locator("#dynamic-clear-traffic").is_visible()
                # Start live mode without sending a real network call.
                with page.expect_response(lambda r:r.url.endswith("/event") and r.request.method=="POST",timeout=90000) as received:
                    page.locator("#dynamic-auto").check()
                result=received.value
                assert result.ok,result.text()
                d=result.json()
                assert d["auto_live"] and d["traffic"]["source"]=="tomtom"
                page.wait_for_function("document.getElementById('dynamic-live-info').textContent.includes('Last update')")
                assert page.locator("#dynamic-live").is_visible()
                assert not page.locator("#dynamic-clear-traffic").is_visible()
                assert 'Next update' in page.locator("#dynamic-live-info").inner_text()
                if screenshot_dir:
                    folder=Path(screenshot_dir);folder.mkdir(parents=True,exist_ok=True)
                    page.evaluate("window.scrollTo(0,0)")
                    page.screenshot(path=str(folder/"live-dark.png"))
                    page.locator("#theme").click();page.screenshot(path=str(folder/"live-light.png"))
                # Accelerate only the client clock. Server-side tests separately
                # prove early ticks cannot call the provider.
                page.clock.fast_forward(605000)
                page.wait_for_function("document.getElementById('notice').textContent.includes('monitoring active')",timeout=30000)
                assert any(event.get("kind")=="traffic_auto_tick" for event in events)
                with page.expect_response(lambda r:r.url.endswith("/event") and r.request.method=="POST",timeout=90000) as received:
                    page.locator("#dynamic-auto").uncheck()
                d=received.value.json()
                assert d["traffic"]["source"]=="static" and not d["auto_live"]
                page.wait_for_function("document.getElementById('dynamic-live').hidden")
                before=len(events)
                page.clock.fast_forward(605000)
                page.wait_for_timeout(100)
                assert len(events)==before
                assert not issues,issues
                print("PASS: live opt-in, source metadata, hidden test controls, automatic tick, no early provider use, switch off.")
                browser.close()
        finally:
            server.terminate();server.wait()

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--chromium-path");p.add_argument("--port",type=int,default=8777);p.add_argument("--screenshot-dir")
    a=p.parse_args();check(a.chromium_path,a.port,a.screenshot_dir)
