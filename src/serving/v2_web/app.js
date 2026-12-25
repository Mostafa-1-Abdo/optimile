"use strict";
const q = (id) => document.getElementById(id),
  el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
const num = (x, d = 0) =>
  Number.isFinite(x)
    ? x.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d })
    : "—";
const duration = (s) => {
  if (!Number.isFinite(s)) return "—";
  const m = Math.round(s / 60);
  return m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + "m";
};
const mins = (s) => (Number.isFinite(s) ? num(s / 60, 1) + " min" : "—");
function clockETA(seconds, departure) {
  if (!Number.isFinite(seconds)) return "—";
  if (!departure) return duration(seconds);
  const [h, m] = departure.split(":").map(Number),
    total = h * 60 + m + Math.round(seconds / 60),
    days = Math.floor(total / 1440),
    within = ((total % 1440) + 1440) % 1440,
    hour = String(Math.floor(within / 60)).padStart(2, "0"),
    minute = String(within % 60).padStart(2, "0");
  return hour + ":" + minute + (days ? (days > 0 ? " +" : " ") + days + "d" : "");
}
let catalog = null,
  last = null,
  customCSV = null,
  showBaseline = false,
  manifestRows = [],
  estimatedDutyHours = null,
  draftDepot = null,
  draftStops = [],
  draftAction = "depot",
  draftCounter = 0,
  drafting = false,
  individualValues = [],
  explicitRun = false;
async function api(path, options = {}) {
  const res = await fetch(path, options);
  const body = await res.json();
  if (!res.ok)
    throw Error(typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail));
  return body;
}
function notice(text, error = false) {
  q("notice").textContent = text;
  q("notice").classList.toggle("error", error);
}
q("baseline").onclick = () => {
  showBaseline = !showBaseline;
  q("baseline").setAttribute("aria-pressed", String(showBaseline));
  DispatchMap.setCompare(showBaseline);
};
const theme = q("theme");
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  theme.setAttribute("aria-pressed", String(dark));
  DispatchMap.themeChanged();
  try {
    localStorage.setItem("optimile-theme", dark ? "dark" : "light");
  } catch (e) {}
}
theme.onclick = () => setTheme(document.documentElement.dataset.theme !== "dark");
try {
  setTheme(localStorage.getItem("optimile-theme") === "dark");
} catch (e) {
  setTheme(false);
}
function downloadFile(contents, type, name) {
  const url = URL.createObjectURL(new Blob([contents], { type })),
    a = el("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function filteredRows() {
  const v = q("vehicle-filter").value,
    search = q("stop-filter").value.trim().toLowerCase();
  return manifestRows.filter(
    (r) => (!v || r.vehicle === v) && (!search || r.id.toLowerCase().includes(search)),
  );
}
function renderManifest() {
  const body = q("stops-table");
  body.replaceChildren();
  const filtered = filteredRows();
  q("visible-stops").textContent = `${filtered.length} / ${manifestRows.length} stops`;
  for (const r of filtered) {
    const tr = el("tr", "stop-row");
    tr.tabIndex = 0;
    tr.setAttribute("aria-label", "Show " + r.id + " on map");
    tr.onclick = () => DispatchMap.focusStop(r.id);
    tr.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        DispatchMap.focusStop(r.id);
      }
    };
    for (const v of [r.order, r.vehicle, r.id, r.packages, r.service, r.eta, r.window])
      tr.append(el("td", null, v));
    const td = el("td"),
      pill = el(
        "span",
        r.hasWindow && r.late === true
          ? "stop-pill late"
          : r.hasWindow && r.late === false
            ? "stop-pill ontime"
            : "stop-pill neutral",
        !r.hasWindow
          ? "No window"
          : r.late === true
            ? "Late estimate"
            : r.late === false
              ? "On schedule"
              : "Not evaluated",
      );
    td.append(pill);
    tr.append(td);
    body.append(tr);
  }
}
q("vehicle-filter").onchange = () => {
  renderManifest();
  DispatchMap.selectVehicle(q("vehicle-filter").value);
};
q("stop-filter").oninput = renderManifest;
q("download-csv").onclick = () => {
  if (!last) return;
  const quote = (v) => {
    let text = String(v ?? "");
    if (/^[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const rows = [
    [
      "order",
      "vehicle",
      "stop_id",
      "packages",
      "estimated_service",
      "estimated_arrival",
      "delivery_window",
      "late_estimate",
    ],
    ...manifestRows.map((r) => [
      r.order,
      r.vehicle,
      r.id,
      r.packages,
      r.service,
      r.eta,
      r.window,
      r.late,
    ]),
  ];
  downloadFile(
    rows.map((row) => row.map(quote).join(",")).join("\r\n"),
    "text/csv",
    last.route_id + "-manifest.csv",
  );
};
function costEstimate() {
  const raw = q("hour-cost").value,
    rate = Number(raw);
  q("cost-total").textContent =
    raw !== "" && Number.isFinite(rate) && rate >= 0 && Number.isFinite(estimatedDutyHours)
      ? num(estimatedDutyHours * rate, 2) + " EGP"
      : "—";
}
q("hour-cost").oninput = costEstimate;
function scheduleMetrics(schedules, data) {
  const container = q("operations-summary");
  container.replaceChildren();
  estimatedDutyHours = null;
  costEstimate();
  if (!schedules.length) return;
  const all = schedules.flatMap((s) => s.stops || []);
  const known = schedules.every((s) => Number.isFinite(s.completion_seconds));
  const peak = known ? Math.max(...schedules.map((s) => s.completion_seconds)) : null;
  estimatedDutyHours = known
    ? schedules.reduce((n, s) => n + s.completion_seconds, 0) / 3600
    : null;
  costEstimate();
  const service = data.stops
    .filter((p) => !p.depot)
    .reduce((n, p) => n + (p.service_seconds || 0), 0);
  const waiting = all.every((p) => Number.isFinite(p.wait_seconds))
    ? all.reduce((n, p) => n + p.wait_seconds, 0)
    : null;
  const late = all.every((p) => Number.isFinite(p.lateness_seconds))
    ? all.filter((p) => p.lateness_seconds > 0).length
    : null;
  for (const [value, label] of [
    [duration(peak), "EST. COMPLETION"],
    [duration(service), "TOTAL SERVICE"],
    [duration(waiting), "TOTAL WAITING"],
    [num(late), "LATE STOPS (EST.)"],
  ]) {
    const card = el("div");
    card.append(el("small", null, label), el("strong", null, value));
    container.append(card);
  }
}
function setKPIs(values) {
  q("kpis")
    .querySelectorAll("strong")
    .forEach((n, i) => (n.textContent = values[i] ?? "—"));
}
function renderPlan(data) {
  last = data;
  SavedDispatches.setCurrent(data.status === "feasible" ? data : null);
  drafting = false;
  showBaseline = false;
  q("baseline").disabled = !data.map?.baseline;
  q("baseline").setAttribute("aria-pressed", "false");
  q("download").disabled = false;
  q("download-csv").disabled = data.status !== "feasible";
  DispatchMap.render(data, false);
  const p = data.plan,
    cards = q("vehicle-cards"),
    filter = q("vehicle-filter");
  cards.replaceChildren();
  filter.replaceChildren(el("option", null, "All vehicles"));
  filter.options[0].value = "";
  q("stop-filter").value = "";
  manifestRows = [];
  q("operations-summary").replaceChildren();
  estimatedDutyHours = null;
  costEstimate();
  if (data.status !== "feasible") {
    setKPIs(["—", "—", "0", "0"]);
    q("plan-description").textContent =
      p.reason || "No feasible plan found. Try more capacity or disable hard windows.";
    renderManifest();
    return;
  }
  const routes = data.routes,
    drive = p.total_drive_seconds ?? p.drive_seconds,
    assigned = routes.reduce((n, r) => n + r.sequence.length - 1, 0);
  setKPIs([duration(drive), "—", num(assigned), num(routes.length)]);
  let msg = "Dispatch optimized. ";
  if (data.synthetic_driver_drive_seconds > 0) {
    const saving =
      ((data.synthetic_driver_drive_seconds - data.simulated_reference_drive_seconds) /
        data.synthetic_driver_drive_seconds) *
      100;
    msg += `Synthetic reference saving: ${num(saving, 1)}% vs simulated driver. `;
  } else
    msg +=
      data.input_kind !== "simulation"
        ? "Custom local input — no reference score. "
        : "Fleet drive time is the sum across vehicles. ";
  if (p.capacity_only)
    msg += "Arrival estimates are diagnostic; delivery windows were not enforced. ";
  msg += "Simulation-trained estimates, not measured results.";
  q("plan-description").textContent = msg;
  const scheduled = [],
    schedules = new Map((p.vehicle_routes || []).map((v) => [v.vehicle_id, v]));
  for (const r of routes) {
    const v = schedules.get(r.vehicle),
      sc = v?.schedule || v?.diagnostic_schedule || (!p.vehicle_routes ? p.schedule : null);
    if (sc) scheduled.push(sc);
    const option = el("option", null, r.vehicle);
    option.value = r.vehicle;
    filter.append(option);
    const card = el("button", "vehicle-card");
    card.type = "button";
    card.style.setProperty("--vehicle", r.color);
    card.append(
      el("strong", null, r.vehicle),
      el(
        "span",
        null,
        `${r.sequence.length - 1} stops · ${duration(v?.drive_seconds ?? drive)} drive`,
      ),
      el(
        "small",
        null,
        `${v ? num(v.capacity_utilization_pct, 0) + "% capacity · " : ""}${sc ? duration(sc.completion_seconds) + " complete" : "ETA unavailable"}`,
      ),
    );
    card.onclick = () => {
      filter.value = filter.value === r.vehicle ? "" : r.vehicle;
      filter.dispatchEvent(new Event("change"));
    };
    cards.append(card);
    const indexed = new Map((sc?.stops || []).map((s) => [s.stop_id, s]));
    let order = 0;
    for (const id of r.sequence.slice(1)) {
      order++;
      const s = data.stops.find((x) => x.id === id),
        t = indexed.get(id);
      manifestRows.push({
        order,
        vehicle: r.vehicle,
        id,
        packages: s.packages,
        service: mins(s.service_seconds),
        eta: t ? clockETA(t.arrival_seconds, data.departure_time) : "—",
        window: s.has_time_window
          ? `${clockETA(s.tw_start_h * 3600, data.departure_time)}–${clockETA(s.tw_end_h * 3600, data.departure_time)}`
          : "Anytime",
        hasWindow: s.has_time_window,
        late: Number.isFinite(t?.lateness_seconds) ? t.lateness_seconds > 0 : null,
      });
    }
  }
  const complete =
    scheduled.length === routes.length &&
    scheduled.every((sc) => Number.isFinite(sc.completion_seconds))
      ? Math.max(...scheduled.map((sc) => sc.completion_seconds))
      : null;
  setKPIs([
    duration(drive),
    clockETA(complete, data.departure_time),
    num(assigned),
    num(routes.length),
  ]);
  scheduleMetrics(scheduled, data);
  renderManifest();
}
function renderRouteInfo() {
  const r = catalog?.routes.find((x) => x.id === q("route").value);
  q("route-info").textContent = r
    ? `${r.date} · ${r.departure} · ${r.stops} stops · ${num(r.volume_cm3 / 1000, 1)} L`
    : "";
}
function controls() {
  const manual = q("input-mode").value === "manual",
    custom = q("input-mode").value === "custom";
  q("catalog-fields").hidden = manual || custom;
  q("custom-fields").hidden = !custom;
  q("manual-fields").hidden = !manual;
  q("draft-panel").hidden = !manual;
  q("route").required = !manual && !custom;
  for (const id of ["manual-date", "manual-time"]) q(id).required = manual;
  for (const id of ["depot-lat", "depot-lng", "departure-date", "departure-time"])
    q(id).required = custom;
  const count = Number(q("vehicles").value),
    fleet = count > 1;
  q("individual-toggle").hidden = !fleet;
  if (!fleet) q("individual").checked = false;
  const different = fleet && q("individual").checked;
  q("individual-fields").hidden = !different;
  if (!different) q("individual-fields").replaceChildren();
  q("capacity").disabled = different;
  if (different) renderIndividual(count);
}
function discardPlan() {
  last = null;
  SavedDispatches.setCurrent(null);
  manifestRows = [];
  q("download").disabled = true;
  q("download-csv").disabled = true;
  q("baseline").disabled = true;
  q("vehicle-cards").replaceChildren();
  q("operations-summary").replaceChildren();
  q("vehicle-filter").replaceChildren(el("option", null, "All vehicles"));
  q("vehicle-filter").options[0].value = "";
  estimatedDutyHours = null;
  costEstimate();
  q("plan-description").textContent =
    "No current optimized dispatch. Run the planner to calculate a new route.";
  setKPIs(["—", "—", "0", "0"]);
  renderManifest();
}
function setDraftAction(action) {
  draftAction = action;
  q("place-depot").setAttribute("aria-pressed", String(action === "depot"));
  q("place-stop").setAttribute("aria-pressed", String(action === "stop"));
}
function validPoint(lat, lng) {
  const b = catalog?.routing_bounds;
  return b && lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}
function draftPoint(lat, lng) {
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}
function addDraftPoint(lat, lng) {
  if (!validPoint(lat, lng)) {
    notice("Choose a point inside the outlined Cairo routing area.", true);
    return;
  }
  if (draftAction === "depot" || !draftDepot) {
    draftDepot = draftPoint(lat, lng);
    setDraftAction("stop");
  } else {
    if (draftStops.length >= 100) {
      notice("Manual dispatch supports up to 100 stops.", true);
      return;
    }
    draftStops.push({
      id: "M" + String(++draftCounter).padStart(3, "0"),
      ...draftPoint(lat, lng),
      packages: 1,
      volume: 8,
      largest: 8,
      start: "",
      end: "",
    });
  }
  updateDraft();
  notice("Draft changed · optimize when ready");
}
function moveDraftPoint(id, lat, lng) {
  if (!validPoint(lat, lng)) {
    notice("That point is outside the supported Cairo area.", true);
    updateDraft();
    return;
  }
  if (id === "DEPOT") draftDepot = draftPoint(lat, lng);
  else {
    const p = draftStops.find((s) => s.id === id);
    if (p) Object.assign(p, draftPoint(lat, lng));
  }
  updateDraft();
}
function beginDraft() {
  if (!catalog) return;
  discardPlan();
  drafting = true;
  DispatchMap.beginDraft(catalog.routing_bounds, addDraftPoint, moveDraftPoint);
  updateDraft();
  notice("Draft mode · select the depot and delivery streets");
}
function inputField(row, key, min, step) {
  const i = el("input");
  i.type = ["start", "end"].includes(key) ? "time" : "number";
  if (i.type === "time") i.step = "60";
  else {
    i.min = String(min);
    i.step = String(step);
  }
  i.value = row[key];
  i.setAttribute("aria-label", row.id + " " + key);
  i.addEventListener("change", () => {
    row[key] = i.value;
    if (!drafting) beginDraft();
  });
  return i;
}
function updateDraft() {
  q("manual-summary").textContent =
    (draftDepot
      ? `Depot: ${draftDepot.lat.toFixed(5)}, ${draftDepot.lng.toFixed(5)}`
      : "No depot placed") + ` · ${draftStops.length} delivery stops`;
  q("draft-empty").hidden = draftStops.length > 0;
  q("draft-wrap").hidden = !draftStops.length;
  q("draft-table").replaceChildren();
  for (const row of draftStops) {
    const tr = el("tr");
    for (const val of [row.id, row.lat.toFixed(5), row.lng.toFixed(5)])
      tr.append(el("td", null, val));
    for (const [key, min, step] of [
      ["packages", 1, 1],
      ["volume", 0, 0.01],
      ["largest", 0, 0.01],
      ["start", 0, 0.1],
      ["end", 0, 0.1],
    ]) {
      const td = el("td");
      td.append(inputField(row, key, min, step));
      tr.append(td);
    }
    const td = el("td"),
      del = el("button", "secondary", "Remove");
    del.type = "button";
    del.onclick = () => {
      draftStops = draftStops.filter((p) => p.id !== row.id);
      if (!drafting) beginDraft();
      else updateDraft();
    };
    td.append(del);
    tr.append(td);
    q("draft-table").append(tr);
  }
  if (drafting) DispatchMap.renderDraft(draftDepot, draftStops);
}
function manualCSV() {
  if (!draftDepot) throw Error("Place a depot on the map first.");
  if (!draftStops.length) throw Error("Add at least one delivery stop.");
  const rows = ["stop_id,lat,lng,packages,volume_cm3,max_pkg_volume_cm3,tw_start_h,tw_end_h"];
  for (const s of draftStops) {
    const packs = Number(s.packages),
      vol = Number(s.volume),
      large = Number(s.largest);
    if (
      !Number.isInteger(packs) ||
      packs < 1 ||
      !Number.isFinite(vol) ||
      !Number.isFinite(large) ||
      vol <= 0 ||
      large <= 0 ||
      large > vol
    )
      throw Error(s.id + ": enter valid parcels and volumes (largest parcel cannot exceed total).");
    const clock = (v) => {
      const [h, m] = v.split(":").map(Number);
      return h * 60 + m;
    };
    if (
      Boolean(s.start) !== Boolean(s.end) ||
      (s.start !== "" &&
        (!Number.isFinite(clock(s.start)) ||
          !Number.isFinite(clock(s.end)) ||
          clock(s.end) <= clock(s.start)))
    )
      throw Error(s.id + ": enter both local window times with closing after opening.");
    const departure = clock(q("manual-time").value);
    if (s.end && clock(s.end) <= departure)
      throw Error(s.id + ": delivery window closes before departure.");
    rows.push(
      [
        s.id,
        s.lat,
        s.lng,
        packs,
        vol * 1000,
        large * 1000,
        s.start ? (clock(s.start) - departure) / 60 : "",
        s.end ? (clock(s.end) - departure) / 60 : "",
      ].join(","),
    );
  }
  return rows.join("\n");
}
q("place-depot").onclick = () => {
  if (!drafting) beginDraft();
  setDraftAction("depot");
  notice("Click the new depot location on the map.");
};
q("place-stop").onclick = () => {
  if (!drafting) beginDraft();
  setDraftAction("stop");
  notice("Click delivery streets on the map.");
};
q("edit-draft").onclick = beginDraft;
q("clear-draft").onclick = () => {
  if ((draftDepot || draftStops.length) && !confirm("Clear the current unsaved delivery draft?"))
    return;
  draftDepot = null;
  draftStops = [];
  draftCounter = 0;
  setDraftAction("depot");
  beginDraft();
};
q("input-mode").onchange = () => {
  controls();
  if (q("input-mode").value === "manual") {
    if (!q("manual-date").value) {
      const date = new Date();
      q("manual-date").value =
        date.getFullYear() +
        "-" +
        String(date.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(date.getDate()).padStart(2, "0");
      q("manual-time").value = "09:00";
    }
    beginDraft();
  } else {
    drafting = false;
    DispatchMap.endDraft();
    discardPlan();
    notice("Choose a delivery input and optimize dispatch.");
  }
};
q("csv").onchange = async () => {
  try {
    const file = q("csv").files[0];
    if (!file) {
      customCSV = null;
      return;
    }
    if (file.size > 100000) throw Error("CSV exceeds 100 KB.");
    customCSV = await file.text();
    q("csv-info").textContent = file.name + " · ready";
  } catch (e) {
    customCSV = null;
    notice(e.message, true);
  }
};
q("sample").onclick = async () => {
  try {
    const r = await fetch("/api/v2/template");
    if (!r.ok) throw Error("Sample unavailable.");
    customCSV = await r.text();
    q("depot-lat").value = r.headers.get("X-Depot-Lat");
    q("depot-lng").value = r.headers.get("X-Depot-Lng");
    q("departure-date").value = r.headers.get("X-Departure-Date");
    q("departure-time").value = r.headers.get("X-Departure-Time");
    q("csv-info").textContent = "Synthetic sample loaded · edit or upload your own CSV";
    const a = el("a", null, "Download sample");
    a.href = "/api/v2/template";
    a.download = "optimile_cairo_sample_stops.csv";
    q("csv-info").append(el("br"), a);
  } catch (e) {
    notice(e.message, true);
  }
};
function renderIndividual(count) {
  const host = q("individual-fields");
  if (host.children.length === count) return;
  host.replaceChildren();
  for (let i = 0; i < count; i++) {
    const box = el("div", "capacity-row"),
      label = el("label", null, "Vehicle " + (i + 1) + " (L)"),
      input = el("input");
    input.type = "number";
    input.min = "1";
    input.max = "100000";
    input.step = "0.1";
    input.required = true;
    input.id = "vehicle-capacity-" + i;
    label.htmlFor = input.id;
    input.value = individualValues[i] ?? q("capacity").value ?? "";
    input.placeholder = "Capacity";
    input.oninput = () => (individualValues[i] = input.value);
    box.append(label, input);
    host.append(box);
  }
}
q("route").onchange = renderRouteInfo;
q("vehicles").oninput = controls;
q("windows").onchange = controls;
q("individual").onchange = () => {
  if (!q("individual").checked) q("individual-fields").replaceChildren();
  controls();
};
q("capacity").oninput = controls;
q("run").onclick = () => (explicitRun = true);
q("plan-form").onsubmit = async (e) => {
  e.preventDefault();
  const revealMap = explicitRun;
  explicitRun = false;
  q("run").disabled = true;
  q("run").textContent = "Optimizing…";
  notice("Running models and computing routes on the local road network…");
  try {
    const manual = q("input-mode").value === "manual",
      custom = q("input-mode").value === "custom";
    if (custom && !customCSV) throw Error("Upload a CSV or load the sample first.");
    const body = {
      vehicle_count: Number(q("vehicles").value),
      capacity_cm3:
        q("capacity").disabled || !q("capacity").value ? null : Number(q("capacity").value) * 1000,
      enforce_windows: q("windows").checked,
    };
    if (q("individual").checked) {
      body.vehicle_capacities_cm3 = Array.from(
        q("individual-fields").querySelectorAll("input"),
      ).map((i) => Number(i.value) * 1000);
    }
    if (manual)
      Object.assign(body, {
        stops_csv: manualCSV(),
        depot_lat: draftDepot.lat,
        depot_lng: draftDepot.lng,
        departure_date: q("manual-date").value,
        departure_time: q("manual-time").value,
      });
    else if (custom)
      Object.assign(body, {
        stops_csv: customCSV,
        depot_lat: Number(q("depot-lat").value),
        depot_lng: Number(q("depot-lng").value),
        departure_date: q("departure-date").value,
        departure_time: q("departure-time").value,
      });
    else body.route_id = q("route").value;
    const result = await api(custom || manual ? "/api/v2/custom-plan" : "/api/v2/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    renderPlan(result);
    if (revealMap && innerWidth <= 700)
      q("map-wrap").scrollIntoView({ behavior: "smooth", block: "center" });
    notice(
      result.status === "feasible"
        ? custom || manual
          ? "Dispatch plan generated · estimated schedule only"
          : "Dispatch plan generated · synthetic reference only"
        : result.plan.reason || "No feasible plan found",
      result.status !== "feasible",
    );
  } catch (e) {
    notice(e.message, true);
  } finally {
    q("run").disabled = false;
    q("run").textContent = "Optimize dispatch →";
  }
};
q("download").onclick = () => {
  if (!last) return;
  const data = {
    route_id: last.route_id,
    input_kind: last.input_kind,
    status: last.status,
    stops: last.stops,
    routes: last.routes,
    plan: last.plan,
    simulated_reference_drive_seconds: last.simulated_reference_drive_seconds,
    synthetic_driver_drive_seconds: last.synthetic_driver_drive_seconds,
    scope: "Simulation-trained estimates only",
  };
  downloadFile(
    JSON.stringify(data, null, 2),
    "application/json",
    last.route_id + "-dispatch-plan.json",
  );
};
q("manifest-link").onclick = () => q("manifest-panel").scrollIntoView({ behavior: "smooth" });
SavedDispatches.init((data) => {
  q("input-mode").value = data.input_kind === "simulation" ? "catalog" : "custom";
  controls();
  drafting = false;
  DispatchMap.endDraft();
  if (data.input_kind === "simulation") {
    q("route").value = data.route_id;
    renderRouteInfo();
  } else {
    customCSV = null;
    q("csv").value = "";
    q("csv-info").textContent =
      "Saved result restored. Upload a CSV or load sample to re-optimize.";
    const depot = data.stops.find((s) => s.depot);
    if (depot) {
      q("depot-lat").value = depot.lat;
      q("depot-lng").value = depot.lng;
    }
    q("departure-date").value = data.departure_date || "";
    q("departure-time").value = data.departure_time || "";
  }
  renderPlan(data);
  notice("Saved dispatch restored · select a new input to calculate another plan");
  window.scrollTo({ top: 0, behavior: "smooth" });
}, notice);
q("help-link").onclick = () => q("workspace-guide").scrollIntoView({ behavior: "smooth" });
document.querySelector('nav button[data-page="planner"]').onclick = () =>
  window.scrollTo({ top: 0, behavior: "smooth" });
(async () => {
  try {
    catalog = await api("/api/v2/dispatch/catalog");
    q("route").replaceChildren();
    for (const split of ["test", "val", "train"]) {
      const g = el("optgroup");
      g.label = split.toUpperCase();
      for (const r of catalog.routes.filter((x) => x.split === split)) {
        const option = el("option", null, `${r.id} · ${r.stops} stops`);
        option.value = r.id;
        g.append(option);
      }
      q("route").append(g);
    }
    renderRouteInfo();
    controls();
    q("run").disabled = !catalog.health.ready;
    notice(
      catalog.health.ready
        ? "Ready · local artifacts loaded · Cairo synthetic pilot"
        : "Missing trained artifacts. Extract the complete V2 bundle.",
      !catalog.health.ready,
    );
    if (catalog.health.ready) q("plan-form").requestSubmit();
  } catch (e) {
    notice(e.message, true);
  }
})();
