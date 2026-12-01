import ctypes,sys,os
from ctypes import *
from PIL import Image
X=CDLL('libX11.so.6'); X.XOpenDisplay.restype=c_void_p; X.XGetImage.restype=c_void_p; X.XDefaultRootWindow.restype=c_ulong
X.XQueryTree.argtypes=[c_void_p,c_ulong,POINTER(c_ulong),POINTER(c_ulong),POINTER(POINTER(c_ulong)),POINTER(c_uint)]
X.XGetGeometry.argtypes=[c_void_p,c_ulong,POINTER(c_ulong),POINTER(c_int),POINTER(c_int),POINTER(c_uint),POINTER(c_uint),POINTER(c_uint),POINTER(c_uint)]
X.XDefaultRootWindow.argtypes=[c_void_p]; X.XGetImage.argtypes=[c_void_p,c_ulong,c_int,c_int,c_uint,c_uint,c_ulong,c_int]
H=CFUNCTYPE(c_int,c_void_p,c_void_p)(lambda a,b:0); X.XSetErrorHandler(H)
d=X.XOpenDisplay(sys.argv[1].encode()); 
def geo(w):
    r=c_ulong();x=c_int();y=c_int();W=c_uint();Hh=c_uint();b=c_uint();dp=c_uint(); X.XGetGeometry(d,w,byref(r),byref(x),byref(y),byref(W),byref(Hh),byref(b),byref(dp)); return W.value,Hh.value,dp.value
best=[]
def walk(w,l=0):
    g=geo(w); best.append((g[0]*g[1],l,w,g)); r=c_ulong();p=c_ulong();ch=POINTER(c_ulong)();n=c_uint()
    if X.XQueryTree(d,w,byref(r),byref(p),byref(ch),byref(n)):
        for i in range(n.value): walk(ch[i],l+1)
walk(X.XDefaultRootWindow(d))
c=[b for b in best if b[1]>0 and b[3][0]>=640]; c.sort(key=lambda b:(b[0],b[1]))
if len(sys.argv)>3: print(best)
for _,l,w,(W,Hh,dp) in [b for b in c if b[3][:2]==(960,544) and b[1]>0]:
    p=X.XGetImage(d,w,0,0,W,Hh,0xffffffff,2)
    if not p: continue
    im=cast(p,POINTER(c_int*4)); data=cast(p+16,POINTER(c_void_p))[0]; bpl=cast(p+44,POINTER(c_int))[0]
    raw=string_at(data,bpl*Hh); i=Image.frombuffer('RGB',(W,Hh),raw,'raw','BGRX',bpl,1)
    if i.getextrema()!=((0,0),(0,0),(0,0)): i.save(sys.argv[2]); print(W,Hh); break
