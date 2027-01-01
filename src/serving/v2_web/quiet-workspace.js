/* Workflow-first workspace. Keep existing plan/dispatch
 * handlers and data; only rearrange their presentation. */
"use strict";
(() => {
  if (new URLSearchParams(location.search).get("workspace") === "classic") return;
  const q = id => document.getElementById(id), root = document.documentElement;
  root.dataset.quietWorkspace = "true";
  const make=(tag, cls, text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el};
  const button=(id,label,cls)=>{const el=make("button",cls,label);el.id=id;el.type="button";return el};
  const t = text => window.OptiI18n?.t(text) || text;
  OptiI18n.addTranslations({
    "Overview":"نظرة عامة","Plan routes":"تخطيط المسارات","Delivery operations":"عمليات التوصيل",
    "Plan new routes or manage your current deliveries.":"خطط لمسارات جديدة أو أدر عمليات التوصيل الحالية.",
    "New route plan":"خطة توصيل جديدة","No active dispatch":"لا توجد عملية توصيل نشطة",
    "Prepare a route to begin dispatch.":"جهّز مسارًا لبدء عملية التوصيل.",
    "Open dispatch":"فتح عملية التوصيل","Deliveries remaining":"عمليات توصيل متبقية",
    "View saved routes":"عرض المسارات المحفوظة","Choose your deliveries.":"اختر طلبات التوصيل.",
    "How would you like to add your stops?":"كيف تريد إضافة محطات التوصيل؟",
    "Set up your fleet.":"جهّز أسطول المركبات.","Choose vehicles and optional delivery constraints.":"اختر المركبات وقيود التوصيل الاختيارية.",
    "Fleet & constraints":"المركبات والقيود","Review & dispatch":"المراجعة والتوصيل","Continue":"متابعة",
    "Edit deliveries":"تعديل الطلبات","Edit fleet":"تعديل المركبات","Route details":"تفاصيل المسار","Driver links":"روابط السائقين","View map":"عرض الخريطة",
    "Vehicle":"المركبة","Open planner":"فتح التخطيط","No saved routes yet.":"لا توجد مسارات محفوظة بعد.",
    "Delivery source":"مصدر الطلبات","Sample deliveries":"طلبات تجريبية","Use sample deliveries":"استخدم طلبات تجريبية","Add stops on the map":"أضف المحطات على الخريطة","Upload an existing delivery list.":"حمّل قائمة طلبات موجودة.","Choose delivery locations manually.":"اختر مواقع التوصيل يدويًا.","Select a sample Cairo delivery route.":"اختر مسار توصيل تجريبي في القاهرة.","No route is active.":"لا يوجد مسار نشط.",
    "Choose stops first":"اختر المحطات أولًا","Return to current dispatch":"العودة للتوصيل الحالي",
    "Active dispatch":"عملية توصيل نشطة","Available after the current dispatch ends.":"متاحة بعد انتهاء عملية التوصيل الحالية.","View deliveries":"عرض الطلبات"
  });
  const nav=document.querySelector(".top-nav"), plannerNav=nav.querySelector('[data-page="planner"]');
  const homeNav=button("quiet-home-nav","Overview"), dispatchNav=button("quiet-dispatch-nav","Dispatch");
  nav.prepend(homeNav);plannerNav.after(dispatchNav);
  const settings=q("settings-open"), help=q("help-link"), quickLang=button("quiet-language","العربية","quiet-language");
  quickLang.setAttribute("aria-label","Switch language");
  const headerActions=make("div","quiet-header-actions");settings.before(headerActions);headerActions.append(quickLang,help,settings);
  quickLang.onclick=()=>q("language").click();
  const languageUpdated=()=>{quickLang.textContent=root.lang==="ar"?"English":"العربية";quickLang.dataset.noTranslate="";quickLang.lang=root.lang==="ar"?"en":"ar";quickLang.setAttribute("aria-label",root.lang==="ar"?"التبديل إلى الإنجليزية":"Switch to Arabic")};
  window.addEventListener("optimile-language-change",languageUpdated);languageUpdated();
  const overview=make("section","quiet-overview");overview.id="quiet-overview";overview.hidden=true;
  overview.innerHTML='<header class="quiet-overview-head"><div><h1>Delivery operations</h1><p>Plan new routes or manage your current deliveries.</p></div><button id="quiet-new" class="primary" type="button">New route plan <span aria-hidden="true">＋</span></button></header><div class="quiet-active"><div class="quiet-active-copy"><p class="quiet-active-label" id="quiet-active-label">No active dispatch</p><h2 id="quiet-active-title">Prepare a route to begin dispatch.</h2><p id="quiet-active-meta"></p><button id="quiet-active-action" class="primary" type="button">Open planner <span aria-hidden="true">→</span></button></div><div id="quiet-active-count-wrap" class="quiet-active-count" hidden><strong id="quiet-active-count">—</strong><span>Deliveries remaining</span></div></div><section class="quiet-saved"><h2>Saved routes</h2><div class="quiet-saved-row"><div><strong id="quiet-saved-label">No saved routes yet.</strong></div><button id="quiet-saved-open" type="button">View saved routes <span aria-hidden="true">→</span></button></div></section>';
  q("planner").before(overview);
  const form=q("plan-form"), planner=q("planner"), heading=q("page-title"), subtitle=q("planner-subtitle"), source=form.querySelector(".source-tabs");
  const deliveryGroup=make("div","quiet-delivery-group"), fleetGroup=make("div","quiet-fleet-group");
  source.before(deliveryGroup);
  for(const [key,title,description] of [
    ["catalog","Use sample deliveries","Select a sample Cairo delivery route."],
    ["custom","Import CSV","Upload an existing delivery list."],
    ["manual","Add stops on the map","Choose delivery locations manually."]
  ]){
    const item=source.querySelector('[data-source="'+key+'"]'), old=item.querySelector("span"), copy=make("span","quiet-source-copy");
    copy.append(make("strong",null,title),make("small",null,description));old.replaceWith(copy);
  }
  for(const el of [source,q("input-mode"),q("catalog-fields"),q("custom-fields"),q("manual-fields")])deliveryGroup.append(el);
  q("vehicles").closest(".fleet-stepper").previousElementSibling.before(fleetGroup);
  for(const el of [form.querySelector('label[for="vehicles"]'),q("vehicles").closest(".fleet-stepper"),q("fleet-limit-hint"),q("fleet-options"),form.querySelector(".delivery-window-option")])fleetGroup.append(el);
  const steps=make("nav","quiet-stepbar");steps.setAttribute("aria-label","Route planning stages");
  const d=button("quiet-step-deliveries","Deliveries"), f=button("quiet-step-fleet","Fleet & constraints"), r=button("quiet-step-review","Review & dispatch");
  steps.append(d,f,r);document.querySelector(".config-head").prepend(steps);
  const next=button("quiet-next","Continue","primary quiet-next"), back=button("quiet-back","Edit deliveries","secondary quiet-back"), edit=button("quiet-edit-fleet","Edit fleet","secondary quiet-edit");
  form.append(next,back,edit);
  const reviewDetails=button("quiet-review-details","Route details","secondary");
  reviewDetails.setAttribute("aria-expanded","false");reviewDetails.setAttribute("aria-controls","kpis");form.append(reviewDetails);
  const controls=q("dynamic-controls"), fleet=q("fleet-overview-panel"), metrics=q("kpis");
  const dispatchActions=make("div","quiet-dispatch-actions");
  const tabs=make("div","quiet-dispatch-tabs");tabs.setAttribute("role","group");tabs.setAttribute("aria-label","Dispatch views");
  const tabVehicles=button("quiet-tab-vehicles","Vehicles"),tabDeliveries=button("quiet-tab-deliveries","Deliveries"),tabLinks=button("quiet-tab-links","Driver links"),viewMap=button("quiet-view-map","View map","quiet-view-map secondary");
  tabs.append(tabVehicles,tabDeliveries,tabLinks);
  const detailToggle=button("quiet-route-details","Route details","secondary");detailToggle.setAttribute("aria-expanded","false");detailToggle.setAttribute("aria-controls","kpis");
  controls.prepend(dispatchActions);dispatchActions.append(tabs,viewMap,detailToggle);
  let step="deliveries", tab="vehicles", userEdited=false, detailOpen=false, reviewOpen=false, page="overview", previousStage="";
  const fleetParent=fleet.parentElement, fleetAnchor=document.createComment("fleet original location");fleet.before(fleetAnchor);
  const vehicleSelect=q("dynamic-vehicle"), vehicleLabel=controls.querySelector('label[for="dynamic-vehicle"]'), vehicleAnchor=document.createComment("vehicle original location");vehicleLabel.before(vehicleAnchor);
  let mapSelector=null;
  const mapHeading=document.querySelector(".map-card-heading .map-tools");
  function arrange(dispatch){
    if(dispatch){
      if(metrics.parentElement!==controls)controls.insertBefore(metrics,dispatchActions);
      if(fleet.parentElement!==controls)dispatchActions.after(fleet);
      if(!mapSelector){mapSelector=make("div","quiet-map-selector");mapHeading.prepend(mapSelector);mapSelector.append(vehicleLabel,vehicleSelect)}
      if(detailToggle.parentElement!==controls)fleet.after(detailToggle);
    }else{
      if(fleet.parentElement!==fleetParent)fleetAnchor.after(fleet);
      if(mapSelector){vehicleAnchor.after(vehicleLabel,vehicleSelect);mapSelector.remove();mapSelector=null}
      if(detailToggle.parentElement!==dispatchActions)dispatchActions.append(detailToggle);
      if(step==="review"){
        if(metrics.parentElement!==form.parentElement)form.before(metrics);
      }else if(metrics.parentElement===controls||metrics.parentElement===form.parentElement)placeWorkspaceMetrics();
    }
  }
  compactWorkspace.addEventListener("change",()=>setTimeout(update,0));
  const active=()=>!controls.hidden;
  function updateOverview(){
    const a=active(), pending=q("metric-stops").textContent.trim(), finish=q("metric-finish").textContent.trim(), count=q("saved-count").textContent.trim();
    q("quiet-active-label").textContent=t(a?"Active dispatch":"No active dispatch");
    q("quiet-active-title").textContent=t(a?"Manage dispatch":"Prepare a route to begin dispatch.");
    q("quiet-active-meta").textContent=a?finish+" · "+t("Expected finish"):"";
    q("quiet-active-count-wrap").hidden=!a;q("quiet-active-count").textContent=pending;
    q("quiet-active-action").textContent=t(a?"Open dispatch":"Open planner")+" →";
    q("quiet-new").textContent=t("New route plan")+" ＋";q("quiet-new").hidden=a;q("quiet-active-action").hidden=!a;
    q("quiet-saved-label").textContent=count==="0"?t("No saved routes yet."):count+" "+t("Saved routes");q("quiet-saved-open").disabled=q("saved-link").disabled;
  }
  function selectPage(name){
    page=name;
    if(name==="overview"){
      for(const id of ["planner","saved-panel","workspace-guide"])q(id).hidden=true;
      overview.hidden=false;updateOverview();window.scrollTo({top:0,behavior:"instant"});
    }else{
      overview.hidden=true;
      if(name==="dispatch"&&!active()){step="deliveries";showPage("planner");page="planner"}
      else showPage(name==="dispatch"?"planner":name);
    }
    update();
  }
  function setStep(value){step=value;userEdited=value!=="review";update();setTimeout(()=>DispatchMap.resize(),80);window.scrollTo({top:0,behavior:"instant"})}
  function update(){
    const dispatch=active(), isReady=!metrics.hidden&&!q("manifest-link").hidden;
    if(dispatch)step="dispatch";else if(step==="dispatch"){step=isReady?"review":"deliveries";userEdited=false}
    else if(isReady&&!userEdited)step="review";
    else if(!isReady&&step==="review")step="deliveries";
    arrange(dispatch);planner.dataset.quietStage=step;planner.dataset.quietTab=tab;
    if(previousStage!==step){previousStage=step;if(step==="review"||step==="dispatch")setTimeout(()=>{DispatchMap.resize();DispatchMap.fit()},120);}
    planner.dataset.quietDetails=String(detailOpen);planner.dataset.quietReviewDetails=String(reviewOpen);
    planner.dataset.quietInput=q("input-mode").value;
    for(const [el,name] of [[d,"deliveries"],[f,"fleet"],[r,"review"]]){el.classList.toggle("active",step===name);el.setAttribute("aria-current",step===name?"step":"false");if(name==="review")el.disabled=!isReady}
    const formVisible=!form.hidden;
    if(formVisible){
      const text=step==="deliveries"?["Choose your deliveries.","How would you like to add your stops?"]:step==="fleet"?["Set up your fleet.","Choose vehicles and optional delivery constraints."]:["Routes ready","Review the schedule or start dispatch."];
      heading.textContent=t(text[0]);subtitle.textContent=t(text[1]);
    }
    next.hidden=step!=="deliveries";next.disabled=q("run").disabled;f.disabled=q("run").disabled&&!isReady;back.hidden=step!=="fleet";edit.hidden=step!=="review";reviewDetails.hidden=step!=="review";reviewDetails.setAttribute("aria-expanded",String(reviewOpen));
    deliveryGroup.hidden=step!=="deliveries";fleetGroup.hidden=step!=="fleet";
    for(const [el,key] of [[tabVehicles,"vehicles"],[tabDeliveries,"deliveries"],[tabLinks,"links"]]){el.classList.toggle("active",tab===key);el.setAttribute("aria-pressed",String(tab===key))}
    detailToggle.setAttribute("aria-expanded",String(detailOpen));
    const name=overview.hidden?(q("saved-panel").hidden?(q("workspace-guide").hidden?(dispatch?"dispatch":"planner"):"help"):"saved"):"overview";
    for(const [el,key] of [[homeNav,"overview"],[plannerNav,"planner"],[dispatchNav,"dispatch"],[q("saved-link"),"saved"],[help,"help"]]){el.classList.toggle("active",name===key); if(name===key)el.setAttribute("aria-current","page");else el.removeAttribute("aria-current")}
    // Existing application uses one shared planner surface; keep stable labels.
    if(plannerNav.dataset.phase!=="quiet"){plannerNav.dataset.phase="quiet";plannerNav.textContent="Plan routes"}
    if(!overview.hidden)updateOverview();
  }
  const setTab=(value)=>{tab=value;update();if(value==="links"){q("fleet-tracking-panel").open=true;q("fleet-tracking-panel").scrollIntoView({block:"nearest"})}else if(value==="deliveries")q("dynamic-panel").scrollIntoView({block:"nearest"})};
  homeNav.onclick=()=>selectPage("overview");dispatchNav.onclick=()=>selectPage("dispatch");
  plannerNav.addEventListener("click",()=>{overview.hidden=true;step=active()?"dispatch":"deliveries";userEdited=false;update()});
  q("quiet-new").onclick=q("quiet-active-action").onclick=()=>selectPage(active()?"dispatch":"planner");
  q("quiet-saved-open").onclick=()=>selectPage("saved");
  d.onclick=()=>setStep("deliveries");f.onclick=()=>setStep("fleet");r.onclick=()=>setStep("review");
  next.onclick=()=>setStep("fleet");back.onclick=()=>setStep("deliveries");edit.onclick=()=>setStep("fleet");
  form.addEventListener("submit",()=>{userEdited=false;step="fleet"});
  q("input-mode").addEventListener("change",update);source.addEventListener("click",()=>setTimeout(update,0));
  reviewDetails.onclick=()=>{reviewOpen=!reviewOpen;update()};viewMap.onclick=()=>document.querySelector(".map-panel").scrollIntoView({block:"start",behavior:scrollBehavior()});detailToggle.onclick=()=>{detailOpen=!detailOpen;update()};tabVehicles.onclick=()=>setTab("vehicles");tabDeliveries.onclick=()=>setTab("deliveries");tabLinks.onclick=()=>setTab("links");
  q("fleet-shortcut").addEventListener("click",()=>{tab="links";update()},true);
  window.addEventListener("optimile-page-change",()=>{overview.hidden=true;update()});
  window.addEventListener("optimile-language-change",update);
  const watcher=new MutationObserver(()=>queueMicrotask(update));
  for(const el of [controls,metrics,q("manifest-link"),q("dynamic-start"),q("run"),q("saved-count"),q("saved-link"),plannerNav])watcher.observe(el,{attributes:true,attributeFilter:["hidden","disabled","data-phase"],childList:el===q("saved-count")});
  for(const id of ["metric-stops","metric-finish","metric-vehicles"])watcher.observe(q(id),{childList:true,characterData:true,subtree:true});
  // Start in the workflow-first workspace. The classic layout remains available for comparison.
  selectPage("overview");
})();
