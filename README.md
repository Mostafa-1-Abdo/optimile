<div align="center">
  <img src="assets/logo.gif" alt="OptiMile" width="380" />

  # OptiMile

  **Hybrid ML to RL Last Mile Routing System**

  Predict travel and service durations, optimize the delivery sequence, and turn a manifest into an actionable route plan.

  [![Live demo](https://img.shields.io/badge/Live%20Demo-Streamlit-FF4B4B?style=flat-square&logo=streamlit&logoColor=white)](https://optimile.streamlit.app)
  [![CI](https://github.com/Mostafa-1-Abdo/optimile/actions/workflows/ci.yml/badge.svg)](https://github.com/Mostafa-1-Abdo/optimile/actions/workflows/ci.yml)
  [![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white)](#quickstart)
  [![FastAPI](https://img.shields.io/badge/API-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)](#api-reference)
  [![License MIT](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)

  [Live demo](https://optimile.streamlit.app) · [Quickstart](#quickstart) · [Benchmarks](#verified-benchmarks) · [Roadmap](#roadmap)
</div>

## V2 · Egyptian road-grounded simulation pilot

The V2 development branch adds a separate Cairo synthetic experiment, local dispatch web dashboard, CSV input, multi-vehicle routing, hard time windows, and a static OpenStreetMap road map. The V1 original and live deployment remain unchanged.

**[Start OptiMile V2 locally →](docs/v2-simulation.md)** · Use the separately distributed trusted V2 bundle.

The selected pilot strategy uses LinearSVR, Lasso and OR-Tools. The navigation, model and routing evidence below this section describes the original V1 project; V2's experiments are separately recorded in the bundle. V2 is a synthetic pilot, not validated Egyptian company operations.

## Overview

OptiMile is a route-intelligence research system for single-vehicle last-mile delivery. Distance alone is not a reliable measure of travel duration, and choosing a good sequence becomes difficult as the number of stops grows. OptiMile combines supervised learning, reinforcement learning and asymmetric local search to produce an ordered delivery itinerary.

| Input | Output |
| --- | --- |
| Depot, delivery-stop coordinates, package features, optional zones and time windows | Optimized open-route stop order, estimated driving and planned service durations, per-stop ETA/ETD, baseline comparisons and an interactive map |

The original research objective is to optimize the sequence using supplied travel-time matrices. The extended three-tier product additionally predicts these matrices and planned service durations from manifest features.

**Scope:** one known depot, one vehicle, an open route (depot to final stop), no guaranteed time-window feasibility, and no live-traffic feed.

## Architecture

```mermaid
flowchart TD
    M["CSV manifest / manual stop input"] --> UI["Streamlit dashboard"]
    J["JSON request"] --> API["FastAPI"]
    UI --> P["Serving predictor: validation and artifact loading"]
    API --> P
    P --> T1["Tier 1 · LightGBM<br/>Pairwise travel-time prediction"]
    P --> T2["Tier 2 · CatBoost<br/>Planned service-time prediction"]
    T1 -->|"Directed N × N travel-time matrix"| T3["Tier 3 · Pointer Actor-Critic<br/>BC → Masked PPO → Best-of-K<br/>2-opt / Or-opt"]
    T3 -->|"Optimized stop sequence"| S["Schedule and route metrics"]
    T1 -->|"Travel costs"| S
    T2 -->|"Per-stop duration vector"| S
    S --> O["Route plan · drive/service estimates · ETA/ETD"]
```

| Tier | Model / method | Output |
| --- | --- | --- |
| **1 · Travel time** | LightGBM (33 features) | Directed pairwise travel-time matrix, seconds |
| **2 · Planned service time** | CatBoost (28 features) | Estimated planned service duration per stop, seconds |
| **3 · Routing** | Pointer Actor-Critic, behavior cloning, masked PPO, Best-of-K and asymmetric 2-opt/Or-opt | Open-route sequence beginning at the depot |

**Zero Service-Time Leakage:** Tier 2 is a logically independent branch for scheduling; its output is never passed into Tier 3. The optimizer uses the Tier 1 travel-time matrix and routing features. For a fixed set of stops and a static service-time vector, adding those durations to the driving time does not change the driving-time-minimizing ordering. The current inference code runs the tiers sequentially; the diagram describes data dependencies, not concurrent execution.

Time-window features are used as inputs, not enforced as hard constraints.

## Verified Benchmarks

The following are the recorded V1 experimental results, not new measurements from the current deployment.

**Dataset:** Amazon Last Mile Routing Research Challenge (ALMRRC) 2021 · 9,184 routes across five US cities · 6,112 model-build routes and 3,072 challenge-evaluation routes. JSON was converted into Parquet; supervised preparation uses a route-level 70/15/15 split with seed 42. The Tier 3 standalone benchmark and the smaller cascading experiment are separate evaluations.

### Supervised models

| Model | Validation MAE | Test MAE | Test R² |
| --- | ---: | ---: | ---: |
| Tier 1 · LightGBM | 45.2112 s | 45.2573 s | 0.9468 |
| Tier 2 · CatBoost | 49.0524 s | 49.1665 s | 0.2960 |

Tier 2 learns the **planned service-time** label from Amazon package information; observed door-to-door dwell duration is not available as a measured target.

### Standalone routing — true matrices, 407 hold-out routes

| Strategy | Mean driving time |
| --- | ---: |
| Nearest Neighbor | 9.3758 h |
| Human driver order | 2.6962 h |
| Behavior-cloned Pointer policy | 2.7952 h |
| PPO Best-of-K | 2.8047 h |
| NN + 2-opt / Or-opt | 2.4651 h |
| **PPO Best-of-K + 2-opt / Or-opt** | **2.3825 h** |

**11.63% less driving time vs. driver order; 74.59% vs. Nearest Neighbor.** These are benchmark results on supplied true matrices, not measured live fleet savings.

### End-to-end cascading check — predicted matrices, 10 test routes

| Measurement | Mean |
| --- | ---: |
| Tier 3 with true matrices | 2.1901 h |
| Tier 1 → Tier 3 with predicted matrices | 2.6588 h |
| Driver order | 2.5067 h |
| **Mean per-route cascading gap** | **+22.18%** |

The separate 10-route check measures how routing quality changes when Tier 3 uses predicted rather than supplied matrices. It is not the 407-route standalone test and should not be combined with it. The gap motivates improving travel-cost learning and re-evaluating the integrated system on a broader held-out population.

## Route Intelligence Dashboard

[Open the live demo](https://optimile.streamlit.app).

- Import a CSV manifest or enter stops manually; choose a supported depot and departure time.
- Optimize the sequence and display estimated driving, service and total duration.
- Compare estimated driving time against input order and Nearest Neighbor.
- Inspect the interactive pydeck route map (including fullscreen and stop focus) and export the itinerary.

The public Streamlit deployment runs the predictor directly in-process. The separate FastAPI backend and Docker image are available for local or dedicated-host serving; the API is **not** a separately deployed public endpoint. The existing demo should be smoke-tested before changing its repository binding.

## Quickstart

### 1. Install the application

Python 3.12 is recommended; the Docker image uses 3.12. Use the pinned serving libraries with compatible model artifacts.

```bash
git clone https://github.com/Mostafa-1-Abdo/optimile.git
cd optimile
python -m venv .venv
# Windows Git Bash:
source .venv/Scripts/activate
# macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
```

### 2. Obtain model artifacts

The Git repository intentionally excludes the trained models, history tables and full datasets. A small evaluation-route manifest is included for demonstration. Populate `workspace/artifacts/tier1`, `tier2` and `tier3` with the eight required files, or configure access to a trusted Hugging Face model repository. See the [reproducibility and artifacts guide](docs/reproducibility.md#serving-artifacts) for the exact filenames and environment variables.

### 3. Launch the dashboard

```bash
python -m streamlit run src/serving/dashboard.py
```

Open http://localhost:8501 and upload [`examples/sample_eval_route.csv`](examples/sample_eval_route.csv) to run a realistic **162-stop manifest from the DLA7 depot**, exported from the Amazon challenge evaluation data. The departure field is prefilled with 15:45; the CSV is a reformatted subset with package-level data aggregated per stop. Its time-window bounds are placeholder zeros, not usable delivery deadlines. The file is intended for a functional inference demonstration, not an independent accuracy benchmark. Its input order is the manifest order, not necessarily the human driver's actual sequence.

Required CSV columns: `stop_id`, `lat`, `lng`, `packages`, `volume_cm3`, `max_pkg_volume_cm3`. Optional: `station_code`, `departure_time`, `zone_id`, `has_time_window`, `tw_start_h`, `tw_end_h`.

### 4. Run the API (optional)

```bash
python -m uvicorn src.serving.app:app --host 127.0.0.1 --port 8000
```

- Health: http://127.0.0.1:8000/health
- Swagger UI: http://127.0.0.1:8000/docs

Or build a CPU-serving container, with local artifacts mounted read-only:

```bash
docker build -t optimile:local .
# From the repository root (macOS/Linux); see the guide for Windows/remote artifacts.
docker run --rm -p 8000:8000 -v "$(pwd)/workspace/artifacts:/app/workspace/artifacts:ro" optimile:local
```

See [data preparation, training, Docker and evaluation](docs/reproducibility.md) for the full offline workflow.

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/health` | Checks presence of serving artifacts; not a model-accuracy or warmup guarantee |
| GET | `/stations` | Lists supported US depot stations |
| GET | `/routes` | Lists routes in the optional local route cache |
| POST | `/predict/route` | Optimizes custom stops; one supported depot, 1–250 delivery stops |
| POST | `/predict/by-id` | Optimizes a route from the optional cache |
| GET | `/metrics/e2e` | Returns the saved offline evaluation report, if present |

<details>
<summary>Sample request — POST /predict/route</summary>

```json
{
  "station": "DLA3",
  "stops": [
    {"stop_id": "S1", "lat": 34.015, "lng": -118.130, "packages": 2, "volume_cm3": 8000, "max_pkg_volume_cm3": 5000, "zone_id": "A-1.2B"},
    {"stop_id": "S2", "lat": 34.022, "lng": -118.155, "packages": 1, "volume_cm3": 3000, "max_pkg_volume_cm3": 3000, "zone_id": "A-1.2C"},
    {"stop_id": "S3", "lat": 34.009, "lng": -118.120, "packages": 4, "volume_cm3": 15000, "max_pkg_volume_cm3": 6000, "zone_id": "B-2.1A"},
    {"stop_id": "S4", "lat": 34.030, "lng": -118.140, "packages": 1, "volume_cm3": 2500, "max_pkg_volume_cm3": 2500, "zone_id": "B-2.1A"}
  ],
  "seed": 42
}
```
</details>

## V2 localization research (in development)

Use the [V2 quickstart](docs/v2-quickstart.md) to run the new workflow without model artifacts.

The experimental [localization foundation](docs/localization.md) adds a portable route/depot/matrix contract, CSV and Amazon adapters, data readiness audits, staged travel/service labels, independent matrix-based benchmarks, and a local-only research API. It can compare alternative matrices on the same routes without loading the supervised models. PPO and OR-Tools are optional explicit benchmark strategies. **No Egyptian model or dataset results are claimed.** See the [Egyptian data intake and evaluation plan](docs/egypt-data-intake.md) and the stable [V1 tag](https://github.com/Mostafa-1-Abdo/optimile/tree/v1.0.0).

## Project Structure

```text
optimile/
├── .github/workflows/        # CI: unit tests, dependency and Docker smoke checks
├── assets/                   # Project branding
├── data/                     # Raw & processed datasets (ignored)
├── docs/                     # Reproducibility and artifact setup
├── examples/                 # 162-stop evaluation-route CSV manifest
├── notebooks/
│   ├── tier1/                # Linear and tree-based travel-time experiments
│   ├── tier2/                # Planned service-time experiments
│   └── tier3/                # Behavior cloning, PPO and local search
├── scripts/                  # Evaluation-route CSV export
├── src/
│   ├── prepare_data.py       # Route-level split and Parquet preparation
│   ├── verify_data.py        # Dataset validation
│   ├── inference/            # Feature engineering, three tiers, integration
│   ├── localization/         # Portable data contract, adapters, audits and staging
│   ├── routing/              # Matrix baselines and research evaluation
│   ├── pipeline/             # Configuration, paths, evaluation, MLflow
│   └── serving/              # FastAPI, Streamlit and shared predictor
├── tests/                    # Artifact-free regression and smoke tests
├── workspace/                # Model artifacts, reports and MLflow (ignored)
├── .env.example
├── .dockerignore
├── .gitignore
├── Dockerfile
├── LICENSE
├── README.md
├── requirements-benchmark.txt # Lightweight V2 research stack
├── requirements-serving.txt  # API/runtime
├── requirements-training.txt # Additional offline training dependencies
└── requirements.txt          # Dashboard + API/runtime
```

## Testing

```bash
python -m compileall -q src scripts tests
python -m unittest discover -s tests -v
```

Tests exercise path resolution, reporting, service-time isolation and routing invariants without downloading or loading model artifacts. CI also builds the API Docker image and checks that health reports missing artifacts when started without models. Real-route benchmarks require the corresponding trained artifacts and evaluation datasets.

## Limitations

- V1 is based on historical US delivery data and fixed supported US depot coordinates; it has not been validated for Egypt.
- No live traffic, fleet assignment, capacity-constrained multi-vehicle routing or hard time-window guarantees.
- Planned service duration is an estimated label, not a directly observed dwell time. ETAs are planning estimates.
- The live-demo comparison uses the predicted matrix; it does not establish real-world driving-time savings.
- An independently hosted multi-model backend needs suitable memory and operational monitoring.

## Roadmap

| Phase | Focus |
| --- | --- |
| V1 baseline | Reproducible setup, documented experiments, tests and stable deployment |
| V2 localization | Identify or acquire representative Egyptian delivery data; build calibrated simulations where real data is unavailable; benchmark V1 transfer and retrain on local evidence |
| Routing quality | Reduce cascading error; compare against strong classical baselines on larger test sets |
| Operational extensions | Dynamic re-routing, traffic-aware inputs, multi-vehicle assignment and time-window constraints |

## Attribution & License

OptiMile originated as the DEPI Round 5 machine-learning graduation project. This repository is the independent continuation of that work. Project code: [MIT License](LICENSE).

**Research data and example manifest:** [2021 Amazon Last Mile Routing Research Challenge Dataset](https://registry.opendata.aws/amazon-last-mile-challenges/), copyright Amazon.com, Inc. or its affiliates. The dataset is licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). The bundled `examples/sample_eval_route.csv` is an adapted subset (CSV conversion with stop-level package aggregates and placeholder time-window bounds) distributed under the source dataset's terms for noncommercial research and demonstration. It is not covered by the project's MIT license. The source dataset uses obfuscated locations and regenerated identifiers. No Amazon endorsement is implied.
