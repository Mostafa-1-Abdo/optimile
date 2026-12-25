import importlib.util
import json
import unittest
from pathlib import Path

HAS_HTTPX = importlib.util.find_spec("httpx") is not None
HAS_FASTAPI = importlib.util.find_spec("fastapi") is not None
FIXTURES = Path(__file__).resolve().parents[1] / "examples/localization"


@unittest.skipUnless(HAS_HTTPX and HAS_FASTAPI, "Research API tests require FastAPI and httpx.")
class ResearchApiTests(unittest.TestCase):
    def setUp(self):
        from fastapi.testclient import TestClient
        from src.serving.research_api import app

        self.client = TestClient(app)
        self.payload = {
            "manifest": json.loads((FIXTURES / "fixture_route.json").read_text(encoding="utf-8")),
            "matrix": json.loads((FIXTURES / "fixture_matrix.json").read_text(encoding="utf-8")),
            "methods": ["exact"],
        }

    def test_health_and_benchmark_without_artifacts(self):
        self.assertEqual(self.client.get("/health").json()["trained_models_loaded"], False)
        response = self.client.post("/benchmark", json=self.payload)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["results"][0]["objective_drive_seconds"], 12)

    def test_reject_matrix_mismatch_and_model_loading_request(self):
        self.payload["matrix"]["node_ids"][0] = "unknown"
        self.assertEqual(self.client.post("/benchmark", json=self.payload).status_code, 422)
        self.payload["methods"] = ["ppo"]
        self.assertEqual(self.client.post("/benchmark", json=self.payload).status_code, 422)


if __name__ == "__main__":
    unittest.main()
