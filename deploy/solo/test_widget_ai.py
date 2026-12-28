import base64
import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest.mock import Mock, patch

from widget_ai import (
    OLLAMA_URL, YANDEX_URL,
    GatewayError, WidgetAI, extract_markup, request_json,
)


HTML = "<html><body>ok</body></html>"
SVG = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>'
IMAGE = {"mime": "image/png", "base64": base64.b64encode(b"\x89PNG\r\n\x1a\nrest").decode()}
ENV = {"TUTORBOARD_OLLAMA_MODEL": "qwen3:8b", "TUTORBOARD_OLLAMA_VISION": "1",
       "YANDEX_API_KEY": "fake-secret", "YANDEX_FOLDER_ID": "folder",
       "YANDEX_MODEL": "configured/model", "TUTORBOARD_YANDEX_VISION": "1"}


def ollama_result(source=HTML):
    return {"done": True, "done_reason": "stop", "message": {"content": source}}


def task(**updates):
    return {"provider": "ollama", "prompt": "Solve", "format": "auto",
            "image": None, "cloudConsent": False, **updates}


class GatewayTest(unittest.TestCase):
    def setUp(self):
        self.transport = Mock(return_value=ollama_result())
        self.ai = WidgetAI(ENV, self.transport)

    def test_local_image_and_text(self):
        self.assertEqual(self.ai.generate(task(image=IMAGE)), {"source": HTML})
        url, payload, headers = self.transport.call_args.args
        self.assertEqual(url, OLLAMA_URL)
        self.assertEqual(headers, {})
        self.assertEqual(payload["messages"][-1], {"role": "user", "content": "Solve",
                                                    "images": [IMAGE["base64"]]})
        self.assertNotIn("fake-secret", json.dumps(self.ai.status()))

    def test_cloud_requires_consent_and_passes_configured_image(self):
        with self.assertRaises(GatewayError) as error:
            self.ai.generate(task(provider="yandex", image=IMAGE))
        self.assertEqual(error.exception.status, 403)
        self.transport.assert_not_called()
        self.transport.return_value = {"status": "completed", "output": [
            {"type": "reasoning"},
            {"type": "message", "content": [{"type": "output_text", "text": SVG}]},
        ]}
        result = self.ai.generate(task(provider="yandex", prompt="", image=IMAGE,
                                       cloudConsent=True, format="svg"))
        self.assertEqual(result["source"], SVG)
        url, payload, headers = self.transport.call_args.args
        self.assertEqual(url, YANDEX_URL)
        self.assertEqual(payload["model"], "gpt://folder/configured/model")
        self.assertFalse(payload["store"])
        self.assertEqual(payload["input"][0]["content"][1]["image_url"],
                         "data:image/png;base64," + IMAGE["base64"])
        self.assertEqual(headers["Authorization"], "Bearer fake-secret")

    def test_bad_inputs_never_call_provider(self):
        for request in (
            task(prompt=" "), task(prompt="x"*8001), task(provider="other"),
            task(image={"mime": "image/svg+xml", "base64": IMAGE["base64"]}),
            task(image={"mime": "image/png", "base64": "not-base64"}),
            task(image={"mime": "image/jpeg", "base64": IMAGE["base64"]}),
            task(url="http://evil.test"), task(format="text"),
        ):
            with self.subTest(request=request), self.assertRaises(GatewayError):
                self.ai.generate(request)
        self.transport.assert_not_called()

    def test_missing_configuration_vision_and_cloud_tag(self):
        for env, request in (
            ({}, task(image=IMAGE)),
            ({}, task(provider="yandex", cloudConsent=True)),
            ({"TUTORBOARD_OLLAMA_MODEL": "qwen3:cloud"}, task()),
        ):
            with self.assertRaises(GatewayError):
                WidgetAI(env, self.transport).generate(request)
        self.transport.assert_not_called()

    def test_incomplete_output_and_slot_release(self):
        self.transport.return_value = {"done": True, "done_reason": "length",
                                       "message": {"content": HTML}}
        with self.assertRaises(GatewayError):
            self.ai.generate(task())
        self.transport.return_value = ollama_result("not markup")
        with self.assertRaises(GatewayError):
            self.ai.generate(task())
        self.transport.return_value = ollama_result()
        self.assertEqual(self.ai.generate(task())["source"], HTML)

    def test_one_generation_at_a_time(self):
        entered, finish = threading.Event(), threading.Event()

        def transport(*args):
            entered.set()
            if not finish.wait(3):
                raise AssertionError("test timed out")
            return ollama_result()

        ai = WidgetAI(ENV, transport)
        result = []
        thread = threading.Thread(target=lambda: result.append(ai.generate(task())))
        thread.start()
        try:
            self.assertTrue(entered.wait(2))
            with self.assertRaises(GatewayError) as error:
                ai.generate(task())
            self.assertEqual(error.exception.status, 429)
        finally:
            finish.set()
            thread.join(3)
        self.assertEqual(result, [{"source": HTML}])

    def test_markup_contract(self):
        self.assertEqual(extract_markup("```svg\n" + SVG + "\n```", "auto"), SVG)
        for value, requested in (("Some text " + HTML, "auto"), (HTML, "svg"),
                                 ("<html>incomplete", "html"),
                                 ("<html>" + "x"*100000 + "</html>", "auto")):
            with self.assertRaises(GatewayError):
                extract_markup(value, requested)


class TransportTest(unittest.TestCase):
    def test_real_http_transport_never_reissues_redirect(self):
        requests = []

        class FakeProvider(BaseHTTPRequestHandler):
            def do_POST(self):
                requests.append(self.path)
                self.rfile.read(int(self.headers["Content-Length"]))
                if self.path == "/redirect":
                    self.send_response(307)
                    self.send_header("Location", "/secret-target")
                    self.end_headers()
                else:
                    body = json.dumps(ollama_result()).encode()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)

        with ThreadingHTTPServer(("127.0.0.1", 0), FakeProvider) as server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}"
                with patch("widget_ai.OLLAMA_URL", base + "/redirect"):
                    with self.assertRaises(GatewayError):
                        request_json(base + "/redirect", {"data": "private"}, {})
                with patch("widget_ai.OLLAMA_URL", base + "/chat"):
                    self.assertEqual(request_json(base + "/chat", {}, {}), ollama_result())
                self.assertEqual(requests, ["/redirect", "/chat"])
            finally:
                server.shutdown()
                thread.join()
