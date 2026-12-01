#!/usr/bin/env python3
"""More textures: place cards, portraits, mini-games, loading screens, posters.  Usage: tex_misc.py <vita data_3rd> <out data_3rd> [preview dir] [function ...]"""
import math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from tex_build import Tex, N, SS, clean_stack, bbox
import tex_build as TB
TB.F.update(md=N + 'CondensedMedium.ttf', black=N + 'CondensedBlack.ttf', sblack='/usr/share/fonts/google-noto/NotoSans-CondensedBlack.ttf', sx='/usr/share/fonts/google-noto/NotoSans-ExtraCondensedBold.ttf', sn='/usr/share/fonts/google-noto/NotoSans-Bold.ttf', sm='/usr/share/fonts/google-noto/NotoSans-CondensedMedium.ttf', bki='/usr/share/fonts/google-noto/NotoSans-CondensedBlackItalic.ttf')
def lum(a): return a[..., :3] @ np.array([.3, .59, .11], np.float32)
def dil(m, n):
    for _ in range(n): q = m.copy(); q[1:] |= m[:-1]; q[:-1] |= m[1:]; q[:, 1:] |= m[:, :-1]; q[:, :-1] |= m[:, 1:]; m = q
    return m
def inpaint(t, box, m, it=260):                              # multi-scale diffusion of the masked pixels (all channels)
    x0, y0, x1, y1 = box; A = t.a[y0:y1, x0:x1].copy(); h, w = m.shape
    if m.all() or not m.any(): return
    lv = [(A, m)]
    while min(lv[-1][0].shape[:2]) > 8 and len(lv) < 5:
        a, k = lv[-1]; H, W = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2; wgt = (~k[:H, :W]).astype(np.float32)
        s = lambda v: v.reshape(H // 2, 2, W // 2, 2, -1).sum((1, 3)); ws = s(wgt[..., None]); lv.append((np.where(ws > 0, s(a[:H, :W] * wgt[..., None]) / np.maximum(ws, 1), 0).astype(np.float32), ws[..., 0] == 0))
    cur = None
    for a, k in reversed(lv):
        if cur is None: cur = a.copy(); cur[k] = a[~k].mean(0) if (~k).any() else 0
        else: up = np.repeat(np.repeat(cur, 2, 0), 2, 1); up = np.pad(up, ((0, max(0, a.shape[0] - up.shape[0])), (0, max(0, a.shape[1] - up.shape[1])), (0, 0)), 'edge')[:a.shape[0], :a.shape[1]]; cur = np.where(k[..., None], up, a)
        for _ in range(it // len(lv)):
            P = np.pad(cur, ((1, 1), (1, 1), (0, 0)), 'edge'); B = (P[:-2, 1:-1] + P[2:, 1:-1] + P[1:-1, :-2] + P[1:-1, 2:]) / 4; cur = np.where(k[..., None], B, cur)
    t.a[y0:y1, x0:x1] = np.where(m[..., None], cur, A)
def layer(txt, font, size, fill, outline=None, ow=0, sx=1.0, arc=0, line=1.12):   # RGBA image of a caption (supersampled)
    ft = ImageFont.truetype(TB.F.get(font, font), int(size * SS)); ls = txt.split('\n'); pad = int((ow + 3) * SS); W = int(max(ft.getlength(l) for l in ls)) + 2 * pad; lh = int(size * line * SS); H = lh * len(ls) + 2 * pad
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    for k, l in enumerate(ls): d.text((W / 2, pad + lh * k + lh * .5 + size * SS * .36), l, font=ft, fill=255, anchor='ms')
    if arc:
        A = np.array(m); B = np.zeros((H + abs(int(arc * SS)), W), np.uint8)
        for x in range(W): o = int(round(arc * SS * (1 - (2 * x / W - 1) ** 2))); o = o if arc > 0 else o + abs(int(arc * SS)); B[o:o + H, x] = A[:, x]
        m = Image.fromarray(B); H = B.shape[0]
    def col(c): 
        c = np.array(c, np.float32)
        if c.ndim == 1: return np.broadcast_to(c, (H, W, 3))
        ys = np.linspace(0, len(c) - 1, H); lo = np.floor(ys).astype(int).clip(0, len(c) - 2); f = (ys - lo)[:, None]; return np.broadcast_to((c[lo] * (1 - f) + c[lo + 1] * f)[:, None], (H, W, 3))
    out = np.zeros((H, W, 4), np.float32); outs = outline if isinstance(outline, list) else [(outline, ow)] if outline else []
    def over(a, c): nonlocal out; a = a[..., None] / 255; oa = a + out[..., 3:] / 255 * (1 - a); rgb = np.where(oa > 0, (col(c) * a + out[..., :3] * out[..., 3:] / 255 * (1 - a)) / np.maximum(oa, 1e-6), 0); out = np.concatenate([rgb, oa * 255], -1)
    for c, w in outs: over(np.array(m.filter(ImageFilter.MaxFilter(2 * int(w * SS) + 1)).filter(ImageFilter.GaussianBlur(SS * .4)), np.float32), c)
    over(np.array(m, np.float32), fill); return out, m
def put(t, box, txt, font, size, fill, outline=None, ow=0, rot=0, arc=0, align='c', line=1.12):  # fit into box, rotate, composite
    x0, y0, x1, y1 = box; o, _ = layer(txt, font, size, fill, outline, ow, arc=arc, line=line); pm = o.copy(); pm[..., :3] *= pm[..., 3:] / 255
    im = [Image.fromarray(pm[..., k]) for k in range(4)]; w, h = o.shape[1] / SS, o.shape[0] / SS; kx = min(1, (x1 - x0) / w) if not rot else 1; W, H = max(1, round(w * kx)), max(1, round(h))
    ch = [np.array((c.rotate(rot, Image.BICUBIC, expand=True) if rot else c.resize((W, H), Image.BOX)), np.float32) for c in im]
    if rot: ch = [np.array(Image.fromarray(c).resize((max(1, c.shape[1] // SS), max(1, c.shape[0] // SS)), Image.BOX), np.float32) for c in ch]
    L = np.stack(ch, -1); a = L[..., 3:]; L[..., :3] = np.where(a > 0, L[..., :3] / np.maximum(a / 255, 1e-6), 0); L = np.clip(L, 0, 255); H, W = L.shape[:2]
    px = x0 if align == 'l' else x1 - W if align == 'r' else (x0 + x1 - W) // 2; py = (y0 + y1 - H) // 2
    px, py = min(px, t.w - 1), min(py, t.h - 1); cx0, cy0 = max(0, -px), max(0, -py); t.over(L[cy0:, cx0:], px + cx0, py + cy0)
WH = [(255, 255, 255), (240, 244, 240)]
# ---- place cards: two entries per texture
PL = {30: ('Роскошный лайнер\n"Лузитания"', 'Международный лайнер\n"Гретна"'), 31: ('Первозданная земля', 'Сад отшельницы'), 32: ('Нефритовый коридор', 'Золотой путь'), 33: ('Серебряный путь', 'Лабиринт света'), 34: ('Лабиринт тьмы', 'Бесцветная\nакадемия'), 35: ('Зазеркалье', 'Неприступная крепость'), 36: ('Чёрный корабль', 'Приют "Астер"'),
      37: ('Геенна', 'Бездна'), 38: ('Фантасмагория\nПравые врата', 'Фантасмагория\nЛевые врата'), 39: ('Фантасмагория\nГлавные врата', 'Фантасмагория\nГигантские врата'), 40: ('Небесная сфера', 'ГФЗ - Подземная\nлаборатория'), 41: ('Прощальная арена', 'Золотой и серебряный\nпути'), 42: ('Зал луны', 'Зал звёзд'), 43: ('Зал солнца', None)}
def place():
    for n, (a, b) in PL.items():
        t = Tex(f'visual/c_plac{n}'); t.clear(0, 0, 512, 400)
        for y, s in ((0, a), (160, b)):
            if not s: continue
            k = s.count('\n') + 1                            # keep the line positions of the original: 80 px per line
            for i, l in enumerate(s.split('\n')): t.text((6, y + 14 + 80 * i, 506, y + 98 + 80 * i), l, 'md', 45, WH, outline=(10, 10, 10), ow=2, glow=(0, 0, 0), gw=6, align='c')
        t.save()
# ---- portraits of the status screen
BU = {'05': 'Агат Кроснер', '06': 'Тита Рассел', '07': 'Зейн Ватек', '08': 'Кевин Грэхем', '09': 'Иналес Эльфид', '10': 'Алан Ричард', '100': 'Эстель Брайт', '103': 'Клаудия фон Ауслезе', '12': 'Мюллер Вандер', '13': 'Джулия Шварц', '14': 'Риз Арджент', '15': 'Ренна', '16': 'Дин', '17': 'Рокко', '18': 'Райс', '201': 'Джошуа Брайт', '202': 'Шеразарда Харвей', '203': 'Оливер Ленхайм', '204': 'Шеразарда Харвей', '205': 'Жозетта Капуа', '206': 'Риз Арджент'}
def bust():
    for n, s in BU.items():
        t = Tex(f'campmenu/bust{n}'); w = (t.orig[..., :3].min(-1) > 225) & (t.orig[..., 3] > 200); best = (0, 0, 0)
        for y in range(330, 440):
            r = np.flatnonzero(np.diff(np.concatenate([[0], w[y, 180:660].astype(int), [0]]))); 
            g = []
            for a, b in zip(r[::2], r[1::2]):                # descenders cut the underline into pieces
                if b - a < 6: continue
                if g and a - g[-1][1] < 30: g[-1][1] = b
                else: g.append([a, b])
            for a, b in g:
                dark = lum(t.orig[y + 1:y + 8, 180 + a:180 + b].astype(np.float32)).mean(1).min() < 90
                if b - a > best[0] and dark: best = (b - a, 180 + a, y)
        L, ux, uy = best; x0, x1 = ux, ux + L; assert L > 60, (n, best); box = (x0 - 8, uy - 46, x1 + 8, uy + 9)
        R = t.a[box[1]:box[3], box[0]:box[2]]; l = lum(R); dk = (l < 46) & (R[..., 3] > 30); wh = (R[..., :3].min(-1) > 200) & (R[..., 3] > 30) & dil(dk, 5); core = wh & dil(dk, 4); m = dil(wh | (dk & dil((R[..., :3].min(-1) > 240) & dil(dk, 4), 4)), 2)
        inpaint(t, box, m); ft = ImageFont.truetype(TB.F['sb'], 37 * SS); tw = min(int(ft.getlength(s) / SS) + 6, 400); rx0 = x1 - tw
        t.text((rx0 - 4, uy - 48, x1 + 4, uy + 2), s, 'sb', 37, (255, 255, 255), outline=(0, 0, 0), ow=1.6, shadow=(0, 0, 0), sd=(2, 2), align='r')
        t.a[uy - 1:uy + 5, rx0 - 3:x1 + 2] = (0, 0, 0, 255); t.a[uy:uy + 3, rx0 - 2:x1 + 1] = (255, 255, 255, 255); t.save()
# ---- boot picture: no "English Translation Patch"
def boot():
    t = Tex('visual/c_vis999'); box = (622, 464, 958, 508); R = t.a[box[1]:box[3], box[0]:box[2]]; T = t.orig[box[1]:box[3], box[0]:box[2]].astype(np.float32)
    m = (T[..., :3].min(-1) > 205); m = dil(m, 3); y0 = 470 - box[1]; m[:y0 - 2] = False; m[:, :634 - box[0] - 3] = False; m[:, 946 - box[0] + 5:] = False
    sh = np.roll(dil(m, 1), (2, 2), (0, 1)); inpaint(t, box, m | sh); t.save()
def titlecredit():                                           # title screen: the copyright line without "Translation Patch by ..."
    t = Tex('visual/title'); b = (76, 512, 890, 542); R = t.a[b[1]:b[3], b[0]:b[2]]; m = np.zeros(R.shape[:2], bool); m[2:28, 4:-4] = True; inpaint(t, b, m, 500)
    t.text((80, 512, 880, 542), '©2016 Chara-Ani Corporation. All Rights Reserved. / © Nihon Falcom Corporation.', 'sb', 18, (255, 255, 255), glow=(70, 50, 50), gw=3, align='c'); t.save()
def loading():
    t = Tex('etc/c_mouse'); t.clear(30, 446, 250, 486); t.text((36, 446, 250, 486), 'Загрузка...', 'sn', 28, (255, 255, 255)); t.clear(28, 490, 200, 512); t.text((34, 490, 200, 511), 'АВТОСОХРАНЕНИЕ', 'sn', 13, (255, 255, 255)); t.save()
def monsarea():
    t = Tex('monsnote/area'); o = t.orig[..., 3] > 40
    cols = lambda y0, y1: [g for g in runs(o[y0:y1].any(0))]
    A = ['ПРОЛОГ', 'ГЛАВА 1', 'ГЛАВА 2', 'ГЛАВА 3', 'ГЛАВА 4', 'ГЛАВА 5', 'ГЛАВА 6_1', 'ГЛАВА 6_2']; B = ['ГЛАВА 7_1', 'ГЛАВА 7_2', 'ФАНТАСМАГ.', 'ЛУНА', 'ЗВЕЗДА', 'СОЛНЦЕ', '?????']
    for (y0, y1), names in (((0, 112), A), ((112, 256), B)):
        cs = [c for c in cols(y0, y1) if c[1] - c[0] > 5][::-1]; print(len(cs), len(names), cs)
        for (x0, x1), s in zip(cs, names):
            ys = np.flatnonzero(o[y0:y1, x0:x1].any(1)); top = y0 + ys.min(); t.clear(x0, y0 if False else top, x1, y0 + ys.max() + 1); h = (112 if y0 == 0 else 256) - top; W = h - 2; H = x1 - x0
            lay, _ = layer(s, 'black', H * .98, (255, 255, 255)); im = Image.fromarray(lay[..., 3]).resize((min(W, max(1, round(lay.shape[1] / SS))), round(lay.shape[0] / SS)), Image.BOX); a = np.array(im.rotate(-90, expand=True), np.float32); dx = (a.shape[1] - H) // 2; a = a[:, max(0, dx):max(0, dx) + H]
            L = np.zeros(a.shape + (4,), np.float32); L[..., :3] = 255; L[..., 3] = a; t.over(L, x0, top)
    t.save()
def runs(v):
    r = np.flatnonzero(np.diff(np.concatenate([[0], v.astype(int), [0]]))); return list(zip(r[::2], r[1::2]))
# ---- mini-games
def quizword():
    for n, s, sz, rot in ((2, 'ВЕРНО!', 280, 0), (3, 'НЕВЕРНО!', 280, 0), (4, 'ВРЕМЯ\nВЫШЛО!', 250, 0), (5, 'ВОПРОС', 280, 0), (6, 'УРА!', 300, 0), (7, 'ИГРА\nОКОНЧЕНА', 240, 0)):
        t = Tex(f'minigame/m08_000{n}'); o = t.orig; w = (o[..., :3].min(-1) > 215) & (o[..., 3] > 0); ys, xs = np.where(w & (o[..., 3] > 200)); bx = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
        sat = o[..., :3].max(-1).astype(int) - o[..., :3].min(-1); fg = (sat < 60) & (o[..., 3] > 0); m = dil(fg, 4)
        shape = (sat > 60) & (o[..., 3] > 40)
        if shape.sum() > t.w * t.h * .01:                               # symbol behind the caption: rebuild it from its flat colour and its symmetric outline
            c = np.median(o[shape], 0); rebuilt = {2: 'ring', 3: 'cross', 4: 'tri', 6: 'star'}.get(n); ysh, xsh = np.where(shape); X0, Y0, X1, Y1 = xsh.min(), ysh.min(), xsh.max() + 1, ysh.max() + 1
            t.clear(0, 0, t.w, t.h); im = Image.new('L', (t.w * 2, t.h * 2), 0); d = ImageDraw.Draw(im); e = lambda *p: [v * 2 for v in p]
            vis = lambda: shape
            if rebuilt == 'ring':
                col = shape[:, (X0 + X1) // 2]; r = runs(col)[0]; d.ellipse(e(X0, Y0, X1, Y1), fill=255); th = r[1] - r[0]; d.ellipse(e(X0 + th, Y0 + th, X1 - th, Y1 - th), fill=0)
            elif rebuilt == 'cross':
                r = [q for q in runs(shape[Y0 + t.h // 24]) if q[1] - q[0] > 4][0]; th = (r[1] - r[0]) / math.sqrt(2) / 2; d.line(e(X0 + th * .7, Y0 + th * .7, X1 - th * .7, Y1 - th * .7), fill=255, width=int(th * 4)); d.line(e(X1 - th * .7, Y0 + th * .7, X0 + th * .7, Y1 - th * .7), fill=255, width=int(th * 4))
                q = Image.new('L', im.size, 0); ImageDraw.Draw(q).rectangle(e(X0, Y0, X1, Y1), fill=255); im = Image.composite(im, q, q)
            elif rebuilt == 'tri':
                th = runs(shape[Y1 - 3])[0]; d.polygon(e((X0 + X1) / 2, Y0, X1, Y1, X0, Y1), fill=255); b = runs(shape[:, (X0 + X1) // 2])[-1]; k = b[1] - b[0]; d.polygon(e((X0 + X1) / 2, Y0 + k * 2.3, X1 - k * 1.75, Y1 - k, X0 + k * 1.75, Y1 - k), fill=0)
            elif rebuilt == 'star':
                cx, R = (X0 + X1) / 2, (X1 - X0) / 2 / math.sin(math.radians(72)); cy = Y0 + R; pts = lambda R, r: [v for i in range(10) for v in (cx + (R if i % 2 == 0 else r) * math.sin(math.radians(36 * i)), cy - (R if i % 2 == 0 else r) * math.cos(math.radians(36 * i)))]
                d.polygon(e(*pts(R, R * .5)), fill=255); d.polygon(e(*pts(R * .7, R * .35)), fill=0)
            a = np.array(im.resize((t.w, t.h), Image.BOX), np.float32); L = np.zeros((t.h, t.w, 4), np.float32); L[..., :3] = c[:3]; L[..., 3] = a * c[3] / 255; t.over(L, 0, 0)
        else: t.clear(0, 0, t.w, t.h)
        k = s.count('\n') + 1; q = t.w / 1024; cy = (bx[1] + bx[3]) // 2; put(t, (2, cy - 100, t.w - 2, cy + 100), s, 'sblack', sz * q, (255, 255, 255), line=.95); t.save()
    t = Tex('minigame/m08_0000'); t.clear(0, 740, 144, 806); t.text((0, 740, 142, 800), 'Ранг', 'sn', 50, (112, 232, 144)); t.save()
def cards():
    t = Tex('minigame/m02_0003'); G = [(255, 255, 255), (236, 244, 226)]
    tiles = [(8, 10 + 68 * i) for i in range(4)]
    for dx, dark in ((0, 0), (272, 1)):
        st = np.stack([t.orig[10 + 68 * i:62 + 68 * i, 8 + dx:240 + dx] for i in range(4)]); bg = clean_stack(list(st))
        for i, s in enumerate(('ЕЩЁ', 'ХВАТИТ', 'УДВОИТЬ', 'СДАТЬСЯ')):
            y = 10 + 68 * i; t.a[y + 8:y + 44, 34 + dx:236 + dx] = bg[8:44, 26:228]; t.text((36 + dx, y, 232 + dx, y + 52), s, 'sb', 31, G if not dark else [(168, 172, 162), (150, 156, 144)], outline=(30, 50, 14), ow=1.5)
    t.clear(48, 344, 395, 394); t.text((52, 346, 390, 396), 'ХОД ИГРОКА', 'sn', 41, [(255, 244, 180), (222, 150, 40)], outline=(60, 40, 10), ow=1.2); t.clear(100, 414, 456, 466); t.text((100, 416, 452, 466), 'ХОД ДИЛЕРА', 'sn', 41, [(224, 250, 255), (120, 180, 200)], outline=(20, 40, 50), ow=1.2, align='r'); t.save()
    t = Tex('minigame/m02_0004'); rows = runs((t.orig[..., 3] > 40).any(1)); rows = [r for r in rows if r[1] - r[0] > 30]; print('m02_0004', rows)
    C = {'r': [(255, 150, 90), (214, 60, 40)], 'b': [(150, 200, 255), (70, 120, 220)], 'g': [(190, 240, 120), (70, 160, 50)], 's': [(220, 220, 224), (130, 130, 140)], 'y': [(255, 230, 110), (240, 140, 30)], 'm': [(140, 220, 90), (240, 120, 60)]}
    for (y0, y1), s, c in zip(rows, ('ПОБЕДА', 'ПРОИГРЫШ', 'НИЧЬЯ', 'ПЕРЕБОР', 'БЛЭКДЖЕК', 'СДАЧА'), 'rbgsym'): t.clear(0, y0 - 2, t.w, y1 + 2); t.text((180, y0 - 12, 844, y1 + 14), s, 'sblack', (y1 - y0) * .98, C[c], outline=(250, 250, 250), ow=2, align='c')
    t.save()
    t = Tex('minigame/m04_0003'); rows = [r for r in runs((t.orig[..., 3] > 40).any(1)) if r[1] - r[0] > 30]; print('m04_0003', rows)
    for (y0, y1), s, c in zip(rows, ('НЕТ ПАРЫ', 'ПАРА', 'ДВЕ ПАРЫ', 'ТРОЙКА', 'СТРИТ', 'ФЛЭШ', 'ФУЛЛ-ХАУС', 'КАРЕ', 'СТРИТ-ФЛЭШ', 'РОЯЛ-ФЛЭШ'), 'srbygbymym'):
        xs = np.flatnonzero((t.orig[y0:y1, :, 3] > 40).any(0)); cx = 254; t.clear(0, max(0, y0 - 2), 520, y1 + 2); t.text((cx - 236, max(0, y0 - 8), cx + 236, y1 + 10), s, 'sblack', (y1 - y0) * .98, C[c], outline=(250, 250, 250), ow=2, align='c')
    t.save()
    t = Tex('minigame/m04_0002')
    for dx, dark in ((0, 0), (272, 1)):
        st = np.stack([t.orig[10 + 68 * i:62 + 68 * i, 8 + dx:240 + dx] for i in range(2)]); bg = np.median(np.concatenate([st, st]), 0).astype(np.float32)
        src = Tex('minigame/m02_0003'); q = np.stack([src.orig[10 + 68 * i:62 + 68 * i, 8 + dx:240 + dx] for i in range(4)]); bg = clean_stack(list(q))
        for i, s in enumerate(('МЕНЯТЬ', 'ОСТАВИТЬ ВСЁ')): y = 10 + 68 * i; t.a[y + 8:y + 44, 34 + dx:236 + dx] = bg[8:44, 26:228]; t.text((36 + dx, y, 232 + dx, y + 52), s, 'sb', 30, G if not dark else [(168, 172, 162), (150, 156, 144)], outline=(30, 50, 14), ow=1.5)
    for x0, c, o in ((4, (190, 190, 190), (60, 60, 60)), (92, (255, 255, 255), (150, 100, 10))):
        R = t.a[140:164, x0 + 8:x0 + 74]; t.a[140:164, x0 + 8:x0 + 74] = np.linspace(0, 1, 24)[:, None, None] * t.orig[163, x0 + 40].astype(np.float32) + (1 - np.linspace(0, 1, 24)[:, None, None]) * t.orig[140, x0 + 40].astype(np.float32); t.text((x0, 138, x0 + 82, 166), 'ДЕРЖАТЬ', 'sblack', 17, c, outline=o, ow=1, align='c')
    t.save()
    t = Tex('minigame/m10_0002'); RED = (140, 6, 8)
    def btn(x0, y0, s, color, white=False):
        x1, y1 = x0 + 178, y0 + 48; o = t.orig[y0:y1, x0:x1].astype(np.float32); R = o.copy(); prof_top, prof_bot = R[5:7].mean(0), R[40:42].mean(0); smx = lambda v: np.stack([np.convolve(np.pad(v[:, c], 9, 'edge'), np.ones(19) / 19, 'valid') for c in range(4)], 1); prof_top, prof_bot = smx(prof_top), smx(prof_bot); prof_top = np.maximum(prof_top, prof_bot * .0); f = np.linspace(0, 1, 48 - 16)[:, None, None]; R[8:40] = prof_top[None] * (1 - f) + prof_bot[None] * f
        t.a[y0 + 9:y0 + 39, x0 + 16:x1 - 16] = R[9:39, 16:-16]; t.text((x0 + 12, y0, x1 - 12, y0 + 47), s, 'sblack', 28, color, outline=None if not white else (150, 20, 20), ow=1.2, align='c')
    for i, s in enumerate(('МЕНЯТЬ', 'ОСТАВИТЬ', 'ПОДНЯТЬ', 'СПАСОВАТЬ', 'ПОДНЯТЬ', 'СПАСОВАТЬ')):
        y = 85 + 50 * i; stop = t.orig[y - 2:y + 50, 62:120].copy() if i > 3 else None; btn(0, y, s, (92, 4, 6))
        if i > 3:
            so = stop.astype(int); k = (so[..., 0] > 180) & (so[..., 1] < 110); k = dil(k, 1); t.a[y - 2:y + 50, 62:120][k] = stop[k]
        if i < 5: btn(180, y, s, RED if i < 4 else (255, 255, 255), i == 4)
    for b, s, sz in (((378, 0, 512, 84), 'КАРТЫ/\n/СУММА', 30), ((392, 140, 512, 180), 'ПРИЗ', 34), ((386, 204, 512, 244), 'МЕДАЛИ', 34), ((386, 256, 512, 314), 'СЛЕД.\nПРИЗ', 27), ((386, 332, 512, 372), 'РАУНД', 34)): t.clear(*b); t.text((b[0] + 2, b[1], b[2] - 2, b[3]), s, 'bki', sz, (255, 255, 255), outline=(20, 20, 30), ow=2, align='c')
    t.clear(140, 384, 204, 408); t.text((142, 384, 202, 408), 'РАУНД', 'sx', 18, (255, 255, 255)); t.save()
def tournament():
    t = Tex('visual/c_encnt1'); C = [(240, 236, 220), (190, 184, 160)]
    for b, s in (((0, 828, 76, 870), 'ФИНАЛ'), ((0, 894, 70, 936), 'ПОЛУ'), ((72, 894, 150, 936), 'БОЙ'), ((160, 968, 292, 1010), 'ФИНАЛ')): t.clear(*b); t.text((b[0] + 5, b[1], b[2] - 2, b[3]), s, 'b', 26, C, outline=(20, 20, 14), ow=1.5, align='l' if s != 'ФИНАЛ' or b[0] else 'l')
    t.save()
def vis475():
    t = Tex('visual/c_vis475'); t.a[52:82, 196:350] = t.a[52:82, 360:362].mean(1, keepdims=True); t.text((200, 50, 400, 84), 'Кампанелла', 'sm', 24, (236, 214, 170), outline=(40, 30, 16), ow=1.5)
    t.a[94:176, 196:684] = t.orig[185, 400]; t.text((202, 94, 684, 134), 'Я нашёл то, что искал,', 'sm', 26, (250, 238, 214)); t.text((202, 134, 684, 174), 'так что мне пора домой.', 'sm', 26, (250, 238, 214)); t.save()
# ---- posters of the mini-games
def poly(t, pts, c):
    im = Image.new('L', (t.w * 2, t.h * 2), 0); ImageDraw.Draw(im).polygon([v * 2 for p in pts for v in p], fill=255); L = np.zeros((t.h, t.w, 4), np.float32); L[..., :3] = c; L[..., 3] = np.array(im.resize((t.w, t.h), Image.BOX)); t.over(L, 0, 0)
NAVY, GOLD = (24, 22, 92), [(246, 190, 66), (206, 140, 32)]
def fishing():
    for n, who, rank, left, right, bl in ((505, 'ЛЛОЙД', 'МАСТЕР-РЫБАК', 'ВЫЗЫВАЮ ТЕБЯ\nНА ДУЭЛЬ РЫБАКОВ\nИЗ 5 РАУНДОВ!', 'ПРИНИМАЮ\nВЫЗОВ!', (204, 258, 346, 322)), (506, 'НОРЧЕ', 'МАСТЕР-РЫБАК', 'ПОКАЖИ, НА ЧТО\nТЫ СПОСОБНА!', 'НУ ДАВАЙ!', None), (507, 'БАРОН', 'РЫБАК-МАСТЕР', 'ВЫЗЫВАЮ ТЕБЯ\nНА ДУЭЛЬ РЫБАКОВ\nИЗ 15 РАУНДОВ!', 'ЧТО Ж, В БОЙ!', (268, 242, 410, 304))):
        t = Tex(f'visual/c_vis{n}'); P = [(190, 44), (330, 60), (480, 66), (630, 60), (778, 40), (776, 112), (630, 142), (480, 150), (330, 144), (194, 114)]
        poly(t, [(x, y + (-4 if i < 5 else 4)) for i, (x, y) in enumerate(P)], (255, 255, 255)); poly(t, P, NAVY); put(t, (196, 52, 774, 142), 'ЛЕГЕНДАРНЫЙ РЫБОЛОВ ЭСТЕЛЬ', 'sblack', 52, GOLD, outline=[((255, 255, 255), 2)], ow=2, arc=12)
        X0 = 410 if n == 505 else 380; Q = [(X0, 154), (540, 150), (682, 146), (678, 198), (540, 208), (X0, 208)]
        poly(t, [(x + (-3 if i in (0, 5) else 3 if i in (2, 3) else 0), y + (-3 if i < 3 else 3)) for i, (x, y) in enumerate(Q)], (255, 255, 255)); poly(t, Q, NAVY); put(t, (X0 + 6, 154, 674, 204), f'{rank} {who}', 'sblack', 33, (255, 255, 255))
        for bb, s, c in ((bl, left, (36, 30, 84)), ((638, 296 if n == 505 else 306, 716, 340 if n != 507 else 330), right, (130, 24, 60))):
            if bb is None:                                   # find the bubble of 506
                w = (t.orig[150:360, 40:420, :3].min(-1) > 250); cnt = [(w[y].sum(), y) for y in range(w.shape[0])]; bb = (0, 0, 0, 0); bb = BUB506
            t.a[bb[1]:bb[3], bb[0]:bb[2]] = (255, 255, 255, 255); t.text((bb[0] - 4, bb[1], bb[2] + 4, bb[3]), s, 'sn', 16 if s.count('\n') > 1 else 18, c, align='c')
        if n == 507:
            R = t.a[180:276, 0:108]; red = (t.orig[180:276, 0:108, 0].astype(int) - t.orig[180:276, 0:108, 1] > 70) & (t.orig[180:276, 0:108, 2] < 90); inpaint(t, (0, 180, 108, 276), dil(red, 3)); put(t, (4, 180, 114, 276), 'ПОЙМАЮ\nВСЕХ!', 'sblack', 23, (206, 40, 20), outline=(255, 250, 220), ow=2, rot=14)
        t.save()
BUB506 = (284, 280, 412, 326)
def quizposter():
    for n, s in ((501, 'Норма'), (502, 'Трудно'), (503, 'Жесть'), (504, 'Маньяк')):
        t = Tex(f'visual/c_vis{n}'); o = t.orig.astype(np.float32)
        box = (262, 34, 716, 176); R = o[box[1]:box[3], box[0]:box[2]]; sat = R[..., :3].max(-1) - R[..., :3].min(-1); m = dil((sat > 105) | (lum(R) > 246) | (lum(R) < 96), 4); Y, X = np.mgrid[box[1]:box[3], box[0]:box[2]]
        m &= ~((Y > 150) & (X > 640)); inpaint(t, box, m, 400)
        put(t, (330, 32, 520, 64), 'КАМПИ:', 'sblack', 21, (240, 70, 150), outline=(255, 255, 255), ow=2); put(t, (330, 58, 640, 94), 'КТО ХОЧЕТ СТАТЬ', 'black', 27, [(60, 160, 50), (30, 110, 30)], outline=(255, 255, 255), ow=2.2)
        put(t, (262, 80, 706, 172), 'МИРАНЕРОМ?', 'black', 66, [(255, 150, 70), (236, 70, 130)], outline=[((255, 255, 255), 5), ((200, 30, 100), 2.4)], ow=5, arc=-10)
        q = (346, 152, 606, 196); R = t.a[q[1]:q[3], q[0]:q[2]]; yl = np.array([246, 200, 60, 255], np.float32); k = (R[..., 2] - R[..., 0] > 10) | (lum(R) > 238); t.a[q[1]:q[3], q[0]:q[2]][dil(k, 2)] = np.median(R[(R[..., 0] - R[..., 2] > 90)], 0); put(t, (348, 154, 606, 194), 'ИСПЫТАНИЯ В НЕБЕ', 'sblack', 27, (70, 130, 220), outline=(255, 255, 255), ow=2)
        c = (112, 424, 200, 482); R = t.a[c[1]:c[3], c[0]:c[2]]; k = dil((R[..., 1] > 70) & (R[..., 2] > 70), 2); t.a[c[1]:c[3], c[0]:c[2]][k] = np.median(R[~k], 0); put(t, (104, 412, 210, 490), s, 'sn', 22 if len(s) < 6 else 20, (255, 255, 255), rot=9); t.save()
def arena():
    for n, s in ((515, 'Норма'), (516, 'Трудно'), (517, 'Кошмар')):
        t = Tex(f'visual/c_vis{n}'); o = t.orig.astype(np.float32)
        b = (232, 38, 712, 178); R = o[b[1]:b[3], b[0]:b[2]]; Y, X = np.mgrid[b[1]:b[3], b[0]:b[2]]; m = np.zeros(R.shape[:2], bool); m[(Y > 46) & (Y < 176) & (X > 236) & (X < 702)] = True
        inpaint(t, b, m & ~(((X - 594) / 112) ** 2 + ((Y - 190) / 34) ** 2 < 1), 400); put(t, (228, 36, 712, 70), 'ЛУЧШИЕ БОЙЦЫ ЛИБЕРЛИ СОШЛИСЬ В БИТВЕ!', 'bki', 23, (255, 255, 255), outline=(120, 10, 0), ow=1.6)
        put(t, (228, 54, 716, 182), 'АРЕНА', 'sblack', 120, [(255, 70, 20), (255, 210, 40), (255, 240, 120)], outline=[((255, 255, 255), 4), ((90, 0, 0), 2)], ow=4)
        t.a[150:240, 470:730] = np.where((np.abs(o[150:240, 470:730] - o[150:240, 470:730]).sum(-1) == 0)[..., None], t.a[150:240, 470:730], 0)
        q = (466, 146, 732, 238); st = o[q[1]:q[3], q[0]:q[2]]; starm = dil((lum(st) > 225) & (st[..., :3].min(-1) > 190), 3); Yq, Xq = np.mgrid[q[1]:q[3], q[0]:q[2]]; core = ((Xq - 594) / 84) ** 2 + ((Yq - 188) / 27) ** 2 < 1; keep = (starm & (Yq > 158) & (((Xq - 594) / 140) ** 2 + ((Yq - 192) / 50) ** 2 < 1)) | core; t.a[q[1]:q[3], q[0]:q[2]][keep] = st[keep]
        t.a[q[1]:q[3], q[0]:q[2]][core] = (255, 255, 255, 255); put(t, (516, 162, 674, 214), s, 'bki', 40, [(255, 190, 40), (240, 90, 20)], outline=(160, 20, 0), ow=1.2)
        g = (8, 212, 262, 494); R = o[g[1]:g[3], g[0]:g[2]]; Y, X = np.mgrid[g[1]:g[3], g[0]:g[2]]; band = (Y > 372 - .62 * X - 34) & (Y < 372 - .62 * X + 160); wt = (R[..., :3].min(-1) > 205) & band; inpaint(t, g, dil(wt, 4), 300)
        put(t, (0, 212, 262, 492), 'ОТВЕДАЙ УДАРА\nМОЕГО КЛИНКА!', 'bki', 33, (255, 255, 255), outline=(0, 0, 0), ow=2.4, rot=27); put(t, (70, 340, 252, 490), 'ХА-А-А-А!', 'bki', 46, (255, 255, 255), outline=(0, 0, 0), ow=2.6, rot=27); t.save()
def capua():
    t = Tex('visual/c_vis518'); o = t.orig.astype(np.float32)
    for b, f in (((288, 58, 884, 120), lambda R: (R[..., :3].min(-1) > 238) | ((R[..., 1] > 225) & (R[..., 0] < 200) & (R[..., 2] > 215))), ((390, 446, 884, 524), lambda R: (lum(R) > 190) | (lum(R) < 70))):
        R = o[b[1]:b[3], b[0]:b[2]]; inpaint(t, b, dil(f(R), 4), 300)
    put(t, (292, 56, 580, 110), 'КАПУА-ЭКСПРЕСС', 'sx', 42, (255, 255, 255), outline=(40, 90, 150), ow=1.2, align='l'); put(t, (592, 56, 880, 110), 'СЛУЖБА ДОСТАВКИ', 'sx', 42, (150, 252, 246), outline=(30, 80, 130), ow=1.2, align='r'); put(t, (500, 102, 880, 122), 'По всем вопросам обращайтесь в ближайший филиал.', 'sn', 12, (255, 255, 255), outline=(30, 80, 130), ow=1, align='r')
    t.a[142:212, 408:570] = (255, 255, 255, 255); t.text((406, 142, 572, 212), 'Обратитесь в "Капуа",\nи мы доставим ваш груз\nкуда угодно и когда\nугодно. Обещаем!', 'sn', 14, (30, 30, 30), align='c')
    put(t, (392, 440, 882, 486), 'Быстро и надёжно!', 'sx', 38, (255, 255, 255), outline=(20, 30, 50), ow=2, align='r'); put(t, (392, 482, 882, 528), '"Капуа" никогда не подведёт!', 'sx', 38, (255, 255, 255), outline=(20, 30, 50), ow=2, align='r'); t.save()
def casino():
    for n, s in ((509, 'Блэкджек'), (510, 'Покер')):
        t = Tex(f'visual/c_vis{n}'); b = (644, 484, 924, 542); R = t.orig[b[1]:b[3], b[0]:b[2]].astype(np.float32); inpaint(t, b, dil(lum(R) > 120, 3), 300); put(t, (644, 486, 900, 538), s, 'bi', 42, (255, 250, 240), outline=(40, 14, 4), ow=1.6, align='r'); t.save()
if __name__ == '__main__':
    for f in (sys.argv[4:] or ['place', 'bust', 'boot', 'titlecredit', 'loading', 'monsarea', 'quizword', 'cards', 'tournament', 'vis475', 'fishing', 'quizposter', 'arena', 'capua', 'casino']): globals()[f]()
