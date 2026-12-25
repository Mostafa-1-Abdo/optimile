# OptiMile V2: quickstart and Egypt pilot checklist

This branch is an experimental research foundation, **not a new trained or deployed Egyptian release**. Keep V1 stable until the new data contract and original model artifacts have been tested. The existing examples are for software checks; they are not delivery-company data or evidence of savings.

## Local visual dashboard (recommended first)

```bash
python -m pip install -r requirements-v2-ui.txt
python -m streamlit run src/serving/research_dashboard.py --server.address 127.0.0.1 --server.port 8502 --browser.gatherUsageStats false
```

Open `http://localhost:8502`. The Fleet demo opens with a computed toy allocation for two unequal-capacity vehicles. For a more illustrative exercise, select **Fleet playground demo** (nine fictional stops, three vehicles), expand **Edit vehicle capacities** in the sidebar, and change one capacity to see the allocation or unassignable outcome. A vehicle schedule timeline distinguishes waiting and service. All generated values are fictional algorithm demonstration costs, never road observations. Switch to Single route demo for reference-matrix and cascading-gap comparisons; the single-route tab also exposes hard-window solving and schedule diagnostics. Data readiness shows the input coverage and matrix; Business impact lets you enter an explicit avoidable hourly cost. You can upload normalized JSON or a grouped stop CSV plus depot registry, choose the route, attach matrices or use a running **local** OSRM service, and supply a separate fleet JSON. Outputs can be downloaded as JSON. Visual lines are coordinate schematics, not road polylines; no tiles or Google API calls are made. All examples are deliberately labeled test fixtures. This dashboard does not load the three trained models, make external network requests or change the existing V1 dashboard. Keep it bound to loopback when working with private records.

## 1. Try the new features without credentials or trained model files

From the repository root on the development branch (Python 3.12):

```bash
python -m pip install -r requirements-benchmark.txt
python -m src.localization --help
```

Choose a new output folder for every run; commands deliberately refuse to overwrite outputs. The following use `workspace/localization/quickstart-1/` (ignored by Git).

### Single vehicle: audit, benchmark and scenario cost

```bash
python -m src.localization audit-cases --cases examples/localization/fixture_cases.json --out workspace/localization/quickstart-1/readiness.json
python -m src.localization benchmark-batch --cases examples/localization/fixture_cases.json --methods input_order nearest_neighbor nn_local_search exact ortools --out workspace/localization/quickstart-1/benchmark.json
python -m src.localization estimate-impact --report workspace/localization/quickstart-1/benchmark.json --baseline-method input_order --candidate-method exact --currency EGP --avoidable-cost-per-drive-hour 100 --out workspace/localization/quickstart-1/impact.json
```

The rate of 100 EGP here is an **arbitrary demonstration assumption** only. Do not quote its output as operating savings. Audit and benchmark outputs retain cost/label provenance; the impact report compares matched results and uses the reference matrix if present.

### Multiple vehicles: compare and inspect assigned routes

```bash
python -m src.localization compare-fleet --manifest examples/localization/fleet_fixture/manifest.json --matrix examples/localization/fleet_fixture/matrix.json --vehicles examples/localization/fleet_fixture/vehicles.json --time-limit-seconds 1 --out workspace/localization/quickstart-1/fleet.json
```

Open `fleet.json`: both algorithms must assign every stop exactly once, respect capacity and service-start windows, and report an estimated driving duration. This small fixture is intentionally not an improvement claim; both methods may find the same solution. `no_solution_found` is not a mathematical proof that no solution exists.

### Research API (optional)

```bash
python -m uvicorn src.serving.research_api:app --host 127.0.0.1 --port 8001
```

Open `http://127.0.0.1:8001/docs` locally. `/benchmark` accepts normalized route and matrix objects; `/schedule` diagnoses a chosen stop order. The API is for local classical research only; the fleet solver and original PPO artifact path are offline CLI features. Do not expose the experimental API on the public internet.

## 2. When Egyptian company records become available

1. **Obtain permission and a data dictionary.** Confirm route/stop identity, units, time zone, customer-coordinate handling, package volume, deadlines, actual driver order, actual driving time, planned and observed service time. See the [data-intake plan](egypt-data-intake.md). Do not commit private data or model artifacts.
2. **Normalize and audit.** Aggregate multiple packages at the same delivery stop, group rows by route ID, configure actual depots, and use one documented holdout strategy. `import-bulk-csv` creates normalized route files and a case index. Use `audit-cases` to identify missing labels and incomplete windows. Resolve duplicate routes and temporal overlap before fitting.
3. **Choose a matrix source.** Prefer approved measured or supplied costs. If unavailable, use local OSRM for estimates; set up your own map/server and use `build-osrm-batch` with an explicit route limit. Keep estimate provenance separate from real measurements; do not call estimates ground truth or live traffic.
4. **Start with existing single-vehicle routes.** Compare classical baselines on the same matrix. Evaluate the existing PPO policy only with its required structural features and trusted artifact files. Do not apply V1 supervised model vocabularies to unseen Egyptian depots.
5. **If planning a fleet dispatch wave:** combine stops only when they genuinely belong to the same depot and planning period. Provide actual vehicle volumes and service windows, then run `compare-fleet`. Both methods must be feasible before reporting a cost difference. Do not use the historic allocation as a new optimized allocation without checking route identity and constraints.
6. **Stage and train.** Only after target definitions and train/validation/test splits are agreed, use `stage-training` to produce separated planned/observed service and travel label tables. Fit new features and models on training data only. Evaluate on an independent holdout.
7. **Validate and report.** Score predicted-matrix routing on independent reference costs, quantify the cascading gap, and translate verified duration differences into explicit cost scenarios. A full pilot must still validate traffic, weight/vehicle limits, driver shifts, return-to-depot requirements and measured company outcomes.

See [the complete command reference and limitations](localization.md) for exact input schemas and per-command usage. V1's model accuracy, deployed dashboard and original benchmark remain separate from V2 experiments.
