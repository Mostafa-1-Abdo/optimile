"""Cross-engine frontend smoke test using actual local app and fictional stops.

Firefox and WebKit exercise the same UI as Chromium with a phone-sized
viewport. This is browser automation, not physical Safari/iPhone validation.
"""
import argparse
import os
from scripts.check_product_ui import settings_toggle, fixture_server, PNG


def check(engine):
    from playwright.sync_api import sync_playwright
    with fixture_server() as address, sync_playwright() as playwright:
        options = {"headless":True}
        if engine == "chromium" and (executable := os.environ.get("OPTIMILE_TEST_CHROMIUM")):
            options.update(executable_path=executable,args=["--no-sandbox"])
        browser = getattr(playwright,engine).launch(**options)
        desktop = browser.new_context(viewport={"width":1366,"height":768},reduced_motion="reduce")
        # Firefox doesn't support Playwright's is_mobile option. The viewport
        # and touch flag still exercise the responsive layout in its engine.
        phone = browser.new_context(viewport={"width":390,"height":844},has_touch=True,reduced_motion="reduce",
                                    **({"is_mobile":True} if engine != "firefox" else {}))
        errors=[]
        def page_for(context):
            page=context.new_page()
            page.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))
            page.on("pageerror",lambda error:errors.append(str(error)))
            return page

        def layout(page):
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert page.evaluate("document.documentElement.clientWidth>0")
        try:
            dispatcher=page_for(desktop)
            driver=page_for(phone)
            dispatcher.goto(address + "/?workspace=classic")
            dispatcher.wait_for_function("!document.querySelector('#run').disabled")
            dispatcher.locator("#offline-map").click()
            dispatcher.locator("#vehicles").fill("6")
            dispatcher.locator("#fleet-options summary").click()
            dispatcher.locator("#capacity").fill("1")
            dispatcher.locator("#run").click()
            dispatcher.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            assert dispatcher.locator("#metric-vehicles").inner_text()=="2 / 6"
            layout(dispatcher)
            dispatcher.set_viewport_size({"width":390,"height":844})
            settings_toggle(dispatcher, "#language")
            assert dispatcher.locator("html").get_attribute("dir")=="rtl"
            assert dispatcher.locator("#fit").inner_text() in dispatcher.locator("#fit").get_attribute("aria-label")
            layout(dispatcher)
            dispatcher.locator("#fit").click()
            settings_toggle(dispatcher, "#language")
            settings_toggle(dispatcher, "#theme")
            dispatcher.locator("#dynamic-start").click()
            dispatcher.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled")
            assert dispatcher.locator("#metric-stops").inner_text()=="2"
            assert dispatcher.locator("#metric-vehicles").inner_text()=="2"
            assert dispatcher.locator("#dynamic-vehicle option").count()==3
            vehicle=dispatcher.locator("#dynamic-vehicle option").nth(1).get_attribute("value")
            dispatcher.locator("#dynamic-vehicle").select_option(vehicle)
            assert dispatcher.locator("#metric-stops").inner_text()=="1"
            assert dispatcher.locator("#metric-vehicles").inner_text()=="0"
            assert dispatcher.locator("#dynamic-next-id").is_visible()
            layout(dispatcher)
            dispatcher.locator("#fleet-shortcut").click()
            row=dispatcher.locator(f'.fleet-link-row[data-vehicle="{vehicle}"]')
            row.get_by_text("Create driver link",exact=True).click()
            row.locator(".fleet-link-preview").wait_for(state="visible")
            link=row.locator(".fleet-link-url").input_value()
            row.locator(".fleet-link-hide").click()
            row.get_by_text("Replace link",exact=True).click()
            assert dispatcher.locator("#action-confirm-dialog").evaluate("""e=>{const r=e.getBoundingClientRect();
                  return Math.abs(r.bottom-innerHeight)<=2&&Math.abs(r.width-innerWidth)<=2}""")
            assert dispatcher.locator("#action-confirm-cancel").evaluate("e=>e===document.activeElement")
            assert dispatcher.locator("#action-confirm-dialog").evaluate("""e=>{const [a,b]=[...e.querySelectorAll('.dialog-actions button')].map(el=>el.getBoundingClientRect());return Math.abs(a.width-b.width)<=1&&Math.abs(a.height-b.height)<=1}""")
            dispatcher.keyboard.press("Escape")
            assert dispatcher.locator("#action-confirm-dialog").is_hidden()
            assert row.get_by_text("Replace link",exact=True).evaluate("e=>e===document.activeElement")
            driver.goto(link)
            driver.wait_for_function("!document.querySelector('#driver-content').hidden")
            assert driver.locator("#driver-pending").inner_text()=="1"
            driver.locator("#driver-offline").click()
            driver.locator("#driver-fit").click()
            settings_toggle(driver, "#language")
            layout(driver)
            assert driver.locator("html").get_attribute("dir")=="rtl"
            assert driver.locator("#driver-fit").inner_text() in driver.locator("#driver-fit").get_attribute("aria-label")
            driver.locator("#driver-expand").click()
            driver.wait_for_function("document.querySelector('#driver-expand').getAttribute('aria-pressed')==='true'")
            driver.locator("#driver-expand").click()
            driver.wait_for_function("document.querySelector('#driver-expand').getAttribute('aria-pressed')==='false'")
            settings_toggle(driver, "#language")
            settings_toggle(driver, "#driver-theme")
            driver.locator("#driver-complete").click()
            driver.locator("#driver-completion-submit").click()
            driver.wait_for_function("document.querySelector('#driver-pending').textContent.trim()==='0'")
            dispatcher.locator("#dynamic-refresh").click()
            dispatcher.wait_for_function("document.querySelector('#metric-stops').textContent.trim()==='0'")
            assert dispatcher.locator("#metric-vehicles").inner_text()=="1"
            dispatcher.locator("#dynamic-vehicle").select_option("")
            assert dispatcher.locator("#metric-stops").inner_text()=="1"
            layout(dispatcher)
            assert not errors,errors
            print(f"PASS {engine} {browser.version}: responsive EN/AR planner, selected/aggregate dispatch, private driver link, map controls and completion sync.")
        finally:
            browser.close()


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--browser",choices=("chromium","firefox","webkit"),default="chromium")
    check(parser.parse_args().browser)
