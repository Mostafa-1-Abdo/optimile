/* Interactive, local checkpoint simulation, separate from the normal planner. */
"use strict";
window.DynamicDispatch = (() => {
  let initial = null,
    session = null,
    busy = false,
    orderPoint = null,
    trafficPoint = null;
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
      .forEach((x, i) => (x.textContent = labels[i]));
  const json = (body, method = "POST") => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const basePath = () =>
    "/api/v2/dynamic/" + encodeURIComponent(session.session_id);
  const setPlan = (data) => {
    if (session || busy) return;
    initial = data?.status === "feasible" && data.dynamic_seed ? data : null;
    q("dynamic-start").hidden = !initial;
  };
  function selected() {
    return session?.fleet.find((v) => v.vehicle === q("dynamic-vehicle").value);
  }
  function vehicleControls() {
    const v = selected();
    const stopSelect = q("dynamic-cancel-stop");
    const old = stopSelect.value;
    stopSelect.replaceChildren();
    for (const row of v?.schedule || []) {
      const option = el("option", null, row.stop_id);
      option.value = row.stop_id;
      stopSelect.append(option);
    }
    if ([...stopSelect.options].some((o) => o.value === old))
      stopSelect.value = old;
    q("dynamic-vehicle-summary").textContent = v
      ? v.pending +
        " pending · " +
        v.completed +
        " completed · " +
        num(v.available_cm3 / 1000, 1) +
        " L free · " +
        clockETA(v.ready_seconds, session.departure_time)
      : "";
    q("dynamic-complete").disabled = busy || !v?.pending;
    q("dynamic-add").disabled = busy || !v || !orderPoint;
    q("dynamic-cancel").disabled = busy || !v?.pending;
    q("dynamic-apply-traffic").disabled = busy || !trafficPoint;
    q("dynamic-live").disabled = busy || !session?.live_available;
    q("dynamic-clear-traffic").disabled =
      busy || session?.traffic.source === "static";
    q("dynamic-live-info").textContent = session?.live_available
      ? "Fetch up to 8 public-road probes. Click to refresh; partial coverage only."
      : "Live traffic is not configured. See the project setup guide.";
  }
  function setBusy(value) {
    busy = value;
    for (const control of q("dynamic-controls").querySelectorAll(
      "button,input,select",
    ))
      control.disabled = value;
    q("dynamic-start").disabled = value;
    q("dynamic-refresh").disabled = value;
    q("plan-form").inert = value || Boolean(session);
    q("saved-link").disabled = value || Boolean(session);
    q("reset-routes").disabled = value || Boolean(session);
    q("replay-routes").disabled = value || Boolean(session);
    if (!value && session) vehicleControls();
  }
  function eventLog(message, error = false) {
    q("dynamic-event-log").textContent = message;
    notice(message, error);
  }
  function render(data) {
    session = data;
    q("plan-form").hidden = true;
    q("dynamic-controls").hidden = false;
    q("dynamic-panel").hidden = false;
    q("manifest-panel").hidden = true;
    q("draft-panel").hidden = true;
    q("dynamic-start").hidden = true;
    q("manifest-link").hidden = true;
    q("reset-routes").hidden = true;
    q("page-title").textContent = "Manage dispatch";
    q("planner-subtitle").textContent =
      "Replan the remaining deliveries as conditions change.";
    q("kpis").hidden = false;
    setLabels(dynamicLabels);
    const m = data.metrics;
    setKPIs([
      duration(m.remaining_duration_seconds),
      duration(m.remaining_drive_seconds),
      duration(m.remaining_service_seconds),
      clockETA(m.finish_seconds, data.departure_time),
      num(m.pending),
      num(m.active_vehicles),
    ]);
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
          ? "TomTom snapshot · " +
            t.usable_samples +
            "/" +
            t.attempted +
            " probes · " +
            t.matched_edges +
            " matched directed edges · " +
            new Date(t.sampled_at).toLocaleTimeString()
          : "Simulation · Static road estimates · No live tracking";
    q("dynamic-progress").textContent =
      data.completed.length +
      " completed · " +
      data.pending.length +
      " pending · " +
      data.cancelled.length +
      " cancelled";
    const vehicleSelect = q("dynamic-vehicle"),
      old = vehicleSelect.value;
    vehicleSelect.replaceChildren();
    const cards = q("dynamic-fleet-cards");
    cards.replaceChildren();
    for (const v of data.fleet) {
      const option = el("option", null, v.vehicle);
      option.value = v.vehicle;
      vehicleSelect.append(option);
      const card = el("button", "vehicle-card");
      card.type = "button";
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
          "Checkpoint " +
            clockETA(v.ready_seconds, data.departure_time) +
            " · " +
            num(v.available_cm3 / 1000, 1) +
            " L free",
        ),
        el(
          "small",
          null,
          "Expected finish " + clockETA(v.finish_seconds, data.departure_time),
        ),
      );
      card.onclick = () => {
        vehicleSelect.value = v.vehicle;
        vehicleControls();
        DispatchMap.selectVehicle(v.vehicle);
        q("dynamic-controls").scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      };
      cards.append(card);
    }
    if ([...vehicleSelect.options].some((o) => o.value === old))
      vehicleSelect.value = old;
    const rows = q("dynamic-table");
    rows.replaceChildren();
    for (const row of data.pending) {
      const tr = el("tr", "stop-row");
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
      rows.append(tr);
    }
    for (const row of data.history || []) {
      const tr = el("tr");
      for (const x of [
        "—",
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
      rows.append(tr);
    }
    DispatchMap.configureCoverage(catalog?.routing_bounds, true);
    DispatchMap.render(data, false, false);
    vehicleControls();
  }
  async function begin() {
    if (!initial || busy || session) return;
    setBusy(true);
    notice("Starting local dispatch simulation…");
    try {
      const data = await api(
        "/api/v2/dynamic/start",
        json({ seed: initial.dynamic_seed }),
      );
      orderPoint = trafficPoint = null;
      q("dynamic-order-point").textContent = "No stop selected";
      q("dynamic-traffic-point").textContent = "No area selected";
      render(data);
      eventLog(
        "Dispatch started. Complete a stop or change an order or traffic conditions.",
      );
    } catch (err) {
      notice(err.message, true);
    } finally {
      setBusy(false);
    }
  }
  async function send(event, message) {
    if (!session || busy) return false;
    setBusy(true);
    DispatchMap.cancelPick();
    notice("Replanning remaining deliveries…");
    try {
      const data = await api(
        basePath() + "/event",
        json({ ...event, revision: session.revision }),
      );
      render(data);
      eventLog(message);
      return true;
    } catch (err) {
      eventLog("Update not applied · " + err.message, true);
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
    if (busy || !session) return;
    notice("Click a street inside the outlined Cairo routing area.");
    q("map-wrap").scrollIntoView({ behavior: "smooth", block: "center" });
    DispatchMap.pickLocation((lat, lng) => {
      if (!supported(lat, lng)) {
        notice(
          "Choose a location inside the outlined Cairo routing area.",
          true,
        );
        return;
      }
      const point = {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      };
      if (kind === "order") {
        orderPoint = point;
        q("dynamic-order-point").textContent = point.lat + ", " + point.lng;
      } else {
        trafficPoint = point;
        q("dynamic-traffic-point").textContent = point.lat + ", " + point.lng;
      }
      vehicleControls();
      notice("Location selected. Apply the change when ready.");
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
  q("dynamic-vehicle").onchange = vehicleControls;
  q("dynamic-complete").onclick = () =>
    send(
      { kind: "complete", vehicle: selected().vehicle },
      "Stop completed. Remaining routes recalculated from the vehicle checkpoint.",
    );
  q("dynamic-pick-order").onclick = () => choose("order");
  q("dynamic-pick-traffic").onclick = () => choose("traffic");
  q("dynamic-add-form").onsubmit = async (e) => {
    e.preventDefault();
    if (!orderPoint || busy || !selected()) return;
    try {
      const ok = await send(
        {
          kind: "add",
          vehicle: selected().vehicle,
          stop: {
            ...orderPoint,
            packages: Number(q("dynamic-packages").value),
            volume_cm3: Number(q("dynamic-volume").value) * 1000,
            max_pkg_volume_cm3: Number(q("dynamic-largest").value) * 1000,
            ...relativeWindow(),
          },
        },
        "New order loaded onto selected vehicle. Remaining stops reoptimized.",
      );
      if (ok) {
        orderPoint = null;
        q("dynamic-order-point").textContent = "No stop selected";
        vehicleControls();
      }
    } catch (err) {
      notice(err.message, true);
    }
  };
  q("dynamic-cancel").onclick = () => {
    if (!selected()?.pending || busy) return;
    send(
      { kind: "cancel", stop_id: q("dynamic-cancel-stop").value },
      "Order cancelled. Its parcel stays aboard; remaining stops reoptimized.",
    );
  };
  q("dynamic-traffic-form").onsubmit = (e) => {
    e.preventDefault();
    if (!trafficPoint || busy) return;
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
  q("dynamic-live").onclick = () =>
    send(
      { kind: "traffic_live" },
      "Live sampled road speeds refreshed. Remaining routes updated with partial traffic coverage.",
    );
  q("dynamic-refresh").onclick = async () => {
    if (!session || busy) return;
    setBusy(true);
    try {
      render(await api(basePath()));
      eventLog("Dispatch status refreshed.");
    } catch (err) {
      eventLog(err.message, true);
    } finally {
      setBusy(false);
    }
  };
  q("dynamic-end").onclick = async () => {
    if (
      !session ||
      busy ||
      !confirm(
        "End this simulation? Your original optimized plan is retained; simulation progress is discarded.",
      )
    )
      return;
    setBusy(true);
    DispatchMap.cancelPick();
    try {
      await api(basePath(), { method: "DELETE" });
    } catch (err) {
      eventLog(err.message, true);
      setBusy(false);
      return;
    }
    session = null;
    orderPoint = trafficPoint = null;
    q("dynamic-controls").hidden = true;
    q("dynamic-panel").hidden = true;
    q("plan-form").hidden = false;
    q("page-title").textContent = "Plan deliveries";
    q("planner-subtitle").textContent = "Choose stops and prepare your fleet.";
    q("map-data-scope").textContent =
      "Central Cairo · Simulation estimates · Static roads";
    setLabels(defaultLabels);
    setBusy(false);
    DispatchMap.configureCoverage(
      catalog?.routing_bounds,
      q("input-mode").value !== "catalog",
    );
    renderPlan(initial, false);
    notice("Simulation ended. Original delivery plan restored.");
  };
  return { setPlan };
})();
