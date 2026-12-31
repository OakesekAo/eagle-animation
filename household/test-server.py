import importlib.util
import io
import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen
import zipfile

spec = importlib.util.spec_from_file_location("trial", Path(__file__).with_name("serve-trial.py"))
trial = importlib.util.module_from_spec(spec)
spec.loader.exec_module(trial)


class SharedStorageTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        root = Path(self.directory.name)
        self.server = trial.ThreadingHTTPServer(("127.0.0.1", 0), trial.Handler)
        self.server.webroot = root
        self.server.store = root
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = f"http://127.0.0.1:{self.server.server_port}"

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.directory.cleanup()

    def archive(self):
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w") as archive:
            archive.writestr("project.json", json.dumps({"format": "eagle-household-1", "project": {"title": "Fixture", "scenes": []}}))
        return output.getvalue()

    def post(self, body, origin=None):
        return urlopen(Request(self.base + "/lab/projects", data=body, headers={"Origin": origin or self.base}), timeout=5)

    def test_snapshot_roundtrip_and_distinct_versions(self):
        body = self.archive()
        first = json.load(self.post(body))
        second = json.load(self.post(body))
        self.assertNotEqual(first["id"], second["id"])
        self.assertEqual(urlopen(self.base + "/lab/projects/" + first["id"]).read(), body)
        self.assertEqual(len(json.load(urlopen(self.base + "/lab/projects"))), 2)
        response = urlopen(self.base + "/lab/projects")
        self.assertEqual(response.headers["Cross-Origin-Embedder-Policy"], "require-corp")

    def test_cross_origin_write_rejected(self):
        with self.assertRaises(HTTPError) as error:
            self.post(self.archive(), "https://unrelated.example")
        self.assertEqual(error.exception.code, 403)
        error.exception.close()
        self.assertEqual(list(self.server.store.glob("*.zip")), [])

    def test_proxy_hostname_requires_explicit_allowlist(self):
        request = Request(self.base + "/lab/projects", headers={"Host": "animation.example"})
        with self.assertRaises(HTTPError) as error:
            urlopen(request, timeout=5)
        self.assertEqual(error.exception.code, 403)
        error.exception.close()
        self.server.allowed_hosts = ["animation.example"]
        self.assertEqual(json.load(urlopen(request, timeout=5)), [])

    def test_invalid_archive_rejected(self):
        with self.assertRaises(HTTPError) as error:
            self.post(b"not a ZIP")
        self.assertEqual(error.exception.code, 400)
        error.exception.close()
        self.assertEqual(list(self.server.store.glob("*.zip")), [])

    def test_image_source_is_read_only_and_confined(self):
        root = Path(self.directory.name) / "images"
        root.mkdir()
        (root / "frame-2.png").write_bytes(b"fixture-image")
        (root / "notes.txt").write_text("not an image")
        self.server.image_root = root
        folders = json.load(urlopen(self.base + "/lab/folders"))
        self.assertEqual(folders[0]["path"], "")
        images = json.load(urlopen(self.base + "/lab/folder?path="))
        self.assertEqual([image["name"] for image in images], ["frame-2.png"])
        self.assertEqual(urlopen(self.base + images[0]["url"]).read(), b"fixture-image")
        with self.assertRaises(HTTPError) as error:
            urlopen(self.base + "/lab/folder?path=..")
        self.assertEqual(error.exception.code, 400)
        error.exception.close()


if __name__ == "__main__":
    unittest.main()
