# OptiMile V2 public demo deployment

The same V2 FastAPI server serves the HTML/JavaScript UI and route APIs. No
separate frontend host, DNS domain, Streamlit, GPU, or PyTorch is required.

## Docker-hosted demo

[Current stable V2.0.0 public demo on Railway](https://optimile-v2-production.up.railway.app/). The V2.1.0 candidate described in this branch has not been released or deployed.

Deploy only an approved release from the independent repository; keep the public V2.0.0 deployment until the candidate is reviewed and approved. V1 remains on the
`v1` branch with its separate Streamlit demo. The same Docker image
can be hosted on Railway or another compatible service; Render's optional
`render.yaml` Blueprint remains available. If the host requires payment
verification or a paid plan, do not continue without the owner's approval.
Idle instances may sleep and a cold start can take time.

The hosted demo uses only the checksum-pinned original V2 synthetic runtime
bundle. During build, the downloader selects the road graph, offline basemap,
demo manifests and matrices, trained champion models and small metrics
reports. It does **not** install processed training data, Torch checkpoints,
MLflow databases or local virtual environments. The URL must be a trusted
public HTTPS download of the original owner-provided V2 ZIP.

Environment:
- `OPTIMILE_PUBLIC_DEMO=1`: restrict public demo to one concurrent planning
  request, disable raw inference and direct traffic access by default, and label the UI.
- `OPTIMILE_DEMO_BUNDLE_URL`: direct HTTPS download for the original V2 local bundle.
- `OPTIMILE_DEMO_BUNDLE_SHA256`: `d6826d18b3b7f2cb7279d04c348a8fb877aa960c1bcf9b3dbda5cfa8306e522b`.
- Health check: `/ready` confirms model and road/demo data presence.
- Server listens on the host's `PORT` (default 8000), with one worker.

Hosted live traffic is optional. To enable it, add a dedicated free-tier TomTom
key as a **sealed, server-only variable** `OPTIMILE_TOMTOM_KEY`, set
`OPTIMILE_PUBLIC_LIVE_TRAFFIC=1`, and mount a small persistent volume at
`/var/lib/optimile-traffic` with
`OPTIMILE_TRAFFIC_BUDGET_PATH=/var/lib/optimile-traffic/budget.json`.
Without all three, the demo stays on static estimates. Manual refresh is
disabled on hosted demos; all visitors share at most one set of eight probes
per ten minutes and a persistent 960-probe cap per UTC month. Only timestamps
and counts are written to the traffic ledger, not provider data or credentials. Reserving
budget before requests prevents restarts and failed calls from refunding quota.
The provider's own free-account safeguards remain essential. Local behavior is unchanged. Public demo visitors should use fictional data
only; there is no login, durable database, or production-grade tenant isolation.
Active dispatch sessions remain in volatile memory. Browser-local offline
dispatches can recover from restart/sleep using a signed checkpoint valid for
72 hours. Only a generated private signing key (`.dispatch-recovery.key`,
32 bytes) is persisted alongside the traffic ledger, not delivery records.
Do not remove this key while users have an active offline dispatch. If there
is no writable persistent runtime directory, in-process recovery works but
restart may invalidate the checkpoint; the browser retains exportable local
progress in either case. Recovery tokens are bearer credentials bound to the
original signed state; current live revisions cannot be overwritten by older
tokens. Authentication, permanent anti-replay after complete server-state loss,
and durable account-linked collaboration are outside this simulation pilot's scope. Scoped online driver links do not create permanent identities.
Dispatch API responses are marked no-store; the service worker caches only
the versioned app shell, public catalog and bundled Cairo basemap. When
changing shell assets, bump the cache version in `src/serving/v2_web/sw.js`.
The service worker installs the entire new shell before activating it, claims clients before removing the prior shell, and retains the separate browser-local checkpoint queue. The stable V2.0.0-to-candidate upgrade is tested in a browser fixture with fictional deliveries; it does not deploy the candidate.
Foreground GPS navigation requires HTTPS (or local development on localhost) and explicit browser permission. Tracking alone does not post or persist raw position fixes. Explicit or opted-in GPS replanning sends one fresh position to the dispatch API; the resulting snapped road origin is part of the client-held signed checkpoint and bounded server session. No GPS trace or background tracking is implemented. Use simulated positions in the public demo.
The OSM
cartography is attributed to OpenStreetMap contributors under ODbL 1.0;
no real courier performance or complete traffic coverage is claimed.

For any Docker-compatible host the same configuration works. Local development
can continue without the deployment build arguments using the existing
`data_v2` and `workspace_v2` bundle.

After an approved candidate deployment, check `/ready`, open the URL, optimize fictional deliveries and start dispatch. Open **Driver links & tracking**, create a vehicle-scoped invitation, open it in a separate browser context, confirm one delivery, verify the dispatcher sees the matching progress and revoke the test invitation. Check Settings, the offline shell and recovery on a test device. Do not describe a deployment as working until these checks pass on the hosted URL.

### V2.1 Driver Mode candidate

The optional driver invitation functionality uses scoped, revocable in-memory capabilities and same-origin API requests. Public mode (`OPTIMILE_PUBLIC_DEMO=1`) allows fictional tracking only and ignores `OPTIMILE_FLEET_GPS_SHARING=1`. For a private, operator-controlled HTTPS deployment, explicitly set the latter variable if consenting foreground GPS sharing is appropriate. Driver capabilities and recent positions are not persisted or recoverable after restart. No real customer data should be used until production account authentication, isolation, data retention and security controls are implemented. Driver completion and tracking require connectivity.
