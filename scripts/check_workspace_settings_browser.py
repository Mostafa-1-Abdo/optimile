"""Real settings and desktop layout checks, using test-only delivery data."""
import argparse
from pathlib import Path
import os
import json

from scripts.check_product_ui import fixture_server, PNG, settings_toggle
from scripts.capture_workspace_preview import visual_fixture


def check(basemap_file=None, screenshots=None):
    from playwright.sync_api import sync_playwright
    basemap=graph=manifest=None
    if basemap_file:
        basemap=json.loads(Path(basemap_file).read_text())
        graph,manifest=visual_fixture(basemap,30)
    dest=Path(screenshots) if screenshots else None
    if dest:dest.mkdir(parents=True,exist_ok=True)
    with fixture_server(graph,manifest,basemap) as address, sync_playwright() as p:
        opts={"headless":True}
        if exe:=os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            opts.update(executable_path=exe,args=["--no-sandbox"])
        browser=p.chromium.launch(**opts)
        context=browser.new_context(viewport={"width":1440,"height":900},reduced_motion="reduce")
        page=context.new_page()
        errors=[]
        def configure(tab):
            tab.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))
            tab.on("pageerror",lambda e:errors.append(str(e)))
        configure(page)
        page.add_init_script("window.addEventListener('beforeinstallprompt', e=>{e.preventDefault();e.stopImmediatePropagation();}, true)")
        def shot(tab,name):
            if dest:
                tab.evaluate("window.scrollTo(0,0)")
                tab.wait_for_timeout(250)
                tab.screenshot(path=str(dest/name),animations="disabled")
        def landscape_dialog(tab, dialog_selector, action_selector):
            before=tab.viewport_size
            for width,height in ((568,320),(844,390)):
                tab.set_viewport_size({"width":width,"height":height})
                tab.locator(action_selector).scroll_into_view_if_needed()
                assert tab.locator(dialog_selector).evaluate("""e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&e.scrollWidth<=e.clientWidth+1}""")
                assert tab.locator(action_selector).evaluate("""e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1}""")
            tab.set_viewport_size(before)
        def balanced_actions(tab, selector):
            buttons=tab.locator(selector).locator("button").all()
            assert len(buttons)==2
            a,b=[button.bounding_box() for button in buttons]
            assert a and b and abs(a["width"]-b["width"])<=1 and abs(a["height"]-b["height"])<=1,(a,b)
            assert all(button.evaluate("e=>e.scrollWidth<=e.clientWidth+1") for button in buttons)
        def arrangement(tab, map_selector, controls_selector, expected):
            a=tab.locator(map_selector).bounding_box();b=tab.locator(controls_selector).bounding_box()
            assert a and b
            assert (a["x"]<b["x"])==expected,(a,b,expected)
            assert a["width"]>500,(a,b)
        try:
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("!document.querySelector('#run').disabled")
            page.locator("#offline-map").click()
            assert not page.locator("#language").is_visible() and not page.locator("#theme").is_visible()
            assert page.locator("#settings-open").is_visible()
            arrangement(page,"#map",".configuration",False)
            page.locator("#settings-open").focus()
            page.keyboard.press("Enter")
            assert page.locator("#settings-dialog").is_visible()
            assert page.locator("#settings-close").evaluate("e=>e===document.activeElement")
            for _ in range(11):
                page.keyboard.press("Tab")
                assert page.evaluate("document.querySelector('#settings-dialog').contains(document.activeElement)")
            page.keyboard.press("Escape")
            assert page.locator("#settings-dialog").is_hidden()
            assert page.locator("#settings-open").evaluate("e=>e===document.activeElement")
            page.locator("#help-link").click()
            page.locator("#help-install").click()
            assert page.locator("#settings-dialog").is_visible()
            assert page.locator("#install-app").evaluate("e=>e===document.activeElement")
            page.locator("#install-app").click()
            assert page.locator("#settings-dialog").is_hidden()
            assert page.locator("#install-dialog").is_visible()
            assert page.locator("#install-close").evaluate("e=>e===document.activeElement")
            page.keyboard.press("Tab")
            assert page.locator("#install-close").evaluate("e=>e===document.activeElement")
            shot(page,"12-install-desktop.png")
            landscape_dialog(page,"#install-dialog","#install-close")
            page.locator("#install-close").click()
            assert page.locator("#help-install").evaluate("e=>e===document.activeElement")
            page.locator("[data-page=planner]").click()
            page.locator(".leaflet-control-zoom-in").click()
            page.wait_for_timeout(300)
            center=page.evaluate("DispatchMap.projectPoint(30.05,31.245)")
            page.locator("#settings-open").click()
            shot(page,"01-settings-dark.png")
            page.locator("#settings-controls-first").click()
            page.locator("#settings-close").click()
            arrangement(page,"#map",".configuration",False)
            page.wait_for_timeout(300)
            assert page.evaluate("DispatchMap.projectPoint(30.05,31.245)")==center
            shot(page,"02-controls-first-planner.png")
            settings_toggle(page,"#settings-map-first")
            shot(page,"03-map-first-planner.png")
            settings_toggle(page,"#settings-controls-first")
            settings_toggle(page,"#language")
            arrangement(page,"#map",".configuration",True)
            settings_toggle(page,"#theme")
            page.locator("#settings-open").click()
            assert page.locator("#settings-title").inner_text()=="الإعدادات"
            assert page.locator("#settings-close").get_attribute("aria-label")=="إغلاق"
            assert page.locator("#settings-close svg").is_visible()
            assert page.locator("#settings-controls-first").get_attribute("aria-pressed")=="true"
            assert page.locator(".settings-current").last.inner_text()=="فاتح"
            shot(page,"04-settings-light-arabic.png")
            page.locator("#settings-close").click()
            page.locator("#help-link").click()
            page.set_viewport_size({"width":320,"height":740})
            page.locator("#help-install").click()
            page.locator("#install-app").click()
            assert page.locator("#install-title").inner_text()=="تثبيت OptiMile"
            assert page.locator("#install-dialog").evaluate("e=>e.getBoundingClientRect().width<=innerWidth")
            shot(page,"13-install-mobile-arabic.png")
            page.keyboard.press("Escape")
            assert page.locator("#help-install").evaluate("e=>e===document.activeElement")
            page.set_viewport_size({"width":1440,"height":900})
            page.locator("[data-page=planner]").click()
            page.reload()
            page.wait_for_function("!document.querySelector('#run').disabled")
            assert page.locator("html").get_attribute("data-workspace-layout")=="controls-first"
            assert page.locator("html").get_attribute("lang")=="ar"
            assert page.locator("html").get_attribute("data-theme")=="light"
            arrangement(page,"#map",".configuration",True)
            settings_toggle(page,"#language")
            settings_toggle(page,"#theme")
            page.locator("#offline-map").click()
            page.locator("#vehicles").fill("3" if basemap_file else "2")
            page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill("10" if basemap_file else "1")
            page.locator("#fleet-options summary").click()
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled",timeout=120000)
            page.locator("#save-current").click()
            balanced_actions(page,"#save-dialog .dialog-actions")
            shot(page,"14-save-desktop.png")
            landscape_dialog(page,"#save-dialog","#save-cancel")
            page.locator("#save-cancel").click()
            settings_toggle(page,"#language")
            settings_toggle(page,"#theme")
            page.set_viewport_size({"width":320,"height":740})
            page.locator("#save-current").click()
            page.locator("#save-name").fill("   ")
            page.locator('#save-form button[type="submit"]').click()
            assert page.locator("#save-error").inner_text()=="أدخل اسم خطة التوصيل."
            balanced_actions(page,"#save-dialog .dialog-actions")
            shot(page,"15-save-mobile-arabic.png")
            page.keyboard.press("Escape")
            page.set_viewport_size({"width":1440,"height":900})
            settings_toggle(page,"#language")
            settings_toggle(page,"#theme")
            page.locator("#dynamic-start").click()
            page.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled",timeout=90000)
            arrangement(page,"#map",".configuration",False)
            shot(page,"05-controls-first-dispatch.png")
            before=page.locator("#metric-stops").inner_text()
            settings_toggle(page,"#settings-map-first")
            arrangement(page,"#map",".configuration",True)
            assert page.locator("#metric-stops").inner_text()==before
            shot(page,"06-map-first-dispatch.png")
            page.set_viewport_size({"width":390,"height":844})
            page.locator("#settings-open").click()
            assert page.locator(".settings-layout").is_hidden()
            shot(page,"07-settings-mobile.png")
            page.locator("#settings-close").click()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            page.set_viewport_size({"width":1440,"height":900})
            page.locator("#fleet-shortcut").click()
            row=page.locator(".fleet-link-row").first
            row.get_by_text("Create driver link",exact=True).click()
            row.locator(".fleet-link-preview").wait_for(state="visible")
            link=row.locator(".fleet-link-url").input_value()
            row.locator(".fleet-link-hide").click()
            row.get_by_text("Replace link",exact=True).click()
            assert page.locator("#action-confirm-cancel").evaluate("e=>e===document.activeElement")
            page.keyboard.press("Shift+Tab")
            assert page.locator("#action-confirm-submit").evaluate("e=>e===document.activeElement")
            page.keyboard.press("Tab")
            assert page.locator("#action-confirm-cancel").evaluate("e=>e===document.activeElement")
            balanced_actions(page,"#action-confirm-dialog .dialog-actions")
            shot(page,"08-confirmation-desktop.png")
            page.locator("#action-confirm-cancel").click()
            settings_toggle(page,"#language")
            settings_toggle(page,"#theme")
            page.set_viewport_size({"width":320,"height":740})
            row.get_by_text("استبدال الرابط",exact=True).click()
            # In portrait mobile, confirmations are bottom sheets, while
            # the save form stays centered so the keyboard does not hide input.
            assert page.locator("#action-confirm-dialog").evaluate("""e=>{const r=e.getBoundingClientRect();
                return Math.abs(r.bottom-innerHeight)<=1&&Math.abs(r.width-innerWidth)<=1}""")
            assert "action-confirm-subject" in page.locator("#action-confirm-dialog").get_attribute("aria-describedby")
            balanced_actions(page,"#action-confirm-dialog .dialog-actions")
            shot(page,"09-confirmation-mobile-arabic.png")
            page.locator("#action-confirm-cancel").click()
            settings_toggle(page,"#language")
            settings_toggle(page,"#theme")
            page.set_viewport_size({"width":1440,"height":900})
            driver=context.new_page();configure(driver)
            driver.goto(link)
            driver.wait_for_function("!document.querySelector('#driver-content').hidden")
            driver.locator("#driver-offline").click()
            arrangement(driver,"#driver-map",".driver-controls",True)
            settings_toggle(driver,"#settings-controls-first")
            arrangement(driver,"#driver-map",".driver-controls",False)
            shot(driver,"10-driver-controls-first.png")
            settings_toggle(driver,"#settings-map-first")
            shot(driver,"11-driver-map-first.png")
            driver.locator("#settings-open").click()
            assert driver.locator("#install-app").count()==0
            driver.locator("#settings-close").click()
            driver.set_viewport_size({"width":320,"height":740})
            settings_toggle(driver,"#language")
            driver.locator("#driver-complete").click()
            balanced_actions(driver,".driver-confirm-actions")
            driver.locator("#driver-completion-cancel").click()
            assert not errors,errors
            print("PASS: Settings keyboard focus, theme/language/layout persistence, desktop LTR/RTL, mobile natural flow, exact map viewport and dispatch metrics retained, driver UI and dialog variants.")
        finally:
            browser.close()


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--basemap")
    parser.add_argument("--screenshots")
    args=parser.parse_args()
    check(args.basemap,args.screenshots)
