/* Interactive, local checkpoint simulation, separate from the normal planner. */
"use strict";
window.DynamicDispatch = (() => {
  let initial = null,
    session = null,
    busy = false,
    orderPoint = null,
    trafficPoint = null,
    nextAutoAt = 0,
    nextManualAt = 0,
    picking = false,
    pickKind = null,
    storageAvailable = false;
  // Deliberate developer-only test surface; ordinary dispatches only show live controls.
  q("dynamic-test-traffic").hidden =
    new URLSearchParams(location.search).get("traffic_test") !== "1";
  const defaultLabels = [
    "Total duration",
    "Total drive",
    "Total service",
    "Expected finish",
    "Stops",
    "Vehicles",
  ];
  const dynamicLabels = [
    "Remaining duration",
    "Remaining drive",
    "Remaining service",
    "Expected finish",
    "Pending stops",
    "Active vehicles",
  ];
  const setLabels = (labels) =>
    q("kpis")
      .querySelectorAll("small")
      .forEach((x, i) => {
        if(x.dataset.metricLabel!==labels[i]){
          x.dataset.metricLabel=labels[i];
          x.textContent=labels[i];
        }
      });
  const json = (body, method = "POST") => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const basePath = () =>
    "/api/v2/dynamic/" + encodeURIComponent(session.session_id);
  // Desktop: place deliveries under the map, independently of the taller
  // controls column. Mobile: retain the original natural reading/tab order
  // (controls, map, fleet, deliveries) without CSS-reordering focusable items.
  const narrowLayout = window.matchMedia("(max-width: 760px)");
  const layout = document.querySelector("#planner .planner-layout");
  const mapColumn = layout.querySelector(".workspace");
  const deliveriesPanel = q("dynamic-panel");
  function placeDeliveries() {
    const target = narrowLayout.matches ? layout.parentElement : mapColumn;
    if (deliveriesPanel.parentElement === target) return;
    const focused = deliveriesPanel.contains(document.activeElement) ? document.activeElement : null;
    if (narrowLayout.matches) layout.after(deliveriesPanel);
    else mapColumn.append(deliveriesPanel);
    focused?.focus({preventScroll:true});
  }
  placeDeliveries();
  narrowLayout.addEventListener("change", placeDeliveries);
  const offline = window.OfflineDispatch;
  const canRemote = () => offline.online() && !offline.blocked && !offline.get()?.queue?.length;
  const setPlan = (data) => {
    if (session || busy) return;
    initial = data?.status === "feasible" && data.dynamic_seed ? data : null;
    q("dynamic-start").hidden = !initial;
    q("dynamic-start").disabled = !offline.online();
  };
  function selected() {
    return session?.fleet.find((v) => v.vehicle === q("dynamic-vehicle").value);
  }
  function updateDispatchKPIs(vehicle) {
    if(!session)return;
    const m=session.metrics;
    const pending = vehicle ? vehicle.pending : m.pending;
    const completed = vehicle ? vehicle.completed : session.completed.length;
    const labels = [...dynamicLabels];
    if (!vehicle) {
      labels[0] = "Fleet work left";
      labels[1] = "Total drive left";
      labels[2] = "Total service left";
      labels[3] = "Last vehicle finish";
    }
    if (!pending) labels[3] = "Last checkpoint";
    if (vehicle) labels[5] = "Completed stops";
    setLabels(labels);
    for (const [id, explanation] of [
      ["metric-total", vehicle ? "Remaining duty time of this vehicle, including driving, service and waiting." :
        "Sum of remaining vehicle duty time, including driving, service and waiting."],
      ["metric-drive", vehicle ? "Remaining driving time of this vehicle." : "Total remaining driving time across vehicles."],
      ["metric-service", vehicle ? "Remaining service time of this vehicle." : "Total remaining service time across vehicles."],
      ["metric-finish", pending ? (vehicle ? "Estimated finish time of this vehicle." : "Clock time when the last vehicle finishes") :
        "Last estimated delivery checkpoint; not a measured arrival."],
    ]) {
      const card = q(id).closest("article");
      if (card.dataset.explanation !== explanation) {
        card.dataset.explanation = explanation;
        card.title = explanation;
      }
    }
    const finish = (seconds) => pending || completed ? clockETA(seconds,session.departure_time) : "—";
    // Fleet duty time is a sum; fleet finish is the latest vehicle finish.
    // A selected vehicle uses only its own remaining checkpoint and schedule.
    setKPIs(vehicle ? [
      duration(Math.max(0,vehicle.finish_seconds-vehicle.ready_seconds)),
      duration(vehicle.drive_seconds),
      duration(vehicle.schedule.reduce((sum,row)=>sum+(row.service_seconds||0),0)),
      finish(vehicle.pending ? vehicle.finish_seconds : vehicle.ready_seconds),
      num(vehicle.pending),
      num(vehicle.completed)
    ] : [
      duration(m.remaining_duration_seconds),duration(m.remaining_drive_seconds),
      duration(m.remaining_service_seconds),finish(m.finish_seconds),
      num(m.pending),num(m.active_vehicles)
    ]);
  }
  function filterDeliveryTable() {
    const vehicle = q("dynamic-vehicle").value;
    const status = q("dynamic-status-filter").value;
    const search = q("dynamic-stop-filter").value.trim().toLocaleLowerCase();
    let shown = 0, total = 0;
    for (const row of q("dynamic-table").rows) {
      const inVehicle = !vehicle || row.dataset.vehicle === vehicle;
      if (inVehicle) total++;
      row.hidden = !inVehicle || (status && row.dataset.status !== status) ||
        (search && !row.dataset.stop.toLocaleLowerCase().includes(search));
      if (!row.hidden) shown++;
    }
    q("dynamic-table-empty").hidden = shown > 0;
    const count = num(shown) + " / " + num(total) + " stops";
    const counter = q("dynamic-visible-stops");
    if (counter.dataset.count !== count) {
      counter.dataset.count = count;
      counter.textContent = count;
    }
  }
  window.addEventListener("optimile-locate-delivery",event=>{
    if(!event.detail.dynamic || !session)return;
    const row=[...q("dynamic-table").rows].find(r=>r.dataset.stop===event.detail.id);
    if(!row)return;
    if(row.hidden){
      const filter=q("dynamic-vehicle");
      if(filter.value && filter.value!==row.dataset.vehicle){
        filter.value=row.dataset.vehicle;
        filter.dispatchEvent(new Event("change"));
      }
      q("dynamic-stop-filter").value="";
      q("dynamic-status-filter").value="";
      filterDeliveryTable();
    }
    locateDeliveryRow(row);
  });
  q("dynamic-stop-filter").addEventListener("input", filterDeliveryTable);
  q("dynamic-status-filter").addEventListener("change", filterDeliveryTable);
  function orderCapacity(v=selected()) {
    const volume=q("dynamic-volume"), largest=q("dynamic-largest");
    const cm3=volume.valueAsNumber*1000, largestCm3=largest.valueAsNumber*1000;
    const validVolume=Number.isFinite(cm3) && cm3>=10;
    const knownSpace=v && Number.isFinite(v.available_cm3);
    const noSpace=knownSpace && v.available_cm3<10;
    const tooLarge=knownSpace && validVolume && Math.ceil(cm3)>v.available_cm3;
    const invalidLargest=largest.value!=="" && validVolume && largestCm3>cm3;
    const message=v ? noSpace ? "This vehicle has no free capacity for another delivery." :
      tooLarge ? "Delivery volume exceeds this vehicle's free capacity." :
      invalidLargest ? "Largest parcel cannot exceed total delivery volume." : "" : "";
    const hint=q("dynamic-order-capacity");
    if(hint.dataset.message!==message){hint.dataset.message=message;hint.textContent=message;}
    hint.hidden=!message;
    volume.setAttribute("aria-invalid",String(Boolean(tooLarge)));
    largest.setAttribute("aria-invalid",String(Boolean(invalidLargest)));
    const remote=canRemote();
    q("dynamic-pick-order").disabled=busy||!remote||!v||Boolean(noSpace);
    const allowed=Boolean(v && validVolume && !noSpace && !tooLarge && !invalidLargest);
    q("dynamic-add").disabled=busy||!remote||!orderPoint||!allowed;
    return allowed;
  }
  q("dynamic-volume").addEventListener("input",()=>{if(session)orderCapacity();});
  q("dynamic-largest").addEventListener("input",()=>{if(session)orderCapacity();});
  function vehicleControls() {
    const v = selected();
    const all = !v;
    q("fleet-overview-hint").hidden = !all;
    q("dynamic-vehicle-summary").hidden = all;
    // Keep the action discoverable even in the fleet-wide view;
    // editing itself always remains scoped to one selected vehicle.
    q("dynamic-orders-hint").hidden = !all;
    q("dynamic-add-form").hidden = all;
    q("dynamic-cancel-controls").hidden = !v?.pending;
    const dispatchStatus = q("dynamic-state-text");
    const statusLabel = session.metrics.pending ? "Dispatch active" : "No pending deliveries";
    if (dispatchStatus.dataset.label !== statusLabel) {
      dispatchStatus.dataset.label = statusLabel;
      dispatchStatus.textContent = statusLabel;
    }
    updateDispatchKPIs(v);
    filterDeliveryTable();
    q("dynamic-fleet-cards").querySelectorAll(".vehicle-card").forEach(card => {
      card.setAttribute("aria-pressed", String(!all && card.dataset.vehicle === v.vehicle));
    });
    const swatch = q("dynamic-vehicle-color");
    swatch.hidden = all;
    if(v) swatch.style.backgroundColor = v.color;
    const stopSelect = q("dynamic-cancel-stop");
    const old = stopSelect.value;
    stopSelect.replaceChildren();
    for (const row of v?.schedule || []) {
      const option = el("option", null, "#" + row.order + " · " + row.stop_id);
      option.value = row.stop_id;
      option.dataset.noTranslate = "";
      option.dir = "auto";
      stopSelect.append(option);
    }
    if ([...stopSelect.options].some((o) => o.value === old))
      stopSelect.value = old;
    const next = v?.schedule[0];
    const nextId = q("dynamic-next-id");
    // Delivery IDs are user data, including IDs that resemble UI strings.
    // Only translate the empty-state label; preserve the exact identifier.
    nextId.toggleAttribute("data-no-translate", Boolean(next));
    if (next) nextId.dir = "auto"; else nextId.removeAttribute("dir");
    nextId.textContent = next ? "#" + next.order + " · " + next.stop_id : "No pending deliveries";
    q("dynamic-next-label").hidden = !next;
    q("dynamic-next-eta-field").hidden = !next;
    q("dynamic-next-eta").textContent = next ? clockETA(next.arrival_seconds,session.departure_time) : "—";
    q("dynamic-free-capacity").textContent = v ? num(v.available_cm3 / 1000, 1) + " L" : "—";
    const selectingOrder = picking && pickKind === "order";
    q("dynamic-pick-order").setAttribute(
      "aria-pressed",
      String(selectingOrder),
    );
    q("dynamic-pick-order").textContent = selectingOrder
      ? "Click a location on the map…"
      : orderPoint
        ? "Change delivery location"
        : "Pick delivery location";
    q("dynamic-order-point").classList.toggle(
      "location-selected",
      Boolean(orderPoint),
    );
    const remote = canRemote();
    q("fleet-shortcut").disabled = busy || !remote;
    q("dynamic-orders").inert = !remote;
    orderCapacity(v);
    q("dynamic-cancel").disabled = busy || !remote || !v?.pending;
    q("dynamic-refresh").disabled = busy || !navigator.onLine;
    if (!remote || (all && picking && pickKind === "order")) {
      DispatchMap.cancelPick();
      picking = false;
      pickKind = null;
    }
    trafficControls();
    window.FleetTracking?.setDispatch(session, !busy && remote && !picking, () => sync(true, true));
  }
  // Keep traffic status readable offline and do not rewrite identical text
  // every second: the countdown is the only element that needs that cadence.
  function trafficText(id, value) {
    const node = q(id);
    if (node.textContent !== value && node.textContent !== window.OptiI18n.t(value))
      node.textContent = value;
  }
  function trafficControls() {
    if (!session) return;
    const remote = canRemote();
    const live = session.traffic.source === "tomtom";
    const simulated = session.traffic.source === "simulated";
    const control = session.traffic_control || {};
    const pending = Boolean(session.metrics.pending);
    const sampledDate = live ? new Date(session.traffic.sampled_at) : null;
    const expired = live && (!Number.isFinite(sampledDate.getTime()) || Date.now() - sampledDate.getTime() > 900000);
    const paused = !remote || !pending;
    const enabled = session.auto_live || live;
    const state = q("dynamic-traffic-state");
    const [label, tone] = !remote ? ["Paused", "muted"]
      : simulated ? ["Test congestion", "warning"]
      : control.quota_exhausted ? ["Refresh limit reached", "warning"]
      : expired ? ["Previous traffic estimate", "warning"]
      : enabled && (session.auto_error || control.error) ? ["Last update failed", "warning"]
      : live ? ["Sampled live traffic", "live"]
      : session.auto_live ? ["Awaiting traffic update", "muted"]
      : ["Static estimates", "muted"];
    trafficText("dynamic-traffic-state", label);
    state.dataset.tone = tone;

    // Keep the disclosure operable when offline; disable all mutation controls.
    // A sampled plan can still be switched to static even if its source later
    // becomes unavailable or the free refresh limit is exhausted.
    q("dynamic-auto").checked = enabled;
    q("dynamic-auto").disabled =
      busy || !remote || (!enabled && (!session.live_available || control.quota_exhausted || !pending));
    const manualWait = Math.max(0, Math.ceil((nextManualAt - Date.now()) / 1000));
    q("dynamic-live").hidden = !remote || !enabled || control.manual_refresh_allowed === false;
    q("dynamic-live").disabled =
      busy || !remote || !session.live_available || !pending || manualWait > 0 || control.quota_exhausted;
    trafficText("dynamic-live", manualWait > 0 ? "Refresh in " + manualWait + "s" : "Refresh now");
    for (const id of ["dynamic-pick-traffic", "dynamic-radius", "dynamic-slowdown"])
      q(id).disabled = busy || paused;
    q("dynamic-apply-traffic").disabled = busy || paused || !trafficPoint || (picking && pickKind === "traffic");
    q("dynamic-clear-traffic").hidden = !simulated;
    q("dynamic-clear-traffic").disabled = busy || !remote || !simulated;
    const selecting = picking && pickKind === "traffic";
    q("dynamic-pick-traffic").setAttribute("aria-pressed", String(selecting));
    trafficText("dynamic-pick-traffic", selecting ? "Click a location on the map…" :
      trafficPoint ? "Change congestion area" : "Choose congestion area on map");

    if (!remote) {
      trafficText("dynamic-live-info", "Offline or unsynced progress · live traffic and order changes are paused.");
      return;
    }
    const pieces = [];
    if (simulated) pieces.push("Test congestion active; live traffic off.");
    else if (live) {
      if (Number.isFinite(sampledDate.getTime()))
        pieces.push("Last update " + sampledDate.toLocaleTimeString());
      if (expired) {
        if (session.auto_live && !control.quota_exhausted)
          pieces.push(control.manual_refresh_allowed === false ? "Snapshot expired — waiting for automatic update." : "Snapshot expired — refresh before replanning.");
        else pieces.push("Snapshot expired — switch to static estimates before replanning.");
      } else if (session.auto_live && pending && !control.quota_exhausted) {
        const seconds = Math.max(0, Math.ceil((nextAutoAt - Date.now()) / 1000));
        pieces.push("Next update in " + Math.ceil(seconds / 60) + " min");
      }
      if (session.traffic.reordered_vehicles !== undefined)
        pieces.push(session.traffic.reordered_vehicles + " delivery sequences changed");
      if ((!session.auto_live || control.quota_exhausted) && pending) pieces.push("Automatic traffic updates paused.");
      if (!session.recovered_checkpoint) {
        const scope = (expired ? "Previous traffic estimate" : "Sampled live traffic") +
          (Number.isFinite(sampledDate.getTime()) ? " · " + sampledDate.toLocaleTimeString() : "") +
          (control.quota_exhausted ? " · Refresh limit reached" : "");
        trafficText("map-data-scope", scope);
      }
    } else if (session.auto_live)
      pieces.push("Live updates enabled; static estimates until a successful snapshot.");
    else
      pieces.push(session.live_available && !control.quota_exhausted
        ? "Using static road estimates. Enable live traffic to update automatically."
        : "Static road estimates");
    if (!session.live_available)
      pieces.push("Live traffic is not configured. See the project setup guide.");
    if (control.quota_exhausted) pieces.push("Refresh limit reached");
    if (session.auto_live && !pending) pieces.push("All deliveries processed; automatic updates paused.");
    if (session.auto_error || (enabled && control.error))
      pieces.push(session.auto_error || control.error);
    trafficText("dynamic-live-info", pieces.join(" · "));
  }
  function setBusy(value) {
    busy = value;
    if (value) {
      window.FleetTracking?.setRemote(false);
    }
    for (const control of q("dynamic-controls").querySelectorAll(
      "button,input,select",
    ))
      control.disabled = value;
    q("dynamic-start").disabled = value || !offline.online();
    q("dynamic-refresh").disabled = value || !navigator.onLine;
    q("plan-form").inert = value || Boolean(session) || !offline.online();
    q("saved-link").disabled = value || Boolean(session);
    q("reset-routes").disabled = value || Boolean(session);
    q("replay-routes").disabled = value || Boolean(session);
    if (!value && session) vehicleControls();
  }
  function eventLog(message, error = false) {
    q("dynamic-event-log").textContent = message;
    notice(message, error);
  }
  // Order feedback belongs to the operator's current vehicle, not the
  // global fleet notice. Never carry a prior vehicle's result into a new one.
  function orderFeedback(message="", error=false, state="") {
    const box=q("dynamic-order-feedback");
    box.textContent=message;
    box.hidden=!message;
    box.dataset.state=error?"error":state;
  }
  function render(data, preserveView = false) {
    const sameSession = session?.session_id === data.session_id;
    // A driver can complete a stop while the dispatcher is reading its row.
    // Retain keyboard focus by the canonical identity, not the old DOM node.
    const tableViewport=q("dynamic-table").closest(".delivery-table-scroll");
    const tableTop=sameSession?tableViewport.scrollTop:0;
    // Mobile delivery cards scroll with the document. A background sync can
    // replace every row, so retain the visible delivery rather than a
    // numeric scroll position when the operator is reading the list.
    const phoneAnchors=[];
    if(sameSession&&narrowLayout.matches){
      const rect=tableViewport.getBoundingClientRect();
      const top=Math.max(0,document.querySelector(".topbar")?.getBoundingClientRect().bottom||0);
      if(rect.bottom>top&&rect.top<innerHeight){
        for(const row of q("dynamic-table").rows){
          if(row.hidden||!row.dataset.stop)continue;
          const bounds=row.getBoundingClientRect();
          if(bounds.bottom>top&&bounds.top<innerHeight){
            phoneAnchors.push({stop:row.dataset.stop,status:row.dataset.status,top:bounds.top});
            if(phoneAnchors.length>=3)break;
          }
        }
      }
    }
    const fleetTop=sameSession?q("dynamic-fleet-cards").scrollTop:0;
    const focused=sameSession?document.activeElement:null;
    const focusedStop=focused?.closest("#dynamic-table tr[data-stop]")?.dataset.stop;
    const focusedVehicle=focused?.closest("#dynamic-fleet-cards .vehicle-card")?.dataset.vehicle;
    if(!sameSession)orderFeedback();
    session = data;
    nextAutoAt =
      Date.now() + Math.max(0, data.next_refresh_seconds || 0) * 1000;
    nextManualAt =
      Date.now() + Math.max(0, data.manual_refresh_seconds || 0) * 1000;
    q("planner-traffic-refresh").hidden = true;
    q("plan-form").hidden = true;
    q("dynamic-controls").hidden = false;
    q("dynamic-panel").hidden = false;
    q("fleet-overview-panel").hidden = false;
    q("manifest-panel").hidden = true;
    q("draft-panel").hidden = true;
    q("dynamic-start").hidden = true;
    q("manifest-link").hidden = true;
    q("reset-routes").hidden = true;
    q("page-title").textContent = "Manage dispatch";
    const workspaceTab = document.querySelector('nav button[data-page="planner"]');
    if (workspaceTab.dataset.phase !== "dispatch") {
      workspaceTab.dataset.phase = "dispatch";
      workspaceTab.textContent = "Dispatch";
    }
    q("planner-subtitle").textContent =
      "Manage deliveries and track your fleet.";
    q("kpis").hidden = false;
    const m = data.metrics;
    q("map-stage").textContent = "Dynamic dispatch · " + m.pending + " pending";
    const t = data.traffic;
    q("map-data-scope").textContent =
      t.source === "simulated"
        ? "Simulated congestion · " +
          t.multiplier +
          "× within area · " +
          duration(m.traffic_delay_seconds) +
          " estimated added delay"
        : t.source === "tomtom"
          ? "Sampled live traffic · " + new Date(t.sampled_at).toLocaleTimeString()
          : "Cairo pilot · Travel estimates";
    if (!canRemote() || (data.recovered_checkpoint && data.traffic.source === "tomtom"))
      q("map-data-scope").textContent = "Saved travel estimates · await a fresh traffic update.";
    q("dynamic-progress").textContent =
      data.completed.length +
      " completed · " +
      data.pending.length +
      " pending · " +
      data.cancelled.length +
      " cancelled";
    const totalStops = data.completed.length + data.pending.length + data.cancelled.length;
    q("fleet-progress-complete").style.flexBasis = (totalStops ? 100 * data.completed.length / totalStops : 0) + "%";
    q("fleet-progress-cancelled").style.flexBasis = (totalStops ? 100 * data.cancelled.length / totalStops : 0) + "%";
    // Keep working vehicles and their delivery history, not unassigned reserve vehicles.
    const historyVehicles = new Set((data.history || []).map(row => row.vehicle));
    const operationalFleet = data.fleet.filter(v => v.pending || v.completed || historyVehicles.has(v.vehicle) || v.reserved_cancelled_cm3);
    const operationalIds = new Set(operationalFleet.map(v => v.vehicle));
    const vehicleSelect = q("dynamic-vehicle"),
      old = sameSession ? vehicleSelect.value : "";
    vehicleSelect.replaceChildren();
    if(operationalFleet.length !== 1) {
      const allOption = el("option", null, "All vehicles");
      allOption.value = "";
      vehicleSelect.append(allOption);
    }
    const cards = q("dynamic-fleet-cards");
    cards.replaceChildren();
    for (const v of operationalFleet) {
      const option = el("option", null, v.vehicle);
      option.value = v.vehicle;
      vehicleSelect.append(option);
      const card = el("button", "vehicle-card");
      card.type = "button";
      card.dataset.vehicle = v.vehicle;
      card.setAttribute("aria-pressed", "false");
      card.style.setProperty("--vehicle", v.color);
      card.append(
        el("strong", null, v.vehicle),
        el(
          "span",
          null,
          v.pending + " remaining · " + v.completed + " completed",
        ),
        el(
          "small",
          null,
          "Free capacity " + num(v.available_cm3 / 1000, 1) + " L",
        ),
        el(
          "small",
          null,
          "Expected finish " + clockETA(v.finish_seconds, data.departure_time),
        ),
      );
      const progress = el("div", "vehicle-progress-rail");
      progress.setAttribute("aria-hidden", "true");
      const completed = el("span");
      completed.style.width = (v.pending + v.completed ? 100 * v.completed / (v.pending + v.completed) : 0) + "%";
      progress.append(completed);
      card.append(progress);
      card.onclick = () => {
        vehicleSelect.value = v.vehicle;
        vehicleSelect.dispatchEvent(new Event("change"));
        vehicleSelect.focus({preventScroll:true});
        q("dynamic-controls").scrollIntoView({
          behavior: scrollBehavior(),
          block: "start",
        });
      };
      cards.append(card);
    }
    if ([...vehicleSelect.options].some((o) => o.value === old))
      vehicleSelect.value = old;
    if (!sameSession) {
      q("dynamic-stop-filter").value = "";
      q("dynamic-status-filter").value = "";
    }
    const rows = q("dynamic-table");
    rows.replaceChildren();
    for (const row of data.pending) {
      const tr = el("tr", "stop-row");
      tr.dataset.vehicle = row.vehicle;
      tr.dataset.status = "pending";
      tr.dataset.stop = row.stop_id;
      tr.tabIndex = 0;
      for (const x of [
        row.order,
        row.vehicle,
        row.stop_id,
        row.packages,
        clockETA(row.arrival_seconds, data.departure_time),
        mins(row.service_seconds),
        row.has_time_window
          ? clockETA(row.tw_start_h * 3600, data.departure_time) +
            "–" +
            clockETA(row.tw_end_h * 3600, data.departure_time)
          : "Anytime",
      ])
        tr.append(el("td", null, String(x)));
      const status = el("td"),
        late = row.lateness_seconds > 0;
      status.append(
        el(
          "span",
          "stop-pill " + (late ? "late" : "neutral"),
          late ? "Late estimate" : "Pending",
        ),
      );
      tr.append(status);
      tr.onclick = () => DispatchMap.focusStop(row.stop_id);
      tr.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          DispatchMap.focusStop(row.stop_id);
        }
      };
      decorateDeliveryRow(tr,["Order","Vehicle",null,"Parcels","ETA","Service","Window",null]);
      rows.append(tr);
    }
    for (const row of data.history || []) {
      const tr = el("tr");
      tr.dataset.vehicle = row.vehicle;
      tr.dataset.status = row.status === "completed" ? "completed" : "cancelled";
      tr.dataset.stop = row.stop_id;
      for (const x of [
        row.order ?? "—",
        row.vehicle,
        row.stop_id,
        String(row.packages),
        "—",
        "—",
        "—",
      ])
        tr.append(el("td", null, x));
      const cell = el("td"),
        completed = row.status === "completed";
      cell.append(
        el(
          "span",
          "stop-pill " + (completed ? "ontime" : "neutral"),
          completed
            ? "Completed · " +
                clockETA(row.checkpoint_seconds, data.departure_time)
            : "Cancelled",
        ),
      );
      tr.append(cell);
      decorateDeliveryRow(tr,["Order","Vehicle",null,"Parcels","ETA","Service","Window",null]);
      rows.append(tr);
    }
    DispatchMap.configureCoverage(catalog?.routing_bounds, true);
    if (!offline.online()) DispatchMap.useOffline();
    DispatchMap.render({...data, fleet: operationalFleet,
      stops: data.stops.filter(p => !p.vehicle_origin || operationalIds.has(p.vehicle))},
      false, false, preserveView);
    if (orderPoint) DispatchMap.showPickedPoint(orderPoint.lat, orderPoint.lng);
    vehicleControls();
    if(sameSession){
      if(narrowLayout.matches){
        for(const anchor of phoneAnchors){
          const row=[...rows.rows].find(r=>r.dataset.stop===anchor.stop&&r.dataset.status===anchor.status&&!r.hidden);
          if(row){
            const delta=row.getBoundingClientRect().top-anchor.top;
            if(Math.abs(delta)>1)window.scrollBy({top:delta,left:0,behavior:"instant"});
            break;
          }
        }
      }else tableViewport.scrollTop=tableTop;
      q("dynamic-fleet-cards").scrollTop=fleetTop;
      if(document.activeElement===document.body||document.activeElement===document.documentElement){
        let target=focusedStop? [...rows.rows].find(row=>row.dataset.stop===focusedStop && !row.hidden)
          : focusedVehicle? [...cards.children].find(card=>card.dataset.vehicle===focusedVehicle):null;
        if((focusedStop||focusedVehicle) && !target)target=q("dynamic-stop-filter");
        if(target){
          if(target.tagName==="TR"&&!target.hasAttribute("tabindex"))target.tabIndex=-1;
          target.focus({preventScroll:true});
          target.scrollIntoView({behavior:"instant",block:"nearest",inline:"nearest"});
        }
      }
    }
  }
  async function begin() {
    if (!initial || busy || session || isSolving || !offline.online()) return;
    setBusy(true);
    notice("Starting dispatch…");
    try {
      const data = await api(
        "/api/v2/dynamic/start",
        json({ seed: initial.dynamic_seed }),
      );
      orderPoint = trafficPoint = null;
      try {
        await offline.flush();
        await offline.storeActive(data, initial, catalog);
        storageAvailable = true;
      } catch {
        storageAvailable = false;
      }
      q("dynamic-order-point").textContent =
        "Click a street on the map to place a new delivery.";
      q("dynamic-traffic-point").textContent = "No area selected";
      render(data);
      eventLog(
        storageAvailable
          ? (data.checkpoint_persistent
            ? "Saved for offline use."
            : "Dispatch saved on this device. If server recovery fails, export offline progress.")
          : "Dispatch started online. Offline storage is unavailable on this device.",
      );
    } catch (err) {
      notice(err.message, true);
    } finally {
      setBusy(false);
    }
  }
  async function send(event, message) {
    if (!session || busy || !canRemote()) return false;
    setBusy(true);
    picking = false;
    pickKind = null;
    DispatchMap.cancelPick();
    const previousRevision = session.revision;
    const isOrder=event.kind==="add"||event.kind==="cancel";
    const report=(value,error=false)=>{
      if(isOrder){
        q("dynamic-event-log").textContent=value;
        orderFeedback(value,error,error?"":"success");
      }else eventLog(value,error);
    };
    const trafficUpdate = [
      "traffic_live",
      "traffic_auto_on",
      "traffic_auto_tick",
    ].includes(event.kind);
    if(isOrder)orderFeedback("Replanning remaining deliveries…",false,"pending");
    else notice(
      trafficUpdate
        ? "Refreshing live traffic…"
        : event.kind === "complete"
          ? "Completing delivery…"
          : "Replanning remaining deliveries…",
    );
    try {
      const data = await api(
        basePath() + "/event",
        json({ ...event, revision: session.revision }),
      );
      try {
        if (storageAvailable) await offline.storeActive(data, initial, catalog);
      } catch {
        storageAvailable = false;
      }
      if (
        event.kind === "traffic_auto_tick" &&
        data.revision === previousRevision
      ) {
        session = data;
        nextAutoAt =
          Date.now() + Math.max(0, data.next_refresh_seconds || 0) * 1000;
        nextManualAt =
          Date.now() + Math.max(0, data.manual_refresh_seconds || 0) * 1000;
        trafficControls();
        notice("Live traffic monitoring active.");
      } else {
        render(data, event.kind === "complete" || Boolean(event.gps_origin));
        report(
          trafficUpdate && data.traffic.source === "tomtom"
            ? message +
                " · " +
                (data.traffic.reordered_vehicles ?? 0) +
                " vehicle stop orders changed."
            : message,
        );
      }
      return true;
    } catch (err) {
      if (trafficUpdate) {
        // Fetch local status (not provider data) to honour any server retry delay.
        try {
          session = await api(basePath());
          if (storageAvailable) {
            try { await offline.storeActive(session, initial, catalog); }
            catch { storageAvailable = false; }
          }
          nextAutoAt =
            Date.now() + Math.max(30, session.next_refresh_seconds || 0) * 1000;
          nextManualAt =
            Date.now() +
            Math.max(0, session.manual_refresh_seconds || 0) * 1000;
        } catch {
          nextAutoAt = Date.now() + 600000;
        }
      }
      report("Update not applied · " + err.message, true);
      return false;
    } finally {
      setBusy(false);
    }
  }
  function supported(lat, lng) {
    const b = catalog?.routing_bounds;
    return (
      b && lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east
    );
  }
  function choose(kind) {
    if (busy || !session || !canRemote() || (kind === "order" && !selected())) return;
    picking = true;
    pickKind = kind;
    if (kind === "order") {
      orderPoint = null;
      DispatchMap.clearPickedPoint();
      q("dynamic-order-point").textContent =
        "Selecting location… click a street inside Cairo.";
    } else {
      trafficPoint = null;
      trafficText("dynamic-traffic-point", "Selecting location… click a street inside Cairo.");
    }
    vehicleControls();
    if(kind==="order")orderFeedback("Click a street inside the outlined Cairo routing area.");
    else notice("Click a street inside the outlined Cairo routing area.");
    q("map-wrap").scrollIntoView({ behavior: scrollBehavior(), block: "center" });
    DispatchMap.pickLocation((lat, lng) => {
      picking = false;
      pickKind = null;
      if (!supported(lat, lng)) {
        if (kind === "order")
          q("dynamic-order-point").textContent =
            "Outside service area. Pick a Cairo street.";
        else trafficText("dynamic-traffic-point", "Outside service area. Pick a Cairo street.");
        vehicleControls();
        if(kind==="order")orderFeedback("Choose a location inside the outlined Cairo routing area.",true);
        else notice("Choose a location inside the outlined Cairo routing area.",true);
        return;
      }
      const point = {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      };
      if (kind === "order") {
        orderPoint = point;
        q("dynamic-order-point").textContent =
          "✓ Location selected · " + point.lat + ", " + point.lng;
        DispatchMap.showPickedPoint(point.lat, point.lng);
      } else {
        trafficPoint = point;
        q("dynamic-traffic-point").textContent = point.lat + ", " + point.lng;
      }
      vehicleControls();
      if(kind==="order")orderFeedback("Location selected. Apply the change when ready.");
      else notice("Location selected. Apply the change when ready.");
    });
  }
  function relativeWindow() {
    const a = q("dynamic-window-start").value,
      b = q("dynamic-window-end").value;
    if (!a && !b) return {};
    if (!a || !b || b <= a)
      throw Error("Enter both window times with closing after opening.");
    const minutes = (x) => {
      const [h, m] = x.split(":").map(Number);
      return h * 60 + m;
    };
    const departure = minutes(session.departure_time);
    return {
      tw_start_h: (minutes(a) - departure) / 60,
      tw_end_h: (minutes(b) - departure) / 60,
    };
  }
  q("dynamic-start").onclick = begin;
  q("dynamic-vehicle").onchange = () => {
    orderFeedback();
    // An order location belongs to the previously selected vehicle.
    if (pickKind === "order") { DispatchMap.cancelPick(); picking=false; pickKind=null; }
    if (orderPoint) { orderPoint=null; DispatchMap.clearPickedPoint(); }
    q("dynamic-order-point").textContent="Click a street on the map to place a new delivery.";
    vehicleControls();
    DispatchMap.selectVehicle(q("dynamic-vehicle").value);
  };
  q("dynamic-cancel-stop").onchange = () => {
    const id = q("dynamic-cancel-stop").value;
    if (id) DispatchMap.focusStop(id);
  };
  async function sync(force = false, quiet = false) {
    if (!session || busy || !navigator.onLine || (!force && !offline.online())) return;
    if (!storageAvailable) {
      setBusy(true);
      try { render(await api(basePath()), true); if (!quiet) eventLog("Dispatch status refreshed."); }
      catch (error) { eventLog(error.message, true); }
      finally { setBusy(false); }
      return;
    }
    const record = offline.get();
    if (!record?.active || record.active.session_id !== session.session_id) return;
    const queue = record.queue.slice();
    setBusy(true);
    try {
      let current;
      try { current = await api(basePath()); }
      catch (error) {
        if (error.status !== 404) throw error;
        if (!record.active.checkpoint) {
          throw Object.assign(Error("Server session expired. Export your saved offline progress."), {conflict: true});
        }
        try {
          current = await api("/api/v2/dynamic/resume", json({checkpoint: record.active.checkpoint}));
        } catch (resumeError) {
          if ([409, 422].includes(resumeError.status)) resumeError.conflict = true;
          throw resumeError;
        }
      }
      for (const event of queue) {
        const existing = current.history.find((r) => r.stop_id === event.stop_id);
        if (existing) {
          if (existing.status === "completed" && existing.vehicle === event.vehicle && existing.order === event.order)
            continue; // Previous response may have been lost; do not complete a second stop.
          throw Object.assign(Error("Saved delivery conflicts with server progress. Export your offline progress."), {conflict: true});
        }
        const first = current.fleet.find((v) => v.vehicle === event.vehicle)?.schedule[0];
        if (!first || first.stop_id !== event.stop_id || first.order !== event.order)
          throw Object.assign(Error("Server route order changed. Local progress is preserved; retry or export it."), {conflict: true});
        current = await api(basePath() + "/event", json({kind: "complete",
          vehicle: event.vehicle, stop_id: event.stop_id, revision: current.revision}));
      }
      // One durable transaction removes the queue only after every event has
      // been confirmed. An interrupted sync safely repeats by stop identity.
      await offline.commitSynced(current, queue);
      offline.setBlocked(false);
      render(current, true);
      if (!quiet || queue.length) eventLog(queue.length ? "Offline deliveries synchronized successfully." : "Dispatch status refreshed.");
    } catch (error) {
      if (error.conflict || error.status === 409 || error.status === 422) offline.setBlocked(true);
      eventLog("Sync not completed · " + error.message, true);
    } finally {
      setBusy(false);
      offline.updateStatus();
    }
  }
  q("dynamic-pick-order").onclick = () => choose("order");
  q("dynamic-pick-traffic").onclick = () => choose("traffic");
  q("dynamic-add-form").onsubmit = async (e) => {
    e.preventDefault();
    if (!orderPoint || busy || !selected() || !canRemote() || !orderCapacity()) return;
    try {
      const ok = await send(
        {
          kind: "add",
          vehicle: selected().vehicle,
          stop: {
            ...orderPoint,
            packages: Number(q("dynamic-packages").value),
            volume_cm3: Number(q("dynamic-volume").value) * 1000,
            max_pkg_volume_cm3:
              (q("dynamic-largest").value === ""
                ? Number(q("dynamic-volume").value) /
                  Number(q("dynamic-packages").value)
                : Number(q("dynamic-largest").value)) * 1000,
            ...relativeWindow(),
          },
        },
        "New order loaded onto selected vehicle. Remaining stops reoptimized.",
      );
      if (ok) {
        orderPoint = null;
        DispatchMap.clearPickedPoint();
        q("dynamic-order-point").textContent =
          "Click a street on the map to place a new delivery.";
        vehicleControls();
      }
    } catch (err) {
      orderFeedback(err.message, true);
    }
  };
  q("dynamic-cancel").onclick = async () => {
    if (!selected()?.pending || busy || !canRemote()) return;
    const stopId=q("dynamic-cancel-stop").value, vehicle=selected().vehicle, sid=session.session_id;
    if(!stopId||!await OptiConfirm.ask({title:"Cancel delivery?",subject:stopId,
      message:"Cancel this delivery? Its parcel stays aboard.",accept:"Cancel delivery",danger:true
    }))return;
    if(session?.session_id!==sid||busy||!canRemote()||selected()?.vehicle!==vehicle||
      !selected()?.schedule.some(row=>row.stop_id===stopId)){
      orderFeedback("Route changed. Check the updated deliveries.",true);return;
    }
    send(
      { kind: "cancel", stop_id: stopId },
      "Order cancelled. Its parcel stays aboard; remaining stops reoptimized.",
    );
  };
  q("dynamic-traffic-form").onsubmit = (e) => {
    e.preventDefault();
    if (!trafficPoint || busy || !canRemote() || !session?.metrics.pending || picking) return;
    send(
      {
        kind: "traffic_sim",
        ...trafficPoint,
        radius_m: Number(q("dynamic-radius").value),
        multiplier: Number(q("dynamic-slowdown").value),
      },
      "Simulated congestion applied. Driving times and remaining routes updated.",
    );
  };
  q("dynamic-clear-traffic").onclick = () =>
    send(
      { kind: "traffic_clear" },
      "Traffic scenario cleared. Remaining routes use static road estimates.",
    );
  q("dynamic-auto").onchange = () => {
    const enabled = q("dynamic-auto").checked;
    send(
      { kind: enabled ? "traffic_auto_on" : "traffic_auto_off" },
      enabled
        ? "Live traffic enabled. Automatic updates every 10 minutes."
        : "Live traffic switched off. Estimates now use static roads.",
    );
  };
  q("dynamic-live").onclick = () =>
    send(
      { kind: "traffic_live" },
      "Live road speeds refreshed; remaining times updated.",
    );
  function autoTick() {
    if (
      !session ||
      !canRemote() ||
      !session.auto_live ||
      !session.metrics.pending ||
      busy ||
      picking ||
      document.visibilityState !== "visible" ||
      q("planner").hidden
    )
      return;
    trafficControls();
    if (Date.now() >= nextAutoAt)
      send({ kind: "traffic_auto_tick" }, "Automatic traffic update received.");
  }
  // This timer only requests local server-controlled ticks. No provider poll
  // is sent when the tab is hidden, dispatch ended or live mode is off.
  setInterval(autoTick, 15000);
  setInterval(() => {
    if (session) trafficControls();
  }, 1000);
  document.addEventListener("visibilitychange", autoTick);
  q("dynamic-refresh").onclick = () => sync(true);
  q("offline-retry").onclick = () => { if (session) sync(true); };
  window.addEventListener("online", () => { if (session) sync(true); });
  setInterval(() => {
    if (session && navigator.onLine && !offline.blocked &&
        (offline.get()?.queue.length || !offline.online())) sync(true);
  }, 20000);
  q("dynamic-end").onclick = async () => {
    if (!session || busy) return;
    const unsynced = offline.get()?.queue.length || 0;
    const prompt = unsynced
      ? "Discard this dispatch and its unsynced completions? Export progress first if you need to keep it."
      : "Return to the original plan? Current dispatch progress will be discarded and automatic traffic updates will stop.";
    const sid=session.session_id, revision=session.revision;
    if(!await OptiConfirm.ask({title:"Return to planner?",message:prompt,
      accept:"Return to planner",danger:true}))return;
    if(session?.session_id!==sid||session.revision!==revision||busy||
       (offline.get()?.queue.length||0)!==unsynced){
      eventLog("Dispatch changed. Review before returning to the planner.",true);return;
    }
    setBusy(true);
    DispatchMap.cancelPick();
    try {
      if (offline.online()) await api(basePath(), { method: "DELETE" });
      if (offline.get()?.active?.session_id === session.session_id) await offline.clearActive(session.session_id);
    } catch (err) {
      eventLog(err.message, true);
      setBusy(false);
      return;
    }
    storageAvailable = false;
    offline.setBlocked(false);
    session = null;
    window.FleetTracking?.setDispatch(null, false);
    nextAutoAt = nextManualAt = 0;
    picking = false;
    pickKind = null;
    DispatchMap.clearPickedPoint();
    orderPoint = trafficPoint = null;
    q("dynamic-controls").hidden = true;
    q("dynamic-panel").hidden = true;
    q("fleet-overview-panel").hidden = true;
    q("plan-form").hidden = false;
    q("page-title").textContent = "Plan deliveries";
    const workspaceTab = document.querySelector('nav button[data-page="planner"]');
    workspaceTab.dataset.phase = "planner";
    workspaceTab.textContent = "Plan";
    q("planner-subtitle").textContent = "Choose stops and prepare your fleet.";
    q("map-data-scope").textContent =
      "Cairo pilot · Travel estimates";
    setLabels(defaultLabels);
    const finishTitle = q("metric-finish").closest("article");
    delete finishTitle.dataset.explanation;
    finishTitle.title = "Clock time when the last vehicle finishes";
    setBusy(false);
    DispatchMap.configureCoverage(
      catalog?.routing_bounds,
      q("input-mode").value !== "catalog",
    );
    renderPlan(initial, false);
    notice("Original delivery plan restored.");
    applyConnectivity();
  };
  function restore(record) {
    initial = record.plan;
    storageAvailable = true;
    orderPoint = trafficPoint = null;
    render(offline.projected(record));
    setBusy(false);
    eventLog(offline.online()
      ? "Saved dispatch opened. Checking server progress."
      : "Saved dispatch opened offline. Delivery updates need a connection.");
    if (offline.online()) sync(true);
  }
  function connectivityChanged() {
    if (!session) return;
    if (!offline.online()) {
      DispatchMap.useOffline();
      q("map-data-scope").textContent = "Offline · saved travel estimates; live traffic paused.";
    }
    if (!busy) vehicleControls();
  }
  return { setPlan, restore, connectivityChanged, isActive: () => Boolean(session || busy) };
})();
