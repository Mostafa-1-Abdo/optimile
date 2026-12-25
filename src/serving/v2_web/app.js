"use strict";
const q=id=>document.getElementById(id), el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const num=(x,d=0)=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:d}):"—";
const duration=s=>Number.isFinite(s)?(s>=3600?Math.floor(s/3600)+"h "+Math.round((s%3600)/60)+"m":Math.round(s/60)+"m"):"—";
const mins=s=>Number.isFinite(s)?num(s/60,1)+" min":"—";
let catalog=null,last=null,metrics=null,view=[0,0,920,540],drag=null;
const titles={planner:"Route planner",models:"Model laboratory",dataset:"Data provenance",system:"System overview"};
const svg=q("map"),NS="http://www.w3.org/2000/svg";
function se(name,attrs){const n=document.createElementNS(NS,name);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));return n;}
async function api(path,options={}){const res=await fetch(path,options);const body=await res.json();if(!res.ok)throw Error(typeof body.detail==="string"?body.detail:JSON.stringify(body.detail));return body;}
function notice(text,error=false){q("notice").textContent=text;q("notice").classList.toggle("error",error);}
function setView(){svg.setAttribute("viewBox",view.join(" "));}
function fit(){view=[0,0,920,540];setView();}
function zoom(scale){const [x,y,w,h]=view;const nw=Math.max(100,Math.min(2300,w*scale)),nh=nw*540/920;view=[x+(w-nw)/2,y+(h-nh)/2,nw,nh];setView();}
q("zoom-in").onclick=()=>zoom(.72);q("zoom-out").onclick=()=>zoom(1.38);q("fit").onclick=fit;
svg.addEventListener("pointerdown",e=>{if(e.target.classList.contains("stop"))return;drag={x:e.clientX,y:e.clientY,v:[...view]};svg.setPointerCapture(e.pointerId);});
svg.addEventListener("pointermove",e=>{if(!drag)return;const rect=svg.getBoundingClientRect();view=[drag.v[0]-(e.clientX-drag.x)*drag.v[2]/rect.width,drag.v[1]-(e.clientY-drag.y)*drag.v[3]/rect.height,...drag.v.slice(2)];setView();});
for(const e of ["pointerup","pointercancel"])svg.addEventListener(e,()=>drag=null);
svg.addEventListener("wheel",e=>{e.preventDefault();zoom(e.deltaY>0?1.15:.87);},{passive:false});
function renderMap(data){
 svg.replaceChildren();q("map-popup").hidden=true;fit();
 const points=data.stops;
 const b=data.map?.bounds||{west:Math.min(...points.map(p=>p.lng))-.004,east:Math.max(...points.map(p=>p.lng))+.004,south:Math.min(...points.map(p=>p.lat))-.004,north:Math.max(...points.map(p=>p.lat))+.004};
 const lonScale=Math.cos((b.north+b.south)/2*Math.PI/180),dx=(b.east-b.west)*lonScale,dy=b.north-b.south,k=Math.min(840/dx,460/dy);
 const xy=([lng,lat])=>[460+(lng-(b.east+b.west)/2)*lonScale*k,270-(lat-(b.north+b.south)/2)*k];
 const pf=coords=>coords.map(p=>xy(p).map(v=>v.toFixed(1)).join(",")).join(" ");
 if(data.map){const group=se("g",{"stroke":"#24394b","stroke-width":"1.05","fill":"none","opacity":".8"});for(const road of data.map.roads)group.append(se("polyline",{points:pf(road.path)}));svg.append(group);
 for(const route of data.map.paths){svg.append(se("polyline",{points:pf(route.path),fill:"none",stroke:"#07131e","stroke-width":7,"stroke-linecap":"round","stroke-linejoin":"round"}));svg.append(se("polyline",{points:pf(route.path),fill:"none",stroke:route.color,"stroke-width":3.4,"stroke-linecap":"round","stroke-linejoin":"round"}));}}
 else if(data.routes.length){const title=se("text",{x:460,y:22,"text-anchor":"middle",fill:"#ffc46b","font-size":12});title.textContent="Road geometry unavailable — stop locations only";svg.append(title);}
 for(const p of points){const [x,y]=xy([p.lng,p.lat]);const marker=p.depot?se("rect",{x:x-8,y:y-8,width:16,height:16,transform:`rotate(45 ${x} ${y})`,fill:"#f5fbff",stroke:"#102030","stroke-width":2}):se("circle",{cx:x,cy:y,r:5.8,fill:p.color||"#6c8195",stroke:"#0a1728","stroke-width":2});
 marker.setAttribute("class","stop");marker.setAttribute("tabindex","0");marker.setAttribute("role","button");marker.setAttribute("aria-label",p.depot?"Depot":p.id);
 const show=()=>{q("map-popup").textContent=p.depot?"Depot · route origin":`${p.id} · ${p.vehicle||"Unassigned"} · Stop ${p.order||"—"} · ${p.packages} parcels · Service ${mins(p.service_seconds)}`;q("map-popup").hidden=false;};marker.addEventListener("click",show);marker.addEventListener("focus",show);svg.append(marker);
 if(!p.depot&&p.order){const l=se("text",{x:x+8,y:y-7,fill:"#e4effa","font-size":10,"paint-order":"stroke",stroke:"#101b2a","stroke-width":3,"pointer-events":"none"});l.textContent=p.order;svg.append(l);}}
 const leg=q("legend");leg.replaceChildren(el("span",null,"◆ Depot"));for(const r of data.routes){const item=el("span"),dot=el("i");dot.style.background=r.color;item.append(dot,document.createTextNode(r.vehicle));leg.append(item);}
}
function setKPIs(values){q("kpis").querySelectorAll("strong").forEach((n,i)=>n.textContent=values[i]??"—");}
function renderPlan(data){
 last=data;q("download").disabled=false;renderMap(data);const p=data.plan,rows=q("stops-table"),cards=q("vehicle-cards");rows.replaceChildren();cards.replaceChildren();
 if(data.status!=="feasible"){setKPIs(["—","—","0","0"]);q("plan-description").textContent=p.reason||"No feasible plan found. Try more capacity or disable hard windows.";return;}
 const routes=data.routes,drive=p.total_drive_seconds??p.drive_seconds,assigned=routes.reduce((n,r)=>n+r.sequence.length-1,0);
 setKPIs([duration(drive),duration(data.simulated_reference_drive_seconds),num(assigned),num(routes.length)]);
 let msg=`${data.tier1_model} · ${data.tier2_model} · ${data.tier3_method.replaceAll("_"," ")}. `;
 if(data.synthetic_driver_drive_seconds>0){const saving=(data.synthetic_driver_drive_seconds-data.simulated_reference_drive_seconds)/data.synthetic_driver_drive_seconds*100;msg+=`Simulated reference difference vs synthetic driver: ${num(saving,1)}% shorter. `;}
 else msg+="Fleet plans are not compared to a single synthetic driver. ";
 msg+="Predictions are not measured operational results.";q("plan-description").textContent=msg;
 const schedules=new Map((p.vehicle_routes||[]).map(v=>[v.vehicle_id,v]));
 for(const r of routes){const v=schedules.get(r.vehicle),sc=v?.schedule||(!p.vehicle_routes?p.schedule:null);
 const card=el("div","vehicle-card");card.style.borderLeftColor=r.color;card.append(el("strong",null,r.vehicle),el("span",null,`${r.sequence.length-1} stops · ${duration(v?.drive_seconds??drive)} drive${v?" · "+num(v.capacity_utilization_pct,0)+"% capacity":""}${sc?" · "+duration(sc.completion_seconds)+" complete":""}`));cards.append(card);
 const indexed=new Map((sc?.stops||[]).map(s=>[s.stop_id,s]));for(const id of r.sequence.slice(1)){const s=data.stops.find(x=>x.id===id),t=indexed.get(id),tr=el("tr");for(const val of [r.vehicle,id,s.packages,mins(s.service_seconds),t?duration(t.arrival_seconds):"—",s.has_time_window?`${num(s.tw_start_h,1)}–${num(s.tw_end_h,1)}h from departure`:"Anytime"])tr.append(el("td",null,val));rows.append(tr);}}
}
function renderRouteInfo(){const r=catalog?.routes.find(x=>x.id===q("route").value);q("route-info").textContent=r?`${r.date} · ${r.departure} · ${r.stops} stops · ${num(r.volume_cm3/1000,1)} L`:"";}
function controls(){const fleet=Number(q("vehicles").value)>1;q("capacity").disabled=!fleet;q("strategy").disabled=fleet||q("windows").checked;}
q("route").onchange=renderRouteInfo;q("vehicles").oninput=controls;q("windows").onchange=controls;
q("plan-form").onsubmit=async e=>{e.preventDefault();q("run").disabled=true;q("run").textContent="Optimizing…";notice("Running models and computing routes on the local road network…");
 try{const result=await api("/api/v2/plan",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({route_id:q("route").value,vehicle_count:Number(q("vehicles").value),capacity_cm3:q("capacity").disabled||!q("capacity").value?null:Number(q("capacity").value)*1000,enforce_windows:q("windows").checked,strategy_override:q("strategy").disabled?null:q("strategy").value||null})});renderPlan(result);notice(result.status==="feasible"?"Dispatch plan generated · synthetic reference only":result.plan.reason||"No feasible plan found",result.status!=="feasible");}catch(e){notice(e.message,true);}finally{q("run").disabled=false;q("run").textContent="Optimize dispatch →";}};
q("download").onclick=()=>{if(!last)return;const url=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)],{type:"application/json"}));const a=el("a");a.href=url;a.download=last.route_id+"-simulation-plan.json";a.click();URL.revokeObjectURL(url);};
function table(head,records,winner){const wrap=el("div","table-scroll"),t=el("table"),thead=el("thead"),hr=el("tr"),tb=el("tbody");for(const h of head)hr.append(el("th",null,h));thead.append(hr);for(const record of records){const tr=el("tr");record.forEach((x,i)=>tr.append(el("td",i===0&&x===winner?"winner":null,x)));tb.append(tr);}t.append(thead,tb);wrap.append(t);return wrap;}
function card(title,subtitle,wide=false){const p=el("article",wide?"panel wide":"panel");p.append(el("p","eyebrow",subtitle),el("h3",null,title));return p;}
function statline(values){const row=el("div","statline");for(const [value,label] of values){const b=el("div");b.append(el("strong",null,value),el("small",null,label));row.append(b);}return row;}
async function renderModels(){const target=q("model-results");if(!metrics){try{metrics=await api("/api/v2/metrics");}catch(e){target.replaceChildren(el("p",null,e.message));return;}}target.replaceChildren();
 for(const [key,label] of [["tier1","Travel time prediction"],["tier2","Service time prediction"]]){const m=metrics[key],winner=m.results.find(r=>r.model===m.best_trained_model);const p=card(label,key.toUpperCase());p.append(statline([[winner.model,"VALIDATION CHAMPION"],[num(winner.test.mae_seconds,2)+"s","TEST MAE"],[num(winner.test.r2,3),"TEST R²"]]),table(["Model","Val MAE (s)","Test MAE (s)","Test R²"],[...m.results].sort((a,b)=>a.val.mae_seconds-b.val.mae_seconds).map(r=>[r.model,num(r.val.mae_seconds,2),num(r.test.mae_seconds,2),num(r.test.r2,3)]),winner.model));target.append(p);}
 const m=metrics.tier3,p=card("Optimization strategy","TIER 3",true);p.append(statline([[m.strategy.selected_method.toUpperCase(),"VALIDATION CHAMPION"],[num(m.test_winner.mean_reference_saving_vs_synthetic_driver_pct,2)+"%","TEST VS SIMULATED DRIVER"],[num(m.matrix_mean_mae_seconds.test,2)+"s","E2E MATRIX MAE"]]),table(["Method","Partition","Reference drive","vs synthetic driver","Runtime"],m.results.map(r=>[r.method,r.split,duration(r.mean_reference_drive_seconds),num(r.mean_reference_saving_vs_synthetic_driver_pct,2)+"%",num(r.mean_elapsed_seconds,3)+" s"]),m.strategy.selected_method),el("p","fine",m.limitations));target.append(p);
}
function addSource(parent,label,link,text){const div=el("div");div.append(el("strong",null,label));if(link){const a=el("a",null,link);a.href=link;a.target="_blank";a.rel="noopener noreferrer";div.append(a,el("br"));}div.append(el("span",null,text));parent.append(div);}
function renderDataset(){if(!catalog)return;const m=catalog.metadata,d=q("data-results");d.replaceChildren();const counts=card("Cairo synthetic dataset","DATASET V2",true);counts.append(statline([[num(m.route_count),"ROUTES"],[num(m.stop_count),"STOPS"],[num(m.package_count),"PARCELS"],[num(m.graph_nodes),"ROAD NODES"]]),el("p","fine",m.scope));d.append(counts);const split=card("Chronological partition","LEAKAGE CONTROL");split.append(statline(Object.entries(m.route_split_counts).map(([k,v])=>[num(v),k.toUpperCase()])));d.append(split);const refs=card("Public sources","TRACEABILITY");const source=el("div","provenance-list");addSource(source,"OpenStreetMap / Geofabrik",m.osm_source,m.osm_license);addSource(source,"Transport for Cairo",m.public_transport_reference?.data_source,`${num(m.public_transport_reference?.records)} public transit records · median ${num(m.public_transport_reference?.median_kmh,1)} km/h · contextual reference, not courier data`);addSource(source,"Egyptian logistics research",m.study_reference,"Contextual study; no company records supplied.");refs.append(source);d.append(refs);const assumptions=card("Simulation assumptions","NOT REAL ORDERS",true),list=el("div","provenance-list");for(const [k,v] of Object.entries(m.assumptions))addSource(list,k.replaceAll("_"," "),null,typeof v==="string"?v:JSON.stringify(v));assumptions.append(list);d.append(assumptions);}
document.querySelectorAll("nav button").forEach(b=>{b.onclick=()=>{const id=b.dataset.page;document.querySelectorAll("nav button").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".page").forEach(x=>x.hidden=x.id!==id);q("page-title").textContent=titles[id];if(id==="models")renderModels();if(id==="dataset")renderDataset();};});
(async()=>{try{catalog=await api("/api/v2/catalog");q("route").replaceChildren();for(const split of ["test","val","train"]){const g=el("optgroup");g.label=split.toUpperCase();for(const r of catalog.routes.filter(x=>x.split===split)){const option=el("option",null,`${r.id} · ${r.stops} stops`);option.value=r.id;g.append(option);}q("route").append(g);}renderRouteInfo();controls();q("run").disabled=!catalog.health.ready;notice(catalog.health.ready?"Ready · local artifacts loaded · Cairo synthetic pilot":"Missing trained artifacts. Extract the complete V2 bundle.",!catalog.health.ready);if(catalog.health.ready)q("plan-form").requestSubmit();}catch(e){notice(e.message,true);}})();
