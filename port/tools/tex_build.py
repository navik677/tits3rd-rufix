#!/usr/bin/env python3
"""Redraw UI / subtitle textures in Russian.  Usage: tex_build.py <vita data_3rd> <out data_3rd> [preview dir]"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import itp_lib as I
SRC, DST = sys.argv[1:3]; PREV = sys.argv[3] if len(sys.argv) > 3 else None
N = '/usr/share/fonts/google-noto/NotoSerif-'; F = {'sb': N + 'CondensedSemiBold.ttf', 'xc': N + 'ExtraCondensedSemiBold.ttf', 'it': N + 'CondensedMediumItalic.ttf',
     'b': N + 'CondensedBold.ttf', 'sans': '/usr/share/fonts/google-noto/NotoSans-CondensedBold.ttf', 'lib': '/usr/share/fonts/liberation-serif-fonts/LiberationSerif-Regular.ttf', 'bi': N + 'CondensedBoldItalic.ttf'}
SS = 4
class Tex:
    def __init__(s, name):
        s.name = name; b = open(f'{SRC}/{name}.itp', 'rb').read(); s.t, s.w, s.h, s.pal, s.px = I.decode(b)
        p = np.frombuffer(s.pal, np.uint8).reshape(-1, 4); s.P = p; s.idx = np.frombuffer(s.px, np.uint8).reshape(s.h, s.w).copy()
        s.orig = p[s.idx].copy(); s.a = s.orig.astype(np.float32)
    def clear(s, x0, y0, x1, y1): s.a[y0:y1, x0:x1] = 0
    def copy(s, sx, sy, w, h, dx, dy): s.a[dy:dy + h, dx:dx + w] = s.orig[sy:sy + h, sx:sx + w]
    def over(s, layer, x0, y0):                                   # alpha composite an RGBA float layer
        h, w = layer.shape[:2]; y1, x1 = min(s.h, y0 + h), min(s.w, x0 + w); L = layer[:y1 - y0, :x1 - x0]; D = s.a[y0:y1, x0:x1]
        sa, da = L[..., 3:4] / 255, D[..., 3:4] / 255; oa = sa + da * (1 - sa)
        rgb = np.where(oa > 0, (L[..., :3] * sa + D[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6), 0); s.a[y0:y1, x0:x1] = np.concatenate([rgb, oa * 255], -1)
    def text(s, box, txt, font, size, fill, outline=None, ow=0, glow=None, gw=0, shadow=None, sd=(1, 1), align='l', mirror=False, vshift=0):
        x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0; W, H = w * SS, h * SS
        ft = ImageFont.truetype(F.get(font, font), int(size * SS)); pad = int(max(ow, 1) * SS)
        lines = txt.split('\n'); lh = H / len(lines); mask = Image.new('L', (W, H), 0)
        for k, l in enumerate(lines):
            bb = ft.getbbox(l, anchor='ls'); tw = bb[2] - bb[0]; m = Image.new('L', (max(1, tw + 2 * pad), H), 0)
            base = lh * k + lh / 2 + size * SS * 0.36 + vshift * SS; ImageDraw.Draw(m).text((pad - bb[0], base), l, font=ft, fill=255, anchor='ls')
            if m.width > W: m = m.resize((W, H), Image.LANCZOS)     # squeeze to fit
            px = 0 if align == 'l' else W - m.width if align == 'r' else (W - m.width) // 2
            mask.paste(Image.fromarray(np.maximum(np.array(mask.crop((px, 0, px + m.width, H))), np.array(m))), (px, 0))
        down = lambda m: np.array(m.resize((w, h), Image.BOX), np.float32)
        def put(m, col, k=1.0, dx=0, dy=0):
            a = np.clip(m * k, 0, 255)
            if dx or dy: a = np.roll(a, (dy, dx), (0, 1))
            if mirror: a = a[:, ::-1]
            L = np.zeros((h, w, 4), np.float32); c = np.array(col, np.float32)
            if c.ndim == 1: L[..., :3] = c[:3]
            else:                                                   # vertical gradient between the given colours
                ys = np.linspace(0, len(c) - 1, h); lo = np.floor(ys).astype(int).clip(0, len(c) - 2); f = (ys - lo)[:, None]; L[..., :3] = ((c[lo] * (1 - f) + c[lo + 1] * f))[:, None, :3]
            L[..., 3] = a; s.over(L, x0, y0)
        if glow is not None: put(down(mask.filter(ImageFilter.MaxFilter(2 * (gw * SS // 2) + 1)).filter(ImageFilter.GaussianBlur(gw * SS / 1.6))), glow, 1.3)
        if shadow is not None: put(down(mask.filter(ImageFilter.GaussianBlur(SS * .5))), shadow, .9, *sd)
        if outline is not None: put(down(mask.filter(ImageFilter.MaxFilter(2 * int(ow * SS) + 1)).filter(ImageFilter.GaussianBlur(SS * .35))), outline, 1.15)
        put(down(mask), fill)
    def save(s):
        a = np.clip(np.rint(s.a), 0, 255).astype(np.int32); ch = (a != s.orig).any(-1); idx = s.idx
        if ch.any():
            u, inv = np.unique(a[ch].reshape(-1, 4), axis=0, return_inverse=True); P = s.P.astype(np.float32); pm = np.concatenate([P[:, :3] * P[:, 3:] / 255, P[:, 3:]], 1)
            um = np.concatenate([u[:, :3] * u[:, 3:] / 255, u[:, 3:]], 1).astype(np.float32)
            best = np.concatenate([((um[i:i + 4096, None] - pm[None]) ** 2 * np.array([1, 1.2, .9, 1.4], np.float32)).sum(-1).argmin(1) for i in range(0, len(um), 4096)]); idx[ch] = best[inv.ravel()]
        os.makedirs(os.path.dirname(f'{DST}/{s.name}.itp'), exist_ok=True); open(f'{DST}/{s.name}.itp', 'wb').write(I.encode1002(s.w, s.h, s.pal, idx.tobytes()))
        if PREV:
            im = Image.fromarray(s.P[idx], 'RGBA'); bg = Image.new('RGBA', im.size, (70, 70, 110, 255)); bg.alpha_composite(im); bg.convert('RGB').save(f'{PREV}/{s.name.replace("/", "_")}.png')
        print(s.name, int(ch.sum()))
def bbox(a, x0, y0, x1, y1, th=40):
    ys, xs = np.where(a[y0:y1, x0:x1, 3] > th); return x0 + xs.min(), y0 + ys.min(), x0 + xs.max() + 1, y0 + ys.max() + 1
def clean_stack(tiles):
    """background of identical buttons that differ only by their caption: prefer saturated (button) pixels over caption pixels"""
    A = np.stack(tiles).astype(np.float32); mx, mn = A[..., :3].max(-1), A[..., :3].min(-1); sat = (mx - mn) / np.maximum(mx, 1)
    med = np.median(A, 0); w = (sat > .22) & (mx > 70) & (mx < 215) & (A[..., 1] >= A[..., 0] - 12); out = med.copy(); n = w.sum(0)
    B = np.where(w[..., None], A, np.nan)
    import warnings
    with warnings.catch_warnings(): warnings.simplefilter('ignore'); v = np.nanmedian(B, 0)
    out[n > 0] = v[n > 0]
    im = np.clip(out, 0, 255).astype(np.uint8); f = np.stack([np.array(Image.fromarray(im[..., k]).filter(ImageFilter.MedianFilter(9))) for k in range(4)], -1); f[..., 3] = im[..., 3]; return f.astype(np.float32)  # caption remnants
WHITE = [(255, 255, 255), (244, 250, 240)]; DKG = [(74, 110, 22), (40, 74, 4)]
def big_tags(tx, items, x1, boxes, size):                           # green arrow tags (white caption)
    tiles = [tx.orig[y0:y0 + boxes[0][3], x0:x0 + boxes[0][2]] for x0, y0, _, _ in boxes]; bg = clean_stack(tiles)
    for (x0, y0, w, h), t in zip(boxes, items):
        xa = x1[0]; xb = x1[1]; tx.a[y0 + 7:y0 + h - 9, x0 + xa:x0 + xb - 6] = bg[7:h - 9, xa:xb - 6]
        tx.text((x0 + xa + 4, y0, x0 + xb, y0 + h), t, 'sb', size, WHITE, outline=(40, 66, 20), ow=1, glow=(30, 52, 14), gw=3)
def light_buttons(tx, items, blank, cells, size):                   # pale buttons (green caption); blank = RGBA array of an empty one
    bh, bw = blank.shape[:2]
    for (cx, cy), t in zip(cells, items):
        x0, y0, _, _ = bbox(tx.orig, cx, cy, cx + 192, cy + 48); tx.a[y0:y0 + bh, x0:x0 + bw] = blank
        tx.text((x0 + 35, y0, x0 + 172, y0 + bh), t, 'xc', size, DKG, glow=(236, 244, 214), gw=2)
def blank_button():
    c = Tex('campmenu/camp00'); x0, y0, x1, y1 = bbox(c.orig, 830, 600, 1024, 656); return c.orig[y0:y1, x0:x1].astype(np.float32).copy()
BLANK = blank_button()
def labels(tx, rows, box, size, fill, font='sans', **kw):
    for (x, y), t in rows: tx.clear(x, y, x + box[0], y + box[1]); tx.text((x, y, x + box[0], y + box[1]), t, font, size, fill, **kw)

# ---- camp menu ----
def camp00():
    t = Tex('campmenu/camp00'); big_tags(t, ['Статус', 'Снаряж.', 'Орбмент', 'Предметы', 'Тактика', 'Система'], (42, 196), [(0, 544 + 64 * i, 219, 55) for i in range(6)], 31)
    cells = [(256, 544 + 48 * i) for i in range(10)] + [(448, 544 + 48 * i) for i in range(4)] + [(448, 544 + 48 * i) for i in range(6, 10)]
    light_buttons(t, ['КУПИТЬ', 'ПРОДАТЬ', 'ОБМЕН', 'УЙТИ', 'ОРБМЕНТ', 'СЛОТ', 'ОТДЫХ', 'РАЗМЕН', 'НАСТРОЙКА', 'ТИТУЛ', 'СОХРАНИТЬ', 'ЗАГРУЗИТЬ', 'УДАЛИТЬ', 'ОПЦИИ', 'МАГИЯ', 'КВАРЦ', 'СНАРЯЖ.', 'НАВЫК'], BLANK, cells, 23)
    L = ['Предметы', 'Навыки', 'Снаряжение', 'Оружие', 'Броня', 'Обувь', 'Аксессуары', 'Магия', None, 'Слот', 'Кварц', 'Отряд', 'Построение', 'Покупка', 'Продажа', 'Обмен', 'Бойцы', 'Эффекты']
    for i, x in enumerate(L):
        y = 545 + 20 * i; t.clear(670, y, 802, y + 20)
        if x: t.text((676, y, 800, y + 20), x, 'sans', 15, [(96, 140, 30), (52, 92, 8)], glow=(232, 240, 208), gw=3)
        else: t.text((678, y, 800, y + 20), 'Магия', 'sans', 15, (196, 180, 150))
    t.save()
def waku4():
    t = Tex('campmenu/c_waku4'); GOLD = [(252, 236, 170), (226, 170, 70)]
    for (x, y, w, h), s in (((258, 170, 84, 20), 'Эффекты'), ((258, 194, 84, 20), 'Мастер'), ((258, 218, 90, 20), 'Стихия'), ((322, 74, 60, 20), 'Магия')):
        t.clear(x, y, x + w, y + h); t.text((x + 1, y, x + w, y + h), s, 'sans', 16, GOLD, outline=(40, 30, 14), ow=1)
    for (x, y, w, h), s in (((452, 321, 60, 22), 'Мира'), ((452, 354, 60, 22), 'Время'), ((452, 388, 60, 22), 'Медаль')):
        t.clear(x, y, x + w, y + h); t.text((x + 2, y, x + w, y + h), s, 'b', 18, [(222, 200, 164), (186, 158, 118)], outline=(52, 40, 28), ow=.7)
    tabs = ['ЛЕКАР.', 'СНАР.', 'КВАРЦ', 'КЛЮЧ.', 'ЕДА', 'КНИГИ', 'DLC']
    cells = [(2 + 64 * i, 322) for i in range(7)] + [(130, 258)]; names = tabs + ['РЫБА']
    for dy in (0, 32):
        st = np.stack([t.orig[y + dy:y + dy + 30, x:x + 60] for x, y in cells]).astype(np.float32)
        lum = st[..., :3].mean(-1); mx = st[..., :3].max(-1); sat = (mx - st[..., :3].min(-1)) / np.maximum(mx, 1)
        w = (sat > .3) & (lum > (60 if dy == 0 else 30)); B = np.where(w[..., None], st, np.nan); import warnings
        with warnings.catch_warnings(): warnings.simplefilter('ignore'); bg = np.nanmedian(B, 0)
        med = np.median(st, 0); bg = np.where(np.isnan(bg), med, bg)
        for (x, y), s in zip(cells, names):
            t.a[y + dy + 5:y + dy + 27, x + 5:x + 55] = bg[5:27, 5:55]
            t.text((x + 4, y + dy + 3, x + 56, y + dy + 29), s, 'xc', 17, (250, 255, 240) if dy == 0 else (92, 100, 76), outline=(44, 78, 16) if dy == 0 else (24, 34, 12), ow=1, align='c')
    for (x, y, w, h), s in (((2, 396, 92, 22), 'Меню'), ((98, 396, 94, 22), 'Сеть'), ((194, 394, 142, 22), 'Поддержка')):
        t.clear(x, y, x + w, y + h); t.text((x + 2, y, x + w, y + h), s, 'sans', 17, [(220, 240, 255), (150, 196, 240)])
    t.save()
def names():
    A = ['Эстель', 'Шеразарда', 'Клоэ', 'Тита', 'Кевин', 'Жозетта', 'Мюллер', 'Риз', 'Дин', 'Рокко']; B = ['Джошуа', 'Оливер', 'Агат', 'Зейн', 'Иналес', 'Ричард', 'Джулия', 'Ренна', 'Рейс']
    t = Tex('campmenu/sname'); G = [(255, 246, 214), (236, 196, 128)]
    rows = [((0, 32 * i), s) for i, s in enumerate(A)] + [((128, 32 * i), s) for i, s in enumerate(B)] + [((0, 480), 'Отряд'), ((128, 480), 'Запас')]
    labels(t, rows, (126, 24), 18, G, 'sans', outline=(70, 44, 16), ow=1.2, vshift=-1); t.save()
    t = Tex('campmenu/sname2'); rows = [((4, 32 * i), s) for i, s in enumerate(A)] + [((132, 32 * i), s) for i, s in enumerate(B + ['Незнакомец'])]
    for (x, y), s in rows: t.clear(x, y, x + 122, y + 24); t.text((x + 4, y, x + 120, y + 22), s, 'sans', 16, (14, 92, 14))
    t.save()
def shortcut():
    t = Tex('etc/shortcut'); cells = [(8 + 256 * i, 6 + 72 * j) for j in range(3) for i in (0, 1)]; bg = clean_stack([t.orig[y:y + 60, x:x + 239] for x, y in cells])
    for (x, y), s in zip(cells, ['Книга рецептов', 'Справочник монстров', 'Дневник Рыцаря', 'Куб отшельника', 'Состав отряда', 'Удалённый доступ']):
        t.a[y + 12:y + 48, x + 24:x + 215] = bg[12:48, 24:215]; t.text((x + 24, y + 2, x + 215, y + 56), s, 'sb', 22, WHITE, outline=(24, 60, 10), ow=1, glow=(20, 46, 8), gw=3, align='c')
    t.save()
def note_i():
    t = Tex('note/c_note_i'); cells = [(1, 7), (1, 65), (2, 129), (1, 200)]; bg = clean_stack([t.orig[y:y + 51, x:x + 222] for x, y in cells])
    for (x, y), s in zip(cells, ['Книга рыбака', 'Справочник монстров', 'Дневник Рыцаря', 'Книга рецептов']):
        t.a[y + 10:y + 41, x + 14:x + 208] = bg[10:41, 14:208]; t.text((x + 14, y, x + 208, y + 51), s, 'sb', 22, WHITE, outline=(40, 62, 18), ow=1, glow=(30, 50, 12), gw=3, align='c')
    t.save()
# ---- title ----
def title():
    t = Tex('visual/extra00'); big_tags(t, ['НОВАЯ ИГРА', 'ЗАГРУЗКА', 'ОПЦИИ', 'ГАЛЕРЕЯ'], (40, 186), [(0, 688 + 56 * i, 219, 52) for i in range(4)], 29)
    cells = [(236, 688 + 48 * i) for i in range(4)] + [(436, 832 + 48 * i) for i in range(4)] + [(636, 832 + 48 * i) for i in range(4)]
    light_buttons(t, ['ЛЕГКО', 'НОРМА', 'ТРУДНО', 'КОШМАР', 'ВЫХОД', 'МУЗЫКА', 'ГЕРОИ', 'НАВЫКИ', 'АРТЫ', 'ВИДЕО', 'СОБЫТИЯ', 'МИНИ-ИГРЫ'], BLANK, cells, 23)
    t.clear(20, 556, 470, 604); t.text((20, 556, 430, 602), 'НАЖМИТЕ КНОПКУ START', 'b', 33, WHITE, outline=(24, 34, 60), ow=1.5, align='c')
    t.clear(236, 606, 736, 688); t.text((240, 606, 730, 660), 'Легенда о героях', 'sb', 46, WHITE, outline=(40, 52, 70), ow=1.5, align='c'); t.text((240, 654, 730, 688), '–Следы в небе: 3-я глава Evolution–', 'sb', 25, WHITE, outline=(40, 52, 70), ow=1.2, align='c'); t.save()
# ---- battle ----
def battle():
    t = Tex('battle/battle1'); W = [(255, 255, 255), (232, 236, 224)]
    for (x0, y0, x1, y1), s in zip([(346, 8, 448, 42), (352, 54, 448, 88), (358, 103, 440, 137), (358, 152, 444, 186), (356, 198, 446, 232), (360, 247, 440, 281)], ['Атака', 'Навыки', 'Предмет', 'Побег', 'Ход', 'Магия']):
        t.clear(x0, y0, x1, y1); t.text((x0, y0, x1, y1), s, 'sb', 24, W, outline=(20, 24, 16), ow=1.5, align='c')
    x0, y0, x1, y1 = 291, 475, 383, 507; t.a[476:506, 291:384] = np.median(t.orig[476:506, 384:422], (0, 1)); t.a[476:506, 384:422] = np.median(t.orig[476:506, 384:422], (0, 1)); t.a[475:507, 288:424] = t.a[475:507, 288:424]
    t.text((292, 476, 422, 506), 'Шанс успеха', 'xc', 20, W, outline=(20, 24, 16), ow=1); t.save()
    t = Tex('battle/battle5'); C = [(255, 255, 255), (214, 216, 220)]; RED = [(255, 176, 160), (224, 60, 50)]; Y = [(255, 250, 214), (236, 214, 150)]
    for i, (s, c) in enumerate((('ЛЕЧ. HP', Y), ('ЛЕЧ. EP', Y), ('ЛЕЧ. CP', Y), ('КРИТ', RED), ('МАГИЯ 0', C), ('НАВЫК 0', C), ('СЕПИТ', C), ('НАТИСК', C), ('ЯРОСТЬ', RED), ('ПРЕДМЕТ', C))):
        y = 32 * (i + 1) + 2; t.clear(16, y, 160, y + 31); t.text((20, y, 155, y + 31), s, 'sb', 25, c, outline=(30, 30, 36), ow=1, align='r')
    for i, (s, c) in enumerate((('ИСЧЕЗН.', C), ('СМЕРТЬ', RED), ('ЩИТ', C))):
        y = 130 + 32 * i; t.clear(200, y, 322, y + 31); t.text((204, y, 316, y + 31), s, 'sb', 25, c, outline=(30, 30, 36), ow=1, align='r')
    for (x0, y0, x1, y1), s, sz, c, f in (((356, 34, 442, 64), 'Сепит', 23, Y, 'sb'), ((362, 68, 432, 98), 'Вещи', 23, Y, 'sb'), ((334, 97, 432, 128), 'Уровень!', 23, [(255, 226, 140), (230, 150, 50)], 'b'), ((414, 148, 510, 190), 'ЛИМИТ\nВРЕМЕНИ', 17, (255, 255, 255), 'sans'),
            ((190, 264, 500, 314), 'Общий бонус', 43, [(255, 255, 244), (224, 206, 160)], 'bi'), ((412, 326, 506, 354), 'Навык', 23, Y, 'sans'), ((404, 357, 506, 386), 'S-навык', 23, Y, 'sans'), ((254, 385, 468, 416), 'БОНУС ТАКТИКИ', 25, Y, 'sans'), ((260, 416, 376, 450), 'Бонус!', 29, [(255, 250, 200), (240, 170, 40)], 'b')):
        t.clear(x0, y0, x1, y1); t.text((x0, y0, x1, y1), s, f, sz, c, outline=(44, 32, 20), ow=1.5, align='c')
    t.clear(204, 330, 305, 372); t.text((206, 332, 304, 370), 'EXP×', 'bi', 36, RED, outline=(60, 20, 16), ow=1.5, align='l')
    t.clear(2, 456, 186, 504); t.text((4, 456, 184, 504), '-АВТО-', 'b', 46, C, outline=(40, 40, 46), ow=2, align='c')
    t.save()
    t = Tex('battle/battle'); t.clear(258, 222, 346, 256); t.text((260, 222, 344, 256), 'ЦЕПЬ', 'sb', 27, [(236, 246, 255), (150, 190, 236)], outline=(20, 30, 60), ow=1.2, align='c'); t.save()
    t = Tex('visual/c_gameov'); t.clear(0, 0, 256, 48); t.text((2, 2, 254, 48), 'ИГРА ОКОНЧЕНА', 'b', 37, [(255, 250, 226), (214, 168, 96), (120, 80, 40)], outline=(30, 18, 8), ow=1.5, align='c'); t.save()
# ---- subtitles ----
SUB = {530: '1203 год Септийского календаря, осень.\nПрошло чуть больше полугода после гибели Ковчега Либерли', 531: 'В ночном небе над провинцией Кройцен\nна востоке Эребонии...', 532: '...летел новейший роскошный лайнер\nкомпании "Райнфорд" - "Лузитания".',
    533: 'Легенда о героях', 534: 'Следы в небе: 3-я глава Evolution', 535: 'Куб отшельника', 536: 'Септийская церковь, Рыцари Грааля.\nСпецкорабль "Меркава-5"', 537: 'Тот же день, вечер', 538: 'Небо над центрально-западной Земурией,\nпримерно в 500 селгах от Либерла',
    539: 'Международный лайнер "Гретна"', 540: 'Тремя днями ранее, почти в самом\nцентре озера Валерия...', 541: '...там, где затонул Ковчег Либерли.', 542: 'Септийская церковь, Рыцари Грааля.\nСпецкорабль "Меркава-1"'}
def subs():
    for n, s in SUB.items():
        t = Tex(f'visual/c_vis{n}'); x0, y0, x1, y1 = bbox(t.orig, 0, 0, t.w, t.h, 10); cx, cy = (x0 + x1) // 2, (y0 + y1) // 2; k = s.count('\n') + 1; t.clear(0, 0, t.w, t.h)
        t.text((cx - 400, cy - 24 * k, cx + 400, cy + 24 * k), s, 'lib', 32, (255, 255, 255), outline=(0, 0, 0), ow=3, align='c'); t.save()
    t = Tex('visual/c_vis478'); t.clear(250, 225, 800, 400); t.text((262, 230, 800, 383), '"Следы в небе" на этом завершены.\nПродолжение следует... Легенда о героях VII.\nСпасибо за игру.', 'sb', 24, (190, 226, 250)); t.save()
# ---- chapter cards ----
CH = [('ПРОЛОГ', 'Рыцарь Грааля'), ('ГЛАВА 1', 'Фантазм'), ('ГЛАВА 2', 'Потусторонняя столица'), ('ГЛАВА 3', 'Золотой путь, серебряный путь'), ('ГЛАВА 4', 'Тёмное Клеймо'), ('ГЛАВА 5', 'Лабиринт света и тьмы'), ('ГЛАВА 6', 'Испытания хранителей'), ('ГЛАВА 7', 'Далёкие огни'), ('ФИНАЛ', 'Будущее нашей мечты')]
def erase(t, A, box, tol=26):
    """remove captions from near-identical pictures: estimate the background from the box borders, take the closest sample of the stack"""
    x0, y0, x1, y1 = box; R = A[:, y0:y1, x0:x1].astype(np.float32); M = A.astype(np.float32).mean(0); h, w = y1 - y0, x1 - x0
    sm = lambda v: np.stack([np.convolve(np.pad(v[:, k], 3, 'edge'), np.ones(7) / 7, 'valid') for k in range(4)], 1)
    top, bot = sm(M[y0 - 3:y0, x0:x1].mean(0)), sm(M[y1:y1 + 3, x0:x1].mean(0)); lf, rt = sm(M[y0:y1, x0 - 3:x0].mean(1)), sm(M[y0:y1, x1:x1 + 3].mean(1))
    fy = np.linspace(0, 1, h)[:, None, None]; fx = np.linspace(0, 1, w)[None, :, None]; V = top[None] * (1 - fy) + bot[None] * fy; H = lf[:, None] * (1 - fx) + rt[:, None] * fx
    wv, wh = 1 / (np.minimum(fy, 1 - fy) * h + 4), 1 / (np.minimum(fx, 1 - fx) * w + 4); E = (V * wv + H * wh) / (wv + wh)
    d = np.abs(R - E[None])[..., :3].sum(-1); k = d.argmin(0); best = np.take_along_axis(R, k[None, ..., None], 0)[0]; dm = np.take_along_axis(d, k[None], 0)[0][..., None]
    f = np.clip((dm - tol) / tol, 0, 1); t.a[y0:y1, x0:x1] = best * (1 - f) + E * f
def chapters():
    T = [Tex(f'visual/c_vis{370 + i}') for i in range(9)]; A = np.stack([t.orig for t in T])
    for t, (c, n) in zip(T, CH):
        erase(t, A, (396, 168, 566, 206)); erase(t, A, (160, 214, 808, 284))
        t.text((330, 168, 630, 206), c, 'sb', 22, (214, 200, 176), outline=(24, 16, 10), ow=1, align='c'); t.text((200, 218, 760, 282), n, 'it', 44 if len(n) < 16 else 36, [(255, 250, 240), (226, 210, 186)], outline=(20, 12, 6), ow=1.5, align='c'); t.save()
    T = [Tex(f'visual/c_vis{380 + i}') for i in range(9)]; A = np.stack([t.orig for t in T])
    for t, (c, n) in zip(T, CH):
        erase(t, A, (100, 374, 198, 400), 60); erase(t, A, (14, 404, 296, 442), 60); erase(t, A, (110, 496, 190, 530))
        t.text((70, 370, 230, 404), c, 'sb', 18, (250, 244, 232), outline=(70, 46, 28), ow=1, align='c'); t.text((24, 404, 276, 442), n, 'it', 25, (255, 252, 244), outline=(60, 38, 22), ow=1, align='c')
        t.text((90, 496, 206, 530), 'КОНЕЦ', 'sb', 21, (240, 234, 222), outline=(16, 10, 6), ow=1, align='c'); t.save()
def hints():
    for n, s in ((700, 'Исследуйте то, что ярко\nсияет искусственным светом,\nозаряя ночное небо,\nи обретёте сияние.'), (701, 'Осмотрите стеклянный гроб,\nи обретёте сияние.'), (702, 'Исследуйте одни из шести\nврат, что управляют потоком\nжелезной реки,\nи обретёте сияние.')):
        t = Tex(f'visual/c_vis{n}'); k = s.count('\n') + 1; t.a[16:166, 34:402] = t.orig[190, 200]
        t.text((44, 20, 396, 20 + 32 * k), s, 'sans', 25, (176, 40, 18), mirror=True, align='l'); t.save()
if __name__ == '__main__':
    only = sys.argv[4:] if len(sys.argv) > 4 else ['camp00', 'waku4', 'names', 'shortcut', 'note_i', 'title', 'battle', 'subs', 'chapters', 'hints']
    for f in only: globals()[f]()
