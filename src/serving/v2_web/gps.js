/* Foreground GPS route progress. Raw fixes stay local except for explicit
 * or opted-in replanning. A delivery is always confirmed manually. */
"use strict";
const NavigationGeometry = (() => {
  const R = 6371000, rad = Math.PI / 180;
  const distance = (a, b) => {
    const lat = (a[1] + b[1]) * rad / 2;
    return R * Math.hypot((b[0] - a[0]) * rad * Math.cos(lat), (b[1] - a[1]) * rad);
  };
  const validPoint = p => Array.isArray(p) && p.length === 2 &&
    p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  function prepare(route, schedule) {
    const path = route?.path, bounds = route?.stop_path_indices;
    if (!Array.isArray(path) || path.length < 2 || !path.every(validPoint) ||
        !Array.isArray(bounds) || !schedule?.length || bounds.length !== schedule.length ||
        !bounds.every((b, i) => b.stop_id === schedule[i].stop_id &&
          Number.isInteger(b.path_index) && b.path_index >= (i ? bounds[i-1].path_index : 0) &&
          b.path_index < path.length && Number.isFinite(schedule[i].drive_seconds) &&
          schedule[i].drive_seconds >= 0) || bounds.at(-1).path_index !== path.length - 1) return null;
    const cumulative = [0];
    for (let i = 1; i < path.length; i++) cumulative.push(cumulative[i-1] + distance(path[i-1], path[i]));
    return {path, cumulative, end: bounds[0].path_index, schedule,
      nextDistance: cumulative[bounds[0].path_index], totalDistance: cumulative.at(-1),
      nextDrive: schedule[0].drive_seconds,
      totalDrive: schedule.reduce((sum, row) => sum + row.drive_seconds, 0)};
  }
  function project(plan, fix, last = null) {
    const p = [fix.lng, fix.lat], accuracy = fix.accuracy;
    if (!validPoint(p) || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 50 ||
        !Number.isFinite(fix.time)) return {kind: "inaccurate"};
    if (last && fix.time <= last.time) return {kind: "stale"};
    const {path, cumulative, end} = plan;
    const latScale = R * rad, lngScale = latScale * Math.cos(fix.lat * rad);
    const candidates = [];
    // Only match the currently unconfirmed leg; later crossing segments or
    // delivery stops may not advance the active stop or consume its service.
    const maxAdvance = last ? Math.max(65, (fix.time-last.time)/1000 * 45 + accuracy + 20) : Infinity;
    const minAlong = last ? Math.max(0, last.along - Math.max(25, accuracy)) : 0;
    for (let i = 0; i < end; i++) {
      const a = path[i], b = path[i+1];
      const ax = (a[0]-p[0])*lngScale, ay = (a[1]-p[1])*latScale;
      const dx = (b[0]-a[0])*lngScale, dy = (b[1]-a[1])*latScale;
      const len = dx*dx + dy*dy;
      const t = len ? Math.max(0, Math.min(1, -(ax*dx+ay*dy)/len)) : 0;
      const point = [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
      const along = cumulative[i]+(cumulative[i+1]-cumulative[i])*t;
      if (along >= minAlong && (!last || along <= last.along+maxAdvance))
        candidates.push({along, error: Math.hypot(ax+t*dx, ay+t*dy), point});
    }
    if (end === 0) candidates.push({along:0, error:distance(path[0], p), point:path[0]});
    if (!candidates.length) return {kind:"offroute"};
    const bestError = Math.min(...candidates.map(c=>c.error));
    if (bestError > Math.max(25, Math.min(60, accuracy+15))) return {kind:"offroute"};
    // At self-intersections prefer the earliest plausible forward segment,
    // rather than jumping hundreds of metres to a later crossing.
    const best = candidates.filter(c=>c.error <= bestError+Math.min(8, accuracy/2))
      .sort((a,b)=>a.along-b.along)[0];
    const along = Math.max(last?.along || 0, best.along);
    return {kind:"matched", along, time:fix.time};
  }
  function remaining(plan, progress = 0) {
    const along = Math.max(0, Math.min(plan.nextDistance, progress));
    const fraction = plan.nextDistance > 0 ? along/plan.nextDistance : 0;
    let i = 0;
    while (i < plan.end && plan.cumulative[i+1] <= along) i++;
    const a = plan.path[i], b = plan.path[i+1] || a;
    const span = (plan.cumulative[i+1] ?? along)-plan.cumulative[i];
    const t = span > 0 ? (along-plan.cumulative[i])/span : 0;
    const point = [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    return {path: [point,...plan.path.slice(i+1)], nextDistance:Math.max(0,plan.nextDistance-along),
      totalDistance:Math.max(0,plan.totalDistance-along),
      nextDrive:Math.max(0,plan.nextDrive*(1-fraction)),
      totalDrive:Math.max(0,plan.totalDrive-plan.nextDrive*fraction)};
  }
  return {prepare, project, remaining, distance};
})();
if (typeof module !== "undefined" && module.exports) module.exports = NavigationGeometry;
if (typeof window !== "undefined") window.GPSNavigation = (() => {
  const $ = id => document.getElementById(id);
  let plan = null, vehicle = "", sessionId = "", key = "", watch = null,
      enabled = false, following = true, last = null, fix = null,
      state = "idle", generation = 0, checkpointKey = "", trackingStart = 0,
      remoteAllowed = false, offSince = 0, offCount = 0, autoEnabled = false,
      lastAttemptAt = 0, lastAttemptPoint = null;
  const visible = () => document.visibilityState === "visible" && !$("planner").hidden;
  const messages = {
    idle:"GPS is off. Enable it to follow this vehicle.",
    waiting:"Waiting for a fresh GPS position…",
    matched:"On route · estimated progress",
    offroute:"Off route · replan from GPS or return to the route.",
    inaccurate:"GPS accuracy is too low · progress held.",
    stale:"GPS signal is stale · progress held.",
    denied:"Location permission denied. Enable it in your browser to try again.",
    unavailable:"GPS is unavailable on this device or connection.",
    paused:"Tracking paused while the app is hidden.",
    finished:"No remaining route for this vehicle."
  };
  const fmtKm = m => Number.isFinite(m) ? (m < 1000 ? Math.round(m)+" m" : (m/1000).toFixed(2)+" km") : "—";
  const fmtTime = s => !Number.isFinite(s) ? "—" : s <= 0 ? "0 min" :
    s < 60 ? "<1 min" : Math.ceil(s/60)+" min";
  function replanOrigin() {
    if (!enabled || !visible() || !plan || !fix || !["matched","offroute"].includes(state))
      return null;
    const age = Math.max(0,(Date.now()-fix.time)/1000);
    if (age > 15 || fix.accuracy < 0 || fix.accuracy > 50) return null;
    const consumed = last ? plan.nextDrive - NavigationGeometry.remaining(plan,last.along).nextDrive : 0;
    return {vehicle,lat:fix.lat,lng:fix.lng,accuracy_m:fix.accuracy,
      fix_age_seconds:age,elapsed_seconds:Math.min(14400,Math.max(0,consumed,(Date.now()-trackingStart)/1000))};
  }
  function markReplanAttempt() {
    lastAttemptAt = Date.now();
    if (fix) lastAttemptPoint = [fix.lng,fix.lat];
    offSince = 0; offCount = 0;
  }
  function shouldAutoReplan() {
    return autoEnabled && remoteAllowed && state === "offroute" && offCount >= 2 &&
      fix.time-offSince >= 8000 && Date.now()-lastAttemptAt >= 60000 && replanOrigin() &&
      (!lastAttemptPoint || NavigationGeometry.distance(lastAttemptPoint,[fix.lng,fix.lat]) >= 50);
  }
  function paint() {
    const card = $("gps-card");
    card.hidden = !sessionId;
    card.closest(".map-panel").classList.toggle("has-gps", Boolean(sessionId));
    $("gps-toggle").textContent = enabled ? "Stop GPS" : "Start GPS";
    $("gps-toggle").setAttribute("aria-pressed",String(enabled));
    $("gps-toggle").disabled = !plan;
    $("gps-follow").hidden = !enabled;
    $("gps-follow").setAttribute("aria-pressed",String(following));
    $("gps-follow").textContent = following ? "Following position" : "Center on position";
    $("gps-replan").hidden = !enabled;
    $("gps-replan").disabled = !remoteAllowed || !replanOrigin();
    $("gps-auto-row").hidden = !enabled;
    $("gps-auto").checked = autoEnabled;
    $("gps-auto").disabled = !remoteAllowed;
    if (card.dataset.state !== state) $("gps-state").textContent = messages[state];
    card.dataset.state = state;
    $("gps-vehicle").textContent = vehicle;
    $("gps-stop-id").textContent = plan?.schedule[0]?.stop_id ?? "—";
    const m = plan && enabled && last ? NavigationGeometry.remaining(plan,last.along) : null;
    $("gps-next-distance").textContent = fmtKm(m?.nextDistance);
    $("gps-next-time").textContent = fmtTime(m?.nextDrive);
    $("gps-route-distance").textContent = fmtKm(m?.totalDistance);
    $("gps-route-time").textContent = fmtTime(m?.totalDrive);
    $("gps-accuracy").textContent = enabled && fix && state !== "inaccurate" ? "±"+Math.round(fix.accuracy)+" m" : "—";
    DispatchMap.setGPS(enabled && fix ? {vehicle,point:[fix.lat,fix.lng],accuracy:fix.accuracy,
      path:m?.path ?? null, stale:state !== "matched", follow:following && visible() && (state === "matched" || state === "offroute")} : null);
  }
  function clearWatcher() {
    generation++;
    if (watch !== null) navigator.geolocation?.clearWatch(watch);
    watch = null;
  }
  function stop(reason = "idle") {
    clearWatcher();
    enabled = false; last = null; fix = null; following = true;
    autoEnabled = false; offSince = 0; offCount = 0;
    lastAttemptAt = 0; lastAttemptPoint = null; trackingStart = 0;
    state = reason; paint();
  }
  function onFix(position) {
    if (!enabled || !visible() || !plan) return;
    const c = position.coords;
    const next = {lat:c.latitude,lng:c.longitude,accuracy:c.accuracy,time:position.timestamp};
    if (!Number.isFinite(next.time) || Date.now()-next.time > 15000 ||
        next.time-Date.now()>5000 || (fix && next.time <= fix.time)) {
      state = "stale"; offSince=0; offCount=0; paint(); return;
    }
    const result = NavigationGeometry.project(plan,next,last);
    if (result.kind !== "inaccurate") fix = next;
    state = result.kind;
    if (result.kind === "matched") last = result;
    if (result.kind === "offroute") {
      if (!offCount) offSince = next.time;
      offCount++;
    } else { offSince=0; offCount=0; }
    paint();
    if (shouldAutoReplan()) window.DynamicDispatch?.replanFromGPS(true);
  }
  function startWatch() {
    if (!enabled || !plan || !visible() || watch !== null) return;
    if (!window.isSecureContext || !navigator.geolocation) { stop("unavailable"); return; }
    state = "waiting"; paint();
    const token = ++generation;
    try {
      watch = navigator.geolocation.watchPosition(p => {
        if (token === generation) onFix(p);
      }, error => {
        if (token !== generation) return;
        if (error.code === 1) stop("denied");
        else { state = error.code === 3 ? "stale" : "unavailable"; paint(); }
      }, {enableHighAccuracy:true, maximumAge:0, timeout:15000});
    } catch { stop("unavailable"); }
  }
  function setDispatch(data, selectedVehicle) {
    const nextId = data?.session_id || "";
    const route = data?.map?.paths?.find(r=>r.vehicle===selectedVehicle);
    const card = data?.fleet?.find(v=>v.vehicle===selectedVehicle);
    const nextPlan = NavigationGeometry.prepare(route,card?.schedule);
    const nextKey = nextPlan ? JSON.stringify([selectedVehicle,card.schedule[0].stop_id,nextPlan.path,nextPlan.end]) : "";
    const changedVehicle = nextId !== sessionId || selectedVehicle !== vehicle;
    const origin = data?.stops?.find(s=>s.vehicle_origin && s.vehicle===selectedVehicle);
    const nextCheckpoint = JSON.stringify([nextId,selectedVehicle,origin?.lat,origin?.lng,
      card?.ready_seconds,card?.completed]);
    if (checkpointKey !== nextCheckpoint) {
      checkpointKey = nextCheckpoint; trackingStart = Date.now();
      offSince = 0; offCount = 0;
    }
    sessionId = nextId; vehicle = selectedVehicle; plan = nextPlan;
    if (changedVehicle || !plan) {
      key = nextKey; stop(plan ? "idle" : "finished"); return;
    }
    if (key !== nextKey) {
      // Traffic/dispatch may replace a route at its last confirmed checkpoint.
      // Do not transfer numeric progress to an unrelated path.
      last = null; key = nextKey;
      if (enabled && fix && Date.now()-fix.time <= 15000) {
        const current = NavigationGeometry.project(plan,fix);
        state = current.kind;
        if (current.kind === "matched") last = current;
      } else if (enabled) state = "waiting";
    }
    paint();
  }
  $("gps-toggle").onclick = () => {
    if (enabled) { stop(); return; }
    if (!plan) return;
    enabled = true; following = true; last = null; fix = null;
    trackingStart = Date.now(); offSince = 0; offCount = 0;
    // Honor the selected basemap. The existing connectivity/tile-error
    // handlers fall back to bundled roads when the street layer is unavailable.
    DispatchMap.selectVehicle(vehicle);
    startWatch();
  };
  $("gps-follow").onclick = () => { following = !following; paint(); };
  $("gps-replan").onclick = () => window.DynamicDispatch?.replanFromGPS(false);
  $("gps-auto").onchange = () => {
    autoEnabled = enabled && remoteAllowed && $("gps-auto").checked;
    offSince=0; offCount=0; paint();
  };
  window.addEventListener("optimile-gps-pan",()=>{ if (enabled && following) {following=false;paint();} });
  function visibility() {
    if (!enabled) return;
    if (!visible()) { clearWatcher(); state="paused"; paint(); }
    else startWatch();
  }
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("optimile-page-change",visibility);
  window.addEventListener("pagehide",()=>{ clearWatcher(); enabled=false; autoEnabled=false; last=null; fix=null; });
  window.addEventListener("pageshow",()=>{ if (!enabled) { state=plan?"idle":"finished"; paint(); } });
  setInterval(()=>{
    if (enabled && visible() && fix && Date.now()-fix.time>15000 && ["matched","offroute"].includes(state)) {
      state="stale"; offSince=0; offCount=0; paint();
    }
  },1000);
  return {setDispatch, replanOrigin, markReplanAttempt, autoEnabled:()=>autoEnabled,
    setRemoteAllowed(value) { remoteAllowed=Boolean(value); paint(); },
    stop:()=>{sessionId="";plan=null;stop();}};
})();
