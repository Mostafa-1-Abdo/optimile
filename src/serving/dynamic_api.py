"""Local-only dynamic dispatch session API; bounded volatile memory, no cloud sync."""
from __future__ import annotations

from datetime import datetime, timezone
import os
import secrets
from threading import RLock
from time import monotonic
from typing import Any, Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

from src.simulation import dynamic, traffic


class StartRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    seed: dict[str, Any]


class NewStop(BaseModel):
    model_config = ConfigDict(extra="forbid")
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    packages: int = Field(ge=1, le=1000)
    volume_cm3: float = Field(gt=0, le=100_000_000)
    max_pkg_volume_cm3: float = Field(gt=0, le=100_000_000)
    tw_start_h: float | None = Field(None, ge=-24, le=48)
    tw_end_h: float | None = Field(None, ge=-24, le=48)


class EventRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: int = Field(ge=0)
    kind: Literal["complete", "cancel", "add", "traffic_sim", "traffic_clear", "traffic_live"]
    vehicle: str | None = Field(None, max_length=30)
    stop_id: str | None = Field(None, max_length=100)
    stop: NewStop | None = None
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    radius_m: float | None = Field(None, ge=100, le=1500)
    multiplier: float | None = Field(None, gt=1, le=5)


def register_dynamic_routes(app, artifact_dir, load_graph):
    sessions = {}
    lock = RLock()
    ttl = 7200
    # Explicit provider use only; independent of any web visitor. Hard
    # process-local request ceiling far below the advertised free allowance.
    # Restart resets this counter; the provider's free account cap remains
    # the ultimate spending safeguard. Never configure a paid API key.
    last_live = -1e9
    quota_month = ""
    live_requests = 0

    def live_available():
        return bool(os.environ.get("OPTIMILE_TOMTOM_KEY", "").strip())

    def cleanup():
        now = monotonic()
        for key in list(sessions):
            if now - sessions[key]["touched"] > ttl or now - sessions[key]["created"] > 4 * 3600:
                sessions.pop(key)

    def get_session(session_id):
        cleanup()
        item = sessions.get(session_id)
        if item is None:
            raise HTTPException(404, "Dispatch session expired or the server restarted. Start a new simulation.")
        item["touched"] = monotonic()
        return item

    def response(session_id, item):
        return {**item["result"], "session_id": session_id, "live_available": live_available()}

    @app.post("/api/v2/dynamic/start")
    def start_dispatch(payload: StartRequest):
        with lock:
            cleanup()
            try:
                state = dynamic.start(payload.seed)
                result = dynamic.plan(state, load_graph(), artifact_dir())
            except (ValueError, KeyError, TypeError, OSError, RuntimeError) as exc:
                raise HTTPException(422, str(exc)) from exc
            if len(sessions) >= 12:
                raise HTTPException(429, "Too many active local dispatches. End one before starting another.")
            sid = secrets.token_urlsafe(24)
            item = {"state": state, "result": result, "touched": monotonic(), "created": monotonic()}
            sessions[sid] = item
            return response(sid, item)

    @app.post("/api/v2/dynamic/{session_id}/event")
    def dispatch_event(session_id: str, payload: EventRequest):
        nonlocal last_live, quota_month, live_requests
        with lock:
            item = get_session(session_id)
            if payload.revision != item["state"]["revision"]:
                raise HTTPException(409, "Dispatch has a newer update. Refresh its current state.")
            try:
                event = payload.model_dump(exclude_none=True)
                live = None
                if payload.kind == "traffic_live":
                    if not live_available():
                        raise ValueError("Set OPTIMILE_TOMTOM_KEY on the local server to use live traffic.")
                    month = datetime.now(timezone.utc).strftime("%Y-%m")
                    if month != quota_month:
                        quota_month, live_requests = month, 0
                    if monotonic() - last_live < 60:
                        raise HTTPException(429, "Wait a minute before refreshing the live snapshot.")
                    if live_requests + traffic.SAMPLE_BUDGET > 960:
                        raise HTTPException(429, "Local free-pilot traffic request limit reached this month.")
                    last_live = monotonic()
                    live_requests += traffic.SAMPLE_BUDGET
                    live = traffic.fetch_tomtom(load_graph())
                state, result = dynamic.apply(item["state"], item["result"], event, load_graph(), artifact_dir(), live)
            except (ValueError, KeyError, TypeError, OSError, RuntimeError) as exc:
                # A rejected event must not silently lose orders or mutate the prior plan.
                raise HTTPException(422, str(exc)) from exc
            item.update(state=state, result=result)
            return response(session_id, item)

    @app.get("/api/v2/dynamic/{session_id}")
    def current_dispatch(session_id: str):
        with lock:
            return response(session_id, get_session(session_id))

    @app.delete("/api/v2/dynamic/{session_id}")
    def end_dispatch(session_id: str):
        with lock:
            sessions.pop(session_id, None)
            return {"ended": True}
