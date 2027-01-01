/* Foreground, device-local navigation for the assigned driver route.
   Only a driver-initiated private replan sends a fresh position to the server. */
"use strict";
window.createDriverNavigation = ({visual,replan}) => {
  const q=id=>document.getElementById(id), G=window.NavigationGeometry;
  let view=null, plan=null, routeKey="", enabled=false, following=true, watch=null,
    state="idle", fix=null, last=null, generation=0, busy=false, auto=false,
    startAt=0, offSince=0, offCount=0, lastAttemptAt=0, lastAttemptPoint=null;
  const messages={
    idle:"GPS off", waiting:"Waiting for a fresh GPS position…",
    matched:"On route · estimated progress",offroute:"Off route · replan from GPS or return to the route.",
    inaccurate:"GPS accuracy is too low · progress held.",stale:"GPS signal is stale · progress held.",
    denied:"Location permission denied. Enable it in your browser to try again.",
    unavailable:"GPS is unavailable on this device or connection.",paused:"Tracking paused while the app is hidden.",
    finished:"No remaining route for this vehicle."
  };
  const visible=()=>document.visibilityState==="visible";
  const km=m=>Number.isFinite(m)?m<1000?Math.round(m)+" m":(m/1000).toFixed(2)+" km":"—";
  const time=s=>Number.isFinite(s)?s<=0?"0 min":s<60?"<1 min":Math.ceil(s/60)+" min":"—";
  function currentRemaining(){return plan&&enabled&&last?G.remaining(plan,last.along):null;}
  function replanFix(){
    if(!enabled||!visible()||!plan||!view?.replan_allowed||!navigator.onLine||!fix||!["matched","offroute"].includes(state))return null;
    const age=Math.max(0,(Date.now()-fix.time)/1000);
    if(age>15||fix.accuracy>50||fix.accuracy<0||fix.lat<30.02||fix.lat>30.105||fix.lng<31.20||fix.lng>31.31)return null;
    const remaining=currentRemaining(), consumed=remaining?plan.nextDrive-remaining.nextDrive:0;
    return {revision:view.revision,lat:fix.lat,lng:fix.lng,accuracy_m:fix.accuracy,fix_age_seconds:age,
      elapsed_seconds:Math.min(14400,Math.max(0,consumed,(Date.now()-startAt)/1000))};
  }
  function paint(follow=false){
    const rem=currentRemaining(), card=q("driver-nav-state");
    card.textContent=messages[state];card.closest(".driver-navigation").dataset.state=state;
    q("driver-nav-toggle").textContent=enabled?"Stop GPS":"Start GPS";
    q("driver-nav-toggle").setAttribute("aria-pressed",String(enabled));
    q("driver-nav-toggle").disabled=!plan;
    q("driver-nav-follow").hidden=!enabled;
    q("driver-nav-follow").textContent=following?"Following position":"Center on position";
    q("driver-nav-follow").setAttribute("aria-pressed",String(following));
    q("driver-nav-replan").hidden=!enabled||!view?.replan_allowed;
    q("driver-nav-replan").disabled=busy||!replanFix();
    q("driver-nav-auto-row").hidden=!enabled||!view?.replan_allowed;
    q("driver-nav-auto").checked=auto;
    q("driver-nav-auto").disabled=!navigator.onLine||busy;
    q("driver-nav-metrics").hidden=!enabled;
    q("driver-nav-stop").textContent=plan?.schedule[0]?.stop_id||"—";
    q("driver-nav-distance").textContent=km(rem?.nextDistance);
    q("driver-nav-time").textContent=time(rem?.nextDrive);
    q("driver-nav-remaining").textContent=km(rem?.totalDistance);
    q("driver-nav-drive").textContent=time(rem?.totalDrive);
    q("driver-nav-accuracy").textContent=enabled&&fix&&state!=="inaccurate"?"±"+Math.round(fix.accuracy)+" m":"—";
    visual(enabled&&fix?{lat:fix.lat,lng:fix.lng,accuracy:fix.accuracy,path:rem?.path||null,
      stale:state!=="matched",follow:follow&&following&&visible()&&["matched","offroute"].includes(state)}:null);
  }
  function clearWatcher(){generation++;if(watch!==null)navigator.geolocation?.clearWatch(watch);watch=null;}
  function stop(reason="idle"){clearWatcher();enabled=false;following=true;fix=last=null;auto=false;offSince=offCount=0;startAt=0;state=reason;paint();}
  async function requestReplan(automatic=false){
    let payload=replanFix();
    if(!payload||busy||window.OptiConfirm.open)return;
    if(!automatic){
      const revision=payload.revision;
      if(!await window.OptiConfirm.ask({title:"Replan from GPS?",message:"Send your current location to replan this vehicle?",
        accept:"Replan from GPS"}))return;
      payload=replanFix();
      if(!payload||payload.revision!==revision||busy)return;
    }
    lastAttemptAt=Date.now();lastAttemptPoint=[payload.lng,payload.lat];offCount=0;offSince=0;
    const result=await replan(payload);
    if(result)startAt=Date.now();
  }
  function onFix(position){
    if(!enabled||!visible()||!plan)return;
    const c=position.coords, current={lat:c.latitude,lng:c.longitude,accuracy:c.accuracy,time:position.timestamp};
    if(!Number.isFinite(current.time)||Date.now()-current.time>15000||current.time-Date.now()>5000||(fix&&current.time<=fix.time)){
      state="stale";offCount=offSince=0;paint();return;
    }
    const result=G.project(plan,current,last);
    if(result.kind!=="inaccurate")fix=current;
    state=result.kind;
    if(result.kind==="matched")last=result;
    if(result.kind==="offroute"){
      if(!offCount)offSince=current.time;
      offCount++;
    }else {offCount=offSince=0;}
    paint(true);
    if(auto&&state==="offroute"&&offCount>=2&&current.time-offSince>=8000&&Date.now()-lastAttemptAt>=60000&&
       (!lastAttemptPoint||G.distance(lastAttemptPoint,[current.lng,current.lat])>=50)&&replanFix())requestReplan(true);
  }
  function startWatch(){
    if(!enabled||!plan||!visible()||watch!==null)return;
    if(!window.isSecureContext||!navigator.geolocation){stop("unavailable");return;}
    state="waiting";paint();
    const ticket=++generation;
    try{
      watch=navigator.geolocation.watchPosition(p=>{if(ticket===generation)onFix(p);},error=>{
        if(ticket!==generation)return;
        if(error.code===1)stop("denied");
        else{state=error.code===3?"stale":"unavailable";paint();}
      },{enableHighAccuracy:true,maximumAge:0,timeout:15000});
    }catch{stop("unavailable");}
  }
  function setView(data){
    view=data;
    const next=G.prepare({path:data?.path,stop_path_indices:data?.stop_path_indices},data?.schedule);
    const key=next?JSON.stringify([next.path,next.end,next.schedule.map(r=>[r.stop_id,r.drive_seconds])]):"";
    if(key!==routeKey){
      routeKey=key;last=null;offCount=offSince=0;
      startAt=Date.now();
      if(enabled&&next&&fix&&Date.now()-fix.time<=15000){
        const current=G.project(next,fix);
        state=current.kind;
        if(current.kind==="matched")last=current;
      }
    }
    plan=next;
    if(!plan){stop(data?.pending?"unavailable":"finished");return;}
    if(!enabled)state="idle";
    paint();
  }
  q("driver-nav-toggle").onclick=()=>{
    if(enabled){stop();return;}
    if(!plan)return;
    enabled=true;following=true;fix=last=null;startAt=Date.now();startWatch();
  };
  q("driver-nav-follow").onclick=()=>{following=!following;paint(true);};
  q("driver-nav-replan").onclick=()=>requestReplan(false);
  q("driver-nav-auto").onchange=()=>{auto=enabled&&Boolean(view?.replan_allowed)&&q("driver-nav-auto").checked;offCount=offSince=0;paint();};
  document.addEventListener("visibilitychange",()=>{
    if(!enabled)return;
    if(!visible()){clearWatcher();state="paused";paint();}
    else startWatch();
  });
  window.addEventListener("pagehide",()=>stop());
  window.addEventListener("offline",()=>paint());
  window.addEventListener("online",()=>paint());
  setInterval(()=>{if(enabled&&fix&&Date.now()-fix.time>15000&&state!=="paused"&&state!=="stale"){state="stale";paint();}},3000);
  return {setView,stop,setBusy(v){busy=v;paint();},pan(){if(following&&enabled){following=false;paint();}},isEnabled:()=>enabled};
};
