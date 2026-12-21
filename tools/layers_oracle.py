import math
import random
from pathlib import Path
from tempfile import TemporaryDirectory
from png_oracle import run, read, fixture


w, h = 13, 17
rng = random.Random(193)
pixels = [rng.randbytes(3)+bytes([rng.randint(1,255)]) for _ in range(w*h)]
raw = b"".join(b"\0"+b"".join(pixels[i:i+w]) for i in range(0,len(pixels),w))


def pixel(x, y, clamp=False):
    if clamp:
        x = max(0,min(w-1,x))
        y = max(0,min(h-1,y))
    if 0 <= x < w and 0 <= y < h:
        return pixels[y*w+x]
    return bytes(4)


def render(effect):
    src = root/"test.optic"
    out = root/"out.png"
    src.write_text(f"canvas {w} {h} 00000000\nspace srgb\nstamp tile 0 0\n{effect}\n")
    run("render",src,out,f"tile={root/'tile.png'}")
    output = read(out)
    assert len(output) == 4*w*h
    return output


def neighborhood(x, y, radius):
    return ((x+i,y+j) for i in range(-radius,radius+1) for j in range(-radius,radius+1))


def gaussian(x, y, sigma, clamp):
    total = 0
    rgba = [0.0]*4
    for i,j in neighborhood(x,y,math.ceil(3*sigma)):
        p = pixel(i,j,clamp)
        weight = math.exp(-((x-i)**2+(y-j)**2)/(2*sigma**2))
        for k,c in enumerate((*p[:3],1)):
            rgba[k] += weight*p[3]*c
        total += weight
    return bytes([round(c/rgba[3]) for c in rgba[:3]]+[round(rgba[3]/total)])


with TemporaryDirectory() as d:
    root = Path(d)
    (root/"tile.png").write_bytes(fixture(w,h,6,8,raw))
    for op, fn in [("grow",max),("shrink",min)]:
        for radius in (0,1,3,14):
            expected = bytes(fn(pixel(i,j)[3] for i,j in neighborhood(x,y,radius))
                             for y in range(h) for x in range(w))
            assert render(f"{op} {radius}")[3::4] == expected
        print(op, "matched direct square neighborhoods")
    for mode in ("clamp","clear"):
        for sigma in (0.5,1.3,3):
            expected = b"".join(gaussian(x,y,sigma,mode=="clamp") for y in range(h) for x in range(w))
            actual = render(f"blur {sigma} {mode}")
            assert max(abs(a-b) for a,b in zip(actual,expected)) <= 1
        print(mode, "matched 2D Gaussian convolution")
