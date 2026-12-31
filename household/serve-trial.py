"""Serve the household Eagle trial on loopback behind a private HTTPS proxy."""
import argparse
import datetime as dt
import io
import json
import mimetypes
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import re
import tempfile
from urllib.parse import parse_qs, quote, urlsplit
import uuid
import zipfile

MAX_BYTES = 256 * 1024 * 1024
MAX_STORE = 2 * 1024 * 1024 * 1024


def validate_archive(body):
    with zipfile.ZipFile(io.BytesIO(body)) as archive:
        items = archive.infolist()
        if len(items) > 20000 or sum(item.file_size for item in items) > MAX_BYTES:
            raise ValueError("Expanded archive exceeds trial limit")
        metadata = archive.getinfo("project.json")
        if metadata.file_size > 64 * 1024 * 1024:
            raise ValueError("Project metadata exceeds trial limit")
        data = json.loads(archive.read(metadata))
        if data.get("format") != "eagle-household-1" or not isinstance(data.get("project", {}).get("scenes"), list):
            raise ValueError("Invalid project format")
        # Check CRC and frame presence before accepting a shared snapshot.
        if archive.testzip() is not None:
            raise ValueError("Corrupt archive")
        return str(data["project"].get("title", "Untitled"))[:100]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(args[2].webroot), **kwargs)

    def list_directory(self, path):
        self.send_error(403)
        return None

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def valid_host(self):
        host = urlsplit("//" + self.headers.get("Host", "")).hostname
        return host in {"localhost", "127.0.0.1"} | set(getattr(self.server, "allowed_hosts", []))

    def json_response(self, data, code=200):
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def image_source(self):
        root = getattr(self.server, "image_root", None)
        if root is None:
            raise ValueError("A homelab image folder has not been configured on this server.")
        relative = parse_qs(urlsplit(self.path).query).get("path", [""])[0]
        target = (root / relative).resolve()
        if not target.is_relative_to(root):
            raise ValueError("Folder is outside the configured image source.")
        return root, target

    def image_request(self, route):
        try:
            root, target = self.image_source()
            allowed = {".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif"}
            if route == "/lab/folders":
                folders = [{"name": root.name, "path": ""}]
                folders.extend({"name": path.name, "path": path.relative_to(root).as_posix()}
                               for path in sorted(root.iterdir()) if path.is_dir() and path.resolve().is_relative_to(root))
                return self.json_response(folders[:200])
            if route == "/lab/folder":
                if not target.is_dir():
                    raise ValueError("Image folder does not exist.")
                files = []
                total = 0
                for count, path in enumerate(target.rglob("*")):
                    if count > 10000:
                        raise ValueError("Choose a smaller folder (10,000 entry trial limit).")
                    if not path.is_file() or path.suffix.lower() not in allowed:
                        continue
                    if not path.resolve().is_relative_to(root):
                        raise ValueError("An image resolves outside the configured image source.")
                    total += path.stat().st_size
                    if total > MAX_BYTES:
                        raise ValueError("Image folder exceeds the 256 MB trial limit.")
                    relative = path.relative_to(root).as_posix()
                    files.append({"name": path.name, "relativePath": relative,
                                  "size": path.stat().st_size, "url": "/lab/image?path=" + quote(relative, safe="")})
                return self.json_response(files)
            if not target.is_file() or target.suffix.lower() not in allowed:
                return self.send_error(404)
            if target.stat().st_size > MAX_BYTES:
                return self.send_error(413)
            self.send_response(200)
            self.send_header("Content-Type", mimetypes.guess_type(target.name)[0] or "application/octet-stream")
            self.send_header("Content-Length", str(target.stat().st_size))
            self.end_headers()
            with target.open("rb") as stream:
                while chunk := stream.read(1024 * 1024):
                    self.wfile.write(chunk)
        except (ValueError, OSError) as error:
            return self.json_response({"error": str(error)}, 400)

    def do_GET(self):
        if not self.valid_host():
            return self.send_error(403)
        path = urlsplit(self.path).path
        if path in {"/lab/folders", "/lab/folder", "/lab/image"}:
            return self.image_request(path)
        if path == "/lab/projects":
            result = []
            for item in sorted(self.server.store.glob("*.json"), reverse=True):
                try:
                    result.append(json.loads(item.read_text()))
                except (ValueError, OSError):
                    pass
            return self.json_response(sorted(result, key=lambda item: item["created"], reverse=True))
        match = re.fullmatch(r"/lab/projects/([a-f0-9]{32})", path)
        if match:
            target = self.server.store / (match[1] + ".zip")
            if not target.is_file():
                return self.send_error(404)
            self.send_response(200)
            self.send_header("Content-Type", "application/zip")
            self.send_header("Content-Length", str(target.stat().st_size))
            self.end_headers()
            with target.open("rb") as stream:
                while chunk := stream.read(1024 * 1024):
                    self.wfile.write(chunk)
            return
        if path.startswith("/lab/"):
            return self.send_error(404)
        return super().do_GET()

    def do_POST(self):
        if not self.valid_host() or urlsplit(self.path).path != "/lab/projects":
            return self.send_error(403)
        origin = self.headers.get("Origin")
        if not origin or urlsplit(origin).netloc != self.headers.get("Host"):
            return self.send_error(403, "Same-origin request required")
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_BYTES:
                return self.send_error(413)
            if sum(p.stat().st_size for p in self.server.store.glob("*.zip")) + size > MAX_STORE:
                return self.send_error(507, "Trial snapshot quota reached")
            self.connection.settimeout(60)
            body = self.rfile.read(size)
            if len(body) != size:
                raise ValueError("Incomplete upload")
            title = validate_archive(body)
            key = uuid.uuid4().hex
            target = self.server.store / (key + ".zip")
            # Atomic publish; no archive extraction and no user-controlled paths.
            with tempfile.NamedTemporaryFile(dir=self.server.store, delete=False) as stream:
                temporary = Path(stream.name)
                stream.write(body)
            os.replace(temporary, target)
            record = {"id": key, "title": title, "created": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "bytes": size}
            (self.server.store / (key + ".json")).write_text(json.dumps(record))
            return self.json_response(record, 201)
        except (ValueError, KeyError, zipfile.BadZipFile) as error:
            return self.json_response({"error": str(error)}, 400)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--webroot", type=Path, default=Path(__file__).resolve().parent.parent / "out/web")
    parser.add_argument("--store", type=Path, default=Path(__file__).parent / "shared-projects")
    parser.add_argument("--image-root", type=Path, help="Read-only, operator-selected homelab/NAS image source")
    parser.add_argument("--allowed-host", action="append", default=[], help="Additional trusted proxy hostname; repeat for multiple hosts")
    args = parser.parse_args()
    args.store.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    server.allowed_hosts = [host.lower() for host in args.allowed_host]
    server.webroot = args.webroot.resolve()
    server.store = args.store.resolve()
    server.image_root = args.image_root.resolve() if args.image_root else None
    print(f"Eagle trial: http://127.0.0.1:{args.port}/", flush=True)
    server.serve_forever()
