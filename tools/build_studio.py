import base64
import subprocess
from pathlib import Path


def encoded(path):
    return base64.b64encode(Path(path).read_bytes()).decode("ascii")


def build():
    build_dir = Path("build")
    build_dir.mkdir(exist_ok=True)
    module = build_dir / "optic.wasm"
    subprocess.run(["transfusion", "build", "optic.grade_rgba", "--target",
                    "wasm32-unknown-unknown", "-o", module], check=True)
    html = Path("studio/index.html").read_text()
    for name in ("studio.css", "engine.js", "studio.js"):
        html = html.replace("{{" + name + "}}", (Path("studio") / name).read_text())
    for name in ("point", "relay"):
        html = html.replace("{{" + name + "}}", encoded(f"docs/{name}.png"))
    out = build_dir / "studio.html"
    out.write_text(html.replace("{{wasm}}", encoded(module)))
    print(out.resolve().as_uri())


if __name__ == "__main__":
    build()
