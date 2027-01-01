# OptiMile V2 · Egypt simulation pilot

This isolated pilot is **not** a measured Egyptian logistics deployment. All orders, parcel details, service times, traffic variability and simulated driver sequences are fictional. Stop locations and directed road connectivity come from the public OpenStreetMap network for central Cairo (Geofabrik, 2026-12-01 snapshot, ODbL). No paid maps, external runtime API or customer addresses are required. Transport for Cairo observed public-transport speeds (CC BY 4.0) are contextual, not courier labels. V1 remains untouched.

## Start locally

This guide describes the V2.1.0 development candidate. The public demo remains on V2.0.0. From the independent OptiMile repository, check out the candidate branch before launching. If reviewing a copied DEPI snapshot, work inside its `optimile-v2/` folder and skip the Git checkout commands below.

**Fastest on Windows:** extract the updated bundle into the repository root, then double-click `Start-OptiMile-V2.bat`. Alternatively run `py -3.12 scripts/start_v2.py`. The launcher checks the local files, creates a separate V2 environment, installs requirements if needed, starts the loopback server and opens the browser. Use `--full` for the optional research packages, `--port 8001` for an alternate port, or `--no-browser` to suppress opening a window. It does not transmit delivery data or retrain models.

Manual setup with Python 3.12 in the repository root (Windows PowerShell):

```powershell
git fetch origin
git switch feat/product-ui-redesign
git pull --ff-only origin feat/product-ui-redesign
py -3.12 -m venv .venv-v2
.\.venv-v2\Scripts\python.exe -m pip install -r requirements.txt
```

Download the V2 local bundle from the project's existing Drive folder; extract it **into the repository root**. It creates separate `data_v2/` and `workspace_v2/` folders. Do not replace V1's `data/` or `workspace/`. If you already extracted an earlier bundle, copy the new `cairo_basemap.json.gz` into `data_v2/raw/` or re-extract the updated ZIP. Only use trusted joblib and torch artifacts created for this experiment.

```powershell
.\.venv-v2\Scripts\python.exe -m uvicorn src.serving.v2_api:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/ in your browser. No API key. The default product interface does not expose model names or research metrics.

### Workspace preferences

Open **Settings** from the header on either the dispatcher or driver workspace. Choose English/Arabic (RTL), light/dark appearance, and desktop **Map first** or **Controls first**. Controls first is the initial desktop preference; stored choices stay unchanged. The layouts mirror in Arabic; phones keep their natural single-column flow. The desktop KPI rail spans the whole workspace so fleet and selected-vehicle results are easy to scan. These presentation preferences are saved in the current browser, not in an account. Both themes use the supplied original PNG logos, quiet neutral controls, and the route/brand palette; the header shows the compact wordmark without cropping the truck. The dispatcher can select **Install app** from Settings, or reach it through Help. The driver has no separate installation control.

### Planning and schedule review

The planner summary shows total fleet duty duration (the sum of estimated vehicle duty times, including driving, service and waiting), total driving and service time, latest expected completion clock, assigned stops and vehicles used out of the available pool. An individual vehicle shows parcels instead of a redundant vehicle count. The active dispatch shows remaining estimates, completed stops for a selected vehicle and active vehicles for the fleet. Open http://127.0.0.1:8000/research only for the separate research workspace.

Choose a demo dispatch, import delivery CSV, or create your own dispatch directly on the map. The initial map shows the selected locations with no connected routes or model execution. Select Optimize routes to calculate the plan. Each vehicle starts drawing at the depot together; its route grows along actual road geometry and numbered stops appear sequentially at the snapped road coordinates. The animation is illustrative, not live vehicle tracking. Automatic motion respects reduced-motion preferences; the optional Replay button explicitly plays the drawing again. In manual mode, place the depot then add and drag delivery pins; edit parcel volumes and local clock windows in the draft table. Choose 1–6 available vehicles. The solver may use fewer; only assigned vehicles appear in active dispatch and driver link selection. Expand Vehicle capacity for shared or individual capacity. Enable Enforce delivery time windows separately above Optimize routes if the service-start windows are hard constraints. It is off by default. Inspect arrival clock times, service/waiting diagnostics, vehicle filtering and map popups.

### Saved routes and offline recovery

Open **Delivery schedule** after optimization to export CSV/JSON or select **Save dispatch** (Save full dispatch when viewing one vehicle within a multi-vehicle plan). Name the plan and choose **Save locally**. A failed browser-storage write retains the typed name and displays an inline error so it can be retried. Open saved plans through **Saved routes** for review and export; the list shows each plan's name, date, stop count, vehicles used and driving time. Optimize again before starting a new dispatch. These are browser-local snapshots, not an account or permanent database, and are not uploaded or synced across devices. Clearing browser data can remove them. Avoid storing sensitive shipments on a shared device. Active dispatch recovery and its legacy queued updates are separate from these saved review plans. If recovery is blocked, **Export offline progress** saves a copy without the session/recovery credential. A failed export shows an inline retry message and does not discard progress.

### Map, inputs and constraints

An optional time-cost estimator uses only a user-entered EGP-per-vehicle-hour assumption. Leaflet provides real zoom, pan, stop popups, vehicle filtering, fit-to-route, and a full-screen map with a dedicated exit button (or Escape). Select a delivery in the schedule to locate its stop, or select View delivery in a map popup to return to its schedule row, including from fullscreen. The **Online** layer requests OpenStreetMap raster tiles only for the visible viewport (best-effort; no API key, no tile prefetch). The Offline layer renders the bundled labelled Cairo basemap directly from the same Geofabrik PBF snapshot, including real road names, neighborhoods, roads and public cartographic features. It requires no external calls. Browse the wider map with Online in every input mode; the dashed outline in CSV and On map marks the bounded central Cairo service area. The selected Online/Offline layer is preserved while planning, and opening a saved custom dispatch uses Offline. Online sends ordinary map viewport tile requests, not stop records. Offline street coverage is local to Cairo. Reset routes clears the computed paths and metrics without losing selected deliveries, fleet settings or saved dispatches. Online availability is not guaranteed; automatic fallback retains the local map. See [OSMF tile usage policy](https://operations.osmfoundation.org/policies/tiles/) and [Leaflet](https://leafletjs.com/). Neither layer is live traffic or turn-by-turn navigation.

For single-vehicle catalog routes, the optional Compare simulated driver button in Delivery schedule toggles the synthetic-driver road path; it is not a measured operating comparison. The local CSV mode includes a generated sample and lets you select a new file, depot and dispatch time. CSV fields: stop_id, lat, lng, packages, volume_cm3, max_pkg_volume_cm3, and optional paired tw_start_h/tw_end_h (relative to departure). No personal data is needed, and the local API does not persist inputs. Snap distance must be within 150 m of the bundled central Cairo network; 100 stops maximum. There is no synthetic-reference or measured-savings metric for custom inputs. Hard windows and fleet solve using OR-Tools; PPO and other candidates remain research alternatives for unconstrained single-vehicle open routes. Capacity is a volume constraint only. Automatic capacity is a convenience estimate; explicit per-vehicle capacities are enforced by the solver. A single-vehicle plan can also enforce an explicit capacity. Delivery schedule shows only additional relevant waiting and late-stop diagnostics; the main KPI strip already includes service and completion. If hard windows are off, nonzero window diagnostics are marked as estimates rather than enforced guarantees. Fleet comparisons with one synthetic driver are intentionally not made.

The local basemap is independently generated from named OSM ways and nodes with `python -m src.simulation.export_basemap --pbf egypt-261201.osm.pbf --output data_v2/raw/cairo_basemap.json.gz`. This requires optional osmium. The generated geographic database is ODbL 1.0, attributed to OpenStreetMap contributors and Geofabrik; the application code remains MIT. The basemap is a wider cartographic view, not a claim of routing support across the whole city. The API includes `/health`, `/api/v2/dispatch/catalog` (minimal product catalog), `/api/v2/dispatch/preview/{route_id}` and `/api/v2/dispatch/custom-preview` (input points only, no model inference), `/api/v2/catalog` (research catalog), `/api/v2/basemap`, `/api/v2/metrics`, `/api/v2/plan`, `/api/v2/custom-plan`, `/api/v2/template`, `/predict` and interactive `/docs`. For local development bind to loopback only. The hosted demo is described in [deployment](deployment.md); authentication and production-grade isolation are not implemented.

The lightweight requirements file suffices for the validation-selected champions and classical solvers. For model training or MLflow install **requirements-training.txt**. For optional PPO inference/training install **requirements-rl.txt** into the same separate V2 virtual environment.

For macOS/Linux use `python3.12 -m venv .venv-v2` and `./.venv-v2/bin/python` in place of the Windows interpreter path.

## V2 workspace layout

```
data_v2/
  raw/
    cairo_osm_road_graph_odbl.npz
    cairo_basemap.json.gz  # labelled ODbL cartography; optional online-independent map
    egypt_sim_pilot/
      metadata.json
      manifests/
      matrices/
      road_baselines/
      packages.jsonl
  processed/
    dataset_01/
      tier1/
      tier2/
workspace_v2/
  artifacts/
    tier1/     best_model.joblib, benchmark.*
    tier2/     best_model.joblib, benchmark.*
    tier3/     best_strategy.json, benchmark.*, ppo_candidate/
  reports/
  mlflow.db
  mlruns/
```

The initial pilot used a chronological 112/24/24 route train/validation/test split over 160 routes, 2,982 stops and 4,630 synthetic parcels. Supervised features use only independent road-network estimates and known input features. Candidate selection uses validation MAE, and routing strategy selection uses validation simulated-reference cost. Numbers on the test partition are developmental simulation evidence; further validation on independent real records is required.

* Tier 1 compares linear, tree, neural and kernel methods plus road-estimate and median baselines.
* Tier 2 compares linear, tree, neural and kernel methods plus planned-service and median baselines.
* Tier 3 compares nearest neighbor, local-search variants, OR-Tools and a newly trained synthetic BC + PPO pointer policy, against simulated driver order.
* Separate experiments and reports prevent contamination of V1's MLflow tracker.

The original experiment per-model validation/test scores are in the bundled reports. To inspect the tracking database after moving the bundle, run:

```powershell
.\.venv-v2\Scripts\python.exe -m src.simulation.relocate_mlflow --workspace workspace_v2
.\.venv-v2\Scripts\python.exe -m mlflow ui --backend-store-uri sqlite:///workspace_v2/mlflow.db --host 127.0.0.1 --port 5000
```

Open http://127.0.0.1:5000. The relocation script updates V2 local artifact URIs and preserves a backup; original V1 tracking is never touched.

## Repeat a new experiment

```powershell
.\.venv-v2\Scripts\python.exe -m src.simulation.run_pipeline --dataset data_v2/raw/egypt_sim_pilot --workspace workspace_v2_repeat --processed-dir data_v2/processed/dataset_repeat --seed 42
```

The CLI refuses to overwrite an existing workspace. Reproduction can vary slightly across software/hardware and OR-Tools time-limited search. Use the packaged artifact checksums to reproduce the initial served state. For exact versions see `requirements-training.txt` and `requirements-rl.txt` and `workspace_v2/reports/environment.json`.

## Further synthetic quality checks

Run the contextual speed audit over the fixed pilot and the independent-seed/larger-route check (requires full optional RL dependencies). These scripts never select or replace the initial champion artifacts.

```powershell
.\.venv-v2\Scripts\python.exe -m src.simulation.speed_audit --dataset data_v2/raw/egypt_sim_pilot --graph data_v2/raw/cairo_osm_road_graph_odbl.npz --output workspace_v2/reports/speed_audit_repeat.json
.\.venv-v2\Scripts\python.exe -m src.simulation.stress_test --graph data_v2/raw/cairo_osm_road_graph_odbl.npz --artifact-root workspace_v2/artifacts --output-dir workspace_v2/stress_repeat
```

## Optional UI acceptance checks

The fixture-based browser suite requires Playwright and a supported browser, but no model bundle, live map tiles or actual customer records. Run `python -m scripts.check_product_ui` for the end-to-end dispatcher and driver workflow, `python -m scripts.check_workspace_settings_browser` for the responsive preferences and dialogs, and `python -m scripts.check_workspace_offline_browser` for offline recovery. The prior stable shell upgrade can be exercised with `python -m scripts.check_workspace_upgrade_browser --previous-ref v2.0.0`. Automated browser checks do not replace physical mobile GPS field validation.

For full-bundle checks with the original simulation-trained model artifacts and synthetic Cairo catalog, install Playwright and its browser in a separate development environment, then run from the repository root:

```bash
python -m scripts.check_v2_browser
python -m scripts.check_dynamic_browser
python -m scripts.check_offline_browser
```

These exercise actual local inference and routing, vehicle-scoped metrics and full-fleet exports, manual and imported stops, map controls, saved plans, and mobile layout. The dynamic check confirms a fictional delivery through the separate driver interface and verifies automatic dispatcher synchronization, then exercises order changes and simulated congestion. The offline check verifies checkpoint recovery after a server restart and lost-response idempotence. External map tiles are blocked or mocked and live traffic is disabled. Use `--chromium-path` if supplying an existing Chromium executable. These checks do not establish real-world prediction accuracy or physical GPS reliability. No Playwright dependency is needed for customers.

## Limitations / next step

The network is bounded and lacks complete access/turn restrictions. Optional sampled live congestion is available, not complete coverage. Generated labels depend on simulator assumptions; models fitting those labels do not prove actual operational accuracy. The synthetic driver is a stochastic heuristic, not a human baseline. Real-company validation should use anonymized actual route, traffic, parcel, and completion data, an independent temporal holdout and comparisons against dispatch policies. Field validation, comprehensive traffic coverage and additional operational constraints are future work.

## Dynamic dispatch (checkpoint pilot)

If optimization cannot produce a route, the planner exposes the failure reason beside its title without presenting a Start dispatch action for an invalid result. Correct the delivery windows, capacity or input and retry. After optimizing up to 100 stops, the **Routes ready** stage puts **Start dispatch** and **Delivery schedule** before the still-editable planning controls. Select **Start dispatch** when ready. The server reuses the exact already-computed routes, schedules and geometry from a recent matching plan when traffic is unchanged. An expired plan, changed input or new traffic snapshot triggers a new optimization. Prepared results are volatile, bounded to 16 and expire after 30 minutes. The original plan remains intact; the active simulation opens a separate set of controls in the same map workspace.

- Issue the private driver link for a vehicle. The driver selects **Complete next delivery** to advance that vehicle's simulated clock to its estimated service completion and place its current checkpoint at the delivered stop. Completed stop numbering is retained; the next stop continues the sequence. Completion consumes the already-planned leg immediately, preserving remaining ETAs and trimming geometry at the checkpoint. New orders, cancellations and traffic updates trigger optimization, not delivery completion alone. Other vehicles retain their own reported checkpoints. This remains an explicit checkpoint simulation, not a synchronized fleet clock. Optional foreground GPS navigation never confirms deliveries; explicit or opted-in GPS replanning can move the selected vehicle checkpoint to the current road position.
- Open **Add or cancel deliveries**, visible even in All vehicles. Select a vehicle, choose a point on the map (the crosshair cursor switches on while choosing, then a preview pin and clear selection confirmation mark the chosen location), supply parcel volume/count and optional parcel/window details, then **Add delivery**. If largest-parcel volume is omitted, equal-sized parcels are estimated. The cancellation list displays the current route number and stable delivery ID. New parcels are assumed already available on that vehicle; pickup trips and transfers are not modelled. Existing deliveries stay with the vehicle carrying them. Cancellation removes its remaining visit, but its parcel still occupies capacity until unloading (not modelled). Completed stops cannot be cancelled or assigned again.
- For intentional developer testing only, open `http://127.0.0.1:8000/?traffic_test=1` and then **Traffic conditions → Test simulated congestion**. The normal product screen hides these controls. Choose a point inside the supported Cairo area, radius and time multiplier. This optional test is separate from genuine live traffic. The simulation increases the actual underlying directed road-edge costs in that area, recalculates shortest paths, and adds the extra network travel delay to the simulation-trained Tier 1 estimate. Tier 2 service estimates and time-window offsets are recalculated at each vehicle's checkpoint clock. Tier 3 re-optimizes its remaining stops using the updated estimates. Map paths use the same traffic-adjusted road weights. Some stops may retain their order or even avoid the congested roads entirely: a different route is not required when the existing order remains better. Capacity and optional hard service-start windows remain constraints. A rejected edit leaves the prior plan visibly unchanged, rather than silently dropping deliveries or relaxing constraints.
- The summary describes **remaining**, not original, drive/service/duty duration. **Return to planner** asks for explicit confirmation, warns about unsynced progress, then discards the volatile session and restores the original plan. Session memory is bounded to 12 active sessions with two-hour inactivity expiry (four-hour absolute limit); a server restart loses the in-memory session. On HTTPS or localhost, wait for the offline map to be ready, optimize and Start dispatch before disconnecting. The dispatcher may view saved routes offline; new delivery confirmations now come from the online driver page. Existing queued completions from earlier versions synchronize on reconnect. New orders, cancellation, optimization and live traffic require internet. A signed checkpoint supports restart recovery for up to 72 hours when the host retains its private signing key. If recovery fails, export the retained local progress before discarding it. Saved original dispatches remain unchanged.

### Optional real-time traffic probe

The default is free local simulation; no traffic provider account is needed. The optional TomTom Traffic Flow Segment Data adapter is disabled until the operator configures a free-tier key. Check the current [provider terms](https://docs.tomtom.com/legal/terms-and-conditions), [pricing](https://docs.tomtom.com/pricing), [Egypt coverage](https://docs.tomtom.com/traffic-api/documentation/tomtom-maps/v1/product-information/market-coverage) and [Flow Segment Data API](https://docs.tomtom.com/traffic-api/documentation/tomtom-maps/v1/traffic-flow/flow-segment-data) before enabling. Only use a plan whose license permits this derived routing use, no paid key. Do not commit or paste an API key into a page, report, screenshot, or chat.

In the same Git Bash terminal where you start the local server, set the key without printing it:

```bash
read -rsp 'TomTom API key: ' OPTIMILE_TOMTOM_KEY; echo
export OPTIMILE_TOMTOM_KEY
./.venv-v2/Scripts/python.exe -m uvicorn src.serving.v2_api:app --host 127.0.0.1 --port 8000
```

When the key is configured, **Optimize routes** automatically uses the current live traffic snapshot for the initial Tier 1 cost matrix and Tier 3 optimization; no key means static estimates. All plans and active dispatches in the local server share one ten-minute cache. Repeated Optimize and Start dispatch reuse it without new provider calls. The active planner or the active dispatch refreshes automatically every ten minutes while its page is visible. **Refresh now** is optional: a visible seconds countdown disables the button for one minute after the last provider request. The browser sends a local status tick; the server enforces timing, so early ticks never use provider requests. Hidden tabs, closed tabs, reset plans, completed dispatches and disabled live mode do not trigger automatic provider requests. Starting a dispatch carries over live mode; switching it off uses static estimates, not a claim that road congestion has disappeared. Optional developer-only test scenarios also switch off live mode. Each refresh uses up to eight public-road probes spread across the covered city area, with a 60-second manual cooldown and a process-local 960-probe monthly cap (about 20 hours of ten-minute refreshes). Provider free-account limits are the ultimate safeguard; no retries or paid subscription. No shipment addresses, stop IDs, or customer records are sent. Valid responses are matched by distance and direction against local road geometry, with low-confidence/unmatched segments ignored. Other roads retain static estimates; the map uses the modified graph for the remaining route. The interface labels source, snapshot timestamp, probe count and matched-edge count, not complete city coverage. Snapshots older than fifteen minutes cannot be used to replan; refresh or switch to static estimates first. On live updates, existing stop sequences are retained if the driving-time change is smaller than the greater of 60 seconds and 5%; a feasible existing order is only replaced when the new order saves at least 30 seconds or 2% (whichever is greater), or when required time windows demand reordering. Planner refresh retains a feasible existing fleet assignment and stop sequence unless the newly optimized plan improves estimated driving by at least 30 seconds or 2% (whichever is greater). Geometry and ETAs always use the new traffic costs. Reported closures forbid unreachable directed legs; open routes may still be feasible when the reverse leg is unavailable. Failed refreshes keep the last snapshot, report the failure, and wait for the next scheduled attempt; exhausted quota stops auto-refresh. The timestamp is **now**, even when applying a live snapshot to a replay of an older simulated dispatch. This sampled prototype has not been field-calibrated: the baseline predictor already learns synthetic time-of-day effects, and the added road-delay delta is a heuristic, not retraining or validated live ETA. No live traffic responses are persisted to files.

Provider authentication, live coverage and applicable license must be validated on a real authorized key before claiming live operation. Run the local end-to-end browser checks with `python scripts/check_dynamic_browser.py` and `python scripts/check_live_traffic_browser.py`. The latter mocks the provider and proves the initial optimize, shared cache, manual countdown, automatic refresh and carried-over live mode. Tests use mocked provider responses only, and the existing local synthetic dataset and model bundle are not changed. Background fleet tracking, transfer/pickup logistics, and traffic time-dependent routing beyond a single snapshot remain future work.

### GPS navigation preview

After starting dispatch, open the private driver invitation and press **Start GPS**. Grant location permission in a secure browser context (HTTPS or localhost). The GPS marker follows the phone; progress is matched only to the next unconfirmed stop's road leg, trimming the visible remaining line and estimating remaining driving time proportionally to that leg. Service, waiting and time-window schedules remain checkpoint estimates, not GPS measurements. A manual delivery confirmation is still required.

The preview runs only while the driver page is visible. Raw fixes stay in current page memory unless the driver explicitly presses Replan from GPS or enables Automatic GPS replanning; only a fresh, accurate position and elapsed tracking estimate are sent on a replan. The server snaps it to the supported road graph and saves the resulting plan/checkpoint, not a GPS trace. Starting GPS preserves your selected Online or Offline map. Online map tiles disclose the displayed viewport to OpenStreetMap, which may be near your position when following GPS. Choose Offline to avoid tile requests; the app also falls back to the bundled map when the network or online tiles are unavailable. Poor, stale or off-route positions hold progress and are labeled; returning to the route resumes tracking. Replan from GPS replaces the selected vehicle origin with its current snapped road position without marking deliveries complete, changing its load, or reassigning other vehicles. The planner advances its simulation-relative clock by the estimated elapsed tracking/progress time and enforces the original delivery windows. Automatic GPS replanning is off by default; if enabled, it can trigger after sustained off-route movement, throttled to at most one attempt per minute and 50 m of movement since the last attempt. Outside coverage, stale/poor fixes, unsynced offline completions, or infeasible routes leave the previous route unchanged. Other replan events without usable GPS use the last accepted checkpoint. GPS replanning requires a connection, is restricted to local/private sessions, and does not provide turn-by-turn instructions. A changed road path is matched afresh. Phone lock-screen/background tracking is not promised, and location availability while disconnected varies by device. This is not field-validated navigation; test safely while stationary or as a passenger, with fictional deliveries.

Run the geometry regression with `node --test tests/gps_geometry.test.js` and browser acceptance with `python scripts/check_gps_browser.py`.

## Driver Mode & Fleet Tracking (V2.1 development candidate)

Use the candidate checkout in the setup steps above. The public demo remains on the V2.0.0 stable release until a new release and deployment are approved.

1. Optimize a fictional multi-vehicle dispatch and select **Start dispatch**.
2. Open **Driver links & tracking** directly from the dispatch controls or the fleet panel. Create a driver link for each vehicle; each invitation appears inside its own vehicle row, with independent Copy, Hide and Show link controls. Hiding or switching apps does not invalidate the invitation; the URL stays only in the dispatcher's current page memory and is removed from the visible field. After reloading, use the original shared link or explicitly Replace link, which invalidates the earlier invitation. Revoke link also disconnects only that vehicle. Share the link privately with its assigned driver. The **All vehicles** selector shows the whole fleet; select a particular vehicle to inspect or manage its deliveries. GPS navigation is available on the assigned driver page, not the dispatcher.
3. Open the link on a different device (or a separate browser on localhost). The driver sees only their assigned route, pending stops and estimated schedule. The Online map shows the wider road network when connected; **Offline** switches to the bundled Cairo basemap, and **Expand map** or Escape opens/closes the full-screen view. Online street tiles disclose only the map viewport to OpenStreetMap, not the driver invitation or delivery records. **Complete next delivery** opens a compact inline confirmation showing the exact next stop ID. Cancel or Escape leaves the dispatch unchanged; a changed route or lost connection dismisses a stale confirmation. Confirm completes exactly the current next stop. Updates use the dispatch revision to reject stale or duplicate completions; the dispatcher refreshes when another driver changes the plan.
4. Select **Start demo tracking** to advance a fictional vehicle position along the current route. The dispatcher sees markers on the active dispatch map even when the driver-link panel is collapsed. The driver can stop sharing at any time.
5. For an operator-controlled private deployment only, set `OPTIMILE_FLEET_GPS_SHARING=1` and use HTTPS, or localhost for development. Real GPS sharing and server replanning are deliberately disabled when `OPTIMILE_PUBLIC_DEMO=1`; passive position preview remains on the device. The driver must choose **Share location** and grant browser permission, and may stop at any time. Only a fresh accurate position inside the Cairo pilot is accepted; passive fixes are not uploaded. Never interact with the screen while driving.

The driver link is a random bearer capability, scoped to a single vehicle and dispatch. It is transmitted in a URL fragment and removed from the address bar, then sent only in an Authorization header. The server retains only a digest of the token and latest opted-in position in bounded dispatch memory, not a trace or account profile. Driver tokens and positions are not included in signed recovery checkpoints, browser storage, or API caches. Links can expire or be revoked; a server restart requires the dispatcher to restore and issue new links. Reopen the original invitation after driver-page reload. The dispatcher must treat its dispatch session ID and recovery checkpoint as private capabilities.

Position sharing expires after 60 seconds without a new fix, and is stopped locally on page hide, disconnect, or explicit stop. Depending on connection state, the server clears the last point on receipt of the stop request or expiry. Simulated and actual positions are labeled distinctly. Driver Mode is online-only for delivery confirmations. Dispatcher offline map viewing and legacy queued-progress recovery remain supported; conflicting updates never silently discard queued progress. This is a simulation pilot, not durable authenticated accounts, production tenant isolation, cross-device offline sync, or background tracking.

Run regression tests with `python -m unittest discover -s tests -p test_fleet_tracking.py -v`. The driver browser acceptance test is `python -m scripts.check_fleet_browser`. The fixture-based full UI workflow is `python -m scripts.check_product_ui` (both require Playwright and Chromium).
