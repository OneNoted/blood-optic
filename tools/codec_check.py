import random
import struct
import subprocess
import zlib
from pathlib import Path
from tempfile import TemporaryDirectory
from png_oracle import run, fixture, chunk


def external(path):
    return subprocess.check_output(["magick",path,"-depth","8","rgba:-"],timeout=20)


def verify(path, expected):
    data = path.read_bytes()
    pos = 8
    stream = bytearray()
    while pos < len(data):
        n, tag = struct.unpack_from(">I4s",data,pos)
        body = data[pos+8:pos+8+n]
        assert chunk(tag,body) == data[pos:pos+n+12]
        if tag == b"IDAT":
            stream.extend(body)
        pos += 12+n
    inflater = zlib.decompressobj()
    assert inflater.decompress(stream) and inflater.eof and not inflater.unused_data
    assert external(path) == expected
    return (stream[2] >> 1) & 3


def source(w,h,rgba):
    raw = b"".join(b"\0"+rgba[y*w*4:(y+1)*w*4] for y in range(h))
    src.write_bytes(fixture(w,h,6,8,raw))


rng = random.Random(39178)
with TemporaryDirectory() as d:
    src, dst = Path(d)/"input.png", Path(d)/"output.png"
    for count, depth in [(1,1),(2,1),(3,2),(4,2),(5,4),(16,4),(17,8),(256,8)]:
        palette = [bytes((i,45,128,i)) for i in range(count)]
        rgba = b"".join(palette[i%count] for i in range(19*17))
        source(19,17,rgba)
        run("indexed",src,dst)
        assert dst.read_bytes()[24:26] == bytes([depth,3])
        verify(dst,rgba)
    blocks = set()
    for w,h in [(1,1),(1,10),(19,1),(17,19),(128,131)]:
        rgba = rng.randbytes(w*h*4)
        source(w,h,rgba)
        for cmd in ("pack","interlace"):
            run(cmd,src,dst)
            blocks.add(verify(dst,rgba))
    rgba = bytes.fromhex("22bb9966")*(256*64)
    source(256,64,rgba)
    for cmd in ("pack","interlace"):
        run(cmd,src,dst)
        blocks.add(verify(dst,rgba))
        assert dst.stat().st_size < 1500
    assert blocks == {0,1}
    print("ImageMagick and zlib verified 20 exports including indexed, Adam7, fixed and stored streams")
