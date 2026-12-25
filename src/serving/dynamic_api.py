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
    kind: Literal["complete", "cancel", "add", "traffic_sim", "traffic_clear", "traffic_live",
                  "traffic_auto_on", "traffic_auto_off", "traffic_auto_tick"]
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
    refresh_interval = 600  # seconds, server-enforced; UI sends a local tick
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
        return {**item["result"], "session_id": session_id, "live_available": live_available(),
                "auto_live": item["auto_live"],
                "next_refresh_seconds": max(0, round(item["next_auto_at"] - monotonic())) if item["auto_live"] else None,
                "auto_error": item.get("auto_error")}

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
            item = {"state": state, "result": result, "touched": monotonic(), "created": monotonic(),
                    "auto_live": False, "next_auto_at": 0., "auto_error": None}
            sessions[sid] = item
            return response(sid, item)

    @app.post("/api/v2/dynamic/{session_id}/event")
    def dispatch_event(session_id: str, payload: EventRequest):
        nonlocal last_live, quota_month, live_requests
        with lock:
            item = get_session(session_id)
            if payload.revision != item["state"]["revision"]:
                raise HTTPException(409, "Dispatch has a newer update. Refresh its current state.")
            requested = payload.kind
            auto_tick = requested == "traffic_auto_tick"
            if auto_tick and (not item["auto_live"]
                              or item["result"]["metrics"]["pending"] == 0
                              or monotonic() < item["next_auto_at"]):
                # No traffic provider request, no replan, no revision change.
                return response(session_id, item)
            if requested == "traffic_auto_on" and item["auto_live"]:
                return response(session_id, item)
            try:
                event = payload.model_dump(exclude_none=True)
                if requested in ("traffic_auto_on", "traffic_auto_tick"):
                    event["kind"] = "traffic_live"
                elif requested == "traffic_auto_off":
                    event["kind"] = "traffic_clear"
                live = None
                if event["kind"] == "traffic_live":
                    if not live_available():
                        raise ValueError("Set OPTIMILE_TOMTOM_KEY on the local server to use live traffic.")
                    if item["result"]["metrics"]["pending"] == 0:
                        raise ValueError("No deliveries remaining; live traffic is not needed.")
                    month = datetime.now(timezone.utc).strftime("%Y-%m")
                    if month != quota_month:
                        quota_month, live_requests = month, 0
                    if monotonic() - last_live < 60:
                        if auto_tick:
                            item["next_auto_at"] = last_live + 60
                            return response(session_id, item)
                        raise HTTPException(429, "Wait a minute before refreshing the live snapshot.")
                    if live_requests + traffic.SAMPLE_BUDGET > 960:
                        # Stop the automatic loop at the deliberately conservative local cap.
                        item["auto_live"] = False
                        item["auto_error"] = "Local free-pilot traffic request limit reached this month."
                        raise HTTPException(429, item["auto_error"])
                    last_live = monotonic()
                    live_requests += traffic.SAMPLE_BUDGET
                    if item["auto_live"]:
                        # On a failed fetch, never retry every client tick.
                        item["next_auto_at"] = monotonic() + refresh_interval
                    live = traffic.fetch_tomtom(load_graph())
                state, result = dynamic.apply(item["state"], item["result"], event, load_graph(), artifact_dir(), live)
            except (ValueError, KeyError, TypeError, OSError, RuntimeError) as exc:
                # A rejected event must not silently lose orders or mutate the prior plan.
                if auto_tick:
                    item["auto_error"] = str(exc)
                    item["next_auto_at"] = monotonic() + refresh_interval
                raise HTTPException(422, str(exc)) from exc
            item.update(state=state, result=result)
            if requested == "traffic_auto_on":
                item["auto_live"] = True
            if event["kind"] in ("traffic_sim", "traffic_clear"):
                item["auto_live"] = False
            if event["kind"] == "traffic_live" and item["auto_live"]:
                item["next_auto_at"] = monotonic() + refresh_interval
            if event["kind"] in ("traffic_live", "traffic_sim", "traffic_clear"):
                item["auto_error"] = None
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
