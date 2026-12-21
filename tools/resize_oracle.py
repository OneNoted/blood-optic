import math
import random
from pathlib import Path
from tempfile import TemporaryDirectory
from png_oracle import run, read, fixture


def weight(name, delta, ratio):
    d = abs(delta)
    if name == "area":
        return max(0, min(0.5, d + ratio/2) - max(-0.5, d - ratio/2))
    if name == "bilinear":
        return max(0, 1-d)
    d /= max(1, ratio)
    if name == "mitchell":
        b = c = 1/3
        if d < 1:
            return ((12-9*b-6*c)*d**3 + (-18+12*b+6*c)*d**2 + 6-2*b)/6
        if d < 2:
            return ((-b-6*c)*d**3 + (6*b+30*c)*d**2 + (-12*b-48*c)*d + 8*b+24*c)/6
        return 0
    if d == 0:
        return 1
    if d >= 3:
        return 0
    rad = math.pi*d
    return 3*math.sin(rad)*math.sin(rad/3)/rad**2


def reference(name, x, y, w, h):
    cx = (x+0.5)*W/w
    cy = (y+0.5)*H/h
    if name == "nearest":
        return pixels[int(cy)][int(cx)]
    values = [0.0]*4
    total = 0.0
    for j in range(-3*H, 4*H):
        wy = weight(name, cy-j-0.5, H/h)
        if not wy:
            continue
        row = pixels[min(H-1,max(j,0))]
        for i in range(-3*W, 4*W):
            wx = weight(name, cx-i-0.5, W/w)
            rgba = row[min(W-1,max(i,0))]
            total += wx*wy
            for k, channel in enumerate((*rgba[:3],1)):
                values[k] += wx*wy*rgba[3]*channel
    alpha = round(values[3]/total)
    if alpha <= 0:
        return bytes(4)
    channels = [round(v/values[3]) for v in values[:3]] + [alpha]
    return bytes(max(0,min(255,c)) for c in channels)


W, H = 7, 5
rand = random.Random(99)
pixels = [[rand.randbytes(4) for x in range(W)] for y in range(H)]
pixels[2][3] = bytes.fromhex("ff00ff00")
raw = b"".join(b"\0" + b"".join(row) for row in pixels)
with TemporaryDirectory() as d:
    src, dst = Path(d)/"in.png", Path(d)/"out.png"
    src.write_bytes(fixture(W,H,6,8,raw))
    for method in ("nearest","bilinear","area","lanczos3","mitchell"):
        for w,h in ((3,2),(11,8),(10,2),(1,9)):
            run("resize",src,str(w),str(h),method,"srgb",dst)
            observed = read(dst)
            expected = b"".join(reference(method,x,y,w,h) for y in range(h) for x in range(w))
            assert len(observed) == len(expected)
            for i, (a,b) in enumerate(zip(observed, expected)):
                assert abs(a-b) <= 1, (method,w,h,i,a,b)
        print(method, "matched direct two-dimensional convolution")
    for degrees in (90,180,270):
        run("rotate",src,str(degrees),"nearest","srgb",dst)
        pixels = list(zip(*pixels[::-1]))
        assert read(dst) == b"".join(b"".join(row) for row in pixels)
    print("All quarter turns matched pixel permutations")
