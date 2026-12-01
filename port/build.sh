#!/bin/bash
# Full build. Usage: ./build.sh <repatch gamedata dir>   (needs node, python3+Pillow, Noto Sans Condensed)
set -e; cd "$(dirname "$0")"; G="$1"; O=out/overlay/data_3rd
[ -d vita/data/data_3rd/text ] || node tools/psarc_extract.js "$G/data.psarc" vita/data data_3rd/msg/ data_3rd/text/ data_3rd/system/ data_3rd/scenario/ data_3rd/campmenu/ data_3rd/etc/ data_3rd/battle/ data_3rd/monsnote/ data_3rd/minigame/ data_3rd/note/ data_3rd/visual/
rm -rf out/overlay; mkdir -p $O/system
python3 tools/font_build.py vita/data/data_3rd/system/vitafont2bit.fnt $O/system/vitafont2bit.fnt
node tools/conv_msg.js $O/msg
node tools/conv_tables.js $O/text
node tools/conv_misc.js $O/text
node tools/conv_books.js $O/text
node tools/conv_scen.js $O/scenario/2
node tools/conv_monsters.js $O
python3 -B tools/tex_build.py vita/data/data_3rd $O
python3 -B tools/tex_help.py vita/data/data_3rd $O
python3 -B tools/tex_misc.py vita/data/data_3rd $O
python3 -B tools/sys_files.py vita/data/data_3rd $O
mkdir -p out/rePatch/PCSG00490/gamedata
node tools/psarc_build.js "$G/data.psarc" out/overlay out/rePatch/PCSG00490/gamedata/data.psarc ""
python3 -B tools/eboot_patch.py "$G/../eboot.bin" out/rePatch/PCSG00490/eboot.bin $O/text/t_magic._dt
cp --reflink=auto "$G/data0.psarc" out/rePatch/PCSG00490/gamedata/data0.psarc
