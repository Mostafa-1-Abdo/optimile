"""Verify a real prior frontend shell upgrades without losing queued deliveries.

Uses the current fixture backend and fictional deliveries only. Supply a
compatible prior Git ref, for example --previous-ref v2.0.0. No deployment or
production account is contacted.
"""
import argparse
import io
import os
from pathlib import Path
import re
import subprocess
import tarfile
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from scripts.check_product_ui import fixture_server, PNG, settings_toggle
from src.serving import v2_api


def cache_name(web):
    return re.search(r'const CACHE = "([^"]+)"', (web / "sw.js").read_text()).group(1)


def check(previous_ref):
    from playwright.sync_api import sync_playwright

    with TemporaryDirectory() as tmp:
        old = Path(tmp) / "src/serving/v2_web"
        archive = subprocess.check_output(["git", "archive", previous_ref, "src/serving/v2_web"])
        with tarfile.open(fileobj=io.BytesIO(archive)) as source:
            source.extractall(tmp, filter="data")
        live = v2_api.WEB
        old_cache, new_cache = cache_name(old), cache_name(live)
        assert old_cache != new_cache, "Use a genuinely different prior shell"
        static = next(r.app for r in v2_api.app.routes if getattr(r, "name", None) == "v2-web")
        original = static.directory, list(static.all_directories)

        def switch(path):
            v2_api.WEB = path
            static.directory = path
            static.all_directories = [path]

        switch(old)
        try:
            with fixture_server() as address, sync_playwright() as p:
                options = {"headless": True}
                if executable := os.environ.get("OPTIMILE_TEST_CHROMIUM"):
                    options.update(executable_path=executable, args=["--no-sandbox"])
                browser = p.chromium.launch(**options)
                ctx = browser.new_context(viewport={"width": 390, "height": 844},
                                          is_mobile=True, has_touch=True)
                page = ctx.new_page()
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.route("https://tile.openstreetmap.org/**",
                           lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
                blocked = True
                ctx.route("**/api/v2/dynamic/**/event",
                          lambda r: r.abort() if blocked and r.request.method == "POST" else r.continue_())
                try:
                    page.goto(address + "/?workspace=classic")
                    page.wait_for_function("OfflineDispatch.ready && !!navigator.serviceWorker.controller && !document.querySelector('#run').disabled", timeout=90000)
                    assert page.evaluate("async n=> (await caches.keys()).includes(n)", old_cache)
                    if page.locator("#settings-open").count():
                        settings_toggle(page, "#language")
                        settings_toggle(page, "#theme")
                    else:
                        page.locator("#language").click()
                        page.locator("#theme").click()
                    page.locator("#vehicles").fill("2")
                    page.locator("#fleet-options summary").click()
                    page.locator("#capacity").fill("1")
                    page.locator("#run").click()
                    page.wait_for_function("!!OfflineDispatch.get()?.plan && !document.querySelector('#dynamic-start').disabled", timeout=90000)
                    page.locator("#dynamic-start").click()
                    page.wait_for_function("!!OfflineDispatch.get()?.active && !document.querySelector('#dynamic-controls').hidden", timeout=90000)
                    ctx.set_offline(True)
                    page.wait_for_function("document.querySelector('#offline-status').dataset.connection==='offline'")
                    page.evaluate("""async()=>{const v=OfflineDispatch.projected().fleet.find(v=>v.pending),s=v.schedule[0];
                        await OfflineDispatch.queueNext(v.vehicle,s.stop_id,s.order)}""")
                    assert page.evaluate("OfflineDispatch.get().queue.length===1")
                    page.reload(wait_until="domcontentloaded")
                    page.wait_for_function("!!OfflineDispatch.get()?.active && !document.querySelector('#dynamic-controls').hidden")
                    assert page.evaluate("OfflineDispatch.projected().metrics.pending===1")
                    assert page.locator("html").get_attribute("lang") == "ar"
                    assert page.locator("html").get_attribute("data-theme") == "light"

                    # Serve the current assets at the same origin. No browser
                    # storage is cleared; event requests remain temporarily blocked.
                    switch(live)
                    assert "settings.js" in urlopen(address + "/", timeout=10).read().decode()
                    assert new_cache in urlopen(address + "/sw.js", timeout=10).read().decode()
                    page.evaluate("""()=>{window.__controllerChanged=false;
                        navigator.serviceWorker.addEventListener('controllerchange',()=>window.__controllerChanged=true)}""")
                    ctx.set_offline(False)
                    page.evaluate("async()=>{await (await navigator.serviceWorker.getRegistration()).update()}")
                    page.wait_for_function("window.__controllerChanged===true", timeout=90000)
                    page.wait_for_function("async n=>(await caches.keys()).includes(n)", arg=new_cache, timeout=90000)
                    assert page.evaluate("""async n=>{const c=await caches.open(n);
                        const html=await c.match('/');return Boolean(await c.match('/static/v2/settings.js')) &&
                        (await html.text()).includes('/static/v2/settings.js')}""", new_cache)
                    assert page.evaluate("OfflineDispatch.get().queue.length===1")
                    ctx.set_offline(True)
                    page.reload(wait_until="domcontentloaded")
                    page.wait_for_function("!!OfflineDispatch.get()?.active && !document.querySelector('#dynamic-controls').hidden", timeout=90000)
                    assert page.locator("#settings-open").is_visible()
                    assert page.locator("html").get_attribute("lang") == "ar"
                    assert page.locator("html").get_attribute("data-theme") == "light"
                    assert page.evaluate("OfflineDispatch.get().queue.length===1 && OfflineDispatch.projected().metrics.pending===1")
                    page.wait_for_function("async n=>!(await caches.keys()).includes(n)", arg=old_cache, timeout=90000)
                    settings_toggle(page, "#theme")
                    assert page.locator("html").get_attribute("data-theme") == "dark"

                    blocked = False
                    ctx.set_offline(False)
                    page.wait_for_function("OfflineDispatch.get().queue.length===0 && OfflineDispatch.get().active.metrics.pending===1", timeout=90000)
                    assert page.evaluate("OfflineDispatch.get().active.completed.length===1")
                    assert page.locator("#metric-stops").inner_text() == "1"
                    page.reload(wait_until="domcontentloaded")
                    page.wait_for_function("!!OfflineDispatch.get()?.active && !document.querySelector('#dynamic-controls').hidden")
                    assert page.evaluate("OfflineDispatch.get().active.completed.length===1")
                    assert not errors, errors
                    print(f"PASS: {previous_ref} shell upgraded to {new_cache}; Arabic/light and queued progress preserved, exactly one server completion.")
                finally:
                    browser.close()
        finally:
            v2_api.WEB = live
            static.directory, static.all_directories = original


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--previous-ref", required=True)
    check(parser.parse_args().previous_ref)
