"""Exercise order capacity validation, add, cancel and return to planner.

Fictional local dispatch only. Uses normal product frontend / dispatcher API.
"""
import os
from scripts.check_product_ui import settings_toggle, fixture_server, PNG

def check():
    from playwright.sync_api import sync_playwright
    with fixture_server() as address,sync_playwright() as p:
        opts={"headless":True}
        if executable:=os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            opts.update(executable_path=executable,args=["--no-sandbox"])
        browser=p.chromium.launch(**opts)
        page=browser.new_page(viewport={"width":1366,"height":768},reduced_motion="reduce")
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.route("https://tile.openstreetmap.org/**",lambda route:route.fulfill(status=200,content_type="image/png",body=PNG))
        consent={"accept":True}
        page.on("dialog",lambda dialog:dialog.accept() if consent["accept"] else dialog.dismiss())
        try:
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("!document.querySelector('#run').disabled")
            page.locator("#offline-map").click()
            page.locator("#vehicles").fill("1")
            page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill("3")
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            page.locator("#dynamic-start").click()
            page.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled")
            page.locator("#dynamic-vehicle").select_option("Vehicle 1")
            page.locator("#dynamic-orders summary").first.click()
            assert page.locator("#dynamic-free-capacity").inner_text()=="1.0 L"
            assert page.locator("#dynamic-order-capacity").inner_text()=="Delivery volume exceeds this vehicle's free capacity."
            assert page.locator("#dynamic-volume").get_attribute("aria-invalid")=="true"
            assert page.locator("#dynamic-add").is_disabled()
            page.locator("#dynamic-volume").fill("0.5")
            page.locator(".order-options summary").click()
            page.locator("#dynamic-largest").fill("0.7")
            assert page.locator("#dynamic-order-capacity").inner_text()=="Largest parcel cannot exceed total delivery volume."
            page.locator("#dynamic-largest").fill("")
            assert page.locator("#dynamic-order-capacity").is_hidden()
            page.locator("#dynamic-pick-order").click()
            page.wait_for_timeout(250)
            point=page.evaluate("([lat,lng])=>DispatchMap.projectPoint(lat,lng)",[30.05,31.245])
            page.locator("#map").click(position=point)
            page.wait_for_function("document.querySelector('#dynamic-order-point').classList.contains('location-selected')")
            assert page.locator("#dynamic-add").is_enabled()
            # Changing the volume after choosing a location must still prevent
            # an over-loaded vehicle from submitting an invalid request.
            page.locator("#dynamic-volume").fill("2")
            assert page.locator("#dynamic-add").is_disabled()
            settings_toggle(page, "#language")
            assert page.locator("#dynamic-order-capacity").inner_text()=="حجم التوصيلة يتجاوز السعة المتاحة لهذه المركبة."
            settings_toggle(page, "#language")
            page.locator("#dynamic-volume").fill("0.5")
            page.locator("#dynamic-add").click()
            page.wait_for_function("document.querySelector('#metric-stops').textContent.trim()==='3'")
            assert page.locator("#dynamic-free-capacity").inner_text()=="0.5 L"
            new_id=page.locator("#dynamic-cancel-stop option").evaluate_all("els=>els.map(e=>e.value).find(v=>v!=='a'&&v!=='b')")
            assert new_id
            page.locator("#dynamic-cancel-stop").select_option(new_id)
            page.locator("#dynamic-cancel").click()
            page.locator("#action-confirm-submit").click()
            page.wait_for_function("document.querySelector('#metric-stops').textContent.trim()==='2'")
            assert page.locator("#dynamic-free-capacity").inner_text()=="0.5 L", "Cancelled parcels remain aboard in this pilot."
            feedback=page.locator("#dynamic-order-feedback")
            assert feedback.get_attribute("data-state")=="success"
            assert "Order cancelled" in feedback.inner_text()
            assert "Order cancelled" not in page.locator("#notice").inner_text()
            settings_toggle(page, "#language")
            assert "تم إلغاء الطلب" in feedback.inner_text()
            settings_toggle(page, "#language")
            # Declining return retains dispatch, then confirming restores plan.
            page.locator("#dynamic-end").click()
            page.locator("#action-confirm-cancel").click()
            assert page.locator("#dynamic-controls").is_visible()
            page.locator("#dynamic-end").click()
            page.locator("#action-confirm-submit").click()
            page.wait_for_function("document.querySelector('#dynamic-controls').hidden && !document.querySelector('#plan-form').hidden")
            assert page.locator("#metric-vehicles").inner_text()=="1 / 1"
            assert page.locator("#metric-stops").inner_text()=="2"
            assert page.locator("#dynamic-panel").is_hidden()
            assert page.locator("#dynamic-start").is_visible()
            assert not errors,errors
            print("PASS: local add-order capacity checks in both languages, valid add, cancellation retaining load, confirmed return to original plan.")
        finally:browser.close()

def check_scoped_feedback():
    from playwright.sync_api import sync_playwright
    with fixture_server() as address,sync_playwright() as p:
        opts={"headless":True}
        if executable:=os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            opts.update(executable_path=executable,args=["--no-sandbox"])
        browser=p.chromium.launch(**opts)
        page=browser.new_page(viewport={"width":1366,"height":768},reduced_motion="reduce")
        page.route("https://tile.openstreetmap.org/**",lambda route:route.fulfill(status=200,content_type="image/png",body=PNG))
        page.on("dialog",lambda d:d.accept())
        try:
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("!document.querySelector('#run').disabled")
            page.locator("#offline-map").click()
            page.locator("#vehicles").fill("2")
            page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill("1")
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            page.locator("#dynamic-start").click()
            page.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled")
            page.locator("#dynamic-vehicle").select_option("Vehicle 1")
            page.locator("#dynamic-orders summary").first.click()
            page.locator("#dynamic-cancel").click()
            page.locator("#action-confirm-submit").click()
            page.wait_for_function("document.querySelector('#dynamic-order-feedback').dataset.state==='success'")
            feedback=page.locator("#dynamic-order-feedback")
            assert feedback.is_visible() and "Order cancelled" in feedback.inner_text()
            assert "Order cancelled" not in page.locator("#notice").inner_text()
            page.locator("#dynamic-vehicle").select_option("Vehicle 2")
            assert feedback.is_hidden()
            page.locator("#dynamic-vehicle").select_option("")
            assert feedback.is_hidden() and "Order cancelled" not in page.locator("#notice").inner_text()
            page.locator("#dynamic-vehicle").select_option("Vehicle 1")
            assert feedback.is_hidden()
            assert page.locator("#dynamic-table tr[data-status='cancelled']").count()==1
            print("PASS: cancellation feedback belongs to the selected vehicle, never the fleet or another vehicle; history retained.")
        finally:browser.close()

if __name__=="__main__":
    check()
    check_scoped_feedback()
