"""Falcom ITP textures (Vita 'Evolution' flavour)."""
import struct
def bz_chunk(b, off, out):                      # BZ mode 2 chunk body starting at off (first byte 00)
    bits, flags, n = 8, b[off + 1], len(out); off += 2
    def flag():
        nonlocal bits, flags, off
        if bits == 0: flags = b[off] | b[off + 1] << 8; off += 2; bits = 16
        f = flags & 1; flags >>= 1; bits -= 1; return f
    def run(dist):
        nonlocal off
        r = 2
        if not flag():
            r += 1
            if not flag():
                r += 1
                if not flag():
                    r += 1
                    if not flag():
                        if not flag(): r = b[off] + 0xE; off += 1
                        else: r = (flag() << 2 | flag() << 1 | flag()) + 6
        for _ in range(r): out.append(out[-dist])
    while True:
        if not flag(): out.append(b[off]); off += 1; continue
        if flag():
            hi = 0
            for _ in range(5): hi = hi << 1 | flag()
            d = b[off]; off += 1
            if hi: run(hi << 8 | d)
            elif d > 2: run(d)
            elif d == 0: return off
            else:
                br = flag(); n = 0
                for _ in range(4): n = n << 1 | flag()
                if br: n = n << 8 | b[off]; off += 1
                v = b[off]; off += 1; out.extend([v] * (n + 0xE))
        else: d = b[off]; off += 1; run(d)
def bz_mode1(b, off, end, out):
    while off < end:
        c = b[off]; off += 1
        if c < 0x40:
            n = c & 0x1f
            if c & 0x20: n = n << 8 | b[off]; off += 1
            out += b[off:off + n]; off += n
        elif c < 0x80:
            if c < 0x60:
                n = c & 0xf
                if c & 0x10: n = n << 8 | b[off]; off += 1
                v = b[off]; off += 1; out.extend([v] * (n + 4))
            else: raise ValueError('mode1 %02x' % c)
        else:
            n = (c >> 5 & 3) + 4; d = (c & 0x1f) << 8 | b[off]; off += 1
            while off < end and b[off] & 0xE0 == 0x60: n += b[off] & 0x1f; off += 1
            for _ in range(n): out.append(out[-d])
def block(b, p):                                # -> (data, next offset)
    cs, us, nch = struct.unpack_from('<3I', b, p); q = p + 12; out = bytearray()
    for k in range(nch):
        l = struct.unpack_from('<H', b, q)[0]
        if b[q + 2] == 0: bz_chunk(b, q + 2, out)
        else: bz_mode1(b, q + 2, q + l, out)
        q += l
        q += 1
    return bytes(out[:us]), p + 4 + cs
def unswizzle(e, w, h, tw=16, th=8):
    out = bytearray(w * h); p = 0
    for y in range(0, h, th):
        for x in range(0, w, tw):
            for r in range(th):
                out[(y + r) * w + x:(y + r) * w + x + tw] = e[p:p + tw]; p += tw
    return bytes(out)
def swizzle(px, w, h, tw=16, th=8):
    out = bytearray()
    for y in range(0, h, th):
        for x in range(0, w, tw):
            for r in range(th): o = (y + r) * w + x; out += px[o:o + tw]
    return bytes(out)
def decode(b):                                  # -> (type, w, h, palette 1024 bytes RGBA/BGRA, linear indices)
    t, w, h, _ = struct.unpack_from('<4I', b)
    if t == 1002: pal, n = block(b, 0xc); e, _ = block(b, n); return t, w, h, pal, e
    if t == 1004: pal, n = block(b, 0x10); e, _ = block(b, n); return t, w, h, pal, unswizzle(e, w, h)
    if t == 1005:
        pal, n = block(b, 0x10); e, _ = block(b, n + 4); k = w * h // 256
        pal = bytearray(pal)                        # delta coded per channel
        for i in range(4, len(pal)): pal[i] = (pal[i] + pal[i - 4]) & 255
        pal = bytes(pal)
        nb = [v for c in e[:k] for v in (c >> 4, c & 15)]; q = k; cols = []
        for v in nb:
            m = v + 1 if v else 0; cols.append(e[q:q + m]); q += m
        q += 1
        out = bytearray()
        for v, c in zip(nb, cols):
            if not v: out += bytes(128); continue
            t64 = e[q:q + 64]; q += 64
            for z in t64: out += bytes((c[z >> 4] if z >> 4 < len(c) else 0, c[z & 15] if z & 15 < len(c) else 0))
        return t, w, h, pal, unswizzle(out, w, h)
    raise ValueError(t)
def image(b, bgra=False):
    from PIL import Image
    t, w, h, pal, px = decode(b)
    im = Image.frombytes('P', (w, h), px)
    rgba = bytearray()
    for i in px:
        c = pal[4 * i:4 * i + 4]; rgba += bytes((c[2], c[1], c[0], c[3])) if bgra else c
    return Image.frombytes('RGBA', (w, h), bytes(rgba))
def decode_ccpi(b):                             # type 1006 -> (w, h, pal, indices)
    assert b[8:12] == b'CCPI'
    ver, ps = struct.unpack_from('<HH', b, 12); cw, ch = 1 << b[16], 1 << b[17]; w, h, fl = struct.unpack_from('<HHH', b, 18)
    d = block(b, 24)[0] if fl & 0x8000 else b[24:]
    pal = d[:ps * 4]; p = ps * 4; px = bytearray(w * h)
    for Y in range(0, h, ch):
        for X in range(0, w, cw):
            tw, th = min(cw, w - X), min(ch, h - Y); n = d[p] or 256; p += 1
            base = [d[p + 4 * i:p + 4 * i + 4] for i in range(n)]; p += 4 * n
            fx = lambda t: bytes((t[1], t[0], t[3], t[2])); fy = lambda t: bytes((t[2], t[3], t[0], t[1]))
            tiles = base + [fx(t) for t in base] + [fy(t) for t in base] + [fx(fy(t)) for t in base]
            out = []; last = 0; need = (tw // 2) * (th // 2)
            while len(out) < need:
                c = d[p]; p += 1
                if c == 0xFF: r = d[p]; p += 1; out += [last] * r
                else: last = c; out.append(c)
            k = 0
            for y in range(0, th, 2):
                for x in range(0, tw, 2):
                    t = tiles[out[k]]; k += 1; o = (Y + y) * w + X + x
                    px[o:o + 2] = t[:2]; px[o + w:o + w + 2] = t[2:]
    return w, h, pal, bytes(px), p, len(d)
_dec = decode
def decode(b):
    if struct.unpack_from('<I', b)[0] == 1006: w, h, pal, px, _, _ = decode_ccpi(b); return 1006, w, h, pal, px
    return _dec(b)
# ---- encoder (type 1002: linear 8bpp + palette, the layout used by the English patch) ----
def bz_compress(d):                             # one BZ mode 2 chunk body (starts with 00)
    out = bytearray(2); st = [0, 8, 0]          # flag word position, bits left, value;  first word holds only 8 flags (high byte)
    def flag(f):
        if st[1] == 0:
            st[0] = len(out); out.extend(b'\0\0'); st[1] = 16; st[2] = 0
        n = (8 if st[0] == 0 else 16) - st[1]
        if f: st[2] |= 1 << n
        st[1] -= 1
        if st[0] == 0: out[1] = st[2]
        else: out[st[0]] = st[2] & 255; out[st[0] + 1] = st[2] >> 8
    def length(r):
        if r <= 5:
            for _ in range(r - 2): flag(0)
            flag(1); return
        for _ in range(4): flag(0)
        if r <= 13:
            flag(1); v = r - 6
            for k in (2, 1, 0): flag(v >> k & 1)
        else: flag(0); out.append(r - 14)
    i, n, tab = 0, len(d), {}
    while i < n:
        best = 0
        k = d[i:i + 3]
        if len(k) == 3:
            for j in reversed(tab.get(k, ())):
                if i - j > 8191: break
                m = 3
                while m < 269 and i + m < n and d[j + m] == d[i + m]: m += 1
                if m > best: best, bd = m, i - j
                if m == 269: break
        # byte run (RLE) may be longer than 269
        r = 1
        while i + r < n and r < 0xFFF + 14 and d[i + r] == d[i]: r += 1
        if r >= 14 and r > best:
            flag(1); flag(1)
            for _ in range(5): flag(0)
            out.append(1); v = r - 14
            if v < 16:
                flag(0)
                for k in (3, 2, 1, 0): flag(v >> k & 1)
            else:
                flag(1)
                for k in (3, 2, 1, 0): flag(v >> 8 >> k & 1)
                out.append(v & 255)
            out.append(d[i]); step = r
        elif best >= 3:
            flag(1)
            if bd < 256: flag(0); out.append(bd)
            else:
                flag(1); hi = bd >> 8
                for k in (4, 3, 2, 1, 0): flag(hi >> k & 1)
                out.append(bd & 255)
            length(best); step = best
        else: flag(0); out.append(d[i]); step = 1
        for q in range(i, min(i + step, n), 1 if step < 64 else 16):
            t = tab.setdefault(d[q:q + 3], [])
            t.append(q)
            if len(t) > 24: del t[:8]
        i += step
    flag(1); flag(1)
    for _ in range(5): flag(0)
    out.append(0); return bytes(out)
def make_block(d, step=32752):
    ch = [bz_compress(d[i:i + step]) for i in range(0, len(d), step)]; body = bytearray()
    for k, c in enumerate(ch): body += struct.pack('<H', len(c) + 2) + c + bytes((len(ch) - 1 - k,))
    body = struct.pack('<2I', len(d), len(ch)) + body
    return struct.pack('<I', len(body)) + body
def encode1002(w, h, pal, px): return struct.pack('<3I', 1002, w, h) + make_block(pal) + make_block(px)
