# go.sh: wait for the title screen
S=${S:-/tmp/tits3c_test}; mkdir -p $S; T=$(cd $(dirname $0); pwd)
cd $S; python3 -c "import time;time.sleep($1)"; for k in 1 2 3 4; do echo "START wait:1500 START wait:1500" > fifo; python3 -c "import time;time.sleep(5)"; done
timeout 10 python3 $T/shot.py $(cat disp) k0.png
