#!/usr/bin/env python3
"""Patch vitafont2bit.fnt (VFNT): render condensed Cyrillic glyphs (Noto Sans Condensed Medium, OFL) that match
the game's Latin and point the single-byte slots at them. Bitmaps overwrite the storage of the double-byte JIS
Cyrillic glyphs (0x8440..), so the file size and all other glyphs stay intact.
Usage: font_build.py <in.fnt> <out.fnt> [ttf]     (needs Pillow)"""
import struct, sys
from PIL import Image, ImageDraw, ImageFont, ImageOps
CELL = 14
TTF = '/usr/share/fonts/google-noto/NotoSans-CondensedMedium.ttf'
SIZE, HX, SS, BASE = 31, 0.90, 8, 28          # px size, horizontal squeeze, supersampling, baseline row
UP = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'
UPJ = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'
SLOT = {c: 0xA0 + i for i, c in enumerate(UP)}
SLOT.update({c: 0xC0 + i for i, c in enumerate(UP.lower())})
SLOT.update({'Ё': 0x5E, 'ё': 0x7C})            # '^' and '|' are never displayed by the game
def jis(c):
    if c in UPJ: return 0x8440 + UPJ.index(c)
    k = 0x8470 + UPJ.lower().index(c); return k + (k >= 0x847F)
def render(c, ft):
    im = Image.new('L', (80 * SS, 32 * SS), 0)
    ImageDraw.Draw(im).text((20 * SS, BASE * SS), c, font=ft, fill=255, anchor='ls')
    for k in range(12):                           # the game advances a fixed CELL px per char: squeeze wide letters
        r = im.resize((round(80 * HX * 0.96 ** k), 32), Image.BOX)
        bb = r.point(lambda v: 255 if v > 60 else 0).getbbox()
        if bb[2] - bb[0] <= CELL: break
    return r.crop((bb[0], 0, bb[2], 32))
def main():
    src, dst = sys.argv[1:3]; ft = ImageFont.truetype(sys.argv[3] if len(sys.argv) > 3 else TTF, SIZE * SS)
    b = bytearray(open(src, 'rb').read()); assert b[:4] == b'VFNT'
    u = lambda o: struct.unpack_from('<I', b, o)[0]
    rng = [(u(0x40 + i * 4), u(0x80 + i * 4), u(0xC0 + i * 4)) for i in range(16) if u(0x80 + i * 4)]
    ent = lambda c: next(0x104 + 4 * (g + c - s) for s, e, g in rng if s <= c <= e)
    data = 0x104 + 4 * u(0x100)
    for c, slot in SLOT.items():
        e = u(ent(jis(c))); ow, off = e >> 24, e & 0xFFFFFF
        im = ImageOps.flip(render(c, ft)); w = im.width       # bitmaps are stored bottom-up, column-major, 2bpp
        assert w <= ow, (c, w, ow)
        for x in range(w):
            v = 0
            for y in range(32): v |= round(im.getpixel((x, y)) / 85) << (2 * y)
            b[data + off + 8 * x:data + off + 8 * x + 8] = v.to_bytes(8, 'little')
        b[data + off + 8 * w:data + off + 8 * ow] = bytes(8 * (ow - w))   # wipe stale columns (they bleed into the cell)
        for code in (jis(c), slot): struct.pack_into('<I', b, ent(code), (w << 24) | off)
    open(dst, 'wb').write(b); print('patched', len(SLOT), 'glyphs')
main()
