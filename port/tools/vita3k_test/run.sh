S=${S:-/tmp/tits3c_test}; mkdir -p $S; T=$(cd $(dirname $0); pwd)
rm -f $S/fifo; mkfifo $S/fifo; python3 $T/pad.py $S/fifo & 
sleep 1
gamescope --backend headless -W 960 -H 544 -w 960 -h 544 -- env SDL_JOYSTICK_ALLOW_BACKGROUND_EVENTS=1 DISABLE_GAMESCOPE_WSI=1 ENABLE_GAMESCOPE_WSI=0 QT_QPA_PLATFORM=xcb sh -c 'echo $DISPLAY > '$S'/disp; exec ~/Downloads/Vita3K-x86_64.AppImage -r PCSG00490' > $S/v3k.log 2>&1
