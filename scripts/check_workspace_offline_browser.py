"""Offline workspace regression without downloading simulation/model bundles.

Exercise the same service worker, IndexedDB and app shell with two fictional
deliveries from the local fixture. No external provider or real device data.
"""
from __future__ import annotations
import os
from scripts.check_product_ui import settings_toggle, fixture_server, PNG


def check():
    from playwright.sync_api import sync_playwright
    with fixture_server() as address, sync_playwright() as p:
        opts={"headless":True}
        if os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            opts.update(executable_path=os.environ["OPTIMILE_TEST_CHROMIUM"],args=["--no-sandbox"])
        browser=p.chromium.launch(**opts)
        ctx=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,reduced_motion="reduce")
        page=ctx.new_page()
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))
        try:
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("OfflineDispatch.ready && !!navigator.serviceWorker.controller && !document.querySelector('#run').disabled",timeout=90000)
            assert page.evaluate("""async()=>Boolean(await caches.match('/') &&
              await caches.match('/static/v2/workspace-ui.css') &&
              await caches.match('/static/v2/basemap-style.js') &&
              await caches.match('/static/v2/map-fullscreen.js') &&
              await caches.match('/static/v2/settings.js') &&
              await caches.match('/api/v2/basemap'))""")
            page.locator("#vehicles").fill("6")
            page.locator("#fleet-options summary").click();page.locator("#capacity").fill("1")
            page.wait_for_function("!document.querySelector('#run').disabled")
            page.locator("#run").click()
            page.wait_for_function("!!OfflineDispatch.get()?.plan && !document.querySelector('#dynamic-start').disabled",timeout=90000)
            chosen=page.locator("#vehicle-filter option").evaluate_all("els=>els.map(e=>e.value)")
            assert chosen[0]=="" and len(chosen)==3
            ctx.set_offline(True)
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("!!OfflineDispatch.get()?.plan && !document.querySelector('#kpis').hidden",timeout=60000)
            assert page.locator("#run").is_disabled()
            assert page.locator("#dynamic-start").is_disabled()
            assert page.locator("#map-wrap").get_attribute("data-mode")=="offline"
            assert page.locator(".map-card-heading").is_visible()
            assert page.locator("#metric-stops").inner_text()=="2"
            assert page.locator("#metric-vehicles").inner_text()=="2 / 6"
            ctx.set_offline(False)
            page.wait_for_function("!document.querySelector('#dynamic-start').disabled",timeout=60000)
            page.locator("#dynamic-start").click()
            page.wait_for_function("!!OfflineDispatch.get()?.active && !document.querySelector('#dynamic-controls').hidden",timeout=90000)
            ctx.set_offline(True)
            page.wait_for_function("document.querySelector('#offline-status').dataset.connection==='offline'")
            settings_toggle(page, "#language")
            page.wait_for_function("document.documentElement.dir==='rtl'")
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("!document.querySelector('#dynamic-controls').hidden",timeout=60000)
            assert page.locator("html").get_attribute("lang")=="ar"
            assert page.locator("#street-map").is_disabled()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert page.locator("#metric-stops").inner_text()=="2"
            assert page.locator("#dynamic-vehicle option").evaluate_all("els=>els.map(e=>e.value)")==chosen
            assert page.locator("#dynamic-fleet-cards .vehicle-card").count()==2
            # Existing offline checkpoints still reconcile after a reload. The
            # current dispatcher has no stop-completion button, as intended.
            assert page.locator("#dynamic-complete").count()==0
            page.evaluate("""async()=>{const v=OfflineDispatch.projected().fleet.find(v=>v.pending);const r=v.schedule[0];
                await OfflineDispatch.queueNext(v.vehicle,r.stop_id,r.order)}""")
            page.wait_for_function("OfflineDispatch.get().queue.length===1")
            assert page.evaluate("OfflineDispatch.projected().metrics.pending")==1
            # Recovery export failure is an inline localized error, not a
            # native alert. Retrying must not lose the queue or leak credentials.
            page.evaluate("""()=>{const original=URL.createObjectURL;URL.createObjectURL=function(...args){
                URL.createObjectURL=original;throw Error("test download failure");
            }}""")
            page.locator("#offline-export").click()
            assert page.locator("#offline-export-error").is_visible()
            assert "تعذّر تصدير التقدّم" in page.locator("#offline-export-error").inner_text()
            assert page.evaluate("OfflineDispatch.get().queue.length===1")
            with page.expect_download() as download:
                page.locator("#offline-export").click()
            from pathlib import Path
            import json
            exported=json.loads(Path(download.value.path()).read_text())
            assert len(exported["unsynced_completions"])==1
            assert "checkpoint" not in exported["dispatch"] and "session_id" not in exported["dispatch"]
            assert page.locator("#offline-export-error").is_hidden()
            ctx.set_offline(False)
            page.wait_for_function("OfflineDispatch.get().queue.length===0",timeout=90000)
            page.wait_for_function("OfflineDispatch.get().active.metrics.pending===1",timeout=90000)
            assert page.locator("#metric-stops").inner_text()=="1"
            assert not errors,errors
            print("PASS: new app shell cached; optimized plan and active dispatch reload offline in mobile Arabic; legacy checkpoint syncs exactly once on reconnect.")
        finally:
            browser.close()


if __name__=="__main__":check()
