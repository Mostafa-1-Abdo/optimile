"""V2 simulation-trained inference pipeline; independent from V1 serving.

Only load locally trusted model artifacts you trained or obtained from the
owner's authorized workspace. Never load arbitrary uploaded pickle files.
"""
from __future__ import annotations
from dataclasses import replace
from functools import lru_cache
from pathlib import Path
import json

import joblib
import numpy as np

from src.localization.schema import RouteManifest,TravelMatrix
from src.routing.benchmark import benchmark_route
from src.routing.fleet import solve_fleet
from src.routing.schedule import evaluate_schedule
from src.routing.time_windows import solve_time_windows
from .features import TIER1_FEATURES,TIER2_FEATURES,tier1_features,tier2_features


def load_artifact(path,tier):
    # Path and artifacts are controlled by the local operator, never UI uploads.
    payload=joblib.load(path)
    expected=TIER1_FEATURES if tier=='tier1' else TIER2_FEATURES
    if not isinstance(payload,dict) or payload.get('tier')!=tier or payload.get('source_kind')!='simulation' or payload.get('feature_cols')!=expected or 'model' not in payload:
        raise ValueError(f'Invalid or incompatible V2 {tier} artifact.')
    return payload


@lru_cache(maxsize=8)
def _cached_artifact(path,tier,mtime,size):
    return load_artifact(path,tier)


def _artifact(root,tier):
    p=(Path(root)/tier/'best_model.joblib').resolve();stat=p.stat()
    return _cached_artifact(str(p),tier,stat.st_mtime_ns,stat.st_size)


def predict_travel_matrix(manifest,road_matrix,payload):
    x,i,j=tier1_features(manifest,road_matrix);pred=np.asarray(payload['model'].predict(x),dtype=float)
    if pred.shape!=(len(x),) or not np.isfinite(pred).all():raise ValueError('Tier 1 produced invalid predictions.')
    n=len(manifest.node_ids);values=np.zeros((n,n));values[i,j]=np.maximum(1e-3,pred)
    return TravelMatrix(manifest.node_ids,values,'model_prediction','OptiMile V2 simulation-trained '+payload['model_name'])


def predict_service(manifest,payload):
    x=tier2_features(manifest);pred=np.asarray(payload['model'].predict(x),dtype=float)
    if pred.shape!=(len(x),) or not np.isfinite(pred).all():raise ValueError('Tier 2 produced invalid predictions.')
    # Use predictions as planning duration, never overwrite original input records.
    return replace(manifest,stops=tuple(replace(s,planned_service_seconds=float(max(0.,p)),observed_service_seconds=None) for s,p in zip(manifest.stops,pred)))


def load_strategy(artifact_root):
    path=Path(artifact_root)/'tier3'/'best_strategy.json'
    data=json.loads(path.read_text(encoding='utf-8'))
    if data.get('source_kind')!='simulation' or data.get('selected_method') not in {'nearest_neighbor','nn_local_search','ortools','ppo'}:
        raise ValueError('Invalid V2 strategy artifact.')
    return data


def predict_route(manifest:RouteManifest,road_matrix:TravelMatrix,artifact_root,*,enforce_windows=False,vehicles=None,strategy_override=None):
    t1=_artifact(artifact_root,'tier1');t2=_artifact(artifact_root,'tier2');strategy=load_strategy(artifact_root)
    predicted=predict_travel_matrix(manifest,road_matrix,t1);planned=predict_service(manifest,t2)
    method=strategy['selected_method'] if strategy_override is None else strategy_override
    if method not in {'nearest_neighbor','nn_local_search','ortools','ppo'}:raise ValueError('Unsupported V2 routing strategy.')
    ppo_path=Path(artifact_root)/'tier3'
    if method=='ppo' and not (ppo_path/'tier3_config.json').exists():ppo_path=ppo_path/'ppo_candidate'
    if vehicles is not None:
        result=solve_fleet(planned,predicted,vehicles,capacity_only=not enforce_windows,time_limit_seconds=2)
        # Capacity-only optimization does not enforce windows. Independently
        # diagnose ETA/late stops for each assigned open route for dispatch UI.
        if result['status']=='feasible' and not enforce_windows:
            lookup={node:i for i,node in enumerate(planned.node_ids)}
            stop_by_id={stop.stop_id:stop for stop in planned.stops}
            for vehicle in result['vehicle_routes']:
                if not vehicle['used']:continue
                order=vehicle['sequence'];indices=[lookup[node] for node in order]
                subset=replace(planned,stops=tuple(stop_by_id[node] for node in order[1:]),driver_order=None)
                matrix=TravelMatrix(tuple(order),predicted.values[np.ix_(indices,indices)],predicted.source_kind,predicted.source_name)
                vehicle['diagnostic_schedule']=evaluate_schedule(subset,matrix,order)
        mode='fleet_ortools'
    elif enforce_windows:
        result=solve_time_windows(planned,predicted,time_limit_seconds=2);mode='single_ortools_windows'
    else:
        report=benchmark_route(planned,predicted,methods=[method],artifacts_dir=ppo_path if method=='ppo' else None,ortools_seconds=1)
        row=report['results'][0];result={'status':'feasible','sequence':row['sequence'],'drive_seconds':row['objective_drive_seconds'],
                                         'schedule':evaluate_schedule(planned,predicted,row['sequence'])};mode=method
    return {'schema_version':1,'source_kind':'simulation-trained','route_id':manifest.route_id,'tier1_model':t1['model_name'],
            'tier2_model':t2['model_name'],'tier3_method':mode,'status':result['status'],'plan':result,
            'predicted_matrix':predicted.to_dict(),'predicted_service_seconds':{s.stop_id:s.planned_service_seconds for s in planned.stops},
            'scope':'V2 simulation-trained model predictions; no actual Egyptian operational validation. Do not deploy without independent real-data evaluation.'}
