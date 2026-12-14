"""Run ALL legacy browser suites against isolated production builds; fail closed."""
import html
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import time
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "artifacts" / "browser"
REPORT = ROOT / "playwright-report"
LEGACY = ["sprint2a_checks.py", "sprint2b_checks.py", "sprint3a_checks.py",
          "sprint3b_checks.py", "sprint3c_checks.py", "dashboard_checks.py"]
GUEST = LEGACY + ["manufacturer_checks.py", "responsive_checks.py", "acrylic_window_checks.py"]
AUTH = ["auth_checks.py"]
MIN_LEGACY = 178

def assess(name, log, code):
    passed = len(re.findall(r"^PASS\s+", log, re.M))
    failed = len(re.findall(r"^FAIL\s+", log, re.M))
    issues = sum(map(int, re.findall(r"^(?:CONSOLE ISSUES|PAGE ERRORS):\s*(\d+)", log, re.M)))
    console = re.findall(r"^CONSOLE ERRORS:\s*(.*)$", log, re.M)
    issues += sum(value.strip() != "[]" for value in console)
    minimum = 9 if name == "manufacturer_checks.py" else 26 if name == "responsive_checks.py" else 17 if name == "acrylic_window_checks.py" else 1
    summary_required = name in LEGACY + AUTH
    summary_present = bool(re.search(r"^(?:CONSOLE ISSUES|PAGE ERRORS|CONSOLE ERRORS):", log, re.M))
    ok = code == 0 and not failed and not issues and passed >= minimum and (summary_present or not summary_required)
    return dict(suite=name, passed=passed, failed=failed, console_issues=issues,
                exit_code=code, status="passed" if ok else "failed")

def run_suite(name, env):
    folder = ART / "screenshots" / Path(name).stem
    folder.mkdir(parents=True, exist_ok=True)
    suite_env = dict(env, BROWSER_ARTIFACT_DIR=str(folder), SHOWROOM_DIR=str(folder))
    path = ART / "logs" / (name + ".log")
    try:
        r = subprocess.run([sys.executable, str(ROOT / "tests/browser" / name)], cwd=ROOT,
                           env=suite_env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           text=True, timeout=360)
        log, code = r.stdout, r.returncode
    except subprocess.TimeoutExpired as exc:
        log = (exc.stdout or b"").decode(errors="replace") + "\nSUITE TIMED OUT"
        code = 124
    path.write_text(log, encoding="utf-8")
    print(log, flush=True)
    return assess(name, log, code)

def phase(name, suites, env, results):
    # Use separate builds: setting the public key during guest builds changes route behavior.
    with (ART / "logs" / (name + "-build.log")).open("w") as log:
        subprocess.run(["npm", "run", "build"], cwd=ROOT, env=env, stdout=log,
                       stderr=subprocess.STDOUT, check=True, timeout=420)
    with (ART / "logs" / (name + "-server.log")).open("w") as log:
        server = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "-p", "3123"],
                                  cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT,
                                  start_new_session=True)
        try:
            deadline = time.monotonic() + 120
            while time.monotonic() < deadline:
                if server.poll() is not None:
                    raise RuntimeError("Next.js server exited")
                try:
                    with urlopen("http://127.0.0.1:3123/studio/local/vehicle", timeout=3) as response:
                        if response.status == 200:
                            break
                except OSError:
                    time.sleep(1)
            else:
                raise RuntimeError("Next.js readiness timeout")
            for suite in suites:
                results.append(run_suite(suite, env))
        finally:
            try:
                os.killpg(server.pid, signal.SIGTERM)
                server.wait(timeout=15)
            except subprocess.TimeoutExpired:
                os.killpg(server.pid, signal.SIGKILL)
                server.wait()
            except ProcessLookupError:
                pass

def write_report(results, errors):
    legacy_count = sum(r["passed"] for r in results if r["suite"] in LEGACY + AUTH)
    expected = set(GUEST + AUTH)
    missing = sorted(expected - {r["suite"] for r in results})
    ok = not errors and not missing and legacy_count >= MIN_LEGACY and all(r["status"] == "passed" for r in results)
    report = dict(status="passed" if ok else "failed", legacy_passed=legacy_count,
                  legacy_minimum=MIN_LEGACY, missing_suites=missing, errors=errors,
                  results=results, signed_in_acceptance="NOT RUN — separately authorized staging test")
    (ART / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    REPORT.mkdir(exist_ok=True)
    # This is a custom Python suite report, not a native @playwright/test HTML report.
    (REPORT / "index.html").write_text("<!doctype html><meta charset='utf-8'><title>Browser CI</title>"
        "<h1>Python Playwright regression report</h1><pre>" + html.escape(json.dumps(report, indent=2)) + "</pre>", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0 if ok else 1

def main():
    (ART / "logs").mkdir(parents=True, exist_ok=True)
    results, errors = [], []
    if os.environ.get("UPDATE_BASELINES") == "1":
        errors.append("CI cannot update visual baselines")
        return write_report(results, errors)
    # Refuse local dotenv files so guest and auth fixtures never use hosted credentials.
    if any(p.is_file() and p.name != ".env.example" for p in ROOT.glob(".env*")):
        errors.append("Use a clean checkout without .env files")
        return write_report(results, errors)
    env = {k:v for k,v in os.environ.items() if not k.startswith("NEXT_PUBLIC_SUPABASE_")}
    env["NEXT_TELEMETRY_DISABLED"] = "1"
    for name, suites, phase_env in [
        ("guest", GUEST, env),
        ("signed-out", AUTH, dict(env, NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321",
                                 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="ci-placeholder-publishable-key"))]:
        try:
            phase(name, suites, phase_env, results)
        except Exception as exc:
            errors.append(name + ": " + str(exc))
    return write_report(results, errors)

if __name__ == "__main__":
    sys.exit(main())
