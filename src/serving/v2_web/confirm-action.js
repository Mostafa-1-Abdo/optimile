/* Themed, accessible confirmations. A destructive action must never run on
   dismissal, a second prompt, or a page/visibility change. */
"use strict";
window.OptiConfirm=(()=>{
  const make=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  const dialog=make("dialog",undefined,"action-confirm-dialog");
  dialog.id="action-confirm-dialog";
  dialog.setAttribute("aria-labelledby","action-confirm-title");
  dialog.setAttribute("aria-describedby","action-confirm-message");
  const icon=make("span",undefined,"action-confirm-icon");icon.setAttribute("aria-hidden","true");
  const header=make("header",undefined,"workspace-dialog-head");
  const headingGroup=make("div",undefined,"workspace-dialog-heading");
  function renderIcon(danger){
    const body=danger?'<path d="M12 3 3 19h18L12 3Z"/><path d="M12 9v4m0 3h.01"/>':'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>';
    icon.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>';
  }
  const title=make("h2");title.id="action-confirm-title";
  const subject=make("p",undefined,"action-confirm-subject");subject.id="action-confirm-subject";
  subject.dir="auto";subject.dataset.noTranslate="";subject.hidden=true;
  const message=make("p",undefined,"action-confirm-message");message.id="action-confirm-message";
  const actions=make("div",undefined,"dialog-actions");
  const cancel=make("button","Cancel","secondary"),accept=make("button","Confirm","primary");
  cancel.id="action-confirm-cancel";cancel.type="button";
  accept.id="action-confirm-submit";accept.type="button";
  actions.append(cancel,accept);
  headingGroup.append(title,subject);header.append(icon,headingGroup);
  dialog.append(header,message,actions);document.body.append(dialog);
  let pending=null;
  function finish(result){
    const current=pending;
    if(!current)return;
    pending=null;
    if(dialog.open)dialog.close();
    subject.textContent="";subject.hidden=true;
    if(current.focus?.isConnected&&!current.focus.hidden&&!current.focus.disabled)
      current.focus.focus({preventScroll:true});
    current.resolve(Boolean(result));
  }
  function ask({title:heading,message:description,subject:identity="",accept:label="Confirm",danger=false}){
    if(pending||document.visibilityState!=="visible")return Promise.resolve(false);
    title.textContent=heading;message.textContent=description;
    subject.textContent=identity;subject.hidden=!identity;
    dialog.setAttribute("aria-describedby",identity?"action-confirm-subject action-confirm-message":"action-confirm-message");
    accept.textContent=label;dialog.dataset.danger=String(danger);renderIcon(danger);
    return new Promise(resolve=>{
      pending={resolve,focus:document.activeElement};
      try{dialog.showModal();cancel.focus({preventScroll:true});}
      catch{finish(false);}
    });
  }
  cancel.onclick=()=>finish(false);accept.onclick=()=>finish(true);
  dialog.addEventListener("keydown",event=>{
    if(event.key!=="Tab")return;
    if(event.shiftKey&&document.activeElement===cancel){event.preventDefault();accept.focus();}
    else if(!event.shiftKey&&document.activeElement===accept){event.preventDefault();cancel.focus();}
  });
  dialog.addEventListener("cancel",event=>{event.preventDefault();finish(false);});
  dialog.addEventListener("close",()=>{if(!dialog.open&&pending)finish(false);});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState!=="visible")finish(false);});
  window.addEventListener("pagehide",()=>finish(false));
  window.addEventListener("offline",()=>finish(false));
  return {ask,cancel:()=>finish(false),get open(){return Boolean(pending);}};
})();
