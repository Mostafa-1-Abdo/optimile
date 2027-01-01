"""Verify the default combined plan/dispatch workspace with the modern header."""
from __future__ import annotations
import os
from scripts.check_product_ui import fixture_server, settings_toggle, PNG


def check():
    from playwright.sync_api import sync_playwright

    with fixture_server() as address, sync_playwright() as p:
        options = {"headless": True}
        if executable := os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            options.update(executable_path=executable, args=["--no-sandbox"])
        browser = p.chromium.launch(**options)
        context = browser.new_context(viewport={"width": 1366, "height": 768}, reduced_motion="reduce")
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("https://tile.openstreetmap.org/**",
                   lambda request: request.fulfill(status=200, content_type="image/png", body=PNG))
        def metrics_below_map():
            page.locator("#kpis").wait_for(state="visible")
            assert page.evaluate("""() => {
                const map=document.querySelector('.map-panel'), kpis=document.querySelector('#kpis');
                return map.parentElement===kpis.parentElement &&
                    kpis.getBoundingClientRect().top >= map.getBoundingClientRect().bottom-1;
            }""")
        try:
            page.goto(address)
            page.wait_for_function("document.documentElement.dataset.integratedWorkspace==='true' && !document.querySelector('#run').disabled")
            assert page.locator("#planner").is_visible()
            assert page.locator("#quiet-overview, #quiet-dispatch-nav, #quiet-step-deliveries, .topbar #language").count() == 0
            assert page.locator("#settings-open").is_visible()
            assert page.locator("#help-link").is_visible()
            assert page.locator("#saved-link").is_visible()
            assert page.locator(".map-panel").is_visible()
            page.locator("#vehicles").fill("1")
            page.locator("#run").click()
            page.locator("#dynamic-start").wait_for(state="visible")
            metrics_below_map()
            assert page.locator("#metric-stops").inner_text()=="2"
            page.locator("#dynamic-start").click()
            page.wait_for_function("!!OfflineDispatch.get()?.active && !document.querySelector('#dynamic-controls').hidden")
            assert page.locator("nav button[data-page=planner]").inner_text()=="Dispatch"
            metrics_below_map()
            assert page.locator("#metric-stops").inner_text()=="2"
            assert page.locator("#metric-vehicles").is_visible()
            page.set_viewport_size({"width":390,"height":844})
            settings_toggle(page,"#language")
            assert page.locator("html").get_attribute("dir")=="rtl"
            metrics_below_map()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            settings_toggle(page,"#language")
            page.locator("#help-link").click()
            page.locator("#workspace-guide").wait_for(state="visible")
            page.locator("nav button[data-page=planner]").click()
            page.locator("#dynamic-controls").wait_for(state="visible")
            metrics_below_map()
            assert not errors, errors
        finally:
            browser.close()
    print("PASS combined default, metrics below map, settings RTL, active dispatch and navigation.")


if __name__ == "__main__":
    check()
