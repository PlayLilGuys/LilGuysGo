import os
import shutil
import subprocess
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


PROJECT_DIR = Path(__file__).resolve().parents[1]
SCENE_PATH = Path(os.environ.get(
    "LIL_GUYS_SCENE_PATH",
    str(PROJECT_DIR / "assets" / "Blender" / "scene.blend")
))
EXPORT_PATHS = (
    PROJECT_DIR / "assets" / "web" / "lil-guys-room.glb",
    PROJECT_DIR / "assets" / "web" / "roll-die.glb",
    PROJECT_DIR / "assets" / "web" / "scene-config.json",
    PROJECT_DIR / "assets" / "web" / "wizards" / "wizard.glb",
)
EXPORT_SCRIPT = PROJECT_DIR / "tools" / "export-scene.py"
EXPORT_LOCK = threading.Lock()


def find_blender():
    candidates = (
        os.environ.get("BLENDER_EXECUTABLE"),
        shutil.which("blender"),
        r"C:\Program Files\Blender Foundation\Blender 4.4\blender.exe",
    )
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return candidate
    raise FileNotFoundError(
        "Blender was not found. Add blender.exe to PATH or set BLENDER_EXECUTABLE."
    )


def regenerate_scene_export():
    with EXPORT_LOCK:
        if not SCENE_PATH.is_file():
            raise FileNotFoundError(f"Blender scene not found: {SCENE_PATH}")
        print(f"Exporting saved Blender scene: {SCENE_PATH}")
        blender = find_blender()
        subprocess.run(
            [blender, "--background", "--python", str(EXPORT_SCRIPT)],
            cwd=str(PROJECT_DIR),
            check=True,
        )
        if not all(path.is_file() for path in EXPORT_PATHS):
            raise RuntimeError("Blender completed without generating all scene exports.")


class ScenePreviewHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        request_path = urlsplit(self.path).path
        if request_path in (
            "/",
            "/index.html",
        ):
            try:
                regenerate_scene_export()
            except (OSError, subprocess.SubprocessError, RuntimeError) as error:
                print(f"Could not update the Blender scene export: {error}", file=sys.stderr)
                self.send_error(500, "Could not update the Blender scene export.")
                return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    handler = partial(ScenePreviewHandler, directory=str(PROJECT_DIR))
    server = ThreadingHTTPServer(("0.0.0.0", port), handler)
    print(f"Serving Lil' Guys at http://localhost:{port}")
    try:
        import socket
        lan_ip = socket.gethostbyname(socket.gethostname())
        print(f"Other devices on your network: http://{lan_ip}:{port}")
    except OSError:
        pass
    print("The saved Blender scene is re-exported before every page load.")
    # The multiplayer match server runs alongside the page server.
    node = shutil.which("node")
    match_server = None
    if node and (PROJECT_DIR / "server" / "server.js").is_file():
        match_server = subprocess.Popen([node, str(PROJECT_DIR / "server" / "server.js")], cwd=str(PROJECT_DIR))
    else:
        print("Node.js was not found; online multiplayer is unavailable.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        if match_server:
            match_server.terminate()


if __name__ == "__main__":
    main()
