"""Read / rebuild an unencrypted fake-signed SELF (zlib-compressed segments, as produced by vita-make-fself)."""
import struct, zlib
class Self:
    def __init__(s, path):
        s.b = open(path, 'rb').read(); assert s.b[:4] == b'SCE\0'
        v = struct.unpack_from('<IIHHIQQQQQQQQQQQQ', s.b, 0)
        s.elfoff, s.phoff, s.seginfo = v[11], v[12], v[14]
        n = struct.unpack_from('<H', s.b, s.elfoff + 0x2c)[0]
        s.segs = []
        for i in range(n):
            off, ln, comp, enc = struct.unpack_from('<QQQQ', s.b, s.seginfo + 32 * i)
            assert enc == 2, 'encrypted segment'
            raw = s.b[off:off + ln]
            s.segs.append([off, bytearray(zlib.decompress(raw) if comp == 2 else raw), comp, raw])
    def save(s, path, changed):
        hdr = bytearray(s.b[:0x1000]); order = sorted(range(len(s.segs)), key=lambda i: s.segs[i][0])
        out = bytearray(hdr); first = min(x[0] for x in s.segs); out += s.b[0x1000:first]
        for i in order:
            off, data, comp, raw = s.segs[i]
            if i in changed: raw = zlib.compress(bytes(data), 9)
            while len(out) % 16: out.append(0)
            struct.pack_into('<QQ', out, s.seginfo + 32 * i, len(out), len(raw)); out += raw
        struct.pack_into('<Q', out, 0x20, len(out))     # self_filesize
        open(path, 'wb').write(out)
