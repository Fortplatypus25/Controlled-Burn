"""A small orchestra: finds recordings by instrument and note, tunes them, plays them into a looping stereo mix with a hall around it."""
from dsp import *
import re,glob,json,functools
ROOT=os.path.normpath(os.path.dirname(os.path.abspath(__file__))+'/../../sources/orchestra')
N={'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'B':11}
hz=lambda m:440*2**((m-69)/12)
def pitchof(x,lo=26,hi=1300,near=None):
    """fundamental by autocorrelation of the steady part"""
    k=int(np.argmax(envf(x,40)));w=x[k:k+int(.5*SR)];w=w-w.mean();n=len(w);w=w*np.hanning(n);r=np.fft.irfft(np.abs(np.fft.rfft(w,2*n))**2)[:n];r/=r[0];win=np.fft.irfft(np.abs(np.fft.rfft(np.hanning(n),2*n))**2)[:n];r=r/np.maximum(win/win[0],.05)
    if near:lo,hi=near*2**(-1.5/12),near*2**(1.5/12)
    a,b=int(SR/hi),min(n-2,int(SR/lo)+1);i=a+int(np.argmax(r[a:b]));y0,y1,y2=r[i-1],r[i],r[i+1];d=.5*(y0-y2)/(y0-2*y1+y2+1e-12);return SR/(i+d),r[i]
@functools.lru_cache(None)
def stereo(p):return load(p,2)
SETS={'cspic':('spic_{n}_v2_RR*',1),'cspicp':('spic_{n}_v1_RR*',1),'csus':('susvib_{n}_v1_1',1),'csusf':('susvib_{n}_v3_1',1),'ctrem':('trem_{n}_v*',1),'bsus':('BKCtbss_SusNV_{n}_v1_rr1',1),'bspic':('BKCtbss_Spic_{n}_v*',1),'vspic':('Violas_spic_{n}_v2_rr*',1),'vsus':('*iola*sus*{n}_v1*',1),'horn':('MOHorn_sus_{n}_v2_1',1),'hornf':('MOHorn_sus_{n}_v3_1',1),'tbn':('tenortbn_sus_{n}_v2_1',1),'tbnf':('tenortbn_sus_{n}_v3_1',1),'tbnst':('tenortbn_stac_{n}_v4_*',1),'tuba':('Tuba3_sus_{n}_v2_*',1),'tubast':('Tuba3_stac_{n}_v2_*',1)}
@functools.lru_cache(None)
def notes(inst):
    """{midi number: [(file, exact pitch)]} for one instrument"""
    pat,_=SETS[inst];rx=re.compile('^'+re.escape(pat).replace(r'\*','.*').replace(r'\{n\}','([A-G]#?)(-?\\d)')+r'\.wav$');D={}
    for p in sorted(glob.glob(ROOT+'/*.wav')):
        m=rx.match(os.path.basename(p))
        if m:D.setdefault((N[m[1]],int(m[2])),[]).append(p)
    return D
if __name__=='__main__':
    for s in SETS:
        D=notes(s);row=[]
        for (n,o),ps in sorted(D.items(),key=lambda q:(q[0][1],q[0][0])):
            f,c=pitchof(stereo(ps[0]).mean(0));m=69+12*np.log2(f/440);row.append(f"{[k for k,v in N.items() if v==n][0]}{o}={m:.2f}({(m-(n+12*o)):.1f},{c:.2f})x{len(ps)}")
        print(s,' '.join(row))
    for p in sorted(glob.glob(ROOT+'/Timpani?_Hit_v[34]*_rr1*.wav')):f,c=pitchof(stereo(p).mean(0),60,200);print(os.path.basename(p)[:20],round(f,1),'Hz midi',round(69+12*np.log2(f/440),2),round(c,2),f'{stereo(p).shape[1]/SR:.1f}s')
