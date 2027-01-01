/* OptiMile map adapter. Leaflet is vendored locally; only optional map tiles
   request the external OSM service. No delivery records are transmitted. */
"use strict";
window.DispatchMap = (() => {
  let map,
    tiles,
    roads,
    baseLayers,
    baseLabels,
    baseMapData,
    baseRenderer,
    routeLayers,
    gpsLayer, gpsMarker, gpsCircle, gpsState = null,
    fleetLayer, fleetPositions = [],
    routeLines = new Map(),
    baseline,
    markers,
    activeData,
    activeMode = "offline",
    preferredMode = "street",
    coverageLayer,
    coverageRenderer,
    trafficLayer,
    pickedLayer,
    pickCallback = null,
    coverageBounds = null,
    showCoverage = false,
    tileFailures = 0,
    selectedVehicle = "",
    compare = false,
    bounds = null,
    draftLayer,
    draftMode = false,
    draftClick = null,
    draftMove = null,
    draftBounds = null,
    lastMapWidth = 0,
    lastMapHeight = 0,
    resizeTimer = null,
    animationFrame = null, visibleStopCount = 0;
  const q = (id) => document.getElementById(id);
  const node = (tag, cls, label) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (label !== undefined) n.textContent = label;
    return n;
  };
  const asLatLng = (path) => path.map(([lng, lat]) => [lat, lng]);
  const colorFor = (p) => p.color || "#222";
  const status = (text) => (q("map-status").textContent = text);
  function setup() {
    if (map) return;
    map = L.map("map", {
      preferCanvas: true,
      zoomControl: true,
      scrollWheelZoom: true,
      zoomSnap: 0.25,
      zoomDelta: 0.75,
      minZoom: 2,
      maxZoom: 19,
    }).setView([30.064, 31.253], 12.75);
    L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);
    map.createPane("localBasemap");
    map.getPane("localBasemap").style.zIndex = "260";
    map.getPane("localBasemap").style.pointerEvents = "none";
    map.createPane("localLabels");
    map.getPane("localLabels").style.zIndex = "390";
    map.getPane("localLabels").style.pointerEvents = "none";
    baseRenderer = L.canvas({ pane: "localBasemap", padding: 0.35 });
    roads = L.featureGroup().addTo(map);
    coverageLayer = L.featureGroup().addTo(map);
    coverageRenderer = L.svg({ padding: 0.5 });
    trafficLayer = L.featureGroup().addTo(map);
    pickedLayer = L.featureGroup().addTo(map);
    baseLayers = L.featureGroup().addTo(map);
    baseLabels = L.featureGroup().addTo(map);
    routeLayers = L.featureGroup().addTo(map);
    baseline = L.featureGroup().addTo(map);
    markers = L.featureGroup().addTo(map);
    draftLayer = L.featureGroup().addTo(map);
    gpsLayer = L.featureGroup().addTo(map);
    fleetLayer = L.featureGroup().addTo(map);
    map.on("dragstart", () => window.dispatchEvent(new Event("optimile-gps-pan")));
    map.on("click", (e) => {
      if (pickCallback) {
        const callback = pickCallback;
        pickCallback = null;
        q("map-wrap").classList.remove("is-editing");
        callback(e.latlng.lat, e.latlng.lng);
      } else if (draftMode && draftClick)
        draftClick(e.latlng.lat, e.latlng.lng);
    });
    // Correct OSM attribution; keep it visible even in offline mode.
    map.attributionControl.setPrefix("Leaflet");
    map.attributionControl.addAttribution(
      '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
    );
    tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      updateWhenIdle: true,
      keepBuffer: 1,
      referrerPolicy: "strict-origin-when-cross-origin",
    });
    tiles.on("tileload", () => {
      if (activeMode !== "street") return;
      tileFailures = 0;
      removeLocal();
      status("Street basemap · OpenStreetMap");
    });
    tiles.on("tileerror", () => {
      if (activeMode !== "street") return;
      tileFailures++;
      if (tileFailures >= 3) {
        setMode("offline", true);
        status("Online tiles unavailable · showing local road network");
      }
    });
    q("street-map").onclick = () => setMode("street");
    q("offline-map").onclick = () => setMode("offline");
    q("fit").onclick = fit;
    q("replay-routes").onclick = () => {
      bringMapIntoView();
      draw(true, true);
    };
    map.on("zoomend moveend", drawLabels);
    map.on("zoomend", () => OptiBasemap.markerDensity(map,q("map-wrap"),visibleStopCount));
    fetch("/api/v2/basemap")
      .then((r) => {
        if (!r.ok) throw Error("Offline names unavailable");
        return r.json();
      })
      .then((data) => {
        baseMapData = data;
        drawBase();
        if (activeMode === "offline") {
          showLocal();
          status("Named Cairo street map · offline");
        }
      })
      .catch(() => {});

    new ResizeObserver(() => {
      const width = q("map").offsetWidth,
        height = q("map").offsetHeight;
      if (!map || !width || !height) return;
      const substantiallyChanged =
        (lastMapWidth > 0 &&
          Math.abs(width - lastMapWidth) / lastMapWidth > 0.08) ||
        (lastMapHeight > 0 &&
          Math.abs(height - lastMapHeight) / lastMapHeight > 0.1);
      lastMapWidth = width;
      lastMapHeight = height;
      map.invalidateSize({ pan: true, animate: false });
      if (substantiallyChanged && bounds && !draftMode) {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(fit, 100);
      }
    }).observe(q("map"));
  }
  function setMode(mode, failed = false) {
    if (mode === "street" && !window.OfflineDispatch?.online()) mode = "offline";
    setup();
    if (activeMode === mode && preferredMode === mode && mode === "offline" &&
        map.hasLayer(baseLayers) && !failed) return;
    activeMode = mode;
    preferredMode = mode;
    q("street-map").setAttribute("aria-pressed", String(mode === "street"));
    q("offline-map").setAttribute("aria-pressed", String(mode === "offline"));
    q("map-wrap").dataset.mode = mode;
    if (mode === "street") {
      tileFailures = 0;
      showLocal();
      status("Loading street tiles · online");
      if (!map.hasLayer(tiles)) tiles.addTo(map);
    } else {
      if (map.hasLayer(tiles)) map.removeLayer(tiles);
      showLocal();
      if (!failed)
        status(
          baseMapData
            ? "Named Cairo street map · offline"
            : activeData?.input_kind === "simulation"
              ? "Local Cairo road network · offline"
              : "Local map · Cairo streets only",
        );
    }
  }
  function removeLocal() {
    for (const layer of [roads, baseLayers, baseLabels])
      if (map.hasLayer(layer)) map.removeLayer(layer);
  }
  function showLocal() {
    if (baseMapData) {
      if (map.hasLayer(roads)) map.removeLayer(roads);
      if (!map.hasLayer(baseLayers)) baseLayers.addTo(map);
      if (!map.hasLayer(baseLabels)) baseLabels.addTo(map);
      drawLabels();
    } else if (!map.hasLayer(roads)) roads.addTo(map);
  }
  function drawBase() {
    if (!baseMapData) return;
    OptiBasemap.drawGeometry(baseMapData, baseLayers, baseRenderer,
      document.documentElement.dataset.theme === "dark");
    drawLabels();
  }
  function drawLabels() {
    OptiBasemap.drawLabels(map, baseMapData, baseLabels);
  }
  function themeChanged() {
    if (baseMapData) drawBase();
  }
  function fit() {
    if (!map || !(bounds || (showCoverage && coverageBounds))) return;
    const mapRect = q("map").getBoundingClientRect();
    const dock = q("kpis");
    const dockRect = dock.getBoundingClientRect();
    const fullscreen =
      document.fullscreenElement ||
      document.querySelector(".map-panel.expanded-map");
    const overlap =
      !fullscreen &&
      !dock.hidden &&
      dockRect.top < mapRect.bottom &&
      dockRect.bottom > mapRect.top
        ? Math.min(mapRect.height * 0.4, mapRect.bottom - dockRect.top + 12)
        : 0;
    OptiBasemap.fitIfChanged(map,bounds || coverageBounds, {
      paddingTopLeft: [30, 30],
      paddingBottomRight: [30, 30 + overlap],
      maxZoom: 16.5,
      animate: false,
    });
  }
  function openDeliveryInSchedule(id) {
    const dynamic=Boolean(activeData?.dynamic);
    map.closePopup();
    const locate=()=>window.dispatchEvent(new CustomEvent("optimile-locate-delivery",{detail:{id,dynamic}}));
    if(document.fullscreenElement===document.querySelector(".map-panel")){
      document.exitFullscreen().then(locate,locate);
    }else{
      if(document.querySelector(".map-panel").classList.contains("expanded-map"))q("fullscreen").click();
      locate();
    }
  }
  function popup(p) {
    const detail = node("div", "map-detail");
    detail.append(
      node(
        "small",
        null,
        p.vehicle_origin
          ? "VEHICLE CHECKPOINT"
          : p.completed
            ? "COMPLETED DELIVERY"
            : p.depot
              ? "ORIGIN"
              : "DELIVERY STOP",
      ),
      node(
        "strong",
        null,
        p.vehicle_origin ? p.vehicle : p.depot ? "Distribution depot" : p.id,
      ),
    );
    if (!p.vehicle_origin && !p.depot) {
      const id=detail.querySelector("strong");
      id.dataset.noTranslate = "";
      id.dir = "auto";
    }
    if (!p.depot) {
      detail.append(
        node(
          "p",
          null,
          `${p.vehicle || "Unassigned"} · sequence ${p.order ?? "—"}`,
        ),
        node(
          "p",
          null,
          `${p.packages ?? "—"} packages · ${Number.isFinite(p.service_seconds) ? (p.service_seconds / 60).toFixed(1) + " min service" : "—"}`,
        ),
      );
      const schedule =
        activeData?.plan?.vehicle_routes?.find(
          (v) => v.vehicle_id === p.vehicle,
        )?.schedule ||
        activeData?.plan?.vehicle_routes?.find(
          (v) => v.vehicle_id === p.vehicle,
        )?.diagnostic_schedule ||
        activeData?.plan?.schedule;
      const arrival = schedule?.stops?.find(
        (s) => s.stop_id === p.id,
      )?.arrival_seconds;
      const eta=Number.isFinite(p.eta_seconds)?p.eta_seconds:arrival;
      if(Number.isFinite(eta) && activeData?.departure_time){
        detail.append(node("p",null,"ETA "+clockETA(eta,activeData.departure_time)));
      }
      if(p.has_time_window && activeData?.departure_time){
        const fmt=offset=>clockETA(offset*3600,activeData.departure_time);
        detail.append(node("p",null,`Window ${fmt(p.tw_start_h)}–${fmt(p.tw_end_h)}`));
      }
      if (p.vehicle && (activeData?.dynamic || activeData?.status==="feasible")) {
        const action=node("button","map-delivery-link","View delivery");
        action.type="button";
        action.addEventListener("click",()=>openDeliveryInSchedule(p.id));
        detail.append(action);
      }
    }
    return detail;
  }
  const markerCache=new WeakMap();
  function marker(p) {
    const cached=markerCache.get(p);
    if(cached)return cached;
    const icon = document.createElement("div");
    icon.className = p.vehicle_origin
      ? "map-pin vehicle-origin-pin"
      : p.completed
        ? "map-pin completed-pin"
        : p.depot
          ? "map-pin depot-pin"
          : p.order
            ? "map-pin stop-pin"
            : "map-pin unassigned-pin";
    icon.textContent = p.vehicle_origin
      ? "V" + p.vehicle.split(" ").at(-1)
      : p.completed
        ? "✓"
        : p.depot
          ? "D"
          : String(p.order ?? "");
    icon.dataset.vehicle = p.vehicle || "";
    icon.dataset.order = String(p.order ?? "");
    icon.style.setProperty(
      "--pin",
      p.vehicle_origin
        ? colorFor(p)
        : p.completed
          ? "#777"
          : p.depot
            ? "#141414"
            : colorFor(p),
    );
    const m = L.marker([p.lat, p.lng], {
      icon: L.divIcon({
        html: icon,
        className: "route-marker",
        iconSize: p.depot ? [30, 30] : [24, 24],
        iconAnchor: p.depot ? [15, 15] : [12, 12],
      }),
      title: p.vehicle_origin
        ? p.vehicle + " checkpoint"
        : p.completed
          ? p.id + " · completed"
          : p.depot
            ? "Depot"
            : `${p.id} · ${p.vehicle || "Unassigned"}`,
      keyboard: true,
      zIndexOffset: p.vehicle_origin ? 800 : p.depot ? 500 : 0,
    });
    m.on("add",()=>{
      const element=m.getElement();
      if(!element)return;
      if(!p.vehicle_origin && !p.depot)element.setAttribute("data-no-translate","");
      // Include the visible short marker identifier in the accessible name
      // (speech controls can use V1, D or the delivery's visible number).
      const shortLabel = p.order && !p.completed && !p.depot && !p.vehicle_origin
        ? `#${p.order}` : icon.textContent;
      element.setAttribute("aria-label",shortLabel
        ? shortLabel + " · " + m.options.title : m.options.title);
    });
    // Build popup content only when a delivery is inspected, not for each
    // of up to 100 markers on every vehicle filter change.
    m.bindPopup(()=>popup(p), { maxWidth: 220, closeButton: true });
    m.on("click", () => {
      if (!pickCallback) return;
      const callback = pickCallback;
      pickCallback = null;
      q("map-wrap").classList.remove("is-editing");
      m.closePopup();
      callback(p.lat, p.lng);
    });
    m._optimileStop = p.id;
    m._optimileVehicle = p.vehicle || "";
    markerCache.set(p,m);
    return m;
  }
  // Stops, vehicle checkpoints and the depot can share one exact coordinate.
  // One explicit location badge keeps every identity accessible without
  // jittering positions or letting the last painted marker hide the rest.
  function coLocatedGroups(points) {
    const byPosition = new Map();
    for (const p of points) {
      const key = p.lat + "|" + p.lng;
      if (!byPosition.has(key)) byPosition.set(key, []);
      byPosition.get(key).push(p);
    }
    return [...byPosition.values()].filter(group => group.length > 1);
  }
  function revealSharedDelivery(marker) {
    const list=marker.getPopup()?.getElement()?.querySelector(".shared-delivery-list");
    const selected=list?.querySelector(".is-highlighted");
    if (selected) {
      const item=selected.getBoundingClientRect(), viewport=list.getBoundingClientRect();
      if(item.top < viewport.top) list.scrollTop += item.top-viewport.top;
      else if(item.bottom > viewport.bottom) list.scrollTop += item.bottom-viewport.bottom;
    }
  }
  function locationGroupMarker(group) {
    const depot = group.find(p => p.depot && !p.vehicle_origin);
    const vehicles = group.filter(p => p.vehicle_origin);
    const deliveries = group.filter(p => !p.depot && !p.vehicle_origin);
    const first = group[0];
    const vehicleCode = vehicles.length === 1 ? "V" + vehicles[0].vehicle.split(" ").at(-1) : vehicles.length + "V";
    const badge = [depot ? "D" : "", vehicles.length ? vehicleCode : "",
      deliveries.length ? deliveries.length + "S" : ""].filter(Boolean).join(" · ");
    const sharedCheckpoint = vehicles.length > 1 || Boolean(depot && vehicles.length);
    const classes = ["map-pin", "grouped-location-pin", vehicles.length ? "vehicle-origin-pin" : "",
      sharedCheckpoint ? "shared-checkpoint-pin" : "", deliveries.length ? "shared-delivery-pin" : ""];
    const icon = node("div", classes.filter(Boolean).join(" "));
    icon.style.setProperty("--pin", "#f4f6f8");
    icon.append(node("span", "checkpoint-caption", badge));
    const dots = node("span", "checkpoint-dots");
    dots.setAttribute("aria-hidden", "true");
    const colors = new Set([...vehicles,...deliveries].map(colorFor));
    for (const color of colors) {
      const dot = node("i");
      dot.style.backgroundColor = color;
      dots.append(dot);
    }
    icon.append(dots);
    if (vehicles.length) icon.dataset.checkpointCount = String(vehicles.length);
    icon.dataset.atDepot = String(Boolean(depot));
    if (deliveries.length) icon.dataset.deliveryCount = String(deliveries.length);
    const title = [depot ? "Distribution depot" : "",
      vehicles.length > 1 ? "Shared vehicle checkpoints" : vehicles.length ? "Vehicle checkpoint" : "",
      vehicles.map(v => v.vehicle).join(" · "),
      deliveries.length ? deliveries.length + (deliveries.length === 1 ? " delivery stop" : " delivery stops") : ""].filter(Boolean).join(" · ");
    const width = Math.max(42, badge.length * 6 + 17, colors.size * 7 + 12, depot ? 62 : 0);
    const m = L.marker([first.lat, first.lng], {
      icon: L.divIcon({ html: icon, className: "route-marker checkpoint-group-marker",
        iconSize: [width, 34], iconAnchor: [width / 2, 17] }),
      title, keyboard: true, zIndexOffset: vehicles.length ? 850 : 650,
    });
    m.on("add", () => m.getElement()?.setAttribute("aria-label", badge + " · " + title));
    m.bindPopup(() => {
      const detail = node("div", "map-detail checkpoint-detail");
      detail.append(node("small", null, depot ? "ORIGIN" : vehicles.length ? "VEHICLE CHECKPOINT" : "DELIVERY STOP"),
        node("strong", null, depot ? "Distribution depot" : deliveries.length ? "Shared location" : "Shared vehicle checkpoints"));
      if (vehicles.length) {
        if (depot || deliveries.length) detail.append(node("p", null, vehicles.length > 1
          ? "Vehicles at this checkpoint" : "Vehicle at this checkpoint"));
        const list = node("div", "checkpoint-vehicles");
        for (const v of vehicles) {
          const dot = node("i");
          dot.style.backgroundColor = colorFor(v);
          dot.setAttribute("aria-hidden", "true");
          const item = node("button", "checkpoint-vehicle");
          item.type = "button";
          item.append(dot, node("span", null, v.vehicle));
          item.disabled = selectedVehicle === v.vehicle;
          item.addEventListener("click", () => {
            const select = q("dynamic-vehicle");
            if (![...select.options].some(option => option.value === v.vehicle)) return;
            map.closePopup();
            select.value = v.vehicle;
            select.dispatchEvent(new Event("change"));
            q("fit").focus({preventScroll:true});
          });
          list.append(item);
        }
        detail.append(list);
      }
      if (deliveries.length) {
        detail.append(node("p", null, "Deliveries at this location"));
        const list = node("div", "shared-delivery-list");
        for (const p of deliveries) {
          const actionable = p.vehicle && (activeData?.dynamic || activeData?.status === "feasible");
          const item = node(actionable ? "button" : "div", "shared-delivery-row");
          item.dataset.stop = p.id;
          item.classList.toggle("is-highlighted",m._optimileFocus === p.id);
          const dot = node("i");
          dot.setAttribute("aria-hidden", "true");
          dot.style.backgroundColor = p.completed ? "#646464" : colorFor(p);
          const main = node("span", "shared-delivery-label");
          const raw = node("span", "shared-delivery-id", p.id);
          raw.dataset.noTranslate = "";
          raw.dir = "auto";
          const info = node("small", null, [p.order ? "#" + p.order : "", p.vehicle || "Unassigned",
            p.completed ? "Completed" : ""].filter(Boolean).join(" · "));
          main.append(raw,info);
          item.append(dot,main);
          if (actionable) {
            item.type = "button";
            const arrow=inlineArrow(true);
            arrow.classList.add("shared-delivery-arrow");
            item.append(arrow);
            item.addEventListener("click",()=>openDeliveryInSchedule(p.id));
          }
          list.append(item);
        }
        detail.append(list);
      }
      return detail;
    }, {maxWidth:240,closeButton:true});
    m.on("popupopen",()=>revealSharedDelivery(m));
    m.on("click", () => {
      if (!pickCallback) {
        m._optimileFocus = null;
        for(const row of m.getPopup()?.getElement()?.querySelectorAll(".is-highlighted")||[])
          row.classList.remove("is-highlighted");
        return;
      }
      const callback = pickCallback;
      pickCallback = null;
      q("map-wrap").classList.remove("is-editing");
      m.closePopup();
      callback(first.lat, first.lng);
    });
    m._optimileStop = depot?.id || first.id;
    m._optimileStops = group.map(p=>p.id);
    return m;
  }
  function cancelAnimation() {
    if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }
  function draw(animate = false, forceMotion = false) {
    cancelAnimation();
    if (!activeData) return;
    const data = activeData;
    routeLayers.clearLayers();
    routeLines.clear();
    baseline.clearLayers();
    markers.clearLayers();
    const points = data.stops.filter(
      (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng),
    );
    const animated = [];
    const pendingIds = new Set();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const visiblePaths = (data.map?.paths || []).filter(
      (route) => !selectedVehicle || route.vehicle === selectedVehicle,
    );
    const routeOrders = new Map(
      data.routes.map((r) => [r.vehicle, r.sequence.slice(1)]),
    );
    const validBoundaries = (route) => {
      const boundaries = route.stop_path_indices;
      const expected = routeOrders.get(route.vehicle);
      return (
        Array.isArray(boundaries) &&
        expected?.length === boundaries.length &&
        boundaries.length > 0 &&
        boundaries.every(
          (stop, i) =>
            stop.stop_id === expected[i] &&
            Number.isInteger(stop.path_index) &&
            stop.path_index >= (i ? boundaries[i - 1].path_index : 0) &&
            stop.path_index < route.path.length,
        ) &&
        boundaries.at(-1).path_index === route.path.length - 1
      );
    };
    const canReplay =
      data.status === "feasible" && visiblePaths.some(validBoundaries);
    for (const route of visiblePaths) {
      const line = asLatLng(route.path);
      if (line.length < 2) continue;
      const animatedRoute =
        animate && (!reduce || forceMotion) && validBoundaries(route);
      const initial = animatedRoute ? [line[0]] : line;
      const border = L.polyline(initial, {
        color: "#171717",
        weight: 7,
        opacity: 0.78,
        lineJoin: "round",
        interactive: false,
      }).addTo(routeLayers);
      const front = L.polyline(initial, {
        color: route.color,
        weight: 4.5,
        opacity: 1,
        lineJoin: "round",
        interactive: false,
      }).addTo(routeLayers);
      routeLines.set(route.vehicle, {border, front, original: line, trimmed:false});
      if (animatedRoute) {
        const cumulative = [0];
        for (let i = 1; i < line.length; i++)
          cumulative.push(
            cumulative[i - 1] + map.distance(line[i - 1], line[i]),
          );
        for (const boundary of route.stop_path_indices)
          pendingIds.add(boundary.stop_id);
        const head = L.circleMarker(line[0], {
          radius: 6,
          color: "#fff",
          weight: 2,
          fillColor: route.color,
          fillOpacity: 1,
          interactive: false,
        }).addTo(routeLayers);
        animated.push({
          line,
          cumulative,
          border,
          front,
          head,
          boundaries: route.stop_path_indices,
          next: 0,
          finished: false,
        });
      }
    }
    const pendingMarkers = new Map();
    const visible = points.filter(
      (p) =>
        (p.depot && !p.vehicle_origin) ||
        !selectedVehicle ||
        p.vehicle === selectedVehicle,
    );
    visibleStopCount = visible.filter(p=>!p.depot && !p.vehicle_origin).length;
    OptiBasemap.markerDensity(map,q("map-wrap"),visibleStopCount);
    const allShared = coLocatedGroups(visible);
    // During route replay, first reveal each stop normally. When all reveal
    // steps finish, reconcile the exact co-locations once.
    const shared = allShared.filter(group=>!group.some(p=>pendingIds.has(p.id)));
    const deferredShared = shared.length !== allShared.length;
    const grouped = new Set(shared.flat());
    for (const point of visible) {
      if (grouped.has(point)) continue;
      const pending = !point.depot && pendingIds.has(point.id);
      const pin = marker(
        pending ? { ...point, order: null, vehicle: null, color: null } : point,
      ).addTo(markers);
      if (pending) pendingMarkers.set(point.id, { point, pin });
    }
    for (const group of shared) locationGroupMarker(group).addTo(markers);
    const reveal = (stopId) => {
      const entry = pendingMarkers.get(stopId);
      if (!entry) return;
      markers.removeLayer(entry.pin);
      marker(entry.point).addTo(markers);
      pendingMarkers.delete(stopId);
    };
    q("replay-routes").hidden = !canReplay || animated.length > 0;
    q("map-wrap").dataset.routeState = data.dynamic
      ? "dynamic"
      : animated.length
        ? "animating"
        : data.status === "preview"
          ? "preview"
          : data.status === "feasible"
            ? "complete"
            : "empty";
    if (animated.length) {
      // Every vehicle starts together; each leg uses its actual road-path
      // boundary. Small per-stop pauses make the delivery order legible.
      const longest = Math.max(1, ...animated.map((r) => r.cumulative.at(-1)));
      for (const route of animated) {
        const distance = route.cumulative.at(-1);
        const count = route.boundaries.length;
        const budget = Math.max(1650, (3100 * distance) / longest);
        const minLeg = Math.min(120, 2200 / count);
        const hold = Math.min(100, 1400 / count);
        let clock = 0,
          from = 0;
        route.legs = route.boundaries.map(({ stop_id, path_index: to }) => {
          const legDistance = route.cumulative[to] - route.cumulative[from];
          const arrival =
            clock +
            Math.max(
              minLeg,
              budget * (distance ? legDistance / distance : 1 / count),
            );
          const leg = { stopId: stop_id, from, to, start: clock, arrival };
          from = to;
          clock = arrival + hold;
          return leg;
        });
      }
      // Start the clock on the first painted frame, not before expensive
      // geometry/DOM work. Clamp long frames so a slow device can't skip the visualization.
      let lastFrame = null,
        elapsed = 0;
      const tick = (now) => {
        if (lastFrame !== null)
          elapsed += Math.min(90, Math.max(0, now - lastFrame));
        lastFrame = now;
        for (const route of animated) {
          if (route.finished) continue;
          const { line, cumulative, border, front, head, legs } = route;
          while (
            route.next < legs.length &&
            elapsed >= legs[route.next].arrival
          ) {
            reveal(legs[route.next].stopId);
            route.next++;
          }
          if (route.next === legs.length) {
            border.setLatLngs(line);
            front.setLatLngs(line);
            routeLayers.removeLayer(head);
            route.finished = true;
            continue;
          }
          const leg = legs[route.next];
          const progress = Math.min(
            1,
            Math.max(0, (elapsed - leg.start) / (leg.arrival - leg.start)),
          );
          const goal =
            cumulative[leg.from] +
            (cumulative[leg.to] - cumulative[leg.from]) * progress;
          let hi = leg.from + 1;
          while (hi < leg.to && cumulative[hi] < goal) hi++;
          let partial;
          if (leg.from === leg.to || progress === 1)
            partial = line.slice(0, leg.to + 1);
          else {
            const lo = hi - 1;
            const frac =
              cumulative[hi] > cumulative[lo]
                ? Math.min(
                    1,
                    Math.max(
                      0,
                      (goal - cumulative[lo]) /
                        (cumulative[hi] - cumulative[lo]),
                    ),
                  )
                : 0;
            partial = [
              ...line.slice(0, hi),
              line[lo].map((value, j) => value + (line[hi][j] - value) * frac),
            ];
          }
          border.setLatLngs(partial);
          front.setLatLngs(partial);
          head.setLatLng(partial.at(-1));
        }
        if (animated.some((r) => !r.finished))
          animationFrame = requestAnimationFrame(tick);
        else {
          animationFrame = null;
          if (deferredShared && activeData === data) { draw(false); return; }
          q("map-wrap").dataset.routeState = "complete";
          q("replay-routes").hidden = !canReplay;
        }
      };
      animationFrame = requestAnimationFrame(tick);
    }
    if (compare && data.map?.baseline && !selectedVehicle)
      L.polyline(asLatLng(data.map.baseline.path), {
        color: "#475569",
        weight: 3.5,
        dashArray: "8 7",
        opacity: 0.85,
        interactive: false,
      }).addTo(baseline);
    const vertices = visible.map((p) => [p.lat, p.lng]);
    for (const route of data.map?.paths || [])
      if (!selectedVehicle || route.vehicle === selectedVehicle)
        vertices.push(...asLatLng(route.path));
    if (compare && data.map?.baseline && !selectedVehicle)
      vertices.push(...asLatLng(data.map.baseline.path));
    bounds = vertices.length ? L.latLngBounds(vertices) : null;
    const leg = q("legend");
    leg.replaceChildren(node("span", null, "◆ Depot"));
    if (compare && data.map?.baseline)
      leg.append(node("span", null, "╌ Driver baseline"));
    if (!data.routes.length) leg.append(node("span", null, "● Delivery stop"));
    if (allShared.some(group=>group.some(p=>!p.depot && !p.vehicle_origin)))
      leg.append(node("span",null,"S Shared stops"));
    if (data.dynamic) {
      leg.append(node("span", null, "V Vehicle checkpoint"));
      if (data.completed?.length) leg.append(node("span", null, "✓ Completed"));
    }
    // In dispatch, a single selector controls the vehicle view. The map
    // legend remains a passive color key in the fleet overview only.
    for (const r of data.routes) {
      if(data.dynamic && selectedVehicle) continue;
      const item = node(data.dynamic ? "span" : "button", "legend-item"),
        dot = node("i");
      dot.style.background = r.color;
      item.append(dot, document.createTextNode(r.vehicle));
      if (!data.dynamic) {
        item.type = "button";
        item.setAttribute("aria-pressed", String(selectedVehicle === r.vehicle));
        item.onclick = () => {
          const value = selectedVehicle === r.vehicle ? "" : r.vehicle;
          q("vehicle-filter").value = value;
          q("vehicle-filter").dispatchEvent(new Event("change"));
        };
      }
      leg.append(item);
    }
    drawFleetPositions();
    applyGPS(false);
  }
  function bringMapIntoView() {
    if (
      document.fullscreenElement ||
      document.querySelector(".map-panel.expanded-map")
    )
      return;
    const wrap = q("map-wrap");
    const rect = wrap.getBoundingClientRect();
    const headerBottom = document
      .querySelector(".topbar")
      .getBoundingClientRect().bottom;
    // If lengthy fleet settings or a mobile form scrolled the map away,
    // reveal it before starting the animation rather than spending its first
    // frames on an off-screen map.
    if (
      rect.top < headerBottom + 2 ||
      (rect.bottom > innerHeight && rect.top > headerBottom + 40)
    )
      wrap.scrollIntoView({ behavior: "instant", block: "start" });
  }
  function render(
    data,
    baselineEnabled = false,
    animate = false,
    preserveView = false,
  ) {
    setup();
    draftMode = false;
    draftLayer.clearLayers();
    q("map-wrap").classList.remove("is-editing");
    activeData = data;
    gpsState = null;
    pickCallback = null;
    trafficLayer.clearLayers();
    pickedLayer.clearLayers();
    map.attributionControl.removeAttribution("© TomTom");
    if (data.traffic?.source === "tomtom")
      map.attributionControl.addAttribution("© TomTom");
    if (data.dynamic && data.traffic?.source === "simulated") {
      L.circle([data.traffic.lat, data.traffic.lng], {
        radius: data.traffic.radius_m,
        color: "#df8a23",
        fillColor: "#df8a23",
        fillOpacity: 0.12,
        weight: 2,
        dashArray: "6 5",
        interactive: false,
      }).addTo(trafficLayer);
    }
    compare = baselineEnabled;
    if(data.dynamic) {
      const chosen=q("dynamic-vehicle").value;
      selectedVehicle=data.fleet?.some(v=>v.vehicle===chosen)?chosen:"";
    } else {
      const chosen=preserveView?q("vehicle-filter").value:"";
      selectedVehicle=data.routes?.some(r=>r.vehicle===chosen)?chosen:"";
    }
    q("map-wrap").dataset.vehicleFilter=selectedVehicle;
    roads.clearLayers();
    if (data.map?.roads?.length)
      L.polyline(
        data.map.roads.map((row) => asLatLng(row.path)),
        { color: "#91a3b5", weight: 1.2, opacity: 0.55, interactive: false },
      ).addTo(roads);
    if (animate && data.status === "feasible") bringMapIntoView();
    draw(animate);
    q("map-empty").hidden = Boolean(data.stops?.length);
    map.invalidateSize({ pan: false });
    if (!preserveView) fit();
    // Preserve the chosen street/offline layer while editing or re-planning.
    if (activeMode !== preferredMode) setMode(preferredMode);
  }
  function clear() {
    setup();
    cancelAnimation();
    activeData = null;
    setGPS(null);
    fleetPositions=[];
    fleetLayer.clearLayers();
    routeLines.clear();
    draftMode = false;
    selectedVehicle = "";
    compare = false;
    pickCallback = null;
    map.attributionControl.removeAttribution("© TomTom");
    for (const layer of [
      routeLayers,
      baseline,
      markers,
      draftLayer,
      roads,
      trafficLayer,
      pickedLayer,
    ])
      layer.clearLayers();
    bounds = null;
    q("map-empty").hidden = false;
    q("map-wrap").classList.remove("is-editing");
    q("map-wrap").dataset.routeState = "empty";
    q("replay-routes").hidden = true;
    q("legend").replaceChildren(
      node("span", null, "◆ Depot"),
      node("span", null, "● Delivery stop"),
    );
    if (showCoverage && coverageBounds) fit();
  }
  function configureCoverage(extent, enabled) {
    setup();
    showCoverage = enabled;
    coverageBounds = extent
      ? L.latLngBounds([
          [extent.south, extent.west],
          [extent.north, extent.east],
        ])
      : null;
    coverageLayer.clearLayers();
    q("coverage-key").hidden = !enabled || !coverageBounds;
    if (enabled && coverageBounds) {
      L.rectangle(coverageBounds, {
        color: "#1687c3",
        weight: 2.5,
        dashArray: "7 5",
        fill: false,
        interactive: false,
        className: "routing-coverage",
        renderer: coverageRenderer,
      }).addTo(coverageLayer);
    }
    if (activeMode !== preferredMode) setMode(preferredMode);
  }
  function beginDraft(extent, onClick, onMove) {
    setup();
    cancelAnimation();
    q("map-wrap").dataset.routeState = "draft";
    q("replay-routes").hidden = true;
    draftMode = true;
    draftClick = onClick;
    draftMove = onMove;
    activeData = null;
    setGPS(null);
    routeLines.clear();
    routeLayers.clearLayers();
    baseline.clearLayers();
    markers.clearLayers();
    draftLayer.clearLayers();
    selectedVehicle = "";
    compare = false;
    configureCoverage(extent, true);
    q("map-wrap").classList.add("is-editing");
    q("map-empty").hidden = true;
    draftBounds = L.latLngBounds([
      [extent.south, extent.west],
      [extent.north, extent.east],
    ]);
    bounds = draftBounds;
    map.invalidateSize({ pan: true, animate: false });
    fit();
    requestAnimationFrame(() => {
      if (draftMode) {
        map.invalidateSize({ pan: true, animate: false });
        map.fitBounds(draftBounds, { padding: [32, 32], animate: false });
      }
    });
  }
  function renderDraft(depot, stops) {
    if (!draftMode) return;
    draftLayer.clearLayers();
    visibleStopCount = stops.length;
    OptiBasemap.markerDensity(map,q("map-wrap"),visibleStopCount);
    for (const [p, label, isDepot] of [
      ...(depot ? [[depot, "D", true]] : []),
      ...stops.map((p) => [p, "", false]),
    ]) {
      const icon = node(
        "div",
        isDepot ? "map-pin depot-pin" : "map-pin unassigned-pin",
        label,
      );
      icon.style.setProperty("--pin", isDepot ? "#141414" : "#222");
      const m = L.marker([p.lat, p.lng], {
        draggable: true,
        icon: L.divIcon({
          html: icon,
          className: "route-marker",
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        }),
        title: isDepot ? "Move depot" : "Move " + p.id,
      });
      m.on("dragend", () => {
        const point = m.getLatLng();
        if (draftMove)
          draftMove(isDepot ? "DEPOT" : p.id, point.lat, point.lng);
      });
      m.addTo(draftLayer);
    }
    const all = [...(depot ? [depot] : []), ...stops];
    bounds = all.length
      ? L.latLngBounds(all.map((p) => [p.lat, p.lng]))
      : draftBounds;
    q("legend").replaceChildren(
      node("span", null, "◆ Draft depot"),
      node("span", null, "● Draft delivery stops"),
    );
  }
  function endDraft() {
    if (draftMode) {
      draftMode = false;
      draftLayer.clearLayers();
      q("map-wrap").classList.remove("is-editing");
    }
  }
  function setCompare(value) {
    compare = value;
    draw();
    if (value) fit();
  }
  function selectVehicle(name) {
    selectedVehicle = name;
    q("map-wrap").dataset.vehicleFilter=selectedVehicle;
    draw();
    fit();
  }
  function focusStop(id) {
    if (!activeData) return;
    const matching = x => x._optimileStop === id || x._optimileStops?.includes(id);
    let m = markers.getLayers().find(matching);
    if (!m) {
      if(activeData.dynamic) {
        const target=activeData.stops.find(p=>p.id===id);
        q("dynamic-vehicle").value=target?.vehicle||"";
        q("dynamic-vehicle").dispatchEvent(new Event("change"));
      } else {
        selectedVehicle="";
        draw();
      }
      m = markers.getLayers().find(matching);
    }
    if (m) {
      map.setView(m.getLatLng(), Math.max(15.5, map.getZoom()), {
        animate: false,
      });
      if (m._optimileStops) {
        m._optimileFocus = id;
        const detail=m.getPopup()?.getElement();
        if (detail) for(const row of detail.querySelectorAll(".shared-delivery-row"))
          row.classList.toggle("is-highlighted",row.dataset.stop===id);
      }
      m.openPopup();
      if (m._optimileStops) revealSharedDelivery(m);
      bringMapIntoView();
    }
  }
  function applyGPS(follow) {
    if (!map || !gpsLayer) return;
    // Replace only the selected vehicle's remaining line; other vehicles and
    // stop markers are untouched. Clearing GPS restores planned geometry.
    for (const [vehicle, lines] of routeLines) {
      const tracked = gpsState?.vehicle === vehicle && gpsState.path;
      // Only touch a tracked or previously trimmed line. In particular,
      // never overwrite the planner's replay or redraw other vehicle paths
      // on every location fix.
      if (!tracked && !lines.trimmed) continue;
      const line = tracked ? asLatLng(gpsState.path) : lines.original;
      lines.border.setLatLngs(line); lines.front.setLatLngs(line);
      lines.trimmed = Boolean(tracked);
    }
    if (!gpsState || (selectedVehicle && selectedVehicle !== gpsState.vehicle)) {
      gpsLayer.clearLayers();
      gpsMarker = gpsCircle = null;
      return;
    }
    const p = gpsState.point;
    if (!gpsMarker) {
      gpsCircle = L.circle(p, {radius:gpsState.accuracy,color:"#147dc0",weight:1,
        fillColor:"#38aef5",fillOpacity:.14,interactive:false}).addTo(gpsLayer);
      const icon = node("div","gps-position-dot");
      gpsMarker = L.marker(p,{icon:L.divIcon({html:icon,className:"gps-position-marker",
        iconSize:[24,24],iconAnchor:[12,12]}),interactive:false,keyboard:false,zIndexOffset:2000}).addTo(gpsLayer);
    }
    gpsMarker.setLatLng(p);
    gpsMarker.getElement()?.classList.toggle("gps-stale",gpsState.stale);
    gpsCircle.setLatLng(p).setRadius(Math.min(50,gpsState.accuracy));
    if (follow && gpsState.follow && !draftMode && !pickCallback) {
      if (map.getZoom() < 16) map.setView(p,16,{animate:false});
      else map.panTo(p,{animate:false});
    }
  }
  function setGPS(state) {
    if (!state && !gpsState && !gpsMarker) return;
    gpsState = state;
    applyGPS(true);
  }
  function setFleetPositions(vehicles) {
    fleetPositions=vehicles || [];
    drawFleetPositions();
  }
  function drawFleetPositions() {
    if (!map || !fleetLayer) return;
    fleetLayer.clearLayers();
    for(const v of fleetPositions) {
      if(selectedVehicle && v.vehicle!==selectedVehicle) continue;
      const p=v.position;
      if(!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng))continue;
      const simulated=p.source==="simulation";
      const label=node("span","fleet-live-marker"+(simulated?" simulated":""),v.vehicle+" · "+(simulated?"Demo":"GPS"));
      L.marker([p.lat,p.lng],{icon:L.divIcon({className:"",html:label,iconSize:[96,23],iconAnchor:[48,11]}),
        interactive:false,keyboard:false,zIndexOffset:1100}).addTo(fleetLayer);
    }
  }
  function resize() {
    if (map && q("map").offsetWidth)
      map.invalidateSize({ pan: true, animate: false });
  }
  // Map-coordinate projection is used by the browser acceptance check to click
  // genuine public-road locations rather than arbitrary pixels.
  function projectPoint(lat, lng) {
    const p = map.latLngToContainerPoint([lat, lng]);
    return { x: p.x, y: p.y };
  }
  return {
    render,
    clear,
    configureCoverage,
    useOffline: () => setMode("offline"),
    fit,
    setCompare,
    selectVehicle,
    focusStop,
    resize,
    themeChanged,
    beginDraft,
    renderDraft,
    endDraft,
    projectPoint,
    setGPS,
    setFleetPositions,
    pickLocation(callback) {
      setup();
      pickCallback = callback;
      q("map-wrap").classList.add("is-editing");
    },
    showPickedPoint(lat, lng) {
      setup();
      pickedLayer.clearLayers();
      L.circleMarker([lat, lng], {
        radius: 10,
        color: "#26b1e6",
        weight: 3,
        fillColor: "#fff",
        fillOpacity: 0.8,
        dashArray: "4 3",
        interactive: false,
      }).addTo(pickedLayer);
    },
    clearPickedPoint() {
      if (pickedLayer) pickedLayer.clearLayers();
    },
    cancelPick() {
      pickCallback = null;
      if (!draftMode) q("map-wrap").classList.remove("is-editing");
    },
  };
})();
