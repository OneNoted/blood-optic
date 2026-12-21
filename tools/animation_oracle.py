import struct
import zlib
from pathlib import Path
from tempfile import TemporaryDirectory
from png_oracle import run, read, chunk, SIGNATURE


def pieces(path):
    data = path.read_bytes()
    assert data.startswith(SIGNATURE)
    at = len(SIGNATURE)
    while at < len(data):
        size, tag = struct.unpack_from(">I4s",data,at)
        payload = data[at+8:at+8+size]
        assert chunk(tag,payload) == data[at:at+12+size]
        yield tag,payload
        at += 12+size


def replay(path):
    parts = iter(pieces(path))
    tag, data = next(parts)
    assert tag == b"IHDR"
    w,h = struct.unpack_from(">II",data)
    canvas = bytearray(w*h*4)
    tag,data = next(parts)
    assert tag == b"acTL"
    assert struct.unpack(">II",data) == (8,3)
    sequence = 0
    for frame in range(8):
        tag,data = next(parts)
        assert tag == b"fcTL"
        seq,dx,dy,x,y,n,d,disposal,blend = struct.unpack(">IIIIIHHBB",data)
        assert (n,d,disposal,blend,seq) == (1,19,0,0,sequence)
        sequence += 1
        assert dx and dy and x+dx <= w and y+dy <= h
        tag,data = next(parts)
        if frame:
            assert tag == b"fdAT"
            assert struct.unpack_from(">I",data)[0] == sequence
            sequence += 1
            data = data[4:]
        else:
            assert tag == b"IDAT" and (dx,dy) == (w,h)
        raw = zlib.decompress(data)
        assert len(raw) == dy*(1+4*dx)
        for j in range(dy):
            i = (4*dx+1)*j
            assert raw[i] == 0
            offset = 4*((j+y)*w+x)
            canvas[offset:offset+4*dx] = raw[i+1:i+1+4*dx]
        yield bytes(canvas)
    assert list(parts) == [(b"IEND",b"")]


with TemporaryDirectory() as d:
    root = Path(d)
    source = root/"test.optic"
    out = root/"clip.png"
    source.write_text("""timeline 19 8 3
track x linear 0:0,5:10
palette c hold srgb 0:ff007780,3:0088ff
canvas 12 3 00000000
fill @c
rect @x 1 2 1
""")
    run("animate",source,out)
    frames = list(replay(out))
    for i,frame in enumerate(frames):
        expected = bytearray(144)
        ink = bytes.fromhex("ff007780" if i < 3 else "0088ffff")
        start = 48+8*min(i,5)
        expected[start:start+8] = ink*2
        assert frame == expected
        run("frame",source,str(i),root/"still.png")
        assert frame == read(root/"still.png")
    run("sheet",source,"3",root/"sheet.png")
    sheet = read(root/"sheet.png")
    frames.append(bytes(144))
    expected = b"".join(frame[row*48:row*48+48]
                        for first in range(0,9,3)
                        for row in range(3)
                        for frame in frames[first:first+3])
    assert expected == sheet
    print("APNG sequence, timing, replacement, hidden pixels, stills and sheet verified")
