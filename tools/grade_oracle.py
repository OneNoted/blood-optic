import math
import random
from tempfile import TemporaryDirectory
from pathlib import Path
from png_oracle import run, read, fixture


def decode(byte):
    v = byte/255
    return v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4


def encode(v):
    x = 12.92*v if v <= .0031308 else 1.055*v**(1/2.4)-.055
    return round(max(0,min(1,x))*255)


def lab(rgb):
    r,g,b = map(decode,rgb[:3])
    x = r*.4123907993 + g*.3575843394 + b*.1804807884
    y = r*.2126390059 + g*.7151686788 + b*.0721923154
    z = r*.0193308187 + g*.1191947798 + b*.9505321522
    l = math.cbrt(.8190224380*x+.3619062601*y-.1288737815*z)
    m = math.cbrt(.0329836539*x+.9292868616*y+.0361446664*z)
    s = math.cbrt(.0481771894*x+.2642395318*y+.6335478285*z)
    return (.2104542553*l+.793617785*m-.0040720468*s,
            1.9779984951*l-2.428592205*m+.4505937099*s,
            .0259040371*l+.7827717662*m-.808675766*s)


def apply(effect):
    source.write_text(f"canvas 32 8 00000000\nstamp input 0 0\n{effect}\n")
    run("render",source,dst,f"input={src}")
    raw = read(dst)
    assert len(raw) == 1024
    return [raw[i:i+4] for i in range(0,len(raw),4)]


rng = random.Random(452)
pixels = [rng.randbytes(3)+bytes([i%255+1]) for i in range(256)]
rows = [b"\0"+b"".join(pixels[i:i+32]) for i in range(0,256,32)]
with TemporaryDirectory() as d:
    root = Path(d)
    source, src, dst = root/"test.optic", root/"input.png", root/"out.png"
    src.write_bytes(fixture(32,8,6,8,b"".join(rows)))
    neutral = apply("grade 0 1 1 0")
    assert neutral == pixels
    exposure = apply("grade 1.25 1.2 1 0")
    mono = apply("grade 0 1 0 0")
    rotated = apply("grade 0 1 1.3 60")
    for p,q,gray,r in zip(pixels,exposure,mono,rotated):
        assert p[3] == q[3] == gray[3] == r[3]
        for c,out in zip(p[:3],q[:3]):
            assert abs(encode(.18*(decode(c)*2**1.25/.18)**1.2)-out) <= 1
        L,a,b = lab(p)
        assert gray[0] == gray[1] == gray[2]
        assert abs(encode(L**3)-gray[0]) <= 1
        light,u,v = lab(r)
        assert abs(L-light) < .003
        if math.hypot(u,v) > .04:
            error = math.atan2(v,u)-math.atan2(b,a)-math.pi/3
            assert abs(math.remainder(error,2*math.pi)) < .07
    print("256 RGBA samples matched exposure and Oklab lightness, hue and grayscale checks")
