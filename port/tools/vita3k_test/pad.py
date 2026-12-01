# virtual Xbox pad daemon: reads commands from a FIFO ("A B X Y UP DOWN LEFT RIGHT START wait:ms")
import os,struct,fcntl,time,sys
F=sys.argv[1]
fd=os.open('/dev/uinput',os.O_WRONLY|os.O_NONBLOCK)
EV,ABS=1,3
for t in (EV,ABS): fcntl.ioctl(fd,0x40045564,t)
K={'A':0x130,'B':0x131,'X':0x133,'Y':0x134,'LB':0x136,'RB':0x137,'BACK':0x13a,'START':0x13b,'GUIDE':0x13c,'TL':0x13d,'TR':0x13e}
for k in K.values(): fcntl.ioctl(fd,0x40045565,k)
axes={0:(-32768,32767),1:(-32768,32767),2:(0,255),3:(-32768,32767),4:(-32768,32767),5:(0,255),16:(-1,1),17:(-1,1)}
mx=[0]*64; mn=[0]*64
for a,(lo,hi) in axes.items(): fcntl.ioctl(fd,0x40045567,a); mx[a]=hi; mn[a]=lo
os.write(fd,b'Xbox 360 Controller'.ljust(80,b'\0')+struct.pack('<HHHHi',3,0x45e,0x28e,0x110,0)+struct.pack('<256i',*(mx+mn+[0]*128)))
fcntl.ioctl(fd,0x5501)
def ev(t,c,v):
    os.write(fd,struct.pack('<qqHHi',0,0,t,c,v)); os.write(fd,struct.pack('<qqHHi',0,0,0,0,0))
D={'UP':(17,-1),'DOWN':(17,1),'LEFT':(16,-1),'RIGHT':(16,1)}
L={'LU':(1,-32000),'LD':(1,32000),'LL':(0,-32000),'LR':(0,32000)}
while True:
    with open(F) as f:
        for tok in f.read().split():
            if tok.startswith('wait:'): time.sleep(int(tok[5:])/1000); continue
            n,_,ms=tok.partition(':'); ms=int(ms or 90)
            if n in K: ev(1,K[n],1); time.sleep(ms/1000); ev(1,K[n],0)
            elif n in D: a,v=D[n]; ev(3,a,v); time.sleep(ms/1000); ev(3,a,0)
            elif n in L: a,v=L[n]; ev(3,a,v); time.sleep(ms/1000); ev(3,a,0)
            time.sleep(.12)
