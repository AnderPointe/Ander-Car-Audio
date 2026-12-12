"""The expected-404 allowance is exact: one URL, one confirmed status, consumed once."""
import unittest
from types import SimpleNamespace as NS

from browser_support import ExpectedErrors

URL = "http://localhost:3123/studio/someone-else/vehicle"
MSG = "Failed to load resource: the server responded with a status of 404 (Not Found)"


def msg(url, text=MSG):
    return NS(type="error", text=text, location={"url": url})


class ExpectedErrorsTests(unittest.TestCase):
    def setUp(self):
        self.e = ExpectedErrors(); self.e.expect(URL, 404)

    def test_allowed_after_confirmed_404(self):
        self.e.on_response(NS(url=URL, status=404))
        self.assertTrue(self.e.is_expected(msg(URL)))

    def test_not_allowed_without_observed_response(self):
        self.assertFalse(self.e.is_expected(msg(URL)))

    def test_wrong_status_not_allowed(self):
        self.e.on_response(NS(url=URL, status=500))
        self.assertFalse(self.e.is_expected(msg(URL, MSG.replace("404 (Not Found)", "500 (Internal Server Error)"))))

    def test_consumed_once(self):
        self.e.on_response(NS(url=URL, status=404))
        self.assertTrue(self.e.is_expected(msg(URL)))
        self.assertFalse(self.e.is_expected(msg(URL)))

    def test_other_urls_still_fail(self):
        self.e.on_response(NS(url=URL, status=404))
        for other in [URL + "/extra", URL + "?x=1", "http://localhost:3123/studio/someone-else/garage",
                      "http://localhost:3123/_next/static/missing.js", ""]:
            self.assertFalse(self.e.is_expected(msg(other)), other)

    def test_other_errors_on_same_url_still_fail(self):
        self.e.on_response(NS(url=URL, status=404))
        self.assertFalse(self.e.is_expected(msg(URL, "Uncaught TypeError: x is undefined")))

    def test_attach_records_only_unexpected(self):
        handlers = {}
        page = NS(on=lambda ev, fn: handlers.__setitem__(ev, fn))
        recorded = []
        self.e.attach(page, recorded.append)
        handlers["response"](NS(url=URL, status=404))
        handlers["console"](msg(URL))
        handlers["console"](msg("http://localhost:3123/_next/static/missing.js"))
        handlers["console"](NS(type="warning", text="w", location={}))
        self.assertEqual(len(recorded), 1)
        self.assertIn("error", recorded[0])


if __name__ == "__main__":
    unittest.main()
