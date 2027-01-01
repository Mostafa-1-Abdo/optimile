"""Exercise the actual product frontend and API with fictional test-only data.

No model artifacts, real delivery records, external tile/traffic requests, or
production deployment. Predictors are patched; routing, dispatch and driver
capabilities use the normal application code.
"""
from __future__ import annotations

import argparse
import base64
from contextlib import contextmanager, ExitStack
from dataclasses import replace
import gzip
import json
import os
from pathlib import Path
import socket
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from time import sleep
from unittest.mock import patch

import numpy as np
import uvicorn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from test_dynamic_dispatch import fixture_manifest, graph_fixture
from src.localization.schema import TravelMatrix
from src.simulation.map_paths import road_matrix_for_manifest

PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="
)


def settings_toggle(page, selector):
    page.locator("#settings-open").click()
    page.locator("#settings-dialog").wait_for(state="visible")
    page.locator(selector).click()
    page.locator("#settings-close").click()
    page.locator("#settings-dialog").wait_for(state="hidden")


@contextmanager
def fixture_server(graph=None, manifest=None, basemap=None):
    graph = graph if graph is not None else graph_fixture()
    manifest = replace(manifest if manifest is not None else fixture_manifest(), source_kind="simulation", split="test")
    base = road_matrix_for_manifest(graph, manifest)
    ref = TravelMatrix(manifest.node_ids, base.values, "simulation", "UI fixture")
    with TemporaryDirectory() as folder, ExitStack() as patches:
        folder = Path(folder)
        dataset = folder / "egypt_sim_pilot"
        dataset.mkdir()
        def put(name, value):
            (dataset / name).write_text(json.dumps(value), encoding="utf-8")
        put("manifest.json", manifest.to_dict())
        put("matrix.json", base.to_dict())
        put("reference.json", ref.to_dict())
        put("metadata.json", {"scope": "UI fixture"})
        put("road_reference_cases.json", [{"route_id":manifest.route_id, "manifest":"manifest.json",
            "matrix":"matrix.json", "reference_matrix":"reference.json"}])
        np.savez(folder / "cairo_osm_road_graph_odbl.npz", **graph)
        with gzip.open(folder / "cairo_basemap.json.gz", "wt", encoding="utf-8") as f:
            json.dump(basemap if basemap is not None else {"areas":[],"roads":{"3":[
                [[30.05,31.24],[30.05,31.245],[30.05,31.25]],
                [[30.05,31.24],[30.053,31.245],[30.05,31.25]]
            ]},"labels":[]}, f)
        patches.enter_context(patch.dict(os.environ, {
            "OPTIMILE_V2_DATA":str(folder), "OPTIMILE_V2_ARTIFACTS":str(folder / "artifacts"),
            "OPTIMILE_PUBLIC_DEMO":"0", "OPTIMILE_TOMTOM_KEY":"",
            "OPTIMILE_FLEET_GPS_SHARING":"0", "OPTIMILE_TRAFFIC_BUDGET_PATH":""
        }))
        from src.serving import v2_api
        patches.enter_context(patch.object(v2_api, "health", return_value={"ready":True,"missing":[],"ppo_ready":False}))
        for module in ("src.simulation.predictor", "src.simulation.dynamic"):
            patches.enter_context(patch(module+"._artifact", return_value={"model_name":"fixture"}))
            patches.enter_context(patch(module+".predict_travel_matrix",side_effect=lambda m,b,p:
                TravelMatrix(m.node_ids,b.values,"model_prediction","fixture")))
            patches.enter_context(patch(module+".predict_service",side_effect=lambda m,p:
                replace(m,stops=tuple(replace(s,planned_service_seconds=60) for s in m.stops))))
        patches.enter_context(patch("src.simulation.predictor.load_strategy",return_value={"selected_method":"ortools"}))
        sock=socket.socket()
        sock.bind(("127.0.0.1",0))
        address=f"http://127.0.0.1:{sock.getsockname()[1]}"
        server=uvicorn.Server(uvicorn.Config(v2_api.app,log_level="error"))
        thread=Thread(target=server.run,kwargs={"sockets":[sock]},daemon=True)
        thread.start()
        try:
            for _ in range(200):
                if server.started: break
                sleep(.05)
            else: raise RuntimeError("Fixture did not start")
            yield address
        finally:
            server.should_exit=True
            thread.join(timeout=10)
            sock.close()


def check(screenshot_dir=None):
    from playwright.sync_api import sync_playwright
    def shot(page, name):
        if screenshot_dir:
            Path(screenshot_dir).mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(Path(screenshot_dir)/name),full_page=True)
    with fixture_server() as address, sync_playwright() as p:
        opts={"headless":True}
        if os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            opts.update(executable_path=os.environ["OPTIMILE_TEST_CHROMIUM"],args=["--no-sandbox"])
        browser=p.chromium.launch(**opts)
        driver_browser=p.chromium.launch(**opts)
        try:
            context=browser.new_context(viewport={"width":1366,"height":768},reduced_motion="reduce")
            driver_context=driver_browser.new_context(viewport={"width":375,"height":812},is_mobile=True,has_touch=True)
            errors=[]
            dispatcher=context.new_page()
            driver=driver_context.new_page()
            for page in (dispatcher,driver):
                page.on("pageerror",lambda error:errors.append(str(error)))
                page.route("https://tile.openstreetmap.org/**",lambda r:r.fulfill(status=200,content_type="image/png",body=PNG))
            dispatcher.goto(address + "/?workspace=classic")
            dispatcher.wait_for_function("document.querySelector('#map-wrap').dataset.routeState==='preview' && !document.querySelector('#run').disabled")
            assert dispatcher.locator("#offline-status").is_hidden()
            assert dispatcher.locator("#notice").is_hidden()
            assert dispatcher.locator("#run").is_visible()
            # Geometry identity and paint are independently testable without
            # wall-clock performance thresholds or a paid map provider.
            assert dispatcher.evaluate("""async()=>{
              const div=document.createElement('div');
              Object.assign(div.style,{position:'fixed',left:'-10000px',top:'0',width:'500px',height:'400px'});
              document.body.append(div);
              const map=L.map(div,{zoomControl:false,attributionControl:false}).setView([30.05,31.245],15);
              map.createPane('localLabels');
              const geometry=L.featureGroup().addTo(map), labels=L.featureGroup().addTo(map);
              const renderer=L.canvas(), data={
                areas:[{kind:'park',path:[[30.05,31.24],[30.05,31.242],[30.052,31.242]]}],
                roads:{3:[[[30.05,31.24],[30.05,31.25]]]},
                labels:[{kind:'road',name:'Fixture road',zoom:12,coordinates:[30.05,31.245]},
                        {kind:'place',name:'Fixture place',zoom:12,coordinates:[30.05,31.245]},
                        {kind:'place',name:'Fixture other',zoom:12,coordinates:[30.09,31.245]}]
              };
              try {
                OptiBasemap.drawGeometry(data,geometry,renderer,true);
                const first=geometry.getLayers(), initialColor=first[0].options.fillColor;
                OptiBasemap.drawGeometry(data,geometry,renderer,false);
                const restyled=geometry.getLayers();
                if(!first.every((layer,i)=>layer===restyled[i])||initialColor===restyled[0].options.fillColor)return false;
                OptiBasemap.drawLabels(map,data,labels);
                const original=labels.getLayers();
                if(original.length!==1||original[0].getElement().textContent!=='Fixture place')return false;
                OptiBasemap.drawLabels(map,data,labels);
                if(labels.getLayers()[0]!==original[0])return false;
                map.setView([30.09,31.245],15,{animate:false});
                OptiBasemap.drawLabels(map,data,labels);
                if(labels.getLayers().length!==1||labels.getLayers()[0].getElement().textContent!=='Fixture other')return false;
                const bounds=L.latLngBounds([[30.048,31.24],[30.052,31.25]]);
                const options={padding:[25,25],maxZoom:16,animate:false};
                map.fitBounds(bounds,options);
                const originalFit=map.fitBounds.bind(map);
                let fitCalls=0;
                map.fitBounds=(...args)=>{fitCalls++;return originalFit(...args)};
                OptiBasemap.fitIfChanged(map,bounds,options);
                if(fitCalls!==0)return false;
                map.panBy([80,40],{animate:false});
                OptiBasemap.fitIfChanged(map,bounds,options);
                return fitCalls===1;
              }finally{
                map.removeLayer(geometry);map.removeLayer(labels);
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                map.remove();div.remove();
              }
            }""")
            # Appearance is not a routing action: keep the operator's chosen
            # zoom and map position instead of automatically fitting again.
            dispatcher.locator("#offline-map").click()
            dispatcher.locator(".leaflet-control-zoom-in").click()
            dispatcher.wait_for_timeout(300)
            before_theme=dispatcher.evaluate("DispatchMap.projectPoint(30.05,31.245)")
            settings_toggle(dispatcher, "#theme")
            dispatcher.wait_for_timeout(300)
            assert dispatcher.evaluate("DispatchMap.projectPoint(30.05,31.245)")==before_theme
            settings_toggle(dispatcher, "#theme")
            dispatcher.locator("#fit").click()
            shot(dispatcher,"01-planner.png")
            dispatcher.locator("#help-link").click()
            assert dispatcher.locator("#help-install").is_visible()
            assert dispatcher.locator(".guide-step").count()==3
            # The pilot, privacy and recovery details must be readable in
            # Arabic as well as English, not an untranslated English wall.
            for summary in dispatcher.locator(".guide-detail summary").all(): summary.click()
            settings_toggle(dispatcher, "#language")
            assert dispatcher.locator("#guide-title").inner_text()=="دليل الاستخدام"
            assert not dispatcher.evaluate("(/[A-Za-z]{4,}/).test(document.querySelector('#workspace-guide').innerText)")
            dispatcher.set_viewport_size({"width":320,"height":700})
            assert dispatcher.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            settings_toggle(dispatcher, "#language")
            assert "Data and location privacy" in dispatcher.locator("#workspace-guide").inner_text()
            for summary in dispatcher.locator(".guide-detail summary").all(): summary.click()
            dispatcher.set_viewport_size({"width":1366,"height":768})
            dispatcher.locator("button[data-page=planner]").click()
            # An infeasible capacity must not leave a stale start/export action.
            dispatcher.locator("#vehicles").fill("1")
            dispatcher.locator("#fleet-options summary").click()
            dispatcher.locator("#capacity").fill("1")
            dispatcher.locator("#run").click()
            dispatcher.wait_for_function("document.querySelector('#notice').classList.contains('error') && !document.querySelector('#run').disabled")
            assert "Delivery volume needs" in dispatcher.locator("#notice").inner_text()
            assert dispatcher.locator("#notice").evaluate("e=>document.activeElement===e")
            assert dispatcher.locator("#notice").evaluate("""e=>{const r=e.getBoundingClientRect(),h=document.querySelector('.topbar').getBoundingClientRect();return r.top>=h.bottom-1&&r.bottom<=innerHeight+1;}""")
            settings_toggle(dispatcher,"#language")
            assert "سعة الأسطول" in dispatcher.locator("#notice").inner_text()
            settings_toggle(dispatcher,"#language")
            assert dispatcher.locator("#dynamic-start").is_hidden()
            assert dispatcher.locator("#manifest-link").is_hidden()
            assert dispatcher.locator("#kpis").is_hidden()
            # Available vehicles are a pool, not an instruction to use them all.
            dispatcher.locator("#vehicles").fill("6")
            assert dispatcher.locator("#fleet-limit-hint").is_visible()
            dispatcher.wait_for_function("!document.querySelector('#run').disabled")
            dispatcher.locator("#run").click()
            dispatcher.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            assert dispatcher.locator("#metric-vehicles").inner_text()=="2 / 6"
            assert dispatcher.evaluate("""()=>{const a=document.querySelector('#run'),b=document.querySelector('#manifest-link'),
              ar=a.getBoundingClientRect(),br=b.getBoundingClientRect();return Math.abs(ar.top-br.top)<1 &&
              Math.abs(ar.height-br.height)<1 && getComputedStyle(a).borderRadius===getComputedStyle(b).borderRadius;}""")
            assert dispatcher.locator("#metric-vehicles").locator("..").locator("small").inner_text()=="Vehicles used"
            # Keyboard users can bypass all map markers without losing their
            # individual accessible buttons.
            dispatcher.locator("#fullscreen").focus()
            dispatcher.keyboard.press("Tab")
            assert dispatcher.locator("#skip-map").evaluate("e=>document.activeElement===e")
            dispatcher.keyboard.press("Enter")
            assert dispatcher.locator("#map-after").evaluate("e=>document.activeElement===e")
            assert dispatcher.locator("#map .route-marker[role=button][aria-label]").count()>=3
            # A failed retry with unchanged input preserves the prior plan,
            # but blocks stale dispatch, save and export actions in flight.
            dispatcher.evaluate("""()=>{const original=window.fetch;window.fetch=async(...args)=>{
              if(String(args[0])==='/api/v2/plan'){
                window.fetch=original;await new Promise(r=>setTimeout(r,900));
                return new Response(JSON.stringify({detail:'Temporary fixture failure.'}),{status:503,headers:{'Content-Type':'application/json'}});
              }return original(...args);};}""")
            dispatcher.locator("#run").click()
            assert dispatcher.locator("#run").get_attribute("aria-busy")=="true"
            assert dispatcher.locator("#run .action-spinner").is_visible()
            assert dispatcher.locator("#dynamic-start").is_disabled()
            assert dispatcher.locator("#save-current").is_disabled()
            assert dispatcher.locator("#download-csv").is_disabled()
            dispatcher.wait_for_function("document.querySelector('#notice').textContent.includes('Previous plan kept.')")
            assert dispatcher.locator("#run").get_attribute("aria-busy") is None
            assert dispatcher.locator("#metric-vehicles").inner_text()=="2 / 6"
            assert dispatcher.locator("#dynamic-start").is_enabled()
            assert dispatcher.locator("#save-current").is_enabled()
            # Keep the six available vehicles through dispatch.
            # unassigned reserves must not appear in selectors, cards, or driver links.
            chosen=dispatcher.locator("#vehicle-filter option").evaluate_all("els=>els.map(e=>e.value)")
            assert chosen==["","Vehicle 1","Vehicle 2"]
            first,second_vehicle=chosen[1:]
            assert first!=second_vehicle
            assert dispatcher.locator("#metric-stops").inner_text()=="2"
            dispatcher.locator("#vehicle-filter").select_option(first)
            assert dispatcher.locator("#metric-stops").inner_text()=="1"
            assert dispatcher.locator(f'#vehicle-cards .vehicle-card[data-vehicle="{first}"]').get_attribute("aria-pressed")=="true"
            assert dispatcher.locator("#visible-stops").inner_text()=="1 / 1 stops"
            dispatcher.locator("#stop-filter").fill("not-a-stop")
            assert dispatcher.locator("#planned-table-empty").get_attribute("hidden") is None
            dispatcher.locator("#stop-filter").fill("")
            assert dispatcher.locator("#planned-table-empty").get_attribute("hidden") is not None
            planned_row=dispatcher.locator("#stops-table tr").first
            planned_row.click()
            dispatcher.locator(".map-delivery-link").click()
            assert planned_row.evaluate("el=>document.activeElement===el && el.classList.contains('is-located')")
            # A full-screen map should return to the delivery even if its row
            # was filtered out. Exercise native fullscreen and the CSS fallback.
            target_id=planned_row.get_attribute("data-stop")
            for fallback in (False,True):
                if fallback:
                    dispatcher.evaluate("document.querySelector('.map-panel').requestFullscreen=undefined")
                dispatcher.locator("#stop-filter").fill("not-a-stop")
                dispatcher.locator("#fullscreen").click()
                dispatcher.wait_for_function("document.querySelector('#fullscreen').getAttribute('aria-pressed')==='true'")
                dispatcher.wait_for_function("document.querySelector('#map').clientHeight>550")
                if fallback:
                    assert dispatcher.locator(".map-panel").get_attribute("aria-modal")=="true"
                    visited=set()
                    for _ in range(18):
                        dispatcher.keyboard.press("Tab")
                        assert dispatcher.evaluate("document.activeElement.closest('.map-panel')!==null")
                        visited.add(dispatcher.evaluate("""()=>{const e=document.activeElement;
                            return e.id||e.getAttribute('aria-label')||e.getAttribute('title')||e.textContent}"""))
                    assert len(visited)>=4,visited
                    # A map redraw may remove the focused Leaflet control.
                    # Losing a DOM node must not let focus escape the modal.
                    dispatcher.evaluate("""()=>{const p=document.querySelector('.map-panel');
                       const b=document.createElement('button');b.textContent='Temporary map control';
                       p.append(b);b.focus();b.remove();}""")
                    dispatcher.wait_for_function("document.activeElement.closest('.map-panel')!==null")
                    for _ in range(18):
                        dispatcher.keyboard.press("Shift+Tab")
                        assert dispatcher.evaluate("document.activeElement.closest('.map-panel')!==null")
                dispatcher.evaluate("id=>DispatchMap.focusStop(id)",arg=target_id)
                dispatcher.locator(".map-delivery-link").click()
                dispatcher.wait_for_function("!document.fullscreenElement && !document.querySelector('.map-panel').classList.contains('expanded-map')")
                assert dispatcher.locator(".map-panel").get_attribute("aria-modal") is None
                assert dispatcher.locator("#stop-filter").input_value()==""
                assert planned_row.evaluate("el=>document.activeElement===el && el.classList.contains('is-located')")

            assert dispatcher.locator("#metric-vehicles").inner_text()=="1"
            assert dispatcher.locator("#metric-vehicles").locator("..").locator("small").inner_text()=="Parcels"
            assert dispatcher.locator("#dynamic-start").inner_text()=="Start fleet dispatch"
            assert dispatcher.locator("#save-current").inner_text()=="Save full dispatch"
            assert dispatcher.locator("#download-csv").inner_text()=="Export all CSV"
            dispatcher.locator("#vehicle-filter").select_option("")
            assert dispatcher.locator("#metric-stops").inner_text()=="2"
            assert dispatcher.locator("#metric-vehicles").locator("..").locator("small").inner_text()=="Vehicles used"
            assert dispatcher.locator("#metric-vehicles").inner_text()=="2 / 6"
            assert dispatcher.locator("#metric-total").locator("..").locator("small").inner_text()=="Fleet workload"
            assert dispatcher.locator("#metric-finish").locator("..").locator("small").inner_text()=="Last vehicle finish"
            assert dispatcher.locator("#dynamic-start").inner_text()=="Start dispatch"
            dispatcher.locator("#dynamic-start").click()
            dispatcher.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled")
            assert dispatcher.locator("#dynamic-vehicle").input_value()==""
            assert dispatcher.locator("#metric-total").locator("..").locator("small").inner_text()=="Fleet work left"
            assert dispatcher.locator("#metric-drive").locator("..").locator("small").inner_text()=="Total drive left"
            assert dispatcher.locator("#metric-finish").locator("..").locator("small").inner_text()=="Last vehicle finish"
            settings_toggle(dispatcher, "#language")
            assert dispatcher.locator("#metric-total").locator("..").locator("small").inner_text()=="عمل الأسطول المتبقي"
            settings_toggle(dispatcher, "#language")
            # A tall controls column must not push the delivery table down.
            def assert_no_dispatch_gap():
                assert dispatcher.evaluate("""()=>{const d=document.querySelector('#dynamic-panel').getBoundingClientRect(),
                    m=document.querySelector('.under-map').getBoundingClientRect(); return d.top>=m.bottom-1 && d.top-m.bottom<=32;}""")
            assert_no_dispatch_gap()
            assert dispatcher.locator("#dynamic-vehicle option").evaluate_all("els=>els.map(e=>e.value)")==chosen
            # At dispatch start the depot and both actual vehicle origins are
            # identical coordinates. One marker must expose both identities,
            # not whichever vehicle happens to be painted last.
            shared=dispatcher.locator("#map .shared-checkpoint-pin")
            assert shared.count()==1
            assert shared.get_attribute("data-checkpoint-count")=="2"
            assert shared.get_attribute("data-at-depot")=="true"
            assert shared.inner_text()=="D · 2V"
            assert dispatcher.locator("#map .vehicle-origin-pin").count()==1
            shared.click()
            assert dispatcher.locator(".checkpoint-vehicle").all_inner_texts()==[first,second_vehicle]
            assert dispatcher.locator(".checkpoint-detail strong").inner_text()=="Distribution depot"
            dispatcher.locator(".checkpoint-vehicle",has_text=second_vehicle).click()
            assert dispatcher.locator("#dynamic-vehicle").input_value()==second_vehicle
            assert dispatcher.locator("#metric-total").locator("..").locator("small").inner_text()=="Remaining duration"
            assert dispatcher.locator("#metric-finish").locator("..").locator("small").inner_text()=="Expected finish"
            assert dispatcher.locator("#metric-stops").inner_text()=="1"
            assert shared.get_attribute("data-checkpoint-count")=="1"
            assert shared.inner_text()=="D · V"+second_vehicle.split()[-1]
            dispatcher.locator("#dynamic-vehicle").select_option("")
            assert shared.get_attribute("data-checkpoint-count")=="2"
            assert dispatcher.locator("#fleet-overview-panel").is_visible()
            assert dispatcher.locator("#fleet-overview-panel .vehicle-card").count()==2
            assert dispatcher.evaluate("document.querySelector('#dynamic-vehicle').getBoundingClientRect().top - document.querySelector('label[for=dynamic-vehicle]').getBoundingClientRect().bottom >= 8")
            assert dispatcher.locator("#dynamic-complete").count()==0
            assert dispatcher.locator("#gps-card").count()==0
            assert dispatcher.locator("#legend span.legend-item").count()==2
            assert dispatcher.locator("#legend button.legend-item").count()==0
            assert dispatcher.locator("#dynamic-orders > summary").is_visible()
            assert dispatcher.locator("#dynamic-orders > summary").inner_text()=="Add or cancel deliveries"
            dispatcher.locator("#dynamic-orders > summary").click()
            assert dispatcher.locator("#dynamic-orders-hint").is_visible()
            assert dispatcher.locator("#dynamic-add-form").is_hidden()
            assert dispatcher.locator("#dynamic-cancel-controls").is_hidden()
            dispatcher.locator("#dynamic-vehicle").select_option(first)
            assert dispatcher.locator("#dynamic-add-form").is_visible()
            assert dispatcher.locator("#dynamic-cancel-controls").is_visible()
            assert dispatcher.locator("#dynamic-orders-hint").is_hidden()
            dispatcher.locator("#dynamic-vehicle").select_option("")
            assert dispatcher.locator("#dynamic-orders-hint").is_visible()
            assert dispatcher.locator("#dynamic-add-form").is_hidden()
            dispatcher.locator("#dynamic-orders > summary").click()
            dispatcher.locator("#dynamic-vehicle").select_option(first)
            assert dispatcher.locator("#map-wrap").get_attribute("data-vehicle-filter")==first
            assert dispatcher.locator("#dynamic-next-id").inner_text()!="—"
            assert dispatcher.locator("#dynamic-next-eta").inner_text()!="—"
            dispatcher.locator("#dynamic-orders summary").first.click()
            assert_no_dispatch_gap()
            assert dispatcher.locator("#dynamic-pick-order").is_disabled()
            assert dispatcher.locator("#dynamic-order-capacity").inner_text()=="This vehicle has no free capacity for another delivery."
            assert dispatcher.locator("#dynamic-add").is_disabled()
            dispatcher.locator("#dynamic-orders summary").first.click()
            assert dispatcher.locator("#dynamic-complete").count()==0
            assert dispatcher.locator("#gps-card").count()==0
            assert dispatcher.locator("#metric-stops").inner_text()=="1"
            assert dispatcher.locator("#metric-vehicles").inner_text()=="0"
            assert dispatcher.locator("#metric-vehicles").locator("..").locator("small").inner_text()=="Completed stops"
            assert dispatcher.locator("#dynamic-vehicle-summary").is_visible()
            assert dispatcher.locator(f'#dynamic-fleet-cards .vehicle-card[data-vehicle="{first}"]').get_attribute("aria-pressed")=="true"
            assert dispatcher.locator(f'#dynamic-fleet-cards .vehicle-card[data-vehicle="{second_vehicle}"]').get_attribute("aria-pressed")=="false"
            assert dispatcher.locator("#legend span.legend-item").count()==0
            assert dispatcher.locator("#dynamic-table tr:not([hidden])").count()==1
            assert dispatcher.locator("#dynamic-visible-stops").inner_text()=="1 / 1 stops"
            dispatcher.locator("#dynamic-stop-filter").fill("not-a-delivery")
            assert dispatcher.locator("#dynamic-table-empty").is_visible()
            dispatcher.locator("#dynamic-stop-filter").fill("")
            assert dispatcher.locator("#dynamic-table-empty").is_hidden()
            dispatcher.locator("#dynamic-status-filter").select_option("completed")
            assert dispatcher.locator("#dynamic-table-empty").is_visible()
            dispatcher.locator("#dynamic-status-filter").select_option("")
            dispatcher.locator("#dynamic-vehicle").select_option("")
            assert dispatcher.locator("#map-wrap").get_attribute("data-vehicle-filter")==""
            assert dispatcher.locator("#metric-stops").inner_text()=="2"
            assert dispatcher.locator("#metric-vehicles").inner_text()=="2"
            assert dispatcher.locator("#metric-vehicles").locator("..").locator("small").inner_text()=="Active vehicles"
            assert dispatcher.locator("#dynamic-vehicle-summary").is_hidden()
            assert dispatcher.locator("#legend span.legend-item").count()==2
            assert dispatcher.locator("#dynamic-table tr:not([hidden])").count()==2
            assert dispatcher.locator("#fleet-shortcut").is_visible()
            shot(dispatcher,"02-dispatch.png")
            assert dispatcher.evaluate("scrollBehavior()")=="instant"
            dispatcher.locator("#fleet-shortcut").focus()
            dispatcher.keyboard.press("Enter")
            assert dispatcher.locator("#fleet-tracking-panel summary").evaluate("el=>document.activeElement===el")
            dispatcher.wait_for_function("document.querySelectorAll('#fleet-tracking-list .fleet-link-row').length===2")
            assert dispatcher.locator("#fleet-tracking-panel").get_attribute("open") is not None
            assert dispatcher.locator("#fleet-tracking-list .fleet-link-row").evaluate_all("els=>els.map(e=>e.dataset.vehicle)")==[first,second_vehicle]
            row1=dispatcher.locator(f'.fleet-link-row[data-vehicle="{first}"]')
            row2=dispatcher.locator(f'.fleet-link-row[data-vehicle="{second_vehicle}"]')
            dispatcher.evaluate("""()=>{const original=window.fetch;window.fetch=async(...args)=>{
                if(String(args[0]).endsWith('/drivers/invite')){
                  window.fetch=original;await new Promise(r=>setTimeout(r,1600));}
                return original(...args);};}""")
            row1.get_by_text("Create driver link",exact=True).click()
            assert row1.get_by_text("Creating link…",exact=True).is_disabled()
            assert row1.get_attribute("aria-busy")=="true"
            assert row2.get_by_text("Create driver link",exact=True).is_disabled()
            assert row2.get_attribute("aria-busy") is None
            settings_toggle(dispatcher, "#language")
            assert row1.get_by_text("جارٍ إنشاء الرابط…",exact=True).is_disabled()
            settings_toggle(dispatcher, "#language")
            row1.locator(".fleet-link-preview").wait_for(state="visible")
            link=row1.locator(".fleet-link-url").input_value()
            assert "#token=" in link and row2.locator(".fleet-link-preview").is_hidden()
            settings_toggle(dispatcher, "#language")
            assert row1.locator(".fleet-link-url").input_value()==link
            assert row1.locator(".fleet-link-url").get_attribute("aria-label")=="رابط السائق الخاص"
            settings_toggle(dispatcher, "#language")
            assert row1.locator(".fleet-link-url").get_attribute("aria-label")=="Private driver link"
            assert dispatcher.locator("#fleet-tracking-status").is_hidden()
            dispatcher.evaluate("""()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
                writeText: async text=>{window.__copiedLink=text;}}})""")
            row1.locator(".fleet-link-copy").click()
            assert row1.locator(".fleet-link-copy").inner_text()=="Copied"
            assert dispatcher.evaluate("window.__copiedLink") == link
            assert row2.locator(".fleet-link-copy").inner_text()=="Copy link"
            # Hiding or switching apps removes the URL from the visible field,
            # not the current page's in-memory bearer capability.
            for width in (1366,390,320):
                dispatcher.set_viewport_size({"width":width,"height":768})
                dispatcher.wait_for_timeout(100)
                assert row1.locator(".fleet-link-preview").evaluate("""e=>{
                  const a=e.querySelector('.fleet-link-copy'),b=e.querySelector('.fleet-link-hide'),
                    ar=a.getBoundingClientRect(),br=b.getBoundingClientRect();
                  return Math.abs(ar.top-br.top)<1&&Math.abs(ar.height-br.height)<1&&
                    getComputedStyle(a).borderRadius===getComputedStyle(b).borderRadius;}""")
            dispatcher.set_viewport_size({"width":1366,"height":768})
            row1.locator(".fleet-link-hide").click()
            assert row1.locator(".fleet-link-url").input_value()==""
            assert row1.locator(".fleet-link-preview").is_hidden()
            row1.get_by_text("Show link",exact=True).click()
            assert row1.locator(".fleet-link-url").input_value()==link
            dispatcher.evaluate("""()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
                document.dispatchEvent(new Event('visibilitychange'));}""")
            assert row1.locator(".fleet-link-url").input_value()==""
            assert row1.locator(".fleet-link-preview").is_hidden()
            dispatcher.evaluate("""()=>{delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'));}""")
            row1.get_by_text("Show link",exact=True).click()
            assert row1.locator(".fleet-link-url").input_value()==link
            # Explicitly hide and reopen the disclosure; don't issue a new token.
            dispatcher.locator("#fleet-tracking-panel summary").click()
            dispatcher.wait_for_function("""()=>document.querySelector('.fleet-link-row[data-vehicle="Vehicle 1"] .fleet-link-url').value===''""")
            dispatcher.locator("#fleet-tracking-panel summary").click()
            row1.get_by_text("Show link",exact=True).click()
            assert row1.locator(".fleet-link-url").input_value()==link
            assert dispatcher.evaluate("""url=>{const token=new URL(url).hash.split('=')[1];
              return !JSON.stringify(localStorage).includes(token)&&!JSON.stringify(sessionStorage).includes(token)
              &&!location.href.includes(token); }""",link)
            settings_toggle(dispatcher, "#language")
            assert row1.get_by_text("استبدال الرابط",exact=True).is_visible()
            settings_toggle(dispatcher, "#language")
            assert dispatcher.locator("#fleet-tracking-status").is_hidden()
            # A refused invitation should report only on that row and not
            # invalidate the existing private invitation to the other vehicle.
            dispatcher.evaluate("""()=>{const original=window.fetch;window.fetch=async(...args)=>{
                if(String(args[0]).endsWith('/drivers/invite')){
                  window.fetch=original;
                  return new Response(JSON.stringify({detail:'Fixture invite failed.'}),{status:503,headers:{'Content-Type':'application/json'}});}
                return original(...args);};}""")
            row2.get_by_text("Create driver link",exact=True).click()
            row2.locator(".fleet-row-feedback").wait_for(state="visible")
            assert row1.locator(".fleet-row-feedback").is_hidden()
            assert row2.locator(".fleet-row-feedback").inner_text()=="Fixture invite failed."
            assert dispatcher.locator("#fleet-tracking-status").is_hidden()
            assert row1.locator(".fleet-link-url").input_value()==link
            row2.get_by_text("Create driver link",exact=True).click()
            row2.locator(".fleet-link-preview").wait_for(state="visible")
            assert row2.locator(".fleet-row-feedback").is_hidden()
            second=row2.locator(".fleet-link-url").input_value()
            assert "#token=" in second and second!=link
            assert row1.locator(".fleet-link-url").input_value()==link
            assert row1.locator(".fleet-link-preview").is_visible()
            row2.locator(".fleet-link-hide").click()
            assert row2.locator(".fleet-link-preview").is_hidden()
            assert row2.locator(".fleet-link-url").input_value()==""
            row2.get_by_text("Show link", exact=True).click()
            assert row2.locator(".fleet-link-url").input_value()==second
            row2.locator(".fleet-link-hide").click()
            assert row1.locator(".fleet-link-url").input_value()==link
            dispatcher.on("dialog",lambda d:(errors.append("Unexpected native confirmation"),d.dismiss()))
            row2.get_by_text("Replace link",exact=True).click()
            assert dispatcher.locator("#action-confirm-subject").inner_text()==second_vehicle
            assert dispatcher.locator("#action-confirm-cancel").evaluate("e=>document.activeElement===e")
            dispatcher.keyboard.press("Escape")
            assert dispatcher.locator("#action-confirm-dialog").is_hidden()
            row2.get_by_text("Show link",exact=True).click()
            assert row2.locator(".fleet-link-url").input_value()==second
            # Replacement is deliberately distinct from hiding: confirm it,
            # and only the previous capability of this vehicle is revoked.
            row2.get_by_text("Replace link",exact=True).click()
            dispatcher.locator("#action-confirm-submit").click()
            row2.locator(".fleet-link-preview").wait_for(state="visible")
            replacement=row2.locator(".fleet-link-url").input_value()
            assert replacement!=second
            assert dispatcher.request.get(address+"/api/v2/driver",headers={
                "Authorization":"Bearer "+second.split("#token=",1)[1]}).status==401
            assert dispatcher.request.get(address+"/api/v2/driver",headers={
                "Authorization":"Bearer "+replacement.split("#token=",1)[1]}).status==200
            assert row1.locator(".fleet-link-url").input_value()==link
            row2.locator(".fleet-link-hide").click()
            dispatcher.evaluate("""()=>{const original=window.fetch;window.fetch=async(...args)=>{
                if(String(args[0]).includes('/drivers/')&&args[1]?.method==='DELETE'){
                  window.fetch=original;await new Promise(r=>setTimeout(r,900));}
                return original(...args);};}""")
            row2.get_by_text("Revoke link",exact=True).click()
            assert dispatcher.locator("#action-confirm-subject").inner_text()==second_vehicle
            dispatcher.locator("#action-confirm-submit").click()
            assert row2.get_by_text("Revoking link…",exact=True).is_disabled()
            assert row2.get_attribute("aria-busy")=="true"
            assert row1.get_attribute("aria-busy") is None
            row2.get_by_text("No driver link",exact=True).wait_for(state="visible")
            assert row2.locator(".fleet-link-preview").is_hidden()
            assert row2.get_by_text("Show link",exact=True).is_hidden()
            assert row1.locator(".fleet-link-url").input_value()==link
            assert dispatcher.locator("#fleet-tracking-status").is_hidden()
            driver.goto(link)
            driver.wait_for_function("!document.querySelector('#driver-content').hidden")
            assert driver.locator("#driver-logo").get_attribute("class")=="brand-logo"
            assert driver.evaluate("!!document.querySelector('link[href$=\"driver-view.css\"]')")
            assert driver.locator("#driver-theme").get_attribute("class")=="theme-switch"
            assert driver.locator("#driver-pending").inner_text()=="1"
            assert driver.locator("#driver-stop").is_hidden()
            assert driver.locator("#driver-nav-toggle").is_visible()
            assert driver.locator("#driver-drive").inner_text()!="—"
            assert driver.locator("#driver-duration").inner_text()!="—"
            assert driver.locator(".driver-kpis article").count()==6
            assert driver.locator(".next-driver-pin").count()==1
            driver.locator(".driver-stop-focus").first.click()
            assert driver.locator(".leaflet-tooltip").is_visible()
            gps_posts=[]
            driver.on("request",lambda req: gps_posts.append(req.url) if req.method=="POST" else None)
            route=dispatcher.evaluate("vehicle=>OfflineDispatch.get().active.map.paths.find(p=>p.vehicle===vehicle).path",first)
            driver.evaluate("""()=>{navigator.geolocation.watchPosition=(ok,err)=>{window.__fix=ok;return 1;};navigator.geolocation.clearWatch=()=>{};}""")
            driver.locator("#driver-nav-toggle").click()
            driver.evaluate("""p=>window.__fix({coords:{longitude:p[0],latitude:p[1],accuracy:4},timestamp:Date.now()-10000})""",route[0])
            driver.wait_for_function("document.querySelector('.driver-navigation').dataset.state==='matched'")
            assert driver.locator("#driver-nav-distance").inner_text()!="—"
            initial_distance=driver.locator("#driver-nav-distance").inner_text()
            point=[route[0][i]+.25*(route[1][i]-route[0][i]) for i in range(2)]
            driver.evaluate("""p=>window.__fix({coords:{longitude:p[0],latitude:p[1],accuracy:4},timestamp:Date.now()})""",point)
            assert driver.locator("#driver-nav-distance").inner_text()!=initial_distance
            assert driver.locator(".gps-position-marker").count()==1
            assert not any(u.endswith("/position") or u.endswith("/replan") for u in gps_posts)
            if driver.locator("#driver-nav-replan").is_visible() and driver.locator("#driver-nav-replan").is_enabled():
                driver.locator("#driver-nav-replan").click()
                assert driver.locator("#action-confirm-dialog").is_visible()
                assert not any(u.endswith("/replan") for u in gps_posts)
                driver.locator("#action-confirm-cancel").click()
                assert not any(u.endswith("/replan") for u in gps_posts)
            driver.locator("#driver-nav-toggle").click()
            assert driver.locator(".gps-position-marker").count()==0
            driver.evaluate("""()=>{navigator.geolocation.watchPosition=(ok,err)=>{setTimeout(()=>err({code:1}),0);return 2;};}""")
            driver.locator("#driver-nav-toggle").click()
            driver.wait_for_function("document.querySelector('.driver-navigation').dataset.state==='denied'")
            shot(driver,"03-driver-phone.png")
            driver.evaluate("document.querySelector('#driver-map-card').requestFullscreen=undefined")
            driver.locator("#driver-expand").click()
            driver.wait_for_function("document.querySelector('#driver-map-card').classList.contains('expanded-driver-map') && document.querySelector('#driver-map').clientHeight>550")
            shot(driver,"04-driver-expanded.png")
            driver.locator("#driver-expand").click()
            assert driver.locator("#driver-expand").get_attribute("aria-pressed")=="false"
            driver.locator("#driver-sim").click()
            driver.wait_for_function("document.querySelector('#driver-shared').dataset.sharing==='simulation'")
            dispatcher.wait_for_function("document.querySelectorAll('#map .fleet-live-marker').length>0",timeout=45000)
            dispatcher.locator("#dynamic-vehicle").select_option(second_vehicle)
            assert dispatcher.locator("#map .fleet-live-marker").count()==0
            dispatcher.locator("#dynamic-vehicle").select_option("")
            assert dispatcher.locator("#map .fleet-live-marker").count()>0
            dispatcher.locator("#fleet-tracking-panel summary").click()
            assert dispatcher.locator("#map .fleet-live-marker").count()>0
            driver.locator("#driver-stop").click()
            dispatcher.wait_for_function("document.querySelectorAll('#map .fleet-live-marker').length===0",timeout=45000)
            focused_row=dispatcher.locator(f'#dynamic-table tr[data-vehicle="{first}"][data-status="pending"]').first
            focused_id=focused_row.get_attribute("data-stop")
            focused_row.focus()
            assert focused_row.evaluate("el=>document.activeElement===el")
            driver.on("dialog",lambda d:(errors.append("Unexpected native confirmation"),d.dismiss()))
            next_id=driver.locator("#driver-next-stop").inner_text()
            driver.locator("#driver-complete").click()
            assert driver.locator("#driver-completion-id").inner_text()==next_id
            assert driver.locator("#driver-completion-cancel").evaluate("e=>document.activeElement===e")
            assert not any(u.endswith("/complete") for u in gps_posts)
            driver.keyboard.press("Escape")
            assert driver.locator("#driver-completion-confirmation").is_hidden()
            assert driver.locator("#driver-complete").evaluate("e=>document.activeElement===e")
            driver.locator("#driver-complete").click()
            settings_toggle(driver, "#language")
            assert driver.locator("#driver-completion-id").inner_text()==next_id
            assert driver.locator("#driver-completion-submit").inner_text()=="تأكيد"
            driver.set_viewport_size({"width":320,"height":740})
            assert driver.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            settings_toggle(driver, "#language")
            driver_context.set_offline(True)
            driver.wait_for_function("document.querySelector('#driver-completion-confirmation').hidden")
            assert driver.locator("#driver-complete").is_disabled()
            assert not any(u.endswith("/complete") for u in gps_posts)
            driver_context.set_offline(False)
            driver.wait_for_function("!document.querySelector('#driver-complete').disabled")
            driver.locator("#driver-complete").click()
            assert driver.locator("#driver-completion-id").inner_text()==next_id
            shot(driver,"05-driver-confirmation.png")
            driver.locator("#driver-completion-submit").click()
            driver.wait_for_function("document.querySelector('#driver-pending').textContent==='0'")
            assert driver.locator("#driver-progress-complete").evaluate("el=>el.style.width") == "100%"
            dispatcher.wait_for_function("document.querySelector('#metric-stops').textContent.trim()==='1'",timeout=45000)
            assert dispatcher.evaluate("id=>document.activeElement?.dataset.stop===id",focused_id),dispatcher.evaluate("({tag:document.activeElement.tagName,id:document.activeElement.id})")
            assert dispatcher.locator('#fleet-progress-complete').evaluate("el=>el.style.flexBasis") == '50%'
            # After first vehicle advances, the co-located badge shrinks to
            # the remaining depot vehicle and the moved checkpoint is separate.
            assert dispatcher.locator("#map .shared-checkpoint-pin").get_attribute("data-checkpoint-count")=="1"
            assert dispatcher.locator("#map .vehicle-origin-pin:not(.shared-checkpoint-pin)").count()==1
            dispatcher.locator("#dynamic-vehicle").select_option(first)
            assert dispatcher.locator("#metric-stops").inner_text()=="0"
            assert dispatcher.locator("#metric-vehicles").inner_text()=="1"
            assert dispatcher.locator("#metric-vehicles").locator("..").locator("small").inner_text()=="Completed stops"
            assert dispatcher.locator("#dynamic-next-id").inner_text()=="No pending deliveries"
            assert dispatcher.locator("#dynamic-next-eta-field").is_hidden()
            assert dispatcher.locator("#dynamic-cancel-controls").is_hidden()
            assert dispatcher.locator("#metric-finish").locator("..").locator("small").inner_text()=="Last checkpoint"
            dispatcher.locator("#dynamic-vehicle").select_option("")
            assert dispatcher.locator("#metric-stops").inner_text()=="1"
            assert dispatcher.locator("#metric-vehicles").locator("..").locator("small").inner_text()=="Active vehicles"
            dispatcher.locator("#dynamic-status-filter").select_option("completed")
            assert dispatcher.locator("#dynamic-table tr:not([hidden])").count()==1
            assert dispatcher.locator("#dynamic-table tr:not([hidden])").first.get_attribute("data-status")=="completed"
            dispatcher.locator("#dynamic-status-filter").select_option("")
            dispatcher.set_viewport_size({"width":375,"height":812})
            dispatcher.wait_for_timeout(250)
            assert dispatcher.evaluate("""()=>{const m=document.querySelector('.under-map').getBoundingClientRect(),
                 f=document.querySelector('#fleet-overview-panel').getBoundingClientRect(),
                 d=document.querySelector('#dynamic-panel').getBoundingClientRect();
                 return f.top>=m.bottom-1 && d.top>=f.bottom-1;}""")
            assert dispatcher.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            # Phone-width delivery cards keep every field in the reading area,
            # instead of squeezing stop identifiers into single-character lines.
            assert dispatcher.locator("#dynamic-table tr:not([hidden])").first.evaluate("el=>getComputedStyle(el).display==='grid'")
            assert dispatcher.locator("#dynamic-panel .delivery-table-scroll").evaluate("el=>el.scrollWidth<=el.clientWidth+1 && getComputedStyle(el).overflowY==='visible' && el.scrollHeight<=el.clientHeight+1")
            # A phone operator reading a delivery should not jump away just
            # because an incoming refresh rebuilds the schedule rows.
            reading=dispatcher.locator("#dynamic-table tr:not([hidden])").last
            reading.evaluate("e=>e.scrollIntoView({behavior:'instant',block:'center'})")
            before=reading.evaluate("e=>{window.__readingRow=e;return e.getBoundingClientRect().top}")
            dispatcher.locator("#dynamic-refresh").evaluate("e=>e.click()")
            dispatcher.wait_for_function("!window.__readingRow.isConnected")
            assert abs(reading.evaluate("e=>e.getBoundingClientRect().top")-before)<=4
            settings_toggle(dispatcher, "#language")
            assert dispatcher.locator("html").get_attribute("dir")=="rtl"
            assert dispatcher.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert dispatcher.locator("#dynamic-table tr:not([hidden]) td:nth-child(2)").first.get_attribute("data-label")=="المركبة"
            assert dispatcher.locator("#dynamic-panel .delivery-table-scroll").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            dispatcher.locator("#dynamic-vehicle").select_option(second_vehicle)
            dispatcher.wait_for_function("document.querySelector('#metric-vehicles').previousElementSibling.textContent==='النقاط المكتملة'")
            assert dispatcher.locator("#metric-vehicles").inner_text()=="0"
            dispatcher.locator("#dynamic-vehicle").select_option("")
            dispatcher.wait_for_function("document.querySelector('#metric-vehicles').previousElementSibling.textContent==='المركبات النشطة'")
            # No accidental cancellation; after a confirmed cancellation, retain
            # completion and cancellation history but show no next delivery.
            dispatcher.locator("#dynamic-vehicle").select_option(second_vehicle)
            dispatcher.locator("#dynamic-orders summary").first.click()
            assert dispatcher.locator("#dynamic-cancel-controls").is_visible()
            dispatcher.locator("#dynamic-cancel").click()
            assert dispatcher.locator("#action-confirm-subject").inner_text()==dispatcher.locator("#dynamic-cancel-stop").input_value()
            dispatcher.locator("#action-confirm-cancel").click()
            assert dispatcher.locator("#metric-stops").inner_text()=="1"
            dispatcher.locator("#dynamic-cancel").click()
            dispatcher.locator("#action-confirm-submit").click()
            dispatcher.wait_for_function("document.querySelector('#metric-stops').textContent.trim()==='0'")
            assert dispatcher.locator("#dynamic-cancel-controls").is_hidden()
            assert dispatcher.locator("#metric-finish").inner_text()=="—"
            dispatcher.locator("#dynamic-vehicle").select_option("")
            assert dispatcher.locator("#metric-vehicles").inner_text()=="0"
            assert dispatcher.locator("#dynamic-vehicle option").evaluate_all("els=>els.map(e=>e.value)")==chosen
            dispatcher.wait_for_function("document.querySelector('#dynamic-state-text').textContent==='لا توجد توصيلات متبقية'")
            dispatcher.locator("#dynamic-status-filter").select_option("cancelled")
            assert dispatcher.locator("#dynamic-table tr:not([hidden])").count()==1
            assert dispatcher.locator("#dynamic-table tr:not([hidden])").first.get_attribute("data-status")=="cancelled"
            assert not errors, errors
            print("PASS: actual dispatcher planner → optimization → dispatch → private driver link → map tracking → stop completion sync; All vehicles and per-vehicle map selection, independent inline links, mobile layout, Help and Arabic.")
        finally:
            driver_browser.close()
            browser.close()


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--screenshots")
    parser.add_argument("--serve", action="store_true")
    args=parser.parse_args()
    if args.serve:
        with fixture_server() as address:
            print(address,flush=True)
            while True: sleep(1)
    else:
        check(args.screenshots)
