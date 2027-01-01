"""Two actual vehicle checkpoints co-located away from the fictional depot."""
from dataclasses import replace
import os
from scripts.check_product_ui import settings_toggle, fixture_server, fixture_manifest, PNG


def check():
    from playwright.sync_api import sync_playwright
    manifest=fixture_manifest()
    first,second=manifest.stops
    first=replace(first,stop_id="Vehicle 1")
    second=replace(second,stop_id="DEL-SHARED · Completed",lat=first.lat,lng=first.lng)
    same=replace(manifest,stops=(first,second))
    with fixture_server(manifest=same) as address,sync_playwright() as p:
        opts={"headless":True}
        if executable:=os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            opts.update(executable_path=executable,args=["--no-sandbox"])
        browser=p.chromium.launch(**opts)
        page=browser.new_page(viewport={"width":1366,"height":768},reduced_motion="reduce")
        errors=[]
        def prepare(tab):
            tab.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))
            tab.on("pageerror",lambda error:errors.append(str(error)))
        prepare(page)
        try:
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("!document.querySelector('#run').disabled")
            page.locator("#offline-map").click()
            page.locator("#vehicles").fill("2")
            page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill("1")
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            deliveries=page.locator(".shared-delivery-pin")
            assert deliveries.count()==1 and deliveries.inner_text()=="2S"
            deliveries.click()
            assert set(page.locator(".shared-delivery-id").all_inner_texts())=={first.stop_id,second.stop_id}
            planned=page.locator("#stops-table tr").first
            stop=planned.get_attribute("data-stop")
            page.locator(".shared-delivery-row").filter(has=page.locator(".shared-delivery-id",has_text=stop)).click()
            assert planned.evaluate("el=>el===document.activeElement")
            planned.click()
            assert page.locator(".shared-delivery-row.is-highlighted").get_attribute("data-stop")==stop
            page.locator(".leaflet-popup-close-button").click()
            page.locator("#replay-routes").click()
            page.wait_for_function("document.querySelector('#map-wrap').dataset.routeState==='animating'")
            page.wait_for_function("document.querySelector('#map-wrap').dataset.routeState==='complete'",timeout=15000)
            assert deliveries.count()==1 and deliveries.inner_text()=="2S"
            page.locator("#dynamic-start").click()
            page.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled")
            group=page.locator(".shared-checkpoint-pin")
            assert group.inner_text()=="D · 2V"
            assert deliveries.inner_text()=="2S"
            deliveries.click()
            assert set(page.locator(".shared-delivery-id").all_inner_texts())=={first.stop_id,second.stop_id}
            stop=page.locator(".shared-delivery-row").last.get_attribute("data-stop")
            page.locator(".shared-delivery-row").last.click()
            row=page.locator(f"#dynamic-table tr[data-stop='{stop}']")
            assert row.evaluate("el=>el===document.activeElement")
            row.click()
            assert page.locator(".shared-delivery-row.is-highlighted").get_attribute("data-stop")==stop
            page.locator(".leaflet-popup-close-button").click()
            page.locator("#fleet-shortcut").click()
            for i in range(2):
                row=page.locator(".fleet-link-row").nth(i)
                row.get_by_text("Create driver link",exact=True).click()
                row.locator(".fleet-link-preview").wait_for(state="visible")
                link=row.locator(".fleet-link-url").input_value()
                row.locator(".fleet-link-hide").click()
                driver=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,reduced_motion="reduce")
                prepare(driver)
                driver.goto(link)
                driver.wait_for_function("!document.querySelector('#driver-content').hidden")
                driver.on("dialog",lambda d:d.accept())
                driver.locator("#driver-complete").click()
                driver.locator("#driver-completion-submit").click()
                driver.wait_for_function("document.querySelector('#driver-pending').textContent==='0'")
                page.locator("#dynamic-refresh").click()
                page.wait_for_function("n=>document.querySelector('#metric-stops').textContent.trim()===String(n)",arg=1-i)
                driver.close()
                assert group.inner_text()==("D · V2" if i==0 else "2V · 2S")
            assert group.get_attribute("data-at-depot")=="false"
            assert group.get_attribute("data-checkpoint-count")=="2"
            assert page.locator(".depot-pin").count()==1
            settings_toggle(page, "#language")
            group.click()
            assert page.locator(".checkpoint-vehicle").all_inner_texts()==["المركبة 1","المركبة 2"]
            assert set(page.locator(".shared-delivery-id").all_inner_texts())=={first.stop_id,second.stop_id}
            assert page.locator(".shared-delivery-arrow svg").count()==2
            page.locator(".checkpoint-vehicle").last.click()
            assert page.locator("#dynamic-vehicle").input_value()=="Vehicle 2"
            assert group.count()==0
            assert page.locator(".shared-delivery-pin").inner_text()=="V2 · 1S"
            assert page.locator("#metric-vehicles").inner_text()=="1"
            assert not errors,errors
            print("PASS exact shared non-depot coordinate, separate depot, Arabic vehicle selection and completed history.")
        finally:
            browser.close()

def check_driver_shared():
    from playwright.sync_api import sync_playwright
    manifest=fixture_manifest()
    first,second=manifest.stops
    first=replace(first,stop_id="Vehicle 1")
    second=replace(second,stop_id="DEL-SHARED · Completed",lat=first.lat,lng=first.lng)
    same=replace(manifest,stops=(first,second))
    with fixture_server(manifest=same) as address,sync_playwright() as p:
        opts={"headless":True}
        if executable:=os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            opts.update(executable_path=executable,args=["--no-sandbox"])
        browser=p.chromium.launch(**opts)
        page=browser.new_page(viewport={"width":1366,"height":768},reduced_motion="reduce")
        driver=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,reduced_motion="reduce")
        errors=[]
        for tab in (page,driver):
            tab.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))
            tab.on("pageerror",lambda error:errors.append(str(error)))
        try:
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("!document.querySelector('#run').disabled")
            page.locator("#offline-map").click()
            page.locator("#vehicles").fill("1")
            page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill("2")
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            page.locator("#dynamic-start").click()
            page.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled")
            page.locator("#fleet-shortcut").click()
            row=page.locator(".fleet-link-row").first
            row.get_by_text("Create driver link",exact=True).click()
            row.locator(".fleet-link-preview").wait_for(state="visible")
            link=row.locator(".fleet-link-url").input_value()
            row.locator(".fleet-link-hide").click()
            driver.goto(link)
            driver.wait_for_function("!document.querySelector('#driver-content').hidden")
            badge=driver.locator(".driver-shared-stop-pin")
            assert badge.count()==1 and badge.inner_text()=="2S"
            assert driver.locator(".next-driver-pin").count()==1
            assert driver.locator("#driver-pending").inner_text()=="2"
            assert driver.locator("#driver-sequence-count").inner_text()=="2"
            assert driver.locator("#driver-sequence").evaluate("el=>getComputedStyle(el).maxHeight==='none' && getComputedStyle(el).overflowY==='visible'")
            driver.locator("#driver-offline").click()
            settings_toggle(driver, "#language")
            driver.locator(".driver-stop-focus").last.click()
            rows=driver.locator(".driver-shared-tooltip-row")
            assert set(rows.evaluate_all("els=>els.map(e=>e.dataset.stop)"))=={first.stop_id,second.stop_id}
            assert driver.locator(".driver-shared-tooltip-row.is-highlighted").inner_text()==driver.locator(".driver-stop-focus").last.locator("strong").inner_text()
            assert driver.locator(".driver-shared-tooltip > strong").inner_text()=="التوصيلات في هذا الموقع"
            # Another tab completing a stop must refresh the focused timeline
            # without losing the remaining exact stop or leaving an empty card.
            peer=browser.new_page()
            peer.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))
            peer.goto(link)
            peer.wait_for_function("!document.querySelector('#driver-content').hidden")
            peer.on("dialog",lambda d:d.accept())
            focused=driver.locator(".driver-stop-focus").last
            focused_id=focused.get_attribute("data-stop")
            focused.focus()
            peer.locator("#driver-complete").click()
            peer.locator("#driver-completion-submit").click()
            driver.wait_for_function("document.querySelector('#driver-pending').textContent==='1'",timeout=15000)
            assert badge.count()==0
            assert driver.locator(".next-driver-pin").count()==1
            assert driver.locator(".driver-stop-focus").count()==1
            assert driver.locator("#driver-sequence-count").inner_text()=="1"
            assert driver.locator(".driver-stop-focus").first.evaluate("el=>document.activeElement===el")
            assert driver.locator(".driver-stop-focus").first.get_attribute("data-stop")==focused_id
            driver.locator("#driver-complete").click()
            assert driver.locator("#driver-completion-id").inner_text()==focused_id
            peer.locator("#driver-complete").click()
            peer.locator("#driver-completion-submit").click()
            driver.wait_for_function("document.querySelector('#driver-pending').textContent==='0'",timeout=15000)
            assert driver.locator("#driver-deliveries").is_hidden()
            assert driver.locator("#driver-next-stop").inner_text()=="لا توجد توصيلات متبقية"
            assert driver.locator("#driver-completion-confirmation").is_hidden()
            assert driver.locator("#driver-completion-note").inner_text()=="تم تغيير المسار. راجع التوصيلة التالية المحدّثة."
            assert driver.locator("#driver-next-stop").evaluate("el=>document.activeElement===el")
            peer.close()
            assert not errors,errors
            print("PASS driver's shared delivery badge keeps two IDs selectable, then collapses after first completion.")
        finally:
            browser.close()


if __name__=="__main__":
    check()
    check_driver_shared()
