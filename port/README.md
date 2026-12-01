# Порт русика ZoG (PC) на Vita (rePatch)

## Структура
- `ru_pc/`, `ru_pc_x/`, `ru_pc_dec/` — інсталятор ZoG розпакований, `.dat` розпаковані, Falcom BZ розпаковано.
- `vita/data`, `vita/data0` — розпаковані `repatch\...\data*.psarc`.
- `out/msg_ru/` — перекладені `msg/*.mbin` (діалоги).
- `out/rePatch/PCSG00490/gamedata/data.psarc` — зібраний архів із підміненими `data_3rd/msg/*.mbin`.
- `tools/` — скрипти (Node.js).

## Кодування PC-русика
Однобайтове: малі `а..п` = 0x91..0xA1, `р..я` = 0xA4..0xB3 (0xA2, 0xA3 порожні), великі `А..П` = 0xB4..0xC4, `Р..Я` = 0xC5..0xD4 (з `ё`/`Ё` після `е`/`Е`).
Відображення: `tools/dec.js`.

## Кодування Vita
Shift-JIS; кирилиця в однобайтових слотах (А..Я=0xA0.., а..я=0xC0.., Ё=0x5E, ё=0x7C). Деталі — `HANDOFF.md`.

## Стиснення
Falcom BZ mode 2, потік з байта 2 файла (`tools/falcz.js`).

## Збирання
`./build.sh <repatch/PCSG00490/gamedata>` (потрібні node, python3 + Pillow, шрифт Noto Sans Condensed).

## Скрипти
- `psarc_extract.js`, `psarc_build.js` — розпакувати / зібрати PSARC.
- `font_build.py` — вузька кирилиця у VFNT. `sys_files.py` — jis2ucs.bin, psele.txt.
- `conv_msg.js` — діалоги (`match_all.js`, `align.js`, `pc_dialogs.js`, `wrap.js`, `manual_ru.txt`).
- `conv_tables.js` — таблиці t_*._dt (`table_lib.js`, `manual_tables.js`).
- `conv_scen.js` — імена NPC і меню у сценаріях.
- `conv_chest.js` (скрині), `conv_monsters.js`/`conv_note.js`, `conv_books.js`, `conv_misc.js`, `terms.js`, `manual_*` — решта текстів.
- `tex_build.py`, `tex_help.py`, `tex_misc.py` — текстури.
- `eboot_patch.py` — рядки інтерфейсу (`self_lib.py`, `eboot_ru.txt`).

## Статус
Див. `HANDOFF.md`.
