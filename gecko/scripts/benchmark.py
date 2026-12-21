"""Measure a packaged Cuqui build using disposable profiles and local JSON."""
import argparse
import json
import math
import os
from pathlib import Path
import platform
import shutil
import statistics
import subprocess
import tempfile

from smoke_test import find_browser_binary

METRICS = ("startupMs", "newTabMs", "settingsMs", "quickSearchMs", "spaceSwitchMs", "parentResidentMiB")


def summarize(samples):
    if not samples:
        raise ValueError("No benchmark samples")
    result = {}
    for key in METRICS:
        values = [sample[key] for sample in samples]
        if not all(type(v) in (float, int) and math.isfinite(v) and v > 0 for v in values):
            raise ValueError(f"Invalid {key}")
        result[key] = statistics.median(values)
    return result


def measure(binary, runs):
    results = {"fresh": [], "repeat": []}
    for index in range(runs):
        with tempfile.TemporaryDirectory(prefix="cuqui-benchmark-") as tmp:
            profile = Path(tmp) / "profile"
            profile.mkdir()
            for phase, samples in results.items():
                path = Path(tmp) / f"{phase}.json"
                env = dict(os.environ, CUQUI_BENCHMARK="1", CUQUI_SMOKE_TEST_OUT=str(path),
                           MOZ_CRASHREPORTER_DISABLE="1", MOZ_DISABLE_AUTO_SAFE_MODE="1")
                cmd = [str(binary.resolve()), "--no-remote", "--profile", str(profile)]
                if platform.system() == "Linux" and not env.get("DISPLAY"):
                    if not shutil.which("xvfb-run"):
                        raise RuntimeError("Install xvfb or run in a desktop session")
                    cmd = ["xvfb-run", "-a", "-s", "-screen 0 1280x800x24", *cmd]
                subprocess.run(cmd, env=env, check=True, timeout=90)
                if not path.exists():
                    raise RuntimeError("Missing report. Use a Cuqui build with benchmark support.")
                data = json.loads(path.read_text(encoding="utf-8"))
                if data.get("error"):
                    raise RuntimeError(data["error"])
                summarize([data["metrics"]])
                samples.append(data["metrics"])
                print(phase, index + 1, data["metrics"], flush=True)
    return {"os": platform.platform(), "machine": platform.machine(), "build": data.get("build"),
            "gecko": data["gecko"], "samples": results,
            "medians": {phase: summarize(samples) for phase, samples in results.items()}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binary", type=Path)
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--output", type=Path, default=Path("cuqui-benchmark.json"))
    args = parser.parse_args()
    if args.runs < 1:
        parser.error("--runs must be positive")
    executable = args.binary or find_browser_binary(Path(__file__).resolve().parents[1] / "obj-artifact")
    report = measure(executable, args.runs)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report["medians"], indent=2))
