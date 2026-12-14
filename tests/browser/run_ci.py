"""Run ALL browser suites against isolated production builds; fail closed.

The run fails if any suite exits nonzero, prints FAIL, logs unexpected console/page errors,
is missing, lacks its result summary, times out, or falls below its required check count;
if the Next.js build or server fails; if required screenshot evidence or visual baselines
are missing or invalid; or if UPDATE_BASELINES is set.
"""
import hashlib
import html
import json
import os
from pathlib import Path
import re
import signal
import struct
import subprocess
import sys
import threading
import time
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "artifacts" / "browser"
REPORT = ROOT / "playwright-report"
BASELINES = ROOT / "tests" / "browser" / "baselines"
LEGACY = ["sprint2a_checks.py", "sprint2b_checks.py", "sprint3a_checks.py",
          "sprint3b_checks.py", "sprint3c_checks.py", "dashboard_checks.py"]
GUEST = LEGACY + ["manufacturer_checks.py", "responsive_checks.py", "asset_library_checks.py"]
AUTH = ["auth_checks.py"]
# Minimum distinct passing checks per suite (the counts each suite asserts today).
MINIMUM = {"sprint2a_checks.py": 27, "sprint2b_checks.py": 16, "sprint3a_checks.py": 33,
           "sprint3b_checks.py": 21, "sprint3c_checks.py": 22, "dashboard_checks.py": 80,
           "manufacturer_checks.py": 9, "responsive_checks.py": 38, "auth_checks.py": 15}
MIN_LEGACY = 178   # legacy suites + auth
MIN_TOTAL = 213    # every suite
TIMEOUT = {"responsive_checks.py": 720, "dashboard_checks.py": 600}
DEFAULT_TIMEOUT = 420
VIEWPORTS = {"reference": (1408, 1056), "desktop": (1440, 900), "fhd": (1920, 1080),
             "ultrawide": (5120, 1440), "tablet": (820, 1180), "mobile": (390, 844)}
# Required PNG evidence: path relative to artifacts/browser/screenshots -> expected size.
EVIDENCE = {f"responsive_checks/{d}/{t}/{s}.png": VIEWPORTS[d]
            for d in VIEWPORTS for t in ("light", "dark") for s in ("dashboard", "manufacturers")}
EVIDENCE.update({f"dashboard_checks/dash-{n}.png": VIEWPORTS[v] for n, v in [
    ("light-1408", "reference"), ("dark-1408", "reference"), ("fhd", "fhd"),
    ("ultrawide", "ultrawide"), ("tablet", "tablet"), ("mobile", "mobile")]})
BASELINE_FILES = {f"dashboard-{n}.png": VIEWPORTS[v] for n, v in [
    ("light-1408", "reference"), ("dark-1408", "reference"), ("fhd", "fhd"),
    ("ultrawide", "ultrawide"), ("tablet", "tablet"), ("mobile", "mobile")]}


def assess(name, log, code):
    lines = re.findall(r"^PASS\s+(.*?)\s*$", log, re.M)
    passed = len(set(lines))             # a repeated log line is one check, not several
    duplicates = len(lines) - passed
    failed = len(re.findall(r"^FAIL\s+", log, re.M))
    issues = sum(map(int, re.findall(r"^(?:CONSOLE ISSUES|PAGE ERRORS):\s*(\d+)", log, re.M)))
    console = re.findall(r"^CONSOLE ERRORS:\s*(.*)$", log, re.M)
    issues += sum(value.strip() != "[]" for value in console)
    minimum = MINIMUM.get(name, 1)
    summary_required = name in LEGACY + AUTH
    summary_present = bool(re.search(r"^(?:CONSOLE ISSUES|PAGE ERRORS|CONSOLE ERRORS):", log, re.M))
    timed_out = "SUITE TIMED OUT" in log
    reasons = [r for r, bad in [
        (f"exit code {code}", code != 0), (f"{failed} FAIL lines", failed > 0),
        (f"{issues} console/page errors", issues > 0), (f"{passed} < {minimum} checks", passed < minimum),
        ("result summary missing", summary_required and not summary_present), ("timed out", timed_out)] if bad]
    return dict(suite=name, passed=passed, minimum=minimum, duplicate_pass_lines=duplicates, failed=failed,
                console_issues=issues, exit_code=code, status="failed" if reasons else "passed", reasons=reasons)


def png_size(path):
    """(width, height) of a valid PNG, else None."""
    try:
        with open(path, "rb") as f:
            head = f.read(24)
    except OSError:
        return None
    if len(head) < 24 or head[:8] != b"\x89PNG\r\n\x1a\n" or head[12:16] != b"IHDR":
        return None
    return struct.unpack(">II", head[16:24])


def check_pngs(folder, required):
    errors = []
    for rel, size in sorted(required.items()):
        got = png_size(Path(folder) / rel)
        if got is None:
            errors.append(f"missing or invalid PNG: {rel}")
        elif tuple(got) != tuple(size):
            errors.append(f"{rel} is {got[0]}x{got[1]}, expected {size[0]}x{size[1]}")
    return errors


def run_suite(name, env, timeout=None):
    """Stream a suite's output live to the CI log and to its log file; kill its whole process group on timeout."""
    timeout = timeout or TIMEOUT.get(name, DEFAULT_TIMEOUT)
    folder = ART / "screenshots" / Path(name).stem
    folder.mkdir(parents=True, exist_ok=True)
    suite_env = dict(env, BROWSER_ARTIFACT_DIR=str(folder), SHOWROOM_DIR=str(folder), PYTHONUNBUFFERED="1")
    path = ART / "logs" / (name + ".log")
    print(f"::group::{name}", flush=True)
    chunks = []
    with path.open("w", encoding="utf-8") as log:
        proc = subprocess.Popen([sys.executable, str(ROOT / "tests/browser" / name)], cwd=ROOT, env=suite_env,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace",
                                start_new_session=True)

        def pump():
            for line in proc.stdout:
                chunks.append(line); log.write(line); log.flush()
                print(line, end="", flush=True)
        reader = threading.Thread(target=pump, daemon=True)
        reader.start()
        try:
            code = proc.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            stop_group(proc)
            code = 124
        reader.join(timeout=10)
        if code == 124:
            note = f"\nSUITE TIMED OUT after {timeout}s (partial log and screenshots kept)\n"
            chunks.append(note); log.write(note); print(note, flush=True)
    stop_group(proc)  # also reaps any Chromium the suite left behind
    print("::endgroup::", flush=True)
    result = assess(name, "".join(chunks), code)
    print(f"{name}: {result['status'].upper()} {result['passed']}/{result['minimum']}"
          + (f" — {'; '.join(result['reasons'])}" if result["reasons"] else ""), flush=True)
    return result


def stop_group(proc):
    try:
        os.killpg(proc.pid, signal.SIGTERM)
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            os.killpg(proc.pid, signal.SIGKILL); proc.wait()
    except ProcessLookupError:
        pass


def phase(name, suites, env, results, url="http://127.0.0.1:3123/studio/local/vehicle"):
    # Use separate builds: setting the public key during guest builds changes route behavior.
    print(f"== {name}: building", flush=True)
    with (ART / "logs" / (name + "-build.log")).open("w") as log:
        subprocess.run(["npm", "run", "build"], cwd=ROOT, env=env, stdout=log,
                       stderr=subprocess.STDOUT, check=True, timeout=600)
    with (ART / "logs" / (name + "-server.log")).open("w") as log:
        server = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "-p", "3123"],
                                  cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT,
                                  start_new_session=True)
        try:
            wait_ready(server, url)
            for suite in suites:
                results.append(run_suite(suite, env))
        finally:
            stop_group(server)


def wait_ready(server, url, seconds=120):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if server.poll() is not None:
            raise RuntimeError("Next.js server exited before it was ready")
        try:
            with urlopen(url, timeout=3) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(1)
    raise RuntimeError("Next.js readiness timeout")


def summarize(results, errors, evidence_errors):
    expected = GUEST + AUTH
    missing = sorted(set(expected) - {r["suite"] for r in results})
    legacy = sum(r["passed"] for r in results if r["suite"] in LEGACY + AUTH)
    total = sum(r["passed"] for r in results)
    problems = list(errors) + list(evidence_errors)
    problems += [f"missing suite: {m}" for m in missing]
    if legacy < MIN_LEGACY:
        problems.append(f"legacy checks {legacy} < {MIN_LEGACY}")
    if total < MIN_TOTAL:
        problems.append(f"total checks {total} < {MIN_TOTAL}")
    problems += [f"{r['suite']}: {'; '.join(r['reasons'])}" for r in results if r["status"] != "passed"]
    return dict(status="failed" if problems else "passed", problems=problems, commit=commit_sha(),
                visual_review=visual_review(), legacy_passed=legacy,
                legacy_minimum=MIN_LEGACY, total_passed=total, total_minimum=MIN_TOTAL,
                missing_suites=missing, results=results,
                signed_in_acceptance="NOT RUN — separately authorized staging test",
                hardware_fps_acceptance="NOT RUN — software renderer; use tests/browser/fps_probe.py on a GPU")


def commit_sha():
    if os.environ.get("GITHUB_SHA"):
        return os.environ["GITHUB_SHA"]
    try:
        return subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True, timeout=10).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return "unknown"


def visual_review():
    """Hashes and renderer for every baseline/current/diff image a failing visual check produced,
    so the owner can tie a reviewed image to the exact file before approving a baseline change."""
    folder = ART / "screenshots" / "dashboard_checks" / "visual-review"
    log = ART / "logs" / "dashboard_checks.py.log"
    renderer = None
    if log.is_file():
        m = re.search(r"current renderer: ([^;]+);", log.read_text(encoding="utf-8", errors="replace"))
        renderer = m.group(1).strip() if m else None
    files = sorted(folder.glob("*.png")) if folder.is_dir() else []
    return dict(renderer=renderer, files=[dict(file=f.name, size=png_size(f), bytes=f.stat().st_size,
                                               sha256=hashlib.sha256(f.read_bytes()).hexdigest()) for f in files])


def write_report(report):
    ART.mkdir(parents=True, exist_ok=True)
    (ART / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    REPORT.mkdir(exist_ok=True)
    # This is a custom Python suite report, not a native @playwright/test HTML report.
    rows = "".join(f"<tr><td>{html.escape(r['suite'])}</td><td>{r['status']}</td><td>{r['passed']}/{r['minimum']}</td>"
                   f"<td>{html.escape('; '.join(r['reasons']))}</td></tr>" for r in report["results"])
    (REPORT / "index.html").write_text(
        "<!doctype html><meta charset='utf-8'><title>Browser CI</title>"
        f"<h1>Browser regression: {report['status'].upper()}</h1>"
        f"<p>Total {report['total_passed']} (min {report['total_minimum']}); legacy {report['legacy_passed']} (min {report['legacy_minimum']})</p>"
        "<table border=1 cellpadding=4><tr><th>Suite</th><th>Status</th><th>Passed/min</th><th>Reasons</th></tr>" + rows + "</table>"
        "<h2>Problems</h2><pre>" + html.escape("\n".join(report["problems"]) or "none") + "</pre>"
        "<h2>Raw</h2><pre>" + html.escape(json.dumps(report, indent=2)) + "</pre>", encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "results"}, indent=2), flush=True)
    return 0 if report["status"] == "passed" else 1


def preflight():
    errors = []
    if os.environ.get("UPDATE_BASELINES") == "1":
        errors.append("CI cannot update visual baselines (UPDATE_BASELINES=1)")
    # Refuse local dotenv files so guest and auth fixtures never use hosted credentials.
    if any(p.is_file() and p.name != ".env.example" for p in ROOT.glob(".env*")):
        errors.append("Use a clean checkout without .env files")
    errors += [f"baseline: {e}" for e in check_pngs(BASELINES, BASELINE_FILES)]
    return errors


def main():
    (ART / "logs").mkdir(parents=True, exist_ok=True)
    errors = preflight()
    results = []
    if errors:
        return write_report(summarize(results, errors, []))
    env = {k: v for k, v in os.environ.items() if not k.startswith("NEXT_PUBLIC_SUPABASE_")}
    env["NEXT_TELEMETRY_DISABLED"] = "1"
    for name, suites, phase_env in [
        ("guest", GUEST, env),
        ("signed-out", AUTH, dict(env, NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321",
                                 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="ci-placeholder-publishable-key"))]:
        try:
            phase(name, suites, phase_env, results)
        except Exception as exc:  # build or server failure: record it, keep running the other phase
            errors.append(f"{name}: {exc}")
    evidence = check_pngs(ART / "screenshots", EVIDENCE)
    return write_report(summarize(results, errors, evidence))


if __name__ == "__main__":
    sys.exit(main())
