"""Exercise user-supplied delivery identifiers through Arabic and mobile UI.

All deliveries are synthetic; real app routing, dispatcher and driver APIs run
against the local fixture. No external provider calls or user data.
"""
from dataclasses import replace
import os
from scripts.check_product_ui import settings_toggle, fixture_server, fixture_manifest, PNG

IDS = ("Vehicle 1", "DEL-" + "X"*63 + " · Completed")

def check():
    from playwright.sync_api import sync_playwright
    original=fixture_manifest()
    manifest=replace(original, departure_time="23:59:45", stops=tuple(replace(s,stop_id=i) for s,i in zip(original.stops,IDS)))
    with fixture_server(manifest=manifest) as address,sync_playwright() as p:
        opts={"headless":True}
        if executable:=os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            opts.update(executable_path=executable,args=["--no-sandbox"])
        browser=p.chromium.launch(**opts)
        context=browser.new_context(viewport={"width":320,"height":700},is_mobile=True,has_touch=True,reduced_motion="reduce")
        driver_context=browser.new_context(viewport={"width":320,"height":700},is_mobile=True,has_touch=True,reduced_motion="reduce")
        page=context.new_page(); driver=driver_context.new_page()
        errors=[]
        for tab in (page,driver):
            tab.on("pageerror",lambda err:errors.append(str(err)))
            tab.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))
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
            settings_toggle(page, "#language")
            page.wait_for_function("document.documentElement.dir==='rtl'")
            # The localized vehicle labels are presentation only. Untrusted IDs
            # such as a literal 'Vehicle 1' or an ID containing 'Completed'
            # are not UI phrases and must never be translated.
            old_vehicle=None
            for stop_id in IDS:
                row=page.locator("#dynamic-table tr").filter(has=page.locator("td",has_text=stop_id)).first
                vehicle=row.get_attribute("data-vehicle")
                page.locator("#dynamic-vehicle").select_option(vehicle)
                assert page.locator("#dynamic-next-id").inner_text()==f"#1 · {stop_id}"
                assert page.locator("#dynamic-cancel-stop option").first.text_content()==f"#1 · {stop_id}"
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                row.click()
                popup=page.locator(".map-detail strong").filter(has_text=stop_id)
                assert popup.inner_text()==stop_id
                assert popup.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
                expected_eta=page.locator("#dynamic-next-eta").inner_text()
                assert "+1d" in expected_eta
                detail=page.locator(".map-detail").filter(has_text=stop_id)
                assert expected_eta in detail.inner_text()
                detail.locator(".map-delivery-link").click()
                assert row.evaluate("el=>document.activeElement===el && el.classList.contains('is-located')")
                page.locator("#fleet-shortcut").click()
                driver_row=page.locator(f'.fleet-link-row[data-vehicle="{vehicle}"]')
                driver_row.get_by_text("إنشاء رابط السائق",exact=True).click()
                driver_row.locator(".fleet-link-preview").wait_for(state="visible")
                driver.goto(driver_row.locator(".fleet-link-url").input_value())
                driver.wait_for_function("id=>!document.querySelector('#driver-content').hidden && document.querySelector('#driver-next-stop').textContent===id && !location.hash",arg=stop_id)
                if driver.locator("html").get_attribute("lang")!="ar":settings_toggle(driver, "#language")
                driver.wait_for_function("document.documentElement.dir==='rtl'")
                assert driver.locator("#driver-next-stop").inner_text()==stop_id
                assert expected_eta in driver.locator("#driver-next-eta").inner_text()
                assert driver.evaluate("!location.hash")
                assert driver.locator(".driver-stop-focus strong").first.inner_text()==f"#1 · {stop_id}"
                assert driver.locator(".driver-stop-focus small").first.inner_text()=="1 طرد"
                assert driver.locator("#driver-nav-stop").text_content()==stop_id
                # In a session that opened in Arabic, all dynamic labels must
                # restore their canonical English text on a language switch.
                settings_toggle(driver, "#language")
                assert driver.locator("#driver-next-eta").inner_text()==f"ETA {expected_eta}"
                assert driver.locator(".driver-stop-focus small").first.inner_text()=="1 parcel"
                assert driver.locator(".driver-stop-focus").first.get_attribute("title")==f"Show {stop_id} on map"
                assert driver.locator("#driver-expand").get_attribute("aria-label")=="Expand map"
                settings_toggle(driver, "#language")
                assert driver.locator(".driver-stop-focus small").first.inner_text()=="1 طرد"
                assert driver.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                driver.locator(".driver-stop-focus").first.click()
                assert driver.locator(".leaflet-tooltip").inner_text()==stop_id
                if old_vehicle is None:
                    # Start only the fictional sharing mode, then replace this
                    # link in the same tab. The old session must stop sharing.
                    old_vehicle=vehicle
                    driver.bring_to_front()
                    driver.locator("#driver-sim").click()
                    driver.wait_for_function("document.querySelector('#driver-shared').dataset.sharing==='simulation'")
                    page.wait_for_function("""async v=>{const id=OfflineDispatch.get().active.session_id;
                        const info=await (await fetch('/api/v2/dynamic/'+id+'/drivers')).json();
                        return info.vehicles.some(x=>x.vehicle===v && x.sharing_mode==='simulation');}""",arg=old_vehicle,polling=250)
                else:
                    assert driver.locator("#driver-shared").get_attribute("data-sharing")=="off"
                    page.wait_for_function("""async v=>{const id=OfflineDispatch.get().active.session_id;
                        const info=await (await fetch('/api/v2/dynamic/'+id+'/drivers')).json();
                        return info.vehicles.some(x=>x.vehicle===v && x.sharing_mode==='off' && x.position===null);}""",arg=old_vehicle,polling=250)
                    # A canceled final delivery is not a completed delivery.
                    page.bring_to_front()
                    page.on("dialog",lambda d:d.accept())
                    page.locator("#dynamic-orders summary").first.click()
                    page.locator("#dynamic-cancel").click()
                    page.locator("#action-confirm-submit").click()
                    page.wait_for_function("document.querySelector('#metric-stops').textContent.trim()==='0'")
                    driver.bring_to_front()
                    driver.locator("#driver-refresh").click()
                    driver.wait_for_function("document.querySelector('#driver-pending').textContent==='0'")
                    assert driver.locator("#driver-next-stop").inner_text()=="لا توجد توصيلات متبقية"
                    assert driver.locator("#driver-completed").inner_text()=="0"
                    assert driver.locator("#driver-finish").inner_text()=="—"
            assert not errors,errors
            print("PASS: raw identifiers in Arabic, 320px layout, same-tab link switching stops prior fictional sharing, canceled final delivery.")
        finally:
            browser.close()

if __name__=="__main__":check()
