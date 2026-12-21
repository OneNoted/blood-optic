import random
import tempfile
from pathlib import Path

from png_oracle import fixture, read, run


def overlay(a, b):
    return 2 * a * b if a < 0.5 else 1 - 2 * (1 - a) * (1 - b)


MODES = {
    "normal": lambda a, b: b,
    "multiply": lambda a, b: a * b,
    "screen": lambda a, b: 1 - (1 - a) * (1 - b),
    "overlay": overlay,
    "hard-light": lambda a, b: overlay(b, a),
    "difference": lambda a, b: abs(a - b),
    "lighten": max,
    "darken": min,
    "exclusion": lambda a, b: a * (1 - b) + (1 - a) * b,
}


def channel(c, space):
    c /= 255
    if space == "srgb":
        return c
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def pixel(bg, fg, mode, space):
    if not fg[3]:
        return bg
    a = bg[3] / 255
    b = fg[3] / 255 * 0.73
    alpha = a + b - a * b
    out = []
    for i in range(3):
        x = channel(bg[i], space)
        y = channel(fg[i], space)
        total = x * a * (1 - b) + y * b * (1 - a) + mode(x, y) * a * b
        c = total / alpha
        if space == "linear":
            c = 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
        out.append(round(c * 255))
    return bytes(out + [round(alpha * 255)])


def main():
    rng = random.Random(217)
    base = [rng.randbytes(4) for _ in range(64)]
    top = [rng.randbytes(4) for _ in range(64)]
    with tempfile.TemporaryDirectory() as directory:
        bg, fg, out = [Path(directory) / f"{n}.png" for n in ("bg", "fg", "out")]
        for path, pixels in [(bg, base), (fg, top)]:
            path.write_bytes(fixture(64, 1, 6, 8, b"\0" + b"".join(pixels)))
        for space in ("linear", "srgb"):
            for name, mode in MODES.items():
                run("over", bg, fg, "0", "0", "0.73", space, name, out)
                expected = b"".join(pixel(a, b, mode, space) for a, b in zip(base, top))
                if read(out) != expected:
                    raise AssertionError((space, name))
    print("Verified nine blend modes in both working spaces over 64 RGBA pairs")


if __name__ == "__main__":
    main()
