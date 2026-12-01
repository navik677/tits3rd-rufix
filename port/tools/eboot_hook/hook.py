"""Replace the five SceCes text converters in seg0 with textconv.c (Thumb-2, position independent)."""
import os, struct, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); BASE = 0x81000000
LO, HI = 0x8118E65C, 0x8118EB72            # bodies of the replaced functions
PLACE = {'tok': 0x8118E660, 'is_utf8': None, 'to_sjis': 0x8118E8AA, 'to_utf8': 0x8118EA06}
LIMIT = {'tok': 0x8118E728, 'is_utf8': 0x8118E728, 'to_sjis': 0x8118EA02, 'to_utf8': 0x8118EB72}
EXT = {'ces_ctx': 0x811B6204, 'ces_u8_to_mb': 0x811B6598}
ENTRY = {0x8118E65C: 'to_utf8', 0x8118E72A: 'is_utf8', 0x8118E7A4: 'to_utf8', 0x8118E8A6: 'to_sjis', 0x8118EA02: 'to_sjis'}
def branch(src, dst, link):
    o = dst - (src + 4); assert -0x1000000 <= o < 0x1000000 and not o & 1
    s = (o >> 24) & 1; i1 = (o >> 23) & 1; i2 = (o >> 22) & 1
    j1 = (~i1 ^ s) & 1; j2 = (~i2 ^ s) & 1
    return struct.pack('<HH', 0xF000 | s << 10 | (o >> 12) & 0x3FF, (0xD000 if link else 0x9000) | j1 << 13 | j2 << 11 | (o >> 1) & 0x7FF)
def compile_obj():
    f = tempfile.mktemp('.o')
    subprocess.check_call(['clang', '--target=armv7a-none-eabi', '-mthumb', '-mcpu=cortex-a9', '-mfloat-abi=hard', '-Os', '-ffreestanding',
        '-fno-builtin', '-ffunction-sections', '-fno-unwind-tables', '-fno-asynchronous-unwind-tables', '-c', HERE + '/textconv.c', '-o', f])
    b = open(f, 'rb').read(); os.unlink(f); return b
def parse(b):
    shoff = struct.unpack_from('<I', b, 0x20)[0]; n, sx = struct.unpack_from('<HH', b, 0x30)
    sh = [struct.unpack_from('<10I', b, shoff + 40 * i) for i in range(n)]
    s = lambda t, o: b[sh[t][4] + o:b.index(0, sh[t][4] + o)].decode()
    nm = [s(sx, x[0]) for x in sh]; sec = {}
    for i, x in enumerate(sh):
        if nm[i].startswith('.text.'): sec[nm[i][6:]] = (i, bytearray(b[x[4]:x[4] + x[5]]), [])
    symt = next(x for x in sh if x[1] == 2); syms = [struct.unpack_from('<IIIBBH', b, symt[4] + 16 * k) for k in range(symt[5] // 16)]
    for x in sh:
        if x[1] == 9:
            t = next((v for v in sec.values() if v[0] == x[7]), None)
            if t is None: continue
            for k in range(x[5] // 8):
                off, info = struct.unpack_from('<II', b, x[4] + 8 * k); y = syms[info >> 8]
                name = s(symt[6], y[0]) if y[0] else nm[y[5]][6:]; t[2].append((off, info & 255, name))
    return sec
def apply(segs):
    d = segs[0][1]; sec = parse(compile_obj()); addr = dict(PLACE); addr['is_utf8'] = (addr['tok'] + len(sec['tok'][1]) + 3) & ~3
    for a in range(LO, HI, 2): struct.pack_into('<H', d, a - BASE, 0xBF00)      # nop
    for name, (_, code, rel) in sec.items():
        a = addr[name]; assert a + len(code) <= LIMIT[name], (name, hex(a + len(code)))
        for off, ty, sym in rel:
            assert ty in (10, 30), ty                                          # THM_CALL / THM_JUMP24
            code[off:off + 4] = branch(a + off, addr.get(sym) or EXT[sym], ty == 10)
        d[a - BASE:a - BASE + len(code)] = code
    for a, f in ENTRY.items(): d[a - BASE:a - BASE + 4] = branch(a, addr[f], False)
    r = segs[2][1]; p = 0; n = 0; good = None      # relocations inside the region: overwrite with a copy of a neighbour (idempotent)
    while p < len(r):
        w = struct.unpack_from('<I', r, p)[0]
        if w & 15 == 0:
            off = struct.unpack_from('<I', r, p + 8)[0]; code2, dist2 = (w >> 20) & 255, (w >> 28) & 15
            hit = [LO - BASE <= o < HI - BASE for o in ((off, off + dist2 * 2) if code2 else (off,))]
            if (w >> 16) & 15 == 0 and any(hit): assert all(hit) and good; r[p:p + 12] = good; n += 1
            else: good = bytes(r[p:p + 12])
            p += 12
        else:
            off = (w >> 20) | (struct.unpack_from('<I', r, p + 4)[0] & 0x3FF) << 12
            assert not ((w >> 16) & 15 == 0 and LO - BASE <= off < HI - BASE); p += 8
    assert n == 7, n
    # references to the imported variable __stack_chk_guard: pairs of {word type, word offset} (movw, movt) in the import stub table
    k = 0
    for a in range(0x1C9AC4, 0x1D8000, 4):
        if LO - BASE <= struct.unpack_from('<I', d, a + 4)[0] < HI - BASE and struct.unpack_from('<I', d, a)[0] == 0x2F01:
            assert struct.unpack_from('<I', d, a + 8)[0] == 0x3001
            d[a:a + 16] = d[a - 16:a]; k += 1
    assert k == 6, k
    # window renderers accept single bytes 20..7F only (the rest is silently dropped) -> 20..DF
    for a, old in ((0x8113AFAA, bytes.fromhex('bef1800f')), (0x810CFDC6, bytes.fromhex('802b'))):
        o = a - BASE; assert bytes(d[o:o + len(old)]) == old, (hex(a), bytes(d[o:o + 4]).hex())
        d[o + (2 if len(old) == 4 else 0)] = 0xE0
    # box width measuring counts half-width kana A1..DD only: А (A0), ю (DE), я (DF) were not counted -> A0..DF
    for lo, hi in ((0x81002096, 0x8100209A), (0x8107B514, 0x8107B532), (0x81136756, 0x8113676E), (0x81136EE6, 0x81136F00), (0x8113C79E, 0x8113C7AE)):
        assert d[lo - BASE] == 0xA1 and d[hi - BASE] == 0xDD
        d[lo - BASE] = 0xA0; d[hi - BASE] = 0xDF
    return {0, 2}
