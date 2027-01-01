"""Audit rendered UI with axe-core, plus targeted checks for map identity.

The automated result is not a complete WCAG certification. Map imagery and
some custom controls still require manual review. All stops are fictional.
Set OPTIMILE_TEST_AXE to a local axe.min.js (test-only npm package).
"""
import os
from pathlib import Path
from scripts.check_product_ui import settings_toggle, fixture_server, PNG


def check():
    from playwright.sync_api import sync_playwright
    axe = Path(os.environ["OPTIMILE_TEST_AXE"]).resolve()
    assert axe.is_file(), "Set OPTIMILE_TEST_AXE to axe.min.js."
    with fixture_server() as address, sync_playwright() as p:
        options = {"headless": True}
        if executable := os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            options.update(executable_path=executable, args=["--no-sandbox"])
        browser = p.chromium.launch(**options)
        desktop = browser.new_context(viewport={"width":1366,"height":768}, reduced_motion="reduce")
        phone = browser.new_context(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True, reduced_motion="reduce")
        errors, findings, incomplete, states = [], [], [], []
        def new_page(context):
            page = context.new_page()
            page.route("https://tile.openstreetmap.org/**", lambda r:r.fulfill(status=200,content_type="image/png", body=PNG))
            page.on("pageerror",lambda error:errors.append(str(error)))
            return page
        def audit(page, state):
            if not page.evaluate("Boolean(window.axe)"):
                page.add_script_tag(path=str(axe))
            result = page.evaluate("""async()=>{const r=await axe.run(document,{
              runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']}});
              return {violations:r.violations.map(x=>({id:x.id,targets:x.nodes.map(n=>n.target)})),
                      incomplete:r.incomplete.map(x=>x.id)};}""")
            states.append(state)
            findings.extend((state,v) for v in result["violations"])
            incomplete.extend((state,v) for v in result["incomplete"])
            print(state, "violations", len(result["violations"]), "manual-review rules",len(result["incomplete"]), flush=True)
        try:
            page = new_page(desktop)
            page.add_init_script("window.addEventListener('beforeinstallprompt', e=>{e.preventDefault();e.stopImmediatePropagation();}, true)")
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("!document.querySelector('#run').disabled")
            page.locator("#offline-map").click()
            audit(page,"planner-dark")
            page.locator("#settings-open").click()
            audit(page,"settings-dark")
            page.locator("#settings-close").click()
            settings_toggle(page, "#theme")
            audit(page,"planner-light")
            settings_toggle(page, "#theme")
            settings_toggle(page, "#language")
            page.set_viewport_size({"width":390,"height":844})
            assert page.locator("#fit").inner_text() in page.locator("#fit").get_attribute("aria-label")
            audit(page,"planner-mobile-ar")
            settings_toggle(page,"#theme")
            page.locator("#settings-open").click()
            audit(page,"settings-mobile-ar-light")
            page.locator("#settings-close").click()
            settings_toggle(page,"#theme")
            settings_toggle(page, "#language")
            page.set_viewport_size({"width":1366,"height":768})
            page.locator("#saved-link").click()
            assert page.locator(".saved-empty h2").is_visible()
            audit(page,"saved-empty")
            page.locator("#help-link").click()
            assert page.locator(".guide-step h2").count()==3
            audit(page,"help")
            page.locator("#help-install").click()
            # Force manual instructions via the browser's missing install
            # prompt in this headless fixture.
            page.locator("#install-app").click()
            assert page.locator("#install-dialog").is_visible()
            audit(page,"install-instructions")
            page.locator("#install-close").click()
            page.locator('nav [data-page="planner"]').click()
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            audit(page,"optimized")
            page.locator("#save-current").click()
            audit(page,"save-dialog")
            page.locator("#save-name").fill("   ")
            page.locator('#save-form button[type="submit"]').click()
            audit(page,"save-validation")
            page.locator("#save-cancel").click()
            page.locator("#dynamic-start").click()
            page.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled")
            assert page.locator(".vehicle-origin-pin").count()>0
            # The marker's accessible name includes exactly the visible Vn
            # as well as the full vehicle/checkpoint description.
            assert page.locator(".vehicle-origin-pin").evaluate_all("""els=>els.every(pin=>
              pin.closest('.route-marker').getAttribute('aria-label').includes(pin.textContent)&&
              getComputedStyle(pin).color==='rgb(17, 17, 17)')""")
            audit(page,"dispatch-dark")
            settings_toggle(page, "#language")
            assert page.locator(".vehicle-origin-pin").evaluate_all("""els=>els.every(pin=>
              pin.closest('.route-marker').getAttribute('aria-label').includes(pin.textContent)&&
              (pin.closest('.route-marker').getAttribute('aria-label').includes('نقطة توقف المركبة')||pin.closest('.route-marker').getAttribute('aria-label').includes('نقاط توقف المركبات المشتركة')))""")
            audit(page,"dispatch-ar")
            settings_toggle(page, "#language")
            page.locator("#fleet-shortcut").click()
            page.wait_for_function("document.querySelectorAll('#fleet-tracking-list .fleet-link-row').length>0")
            audit(page,"fleet")
            row = page.locator(".fleet-link-row").first
            row.get_by_text("Create driver link",exact=True).click()
            row.locator(".fleet-link-preview").wait_for(state="visible")
            link=row.locator(".fleet-link-url").input_value()
            # Do not report/screenshot invitation capabilities.
            row.locator(".fleet-link-hide").click()
            row.get_by_text("Replace link",exact=True).click()
            audit(page,"confirmation-dark")
            page.locator("#action-confirm-cancel").click()
            settings_toggle(page, "#theme")
            settings_toggle(page, "#language")
            page.set_viewport_size({"width":320,"height":740})
            row.locator("button",has_text="استبدال الرابط").click()
            audit(page,"confirmation-light-ar")
            assert page.evaluate("document.querySelector('#action-confirm-dialog').getBoundingClientRect().width<=innerWidth")
            page.locator("#action-confirm-cancel").click()
            settings_toggle(page, "#language")
            settings_toggle(page, "#theme")
            page.set_viewport_size({"width":1366,"height":768})
            driver = new_page(phone)
            driver.goto(link)
            driver.wait_for_function("!document.querySelector('#driver-content').hidden")
            driver.locator("#driver-offline").click()
            audit(driver,"driver-mobile")
            settings_toggle(driver, "#language")
            assert driver.locator("#driver-fit").inner_text() in driver.locator("#driver-fit").get_attribute("aria-label")
            audit(driver,"driver-mobile-ar")
            driver.locator("#driver-complete").click()
            audit(driver,"driver-confirmation-ar")
            driver.locator("#driver-completion-cancel").click()
            settings_toggle(driver, "#language")
            driver.locator("#driver-sim").click()
            page.wait_for_function("document.querySelectorAll('#map .fleet-live-marker').length>0",timeout=45000)
            assert page.locator("#map .fleet-live-marker").evaluate_all("""els=>els.every(e=>
              !e.closest('.leaflet-marker-icon').hasAttribute('tabindex'))""")
            assert driver.locator("#driver-map .fleet-live-marker").evaluate_all("""els=>els.every(e=>
              !e.closest('.leaflet-marker-icon').hasAttribute('tabindex'))""")
            audit(page,"fleet-sharing")
            audit(driver,"driver-sharing")
            assert not findings,findings
            assert not errors,errors
            print(f"PASS: {len(states)} rendered states, zero automatic violations; {len(incomplete)} rule/state results require manual review.")
        finally:
            browser.close()


if __name__=="__main__":
    check()
