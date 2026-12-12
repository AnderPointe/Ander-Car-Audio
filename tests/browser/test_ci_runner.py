import unittest
from run_ci import assess

class RunnerTests(unittest.TestCase):
    def test_pass(self):
        self.assertEqual(assess("sprint2a_checks.py", "PASS  check\nCONSOLE ISSUES: 0", 0)["status"], "passed")
    def test_printed_failure_fails_even_with_zero_exit(self):
        self.assertEqual(assess("sprint2a_checks.py", "PASS  one\nFAIL  two\nCONSOLE ISSUES: 0", 0)["status"], "failed")
    def test_console_errors_fail(self):
        self.assertEqual(assess("sprint2b_checks.py", "PASS  one\nCONSOLE ERRORS: ['error']", 0)["status"], "failed")
    def test_no_summary_fails_legacy(self):
        self.assertEqual(assess("sprint3a_checks.py", "PASS  one", 0)["status"], "failed")
    def test_nonzero_exit_fails(self):
        self.assertEqual(assess("auth_checks.py", "PASS  one\nPAGE ERRORS: 0", 1)["status"], "failed")
    def test_missing_checks_fail(self):
        self.assertEqual(assess("manufacturer_checks.py", "PASS  one", 0)["status"], "failed")

if __name__ == "__main__":
    unittest.main()
