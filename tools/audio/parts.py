"""Building blocks for fire, blasts and movement, all made from recordings. Random choices are seeded so a rebuild gives the same files."""
from src import *
G=np.random.default_rng(7)
def seed(s):G.bit_generator.state=np.random.default_rng(s).bit_generator.state # resets the one generator that every file here shares
def R(a,b):return float(G.uniform(a,b))
def tv(x,fn,win=1024):
    f,t,Z=sg.stft(x,SR,nperseg=win,noverlap=win*3//4);y=sg.istft(Z*fn(np.maximum(f,20)[:,None],t[None,:]),SR,nperseg=win,noverlap=win*3//4)[1];return pad(y,len(x))[:len(x)]
def _fc(t,pts):return np.exp(np.interp(t,[p[0] for p in pts],[np.log(p[1]) for p in pts]))
def close(x,pts,slope=12):"""low-pass with a moving corner: [(second, Hz), ...]""";return tv(x,lambda f,t:(1+(f/_fc(t,pts))**2)**(-slope/12))
def lift(x,pts,slope=12):"""high-pass with a moving corner""";return tv(x,lambda f,t:(1+(_fc(t,pts)/f)**2)**(-slope/12))
def wob(n,rate,depth,skew=.14):
    """random gain that wanders like a flame. Matched to campfire recordings: about 2.5 dB of flicker spread evenly from 1 to 40 Hz"""
    fs=400;m=int(n/SR*fs)+64;z=G.standard_normal(m+800);b,a=sg.butter(1,[rate/6/(fs/2),min(.9,rate*2.6/(fs/2))],'band');z=sg.lfilter(b,a,z)[800:];z/=z.std()+1e-9;z=np.clip(z+skew*(z*z-1),-2.4,2.3)
    return db(depth*.62*np.interp(np.arange(n)/SR,np.arange(m)/fs,z))
def lick(x,rate=11,depth=4,bands=(140,480,1700,5200)):
    """split into bands and let each flicker on its own, faster toward the top: what makes steady noise read as flames"""
    out=np.zeros(len(x));rest=x;common=wob(len(x),rate,depth*.55)
    for i,f in enumerate((*bands,None)):
        if f:sos=sg.butter(2,f/(SR/2),output='sos');low=sg.sosfilt(sos,rest);part,rest=low,rest-low
        else:part=rest
        out+=part*wob(len(x),rate*(.45+.32*i),depth*(.6+.14*i))
    return out*common
def steady(name,d,t=None,p=1.):
    """a stretch of a steady recording at any length: two passes are cross-blended when the source is short"""
    x=S(name);x=pitch(x,p) if p!=1 else x;n=int(d*SR);m=len(x)
    if m>=n+200:i=int((t if t is not None else R(0,1))*(m-n)) if (t or 0)<=1 else int(t*SR);return x[min(i,m-n-1):][:n]
    o=x.copy();k=int(min(.4*SR,m*.3));r=np.linspace(0,np.pi/2,k)
    while len(o)<n:j=int(R(0,.3)*(m-2*k));y=x[j:];o=np.concatenate([o[:-k],o[-k:]*np.cos(r)+y[:k]*np.sin(r),y[k:]])
    return o[:n]
def norm(x,l=-20):return x*db(l-loud(x))
# ---- real pops cut out of the campfire recordings
_pops=[]
def pops():
    if not _pops:
        g=np.random.default_rng(3) # its own, because whichever sound comes first cuts them for all
        for n in ('esc50/3-145774-A-12','esc50/3-158476-A-12','esc50/4-182368-A-12','esc50/4-182369-A-12','esc50/4-181563-A-12','esc50/5-189212-A-12','campfire-2','campfire-3','esc50/4-164661-A-12'):
            x=hp(S(n),160);e=envf(hp(x,1800),1.2);k=int(.002*SR);q=20*np.log10(e[::k]+1e-9);bg=np.median(q);last=-99
            for i in range(3,len(q)-60):
                if q[i]>bg+17 and q[i]==q[max(0,i-8):i+9].max() and i-last>22:
                    a=max(0,i*k-int(.0025*SR));w=x[a:a+int(.075*SR)];w=hp(w,420);k0=int(np.argmax(np.abs(w)));t=np.maximum(0,np.arange(len(w))-k0-.002*SR)/SR;w=fade(w*np.exp(-t/g.uniform(.005,.014)),.0008,.01)[:int(.06*SR)];_pops.append(w/np.abs(w).max());last=i
        _pops.sort(key=len)
    return _pops
def crackle(d,rate=9,big=.12,env=None):
    """sprinkle of pops: random times that bunch up a little, few loud ones and many quiet ones"""
    P=pops();n=int(d*SR);o=np.zeros(n+SR);t=0
    while True:
        t+=G.exponential(1/rate)*(.35 if G.random()<.3 else 1.25)
        if t>=d:break
        w=P[int(G.integers(len(P)))];r=R(.75,1.35)*(R(.5,.7) if G.random()<big else 1);w=pitch(w,r) if abs(r-1)>.03 else w;g=min(1,.055*(G.pareto(1.25)+1));i=int(t*SR);g*=1 if env is None else env(t);o[i:i+len(w)]+=w*g
    return o[:n]
# ---- body of the fire
def roar(d,bright=1.,rate=9,depth=4):
    """low rolling fire noise from campfire and wind recordings"""
    a=norm(steady('campfire-1',d,p=R(.8,1.05)),-20);b=norm(lp(steady('wind',d,p=R(1.5,2.1)),900),-22);c=norm(hp(steady('matchstick-3',d,p=.42),250),-25+3*bright);return hp(lick(mix((a,0,0),(b,0,0),(c,0,0)),rate,depth),38)
def hiss(d,p=1.):return norm(lick(hp(steady('frying_sizzle-2',d,p=p),1500),16,2.2),-20)
def flare(i,p=.45,d=None):
    """a struck match slowed down until it is the size of a person"""
    n,t=[('matchstick-1',.0),('matchstick-2',.24),('matchstick-3',.03),('matchstick-4',.13),('matchstick-2',.1)][i%5];x=hp(S(n)[int(t*SR):],90);x=pitch(x,p*R(.95,1.05));return x[:int(d*SR)] if d else x
def rumble(n,f,wide=.3):
    """a low note blurred into noise: the pitch and level shake at random, so it reads as moving air and not as a tone"""
    b,a=sg.butter(1,28/(SR/2));z=sg.lfilter(b,a,G.standard_normal((3,n+4000)),axis=1)[:,4000:];z/=z.std(axis=1,keepdims=True);return np.sin(2*np.pi*np.cumsum(f*(1+wide*z[0]))/SR+R(0,.4))*np.clip(.8+.35*z[1],.1,1.6)
def whump(f0=95,f1=42,d=.42,air=.5):
    """the soft push of air when a lot of fire lights at once"""
    n=int(d*1.5*SR);t=np.arange(n)/SR;f=f1+(f0-f1)*np.exp(-t*8);e=np.minimum(1,t/.02)*np.exp(-np.maximum(0,t-.03)*(4.6/d));q=rumble(n,f)*e*.62;w=norm(eq(steady('wind',d*1.5,p=1.7)+.6*norm(steady('campfire-1',d*1.5),-22),('lp',420),('hp',48)),-15)*np.minimum(1,t/.028)*np.exp(-np.maximum(0,t-.05)*4.2/d);return fade(sat(q+w*(.6+air*.7),1.3),.002,.08)
def sub(f0=78,f1=27,d=1.1,k=5):n=int(d*SR);t=np.arange(n)/SR;f=f1+(f0-f1)*np.exp(-t*k);return fade(sat(rumble(n,f,.07)*np.exp(-t*4.4/d),2.4)*.8,.0015,.08)
WH=[('001',0,.34),('002',0,.42),('003',0,.33),('008',0,.45),('009',0,.15),*[('005',t-.05,.17) for t in (.265,.445,.585,.72,.87,1.03,1.185,1.34,1.5,1.665)]]
def swish(i,p=1.):n,t,d=WH[i%len(WH)];return pitch(hp(C(n,max(0,t),d,.012,.05),70),p)
def bits(kind,d,rate,fall=2.2,p=(.7,1.3),g=(-22,0)):
    """scattered small impacts that thin out: debris"""
    n=int((d+1)*SR);o=np.zeros(n);t=R(0,.05)
    while t<d:
        w=S(kind[int(G.integers(len(kind)))]);w=trim(w,-34)[:int(.45*SR)];w=fade(pitch(w/np.abs(w).max(),R(*p)),.0005,.04);i=int(t*SR);w=w[:n-i];o[i:i+len(w)]+=w*db(R(*g)-t*9/fall);t+=G.exponential(1/rate)*(1+t*fall)
    return fade(o,.001,.1)
STONE=['impactMining_00%d'%i for i in range(5)]+['impactPlate_light_00%d'%i for i in range(5)]+['impactGeneric_light_00%d'%i for i in range(3)]
METAL=['impactMetal_light_00%d'%i for i in range(5)]+['impactTin_medium_00%d'%i for i in range(5)]+['metalPot1','metalPot2','clang-4']
WOOD=['impactPlank_medium_00%d'%i for i in range(5)]+['impactWood_light_00%d'%i for i in range(5)]+['twig_snap-1','twig_snap-2']
GLASS=['impactGlass_light_00%d'%i for i in range(5)]+['impactGlass_medium_00%d'%i for i in range(3)]
