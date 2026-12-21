import json
from pathlib import Path
import unittest
from unittest.mock import patch

from benchmark import METRICS, measure, summarize


class BenchmarkTests(unittest.TestCase):
    def test_paired_profiles_and_medians(self):
        profiles = []

        def launch(cmd, *, env, check, timeout):
            profile = Path(cmd[-1])
            self.assertTrue(profile.is_dir())
            self.assertEqual(env["CUQUI_BENCHMARK"], "1")
            self.assertIn("--no-remote", cmd)
            profiles.append(profile)
            metrics = dict.fromkeys(METRICS, len(profiles))
            Path(env["CUQUI_SMOKE_TEST_OUT"]).write_text(json.dumps({"metrics": metrics, "gecko": "test"}))

        with patch("benchmark.subprocess.run", side_effect=launch), patch("benchmark.platform.system", return_value="Windows"), patch("benchmark.platform.platform", return_value="fixture"), patch("benchmark.platform.machine", return_value="test"):
            report = measure(Path("cuqui.exe"), 3)
        self.assertEqual(profiles[::2], profiles[1::2])
        self.assertEqual(len(set(profiles)), 3)
        self.assertFalse(any(p.exists() for p in profiles))
        self.assertEqual(report["medians"]["fresh"]["startupMs"], 3)
        self.assertEqual(report["medians"]["repeat"]["startupMs"], 4)

    def test_reject_invalid_measurements(self):
        for value in (0, -1, None, True, float("nan")):
            with self.assertRaises(ValueError):
                summarize([dict.fromkeys(METRICS, value)])
