"""Local V2 inference API with explicit trusted model directory; separate from V1."""
from __future__ import annotations
import os
from pathlib import Path
from typing import Any
from fastapi import FastAPI,HTTPException
from pydantic import BaseModel,ConfigDict
from src.localization.schema import RouteManifest,TravelMatrix
from src.simulation.predictor import predict_route

app=FastAPI(title='OptiMile V2 Simulation Pilot',description='Local simulation-trained models; not validated on real operations.',version='2.0.0-experimental')

def artifact_dir():
    return Path(os.environ.get('OPTIMILE_V2_ARTIFACTS',Path(__file__).resolve().parents[2]/'workspace_v2'/'artifacts'))

@app.get('/health')
def health():
    root=artifact_dir();required=['tier1/best_model.joblib','tier2/best_model.joblib','tier3/best_strategy.json']
    missing=[p for p in required if not (root/p).is_file()]
    return {'ready':not missing,'missing':missing,'scope':'simulation-trained pilot; presence check, not accuracy verification'}

class Request(BaseModel):
    model_config=ConfigDict(extra='forbid')
    manifest:dict[str,Any]
    road_matrix:dict[str,Any]
    vehicles:list[dict[str,Any]]|None=None
    enforce_windows:bool=False
    strategy_override:str|None=None

@app.post('/predict')
def predict(payload:Request):
    if not health()['ready']:raise HTTPException(status_code=503,detail='V2 trained artifacts are missing from the configured local workspace.')
    try:
        route=RouteManifest.from_dict(payload.manifest);matrix=TravelMatrix.from_dict(payload.road_matrix)
        return predict_route(route,matrix,artifact_dir(),vehicles=payload.vehicles,enforce_windows=payload.enforce_windows,strategy_override=payload.strategy_override)
    except (ValueError,TypeError,KeyError,RuntimeError,FileNotFoundError) as exc:raise HTTPException(status_code=422,detail=str(exc)) from exc

# Local product-style front end: no external map/analytics services.
import json
import math
from functools import lru_cache
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import Field
import numpy as np
from src.simulation.map_paths import route_lines

WEB=Path(__file__).with_name('v2_web')
ROOT=Path(__file__).resolve().parents[2]
COLORS=['#23d5b4','#58a6ff','#ffc46b','#ca8bfa','#fb7185','#8bd450']

def data_root():
    return Path(os.environ.get('OPTIMILE_V2_DATA',ROOT/'data_v2'/'raw'))

def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))

def dataset_root():
    return data_root()/'egypt_sim_pilot'

def route_index():
    base=dataset_root()
    return {item['route_id'] if 'route_id' in item else read_json(base/item['manifest'])['route_id']:item
            for item in read_json(base/'road_reference_cases.json')}

def route_case(route_id):
    base=dataset_root();item=route_index().get(route_id)
    if item is None:raise HTTPException(404,'Unknown synthetic route.')
    m=RouteManifest.from_dict(read_json(base/item['manifest']))
    b=TravelMatrix.from_dict(read_json(base/item['matrix'])).aligned(m.node_ids)
    ref=TravelMatrix.from_dict(read_json(base/item['reference_matrix'])).aligned(m.node_ids)
    if m.source_kind!='simulation' or ref.source_kind!='simulation' or b.source_kind!='road_network_estimate':
        raise ValueError('Invalid synthetic route provenance.')
    return m,b,ref

@app.get('/api/v2/catalog')
def catalog():
    try:
        routes=[]
        for route_id,item in route_index().items():
            m=RouteManifest.from_dict(read_json(dataset_root()/item['manifest']))
            routes.append({'id':route_id,'split':m.split,'date':m.departure_date,'departure':m.departure_time,
                           'stops':len(m.stops),'volume_cm3':sum(s.volume_cm3 or 0 for s in m.stops)})
        return {'metadata':read_json(dataset_root()/'metadata.json'),'routes':routes,'health':health()}
    except FileNotFoundError as exc:raise HTTPException(503,'Extract the V2 local bundle into the repository root.') from exc

@app.get('/api/v2/metrics')
def metrics():
    try:
        root=artifact_dir()
        report={t:read_json(root/t/'benchmark.json') for t in ('tier1','tier2','tier3')}
        p=root.parent/'reports'/'speed_plausibility.json'
        if p.is_file():report['speed_plausibility']=read_json(p)
        return report
    except FileNotFoundError as exc:raise HTTPException(503,'V2 experiment reports are missing.') from exc

class PlanRequest(BaseModel):
    model_config=ConfigDict(extra='forbid')
    route_id:str=Field(max_length=100)
    strategy_override:str|None=None
    enforce_windows:bool=False
    vehicle_count:int=Field(default=1,ge=1,le=6)
    capacity_cm3:float|None=Field(default=None,gt=0,le=100_000_000)

@lru_cache(maxsize=2)
def _graph(path,mtime):
    with np.load(path,allow_pickle=False) as f:return {k:f[k] for k in ('coords','rows','cols','base_seconds')}

@app.post('/api/v2/plan')
def plan(payload:PlanRequest):
    if not health()['ready']:raise HTTPException(503,'Trained V2 artifacts are missing.')
    try:
        manifest,base,reference=route_case(payload.route_id)
        total_volume=sum(s.volume_cm3 or 0 for s in manifest.stops)
        caps=payload.capacity_cm3 or math.ceil(max(total_volume/payload.vehicle_count*1.35,max(s.volume_cm3 or 0 for s in manifest.stops)))
        vehicles=None if payload.vehicle_count==1 else [{'vehicle_id':f'Vehicle {i+1}','capacity_cm3':caps} for i in range(payload.vehicle_count)]
        result=predict_route(manifest,base,artifact_dir(),vehicles=vehicles,enforce_windows=payload.enforce_windows,strategy_override=payload.strategy_override)
        p=result['plan'];sequences=[]
        if p['status']=='feasible':
            if vehicles:
                sequences=[(r['vehicle_id'],r['sequence'],COLORS[i]) for i,r in enumerate(p['vehicle_routes']) if r['used']]
            else:sequences=[('Vehicle 1',p['sequence'],COLORS[0])]
        index={key:i for i,key in enumerate(manifest.node_ids)}
        def recost(order):return sum(float(reference.values[index[a],index[b]]) for a,b in zip(order,order[1:]))
        result['simulated_reference_drive_seconds']=sum(recost(s) for _,s,_ in sequences) if sequences else None
        result['synthetic_driver_drive_seconds']=recost(manifest.driver_order) if sequences and not vehicles and manifest.driver_order else None
        result['routes']=[{'vehicle':label,'sequence':order,'color':color} for label,order,color in sequences]
        assignment={node:{'vehicle':label,'order':i,'color':color} for label,seq,color in sequences for i,node in enumerate(seq[1:],1)}
        result['stops']=[{'id':manifest.depot.node_id,'lat':manifest.depot.lat,'lng':manifest.depot.lng,'depot':True},
            *[{'id':s.stop_id,'lat':s.lat,'lng':s.lng,'packages':s.packages,'volume_cm3':s.volume_cm3,'has_time_window':s.has_time_window,
               'tw_start_h':s.tw_start_h,'tw_end_h':s.tw_end_h,'service_seconds':result['predicted_service_seconds'][s.stop_id],**assignment.get(s.stop_id,{})} for s in manifest.stops]]
        graph_path=data_root()/'cairo_osm_road_graph_odbl.npz'
        if graph_path.is_file():
            result['map']=route_lines(_graph(str(graph_path),graph_path.stat().st_mtime_ns),manifest,sequences,max_background_edges=5000)
            result['map']['scope']='Static OSM road geometry; no live navigation.'
        else:result['map']=None
        result.pop('predicted_matrix',None)
        return result
    except (ValueError,TypeError,KeyError,RuntimeError,FileNotFoundError) as exc:raise HTTPException(422,str(exc)) from exc

@app.get('/brand/logo.gif')
def brand_logo():
    return FileResponse(ROOT/'assets'/'logo.gif',media_type='image/gif')

@app.get('/')
def home():
    return FileResponse(WEB/'index.html')

app.mount('/static/v2',StaticFiles(directory=WEB,check_dir=False),name='v2-web')
