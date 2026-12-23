import subprocess
import tempfile
from pathlib import Path


def optic(*args):
    subprocess.run(["build/optic", *map(str, args)], check=True)


def ffmpeg(path):
    return subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
                          check=True, capture_output=True).stdout


def magick(path):
    return subprocess.run(["magick", path, "-depth", "8", "rgba:-"], check=True, capture_output=True).stdout


with tempfile.TemporaryDirectory() as folder:
    root = Path(folder)
    animated, still = root / "orbit.png", root / "still.png"
    optic("animate", "examples/orbit.optic", animated)
    replay = ffmpeg(animated)
    size = 128 * 80 * 4
    assert len(replay) == 48 * size
    for frame in range(0, 48, 5):
        optic("render", "examples/orbit.optic", still, "--frame", frame)
        assert magick(still) == replay[frame * size:(frame + 1) * size], frame
    print("ffmpeg replays the animated PNG to the frames that Optic renders")

    scene, few = root / "few.optic", root / "few.png"
    scene.write_text("canvas 19 17 22bb9966\nfill ff0000\nrect 3 3 7 7\nfill 00000080\nrect 0 9 19 2\n")
    optic("render", scene, few)
    for layout, source in (("truecolor", "docs/point.png"), ("interlaced", "docs/point.png"), ("indexed", few)):
        target = root / f"{layout}.png"
        optic("convert", source, target, "--layout", layout)
        assert magick(target) == magick(source) == ffmpeg(target), layout
        print(f"ImageMagick and ffmpeg read the same pixels from {layout} PNG")
