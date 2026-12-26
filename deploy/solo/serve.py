"""Serve the Solo build on a stable, loopback-only browser origin."""

import argparse
import json
import mimetypes
import shutil
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

HOST = "127.0.0.1"
PORT = 4178
RUNNER = "assets/html-widget-runner.html"
MARKER = {"profile": "solo", "serverSync": False, "sharedHtmlWidgets": False}
BOARD_CSP = (
    "default-src 'self'; base-uri 'self'; connect-src 'self'; font-src 'self'; "
    "frame-src 'self'; frame-ancestors 'none'; img-src 'self' data: blob:; "
    "object-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self' blob:; "
    "form-action 'none'"
)
RUNNER_CSP = (
    "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; "
    "style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; "
    "font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; "
    "base-uri 'none'; form-action 'none'; worker-src 'none'; frame-ancestors 'self'"
)


class SoloServer(ThreadingHTTPServer):
    def __init__(self, dist: Path, port: int = PORT):
        self.dist = dist.resolve(strict=True)
        if json.loads((self.dist / "solo-release.json").read_text(encoding="utf-8")) != MARKER:
            raise ValueError("Expected an isolated Solo build; run npm run build:solo.")
        for path in ("index.html", RUNNER):
            if not (self.dist / path).is_file():
                raise ValueError(f"Missing Solo build file: {path}")
        super().__init__((HOST, port), SoloHandler)


class SoloHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        self._serve(body=True)

    def do_HEAD(self):
        self._serve(body=False)

    def _serve(self, body: bool):
        # Deny foreign Host headers, including DNS-rebinding requests.
        if self.headers.get_all("Host") != [f"{HOST}:{self.server.server_port}"]:
            self.send_error(403)
            return
        try:
            url = urlsplit(self.path)
            path = unquote(url.path, errors="strict")
            if (
                url.scheme or url.netloc or not path.startswith("/")
                or "\\" in path or "\x00" in path
                or any(part in (".", "..") for part in path.split("/"))
            ):
                self.send_error(404)
                return
            relative = "index.html" if path == "/" else path[1:]
            candidate = (self.server.dist / relative).resolve(strict=True)
            if not candidate.is_relative_to(self.server.dist) or not candidate.is_file():
                self.send_error(404)
                return
            with candidate.open("rb") as source:
                self.send_response(200)
                content_type = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
                if candidate.suffix == ".js":
                    content_type = "text/javascript"
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(candidate.stat().st_size))
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("Referrer-Policy", "no-referrer")
                runner = candidate == self.server.dist / RUNNER
                self.send_header("Content-Security-Policy", RUNNER_CSP if runner else BOARD_CSP)
                self.send_header("X-Frame-Options", "SAMEORIGIN" if runner else "DENY")
                self.end_headers()
                if body:
                    shutil.copyfileobj(source, self.wfile)
        except (FileNotFoundError, NotADirectoryError, PermissionError, UnicodeError, ValueError):
            self.send_error(404)
        except (BrokenPipeError, ConnectionResetError):
            # Browser closed a request; the server remains available.
            return


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", type=Path, default=Path(__file__).resolve().parent / "dist")
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--open", action="store_true", help="Open the default browser")
    args = parser.parse_args()
    with SoloServer(args.dist, args.port) as server:
        url = f"http://{HOST}:{server.server_port}/"
        print(f"TutorBoard Solo: {url}", flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
