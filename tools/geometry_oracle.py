from math import hypot, pi
from pathlib import Path
from tempfile import TemporaryDirectory
from png_oracle import run, read


def coverage(root, shape):
    source = root / "ink.optic"
    out = root / "ink.png"
    source.write_text(f"canvas 100 90 00000000\nfill 83ADEE\n{shape}\n")
    run("render", source, out)
    alpha = read(out)[3::4]
    assert len(alpha) == 9000
    return sum(alpha) / 255


cases = {
    "circle 48.13 50.03 31.7": pi * 31.7**2,
    "ring 49 50 31 6": pi * (31**2 - 25**2),
    "roundrect 5 5 80 67 11": 80 * 67 - (4 - pi) * 11**2,
    "line 81 53 12 14 9": hypot(69, 39) * 9 + pi * 4.5**2,
    "polygon 0 0 73 0 46 58": 73 * 58 / 2,
    "path M 0 0 Q 45 90 90 0 Z": 90 * 90 / 3,
    "path M 0 0 C 0 80 80 80 80 0": 80**2 * 3 / 5,
}

with TemporaryDirectory() as d:
    for shape, expected in cases.items():
        area = coverage(Path(d), shape)
        assert abs(area / expected - 1) < 0.005, (shape, area, expected)
        print(f"{shape.split()[0]:10} {area:8.2f} expected {expected:8.2f}")
