#!/usr/bin/env python3
"""Translate UI strings inside eboot.bin.  Usage: eboot_patch.py <in eboot.bin> <out eboot.bin> <RU t_magic._dt>"""
import os, re, struct, sys
from self_lib import Self
UP = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'
SLOT = {c: 0xA0 + i for i, c in enumerate(UP)}
SLOT.update({c: 0xC0 + i for i, c in enumerate(UP.lower())}); SLOT.update({'Ё': 0x5E, 'ё': 0x7C})
enc = lambda t: b''.join(bytes([SLOT[c]]) if c in SLOT else c.encode('utf8') for c in t.replace('\\n', '\n').replace('¶', '\\n'))
POOL = [0x1ECBBC, 0x1ECBBC + 0xA1DF]          # embedded English copy of t_magic: unused once the loader reads the file (see magic_from_file)
def move_refs(s, old, new):
    """retarget every relocation (symbol segment 0) that points at `old`"""
    n = 0
    for k in (2, 3):
        r = s.segs[k][1]; p = 0
        while p + 8 <= len(r):
            w, w1 = struct.unpack_from('<II', r, p); z = (w >> 4) & 15
            if w & 15 == 0:
                if z == 0 and w1 == old: struct.pack_into('<I', r, p + 4, new); n += 1
                p += 12
            else:
                if z == 0 and w1 >> 10 == old:
                    struct.pack_into('<I', r, p + 4, w1 & 0x3FF | new << 10); n += 1
                    off = (w >> 20) | (w1 & 0x3FF) << 12
                    if (w >> 16) & 15 == 1:                 # keep the prelinked word in the data segment in sync
                        o = s.segs[1][1]
                        if struct.unpack_from('<I', o, off)[0] == 0x81000000 + old: struct.pack_into('<I', o, off, 0x81000000 + new)
                p += 8
    return n
def magic_from_file(d):
    """the game copies its built-in t_magic instead of reading text/t_magic._dt: drop that branch (beq -> nop)"""
    assert d[0xC5238:0xC523A] == bytes.fromhex('29d0'), bytes(d[0xC5238:0xC523A]).hex(); d[0xC5238:0xC523A] = bytes.fromhex('00bf')
def place(s, at, old, eb, cap):
    """write eb in place or move it to the pool; returns 0 in place, 1 moved, -1 no room"""
    d = s.segs[0][1]
    if len(eb) <= cap: d[at:at + cap] = eb + bytes(cap - len(eb)); return 0
    if POOL[0] + len(eb) + 1 > POOL[1] or not move_refs(s, at, POOL[0]): return -1
    d[POOL[0]:POOL[0] + len(eb) + 1] = eb + b'\0'; POOL[0] = (POOL[0] + len(eb) + 4) & ~3; return 1
def bl_target(d, a):
    h, l = struct.unpack_from('<HH', d, a)
    if h >> 11 != 0x1E or l >> 14 != 3 or not l & 0x1000: return None
    sg = h >> 10 & 1; i1 = 1 - ((l >> 13 & 1) ^ sg); i2 = 1 - ((l >> 11 & 1) ^ sg)
    return 0x81000000 + a + 4 + (sg << 24 | i1 << 23 | i2 << 22 | (h & 0x3FF) << 12 | (l & 0x7FF) << 1) - (sg << 25)
def imm16(d, a, op):                          # movw (0xF240) / movt (0xF2C0): (register, value)
    h, l = struct.unpack_from('<HH', d, a)
    if h & 0xFBF0 != op or l & 0x8000: return None
    return l >> 8 & 15, (h & 15) << 12 | (h >> 10 & 1) << 11 | (l >> 12 & 7) << 8 | l & 255
def utf8_strings(d):
    """literals given as the FORMAT of 0x8113C612 (help line): vsnprintf stops at raw Cyrillic bytes, UTF-8 passes and is converted later"""
    out = set()
    for a in range(0, 0x1C8000, 2):
        if bl_target(d, a) != 0x8113C612: continue
        lo = hi = None
        for b in range(a - 2, max(0, a - 40), -2):
            if hi is None and (m := imm16(d, b, 0xF2C0)) and m[0] == 1: hi = m[1]
            elif lo is None and (m := imm16(d, b, 0xF240)) and m[0] == 1: lo = m[1]
        if lo is not None and hi is not None: out.add((hi << 16 | lo) - 0x81000000)
    return out
def capacity(snap, i):
    z = snap.index(0, i); e = z
    while snap[e] == 0: e += 1
    return e - 1 - i if e % 4 == 0 and is_string(snap, e) else (z - i + 4) // 4 * 4 - 1
LO, HI = 0x1E0000, 0x202000
spec = lambda s: re.findall(r'%[-0-9]*[a-z]|#[%0-9d]+[CI]', s)
def is_string(d, p):
    """does a text string start at p (so the zeros before it are padding)?"""
    z = d.index(0, p); s = bytes(d[p:z])
    if len(s) < 2: return False
    try: t = s.decode('utf-8')
    except UnicodeDecodeError: return False
    return all(c.isprintable() or c in '\n\t' for c in t)
def main():
    src, dst, magic = sys.argv[1:4]; s = Self(src); d = s.segs[0][1]; n = long = moved = 0
    todo = {}
    for l in open(os.path.join(os.path.dirname(__file__), 'eboot_ru.txt'), encoding='utf8'):
        l = l.rstrip('\n')
        if not l or l[0] == '#' and l[1:2] == ' ': continue
        k = l.index('='); a, b = l[:k], l[k + 1:]
        if spec(a) != spec(b): print('SPEC MISMATCH', a, '->', b); continue
        todo[a] = b
    snap = bytes(d); used = set(); U8 = utf8_strings(snap); en8 = lambda at, t: t.replace('\\n', '\n').replace('¶', '\\n').encode('utf8') if at in U8 else enc(t); magic_from_file(d); d[POOL[0]:POOL[1]] = bytes(POOL[1] - POOL[0])
    here = os.path.dirname(os.path.abspath(__file__)); byaddr = {}
    for l in open(here + '/eboot_addr.txt', encoding='utf8'):
        l = l.rstrip('\n')
        if l and l[0] != '#': byaddr[int(l[:6], 16)] = l[7:]
    cas = [l.rstrip('\n') for l in open(here + '/eboot_casino.txt', encoding='utf8') if l.strip() and l[0] != '#']
    at = []; i = 0x1F9B78
    while i < 0x1FBC10:
        if snap[i] == 0: i += 1; continue
        z = snap.index(0, i)
        if re.match(rb'#\d+V', snap[i:z]) and re.search(rb'[a-z]{2}', snap[i:z]): at.append(i)
        i = z + 1
    at = [0x1F9408, 0x1F948C] + at; assert len(at) == len(cas), (len(at), len(cas))
    for i, l in zip(at, cas):
        en = snap[i:snap.index(0, i)].decode(); seg = en.split('%c%c'); ru = l.split('|'); assert len(seg) == len(ru), (en, l)
        byaddr[i] = '%c%c'.join(re.match(r'(?:#\d+[A-Z])*', e)[0] + r.replace('/', '\\n') + ('%c' if e.endswith('%c') else '') for e, r in zip(seg, ru))
    for i, b in byaddr.items():
        a = snap[i:snap.index(0, i)].decode()
        if [x for x in spec(a)] != [x for x in spec(b)]: print('SPEC MISMATCH', hex(i), repr(a), '->', b); continue
        r = place(s, i, None, en8(i, b), capacity(snap, i))
        if r < 0: long += 1; print('NO ROOM %x: %s -> %s' % (i, a, b))
        else: n += 1; moved += r
    for a, b in todo.items():
        ea = a.replace('\\n', '\n').encode() + b'\0'; eb = enc(b); i = LO
        while True:
            i = snap.find(ea, i, HI)
            if i < 0: break
            if i % 4 == 0 and snap[i - 1] == 0:
                used.add(a); z = i + len(ea) - 1; e = z
                while snap[e] == 0: e += 1
                # trust the padding only if it ends at another (4-aligned) string
                cap = e - 1 - i if e % 4 == 0 and is_string(snap, e) else (len(ea) + 3) // 4 * 4 - 1
                if a == ' No': cap = 7                # JP original was 10 bytes (' いいえ'), so this much is padding
                eb = en8(i, b); k = place(s, i, None, eb, cap)
                if k < 0: long += 1; print('TOO LONG +%d at %x: %s -> %s' % (len(eb) - cap, i, a, b))
                else: n += 1; moved += k
            i += 1
    for a in todo:
        if a not in used: print('NOT FOUND', a)
    from eboot_hook import hook
    s.save(dst, hook.apply(s.segs) | {1, 3}); print('patched', n, 'moved', moved, 'too long', long, 'utf8', len(U8), 'pool left', POOL[1] - POOL[0])
main()
