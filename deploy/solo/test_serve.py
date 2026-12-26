import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path

from serve import BOARD_CSP, HOST, MARKER, RUNNER, RUNNER_CSP, SoloServer


class SoloServerTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.dist = root / "dist"
        (self.dist / "assets").mkdir(parents=True)
        (self.dist / "index.html").write_text("<h1>Solo</h1>")
        (self.dist / RUNNER).write_text("<script>1</script>")
        (self.dist / "assets/module.js").write_text("export {};")
        (self.dist / "solo-release.json").write_text(json.dumps(MARKER))
        (root / "private.txt").write_text("private")
        self.server = SoloServer(self.dist, 0)
        self.addCleanup(self.server.server_close)
        thread = threading.Thread(target=self.server.serve_forever)
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.server.shutdown)

    def request(self, path, method="GET", headers=None):
        with_connection = http.client.HTTPConnection(HOST, self.server.server_port, timeout=5)
        try:
            with_connection.request(method, path, headers=headers or {})
            response = with_connection.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            with_connection.close()

    def test_isolated_headers_and_loopback(self):
        self.assertEqual(self.server.server_address[0], HOST)
        status, headers, body = self.request("/")
        self.assertEqual(status, 200)
        self.assertEqual(body, b"<h1>Solo</h1>")
        self.assertEqual(headers["Content-Security-Policy"], BOARD_CSP)
        self.assertEqual(headers["X-Frame-Options"], "DENY")
        status, headers, body = self.request("/" + RUNNER)
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Security-Policy"], RUNNER_CSP)
        self.assertEqual(headers["X-Frame-Options"], "SAMEORIGIN")
        self.assertEqual(headers["Referrer-Policy"], "no-referrer")
        self.assertEqual(body, b"<script>1</script>")
        status, headers, body = self.request("/assets/module.js", method="HEAD")
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Type"], "text/javascript")
        self.assertEqual(body, b"")

    def test_no_api_directory_traversal_or_foreign_host(self):
        for path in ("/api/v1/boards", "/assets/", "/../private.txt", "/%2e%2e/private.txt",
                     "/%5c..%5cprivate.txt", "/b/remote-board", "/boards"):
            with self.subTest(path=path):
                self.assertEqual(self.request(path)[0], 404)
        self.assertEqual(self.request("/", headers={"Host": "example.test"})[0], 403)
        self.assertEqual(self.request("/", method="POST")[0], 501)

    def test_rejects_build_without_solo_marker(self):
        (self.dist / "solo-release.json").write_text('{"profile":"shared"}')
        with self.assertRaises(ValueError):
            SoloServer(self.dist, 0)


if __name__ == "__main__":
    unittest.main()
