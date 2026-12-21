import binascii
import random
import struct
import subprocess
import tempfile
import zlib
from pathlib import Path


SIGNATURE = b"\x89PNG\r\n\x1a\n"


def run(*args, expected=0):
    proc = subprocess.run(["transfusion", "run", "--", *args], capture_output=True, timeout=30)
    if proc.returncode != expected:
        raise AssertionError((args, proc.stderr))
    return proc.stdout


def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", binascii.crc32(tag + data))


def fixture(w, h, kind, depth, raw, extra=b"", interlace=0):
    data = zlib.compress(raw)
    head = struct.pack(">IIBBBBB", w, h, depth, kind, 0, 0, interlace)
    return (SIGNATURE + chunk(b"IHDR", head) + extra + chunk(b"IDAT", data[:3])
            + chunk(b"IDAT", data[3:]) + chunk(b"IEND", b""))


def read(path):
    data = path.read_bytes()
    assert data.startswith(SIGNATURE)
    at = 8
    stream = bytearray()
    while at < len(data):
        n = struct.unpack_from(">I", data, at)[0]
        tag = data[at + 4:at + 8]
        body = data[at + 8:at + 8 + n]
        assert chunk(tag, body) == data[at:at + n + 12]
        if tag == b"IHDR":
            w, h, depth, kind, _, _, interlace = struct.unpack(">IIBBBBB", body)
            assert (depth, kind, interlace) == (8, 6, 0)
        if tag == b"IDAT":
            stream += body
        at += n + 12
    raw = zlib.decompress(stream)
    assert tag == b"IEND" and len(raw) == h * (1 + w * 4)
    assert not any(raw[::1 + w * 4])
    return b"".join(raw[i + 1:i + 1 + w * 4] for i in range(0, len(raw), 1 + w * 4))


def filtered(rows, stride):
    output = bytearray()
    prev = bytes(len(rows[0]))
    for y, row in enumerate(rows):
        mode = y % 5
        output.append(mode)
        for i, pixel in enumerate(row):
            a = row[i - stride] if i >= stride else 0
            b = prev[i]
            c = prev[i - stride] if i >= stride else 0
            p = a + b - c
            paeth = min((a, b, c), key=lambda v: abs(p - v))
            output.append((pixel - (0, a, b, (a + b) // 2, paeth)[mode]) % 256)
        prev = row
    return bytes(output)


def samples(kind, depth, interlace=False):
    rng = random.Random(kind * 100 + depth)
    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[kind]
    colors = 1 << depth
    extra = b""
    if kind == 3:
        palette = rng.randbytes(colors * 3)
        alpha = rng.randbytes(colors)
        extra = chunk(b"PLTE", palette) + chunk(b"tRNS", alpha)
    if kind in (0, 2):
        extra = chunk(b"tRNS", bytes(2 * channels))
    expected = bytearray()
    rows = []
    for y in range(10):
        bits = ""
        for x in range(17):
            values = [rng.randrange(colors) if x else 0 for _ in range(channels)]
            bits += "".join(format(v, f"0{depth}b") for v in values)
            if kind == 3:
                i = values[0]
                expected.extend(palette[3 * i:3 * i + 3] + bytes([alpha[i]]))
            else:
                converted = [round(v * 255 / (colors - 1)) for v in values]
                expected.extend(converted[:3] if kind in (2, 6) else converted[:1] * 3)
                expected.append(converted[-1] if kind in (4, 6) else 255 * bool(any(values)))
        rows.append(bits)
    passes = [(0,0,1,1)]
    if interlace:
        passes = [(0,0,8,8),(4,0,8,8),(0,4,4,8),(2,0,4,4),
                  (0,2,2,4),(1,0,2,2),(0,1,1,2)]
    raw = bytearray()
    bpp = depth * channels
    for start, top, dx, dy in passes:
        section = []
        for row in rows[top::dy]:
            bits = "".join(row[x*bpp:(x+1)*bpp] for x in range(start,17,dx))
            bits += "0" * (-len(bits) % 8)
            section.append(int(bits,2).to_bytes(len(bits)//8, "big"))
        raw.extend(filtered(section, max(1,bpp//8)))
    return fixture(17,10,kind,depth,bytes(raw),extra,int(interlace)), expected


def main():
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / "in.png"
        target = Path(directory) / "out.png"
        for kind, depths in [(0, (1, 2, 4, 8, 16)), (2, (8, 16)), (3, (1, 2, 4, 8)), (4, (8, 16)), (6, (8, 16))]:
            for depth in depths:
                for interlace in (False,True):
                    data, expected = samples(kind, depth, interlace)
                    source.write_bytes(data)
                    run("convert", source, target)
                    if read(target) != expected:
                        raise AssertionError((kind, depth))
        source.write_bytes(data[:-1])
        run("convert", source, target, expected=2)
        assert read(target) == expected
        run("solid", "255", "129", "3388ff72", target)
        assert read(target) == bytes.fromhex("3388ff72") * (255 * 129)
        print("Verified 15 PNG sample formats in both scan orders, five filters, split IDAT and multiblock output")


if __name__ == "__main__":
    main()
