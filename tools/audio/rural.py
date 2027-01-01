"""The countryside: farm animals, birds of every kind in the game, crickets, frogs, bells, a far train, water, wind in the corn, and the small sounds of shops and pockets."""
from motor import *
def cut(n,a,d,lo=200,k=1.5,fin=.015,out=.12,p=1.,l=-18,q=18):x=S(E5+n);i=np.nonzero(np.abs(x)>1e-4)[0][0];x=clean(x,k,q) if k else x;return norm(fade(hp(pitch(x[i+int(a*SR):][:int(d*SR)],p),lo),fin,out),l)
# ---------- farm animals, all real ----------
def bark(i):n,a,d=[('4-191687-A-0',.0,.62),('5-208030-A-0',.0,.72),('4-207124-A-0',.0,1.08),('3-163459-A-0',.22,.86),('2-114587-A-0',.0,1.35),('2-118072-A-0',.28,.8)][i%6];return cut(n,a,d,160,1.2)
def rooster(i):n,a,d=[('5-200334-A-1',.0,2.5),('5-200334-B-1',.0,2.6),('3-154957-A-1',.0,2.85),('4-164859-A-1',.38,2.4)][i%4];return cut(n,a,d,330,1.3,.02,.2)
def cow(i):n,a,d=[('5-194899-A-3',.0,1.0),('5-194899-B-3',.0,2.5),('5-194899-C-3',.65,2.),('5-194899-D-3',.0,2.35),('3-163727-A-3',.0,2.05)][i%5];return cut(n,a,d,70,1.0,.04,.25)
def hen(i):n,a,d=[('3-187549-B-6',.0,2.1),('4-232495-A-6',.0,2.6),('4-197103-A-6',.4,2.8),('3-187549-A-6',.2,2.4)][i%4];return cut(n,a,d,430,1.6,.03,.2,1,-20)
def caw(i):n,a,d=[('1-75162-A-9',.0,2.35),('4-188287-A-9',.0,1.55),('1-56233-A-9',.0,2.),('4-173865-A-9',.0,1.45),('3-117293-A-9',.55,.65)][i%5];return cut(n,a,d,700,1.7,.02,.15)
def snort(i):
    """a horse blows through its lips"""
    d=[.85,.62,1.05][i%3];n=int(d*SR);t=np.arange(n)/SR;f=R(24,30)*(1-.35*t/d);fl=.5+.5*np.sin(2*np.pi*np.cumsum(f)/SR);x=eq(G.standard_normal(n),('hp',170),('pk',520,.9,8),('pk',1700,1.,5),('lp',3400))*(.22+fl**2.2);return norm(x*curve(n,[(0,-26),(.05,0),(d*.45,-3),(d,-34)]),-20)
# ---------- steps on every ground, real ones ----------
_st={}
def stepof(n,k,lead=.055,d=.30,lo=80,p=1.):
    if n not in _st:
        x=S(E5+n);i=np.nonzero(np.abs(x)>1e-4)[0];x=np.concatenate([np.zeros(int(.09*SR)),x[i[0]:i[-1]],np.zeros(int(.36*SR))]);e=envf(hp(x,150),18)[::441];q,pr=sg.find_peaks(np.pad(e,1),distance=26,prominence=e.max()*.12);q=q-1;q=q[(q*441>.07*SR)&(q*441<len(x)-.34*SR)];_st[n]=(x,q[np.argsort(-e[q])])
    x,q=_st[n];t=int(q[k%len(q)]*441-lead*SR);return norm(fade(hp(pitch(x[max(0,t):t+int(d*SR)],p),lo),.012,.09),-20)
def stepgrass(i):n,k=[('4-117630-A-25',0),('3-94342-A-25',0),('4-117630-A-25',1),('3-94342-A-25',1),('4-117630-A-25',2),('3-94342-A-25',2),('4-218304-A-25',0),('4-117630-A-25',3),('3-94342-A-25',3),('4-218304-B-25',0)][i%10];return mix((norm(eq(stepof(n,k,p=R(.88,1.)),('hs',4200,.7,-4)),-20),0,0),(one(K('impactSoft_heavy',i%3),.8,50,.16),-13,.03))
def stepgravel(i):n,k=[('3-94344-A-25',0),('4-117627-A-25',0),('3-94344-A-25',1),('4-117627-A-25',1),('3-94344-A-25',2),('4-117627-A-25',2),('3-94344-A-25',3),('4-218304-A-25',2)][i%8];return stepof(n,k,p=R(.92,1.06))
def stepwood(i):n,k=[('1-223162-A-25',0),('4-198962-A-25',0),('4-198962-B-25',0),('4-198962-A-25',1),('4-198962-B-25',1),('4-198962-B-25',2)][i%6];return mix((stepof(n,k,.03,.34),0,0),(one(K('impactWood_light',i),.55,60,.2),-14,.004))
def stepwade(i):n,a=[('5-214362-A-17',.3),('1-51433-A-17',.5),('5-214362-A-17',1.4),('1-51433-A-17',1.7)][i%4];return mix((cut(n,a,.42,120,0,.03,.2,.8),0,0),(one(K('impactSoft_heavy',i%3),.7,40,.2),-8,.02))
# ---------- songs: thin whistles whose pitch is drawn the way a sonogram shows it ----------
def pipe(pts,amp=None,part=(1,.07,.02),jit=.0035,breath=.012):
    """pts [(second, kHz)...] the pitch, amp [(second, dB)...]"""
    d=pts[-1][0];n=int(d*SR);t=np.arange(n)/SR;f=np.exp(np.interp(t,[p[0] for p in pts],[np.log(p[1]*1000) for p in pts]));z=sg.lfilter(*sg.butter(1,30/(SR/2)),G.standard_normal(n+3000))[3000:];z/=z.std()+1e-9;f=f*(1+jit*z);x=tones(f,part,breath);return fade(x*(curve(n,amp) if amp else 1),min(.012,d*.25),min(.03,d*.35))
def seq(parts,air=-19,lo=1400):
    """[(sound, dB, at)...] with the soft answer of the trees"""
    x=mix(*parts);n=int(.38*SR);h=G.standard_normal(n)*np.exp(-np.arange(n)/SR/.085);h=eq(h,('hp',900),('lp',6000));h/=np.sqrt((h*h).sum());w=sg.oaconvolve(x,h);return norm(hp(mix((x,0,0),(w,air,.012)),lo,2),-20)
def robin(i):
    P=[];t=0;V=[[(0,2.1),(.05,2.5),(.12,2.2)],[(0,2.9),(.06,2.35),(.13,2.75)],[(0,2.4),(.08,3.05),(.15,2.6)],[(0,2.0),(.07,2.3),(.10,3.1),(.17,2.7)]]
    for k in range([4,5,3][i%3]):
        for j in range([2,3,2,2][k%4]):v=V[int(G.integers(4))];s=R(.94,1.07);P.append((pipe([(a*R(.95,1.1),b*s) for a,b in v],[(0,-6),(.04,0),(.1,-1),(.2,-14)]),R(-3,0),t));t+=R(.17,.22)
        t+=R(.16,.30)
    return seq(P)
def cardinal(i):
    P=[];t=0
    if i%2==0:
        for k in range(5):P.append((pipe([(0,5.4*R(.98,1.02)),(.05,4.4),(.16,2.9),(.27,2.3)],[(0,-10),(.05,0),(.2,-1),(.27,-14)],(1,.05)),0,t));t+=.34
        for k in range(7):P.append((pipe([(0,2.3),(.05,3.7),(.09,3.2)],None,(1,.05)),-1,t));t+=.125
    else:
        for k in range(7):P.append((pipe([(0,2.0),(.04,2.5),(.13,4.1),(.17,3.7)],[(0,-8),(.06,0),(.17,-9)],(1,.05)),0,t));t+=.24
    return seq(P)
def chirp(i):
    P=[];t=0
    for k in range([3,5,4,6][i%4]):s=R(.88,1.14);P.append((pipe([(0,3.0*s),(.018,5.1*s),(.045,3.9*s),(.075,2.9*s)],[(0,-8),(.015,0),(.06,-4),(.08,-18)],(1,.35,.16,.07),.012,.05),R(-6,0),t));t+=R(.16,.42)
    return seq(P)
def starling(i):
    P=[(pipe([(0,1.7),(.35,3.4),(.62,2.0)],[(0,-10),(.3,0),(.62,-10)],(1,.12,.05)),0,0)] if i%2==0 else [(pipe([(0,4.2),(.7,1.5)],[(0,-12),(.3,0),(.7,-10)],(1,.1)),0,0)];t=.7
    for k in range(16):P.append((fade(eq(G.standard_normal(int(.012*SR)),('bp',R(3000,6500),3)),.001,.006)*.7,R(-14,-5),t));t+=R(.03,.05)
    for k in range(5):t+=R(.09,.14);P.append((pipe([(0,R(3,6)),(.05,R(2.4,6)),(.09,R(3,5.5))],None,(1,.2,.08),.01,.03),R(-9,-3),t))
    return seq(P)
def lark(i):
    N=[[(5.4,.20),(3.6,.30),(4.6,.16),(3.0,.42)],[(4.8,.26),(3.4,.18),(3.9,.16),(2.7,.44),(3.1,.14)],[(3.2,.22),(5.0,.18),(4.1,.28),(2.8,.40)]][i%3];P=[];t=0
    for f,d in N:P.append((pipe([(0,f*1.04),(d*.3,f),(d,f*R(.80,.93))],[(0,-9),(d*.25,0),(d*.8,-2),(d,-16)],(1,.09,.03)),0,t));t+=d+R(.02,.07)
    return seq(P,-15)
def jay(i):
    P=[];t=0
    for k in range([2,3,2][i%3]):d=R(.26,.36);f0=R(.56,.64);x=pipe([(0,f0*1.15),(.06,f0*1.3),(d,f0*.92)],[(0,-10),(.03,0),(d*.7,-2),(d,-18)],(.15,.3,.6,1,.95,.8,.55,.4,.3,.2,.12),.02,.30);P.append((sat(x*1.5,2),R(-3,0),t));t+=d+R(.12,.22)
    return seq(P,-19,800)
def coo(i):
    """a mourning dove"""
    f=R(.45,.49);P=[(pipe([(0,f*.95),(.22,f),(.36,f*1.42),(.62,f*1.02),(.80,f*.98)],[(0,-16),(.25,-5),(.36,0),(.62,-3),(.8,-22)],(1,.10,.05),.004,.05),0,0)];t=1.28
    for k in range([3,2][i%2]):P.append((pipe([(0,f*.96),(.12,f*1.03),(.62,f*.98)],[(0,-16),(.14,-1),(.45,-3),(.62,-24)],(1,.10,.05),.004,.05),-1.5*k,t));t+=1.02
    return seq(P,-22,300)
def hawk(i):d=[2.0,1.6][i%2];x=pipe([(0,2.9),(.09,4.1),(.5,3.7),(d*.8,3.05),(d,2.5)],[(0,-14),(.08,0),(d*.55,-4),(d,-26)],(1,.6,.35,.16),.016,.42);return seq([(sat(x*1.4,1.8),0,0)],-13,1300)
def honk(i):
    """geese on their way south talk without a pause"""
    P=[];t=0
    for k in range([7,9,8][i%3]):
        f=R(.36,.50);d=R(.17,.25);x=pipe([(0,f),(d*.32,f*1.05),(d*.42,f*1.52),(d*.9,f*1.42),(d,f*1.2)],[(0,-12),(d*.15,-3),(d*.45,0),(d,-20)],(.5,.9,1,.95,.8,.55,.4,.26,.18,.1,.06),.012,.12);x=eq(sat(x,1.6),('pk',1150,1.2,8),('pk',2300,1.5,4),('lp',4200));P.append((x,R(-13,0),t));t+=R(.12,.34)
    return seq(P,-16,260)
def dee(i):
    P=[(pipe([(0,7.6),(.03,8.2),(.07,6.4)],None,(1,)),-6,0),(pipe([(0,6.8),(.05,5.6)],None,(1,)),-6,.12)];t=.25
    for k in range([3,4,2][i%3]):x=pipe([(0,3.75),(.05,3.85),(.15,3.6)],[(0,-8),(.02,0),(.12,-3),(.15,-20)],(1,),.004,.05)*(1+.9*np.sin(2*np.pi*430*np.arange(int(.15*SR))/SR));P.append((x,-1*k,t));t+=.19
    return seq(P)
def thrush(i):n,a,d,lo=[('2-122616-A-14',.0,1.75,1800),('2-122616-A-14',2.4,2.1,1800),('4-187769-B-14',.75,1.8,1700),('4-187769-B-14',2.75,2.2,1700),('3-181132-A-14',.15,1.3,2000),('3-181132-A-14',3.0,1.4,2000)][i%6];return cut(n,a,d,lo,1.8,.03,.25,1.,-20)
def flutter(i):
    """a small flock leaves in a hurry"""
    P=[]
    for k in range([26,34,18][i%3]):x=S(['wing_flap-1','wing_flap-2'][k%2]);x=trim(x,-30)[:int(.09*SR)];P.append((fade(hp(pitch(x/np.abs(x).max(),R(1.7,2.9)),500),.002,.03),R(-12,0)-k*.42,k*R(.028,.036)))
    return norm(mix(*P),-22)
def owl(i):
    P=[];t=0;f=[.335,.30][i%2]
    for d,g,s in [(.34,-3,1),(.14,-6,1.03),(.40,0,1.),(.36,-1,.98),(.42,-2,.96)][:[5,4][i%2]]:P.append((pipe([(0,f*s*.96),(d*.3,f*s*1.03),(d,f*s*.97)],[(0,-18),(d*.3,0),(d*.75,-2),(d,-26)],(1,.13,.05,.02),.004,.04),g,t));t+=d+[.20,.09,.34,.32,.3][len(P)-1]
    return seq(P,-12,190)
def coyote(i):
    P=[(pipe([(0,.52),(.35,.98),(.9,1.10),(1.6,1.04),(2.1,.66)],[(0,-18),(.3,0),(1.5,-2),(2.1,-26)],(1,.55,.32,.16,.08),.006,.05),0,0)];t=1.7
    for k in range([9,6][i%2]):f=R(.8,1.5);P.append((pipe([(0,f*.8),(.05,f*1.3),(.16,f*.75)],[(0,-10),(.04,0),(.16,-18)],(1,.6,.35,.2,.1),.012,.06),R(-10,-3),t));t+=R(.13,.27)
    return seq(P,-9,330)
# ---------- insects, frogs ----------
def crickets(i):
    d=4.6
    if i==0:return loop(norm(mix((norm(hp(steady(E5+'3-162786-A-13',d),1900),-20),0,0),(norm(hp(steady(E5+'5-210540-A-13',d,p=.97),2600),-20),-5,0),(norm(eq(steady(E5+'3-155766-A-13',d),('bp',1840,6)),-20),-13,0)),-20))
    return loop(norm(mix((norm(hp(steady(E5+'3-134802-A-13',d,p=.93),2700),-20),0,0),(norm(hp(steady(E5+'4-163697-A-13',d),2400),-20),-7,0),(norm(eq(steady(E5+'3-155766-A-13',d,p=1.06),('bp',1950,6)),-20),-16,0)),-20))
def hopper():d=4.6;return loop(norm(lick(mix((norm(hp(steady(E5+'1-59102-A-13',d,p=.86),4200),-20),0,0),(norm(hp(steady(E5+'4-195805-A-13',d),5200),-20),-5,0)),3,2.6),-20))
def frogs():d=4.6;return loop(norm(mix((norm(clean(hp(steady(E5+'5-187201-A-4',d),620),1.4),-20),0,0),(norm(clean(hp(steady(E5+'5-187201-B-4',d,p=.9),620),1.4),-20),-2,0)),-20))
def flies():d=4.;return loop(norm(eq(steady(E5+'5-198278-A-7',d),('hp',170),('lp',3600)),-20))
# ---------- wind, water ----------
def leaves():d=4.9;return loop(norm(lick(mix((norm(eq(steady(E5+'1-29532-A-16',d),('hp',420),('lp',7500)),-20),0,0),(norm(hp(steady('leaves-1',d,p=.9),900),-20),-9,0)),2.4,3.4),-20))
def corn():d=4.9;return loop(norm(lick(mix((norm(eq(steady(E5+'1-29532-A-16',d,p=1.35),('hp',1500),('lp',9500)),-20),0,0),(norm(hp(steady('leaves-1',d,p=1.25),1700),-20),-3,0)),3.4,4.6),-20))
def plain():d=4.9;return loop(norm(lick(mix((norm(eq(steady(E5+'3-117504-A-16',d),('hp',70),('lp',1500)),-20),0,0),(norm(eq(steady(E5+'5-179496-A-16',d,p=.8),('hp',90),('lp',900)),-20),-5,0)),1.8,2.8),-20))
def creek():d=5.;return loop(norm(eq(steady('stream',d),('hp',170)),-20))
# ---------- town and farm ----------
def bell():
    x=S(E5+'5-219044-A-46');x=clean(x,1.1,30,-18);i=int(1.52*SR);y=x[i:i+int(3.3*SR)];z=hp(y,240);t=np.arange(len(z))/SR;return norm(fade(mix((z*np.exp(-t*.25),0,0),(sg.oaconvolve(z,eq(G.standard_normal(int(1.6*SR))*np.exp(-np.arange(int(1.6*SR))/SR/.5),('lp',1800)))*.01,-6,.03)),.0015,1.2),-14)
def train(i):
    """a freight train miles away blows for a crossing: long, long, short, long"""
    f=np.array([311.1,370.,415.3,493.9,622.3])*.5*[1,.94][i%2];P=[];t=0
    for d in((2.3,2.1,.7,3.2) if i%2==0 else (1.9,1.8,.6,2.6)):
        n=int(d*SR);u=np.arange(n)/SR;o=np.zeros(n)
        for q in f:o+=tones(q*(1-.035*np.exp(-u/.10))*(1+.003*np.sin(2*np.pi*4.1*u+q)),(1,.8,.6,.42,.28,.17,.1,.06),.03)
        P.append((fade(o,.09,.35),0,t));t+=d+.75
    x=mix(*P);h=G.standard_normal(int(2.6*SR))*np.exp(-np.arange(int(2.6*SR))/SR/.75);w=sg.oaconvolve(x,h/np.sqrt((h*h).sum()));return norm(eq(mix((x,-3,0),(w,-3,.05)),('hp',110),('lp',1500),('lp',2600)),-20)
def rails():d=4.9;return loop(norm(eq(mix((norm(steady(E5+'4-165845-A-45',d,p=.9),-20),0,0),(norm(steady(E5+'4-168446-A-45',d,p=.8),-20),-1,0)),('hp',45),('lp',620),('lp',900)),-20))
def hinge(i):return creakcut(i,[.55,.7,.5,.62,.45][i%5],[1,.82,1.1,.9,.74][i%5])
def windpump(i):return mix((creakcut([3,1,4][i%3],.8,[.55,.62,.5][i%3]),0,0),(one(K('impactMetal_light',i),.5,150,.25),-14,.35),(one(K('impactMetal_light',i+1),.46,150,.25),-17,.78))
def chimes(i):
    P=[];t=0
    for k in range([5,4,6][i%3]):
        f=[523,587,698,784,880,1047][int(G.integers(6))]*1.02;d=2.4;n=int(d*SR);u=np.arange(n)/SR;x=sum(a*np.sin(2*np.pi*f*r*u+k)*np.exp(-u*b) for r,a,b in((1,1,1.6),(2.756,.55,2.8),(5.404,.26,5.5),(8.93,.10,10)));P.append((fade(x,.0008,.3),R(-10,0),t));t+=R(.08,.55)
    return norm(mix(*P),-22)
def flap(i):x=[('cloth1',.55),('cloth3',.5),('cloth4',.6),('wing_flap-1',.62)][i%4];return mix((one(x[0],x[1],70,None,-18,True),0,0),(one(['cloth2','cloth1'][i%2],R(.5,.7),90,None,-18,True),-5,R(.08,.22)))
def screendoor(i):return mix((creakcut(i+1,.42,1.15),-10,0),(one(K('impactWood_light',i),.8,120),0,.40),(one(K('impactPlank_medium',i),1.1,150),-5,.405),(one(K('impactWood_light',i+2),.9,200),-12,.52),(one(K('impactTin_medium',i),1.2,500,.2),-15,.402))
def housedoor(i):return mix((creakcut(i,.40,[.95,.8,1.1][i%3]),-9,.02),(one('metalClick',R(.75,.9),250),-9,0))
def doorshut(i):return mix((one(K('impactWood_heavy',i),.8,60),0,0),(one(K('impactPlank_medium',i),.9,90),-5,.004),(one('metalClick',.8,300),-10,.03))
# ---------- his bedroom ----------
def alarm():return norm(fade(hp(clean(S(E5+'3-139958-A-37'),.8),260),.002,.5)[:int(3.1*SR)],-18)
def bedcreak(i):return mix((creakcut([4,1,3][i%3],[.5,.62,.42][i%3],[1.5,1.28,1.72][i%3]),-4,.03),(creakcut([1,3,0][i%3],.34,1.9),-12,.22),(one(['cloth1','cloth4','cloth2'][i%3],.8,120,None,-18,True),0,0))
def beat(n,t,k,lo,p=1.):
    """k even ticks of a clock that can go round for ever: t is the time between two ticks, found again to the sample"""
    x=S(E5+n);x=x[np.nonzero(np.abs(x)>1e-4)[0][0]:];x=hp(clean(x,1.1),lo);e=sg.oaconvolve(np.abs(x),np.ones(300)/300,'same');L=int(k*t*SR);m=len(x)-L-int(.2*SR);c=[float((e[:m]*e[q:q+m]).sum()) for q in range(L-1200,L+1200,20)];L=L-1200+20*int(np.argmax(c));a=int(np.argmin(e[int(.02*SR):int((.02+t)*SR)]))+int(.02*SR);f=int(.02*SR);y=x[a:a+L].copy();w=np.linspace(0,1,f);y[:f]=y[:f]*w+x[a+L:a+L+f]*(1-w) if a+L+f<=len(x) else y[:f]*w;return norm(pitch(y,p) if p!=1 else y,-20)
def tick():return beat('2-131943-A-38',.2945,14,500)
def tock():return beat('4-198965-A-38',.6675,6,140,.82)
# ---------- pockets and shops ----------
def coins(i):return mix(*[(one(K('impactMetal_light',int(G.integers(5))),R(2.1,2.9),1500,.2),R(-8,0),k*R(.035,.075)) for k in range([4,3,6][i%3])],(one('cloth2',1.1,300,None,-18,True),-8,0))
def register(i):n=int(1.1*SR);u=np.arange(n)/SR;b=sum(a*np.sin(2*np.pi*f*u)*np.exp(-u*k) for f,a,k in((2093,1,4.5),(4310,.5,7),(6890,.25,12)));return mix((one('metalClick',.9,250),-4,0),(one(K('impactMetal_light',1),.9,300,.12),-6,.06),(norm(fade(b,.0006,.3),-20),0,.10),(one(K('impactTin_medium',i),.7,140,.3),-3,.24),(bits(METAL,.18,40,6,(1.9,2.6)),-13,.27))
def shopbell(i):n=int(1.2*SR);u=np.arange(n)/SR;mk=lambda f,k:sum(a*np.sin(2*np.pi*f*r*u)*np.exp(-u*k*q) for r,a,q in((1,1,1),(2.32,.5,1.7),(4.25,.3,3.)));return norm(mix((fade(mk(1850,5),.0006,.2),0,0),(fade(mk(1862,6),.0006,.2),-4,.11),(fade(mk(1846,6),.0006,.2),-8,.19)),-22)
def bite(i):return mix((one(['twig_snap-1','twig_snap-2'][i%2],R(.62,.8),260,.14),-5,0),(one('leaves-1',1.2,900,.2,-18,True),-9,.02),(one(['cloth2','handleSmallLeather'][i%2],.7,120,.3,-18,True),-7,.16),(one('leaves-1',1.05,700,.16,-18,True),-13,.30))
def gulp(i):n,a,d=[('5-243635-A-29',.0,.4),('2-122763-A-29',.0,.4),('1-56270-A-29',.0,.9)][i%3];return cut(n,a,d,90,1.0,.004,.06)
def canopen(i):n,a,d=[('5-244327-A-34',.0,.5),('3-147342-A-34',.0,.42),('4-215635-A-34',.0,.9)][i%3];x=S(E5+n);x=x[np.nonzero(np.abs(x)>3e-3)[0][0]:];return norm(fade(hp(x[:int(d*SR)],250),.001,.15),-18)
def rustle(i):return mix((one(['paper-2','paper-3','paper-5','paper-1'][i%4],R(.9,1.1),350,.5,-18,True),0,0),(one(['cloth2','cloth4'][i%2],1.,200,None,-18,True),-5,.02))
def zipbag(i):return mix((one(['beltHandle1','handleSmallLeather2'][i%2],.85,120,None,-18,True),0,0),(one('dropLeather',.95,60),-6,.05))
def pumprun():d=4.2;return loop(norm(mix((norm(eq(steady(E5+'5-243773-A-44',d,p=1.2),('hp',90),('lp',1500)),-20),0,0),(norm(eq(steady('spray-2',d,p=.8),('hp',300),('lp',2600)),-20),-8,0)),-20))
def hose():d=4.4;return loop(norm(lick(mix((norm(eq(steady('spray-2',d,p=.72),('hp',160)),-20),0,0),(norm(eq(steady(E5+'1-29532-A-16',d,p=1.1),('hp',250),('lp',6000)),-20),-7,0)),8,1.6),-20))
def splash(i):n,a,d=[('5-214362-A-17',.2,1.1),('1-51433-A-17',.3,1.2),('3-142349-A-17',.0,.9)][i%3];return norm(mix((cut(n,a,d,120,0,.004,.4,.62),0,0),(whump(95,48,.3,1),-2,0)),-18)
# ---------- a song on somebody's radio ----------
def pluck(f,d,br=.5,mute=1.):
    """a steel string: a burst of noise that runs round a loop as long as the string"""
    n=int(d*SR);N=SR/f;M_=int(N);fr=N-M_;x=np.zeros(n+M_+2);b=G.uniform(-1,1,M_);b=sg.lfilter([br],[1,-(1-br)],b);b-=b.mean();p=max(1,int(M_*.13));b=b-np.roll(b,p);x[1:M_+1]=b;g=.996**(110/f*0+1)*mute
    from numba import njit
    global _ks
    try:_ks
    except NameError:
        @njit(cache=False)
        def _ks(x,M_,fr,g):
            for i in range(M_+1,len(x)):a=x[i-M_];c=x[i-M_-1];x[i]+=g*(a*(1-fr)*.5+c*fr*.5+.5*(a if fr<.5 else c))
    _ks(x,M_,fr,g);return x[1:n+1]
NOTE=lambda s:440*2**(({'c':-9,'d':-7,'e':-5,'f':-4,'g':-2,'a':0,'b':2}[s[0]]+('#' in s)+(int(s[-1])-4)*12)/12)
def tune():
    """eight bars picked on an old guitar, heard from a small loudspeaker"""
    q=60/98.;C=dict(G=('g2','d3','g3','b3','d4'),C=('c3','g2','g3','c4','e4'),D=('d3','a2','f#3','a3','d4'),E=('e3','b2','g3','b3','e4'));song=['G','G','C','G','E','C','D','G'];mel=[['b4',0,'d5','b4'],['g4','a4','b4',0],['c5',0,'e5','d5'],['b4',0,0,'a4'],['g4','b4','e5',0],['e5','d5','c5',0],['a4',0,'c5','a4'],['g4',0,0,0]];bars=len(song);L=int(bars*4*q*SR);o=np.zeros(L+4*SR)
    def put(f,t,g,d=1.5,br=.45):x=fade(pluck(f,d,br,.9965),.0008,.25);i=int(max(0,t+R(-.006,.006))*SR);o[i:i+len(x)]+=x*db(g+R(-1.5,1.5))
    for b,c in enumerate(song):
        N=C[c];t=b*4*q
        for k,s in enumerate((0,1,0,1)):put(NOTE(N[s]),t+k*q,-1,1.3,.32)
        for k,s in ((.5,3),(1.5,2),(2.5,4),(3.5,3)):put(NOTE(N[s]),t+k*q+.012,-8,1.2)
        for k,m in enumerate(mel[b]):
            if m:put(NOTE(m),t+k*q+(.02 if k%2 else 0),-3,1.7,.6)
    y=o[:L];y[:len(o)-L]+=o[L:];y=norm(y,-20);z=np.tile(y,3);z=eq(z,('pk',190,1.,4),('pk',420,1.2,3),('hp',190),('lp',4200),('pk',1700,.8,4));z=sat(z*1.4,1.6);return norm(z[L:2*L],-20)
