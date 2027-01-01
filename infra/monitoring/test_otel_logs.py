"""Smoke-test the Collector config locally with synthetic Docker logs and OTLP."""
import base64
import gzip
import json
import os
import queue
import subprocess
import sys
import tempfile
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def smoke(collector):
    requests = queue.Queue()

    class Receiver(BaseHTTPRequestHandler):
        def do_POST(self):
            data = self.rfile.read(int(self.headers["Content-Length"]))
            if self.headers.get("Content-Encoding") == "gzip":
                data = gzip.decompress(data)
            requests.put((self.path, self.headers.get("Authorization"), data))
            self.send_response(200)
            self.send_header("Content-Type", "application/x-protobuf")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def log_message(self, *_):
            pass

    with tempfile.TemporaryDirectory() as temp, ThreadingHTTPServer(("127.0.0.1", 0), Receiver) as server:
        root = Path(temp)
        directory = root / "logs" / "fixture"
        directory.mkdir(parents=True)
        state = root / "state"
        state.mkdir()
        stamp = datetime.now(timezone.utc).isoformat()
        fixtures = [
            {
                "attrs": {"com.loba.otel.service": "loba-api"},
                "log": json.dumps({
                    "msg": "http_request", "level": "ERROR", "status": 503,
                    "duration_ms": 120, "route": "/api/v1/stops/{id}",
                    "token": "synthetic-secret",
                    "path": "/api/v1/stops/private-location",
                    "error": "synthetic-private-query",
                }),
            },
            {"attrs": {"com.loba.otel.service": "loba-prediction"}, "log": "ERROR: synthetic-private-body"},
            {"attrs": {"com.loba.otel.service": "unrelated"}, "log": "excluded-platform-event"},
            {"log": "excluded-untagged-event"},
        ]
        log = directory / "fixture-json.log"
        log.write_text("".join(json.dumps(row | {"time": stamp, "stream": "stdout"}) + "\n" for row in fixtures),
                       encoding="utf-8")
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        env = os.environ | {
            "LOBA_DOCKER_LOG_DIR": (root / "logs").as_posix(),
            "LOBA_OTEL_STORAGE": state.as_posix(),
            "LOBA_OTEL_ENVIRONMENT": "test",
            "GRAFANA_CLOUD_OTLP_ENDPOINT": f"http://127.0.0.1:{server.server_port}/otlp",
            "GRAFANA_CLOUD_INSTANCE_ID": "fixture",
        }
        secret = root / "grafana-cloud-token"
        secret.write_text("glc_fixture-token", encoding="utf-8")
        config = root / "otel-logs.yaml"
        config.write_text(
            Path(__file__).with_name("otel-logs.yaml").read_text(encoding="utf-8").replace(
                "/run/secrets/grafana_cloud_logs_token", secret.as_posix()
            ),
            encoding="utf-8",
        )
        with (root / "collector.log").open("w+b") as diagnostics, subprocess.Popen(
            [collector, f"--config={config}"], env=env, stdout=diagnostics, stderr=diagnostics
        ) as process:
            try:
                path, auth, payload = requests.get(timeout=15)
                assert path == "/otlp/v1/logs", path
                expected = "Basic " + base64.b64encode(b"fixture:glc_fixture-token").decode()
                assert auth == expected, "incorrect OTLP Basic authentication"
                for value in (b"loba-api", b"loba-prediction", b"http_request", b"http.status_code",
                              b"duration_ms", b"/api/v1/stops/{id}", b"container_event", b"ERROR"):
                    assert value in payload, f"missing {value!r}"
                for value in (b"synthetic-secret", b"private-location", b"synthetic-private-query",
                              b"synthetic-private-body", b"excluded-platform-event", b"excluded-untagged-event",
                              b"log.file.path", b"unrelated"):
                    assert value not in payload, f"sensitive or unrelated data exported: {value!r}"
            except queue.Empty as error:
                raise RuntimeError("Collector did not export an OTLP batch") from error
            finally:
                process.terminate()
                process.wait(timeout=5)
                if sys.exc_info()[0] is not None:
                    diagnostics.seek(0)
                    print(diagnostics.read().decode(errors="replace"), file=sys.stderr)
                server.shutdown()


if __name__ == "__main__":
    smoke(sys.argv[1])
    print("OTLP log export, authentication, metadata, and redaction passed.")
