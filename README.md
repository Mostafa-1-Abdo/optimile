<div align="center">
  <img src="assets/logo.gif" alt="OptiMile" width="380" />

  # OptiMile

  **Intelligent Last-Mile Routing & Fleet Dispatch**

  Plan, optimize and adapt delivery routes across multiple vehicles using learned travel and service-time estimates, road-network routing and operational constraints.

  [![Live demo](https://img.shields.io/badge/Live%20Demo-Railway-131415?style=flat-square&logo=railway&logoColor=white)](https://optimile-v2-production.up.railway.app/)
  [![CI](https://github.com/Mostafa-1-Abdo/optimile/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Mostafa-1-Abdo/optimile/actions/workflows/ci.yml)
  [![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white)](docs/v2-simulation.md#start-locally)
  [![FastAPI](https://img.shields.io/badge/API-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)](https://optimile-v2-production.up.railway.app/docs)
  [![License MIT](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)

  [Live demo](https://optimile-v2-production.up.railway.app/) · [Documentation](#documentation) · [Benchmarks](#verified-benchmarks) · [Roadmap](#roadmap) · [V1](https://github.com/Mostafa-1-Abdo/optimile/tree/v1)
</div>

## Overview

OptiMile V2 extends the original single-vehicle research system into a dispatch pilot for Egypt. The system predicts stop-to-stop driving durations and estimated service times, then uses a road-aware optimizer to assign and sequence deliveries while accounting for vehicle capacities and optional hard delivery windows.

| Input | Output |
| --- | --- |
| Depot, delivery coordinates, parcel volumes, departure time, optional delivery windows and vehicle capacities | Ordered routes per vehicle, estimated driving/service/waiting times, arrival and departure schedules, map paths and exportable dispatch plans |

Unlike V1, the dispatch can adapt to changes after planning: new or cancelled orders, sampled live traffic, delivery completions and GPS-origin replanning.

**Scope:** simulated deliveries on a bounded central Cairo road network, built from open geographic data. This is a functional research and product pilot, not a system validated on real Egyptian courier operations.

## Architecture

```mermaid
flowchart TD
    M["Demo manifest / CSV / map input"] --> UI["Web dispatch workspace"]
    UI --> API["FastAPI · validation & dispatch API"]
    API --> D["Normalized manifest & directed Cairo road graph"]
    D --> T1["Tier 1 · LinearSVR<br/>Pairwise travel-time estimation"]
    D --> T2["Tier 2 · Lasso<br/>Service-time estimation"]
    T1 --> C["Directed travel-cost matrix"]
    TR["Optional sampled live traffic"] --> C
    C --> T3["Tier 3 · OR-Tools<br/>Fleet assignment & route optimization"]
    T2 --> T3
    T3 --> S["Route geometry, schedules & diagnostics"]
    C --> S
    T2 --> S
    S --> UI
    UI --> E["Dispatch events · order changes · delivery completion<br/>optional GPS-origin replan"]
    E --> API
    UI --- O["PWA · cached map & offline progress"]
```

| Tier | Model / method | Output |
| --- | --- | --- |
| **1 · Travel time** | LinearSVR (19 features), using directed road-network and time-context features | Predicted pairwise travel-time matrix |
| **2 · Service time** | Lasso regression | Estimated dwell duration per delivery |
| **3 · Routing** | OR-Tools, selected on validation; capacity and time-window solver variants | Single- or multi-vehicle open-route sequence |

Service-time estimates contribute to scheduling and service-start window feasibility; when hard windows are disabled, lateness is reported diagnostically. PPO, Nearest Neighbor and local search remain research alternatives rather than mandatory runtime dependencies. The public product is served by FastAPI with a dedicated HTML/JavaScript interface and Leaflet maps.

## Verified Benchmarks

**Dataset:** 160 chronological simulated delivery routes, 2,982 stops and 4,630 fictional parcels. Road geometry comes from the Geofabrik Egypt OpenStreetMap extract (2026-12-01, ODbL); open public-transport speed data provides contextual calibration, not courier labels. The route-level split is 112 training, 24 validation and 24 test routes (seed 42). Models and routing strategies were selected using validation results only.

The following are recorded experimental results on this synthetic dataset, as reported by the V2 benchmark artifacts.

### Supervised models

| Model | Validation MAE | Test MAE | Test R² |
| --- | ---: | ---: | ---: |
| Tier 1 · LinearSVR | 45.12 s | 48.85 s | 0.9469 |
| Tier 2 · Lasso | 19.70 s | 18.47 s | 0.7628 |

The test MAE for the static-road travel-time baseline is 176.38 s. The targets are simulated travel and service durations, not measured courier times.

### Routing — predicted costs, simulated reference evaluation

| Strategy | Mean reference driving time, 24 test routes |
| --- | ---: |
| Input order | 2.778 h |
| Nearest Neighbor | 1.533 h |
| Nearest Neighbor + local search | 1.362 h |
| PPO | 1.354 h |
| **OR-Tools** | **1.340 h** |

OR-Tools achieved a mean per-route reduction of **21.05%** relative to the simulated-driver ordering, recosted on the same simulated reference matrices. This is an unconstrained single-vehicle comparison, separate from constrained fleet planning. It is neither a measured business saving nor comparable directly with V1's Amazon benchmark.

See the [research guide](docs/v2-research.md) for the experiment, fixture and real-data intake workflows.

## Route Intelligence Dashboard

[Open the live demo](https://optimile-v2-production.up.railway.app/). Explore with the built-in fictional deliveries or the [Cairo example CSV](examples/cairo_demo_stops.csv).

- **Plan a dispatch:** select demo deliveries, import a manifest, or place the depot and stops on the map; configure shared/individual vehicle capacities and enable hard delivery windows if required.
- **Inspect routes:** numbered stops, animated road paths, per-vehicle filtering, full-screen map, schedule diagnostics and CSV/JSON exports.
- **Adapt the plan:** complete deliveries, add or cancel orders, and replan outstanding stops. Optional sampled TomTom traffic can update estimates and route order within a shared request budget.
- **Work offline:** install the PWA, cache the named Cairo basemap and complete deliveries in the saved sequence; queued completions synchronize after reconnecting. New optimization and traffic updates require internet.
- **GPS preview:** opt in during an active dispatch to view position and remaining route progress. When online, replan from a fresh GPS fix; foreground-only, with passive fixes retained on-device. Real-road mobile validation is pending.

The workspace supports Arabic/English, light/dark modes and an independent local research interface. User instructions and setup details are in the [V2 guide](docs/v2-simulation.md).

## Project Structure

```text
optimile/
├── .github/workflows/          # CI: regression, GPS geometry and Docker checks
├── assets/                     # Project branding
├── data_v2/
│   ├── raw/                    # Cairo road graph and synthetic source data (ignored)
│   └── processed/              # Prepared datasets (ignored)
├── docs/                       # Setup, deployment and research guides
├── examples/                   # Cairo manifest and research fixtures
├── scripts/                    # Local launcher, training and browser checks
├── src/
│   ├── localization/           # Route contracts, data intake and audits
│   ├── simulation/             # Dataset, road network, models and inference
│   ├── routing/                # Routing, capacity, time windows and scheduling
│   └── serving/                # FastAPI, dispatch API, web UI and PWA
├── tests/                      # Regression tests
├── workspace_v2/               # Models, reports and MLflow (ignored)
├── Dockerfile                  # CPU-only public demo
├── requirements.txt            # Web API and daily dispatch dependencies
├── requirements-training.txt   # Optional training and MLflow dependencies
├── requirements-rl.txt         # Optional PPO environment
└── .env.example                # Runtime configuration template
```

Only placeholders are tracked under `data_v2/` and `workspace_v2/`. V1 source is preserved separately on the [v1 branch](https://github.com/Mostafa-1-Abdo/optimile/tree/v1), with its [original live demo](https://optimile-v1.streamlit.app/).

## Documentation

| Guide | Contents |
| --- | --- |
| [Setup & reproducibility](docs/v2-simulation.md) | Local bundle, launcher, workspace, model experiments, offline and GPS behavior |
| [Deployment](docs/deployment.md) | Docker, Railway, runtime configuration and traffic limits |
| [API reference](https://optimile-v2-production.up.railway.app/docs) | FastAPI endpoint schemas |
| [Research & localization](docs/v2-research.md) | Benchmarks, matrix-level experiments and real-data intake |
| [Route data contract](docs/localization.md) | Normalized manifests, matrices, audits and CLI commands |
| [Egyptian data requirements](docs/egypt-data-intake.md) | Data permissions, schema and validation requirements |

## Limitations

- Bounded central Cairo routing coverage and synthetic delivery labels; independent Egyptian courier validation remains necessary.
- Sampled live traffic covers only part of the road graph; ETAs and savings are estimates rather than operational guarantees.
- GPS is a foreground route-progress preview, not turn-by-turn navigation or background fleet tracking; physical-road testing is outstanding.
- Capacity represents parcel volume. Hard service-start windows are optional, with infeasible plans reported by the solver.
- The public demo has no authentication, durable fleet database or tenant isolation. Use fictional stops only.

## Roadmap

Next steps are real-road GPS testing, dedicated driver workflows and fleet tracking, proof of delivery, operational analytics, and gradual regional coverage expansion. V3 aims to train and evaluate with approved, anonymized Egyptian delivery records.

## Attribution & License

OptiMile originated as a last-mile routing graduation project and continues independently. Project code: [MIT License](LICENSE).

V2 geographic data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [Geofabrik Egypt extract](https://download.geofabrik.de/africa/egypt.html), ODbL 1.0. The vendored Leaflet library is BSD-2-Clause; street tiles are subject to the [OSMF tile usage policy](https://operations.osmfoundation.org/policies/tiles/). The synthetic delivery records are not real customer data.
