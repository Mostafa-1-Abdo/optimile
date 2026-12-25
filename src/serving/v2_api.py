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
