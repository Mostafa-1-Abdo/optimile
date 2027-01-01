/* Dispatcher-side fleet board. Created invitations are held only in the
   current page's memory. Hide a preview without invalidating its capability. */
"use strict";
window.FleetTracking = (() => {
  const q=id=>document.getElementById(id), panel=q("fleet-tracking-panel");
  const list=q("fleet-tracking-list"), message=q("fleet-tracking-status");
  const previews=new Map(), revealed=new Set(), rows=new Map();
  let context=null, remote=false, pending=false, polling=null, lastInfo=null, revisionSync=null;
  let previewGeneration=0, pendingAction=null;
  const t=s=>window.OptiI18n?.t(s)||s;
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  function report(s,error=false) {
    message.textContent=s;message.hidden=!s;message.dataset.error=String(error);
    message.style.color=error?"var(--danger)":"var(--muted)";
  }
  // Only board-wide connection/polling messages use the shared status.
  // Invitation actions belong to their vehicle, never to another row.
  function reportRow(vehicle,text,error=false) {
    const row=rows.get(vehicle);
    if(!row)return;
    row.feedback.textContent=text;
    row.feedback.hidden=!text;
    row.feedback.dataset.error=String(error);
  }
  function resetCopyFeedback(row) {
    clearTimeout(row.copyTimer);
    row.copyTimer=null;
    if(row.copy.dataset.copied==="true")row.copy.textContent="Copy link";
    delete row.copy.dataset.copied;
    row.announcement.textContent="";
  }
  function showPreview(vehicle) {
    const row=rows.get(vehicle);
    if(!row)return;
    const token=previews.get(vehicle);
    const visible=Boolean(token&&revealed.has(vehicle));
    const url=visible?location.origin+"/driver#token="+encodeURIComponent(token):"";
    if(row.input.value!==url)row.input.value=url;
    row.preview.hidden=!visible;
    row.reveal.hidden=!token||visible;
    row.reveal.disabled=pending||!active();
    if(!visible)resetCopyFeedback(row);
  }
  function hidePreview(vehicle){
    revealed.delete(vehicle);
    showPreview(vehicle);
  }
  function hidePreviews(){
    revealed.clear();
    for(const vehicle of rows.keys())showPreview(vehicle);
  }
  function clearLink(vehicle){
    previews.delete(vehicle);
    hidePreview(vehicle);
  }
  function clearLinks(){
    ++previewGeneration;
    previews.clear();
    hidePreviews();
  }
  function revealLink(vehicle){
    if(!active()||pending||!panel.open||!previews.has(vehicle))return;
    revealed.add(vehicle);
    showPreview(vehicle);
    rows.get(vehicle)?.copy.focus({preventScroll:true});
  }
  function clearPositions(){window.DispatchMap?.setFleetPositions([]);}
  function active(){return context && remote && navigator.onLine &&
    document.visibilityState==="visible" && !q("planner").hidden;}
  function endpoint(){return "/api/v2/dynamic/"+encodeURIComponent(context.sid)+"/drivers";}
  function button(text,fn,cls="secondary"){
    const b=node("button",text,cls);b.type="button";b.onclick=fn;return b;
  }
  async function copyLink(vehicle){
    const row=rows.get(vehicle),token=previews.get(vehicle);
    if(!row || !token || !row.input.value)return;
    const current=()=>rows.get(vehicle)===row && previews.get(vehicle)===token && !row.preview.hidden;
    resetCopyFeedback(row);
    reportRow(vehicle,"");
    try {
      if(!navigator.clipboard)throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(row.input.value);
      if(!current())return;
      row.copy.textContent="Copied";
      row.copy.dataset.copied="true";
      row.announcement.textContent="Driver link copied.";
      row.copyTimer=setTimeout(()=>{if(current())resetCopyFeedback(row);},2400);
    } catch {
      if(!current())return;
      row.input.focus();row.input.select();
      reportRow(vehicle,"Copy the selected private driver link.");
    }
  }
  function makeRow(vehicle){
    const root=node("div",undefined,"fleet-link-row");
    root.dataset.vehicle=vehicle;
    const info=node("div",undefined,"fleet-vehicle-info");
    const title=node("strong",vehicle), state=node("span",undefined,"fleet-driver-state");
    state.setAttribute("role","status");
    const dot=node("span",undefined,"fleet-vehicle-color");dot.setAttribute("aria-hidden","true");
    const heading=node("div",undefined,"fleet-vehicle-heading");heading.append(dot,title);
    info.append(heading,state);
    const actions=node("div",undefined,"driver-actions");
    const reveal=button("Show link",()=>revealLink(vehicle),"secondary fleet-link-reveal");
    reveal.hidden=true;
    const invite=button("Create driver link",()=>createLink(rows.get(vehicle).data));
    const revokeButton=button("Revoke link",()=>revoke(rows.get(vehicle).data));
    actions.append(reveal,invite,revokeButton);
    const preview=node("div",undefined,"fleet-link-preview");preview.hidden=true;
    const label=node("label","Private driver link","sr-only");
    const input=node("input");input.readOnly=true;input.type="text";input.dir="ltr";
    input.autocomplete="off";input.className="fleet-link-url";
    input.setAttribute("aria-label","Private driver link");label.append(input);
    // Keep the label accessible while leaving the URL field visible.
    label.className="fleet-link-field";
    const copy=button("Copy link",()=>copyLink(vehicle),"primary fleet-link-copy");
    const hide=button("Hide link",()=>{hidePreview(vehicle);reportRow(vehicle,"");rows.get(vehicle)?.reveal.focus({preventScroll:true});},"secondary fleet-link-hide");
    preview.append(label,copy,hide);
    const feedback=node("p",undefined,"fleet-row-feedback");feedback.hidden=true;
    feedback.setAttribute("role","status");
    const announcement=node("span",undefined,"sr-only");announcement.setAttribute("role","status");
    root.append(info,actions,preview,feedback,announcement);
    list.append(root);
    const row={root,dot,title,state,reveal,invite,revokeButton,preview,input,copy,feedback,announcement,copyTimer:null,data:null};
    rows.set(vehicle,row);
    return row;
  }
  function display(data,{fresh=false}={}){
    lastInfo=data;
    // Unassigned reserves are not part of dispatch. Keep completed vehicles
    // and existing links available for revocation, even after the last stop.
    const vehicles=data.vehicles.filter(v=>v.pending || v.completed || v.invited || context?.operationalIds.has(v.vehicle));
    const allowed=new Set(vehicles.map(v=>v.vehicle));
    for(const [vehicle,row] of rows){
      if(!allowed.has(vehicle)){clearLink(vehicle);row.root.remove();rows.delete(vehicle);}
    }
    for(const v of vehicles){
      // A fresh server status omitting an invitation means revoked or expired.
      if(fresh && !v.invited)clearLink(v.vehicle);
      const row=rows.get(v.vehicle)||makeRow(v.vehicle);
      row.data=v;
      row.dot.style.backgroundColor=v.color||"var(--accent)";
      const state=v.position?.source==="gps"?"Sharing GPS position":v.position?.source==="simulation"?"Sharing fictional demo position":
        v.online?"Driver connected":v.invited||previews.has(v.vehicle)?"Waiting for driver":"No driver link";
      const stateKind=v.position||v.online?"connected":v.invited||previews.has(v.vehicle)?"waiting":"none";
      if(row.state.dataset.label!==state){
        row.state.dataset.label=state;row.state.textContent=state;
      }
      row.state.dataset.state=stateKind;
      const action=pendingAction?.vehicle===v.vehicle && pendingAction.sid===context?.sid ? pendingAction.kind : "";
      if(action)row.root.setAttribute("aria-busy","true");else row.root.removeAttribute("aria-busy");
      const invited=v.invited||previews.has(v.vehicle);
      const inviteLabel=action==="invite"?"Creating link…":action==="rotate"?"Replacing link…":invited?"Replace link":"Create driver link";
      const revokeLabel=action==="revoke"?"Revoking link…":"Revoke link";
      if(row.invite.dataset.label!==inviteLabel){row.invite.dataset.label=inviteLabel;row.invite.textContent=inviteLabel;}
      if(row.revokeButton.dataset.label!==revokeLabel){row.revokeButton.dataset.label=revokeLabel;row.revokeButton.textContent=revokeLabel;}
      row.invite.hidden=!v.pending;
      row.invite.disabled=!active()||pending||!v.pending;
      row.invite.title=invited?"Replace the link and disconnect the previous invitation.":"Create a private driver link";
      row.revokeButton.hidden=!invited;
      row.revokeButton.disabled=!active()||pending;
      showPreview(v.vehicle);
    }
    if(active())window.DispatchMap?.setFleetPositions(vehicles);
    else clearPositions();
    if(!remote && !navigator.onLine)report("Offline · live sync paused.");
    else if(!pending && (message.dataset.error==="true" || message.textContent===t("Offline · live sync paused.") || message.textContent==="Offline · live sync paused."))report("");
  }
  async function poll(){
    if(!active()||pending||polling)return;
    const sid=context.sid;
    const ticket={};polling=ticket;
    try{
      const data=await api(endpoint());
      if(context?.sid!==sid||!active()||pending||polling!==ticket)return;
      display(data,{fresh:true});
      if(data.revision>context.revision && revisionSync!==data.revision){
        revisionSync=data.revision;
        try{await context.sync();}finally{revisionSync=null;}
      }
    }catch(err){if(context?.sid===sid){clearPositions();report(err.message,true);}}
    finally{if(polling===ticket)polling=null;}
  }
  async function createLink(v){
    if(!v||!active()||pending||!panel.open)return;
    const requestedSid=context.sid;
    if((v.invited||previews.has(v.vehicle))&&!await OptiConfirm.ask({
      title:"Replace driver link?",subject:t(v.vehicle),message:"The previous link will stop working. Share the new link with the assigned driver.",
      accept:"Replace link",danger:true
    }))return;
    if(context?.sid!==requestedSid||!active()||pending||!panel.open||!rows.get(v.vehicle)?.data?.pending)return;
    v=rows.get(v.vehicle).data;
    pending=true;polling=null;const sid=context.sid,generation=previewGeneration;
    pendingAction={sid,vehicle:v.vehicle,kind:v.invited||previews.has(v.vehicle)?"rotate":"invite"};
    reportRow(v.vehicle,"");hidePreview(v.vehicle);
    if(lastInfo)display(lastInfo);
    try{
      const data=await api(endpoint()+"/invite",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({vehicle:v.vehicle})});
      if(context?.sid!==sid||generation!==previewGeneration)return;
      previews.set(v.vehicle,data.token);
      if(panel.open&&active())revealed.add(v.vehicle);
      // Update the row immediately, independently of the next polling cycle.
      if(lastInfo){
        const updated={...lastInfo,vehicles:lastInfo.vehicles.map(x=>x.vehicle===v.vehicle?{...x,invited:true,online:false,position:null,sharing_mode:"off"}:x)};
        display(updated);
      }else showPreview(v.vehicle);
    }catch(err){if(context?.sid===sid && generation===previewGeneration)reportRow(v.vehicle,err.message,true);}
    finally{pending=false;pendingAction=null;if(context?.sid===sid){if(lastInfo)display(lastInfo);await poll();}}
  }
  async function revoke(v){
    if(!v||!active()||pending)return;
    const requestedSid=context.sid;
    if(!await OptiConfirm.ask({title:"Revoke driver link?",subject:t(v.vehicle),
      message:"The driver will lose access and the shared position will be cleared.",accept:"Revoke link",danger:true}))return;
    if(context?.sid!==requestedSid||!active()||pending)return;
    const sid=context.sid;pending=true;polling=null;
    pendingAction={sid,vehicle:v.vehicle,kind:"revoke"};
    reportRow(v.vehicle,"");hidePreview(v.vehicle);if(lastInfo)display(lastInfo);
    try{
      await api(endpoint()+"/"+encodeURIComponent(v.vehicle),{method:"DELETE"});
      if(context?.sid===sid){
        clearLink(v.vehicle);
        if(lastInfo)display({...lastInfo,vehicles:lastInfo.vehicles.map(x=>x.vehicle===v.vehicle?{...x,invited:false,online:false,position:null,sharing_mode:"off"}:x)});
      }
    }catch(err){if(context?.sid===sid)reportRow(v.vehicle,err.message,true);}
    finally{pending=false;pendingAction=null;if(context?.sid===sid){if(lastInfo)display(lastInfo);await poll();}}
  }
  q("fleet-shortcut").onclick=()=>{
    panel.open=true;
    panel.querySelector("summary").focus({preventScroll:true});
    panel.scrollIntoView({behavior:scrollBehavior(),block:"center"});
    poll();
  };
  panel.addEventListener("toggle",()=>{if(panel.open)poll();else{hidePreviews();for(const vehicle of rows.keys())reportRow(vehicle,"");report("");}});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible") {if(lastInfo)display(lastInfo);poll();}else{hidePreviews();clearPositions();}});
  window.addEventListener("offline",()=>{hidePreviews();clearPositions();report("Offline · live sync paused.");});
  window.addEventListener("optimile-page-change",()=>{if(q("planner").hidden){hidePreviews();clearPositions();}else poll();});
  window.addEventListener("pagehide",clearLinks);
  setInterval(poll,8000);
  function resetBoard(){clearLinks();clearPositions();rows.clear();list.replaceChildren();lastInfo=null;revisionSync=null;polling=null;report("");}
  function setDispatch(data,allowed,sync){
    if(!data){context=null;remote=false;resetBoard();panel.open=false;panel.hidden=true;return;}
    if(context?.sid!==data.session_id)resetBoard();
    const historical=new Set((data.history || []).map(row=>row.vehicle));
    const operationalIds=new Set(data.fleet.filter(v=>v.pending || v.completed || historical.has(v.vehicle) || v.reserved_cancelled_cm3).map(v=>v.vehicle));
    context={sid:data.session_id,revision:data.revision,sync,operationalIds};
    panel.hidden=false;
    setRemote(allowed);
    if(!lastInfo)poll();
  }
  function setRemote(allowed){
    const changed=remote!==Boolean(allowed);
    remote=Boolean(allowed);
    if(!remote){
      clearPositions();
      // Keep capabilities only in current page memory; don't expose the URL
      // while the connection is paused. A fresh status clears revoked links.
      if(!navigator.onLine || !window.OfflineDispatch?.online())hidePreviews();
    }
    if(changed&&lastInfo)display(lastInfo);
    if(changed&&remote)poll();
  }
  return {setDispatch,setRemote};
})();
