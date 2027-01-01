"""Check the redesigned planner's manual/CSV sources, next actions and saved plans.
The local fixture contains fictional deliveries; no external traffic or map calls.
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
        page=ctx.new_page();errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.on("dialog",lambda dialog:dialog.accept())
        page.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))
        try:
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("OfflineDispatch.ready && !document.querySelector('#run').disabled",timeout=90000)
            page.locator("#offline-map").click()
            # An empty saved workspace gives a direct path back to planning.
            page.locator("#saved-link").click()
            assert page.locator(".saved-empty button").inner_text()=="Plan deliveries"
            settings_toggle(page, "#language")
            assert page.locator(".saved-empty h2").inner_text()=="لا توجد خطط توصيل محفوظة بعد."
            settings_toggle(page, "#language")
            page.locator(".saved-empty button").click()
            assert page.locator("#planner").is_visible()
            # Seed the most common workflow and save from the relocated schedule action.
            page.locator("#vehicles").fill("6")
            page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill("1")
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            assert page.locator("#plan-form #dynamic-start").is_visible()
            assert page.locator("#plan-form > :first-child").get_attribute("id")=="plan-actions"
            assert page.locator("#page-title").inner_text()=="Routes ready"
            assert page.locator("#schedule-details").count()==0
            assert page.locator("#operations-summary").is_hidden()
            assert page.locator("#schedule-extras").is_hidden()
            assert page.locator("#cost-panel").get_attribute("open") is None
            page.locator("#manifest-link").focus()
            page.keyboard.press("Enter")
            assert page.locator("#manifest-panel h3").evaluate("el=>document.activeElement===el")
            assert page.locator("#stops-table tr").first.evaluate("el=>getComputedStyle(el).display==='grid'")
            assert page.locator("#manifest-panel .delivery-table-scroll").evaluate("el=>el.scrollWidth<=el.clientWidth+1 && getComputedStyle(el).overflowY==='visible' && el.scrollHeight<=el.clientHeight+1")
            page.locator("#save-current").click()
            assert page.locator("#save-name").evaluate("e=>e===document.activeElement")
            assert page.locator("#save-name").input_value().startswith("Cairo demo ")
            assert page.locator("#route").input_value() not in page.locator("#save-name").input_value()
            page.keyboard.press("Shift+Tab")
            assert page.locator('#save-form button[type="submit"]').evaluate("e=>e===document.activeElement")
            page.keyboard.press("Tab")
            assert page.locator("#save-name").evaluate("e=>e===document.activeElement")
            page.locator("#save-name").fill("   ")
            page.locator('#save-form button[type="submit"]').click()
            assert page.locator("#save-error").inner_text()=="Enter a dispatch name."
            assert page.locator("#save-name").get_attribute("aria-invalid")=="true"
            assert page.locator("#save-dialog").is_visible()
            page.locator("#save-name").fill("Vehicle 1")
            # A failed browser-local storage write must retain the name and plan.
            page.evaluate("""()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
              if(k==="optimile-saved-dispatches-v1"){Storage.prototype.setItem=original;throw new DOMException("Quota exceeded","QuotaExceededError");}
              return original.call(this,k,v);
            }}""")
            page.locator('#save-form button[type="submit"]').click()
            assert page.locator("#save-dialog").is_visible()
            assert "Could not save this dispatch" in page.locator("#save-error").inner_text()
            assert page.locator("#save-name").input_value()=="Vehicle 1"
            assert page.locator("#saved-count").inner_text()=="0"
            page.locator('#save-form button[type="submit"]').click()
            assert page.locator("#save-dialog").is_hidden()
            # Two saved routes now form readable, ordered list rows rather
            # than isolated cards. Long mixed-direction names must wrap.
            second_name="Cairo-"+"LongName"*7+"-القاهرة"
            page.locator("#save-current").click()
            page.locator("#save-name").fill(second_name)
            page.locator('#save-form button[type="submit"]').click()
            page.locator("#saved-link").click()
            cards=page.locator("#saved-results .saved-card")
            assert cards.count()==2
            assert cards.first.locator(".saved-title").inner_text()==second_name
            assert cards.last.locator(".saved-title").inner_text()=="Vehicle 1"
            assert cards.last.locator(".saved-stats strong").nth(1).inner_text()=="2 / 6"
            page.set_viewport_size({"width":1440,"height":900})
            assert cards.first.evaluate("e=>e.getBoundingClientRect().width>900")
            assert cards.first.evaluate("""e=>{const a=e.querySelector('.saved-head').getBoundingClientRect(),
              b=e.querySelector('.saved-stats').getBoundingClientRect(),c=e.querySelector('.map-buttons').getBoundingClientRect();
              return a.right<=b.left&&b.right<=c.left;}""")
            assert cards.first.bounding_box()["y"]+cards.first.bounding_box()["height"]<=cards.last.bounding_box()["y"]+1
            page.set_viewport_size({"width":320,"height":740})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            settings_toggle(page,"#language")
            assert cards.first.locator(".saved-title").inner_text()==second_name
            settings_toggle(page,"#language")
            cards.first.get_by_text("Delete",exact=True).click()
            page.locator("#action-confirm-submit").click()
            assert cards.count()==1
            assert cards.first.locator(".saved-title").inner_text()=="Vehicle 1"
            page.set_viewport_size({"width":390,"height":844})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            settings_toggle(page, "#language")
            assert page.locator(".saved-title").inner_text()=="Vehicle 1"
            settings_toggle(page, "#language")
            page.locator("#saved-results button",has_text="Open plan").click()
            assert page.locator("#metric-stops").inner_text()=="2"
            assert page.locator("#dynamic-start").is_hidden()
            assert "Optimize again" in page.locator("#notice").inner_text()
            page.wait_for_function("!!OfflineDispatch.get().plan && !OfflineDispatch.get().plan.dynamic_seed")
            ctx.set_offline(True)
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("!document.querySelector('#kpis').hidden")
            assert page.locator("#dynamic-start").is_hidden()
            assert "Optimize again" in page.locator("#notice").inner_text()
            ctx.set_offline(False)
            page.wait_for_function("navigator.onLine")
            page.locator("#saved-link").click()
            page.locator("#saved-results button",has_text="Delete").click()
            page.locator("#action-confirm-submit").click()
            assert page.locator("#saved-results .saved-card").count()==0
            page.locator('[data-page="planner"]').click()
            # Restore the default fleet after the saved six-vehicle example.
            page.locator("#vehicles").fill("1")
            if page.locator("#fleet-options").get_attribute("open") is None:
                page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill("")
            # Import the fixture CSV via the actual sample endpoint.
            page.locator('[data-source="custom"]').click()
            page.locator("#sample").click()
            page.wait_for_function("document.querySelector('#csv-info').textContent.includes('Synthetic sample loaded') && !document.querySelector('#run').disabled",timeout=60000)
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled",timeout=60000)
            assert page.locator("#metric-stops").inner_text()=="2"
            # Replacing a valid imported file with an oversized or malformed
            # file must invalidate the previous computed route immediately.
            page.locator("#csv").set_input_files({"name":"oversized.csv","mimeType":"text/csv","buffer":b"x"*100001})
            page.wait_for_function("document.querySelector('#notice').classList.contains('error')")
            assert page.locator("#dynamic-start").is_hidden()
            assert page.locator("#manifest-link").is_hidden()
            assert page.locator("#run").is_disabled()
            page.locator("#csv").set_input_files({"name":"invalid.csv","mimeType":"text/csv","buffer":b"unrecognized,columns\n1,2\n"})
            page.wait_for_function("document.querySelector('#notice').classList.contains('error') && document.querySelector('#csv-info').textContent.includes('invalid.csv')")
            assert page.locator("#run").is_disabled()
            assert page.locator("#dynamic-start").is_hidden()
            # A slower sample response must not overwrite a newer user file.
            good=page.request.get(address+"/api/v2/template").body()
            page.evaluate("""()=>{const original=window.fetch;window.fetch=async(...args)=>{
                const response=await original(...args); if(String(args[0])==='/api/v2/template')
                  await new Promise(resolve=>setTimeout(resolve,900));return response;};}""")
            page.locator("#sample").click()
            page.locator("#csv").set_input_files({"name":"Vehicle 1.csv","mimeType":"text/csv","buffer":good})
            page.wait_for_function("document.querySelector('#csv-info').textContent.includes('CSV validated') && !document.querySelector('#run').disabled")
            page.wait_for_timeout(1100)
            assert "Vehicle 1.csv" in page.locator("#csv-info").inner_text()
            assert "CSV validated" in page.locator("#csv-info").inner_text()
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            assert page.locator("#metric-stops").inner_text()=="2"
            # Manual controls scroll the map into reach on a narrow phone.
            page.locator('[data-source="manual"]').click()
            page.wait_for_selector(".routing-coverage")
            page.locator("#place-depot").click()
            page.wait_for_timeout(250)
            assert page.locator("#map").evaluate("e=>e.getBoundingClientRect().top<innerHeight-100")
            # Use exact local fixture graph points. Zoom once so their marker
            # hit areas don't overlap at the phone's full-service-area extent.
            page.locator(".leaflet-control-zoom-in").click()
            page.wait_for_timeout(250)
            for lat,lng in [(30.05,31.24),(30.05,31.25),(30.053,31.245)]:
                point=page.evaluate("([a,b])=>DispatchMap.projectPoint(a,b)",[lat,lng])
                page.locator("#map").click(position=point)
                page.wait_for_timeout(100)
            assert page.locator("#draft-table tr").count()==2
            # Manual input fields must be visible on a phone, not clipped in
            # a horizontally scrolling desktop table.
            for width in (320,390):
                page.set_viewport_size({"width":width,"height":844})
                page.wait_for_timeout(100)
                assert page.locator("#draft-table tr").first.evaluate("e=>getComputedStyle(e).display==='grid'")
                assert page.locator("#draft-wrap").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
                assert page.locator("#draft-table input").count()==10
                assert page.locator("#draft-table tr").first.locator("input").evaluate_all("els=>els.every(e=>e.getBoundingClientRect().width>50)")
                settings_toggle(page, "#language")
                assert page.locator("#draft-table td:nth-child(5)").first.get_attribute("data-label")=="إجمالي اللترات"
                assert page.locator("#draft-wrap").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
                settings_toggle(page, "#language")
            page.locator("#draft-table input[aria-label='M001 packages']").fill("2")
            page.locator("#draft-table input[aria-label='M001 volume']").fill("16")
            page.locator("#run").click()
            page.wait_for_function("(!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled) || document.querySelector('#notice').classList.contains('error')",timeout=60000)
            assert not page.locator("#dynamic-start").is_hidden(),page.locator("#notice").inner_text()
            assert page.locator("#metric-stops").inner_text()=="2"
            # Window diagnostics contain only new information; the KPI strip
            # already has service and completion. Each vehicle scope is exact.
            page.locator('[data-source="custom"]').click()
            page.locator("#depot-lat").fill("30.05")
            page.locator("#depot-lng").fill("31.24")
            page.locator("#departure-date").fill("2025-01-01")
            page.locator("#departure-time").fill("08:00")
            page.locator("#vehicles").fill("2")
            if page.locator("#fleet-options").get_attribute("open") is None:
                page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill("1")
            page.locator("#windows").check()
            csv_data=b"stop_id,lat,lng,packages,volume_cm3,max_pkg_volume_cm3,tw_start_h,tw_end_h\nA,30.05,31.25,1,1000,1000,1,2\nB,30.053,31.245,1,1000,1000,,\n"
            page.locator("#csv").set_input_files({"name":"window-fixture.csv","mimeType":"text/csv","buffer":csv_data})
            page.wait_for_function("!document.querySelector('#run').disabled && document.querySelector('#csv-info').textContent.includes('CSV validated')")
            with page.expect_response(lambda r:r.url.endswith("/api/v2/custom-plan") and r.request.method=="POST") as event:
                page.locator("#run").click()
            result=event.value.json()
            assert result["status"]=="feasible",result
            page.locator("#window-waiting").wait_for(state="visible")
            assert page.locator("#window-late").inner_text()=="0"
            assert page.locator(".window-summary-item").count()==2
            assert page.locator("#operations-summary").inner_text().startswith("Delivery windows")
            assert page.locator("#window-waiting").inner_text()!="0m"
            win=next(r["vehicle"] for r in result["routes"] if "A" in r["sequence"])
            no_window=next(r["vehicle"] for r in result["routes"] if "B" in r["sequence"])
            page.locator("#vehicle-filter").select_option(no_window)
            assert page.locator("#schedule-extras").is_hidden()
            page.locator("#vehicle-filter").select_option(win)
            assert page.locator("#window-waiting").is_visible()
            selected=next(v for v in result["plan"]["vehicle_routes"] if v["vehicle_id"]==win)
            schedule=selected["schedule"]
            waiting_seconds=sum(stop["wait_seconds"] for stop in schedule["stops"])
            minutes=int(waiting_seconds/60+0.5)
            expected=f"{minutes//60}h {minutes%60}m" if minutes>=60 else f"{minutes}m"
            assert page.locator("#window-waiting").inner_text()==expected
            page.locator("#cost-panel summary").click()
            page.locator("#hour-cost").fill("100")
            assert page.locator("#cost-total").inner_text()==f'{schedule["completion_seconds"]/36:,.2f} EGP'
            page.locator("#cost-panel summary").click()
            page.locator("#vehicle-filter").select_option("")
            settings_toggle(page, "#language")
            assert "مواعيد التوصيل" in page.locator("#operations-summary").inner_text()
            assert "وقت الانتظار" in page.locator("#operations-summary").inner_text()
            assert page.locator("html").get_attribute("dir")=="rtl"
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert not errors,errors
            print("PASS: mobile demo and saved plan, local CSV sample, manual map placement and optimization, action visibility and RTL.")
        finally:
            browser.close()


if __name__=="__main__":check()
