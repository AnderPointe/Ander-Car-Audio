"""Each failure condition the browser runner must catch actually fails it."""
import os
import struct
import sys
import tempfile
import unittest
import zlib
from pathlib import Path
from unittest import mock

import run_ci
from run_ci import assess, check_pngs, summarize, preflight, run_suite

GOOD = {name: "\n".join(f"PASS  check {i}" for i in range(n)) + "\nCONSOLE ISSUES: 0"
        for name, n in run_ci.MINIMUM.items()}


def png(path, w, h):
    raw = b"".join(b"\x00" + b"\x00" * (w * 3) for _ in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
                           + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def all_passing():
    return [assess(n, GOOD[n], 0) for n in run_ci.GUEST + run_ci.AUTH]


class Assess(unittest.TestCase):
    def test_pass(self):
        self.assertEqual(assess("sprint2a_checks.py", GOOD["sprint2a_checks.py"], 0)["status"], "passed")

    def test_nonzero_exit_fails(self):
        self.assertEqual(assess("auth_checks.py", GOOD["auth_checks.py"], 1)["status"], "failed")

    def test_printed_failure_fails_even_with_zero_exit(self):
        self.assertEqual(assess("sprint2a_checks.py", GOOD["sprint2a_checks.py"] + "\nFAIL  two", 0)["status"], "failed")

    def test_console_issue_count_fails(self):
        log = GOOD["sprint2b_checks.py"].replace("CONSOLE ISSUES: 0", "CONSOLE ISSUES: 1")
        self.assertEqual(assess("sprint2b_checks.py", log, 0)["status"], "failed")

    def test_console_error_list_fails(self):
        log = GOOD["sprint2b_checks.py"] + "\nCONSOLE ERRORS: ['error']"
        self.assertEqual(assess("sprint2b_checks.py", log, 0)["status"], "failed")

    def test_page_errors_fail(self):
        log = GOOD["auth_checks.py"].replace("CONSOLE ISSUES: 0", "PAGE ERRORS: 2")
        self.assertEqual(assess("auth_checks.py", log, 0)["status"], "failed")

    def test_missing_summary_fails(self):
        log = GOOD["sprint3a_checks.py"].replace("CONSOLE ISSUES: 0", "")
        self.assertEqual(assess("sprint3a_checks.py", log, 0)["status"], "failed")

    def test_below_required_count_fails(self):
        for name in ("manufacturer_checks.py", "responsive_checks.py", "dashboard_checks.py"):
            short = "\n".join(GOOD[name].splitlines()[1:])  # one check fewer
            self.assertEqual(assess(name, short, 0)["status"], "failed", name)

    def test_duplicate_lines_are_not_counted_twice(self):
        name = "sprint3c_checks.py"
        log = "\n".join(["PASS  same"] * run_ci.MINIMUM[name]) + "\nCONSOLE ISSUES: 0"
        r = assess(name, log, 0)
        self.assertEqual((r["passed"], r["status"]), (1, "failed"))

    def test_timeout_marker_fails(self):
        log = GOOD["sprint2a_checks.py"] + "\nSUITE TIMED OUT after 5s"
        self.assertEqual(assess("sprint2a_checks.py", log, 124)["status"], "failed")


class Summary(unittest.TestCase):
    def test_all_passing(self):
        self.assertEqual(summarize(all_passing(), [], [])["status"], "passed")

    def test_missing_suite_fails(self):
        r = summarize(all_passing()[1:], [], [])
        self.assertEqual(r["status"], "failed"); self.assertIn("sprint2a_checks.py", r["missing_suites"])

    def test_one_failed_suite_fails_run(self):
        results = all_passing(); results[3] = assess(results[3]["suite"], "FAIL  x\nCONSOLE ISSUES: 0", 0)
        self.assertEqual(summarize(results, [], [])["status"], "failed")

    def test_server_or_build_error_fails(self):
        self.assertEqual(summarize(all_passing(), ["guest: Next.js readiness timeout"], [])["status"], "failed")

    def test_missing_evidence_fails(self):
        self.assertEqual(summarize(all_passing(), [], ["missing or invalid PNG: x.png"])["status"], "failed")

    def test_totals_enforced(self):
        with mock.patch.object(run_ci, "MIN_TOTAL", 10 ** 6):
            self.assertEqual(summarize(all_passing(), [], [])["status"], "failed")
        with mock.patch.object(run_ci, "MIN_LEGACY", 10 ** 6):
            self.assertEqual(summarize(all_passing(), [], [])["status"], "failed")

    def test_required_minimums_meet_acceptance(self):
        legacy = sum(run_ci.MINIMUM[n] for n in run_ci.LEGACY + run_ci.AUTH)
        self.assertGreaterEqual(legacy, 178)
        self.assertGreaterEqual(sum(run_ci.MINIMUM.values()), 213)
        self.assertGreaterEqual(run_ci.MINIMUM["manufacturer_checks.py"], 9)
        self.assertGreaterEqual(run_ci.MINIMUM["responsive_checks.py"], 26)


class Evidence(unittest.TestCase):
    def test_png_checks(self):
        with tempfile.TemporaryDirectory() as d:
            png(Path(d) / "ok.png", 4, 3)
            png(Path(d) / "wrong.png", 4, 4)
            (Path(d) / "empty.png").write_bytes(b"")
            (Path(d) / "fake.png").write_bytes(b"not a png at all, just text....")
            self.assertEqual(check_pngs(d, {"ok.png": (4, 3)}), [])
            for rel in ("wrong.png", "empty.png", "fake.png", "absent.png"):
                self.assertEqual(len(check_pngs(d, {rel: (4, 3)})), 1, rel)

    def test_every_required_viewport_and_theme_is_listed(self):
        for device in run_ci.VIEWPORTS:
            for theme in ("light", "dark"):
                for surface in ("dashboard", "manufacturers"):
                    self.assertIn(f"responsive_checks/{device}/{theme}/{surface}.png", run_ci.EVIDENCE)


class Preflight(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); root = Path(self.tmp.name)
        self.base = root / "baselines"
        for name, (w, h) in run_ci.BASELINE_FILES.items():
            png(self.base / name, w, h)
        self.patches = [mock.patch.object(run_ci, "ROOT", root), mock.patch.object(run_ci, "BASELINES", self.base)]
        for p in self.patches: p.start()

    def tearDown(self):
        for p in self.patches: p.stop()
        self.tmp.cleanup()

    def test_clean_preflight(self):
        with mock.patch.dict(os.environ, {"UPDATE_BASELINES": ""}):
            self.assertEqual(preflight(), [])

    def test_update_baselines_refused(self):
        with mock.patch.dict(os.environ, {"UPDATE_BASELINES": "1"}):
            self.assertTrue(any("UPDATE_BASELINES" in e for e in preflight()))

    def test_missing_baseline_refused(self):
        (self.base / "dashboard-tablet.png").unlink()
        with mock.patch.dict(os.environ, {"UPDATE_BASELINES": ""}):
            self.assertTrue(any("dashboard-tablet.png" in e for e in preflight()))

    def test_env_file_refused(self):
        (Path(self.tmp.name) / ".env.local").write_text("X=1")
        with mock.patch.dict(os.environ, {"UPDATE_BASELINES": ""}):
            self.assertTrue(any(".env" in e for e in preflight()))


class SuiteProcess(unittest.TestCase):
    """run_suite streams output, keeps partial logs on timeout, and leaves no child process behind."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); root = Path(self.tmp.name)
        (root / "tests/browser").mkdir(parents=True)
        self.patches = [mock.patch.object(run_ci, "ROOT", root), mock.patch.object(run_ci, "ART", root / "art")]
        for p in self.patches: p.start()
        (root / "art/logs").mkdir(parents=True)
        self.root = root

    def tearDown(self):
        for p in self.patches: p.stop()
        self.tmp.cleanup()

    def suite(self, body):
        (self.root / "tests/browser/fake_checks.py").write_text(body)
        return "fake_checks.py"

    def test_hung_suite_times_out_keeps_log_and_kills_children(self):
        pidfile = self.root / "child.pid"
        name = self.suite(
            "import subprocess, sys, time\n"
            f"c = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(120)'])\n"
            f"open({str(pidfile)!r}, 'w').write(str(c.pid))\n"
            "print('PASS  before hang', flush=True)\n"
            "time.sleep(120)\n")
        r = run_suite(name, dict(os.environ), timeout=3)
        self.assertEqual((r["status"], r["exit_code"]), ("failed", 124))
        log = (self.root / "art/logs/fake_checks.py.log").read_text()
        self.assertIn("PASS  before hang", log); self.assertIn("SUITE TIMED OUT", log)
        child = int(pidfile.read_text())
        time.sleep(0.5)
        self.assertFalse(alive(child), "orphan child process survived the timeout")

    def test_crashing_suite_fails(self):
        r = run_suite(self.suite("print('PASS  x', flush=True)\nraise SystemExit(3)\n"), dict(os.environ), timeout=30)
        self.assertEqual((r["status"], r["exit_code"]), ("failed", 3))


def alive(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    try:  # a zombie is not alive
        return Path(f"/proc/{pid}/stat").read_text().split()[2] != "Z"
    except OSError:
        return False


import time  # noqa: E402  (used by SuiteProcess)

if __name__ == "__main__":
    unittest.main()
