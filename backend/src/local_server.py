"""Local HTTP dev server wrapping api_handler.py so the app works with zero AWS setup."""

from http.server import BaseHTTPRequestHandler, HTTPServer
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from api_handler import handle_request  # noqa: E402


class LocalApiHandler(BaseHTTPRequestHandler):
    def _dispatch(self, method: str) -> None:
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length).decode("utf-8") if length > 0 else None
        path = self.path.split("?")[0]
        res = handle_request(method, path, body)

        self.send_response(res["statusCode"])
        for k, v in res.get("headers", {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(res["body"].encode("utf-8"))

    def do_GET(self) -> None:
        self._dispatch("GET")

    def do_POST(self) -> None:
        self._dispatch("POST")

    def do_OPTIONS(self) -> None:
        self._dispatch("OPTIONS")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    server = HTTPServer(("127.0.0.1", port), LocalApiHandler)
    print(f"Clear Air Window local API listening on http://127.0.0.1:{port}")
    server.serve_forever()
