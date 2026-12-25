# OptiMile V2 public demo deployment

The same V2 FastAPI server serves the HTML/JavaScript UI and route APIs. No
separate frontend host, DNS domain, Streamlit, GPU, or PyTorch is required.

## Free-tier demo on Render

Use the V2 branch, not the original DEPI main branch. Choose a **Free** Docker
Web Service or the provided `render.yaml` Blueprint. If the host requires
payment verification or a paid plan, do not continue without the owner's
approval. Free instances may sleep and a cold start can take time.

The hosted demo uses only the checksum-pinned original V2 synthetic runtime
bundle. During build, the downloader selects the road graph, offline basemap,
demo manifests and matrices, trained champion models and small metrics
reports. It does **not** install processed training data, Torch checkpoints,
MLflow databases or local virtual environments. The URL must be a trusted
public HTTPS download of the original owner-provided V2 ZIP.

Environment:
- `OPTIMILE_PUBLIC_DEMO=1`: restrict public demo to one concurrent planning
  request, disable raw inference and the TomTom key, and label the UI.
- `OPTIMILE_DEMO_BUNDLE_URL`: direct HTTPS download for the original V2 local bundle.
- `OPTIMILE_DEMO_BUNDLE_SHA256`: `d6826d18b3b7f2cb7279d04c348a8fb877aa960c1bcf9b3dbda5cfa8306e522b`.
- Health check: `/ready` confirms model and road/demo data presence.
- Server listens on the host's `PORT` (default 8000), with one worker.

Do not configure a private TomTom API key on the public demo. Personal local
installations still support it. Public demo visitors should use fictional data
only; there is no login, durable database, or production-grade tenant isolation.
Active dispatches are volatile and may reset after restart/sleep. The OSM
cartography is attributed to OpenStreetMap contributors under ODbL 1.0;
no real courier performance or complete traffic coverage is claimed.

For any Docker-compatible host the same configuration works. Local development
can continue without the deployment build arguments using the existing
`data_v2` and `workspace_v2` bundle.

After deployment check `/ready`, open the URL, run Optimize on a demo, Start
dispatch, Complete next stop, and verify the routes and timing. Do not describe
a deployment as working until these checks pass on the hosted URL.
