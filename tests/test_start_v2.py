"""Local startup validates the selected runtime paths before launching."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import start_v2


class StartupTests(unittest.TestCase):
    def test_defaults_and_relative_overrides(self):
        with patch.dict("os.environ", {}, clear=True):
            self.assertEqual(start_v2.runtime_paths(), (
                start_v2.ROOT / "data_v2/raw", start_v2.ROOT / "workspace_v2/artifacts"))
        with patch.dict("os.environ", {"OPTIMILE_V2_DATA": "custom/raw",
                                       "OPTIMILE_V2_ARTIFACTS": "custom/artifacts"}):
            self.assertEqual(start_v2.runtime_paths(), (
                start_v2.ROOT / "custom/raw", start_v2.ROOT / "custom/artifacts"))

    def test_missing_demo_index_rejected_before_install(self):
        with tempfile.TemporaryDirectory() as tmp:
            data, artifacts = Path(tmp) / "raw", Path(tmp) / "artifacts"
            with patch.dict("os.environ", {"OPTIMILE_V2_DATA": str(data),
                                           "OPTIMILE_V2_ARTIFACTS": str(artifacts)}):
                required = start_v2.runtime_requirements(data, artifacts)
                for path in required:
                    if path.name != "road_reference_cases.json":
                        path.parent.mkdir(parents=True, exist_ok=True)
                        path.touch()
                with patch.object(start_v2, "ensure_environment") as install:
                    self.assertEqual(start_v2.run(no_browser=True), 2)
                    install.assert_not_called()
