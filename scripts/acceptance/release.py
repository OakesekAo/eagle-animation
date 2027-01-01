"""Run release behaviors against production assets with isolated snapshot stores."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time

ROOT = Path(__file__).resolve().parents[2]
SUITES = {
    "workspace": ("household/test-editor-workspace.py", "EAGLE_WORKSPACE_URL", "EAGLE_WORKSPACE_ARTIFACTS"),
    "controls": ("household/test-layer-controls.py", "EAGLE_CONTROLS_URL", "EAGLE_CONTROLS_ARTIFACTS"),
    "scopes": ("household/test-layer-scopes.py", "EAGLE_SCOPES_URL", "EAGLE_SCOPES_ARTIFACTS"),
    "background": ("household/test-background-placement.py", "EAGLE_PLACEMENT_URL", "EAGLE_PLACEMENT_ARTIFACTS"),
    "foreground": ("household/test-foreground-object.py", "EAGLE_FOREGROUND_URL", "EAGLE_FOREGROUND_ARTIFACTS"),
    "layers": ("household/test-multiple-layers.py", "EAGLE_LAYERS_URL", "EAGLE_LAYERS_ARTIFACTS"),
    "audio": ("scripts/acceptance/audio.py", "EAGLE_AUDIO_URL", "EAGLE_AUDIO_RESULTS"),
    "audio-wasm": ("scripts/acceptance/audio.py", "EAGLE_AUDIO_URL", "EAGLE_AUDIO_RESULTS"),
    "playback": ("scripts/acceptance/playback.py", "EAGLE_PLAYBACK_URL", None),
}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--suite", choices=SUITES, action="append", help="Repeat to select suites; default runs all.")
parser.add_argument("--artifacts", type=Path, default=ROOT / ".tmp-release-results")
args = parser.parse_args()
args.artifacts = args.artifacts.resolve()
args.artifacts.mkdir(parents=True, exist_ok=True)
if not (ROOT / "out/web/index.html").is_file():
    parser.error("Run npm run build:web first.")
spec = importlib.util.spec_from_file_location("household_server", ROOT / "household/serve-trial.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class QuietHandler(module.Handler):
    def log_message(self, format, *values):
        pass


summary = {"commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(), "suites": []}
for name in args.suite or SUITES:
    path, url_variable, artifacts_variable = SUITES[name]
    artifacts = args.artifacts / name
    artifacts.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=f"eagle-{name}-store-") as store:
        server = module.ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
        server.webroot = ROOT / "out/web"
        server.store = Path(store)
        server.allowed_hosts = []
        server.image_root = None
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        env = dict(os.environ)
        env[url_variable] = f"http://127.0.0.1:{server.server_port}/"
        if artifacts_variable:
            env[artifacts_variable] = str(artifacts)
        env.pop("EAGLE_AUDIO_WASM", None)
        if name == "audio-wasm":
            env["EAGLE_AUDIO_WASM"] = "1"
        started = time.monotonic()
        print(f"RUN {name}", flush=True)
        try:
            with (artifacts / "test.log").open("w", encoding="utf-8") as log:
                try:
                    result = subprocess.run([sys.executable, "-u", str(ROOT / path)], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT, timeout=360)
                    code = result.returncode
                except subprocess.TimeoutExpired:
                    log.write("\nFAIL: acceptance exceeded 360 seconds\n")
                    code = 124
            summary["suites"].append({"name": name, "passed": code == 0, "seconds": round(time.monotonic() - started, 1)})
            print((artifacts / "test.log").read_text(encoding="utf-8"), flush=True)
        finally:
            server.shutdown()
            server.server_close()
            thread.join()
    (args.artifacts / "summary.json").write_text(json.dumps(summary, indent=2))
    if code:
        raise SystemExit(code)
print("PASS all selected release behaviors", flush=True)
