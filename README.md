<div align="center">
  <img src="assets/logo.gif" alt="OptiMile" width="380" />

  # OptiMile V2

  **Last-mile dispatch intelligence · Egypt pilot**

  Plan delivery routes, allocate vehicles, model departure-to-stop timing, and inspect the resulting dispatch on an interactive street map.

  [Live demo](https://optimile-v2-production.up.railway.app/) · [User setup](docs/v2-simulation.md) · [Research & real-data intake](docs/v2-research.md) · [V1 source](https://github.com/Mostafa-1-Abdo/optimile/tree/v1) · [V1 live demo](https://optimile-v1.streamlit.app/)
</div>

> **Scope:** V2 is a simulation-trained pilot, available locally and as a hosted demo, built on public Cairo road geometry. Use fictional stops on the public demo; it may sleep when idle and sampled live traffic covers only part of the network. It is not validated on actual Egyptian courier operations. V1's original code and deployed demo remain unchanged.

## Get running

1. Clone the repository (`main`) and install Python **3.12**.
2. Obtain the separately distributed `OptiMile_V2_Local_Bundle.zip` and extract it into the repository root. It creates `data_v2/` and `workspace_v2/` without replacing the existing V1 folders.
3. On Windows, double-click **Start-OptiMile-V2.bat**, or run:

   ```powershell
   py -3.12 scripts/start_v2.py
   ```

   Linux/macOS: `python3.12 scripts/start_v2.py`.

The launcher creates an isolated V2 environment, installs only the dependencies needed for the selected models, starts the local server and opens **http://127.0.0.1:8000**. No account or paid API key is required. See [setup and troubleshooting](docs/v2-simulation.md) for manual commands and optional research dependencies.

For public hosting, see the [Docker deployment guide](docs/deployment.md).

## Dispatch workspace

- **Create a dispatch:** select demo deliveries, import a CSV, or place a depot and stops on the map. Edit parcel quantities, volumes and delivery windows.
- **Plan an open route:** optimize one or multiple vehicles, including individual capacity limits and optional hard delivery windows.
- **Inspect routes:** labelled Cairo street map with pan, zoom, fit-to-route, numbered stop popups, per-vehicle filtering and an optional simulated-driver comparison for demo routes.
- **Use it offline:** install the web app on HTTPS/localhost, save a planned or active dispatch on this device, view the cached named Cairo map and complete the next delivery without a connection. Queued completions synchronize in order after reconnection. New optimization, order changes and live traffic require connectivity.
- **Review dispatch:** estimated driving time, completion, per-stop arrival clock times, service/waiting time, late-window diagnostics, optional time-cost assumptions, CSV and JSON export, and optional saved plans stored only in your current browser.
- **Manage dispatch:** complete deliveries, add or cancel orders, and replan remaining stops from checkpoints; optional sampled live traffic refreshes automatically.
- **GPS navigation preview:** opt in during an active dispatch to view foreground position and remaining route progress. Replan from the current GPS position when online; passive fixes stay on-device. Tested with simulated positions; real-road mobile validation is pending.
- **Appearance:** English/Arabic (RTL) and light/dark modes. Research metrics are deliberately absent from the normal dispatch interface; the separate local `/research` page is intended for experimentation.

### Offline workflow (simulation)

Open the site online, wait until the offline map is ready, and optimize a route.
Start dispatch before disconnecting if you want to complete deliveries. A supported
browser can install OptiMile or add it to your home screen. Reopen the app without
internet to see the cached central Cairo map, schedule and saved checkpoint; each
completed stop advances the vehicle along its existing route, not a fresh solve.

One active dispatch is stored on this browser/device. Reconnect to sync those
completions in order, with exact stop identity and revision checks. A signed
server checkpoint supports recovery after a server restart for up to 72 hours
when the host retains its private signing key. If recovery or reconciliation
fails, the local progress remains available; export it before discarding.
Browser storage can be cleared or evicted, and multiple tabs must not overwrite
each other's progress. This is **not** authenticated, cross-device or proof-of-delivery
tracking. Use fictional stops in the public demo. No actual field validation,
offline route optimization, or offline live traffic is claimed.

## Project organization

| Directory | Responsibility |
| --- | --- |
| `.github/workflows/` | Continuous integration and automated checks |
| `assets/` | Project branding |
| `docs/` | Setup, deployment, localization and research guides |
| `examples/` | Example delivery manifests |
| `scripts/` | V2 launch, model and browser-test utilities |
| `src/localization/` | Portable route contracts, intake, adapters and data audits |
| `src/simulation/` | Public-road simulation, model training, evaluation, map generation and V2 inference |
| `src/routing/` | Classical and learned routing, fleet capacity, service windows and scheduling |
| `src/serving/v2_api.py` | Local dispatch and research endpoints |
| `src/serving/v2_web/` | Product UI and vendored Leaflet library |
| `tests/` | Regression and V2 contract checks |
| `data_v2/raw/`, `data_v2/processed/` | Separate V2 raw and processed datasets; only `.gitkeep` files tracked |
| `workspace_v2/` | Model artifacts, evaluation reports and MLflow workspace; only `.gitkeep` tracked |

The `main` branch contains the current V2 application, training and research code. V1 notebooks, serving, training pipeline and deployment are preserved on the [v1 branch](https://github.com/Mostafa-1-Abdo/optimile/tree/v1). Shared PPO layers remain under `src/routing/`. Legacy local `data/` and `workspace/` are ignored and never modified.

### Dependencies

- `requirements.txt`: all daily dispatch and API dependencies; no Torch, Streamlit, or training libraries.
- `requirements-training.txt`: optional dataset generation, training and MLflow.
- `requirements-rl.txt`: optional full experiment / PPO environment.

For an existing environment use `python -m pip install -r requirements.txt`. For optional browser acceptance, install Playwright and a Chromium browser, then run `python scripts/check_offline_browser.py` against the local V2 bundle. See [examples](examples/README.md) for a ready-to-import Cairo CSV.

## Evidence and next step

The initial synthetic dataset contains 160 chronological routes, 2,982 delivery stops and 4,630 fictional parcels. Road connectivity and locations come from the Geofabrik Egypt OpenStreetMap extract (2026-12-01, ODbL). Public transit speeds serve as context only, not actual courier labels. Models and routing strategies were compared by validation partition, with separate held-out and additional synthetic stress checks. Detailed results are in the V2 reports, not the end-user UI.

Next: obtain approved anonymized Egyptian company delivery records, adapt schemas, retrain where necessary and evaluate on an independent real holdout. Optional sampled TomTom live traffic, checkpoint-based dynamic rerouting and opt-in foreground GPS route progress and GPS-origin replanning are implemented; complete traffic coverage, background or fleet-wide GPS tracking, complete turn restrictions, production authentication and real-world savings are not claimed.

## Documentation

- [V2 setup, artifact layout and reproducibility](docs/v2-simulation.md)
- [Matrix experiments and real-data intake](docs/v2-research.md)
- [Normalized route interface](docs/localization.md)
- [Egyptian-company data requirements](docs/egypt-data-intake.md)

Application source: MIT. Leaflet: BSD-2-Clause (vendored license). Bundled map data: © OpenStreetMap contributors, ODbL 1.0, Geofabrik extract. [Map tile usage policy](https://operations.osmfoundation.org/policies/tiles/).
