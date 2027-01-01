/* Presentation preferences only. Preserve the original language/theme
   controls and their existing handlers; no identity or route data lives here. */
"use strict";
(()=>{
  const q=id=>document.getElementById(id), root=document.documentElement;
  const language=q("language"), theme=q("theme")||q("driver-theme"), install=q("install-app");
  if(!language||!theme)return;
  const make=(tag,cls,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    return el;
  };
  const button=(id,label,cls="secondary")=>{
    const el=make("button",cls,label);el.type="button";el.id=id;return el;
  };
  const gear=button("settings-open",null,"settings-trigger");
  gear.setAttribute("aria-haspopup","dialog");
  gear.setAttribute("aria-controls","settings-dialog");
  gear.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8h2l.7 2.2 1.7.8 2.1-1.1 1.5 1.5-1.1 2.1.8 1.7 2.2.7v2.1l-2.2.7-.8 1.7 1.1 2.1-1.5 1.5-2.1-1.1-1.7.8-.7 2.2h-2.1l-.7-2.2-1.7-.8-2.1 1.1-1.5-1.5 1.1-2.1-.8-1.7-2.2-.7v-2.1l2.2-.7.8-1.7-1.1-2.1 1.5-1.5 2.1 1.1 1.7-.8.7-2.2Z"/><circle cx="12.9" cy="11.8" r="3.2"/></svg>';
  gear.append(make("span",null,"Settings"));
  language.before(gear);
  const dialog=make("dialog","settings-dialog");
  dialog.id="settings-dialog";dialog.setAttribute("aria-labelledby","settings-title");
  const header=make("header","settings-heading"), titles=make("div");
  const title=make("h2",null,"Settings");title.id="settings-title";
  titles.append(title,make("p",null,"Your workspace, your preferences."));
  const close=button("settings-close",null,"settings-close");
  close.setAttribute("aria-label","Close");
  close.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  header.append(titles,close);dialog.append(header);
  let opener=null;
  const section=(heading,description,control)=>{
    const row=make("section","settings-row"), text=make("div","settings-label");
    text.append(make("h3",null,heading),make("p",null,description));
    row.append(text,control);dialog.append(row);return row;
  };
  const langChoice=make("div","settings-value"), langCurrent=make("span","settings-current");
  langChoice.append(langCurrent,language);
  section("Language","Choose the display language.",langChoice);
  const themeChoice=make("div","settings-value"), themeCurrent=make("span","settings-current");
  themeChoice.append(themeCurrent,theme);
  section("Appearance","Choose light or dark mode.",themeChoice);
  // Keep the narrow/mobile reading order unchanged. Desktop uses logical
  // leading/trailing columns so the same preference mirrors in Arabic.
  const layout=make("section","settings-layout");
  const layoutHeading=make("h3",null,"Desktop layout");layoutHeading.id="settings-layout-title";
  layout.append(layoutHeading,make("p",null,"Choose which side leads the workspace."));
  const choices=make("div","settings-layout-choices");
  choices.setAttribute("role","group");choices.setAttribute("aria-labelledby",layoutHeading.id);
  const option=(id,label,kind)=>{
    const el=button(id,null,"settings-layout-option");
    el.dataset.layout=kind;
    const thumbnail=make("span","settings-layout-preview");thumbnail.setAttribute("aria-hidden","true");
    thumbnail.append(make("span","settings-preview-map"),make("span","settings-preview-rail"));
    el.append(thumbnail,make("span",null,label));choices.append(el);return el;
  };
  const map=option("settings-map-first","Map first","map-first");
  const controls=option("settings-controls-first","Controls first","controls-first");
  layout.append(choices);dialog.append(layout);
  function setLayout(value){
    root.dataset.workspaceLayout=value==="map-first"?"map-first":"controls-first";
    for(const el of [map,controls])el.setAttribute("aria-pressed",String(el.dataset.layout===root.dataset.workspaceLayout));
    try{localStorage.setItem("optimile-workspace-layout",root.dataset.workspaceLayout);}catch{}
  }
  try{setLayout(localStorage.getItem("optimile-workspace-layout"));}catch{setLayout("controls-first");}
  map.onclick=()=>setLayout("map-first");controls.onclick=()=>setLayout("controls-first");
  let shortcut=null;
  if(install){
    shortcut=button("help-install","Install app");
    install.before(shortcut);
    const row=section("Install OptiMile","Keep the workspace accessible on this device.",install);
    const syncInstall=()=>{row.hidden=install.hidden;shortcut.hidden=install.hidden;};
    new MutationObserver(syncInstall).observe(install,{attributes:true,attributeFilter:["hidden"]});
    syncInstall();
    shortcut.onclick=()=>open(shortcut,install);
    // Close our dialog before the platform prompt or instructions appear.
    // Capture runs before offline.js's existing click handler.
    install.addEventListener("click",()=>finish(),true);
  }
  document.body.append(dialog);
  function sync(){
    langCurrent.textContent=root.lang==="ar"?"العربية":"English";
    langCurrent.setAttribute("lang",root.lang==="ar"?"ar":"en");
    langCurrent.dataset.noTranslate="";
    themeCurrent.textContent=root.dataset.theme==="light"?"Light":"Dark";
  }
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:["lang","data-theme"]});
  window.addEventListener("optimile-language-change",sync);
  sync();
  function open(origin=gear,focus=close){
    if(dialog.open||window.OptiConfirm?.open)return;
    opener=origin;sync();
    try{dialog.showModal();focus.focus({preventScroll:true});}catch{opener=null;}
  }
  function finish(){
    if(dialog.open)dialog.close();
    const previous=opener;opener=null;
    if(previous?.isConnected&&!previous.hidden)previous.focus({preventScroll:true});
  }
  gear.onclick=()=>open();
  close.onclick=finish;
  dialog.addEventListener("keydown",event=>{
    if(event.key!=="Tab")return;
    const controls=[...dialog.querySelectorAll("button:not([disabled])")].filter(el=>el.getClientRects().length);
    const first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  });
  dialog.addEventListener("cancel",e=>{e.preventDefault();finish();});
  dialog.addEventListener("close",()=>{if(opener)finish();});
})();
