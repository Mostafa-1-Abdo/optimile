"""Explicit bridge to the historical US travel-time artifacts.

This does not certify transfer to a different geography or train a new model.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np

from .depots import DEPOT_COORDS
from .schema import RouteManifest, TravelMatrix


def predict_v1_matrix(manifest: RouteManifest, artifacts_dir: str | Path) -> TravelMatrix:
    """Predict a historical Amazon-US matrix with the original Tier 1 model.

    Use an explicit trusted artifact root. New depots remain external-matrix
    only until their supervised models and fitted category schemas are available.
    """
    if manifest.source_kind != "amazon" or manifest.depot.region != "US" or manifest.depot.code not in DEPOT_COORDS:
        raise ValueError("V1 travel model supports only the original Amazon-US depot vocabulary; supply an external matrix for other regions.")
    from src.inference.tier1_inference import predict_matrix_from_artifacts

    # Keep the V1 feature contract unchanged. Service labels, driver order and
    # reference matrix are absent from the travel model input.
    route = {
        "n": len(manifest.node_ids), "station": manifest.depot.code,
        "lat": np.array([manifest.depot.lat, *(s.lat for s in manifest.stops)], dtype=np.float64),
        "lng": np.array([manifest.depot.lng, *(s.lng for s in manifest.stops)], dtype=np.float64),
        "zone_raw": ["", *(s.zone_id or "" for s in manifest.stops)],
    }
    matrix = predict_matrix_from_artifacts(route, artifacts_dir)
    return TravelMatrix(manifest.node_ids, matrix, "model_prediction", "OptiMile V1 LightGBM travel model")
