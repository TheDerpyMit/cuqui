"""Resolve Firefox stable once per workflow and lock every platform to that release."""
import datetime
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.request import urlopen

VERSION = Path(__file__).resolve().parents[1] / "VERSION"
DETAILS = "https://product-details.mozilla.org/1.0/"
REPO = "https://github.com/mozilla-firefox/firefox.git"


def read(url):
    for attempt in range(3):
        try:
            with urlopen(url, timeout=30) as response:
                return response.read().decode()
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def parts(version):
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]+){0,3}", version):
        raise ValueError(f"Unexpected Firefox version {version!r}")
    return tuple(map(int, version.split("."))) + (0,) * (3 - version.count("."))


def patch_level(version, advisories, releases):
    # Maintenance releases can ship without new security fixes.
    fixed = re.findall(r"Fixed in Firefox\s+([0-9]+(?:\.[0-9]+)*)\s*<", advisories)
    candidates = [v for v in fixed if parts(v)[0] == parts(version)[0] and parts(v) <= parts(version)]
    if not candidates:
        return "", ""
    patch = max(candidates, key=parts)
    if "." not in patch:
        patch += ".0"
    date = datetime.date.fromisoformat(releases["firefox-" + patch]["date"])
    return patch, date.isoformat()


def resolve():
    version = json.loads(read(DETAILS + "firefox_versions.json"))["LATEST_FIREFOX_VERSION"]
    parts(version)
    releases = json.loads(read(DETAILS + "firefox.json"))["releases"]
    if releases["firefox-" + version]["version"] != version:
        raise ValueError("Inconsistent Mozilla release metadata")
    tag = "refs/tags/FIREFOX_" + version.replace(".", "_") + "_RELEASE"
    refs = subprocess.check_output(["git", "ls-remote", "--exit-code", REPO, tag, tag + "^{}"],
                                   text=True, timeout=90)
    hashes = {ref: sha for sha, ref in (line.split() for line in refs.splitlines())}
    sha = hashes.get(tag + "^{}", hashes[tag])
    patch, date = patch_level(version, read("https://www.mozilla.org/en-US/security/known-vulnerabilities/firefox/"), releases)
    return dict(FIREFOX_VERSION=version, FIREFOX_COMMIT=sha, SECURITY_VERSION=patch, SECURITY_DATE=date)


def apply(info):
    version = info["FIREFOX_VERSION"]
    current = dict(line.split("=", 1) for line in VERSION.read_text().splitlines() if "=" in line)
    if parts(version) < parts(current["FIREFOX_VERSION"]) or not re.fullmatch("[0-9a-f]{40}", info["FIREFOX_COMMIT"]):
        raise ValueError("Refusing downgrade or invalid Firefox revision")
    if info["SECURITY_VERSION"]:
        if parts(info["SECURITY_VERSION"]) > parts(version):
            raise ValueError("Patch newer than engine")
        datetime.date.fromisoformat(info["SECURITY_DATE"])
    VERSION.write_text("".join(f"{key}={info[key]}\n" for key in
                       ("FIREFOX_VERSION", "FIREFOX_COMMIT", "SECURITY_VERSION", "SECURITY_DATE"))
                       + f"FIREFOX_REPO={REPO}\n", encoding="utf-8")


if __name__ == "__main__":
    info = json.loads(os.environ["CUQUI_RELEASE"]) if "--apply" in sys.argv else resolve()
    print(info)
    apply(info)
    if "GITHUB_OUTPUT" in os.environ:
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
            print("release=" + json.dumps(info), file=output)
