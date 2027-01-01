"""Session-scoped driver access and opt-in foreground fleet tracking.

This is a bounded, online simulation pilot, not user-account authentication.
The existing dispatch session ID is the dispatcher's bearer capability.
Driver capabilities are separate, revocable, and never included in checkpoints.
Only the latest shared position is retained in process memory.
"""
from __future__ import annotations

import hashlib
import math
import os
import secrets
from dataclasses import dataclass
from time import monotonic
from typing import Literal

from fastapi import Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

from src.simulation import dynamic


POSITION_TTL = 60.0
MIN_POSITION_INTERVAL = 3.0
DRIVER_TOKEN_TTL = 4 * 3600


class DriverInvite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vehicle: str = Field(min_length=1, max_length=30)


class DriverSharing(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: Literal["off", "simulation", "gps"]


class DriverFix(BaseModel):
    model_config = ConfigDict(extra="forbid")
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    accuracy_m: float = Field(ge=0, le=100, allow_inf_nan=False)
    fix_age_seconds: float = Field(ge=0, le=15, allow_inf_nan=False)


class DriverReplan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: int = Field(ge=0)
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    accuracy_m: float = Field(ge=0, le=50, allow_inf_nan=False)
    fix_age_seconds: float = Field(ge=0, le=15, allow_inf_nan=False)
    elapsed_seconds: float = Field(ge=0, le=14400, allow_inf_nan=False)


class DriverComplete(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: int = Field(ge=0)
    stop_id: str = Field(min_length=1, max_length=100)


@dataclass
class DriverLink:
    digest: str
    issued: float
    last_seen: float | None = None
    mode: str = "off"
    point: dict | None = None
    updated: float | None = None
    simulation_index: int = -1
    last_replan: float | None = None

    def clear(self):
        self.mode = "off"
        self.point = None
        self.updated = None
        self.simulation_index = -1

    def forget_stale(self, now):
        if self.updated is not None and now - self.updated > POSITION_TTL:
            self.clear()


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def _links(item):
    # Private, volatile state: CheckpointCodec serializes only state/result/auto_live.
    return item.setdefault("driver_links", {})


def _gps_allowed():
    return (os.environ.get("OPTIMILE_FLEET_GPS_SHARING", "").strip() == "1"
            and os.environ.get("OPTIMILE_PUBLIC_DEMO", "").strip() != "1")


def _replan_allowed():
    # A public demo is not a place to submit real driver coordinates.
    return os.environ.get("OPTIMILE_PUBLIC_DEMO", "").strip() != "1"


def _card(item, vehicle):
    card = next((v for v in item["result"]["fleet"] if v["vehicle"] == vehicle), None)
    if card is None:
        raise HTTPException(404, "Vehicle is not part of this dispatch.")
    return card


def _route_geometry(item, vehicle):
    return next((p for p in (item["result"].get("map") or {}).get("paths", [])
                 if p["vehicle"] == vehicle), {})


def _path(item, vehicle):
    return _route_geometry(item, vehicle).get("path", [])


def _position(link, now):
    link.forget_stale(now)
    if link.point is None:
        return None
    return {**link.point, "age_seconds": max(0, round(now-link.updated, 1))}


def _driver_view(item, vehicle, link, now):
    """Allowlist selected vehicle fields only; never expose owner session ID."""
    card = _card(item, vehicle)
    row_keys = ("stop_id", "order", "packages", "arrival_seconds",
                "departure_seconds", "drive_seconds", "service_seconds", "wait_seconds", "has_time_window",
                "window_status", "tw_start_h", "tw_end_h")
    stops = {p["id"]: p for p in item["result"]["stops"]}
    schedule = []
    for row in card["schedule"]:
        point = stops.get(row["stop_id"], {})
        schedule.append({**{k: row[k] for k in row_keys if k in row},
                         "lat": point.get("lat"), "lng": point.get("lng")})
    origin = next((p for p in item["result"]["stops"]
                   if p.get("vehicle_origin") and p.get("vehicle") == vehicle), None)
    position = _position(link, now)
    geometry = _route_geometry(item, vehicle)
    metrics = {
        "remaining_duration_seconds": max(0.0, card["finish_seconds"] - card["ready_seconds"]),
        "remaining_drive_seconds": card["drive_seconds"],
        "remaining_service_seconds": sum(row["service_seconds"] for row in card["schedule"]),
    }
    return {"vehicle": vehicle, "color": card["color"], "revision": item["result"]["revision"],
            "pending": card["pending"], "completed": card["completed"],
            "finish_seconds": card["finish_seconds"], "ready_seconds": card["ready_seconds"], "metrics": metrics,
            "departure_time": item["result"]["departure_time"],
            "schedule": schedule, "path": geometry.get("path", []),
            "stop_path_indices": geometry.get("stop_path_indices", []),
            "origin": {"lat": origin["lat"], "lng": origin["lng"]} if origin else None,
            "gps_allowed": _gps_allowed(), "replan_allowed": _replan_allowed(), "sharing_mode": link.mode,
            "position": position, "sharing_timeout_seconds": int(POSITION_TTL)}


def _driver_token(authorization):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Open a valid driver link.")
    token = authorization[7:]
    if not 40 <= len(token) <= 64 or not token.isascii() or not all(
        ch.isalnum() or ch in "-_" for ch in token
    ):
        raise HTTPException(401, "Open a valid driver link.")
    return _digest(token)


def register_fleet_routes(app, sessions, cleanup, get_session, lock, artifact_dir, load_graph):
    """Register driver endpoints over the existing, locked dispatch lifecycle."""
    def no_store(response):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
        response.headers["Referrer-Policy"] = "no-referrer"

    def resolve(authorization):
        wanted = _driver_token(authorization)
        cleanup()
        now = monotonic()
        for sid, item in sessions.items():
            for vehicle, link in _links(item).items():
                if secrets.compare_digest(link.digest, wanted):
                    if now - link.issued >= DRIVER_TOKEN_TTL:
                        break
                    item = get_session(sid)
                    link.last_seen = now
                    link.forget_stale(now)
                    return item, vehicle, link, now
        raise HTTPException(401, "Driver link expired or was revoked. Ask dispatch for a new link.")

    def require_interval(link, now):
        if link.updated is not None and now - link.updated < MIN_POSITION_INTERVAL:
            raise HTTPException(429, "Wait before sending another position.")

    @app.post("/api/v2/dynamic/{session_id}/drivers/invite")
    def invite(session_id: str, payload: DriverInvite, response: Response):
        with lock:
            no_store(response)
            item = get_session(session_id)
            card = _card(item, payload.vehicle)
            if not card["pending"]:
                raise HTTPException(409, "This vehicle has no remaining deliveries.")
            token = secrets.token_urlsafe(32)
            _links(item)[payload.vehicle] = DriverLink(_digest(token), monotonic())
            return {"vehicle": payload.vehicle, "token": token}

    @app.delete("/api/v2/dynamic/{session_id}/drivers/{vehicle}")
    def revoke(session_id: str, vehicle: str, response: Response):
        with lock:
            no_store(response)
            item = get_session(session_id)
            _card(item, vehicle)
            _links(item).pop(vehicle, None)
            return {"revoked": True}

    @app.get("/api/v2/dynamic/{session_id}/drivers")
    def fleet_status(session_id: str, response: Response):
        with lock:
            no_store(response)
            item = get_session(session_id)
            now = monotonic()
            vehicles = []
            for card in item["result"]["fleet"]:
                vehicle = card["vehicle"]
                link = _links(item).get(vehicle)
                if link and now - link.issued >= DRIVER_TOKEN_TTL:
                    _links(item).pop(vehicle, None)
                    link = None
                if link and not card["pending"]:
                    link.clear()
                position = _position(link, now) if link else None
                online = bool(link and link.last_seen is not None and now-link.last_seen <= POSITION_TTL)
                vehicles.append({"vehicle": vehicle, "color": card["color"],
                                 "pending": card["pending"], "completed": card["completed"],
                                 "invited": link is not None, "online": online,
                                 "sharing_mode": link.mode if link else "off",
                                 "position": position})
            return {"revision": item["result"]["revision"], "vehicles": vehicles,
                    "gps_allowed": _gps_allowed()}

    @app.get("/api/v2/driver")
    def driver_status(response: Response, authorization: str | None = Header(None)):
        with lock:
            no_store(response)
            item, vehicle, link, now = resolve(authorization)
            return _driver_view(item, vehicle, link, now)

    @app.post("/api/v2/driver/sharing")
    def sharing(payload: DriverSharing, response: Response, authorization: str | None = Header(None)):
        with lock:
            no_store(response)
            item, vehicle, link, now = resolve(authorization)
            if payload.mode == "gps" and not _gps_allowed():
                raise HTTPException(403, "Real-location sharing is disabled. Use the fictional demo instead.")
            if payload.mode != "off" and not _card(item, vehicle)["pending"]:
                raise HTTPException(409, "This vehicle has no remaining deliveries.")
            link.clear()
            link.mode = payload.mode
            return _driver_view(item, vehicle, link, now)

    @app.post("/api/v2/driver/position")
    def position(payload: DriverFix, response: Response, authorization: str | None = Header(None)):
        with lock:
            no_store(response)
            item, vehicle, link, now = resolve(authorization)
            if not _gps_allowed() or link.mode != "gps":
                raise HTTPException(403, "Start sharing GPS explicitly on the driver device.")
            if not _card(item, vehicle)["pending"]:
                link.clear()
                raise HTTPException(409, "All deliveries have been completed.")
            if not dynamic.in_area(payload.lat, payload.lng):
                # Never retain or relay positions outside the supported pilot.
                link.point = None
                link.updated = None
                raise HTTPException(422, "GPS position must be inside the supported Cairo area.")
            require_interval(link, now)
            link.point = {"lat": round(payload.lat, 5), "lng": round(payload.lng, 5),
                          "accuracy_m": round(payload.accuracy_m), "source": "gps"}
            link.updated = now
            return _driver_view(item, vehicle, link, now)

    @app.post("/api/v2/driver/simulate-position")
    def simulate(response: Response, authorization: str | None = Header(None)):
        with lock:
            no_store(response)
            item, vehicle, link, now = resolve(authorization)
            if link.mode != "simulation":
                raise HTTPException(403, "Start the fictional tracking simulation first.")
            route = _path(item, vehicle)
            if not route or not _card(item, vehicle)["pending"]:
                link.clear()
                raise HTTPException(409, "No remaining route.")
            require_interval(link, now)
            step = max(1, math.ceil(len(route)/20))
            link.simulation_index = 0 if link.simulation_index < 0 else min(len(route)-1, link.simulation_index+step)
            lng, lat = route[link.simulation_index]
            link.point = {"lat": float(lat), "lng": float(lng),
                          "accuracy_m": None, "source": "simulation"}
            link.updated = now
            return _driver_view(item, vehicle, link, now)

    @app.post("/api/v2/driver/replan")
    def driver_replan(payload: DriverReplan, response: Response, authorization: str | None = Header(None)):
        with lock:
            no_store(response)
            item, vehicle, link, now = resolve(authorization)
            if not _replan_allowed():
                raise HTTPException(403, "GPS replanning is available only in local or private dispatches.")
            if payload.revision != item["state"]["revision"]:
                raise HTTPException(409, "Dispatch changed. Refresh before replanning.")
            if not _card(item, vehicle)["pending"]:
                raise HTTPException(409, "No remaining route.")
            if link.last_replan is not None and now-link.last_replan < 15:
                raise HTTPException(429, "Wait before replanning again.")
            fix = payload.model_dump(exclude={"revision"})
            event = {"kind":"gps_replan","vehicle":vehicle,"gps_origin":{**fix,"vehicle":vehicle}}
            try:
                state, result = dynamic.apply(item["state"], item["result"], event, load_graph(), artifact_dir())
                before = {v["vehicle"]:v for v in item["result"]["fleet"] if v["vehicle"]!=vehicle}
                after = {v["vehicle"]:v for v in result["fleet"] if v["vehicle"]!=vehicle}
                if before != after:
                    raise ValueError("Ask dispatch to refresh traffic before replanning this vehicle.")
            except (ValueError, KeyError, TypeError, OSError, RuntimeError) as exc:
                raise HTTPException(422, str(exc)) from exc
            item.update(state=state, result=result)
            item.pop("checkpoint_revision", None)
            link.last_replan = now
            link.simulation_index = -1
            if link.mode=="simulation":
                link.point = None
                link.updated = None
            # The replan updates the selected checkpoint, not the fleet-sharing
            # position. Real location sharing requires separate driver consent.
            return _driver_view(item, vehicle, link, now)

    @app.post("/api/v2/driver/complete")
    def complete(payload: DriverComplete, response: Response, authorization: str | None = Header(None)):
        with lock:
            no_store(response)
            item, vehicle, link, now = resolve(authorization)
            if payload.revision != item["state"]["revision"]:
                raise HTTPException(409, "Dispatch changed. Refresh the next stop before completing it.")
            card = _card(item, vehicle)
            if not card["schedule"] or payload.stop_id != card["schedule"][0]["stop_id"]:
                raise HTTPException(409, "Only your own current next stop can be completed.")
            try:
                state, result = dynamic.apply(item["state"], item["result"],
                    {"kind": "complete", "vehicle": vehicle, "stop_id": payload.stop_id}, None, artifact_dir())
            except (ValueError, KeyError, TypeError, OSError, RuntimeError) as exc:
                raise HTTPException(422, str(exc)) from exc
            item.update(state=state, result=result)
            item.pop("checkpoint_revision", None)
            link.simulation_index = -1
            if not _card(item, vehicle)["pending"]:
                link.clear()
            elif link.mode == "simulation":
                # Next simulated fix follows the newly shortened route.
                link.point = None
                link.updated = None
            return _driver_view(item, vehicle, link, now)
