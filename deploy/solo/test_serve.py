import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path

from serve import BOARD_CSP, HOST, MARKER, RUNNER, RUNNER_CSP, SoloServer
from widget_ai import GENERATE_PATH, MAX_BODY, STATUS_PATH, WidgetAI
from test_widget_ai import ENV, HTML, task, ollama_result
from unittest.mock import Mock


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

    def request(self, path, method="GET", headers=None, body=None):
        with_connection = http.client.HTTPConnection(HOST, self.server.server_port, timeout=5)
        try:
            with_connection.request(method, path, body=body, headers=headers or {})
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

    def test_scoped_api_and_origin(self):
        transport = Mock(return_value=ollama_result())
        self.server.ai = WidgetAI(ENV, transport)
        origin = f"http://127.0.0.1:{self.server.server_port}"
        self.assertEqual(self.request(STATUS_PATH)[0], 403)
        status, headers, body = self.request(STATUS_PATH, headers={"X-TutorBoard-AI": "1"})
        self.assertEqual(status, 200)
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertNotIn(b"fake-secret", body)
        token = json.loads(body)["token"]
        good = {"Origin": origin, "X-TutorBoard-AI": token, "Content-Type": "application/json"}
        data = json.dumps(task())
        for headers in (
            {**good, "Origin": "null"}, {**good, "Origin": "https://foreign.test"},
            {**good, "Host": "foreign.test"}, {**good, "X-TutorBoard-AI": "wrong"},
            {**good, "Sec-Fetch-Site": "cross-site"},
        ):
            self.assertEqual(self.request(GENERATE_PATH, "POST", headers, data)[0], 403)
        self.assertEqual(self.request(GENERATE_PATH, "POST", {**good, "Content-Type": "text/plain"}, data)[0], 400)
        self.assertEqual(self.request(GENERATE_PATH, "POST", {**good, "Content-Length": str(MAX_BODY + 1)}, "")[0], 413)
        self.assertEqual(self.request(GENERATE_PATH, "POST", good, "{")[0], 400)
        transport.assert_not_called()
        status, headers, body = self.request(GENERATE_PATH, "POST", good, data)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"source": HTML})
        transport.assert_called_once()
        revision = json.dumps(task(contextSource=HTML))
        status, _, body = self.request(GENERATE_PATH, "POST", good, revision)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"source": HTML})
        self.assertEqual(json.loads(transport.call_args.args[1]["messages"][-1]["content"])["existingMarkup"], HTML)
        self.assertEqual(transport.call_count, 2)


if __name__ == "__main__":
    unittest.main()
