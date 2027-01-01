/* Presentation-only offline Cairo map rendering. Both dispatcher and driver
   use the same hierarchy; road data, route geometry and routing stay intact. */
"use strict";
window.OptiBasemap = (() => {
  const geometryCache = new WeakMap(), labelCache = new WeakMap();
  function drawGeometry(data, layer, renderer, dark) {
    if (!data || !layer) return;
    // The Cairo graph has thousands of area polygons and over 160k road
    // vertices. A theme change only changes paint, never geometry.
    const previous=geometryCache.get(layer);
    if(previous?.data===data){
      if(previous.dark!==dark){
        for(const part of previous.parts)part.shape.setStyle(dark?part.dark:part.light);
        previous.dark=dark;
      }
      return;
    }
    layer.clearLayers();
    const common = { renderer, interactive: false };
    const darkRoad = ["#727272", "#606060", "#505050", "#414141", "#303030", "#262626"];
    const lightRoad = ["#bcbcbc", "#c9c9c9", "#dddddd", "#fafafa", "#f8f8f8", "#f3f3f3"];
    const widths = [3.15, 2.75, 2.2, 1.55, 0.8, 0.5], parts=[];
    function add(factory,coordinates,options,darkStyle,lightStyle){
      const shape=factory(coordinates,{...common,...options,...(dark?darkStyle:lightStyle)}).addTo(layer);
      parts.push({shape,dark:darkStyle,light:lightStyle});
    }
    for(const area of data.areas||[]){
      add(L.polygon,area.path,{stroke:false,fillOpacity:.8},
        {fillColor:area.kind==="water"?"#20323d":"#26312b"},
        {fillColor:area.kind==="water"?"#c1dce7":"#dce7da"});
    }
    if(data.waterways?.length)add(L.polyline,data.waterways,{weight:2.5,opacity:.84},
      {color:"#355b74"},{color:"#9bcfdf"});
    // Reserve saturated colors for assigned routes; minor streets need
    // only their center line, with casing retained for major arteries.
    for(let kind=5;kind>=0;kind--){
      const paths=data.roads?.[String(kind)]||[];
      if(!paths.length)continue;
      if(kind<=3)add(L.polyline,paths,{weight:widths[kind]+.8,lineCap:"round"},
        {color:"#242424",opacity:.82},{color:"#d0d0d0",opacity:.46});
      add(L.polyline,paths,{weight:widths[kind],lineCap:"round"},
        {color:darkRoad[kind],opacity:kind>=4?.53:.86},
        {color:lightRoad[kind],opacity:kind>=4?.70:.88});
    }
    geometryCache.set(layer,{data,dark,parts});
  }
  const spatialIndexes=new WeakMap();
  function indexedLabels(data, visible, zoom) {
    let index=spatialIndexes.get(data);
    if(!index){
      index=new Map();
      for(const [i,item] of (data.labels||[]).entries()){
        const [lat,lng]=item.coordinates;
        const key=Math.floor(lat*100)+":"+Math.floor(lng*100);
        if(!index.has(key))index.set(key,[]);
        index.get(key).push({i,item});
      }
      spatialIndexes.set(data,index);
    }
    const south=visible.getSouth(),north=visible.getNorth(),west=visible.getWest(),east=visible.getEast();
    const ymin=Math.floor(south*100),ymax=Math.floor(north*100),
      xmin=Math.floor(west*100),xmax=Math.floor(east*100);
    const candidates=[];
    const accept=entry=>{
      const [lat,lng]=entry.item.coordinates;
      if(entry.item.zoom<=zoom+.2&&lat>=south&&lat<=north&&lng>=west&&lng<=east)candidates.push(entry);
    };
    // If zoomed far outside Cairo, scanning the populated cells avoids a
    // potentially enormous range of empty cells.
    if((ymax-ymin+1)*(xmax-xmin+1)>index.size*2){
      for(const entries of index.values())for(const entry of entries)accept(entry);
    }else{
      for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++)
        for(const entry of index.get(y+":"+x)||[])accept(entry);
    }
    candidates.sort((a,b)=>a.i-b.i); // same source ordering/priority as before
    return candidates;
  }
  function drawLabels(map, data, layer, pane = "localLabels") {
    if (!map || !data || !layer || !map.hasLayer(layer)) return;
    const center=map.getCenter(),size=map.getSize(),zoom=map.getZoom();
    const viewKey=[center.lat,center.lng,zoom,size.x,size.y].join(":");
    const previous=labelCache.get(layer);
    // Leaflet sends both zoomend and moveend for one view.
    if(previous?.data===data&&previous.viewKey===viewKey)return;
    const visible=map.getBounds().pad(.02), occupied=new Set(),seen=new Set(),chosen=[];
    const candidates=indexedLabels(data,visible,zoom);
    // Keep the original place-first priority and collision/duplicate rules.
    for(const pass of [true,false]){
      for(const entry of candidates){
        const {item}=entry;
        if((item.kind==="place")!==pass)continue;
        const pixel=map.latLngToContainerPoint(item.coordinates);
        const key=Math.floor(pixel.x/(zoom>=15?170:202))+":"+Math.floor(pixel.y/(zoom>=15?43:50));
        if(occupied.has(key)||seen.has(item.name))continue;
        occupied.add(key);seen.add(item.name);chosen.push(entry);
        if(chosen.length>=65)break;
      }
      if(chosen.length>=65)break;
    }
    const signature=chosen.map(entry=>entry.i).join(",");
    if(previous?.data===data&&previous.signature===signature){
      previous.viewKey=viewKey;
      return;
    }
    labelCache.set(layer,{data,viewKey,signature});
    layer.clearLayers();
    for(const {item} of chosen){
      const tag=document.createElement("div");
      tag.className="local-map-label "+item.kind;
      tag.dir="auto";tag.textContent=item.name;
      const icon=L.divIcon({html:tag,className:"local-label-icon",iconSize:[145,30],iconAnchor:[72,15]});
      L.marker(item.coordinates,{icon,pane,interactive:false,keyboard:false}).addTo(layer);
    }
  }
  function markerDensity(map, wrap, count) {
    if (!map || !wrap) return;
    const zoom=map.getZoom();
    wrap.dataset.markerDensity=count>=70 && zoom<15 ? "high" :
      count>=36 && zoom<14.5 ? "medium" : "normal";
  }
  function fitIfChanged(map,bounds,options={}){
    if(!bounds?.isValid())return;
    const size=map.getSize();
    if(!size.x||!size.y)return;
    const tl=L.point(options.paddingTopLeft||options.padding||[0,0]),
      br=L.point(options.paddingBottomRight||options.padding||[0,0]);
    const zoom=Math.min(options.maxZoom??map.getMaxZoom(),map.getBoundsZoom(bounds,false,tl.add(br)));
    if(Number.isFinite(zoom)&&map.getZoom()===zoom){
      const center=map.project(bounds.getSouthWest(),zoom)
        .add(map.project(bounds.getNorthEast(),zoom)).divideBy(2)
        .add(br.subtract(tl).divideBy(2));
      // Leaflet's fitBounds on an unchanged viewport still reprojects the
      // entire offline geometry. Match its padding/zoom calculation first.
      if(center.distanceTo(map.project(map.getCenter(),zoom))<1)return;
    }
    map.fitBounds(bounds,options);
  }
  return {drawGeometry, drawLabels, markerDensity, fitIfChanged};
})();
