/* Explicit, browser-local saved dispatches. Nothing is sent to the server. */
"use strict";
window.SavedDispatches = (() => {
  const key = "optimile-saved-dispatches-v1",
    limit = 24;
  const q = (id) => document.getElementById(id),
    el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    };
  let current = null,
    onOpen,
    onNotice;
  function bookmarkIcon(){
    const icon=document.createElementNS("http://www.w3.org/2000/svg","svg");
    icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("width","24");icon.setAttribute("height","24");
    icon.setAttribute("fill","none");icon.setAttribute("stroke","currentColor");icon.setAttribute("stroke-width","1.7");
    icon.setAttribute("stroke-linecap","round");icon.setAttribute("stroke-linejoin","round");icon.setAttribute("aria-hidden","true");
    const path=document.createElementNS(icon.namespaceURI,"path");
    path.setAttribute("d","M6 4h12a1 1 0 0 1 1 1v16l-7-4-7 4V5a1 1 0 0 1 1-1Z");
    icon.append(path);return icon;
  }
  function read() {
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(list)
        ? list.filter(
            (x) =>
              x &&
              typeof x.id === "string" &&
              typeof x.label === "string" &&
              x.payload?.status === "feasible" &&
              Array.isArray(x.payload?.stops) &&
              Array.isArray(x.payload?.routes),
          )
        : [];
    } catch (e) {
      return [];
    }
  }
  function write(list) {
    const raw = JSON.stringify(list);
    if (list.length > limit || raw.length > 1400000)
      throw Error("Local storage limit reached. Remove an older saved dispatch.");
    localStorage.setItem(key, raw);
    render();
  }
  function time(s) {
    if (!Number.isFinite(s)) return "—";
    const m = Math.round(s / 60);
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  }
  function snapshot(data) {
    // Basemap geometry is already bundled; store only route geometry, not the
    // thousands of background road segments. No model or policy metadata.
    return {
      route_id: data.route_id,
      input_kind: data.input_kind,
      status: data.status,
      departure_date: data.departure_date,
      departure_time: data.departure_time,
      departure_timezone: data.departure_timezone,
      stops: data.stops,
      routes: data.routes,
      plan: data.plan,
      simulated_reference_drive_seconds: data.simulated_reference_drive_seconds,
      synthetic_driver_drive_seconds: data.synthetic_driver_drive_seconds,
      map: data.map
        ? {
            paths: data.map.paths || [],
            roads: [],
            bounds: data.map.bounds,
            baseline: data.map.baseline,
          }
        : null,
      scope: "Local simulation-trained estimate; not actual operation data",
    };
  }
  function render() {
    const list = read(),
      host = q("saved-results");
    q("saved-count").textContent = list.length;
    host.replaceChildren();
    if (!list.length) {
      const empty=el("div","saved-empty"), icon=el("div","saved-empty-icon");
      icon.append(bookmarkIcon());
      const title=el("h2",null,"No saved dispatches yet."),
        description=el("p",null,"Optimize a route and save it for later review."),
        plan=el("button","primary","Plan deliveries");
      plan.type="button";
      plan.onclick=()=>document.querySelector('nav button[data-page="planner"]').click();
      empty.append(icon,title,description,plan);host.append(empty);
      return;
    }
    for (const item of list) {
      const d = item.payload,
        card = el("article", "saved-card"),
        header = el("div", "saved-head"),
        icon = el("span", "saved-icon");
      icon.append(bookmarkIcon());icon.setAttribute("aria-hidden","true");
      const title=el("h2", "saved-title", item.label);
      title.dir="auto";
      const identity=el("div","saved-identity");
      identity.append(title,el("p","fine",
        `${d.departure_date || "—"} · ${d.departure_time?.slice(0, 5) || "—"} · ${d.input_kind === "simulation" ? "Demo" : "Local input"}`));
      header.append(icon,identity);
      card.append(header);
      const info = el("div", "saved-stats");
      for (const [value, label] of [
        [String(d.stops.filter((p) => !p.depot).length), "Stops"],
        [d.plan.vehicle_count > d.routes.length ? `${d.routes.length} / ${d.plan.vehicle_count}` : String(d.routes.length), "Vehicles used"],
        [time(d.plan.total_drive_seconds ?? d.plan.drive_seconds ?? d.plan.schedule?.drive_seconds), "Drive"],
      ]) {
        const block = el("div");
        block.append(el("strong", null, value), el("small", null, label));
        info.append(block);
      }
      card.append(info);
      const buttons = el("div", "map-buttons"),
        open = el("button", "primary saved-open", "Open plan"),
        remove = el("button", "secondary saved-delete", "Delete");
      open.type = "button";
      remove.type = "button";
      open.onclick = () => onOpen(structuredClone(item.payload));
      remove.onclick = async () => {
        if (await OptiConfirm.ask({title:"Delete saved dispatch?",subject:item.label,
          message:"This saved dispatch will be removed from this browser.",accept:"Delete",danger:true})) {
          try {
            write(read().filter((x) => x.id !== item.id));
            onNotice("Saved dispatch removed.");
          } catch (e) {
            onNotice(e.message, true);
          }
        }
      };
      buttons.append(open, remove);
      card.append(buttons);
      host.append(card);
    }
  }
  function setCurrent(data) {
    current = data;
    q("save-current").disabled = !data;
  }
  function init(open, notice) {
    onOpen = open;
    onNotice = notice;
    render();
    q("saved-link").onclick = () => q("saved-panel").scrollIntoView({ behavior: "smooth" });
    const dialog=q("save-dialog"), nameInput=q("save-name"), error=q("save-error"),
      submit=q("save-form").querySelector('button[type="submit"]');
    function clearError() {
      error.hidden=true;error.textContent="";nameInput.removeAttribute("aria-invalid");
    }
    function showError(message, invalid=false) {
      error.hidden=false;error.textContent=message;
      if(invalid){nameInput.setAttribute("aria-invalid","true");nameInput.focus();}
    }
    nameInput.addEventListener("input",clearError);
    dialog.addEventListener("close",clearError);
    // Keep keyboard navigation in the modal, just like confirmation and Settings.
    dialog.addEventListener("keydown",event=>{
      if(event.key!=="Tab")return;
      if(event.shiftKey&&document.activeElement===nameInput){event.preventDefault();submit.focus();}
      else if(!event.shiftKey&&document.activeElement===submit){event.preventDefault();nameInput.focus();}
    });
    q("save-current").onclick = () => {
      if (!current) return;
      const translate=window.OptiI18n?.t??(text=>text);
      const demo=current.input_kind==="simulation", option=q("route").selectedOptions[0];
      const label=demo&&option?.value===current.route_id
        ? option.textContent : translate(demo?"Demo dispatch":"Dispatch");
      // Use the same visible catalog name rather than exposing an internal
      // simulation ID as the suggested saved-plan title.
      nameInput.value=[label,current.departure_date,current.departure_time?.slice(0,5)]
        .filter(Boolean).join(" · ").slice(0,80);
      clearError();dialog.showModal();
      nameInput.select();
    };
    q("save-cancel").onclick = () => q("save-dialog").close();
    q("save-form").onsubmit = (e) => {
      e.preventDefault();
      if (!current) {showError("No dispatch is available to save.");return;}
      const name = nameInput.value.trim();
      if (!name) {showError("Enter a dispatch name.",true);return;}
      if(name.length>80){showError("Use 80 characters or fewer.",true);return;}
      clearError();
      try {
        write([
          {
            id: crypto.randomUUID(),
            label: name,
            saved_at: new Date().toISOString(),
            payload: snapshot(current),
          },
          ...read(),
        ]);
        q("save-dialog").close();
        onNotice("Dispatch saved in this browser.");
      } catch (error) {
        // Preserve the typed name and current plan; a failed storage write
        // should not close the form or imply the dispatch was saved.
        showError(error.message==="Local storage limit reached. Remove an older saved dispatch."
          ? error.message : "Could not save this dispatch on this device. Check browser storage and try again.");
      }
    };
  }
  return { init, setCurrent };
})();
