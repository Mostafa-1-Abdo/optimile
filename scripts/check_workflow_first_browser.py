"""Exercise the optional workflow-first comparison UI and its classic comparison mode.

Real browser, local fixture API, fictional deliveries only. No external traffic.
"""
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
        dispatcher_context = browser.new_context(viewport={"width": 1366, "height": 768}, reduced_motion="reduce")
        driver_context = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        errors = []
        dispatcher = dispatcher_context.new_page()
        driver = driver_context.new_page()
        for page in (dispatcher, driver):
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("https://tile.openstreetmap.org/**",
                       lambda request: request.fulfill(status=200, content_type="image/png", body=PNG))
        try:
            dispatcher.goto(address + "/?workspace=quiet")
            dispatcher.locator("#quiet-overview").wait_for(state="visible")
            assert dispatcher.locator("#planner").is_hidden()
            assert dispatcher.locator(".topbar #language, #quiet-language").count() == 0
            dispatcher.locator("#quiet-new").click()
            dispatcher.wait_for_function("document.querySelector('#map-wrap').dataset.routeState==='preview'")
            dispatcher.locator("#quiet-next").click()
            dispatcher.locator("#vehicles").fill("1")
            dispatcher.locator("#run").click()
            dispatcher.wait_for_function("document.querySelector('#planner').dataset.quietStage==='review'")
            dispatcher.locator("#dynamic-start").click()
            dispatcher.wait_for_function("!!OfflineDispatch.get()?.active && document.querySelector('#planner').dataset.quietStage==='dispatch'")
            assert dispatcher.locator("#metric-stops").inner_text() == "2"
            dispatcher.set_viewport_size({"width": 390, "height": 844})
            settings_toggle(dispatcher, "#language")
            assert dispatcher.locator("html").get_attribute("dir") == "rtl"
            settings_toggle(dispatcher, "#theme")
            assert dispatcher.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            settings_toggle(dispatcher, "#language")
            dispatcher.locator("#quiet-tab-links").click()
            row = dispatcher.locator('.fleet-link-row[data-vehicle="Vehicle 1"]')
            row.get_by_text("Create driver link", exact=True).click()
            row.locator(".fleet-link-preview").wait_for(state="visible")
            driver.goto(row.locator(".fleet-link-url").input_value())
            driver.wait_for_function("!document.querySelector('#driver-content').hidden")
            driver.locator("#driver-complete").click()
            driver.locator("#driver-completion-submit").click()
            dispatcher.wait_for_function("OfflineDispatch.get().active.metrics.pending===1", timeout=45000)
            dispatcher.locator("#quiet-home-nav").click()
            assert dispatcher.locator("#quiet-active-count").inner_text() == "1"
            dispatcher.locator("#quiet-active-action").click()
            dispatcher.locator("#dynamic-controls").wait_for(state="visible")
            dispatcher.goto(address + "/?workspace=classic")
            dispatcher.wait_for_function("!!OfflineDispatch.get()?.active && !document.querySelector('#dynamic-controls').hidden")
            assert dispatcher.locator("#quiet-overview").count() == 0
            assert dispatcher.locator("#metric-stops").inner_text() == "1"
            assert not errors, errors
        finally:
            browser.close()
    print("PASS optional workflow, mobile RTL, driver completion, classic comparison.")


if __name__ == "__main__":
    check()
