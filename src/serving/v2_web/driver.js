/* Driver-only view. The bearer capability stays in page memory and is removed
   from the URL fragment before any request. No driver token or fix is persisted. */
"use strict";
(() => {
  const q = id => document.getElementById(id);
  const token = new URLSearchParams(location.hash.slice(1)).get("token");
  if (location.hash) history.replaceState(null, "", location.pathname);
  const translate = s => window.OptiI18n?.t(s) || s;
  let view = null, busy = false, expired = false, gpsWatch = null,
    lastSent = 0, map = null, baseLayer = null, routeLayer = null, positionLayer = null,
    routeSignature = "", routeBounds = null, sharing = "off", generation = 0, mustStop = false,
    navLayer=null, routeBorder=null, routeFront=null, plannedPath=[];
  let baseMapData = null, baseRenderer = null, baseLabels = null;
  const driverMarkers = new Map();
  let mapWidth = 0, mapHeight = 0, resizeTimer = null;
  let streetTiles = null, mapMode = "street", tileFailures = 0, expandedMap = false, autoMapFallback=false;
  const polling = 5000;
  let stopping = null, pendingCompletion = null, completing = false;
  function status(message, error = false) {
    q("driver-status").textContent = message;
    q("driver-status").classList.toggle("error",error);
    q("driver-status").hidden = !error && message === "Connected to dispatch.";
  }
  function applyTheme(dark) {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    q("driver-logo").src = dark ? "/brand/logo-dark.png" : "/brand/logo-light.png";
    q("driver-theme").setAttribute("aria-pressed",String(dark));
    q("driver-theme").setAttribute("aria-label",dark?"Switch to light mode":"Switch to dark mode");
    if (baseMapData && baseRenderer) drawDriverBase();
    try { localStorage.setItem("optimile-theme", dark ? "dark" : "light"); } catch {}
  }
  try { applyTheme(localStorage.getItem("optimile-theme") !== "light"); } catch { applyTheme(true); }
  q("driver-theme").onclick = () => applyTheme(document.documentElement.dataset.theme !== "dark");

  async function api(path = "", body = undefined, keepalive = false) {
    if (!token || expired) throw Object.assign(Error("Open a valid driver link."), {status:401});
    const options = {method: body === undefined ? "GET" : "POST", cache:"no-store",
      credentials:"omit", referrerPolicy:"no-referrer", keepalive,
      headers: {"Authorization":"Bearer "+token}};
    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    const response = await fetch("/api/v2/driver"+path, options);
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok) throw Object.assign(Error(typeof data.detail === "string" ? data.detail : "Driver request failed."),{status:response.status});
    return data;
  }
  function clock(value, departure) {
    if (!Number.isFinite(value) || typeof departure !== "string") return "—";
    const parts = departure.split(":").map(Number);
    if (!Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return "—";
    const mins = Math.round((parts[0]*3600 + parts[1]*60 + (parts[2]||0) + value)/60);
    const hh = ((Math.floor(mins/60)%24)+24)%24;
    return String(hh).padStart(2,"0")+":"+String((mins%60+60)%60).padStart(2,"0")+(Math.floor(mins/1440)?(mins>=1440?" +":" ")+Math.floor(mins/1440)+"d":"");
  }
  function duration(value) {
    if(!Number.isFinite(value))return "—";
    const mins=Math.round(value/60);
    return mins>=60?Math.floor(mins/60)+"h "+(mins%60)+"m":mins+"m";
  }
  function node(tag, text, cls) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  const validPoint = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);
  function setMapMode(mode, fallback = false) {
    if (!map || !streetTiles) return;
    mapMode = mode;autoMapFallback=fallback;
    q("driver-map-wrap").dataset.mode=mode;
    tileFailures = 0;
    if (mode === "street") {
      if (map.hasLayer(baseLayer)) map.removeLayer(baseLayer);
      if (baseLabels && map.hasLayer(baseLabels)) map.removeLayer(baseLabels);
      if (!map.hasLayer(streetTiles)) streetTiles.addTo(map);
    } else {
      if (map.hasLayer(streetTiles)) map.removeLayer(streetTiles);
      if (!map.hasLayer(baseLayer)) baseLayer.addTo(map);
      if (baseLabels && !map.hasLayer(baseLabels)) baseLabels.addTo(map);
      drawDriverLabels();
    }
    q("driver-street").setAttribute("aria-pressed",String(mode === "street"));
    q("driver-offline").setAttribute("aria-pressed",String(mode === "offline"));
    q("driver-map-status").hidden = !fallback;
    q("driver-map-status").textContent = fallback ? "Online map unavailable · showing Cairo map." : "";
  }
  function drawDriverBase() {
    OptiBasemap.drawGeometry(baseMapData, baseLayer, baseRenderer,
      document.documentElement.dataset.theme === "dark");
    drawDriverLabels();
  }
  function drawDriverLabels() {
    OptiBasemap.drawLabels(map, baseMapData, baseLabels);
  }
  function setupMap() {
    if (map || !window.L) return;
    map = L.map("driver-map",{preferCanvas:true,maxZoom:19,minZoom:3})
      .setView([30.064,31.253],13);
    map.attributionControl.addAttribution("© OpenStreetMap contributors · Geofabrik");
    L.control.scale({imperial:false}).addTo(map);
    map.createPane("localBasemap");
    map.getPane("localBasemap").style.zIndex="260";
    map.getPane("localBasemap").style.pointerEvents="none";
    map.createPane("localLabels");
    map.getPane("localLabels").style.zIndex="390";
    map.getPane("localLabels").style.pointerEvents="none";
    baseRenderer=L.canvas({pane:"localBasemap",padding:.35});
    baseLayer=L.featureGroup();
    baseLabels=L.featureGroup();
    map.on("zoomend moveend",drawDriverLabels);
    map.on("zoomend",()=>OptiBasemap.markerDensity(map,q("driver-map-wrap"),view?.schedule?.length||0));
    routeLayer=L.featureGroup().addTo(map);
    positionLayer=L.featureGroup().addTo(map);
    navLayer=L.featureGroup().addTo(map);
    map.on("dragstart",()=>navigation.pan());
    // The route must remain centered when switching device orientation,
    // entering the desktop layout or opening/closing fullscreen.
    new ResizeObserver(() => {
      const {clientWidth:width,clientHeight:height}=q("driver-map");
      if (!width || !height) return;
      const changed=mapWidth && (Math.abs(width-mapWidth)/mapWidth>.08 ||
        Math.abs(height-mapHeight)/mapHeight>.1);
      mapWidth=width;mapHeight=height;
      map.invalidateSize({pan:false,animate:false});
      if (changed && routeBounds?.isValid() && !navigation.isEnabled()) {
        clearTimeout(resizeTimer);
        resizeTimer=setTimeout(()=>map.fitBounds(routeBounds,{padding:[25,25],maxZoom:16,animate:false}),100);
      }
    }).observe(q("driver-map"));
    // Standard street tiles use the map viewport only, never invitation capabilities.
    // Same-origin Cairo geometry remains available as the fallback.
    streetTiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
      maxZoom:19,updateWhenIdle:true,keepBuffer:1,referrerPolicy:"strict-origin-when-cross-origin"
    });
    streetTiles.on("tileload",()=>{ if(mapMode==="street") tileFailures=0; });
    streetTiles.on("tileerror",()=>{ if(mapMode==="street" && ++tileFailures>=3) setMapMode("offline",true); });
    setMapMode(navigator.onLine ? "street" : "offline");
    fetch("/api/v2/basemap").then(r=>r.ok?r.json():null).then(data=>{
      if (!data || !baseLayer || expired) return;
      baseMapData=data;
      drawDriverBase();
    }).catch(()=>{}); // Optional base geometry; route remains visible.
  }
  function drawMap(data) {
    setupMap();
    if (!map) return;
    map.invalidateSize({pan:false,animate:false});
    const signature = JSON.stringify([data.revision,data.path,data.schedule.map(x=>x.stop_id)]);
    if (signature !== routeSignature) {
      const first = !routeSignature;
      routeSignature = signature;
      routeLayer.clearLayers();
      driverMarkers.clear();
      routeBorder=routeFront=null;
      const coords = (data.path||[]).filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])).map(p=>[p[1],p[0]]);
      plannedPath=coords.slice();
      OptiBasemap.markerDensity(map,q("driver-map-wrap"),data.schedule.length);
      if (coords.length > 1) {
        routeBorder=L.polyline(coords,{color:"#071826",weight:8,opacity:.85,interactive:false}).addTo(routeLayer);
        routeFront=L.polyline(coords,{color:data.color||"#26b1e6",weight:5,opacity:1}).addTo(routeLayer);
      }
      if (validPoint(data.origin)) L.circleMarker([data.origin.lat,data.origin.lng],{radius:7,color:"#fff",weight:2,fillColor:"#111",fillOpacity:1}).addTo(routeLayer);
      const locations=new Map();
      for (const stop of data.schedule) if (validPoint(stop)) {
        const key=stop.lat+"|"+stop.lng;
        if(!locations.has(key)) locations.set(key,[]);
        locations.get(key).push(stop);
        coords.push([stop.lat,stop.lng]);
      }
      for (const group of locations.values()) {
        const stop=group[0], isNext=group.includes(data.schedule[0]), shared=group.length>1;
        const label=node("div",shared?undefined:String(stop.order),
          "map-pin "+(shared?"grouped-location-pin driver-shared-stop-pin":"stop-pin")+(isNext?" next-driver-pin":""));
        const color=data.color||"#26b1e6";
        label.style.setProperty("--pin",color);
        let tooltip;
        if(shared){
          label.append(node("span",group.length+"S","checkpoint-caption"));
          const dots=node("span",undefined,"checkpoint-dots"), dot=node("i");
          dots.setAttribute("aria-hidden","true");dot.style.backgroundColor=color;
          dots.append(dot);label.append(dots);
          label.dataset.deliveryCount=String(group.length);
          tooltip=node("div",undefined,"driver-shared-tooltip");
          tooltip.append(node("strong","Deliveries at this location"));
          for(const row of group){
            const line=node("span","#"+row.order+" · "+row.stop_id,"delivery-id-tooltip driver-shared-tooltip-row");
            line.dataset.stop=row.stop_id;line.dataset.noTranslate="";line.dir="auto";tooltip.append(line);
          }
        }else{
          tooltip=node("span",stop.stop_id,"delivery-id-tooltip");
          tooltip.dataset.noTranslate="";tooltip.dir="auto";
        }
        const title=shared?group.length+" delivery stops":stop.stop_id;
        const size=shared?[42,34]:[24,24];
        const marker=L.marker([stop.lat,stop.lng],{
          icon:L.divIcon({className:"route-marker",html:label,iconSize:size,iconAnchor:size.map(x=>x/2)}),
          title,keyboard:true,zIndexOffset:isNext?600:0
        }).addTo(routeLayer).bindTooltip(tooltip,{direction:"top"});
        const markerElement=marker.getElement();
        if(!shared) markerElement?.setAttribute("data-no-translate","");
        markerElement?.setAttribute("aria-label",shared?group.length+"S · "+title:`#${stop.order} · ${stop.stop_id}`);
        if(shared)marker._optimileSharedTooltip=tooltip;
        for(const row of group)driverMarkers.set(row.stop_id,marker);
      }
      routeBounds = coords.length ? L.latLngBounds(coords) :
        validPoint(data.origin) ? L.latLngBounds([[data.origin.lat,data.origin.lng]]) : null;
      if (first && routeBounds?.isValid()) map.fitBounds(routeBounds,{padding:[25,25],maxZoom:16});
    }
    positionLayer.clearLayers();
    if (validPoint(data.position) && !(data.position.source==="gps" && navigation.isEnabled())) {
      const simulated = data.position.source === "simulation";
      const label = node("span",simulated?"Demo":"GPS","fleet-live-marker"+(simulated?" simulated":""));
      L.marker([data.position.lat,data.position.lng],{icon:L.divIcon({className:"",html:label,iconSize:[48,26],iconAnchor:[24,13]}),interactive:false,keyboard:false,zIndexOffset:1000})
        .addTo(positionLayer);
    }
  }
  function navigationVisual(state) {
    if(!map||!navLayer)return;
    navLayer.clearLayers();
    const path=state?.path?state.path.map(([lng,lat])=>[lat,lng]):plannedPath;
    if(routeBorder && routeFront){routeBorder.setLatLngs(path);routeFront.setLatLngs(path);}
    if(!state)return;
    const p=[state.lat,state.lng];
    L.circle(p,{radius:Math.min(50,state.accuracy),color:"#167df2",fillColor:"#167df2",fillOpacity:.12,weight:1,interactive:false}).addTo(navLayer);
    const dot=node("div",undefined,"gps-position-dot");
    L.marker(p,{icon:L.divIcon({className:"gps-position-marker"+(state.stale?" gps-stale":""),html:dot,iconSize:[24,24],iconAnchor:[12,12]}),interactive:false,keyboard:false,zIndexOffset:1200}).addTo(navLayer);
    if(state.follow){
      if(map.getZoom()<16)map.setView(p,16,{animate:false});
      else map.panTo(p,{animate:false});
    }
  }
  const navigation=window.createDriverNavigation({visual:navigationVisual,replan:payload=>run("/replan",payload)});
  const fitRoute = () => { if (map && routeBounds?.isValid()) OptiBasemap.fitIfChanged(map,routeBounds,{padding:[25,25],maxZoom:16,animate:false}); };
  q("driver-fit").onclick = fitRoute;
  q("driver-skip-map").onclick=()=>{
    const target=q("driver-map-after");
    target.focus({preventScroll:true});
    target.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"nearest"});
  };
  q("driver-street").onclick = () => setMapMode("street");
  q("driver-offline").onclick = () => setMapMode("offline");
  const mapCard=q("driver-map-card"), expand=q("driver-expand");
  let nativeFull=false, fauxFull=false, previousScroll=0;
  const scopeMapFocus=createMapFocusScope(mapCard,expand);
  function fullscreenState(value) {
    expandedMap=value;
    expand.setAttribute("aria-pressed",String(value));
    expand.setAttribute("aria-label",value?"Exit full screen":"Expand map");
    expand.title=value?"Exit full screen":"Expand map";
    q("driver-expand-label").textContent=value?"Exit full screen":"Expand map";
    expand.querySelector("path").setAttribute("d",value?
      "M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4":"M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5");
    // Leaflet needs both its new measured dimensions and a fresh fit,
    // after browser fullscreen or mobile CSS fallback has laid out.
    requestAnimationFrame(()=>{ map?.invalidateSize({pan:false,animate:false}); fitRoute(); });
    setTimeout(()=>{ map?.invalidateSize({pan:false,animate:false}); fitRoute(); },120);
  }
  function leaveFallback() {
    fauxFull=false;
    mapCard.classList.remove("expanded-driver-map");
    document.body.classList.remove("driver-map-expanded");
    scopeMapFocus(false);
    fullscreenState(false);
    window.scrollTo({top:previousScroll,behavior:"instant"});
  }
  async function closeMap() {
    if (document.fullscreenElement===mapCard) {
      try { await document.exitFullscreen(); } catch { fullscreenState(false); }
    } else if(fauxFull) leaveFallback();
    else fullscreenState(false);
  }
  expand.onclick=async()=>{
    if(expandedMap) { await closeMap(); return; }
    previousScroll=window.scrollY;
    try {
      if(!mapCard.requestFullscreen) throw Error("Fullscreen unavailable");
      await mapCard.requestFullscreen();
      if(document.fullscreenElement!==mapCard) throw Error("Fullscreen not active");
      if(!expandedMap) fullscreenState(true);
    } catch {
      fauxFull=true;
      mapCard.classList.add("expanded-driver-map");
      document.body.classList.add("driver-map-expanded");
      scopeMapFocus(true);
      fullscreenState(true);
    }
  };
  document.addEventListener("fullscreenchange",()=>{
    const current=document.fullscreenElement===mapCard;
    if(current) nativeFull=true;
    if(current||nativeFull) { fullscreenState(current); nativeFull=current; }
  });
  document.addEventListener("keydown",event=>{ if(event.key==="Escape" && expandedMap) closeMap(); });
  window.addEventListener("resize",()=>{map?.invalidateSize({pan:false,animate:false});});

  function stopWatch() {
    if (gpsWatch !== null) navigator.geolocation.clearWatch(gpsWatch);
    gpsWatch = null;
  }
  function completionNote(message="") {
    const note=q("driver-completion-note");
    note.textContent=message;
    note.hidden=!message;
  }
  function closeCompletion(restoreFocus=false) {
    if(!pendingCompletion)return;
    pendingCompletion=null;
    q("driver-completion-id").textContent="";
    q("driver-completion-confirmation").hidden=true;
    q("driver-next-actions").hidden=false;
    q("driver-complete").setAttribute("aria-expanded","false");
    if(restoreFocus)q("driver-complete").focus({preventScroll:true});
  }
  function controls() {
    const online = navigator.onLine && !expired && !!view;
    const waiting = busy || stopping !== null;
    const retry=q("driver-access-retry");
    retry.hidden=Boolean(view)||!token||expired||waiting;
    retry.disabled=!navigator.onLine||waiting;
    document.querySelector(".driver-board").dataset.access=view?"ready":waiting?"connecting":"waiting";
    q("driver-complete").disabled = waiting || completing || !online || !view?.schedule?.length;
    q("driver-completion-submit").disabled=waiting||completing||!online||!pendingCompletion;
    q("driver-complete").setAttribute("aria-busy",String(completing));
    const completeLabel=completing?"Completing delivery…":"Complete next delivery";
    if(q("driver-complete").dataset.label!==completeLabel){
      q("driver-complete").dataset.label=completeLabel;
      q("driver-complete").textContent=completeLabel;
    }
    q("driver-refresh").disabled = waiting || !token || expired || !navigator.onLine;
    q("driver-sim").hidden=sharing!=="off";
    q("driver-sim").disabled = waiting || !online || !view?.pending || sharing !== "off";
    q("driver-gps").hidden = !view?.gps_allowed || sharing!=="off";
    q("driver-gps").disabled = waiting || !online || !view?.pending || sharing !== "off" ||
      !window.isSecureContext || !navigator.geolocation;
    q("driver-stop").hidden = sharing === "off" && gpsWatch === null;
    q("driver-stop").disabled = q("driver-stop").hidden;
    navigation.setBusy(waiting);
  }
  function focusDriverStop(id) {
    const marker=driverMarkers.get(id);
    if (!map || !marker) return;
    navigation.pan();
    map.setView(marker.getLatLng(),Math.max(map.getZoom(),15.5),{animate:false});
    if(marker._optimileSharedTooltip){
      for(const line of marker._optimileSharedTooltip.querySelectorAll(".driver-shared-tooltip-row"))
        line.classList.toggle("is-highlighted",line.dataset.stop===id);
    }
    marker.openTooltip();
    const tooltip=marker._optimileSharedTooltip;
    const chosen=tooltip?.querySelector(".is-highlighted");
    if(chosen){
      const item=chosen.getBoundingClientRect(), viewport=tooltip.getBoundingClientRect();
      if(item.top<viewport.top)tooltip.scrollTop+=item.top-viewport.top;
      else if(item.bottom>viewport.bottom)tooltip.scrollTop+=item.bottom-viewport.bottom;
    }
    const card=q("driver-map-card"), rect=card.getBoundingClientRect();
    if (rect.top<document.querySelector(".topbar").getBoundingClientRect().bottom || rect.top>innerHeight-180)
      card.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});
  }
  function render(data) {
    const proposed=data.schedule[0];
    const stale=pendingCompletion && (pendingCompletion.revision!==data.revision ||
      pendingCompletion.stop_id!==proposed?.stop_id || pendingCompletion.vehicle!==data.vehicle);
    const restore=stale && q("driver-completion-confirmation").contains(document.activeElement);
    if(stale)closeCompletion();
    view = data;
    document.querySelector(".driver-board").dataset.access="ready";
    sharing = data.sharing_mode;
    if (sharing !== "gps") stopWatch();
    q("driver-content").hidden = false;
    q("driver-controls-content").hidden=false;
    q("driver-title").textContent = data.vehicle;
    q("driver-pending").textContent = String(data.pending);
    q("driver-completed").textContent = String(data.completed);
    const total = data.pending + data.completed;
    q("driver-progress-complete").style.width = (total ? 100 * data.completed / total : 0) + "%";
    q("driver-finish").textContent = data.pending || data.completed ?
      clock(data.pending ? data.finish_seconds : data.ready_seconds,data.departure_time) : "—";
    const finishLabel=q("driver-finish").previousElementSibling;
    const finishText=data.pending?"Expected finish":"Last checkpoint";
    if(finishLabel.dataset.label!==finishText){finishLabel.dataset.label=finishText;finishLabel.textContent=finishText;}
    q("driver-duration").textContent=duration(data.metrics?.remaining_duration_seconds);
    q("driver-drive").textContent=duration(data.metrics?.remaining_drive_seconds);
    q("driver-service").textContent=duration(data.metrics?.remaining_service_seconds);
    const stop = data.schedule[0];
    const nextId=q("driver-next-stop");
    nextId.toggleAttribute("data-no-translate",Boolean(stop));
    if(stop)nextId.dir="auto";else nextId.removeAttribute("dir");
    // A cancelled final stop also leaves an empty schedule; it is not proof
    // that all deliveries were successfully completed.
    nextId.textContent=stop?stop.stop_id:"No pending deliveries";
    q("driver-next-eta").textContent = stop ? "ETA "+clock(stop.arrival_seconds,data.departure_time) : "";
    q("driver-shared").dataset.sharing=sharing;
    q("driver-shared").textContent = sharing === "off" ? "Not sharing" :
      sharing === "simulation" ? "Sharing fictional demo position" :
      data.position ? "Sharing GPS position" : "Waiting for an accurate GPS fix";
    const list = q("driver-sequence");
    q("driver-sequence-count").textContent=String(data.schedule.length);
    // Keep the list and next-button stable while location-only changes poll.
    const sequenceSignature = JSON.stringify([data.revision,data.vehicle,data.schedule]);
    if (list.dataset.signature !== sequenceSignature) {
      const active=list.contains(document.activeElement)?document.activeElement:null;
      const focusedId=active?.dataset.stop;
      const scrollOffset=list.scrollTop;
      list.dataset.signature = sequenceSignature;
      list.replaceChildren();
      for (const row of data.schedule) {
        const li=node("li"), left=node("div"), button=node("button",undefined,"driver-stop-focus");
        button.type="button";
        button.dataset.stop=row.stop_id;
        button.title="Show "+row.stop_id+" on map";
        const idLabel=node("strong","#"+row.order+" · "+row.stop_id);
        idLabel.dataset.noTranslate="";
        idLabel.dir="auto";
        left.append(idLabel,node("small",String(row.packages??"—")+" "+(row.packages===1?"parcel":"parcels")));
        button.append(left,node("span",clock(row.arrival_seconds,data.departure_time)));
        button.addEventListener("click",()=>focusDriverStop(row.stop_id));
        li.append(button);
        list.append(li);
      }
      list.scrollTop=scrollOffset;
      if(active){
        const focused=[...list.querySelectorAll("button")].find(button=>button.dataset.stop===focusedId);
        (focused||list.querySelector("button")||q("driver-title")).focus({preventScroll:true});
      }
    }
    q("driver-deliveries").hidden=!data.schedule.length;
    drawMap(data);
    navigation.setView(data);
    status("Connected to dispatch.");
    controls();
    if(stale){
      completionNote("Route changed. Check the updated next delivery.");
      if(restore)q("driver-next-stop").focus({preventScroll:true});
    }
  }
  function handle(error) {
    if (error.status === 401) {
      closeCompletion();completionNote();window.OptiConfirm?.cancel();
      expired=true;
      if(expandedMap) closeMap();
      q("driver-title").textContent="Driver link unavailable";
      stopWatch();
      navigation.setView(null);
      sharing="off";
      view=null;
      q("driver-next-stop").textContent="—";
      q("driver-next-eta").textContent="";
      q("driver-sequence").replaceChildren();
      delete q("driver-sequence").dataset.signature;
      q("driver-content").hidden=true;
      q("driver-controls-content").hidden=true;
      q("driver-deliveries").hidden=true;
      routeLayer?.clearLayers(); positionLayer?.clearLayers(); driverMarkers.clear();
    }
    if (error.status === 403) { stopWatch(); sharing = "off"; }
    if(!view && !expired) {
      q("driver-title").textContent="Connection unavailable";
      status("Could not connect to dispatch. Try again when you are online.",true);
    } else status(error.message || "Driver request failed.",true);
  }
  async function run(path, body) {
    if (busy || stopping || expired || !token || !navigator.onLine) return null;
    busy=true;
    if(!view){
      q("driver-title").textContent="Connecting to dispatch";
      status("Opening your assigned delivery route…");
    }
    controls();
    const ticket = generation;
    try {
      if (mustStop) {
        await api("/sharing",{mode:"off"});
        mustStop=false;
      }
      const data=await api(path,body);
      if (!expired && ticket === generation) render(data);
      return data;
    } catch(error) { handle(error); return null; }
    finally { busy=false;controls(); }
  }
  function stopSharing() {
    if (stopping) return stopping;
    const ticket=++generation;
    stopWatch();
    sharing="off";
    mustStop=true;
    q("driver-shared").dataset.sharing="off";q("driver-shared").textContent="Not sharing";
    positionLayer?.clearLayers();
    // Keep the local privacy stop immediate but serialize the server
    // acknowledgement with further driver actions. Use its returned view,
    // rather than firing a competing background refresh after the stop.
    stopping=api("/sharing",{mode:"off"},true).then(data=>{
      mustStop=false;
      if (!expired && ticket===generation && document.visibilityState==="visible") render(data);
    }).catch(()=>{ /* server discards the last position at expiry */ }).finally(()=>{
      stopping=null;
      controls();
    });
    controls();
    return stopping;
  }
  q("driver-stop").onclick = () => stopSharing();
  q("driver-gps").onclick = async () => {
    if (!window.isSecureContext || !navigator.geolocation) {
      status("GPS requires a secure connection.",true); return;
    }
    if (!await run("/sharing",{mode:"gps"})) return;
    if (sharing !== "gps" || document.visibilityState !== "visible") { await stopSharing(); return; }
    gpsWatch = navigator.geolocation.watchPosition(fix=>{
      if (sharing !== "gps" || busy || document.visibilityState !== "visible" ||
          Date.now()-lastSent < polling || fix.coords.accuracy > 100) return;
      const age=Math.max(0,(Date.now()-fix.timestamp)/1000);
      if (age>15) return;
      lastSent=Date.now();
      run("/position",{lat:fix.coords.latitude,lng:fix.coords.longitude,accuracy_m:fix.coords.accuracy,fix_age_seconds:age});
    },async()=>{await stopSharing();status("GPS permission denied or location unavailable.",true);},
      {enableHighAccuracy:true,maximumAge:5000,timeout:15000});
  };
  q("driver-sim").onclick = async () => {
    if (await run("/sharing",{mode:"simulation"})) run("/simulate-position",{});
  };
  q("driver-refresh").onclick = () => run("");
  q("driver-access-retry").onclick = () => run("/sharing",{mode:"off"});
  q("driver-complete").onclick = () => {
    const first=view?.schedule[0];
    if(!first||busy||stopping||completing||!navigator.onLine||expired)return;
    pendingCompletion={revision:view.revision,stop_id:first.stop_id,vehicle:view.vehicle};
    completionNote();
    q("driver-completion-id").textContent=first.stop_id;
    q("driver-next-actions").hidden=true;
    q("driver-completion-confirmation").hidden=false;
    q("driver-complete").setAttribute("aria-expanded","true");
    controls();
    // Focus the non-destructive action; an accidental double click or key
    // repeat cannot acknowledge the newly presented confirmation.
    q("driver-completion-cancel").focus({preventScroll:true});
  };
  q("driver-completion-cancel").onclick=()=>closeCompletion(true);
  q("driver-completion-confirmation").addEventListener("keydown",event=>{
    if(event.key==="Escape"){event.preventDefault();closeCompletion(true);}
  });
  q("driver-completion-submit").onclick=async()=>{
    const request=pendingCompletion,first=view?.schedule[0];
    if(!request||busy||stopping||completing||expired||!navigator.onLine)return;
    if(request.revision!==view?.revision||request.stop_id!==first?.stop_id||request.vehicle!==view?.vehicle){
      closeCompletion();completionNote("Route changed. Check the updated next delivery.");return;
    }
    closeCompletion();
    completing=true;
    controls();
    try{
      // The original explicit revision/stop pair is authoritative. The
      // server still rejects stale completion after any unseen update.
      await run("/complete",{revision:request.revision,stop_id:request.stop_id});
    }finally{
      completing=false;controls();
      if(view&&!expired)q("driver-next-stop").focus({preventScroll:true});
    }
  };
  document.addEventListener("visibilitychange",()=>{
    if (document.visibilityState !== "visible") {
      closeCompletion();completionNote();
      if (sharing !== "off" || gpsWatch!==null) stopSharing();
    } else if (!busy && !expired && navigator.onLine && view) run("");
  });
  window.addEventListener("pagehide",()=>{ if(sharing!=="off"||gpsWatch!==null) stopSharing(); });
  // Pasting another driver's link into this same tab can be a fragment-only
  // navigation. Never keep the previous driver's capability or visible route.
  window.addEventListener("hashchange",()=>{
    const replacement=new URLSearchParams(location.hash.slice(1)).get("token");
    if(!replacement || replacement===token){
      if(location.hash)history.replaceState(null,"",location.pathname);
      return;
    }
    if(sharing!=="off"||gpsWatch!==null)stopSharing();
    q("driver-content").hidden=true;
    q("driver-controls-content").hidden=true;
    q("driver-deliveries").hidden=true;
    location.reload(); // fresh document reads and immediately scrubs new token
  });
  window.addEventListener("offline",()=>{
    if(!token||expired)return;
    closeCompletion();completionNote();
    if(mapMode==="street") setMapMode("offline",true);
    generation++;mustStop=true;stopWatch();sharing="off";
    q("driver-shared").dataset.sharing="off";q("driver-shared").textContent="Not sharing";
    positionLayer?.clearLayers();
    if(!view)q("driver-title").textContent="Connection unavailable";
    status(view?"Offline · live sync paused.":"Connect to the internet to open this driver link.",true);
    controls();
  });
  window.addEventListener("online",()=>{ if(autoMapFallback)setMapMode("street"); if (!busy&&!expired) run(view?"":"/sharing",view?undefined:{mode:"off"}); });
  setInterval(()=>{
    if (!token||expired||busy||stopping||!navigator.onLine||document.visibilityState!=="visible") return;
    if (sharing==="simulation") run("/simulate-position",{});
    else if(view) run("");
  },polling);
  if (token && navigator.onLine) run("/sharing",{mode:"off"});
  else if(token){
    q("driver-title").textContent="Connection unavailable";
    status("Connect to the internet to open this driver link.",true);
    controls();
  } else {
    q("driver-title").textContent="Open your driver link";
    status("Open the private invitation from your dispatcher.");
    controls();
  }
})();
