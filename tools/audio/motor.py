"""Vehicles: engines at any speed cut out of recordings of idling ones, tyres on every ground, horns, sirens, brakes, doors, the police scanner."""
from hits import *
from fire import shape,whump
from loops import loop
E5='esc50/'
def clean(x,k=1.6,q=18,floor=-24):
    """takes the steady background out of a recording that has pauses in it"""
    f,t,Z=sg.stft(x,SR,nperseg=1024,noverlap=768);m=np.abs(Z);from scipy.ndimage import uniform_filter
    n=np.percentile(m,q,axis=1,keepdims=True);g=np.clip(1-k*n/(uniform_filter(m,(3,3))+1e-9),0,1)**1.3;g=np.maximum(uniform_filter(g,(3,5)),db(floor));y=sg.istft(Z*g,SR,nperseg=1024,noverlap=768)[1];return pad(y,len(x))[:len(x)]
# ---------- engines ----------
_marks={}
def marks(name,f,t0=0,t1=9e9):
    """where each turn of the engine begins in a recording of a steady one: every next turn is the place that looks most like the last"""
    k=(name,f,t0)
    if k not in _marks:
        x=S(name);a=np.nonzero(np.abs(x)>1e-4)[0];x=x[a[0]:a[-1]][int(t0*SR):int(min(t1,1e4)*SR)];y=lp(hp(x,25),420,2);T=SR/f;w=int(T*.9);p=int(np.argmax(envf(y,8)[w:int(w+2*T)]))+w;P=[p]
        while P[-1]+int(2.3*T)+w<len(y):
            p=P[-1];r=y[p-w//2:p+w];lo=int(T*.9);hi=int(T*1.1);c=[float(np.dot(r,y[p+l-w//2:p+l+w])/(np.linalg.norm(y[p+l-w//2:p+l+w])+1e-9)) for l in range(lo,hi,4)];P.append(p+lo+4*int(np.argmax(c)))
        _marks[k]=(x,np.array(P),T)
    return _marks[k]
def engine(name,f,out,d,t0=0,t1=9e9,rough=.012,bright=0.,drive=1.2,body=0.,tail=1.15,pat=(0,),exh=None,res=((62,28,1),(118,18,.9),(205,11,.7),(390,6,.45),(760,3,.28)),rise=.32):
    """f: turns a second in the recording, out: turns a second wanted. Single turns are laid one after the other at the new pace, so the ring of the
    exhaust and the block stays what it was while the beat changes: this is what a real engine does, and a sped-up tape is not."""
    x,P,T=marks(name,f,t0,t1);x=hp(x,28);n=max(1,round(d*out/len(pat)))*len(pat);L=int(round(n*SR/out));o=np.zeros(L);a=int(T*rise);b=int(T*tail);w=np.concatenate([np.sin(np.linspace(0,np.pi/2,a))**2,np.cos(np.linspace(0,np.pi/2,b))**2]);last=[];ok=[i for i in range(len(P)) if P[i]-a>=0 and P[i]+b<len(x)]
    for i in range(n):
        while True:
            j=ok[int(G.integers(len(ok)))]
            if j not in last or len(ok)<6:break
        last=(last+[j])[-3:];g=x[P[j]-a:P[j]+b]*w*db(R(-1,1)*rough*60+pat[i%len(pat)]);q=int(i*L/n+G.normal()*rough*SR/out)-a;ix=(q+np.arange(len(g)))%L;np.add.at(o,ix,g)
    if exh is not None: # the beat of the exhaust itself: short pushes of gas that make the pipe ring
        t=np.arange(int(.09*SR))/SR;e=np.zeros(L);h=sum(g*np.exp(-t*1000/ms)*np.sin(2*np.pi*q*t) for q,ms,g in res)*np.minimum(1,t/.0012)
        for i in range(n):q=int(i*L/n+G.normal()*rough*SR/out);np.add.at(e,(q+np.arange(len(h)))%L,h*db(pat[i%len(pat)]+R(-.8,.8)))
        e-=e.mean();o=o/np.sqrt(np.mean(o*o))+e/np.sqrt(np.mean(e*e))*db(exh)
    o=o/np.sqrt(np.mean(o*o))*.12;z=np.tile(o,3);z=eq(z,('ls',110,.7,body),('hs',2300,.7,bright));z=sat(z,drive);return norm(z[L:2*L],-20)
V8,FOUR,DIES,DIE2=E5+'4-186940-A-44',E5+'4-186935-A-44',E5+'5-243783-A-44',E5+'5-243773-B-44'
# the pickup's old V8: idling, pulling away, on the road, howling
def v8a():return engine(V8,20,20,3.4,0,3.7,.014,-1,1.1,2)
BANKS=(0,-3.4,1,-1.2,-2.8,.6,-1.8,.2) # the eight cylinders never pull alike, that is the burble
def v8b():return engine(V8,40.3,72,3.2,0,3.7,.011,1.5,1.5,1,.8,BANKS,1.5,rise=.2)
def v8c():return engine(V8,40.3,128,3.0,0,3.7,.008,4,2.0,1,.7,BANKS,3,rise=.2)
def v8d():return engine(V8,40.3,216,2.8,0,3.7,.006,6,2.6,0,.6,BANKS,4,rise=.2)
# the four cylinders of a small car
def foura():return engine(FOUR,14.2,14.2,3.2,0,3.4,.010,-2,1.1,0)
def fourb():return engine(FOUR,28.4,60,3.0,0,3.4,.009,1,1.5,1,.9,(0,-1.4,.5,-.8),-2,((88,20,1),(170,13,.8),(340,7,.6),(690,4,.4)),.2)
def fourc():return engine(FOUR,28.4,112,2.8,0,3.4,.006,4,2.0,1,.8,(0,-1.4,.5,-.8),1,((104,18,1),(210,11,.9),(420,7,.7),(860,4,.5)),.2)
# diesels: tractor, truck, bus, fire engine
KNOCK=((74,22,1),(150,12,.7),(420,5,.4),(1250,2.2,.5),(2300,1.4,.35))
def diesela():return engine(DIES,26,26,3.6,0,5,.012,-1,1.2,3,1.15,(0,-1.2),-5,KNOCK)
def dieselb():return engine(DIE2,46,48,3.4,0,4,.010,1,1.6,3,1.1,(0,-1,.4,-.6),-3,KNOCK)
def dieselc():return engine(DIE2,46,86,3.2,0,4,.008,3,2.1,3,.9,(0,-1,.4,-.6),0,KNOCK)
# ---------- what the wheels do ----------
def road():d=4.6;return loop(norm(lick(mix((norm(eq(steady('traffic-3',d,p=1.3),('hp',160),('pk',780,.8,5),('lp',2600)),-20),0,0),(norm(eq(steady('traffic-4',d,p=2.0),('hp',500),('lp',3800)),-24),0,0)),5,1.1),-20))
def gravel():
    d=4.6;n=int(d*SR);o=np.zeros(n+SR);t=0
    while t<d:
        k=S(['impactMining_00%d'%int(G.integers(5)),'impactPlate_light_00%d'%int(G.integers(5)),'impactGeneric_light_00%d'%int(G.integers(3))][int(G.integers(3))]);k=hp(trim(k,-30)[:int(.05*SR)],420);k=fade(pitch(k/np.abs(k).max(),R(1.1,2.3)),.0004,.02);i=int(t*SR);o[i:i+len(k)]+=k*db(-9*G.random()**.5-6*G.random());t+=G.exponential(1/210.)
    return loop(norm(mix((norm(o[:n],-20),0,0),(norm(lick(eq(steady('traffic-4',d,p=.9),('hp',50),('lp',340)),8,3),-20),-2,0),(norm(eq(steady(E5+'1-29532-A-16',d,p=.8),('hp',900),('lp',5200)),-26),0,0)),-20))
def turf():d=4.6;return loop(norm(lick(mix((norm(eq(steady('leaves-1',d,p=.8),('hp',600),('lp',5200)),-20),0,0),(norm(eq(steady('traffic-4',d,p=.8),('hp',45),('lp',260)),-20),2,0)),7,3),-20))
def skid():
    """rubber that slips on asphalt: a torn note that never holds still"""
    d=3.4;n=int(d*SR);t=np.arange(n)/SR;o=np.zeros(n)
    for f0,g,w in((840,0,.05),(1010,-3,.06),(1290,-7,.05),(620,-9,.06)):
        z=sg.lfilter(*sg.butter(1,26/(SR/2)),G.standard_normal(n+4000))[4000:];z/=z.std();y=sg.lfilter(*sg.butter(1,7/(SR/2)),G.standard_normal(n+9000))[9000:];y/=y.std();ph=2*np.pi*np.cumsum(f0*(1+w*z*.55+.035*y))/SR
        a=np.clip(.75+.45*y+.35*z,.05,2);o+=db(g)*a*(np.sin(ph)+.42*np.sin(2*ph+.6)+.22*np.sin(3*ph+1.1)+.10*np.sin(4*ph))
    q=norm(eq(G.standard_normal(n),('hp',900),('pk',2100,1.,7),('lp',5200)),-20);return loop(norm(lick(mix((norm(o,-20),0,0),(q,-8,0)),14,3),-20))
# ---------- horns and sirens ----------
def tuut(i):
    n,a,d=[('2-125520-A',1.12,1.9),('4-178402-A',.74,1.1),('2-54086-A',1.05,1.4),('2-125520-A',3.83,.36)][i%4];x=S(E5+n+'-43');k=np.nonzero(np.abs(x)>1e-4)[0][0];return norm(fade(hp(clean(x,1.2)[k+int(a*SR):][:int(d*SR)],180),.004,.12),-18)
def airhorn(i):x=S(E5+'2-125520-A-43');k=np.nonzero(np.abs(x)>1e-4)[0][0];x=x[k+int(1.12*SR):][:int(1.9*SR)];return norm(sat(fade(mix((pitch(x,.36),0,0),(pitch(x[:int(.9*len(x))],.45),-2,0))[:int([2.6,1.1][i%2]*SR)],.05,.3)*3,1.6),-16)
def tones(f,amps,air=.02):
    """a loudspeaker horn or a whistle with the partials amps that follows the pitch f"""
    ph=2*np.pi*np.cumsum(f)/SR;o=np.zeros(len(f))
    for i,a in enumerate(amps):o+=a*np.sin((i+1)*ph+i*.7)*(f*(i+1)<15000)
    return o+air*np.abs(o)*G.standard_normal(len(f))
def wail():
    """the fire engine's siren, up and down once in 4.8 seconds"""
    d=4.8;n=int(d*SR);t=np.arange(n)/d/SR;u=np.where(t<.36,np.sin(np.clip(t/.36,0,1)*np.pi/2)**1.2,np.clip(np.cos(np.clip((t-.36)/.64,0,1)*np.pi/2),0,1)**.9);f=560*(1420/560)**u;return norm(sat(eq(tones(f,(1,.62,.5,.30,.24,.15,.1,.07),.015),('hp',420),('pk',1500,.8,5),('lp',6500))*.6,1.5),-18)
def fieldsiren():
    """the siren on the roof of the fire house, started and left to run down: two rotors of eight and ten slots driven by one motor"""
    d=15.;n=int(d*SR);t=np.arange(n)/SR;w=np.where(t<5.2,1-np.exp(-t/1.5),(1-np.exp(-5.2/1.5))*np.exp(-(t-5.2)/3.9));w=np.maximum(w,.02)*(1+.004*np.sin(2*np.pi*5.1*t));o=tones(460*w,(1,.8,.42,.3,.2,.13,.09,.06),.03)+.9*tones(575*w,(1,.7,.4,.26,.18,.1,.07),.03);return norm(fade(eq(o*np.clip(w*1.25,0,1)**1.6,('hp',120),('pk',900,.8,4),('lp',4200)),.5,2.),-18)
# ---------- doors, starter, small parts ----------
def cardoor(i):return sat(mix((one(K('impactSoft_heavy',i),.78,45),0,0),(one(K('impactMetal_heavy',i),R(.62,.72),70,.24),-9,.004),(one('metalClick',.8,300),-8,.012),(one(K('impactTin_medium',i),.75,200,.25),-13,.006),(one(K('impactPunch_medium',i),.6,40),-3,0)),1.3)
def dooropen(i):return mix((one('metalClick',R(.72,.8),200),0,0),(one(K('impactMetal_light',i),.8,300,.2),-6,.03),(creakcut(i,.34,.8),-13,.07))
def creakcut(i,d=.5,p=1.):n,a=[('1-51805-D',2.40),('1-51805-F',1.95),('1-51805-A',2.75),('1-51805-B',.55),('1-51805-E',4.22)][i%5];x=clean(S(E5+n+'-33'),1.4);return norm(fade(hp(pitch(x[int(a*SR):][:int(d*p*SR)],p),240),.03,.12),-20)
def starter(i):
    """seven or eight turns of the starter, then the engine catches"""
    f=[8.6,8.0][i%2];m=[.92,1.25][i%2];n=int(m*SR);t=np.arange(n)/SR;w=1+.16*np.sin(2*np.pi*f*t);wh=tones(118*w,(1,.7,.55,.42,.35,.3,.22,.16,.12,.1),.25)*(.65+.35*np.sin(2*np.pi*f*t+1.));gr=norm(eq(G.standard_normal(n)*(.4+.6*np.maximum(0,np.sin(2*np.pi*f*t))),('hp',900),('lp',4200)),-20)
    k=engine(V8,20,40,1.7,0,3.7,.02,3,2.2,3);e=len(k);up=pitch(k,1.15)[:int(1.25*SR)];return mix((fade(norm(eq(wh,('hp',90),('lp',2600)),-21),.02,.05),0,0),(gr,-8,0),(fade(up*curve(len(up),[(0,-14),(.10,2),(.42,0),(1.25,-11)]),.05,.4),1,m-.05),(whump(80,46,.3,.4),-4,m-.03))
def backfire(i):return mix((one(['gunshot-2','gunshot-4'][i%2],.62,60,.4),0,0),(whump(120,55,.26,.4),-3,0))
def bump(i):return mix((one(K('impactSoft_heavy',i),.6,35),0,0),(one(K('impactPunch_heavy',i),.55,35),-2,.01),(one(K('impactMetal_heavy',i),.55,70,.2),-15,.012),(bits(METAL,.3,16,4,(.6,1.)),-13,.02))
def shifter(i):return mix((one('metalClick',R(.6,.7),160),0,0),(one(K('impactMetal_light',i),.6,140,.12),-7,.02))
def engineoff():x=engine(V8,20,17,1.6,0,3.7,.03,-2,1.1,2);return mix((fade(x[:int(.62*SR)]*curve(int(.62*SR),[(0,0),(.35,-4),(.62,-26)]),.004,.1),0,0),(one(K('impactMetal_light',2),.7,200,.2),-15,.7),(one(K('impactMetal_light',1),.75,200,.2),-19,1.25))
# ---------- the police scanner ----------
VOW=dict(a=(730,1090,2440),e=(530,1840,2480),i=(300,2220,2950),o=(570,840,2410),u=(330,900,2240),A=(660,1720,2410),x=(490,1350,1690),y=(400,1950,2550))
def speech(syl,f0,rate=5.4,fall=.24):
    """a voice through a small radio: the breath, the vowels and the melody of speech, with the words lost in the band"""
    out=[];n=len(syl)
    for j,s in enumerate(syl):
        if s==' ':out.append(np.zeros(int(R(.09,.17)*SR)));continue
        d=R(.75,1.25)/rate;c=int(R(.18,.42)*d*SR);m=int(d*SR)-c;t=np.arange(m)/SR;f=f0*(1+fall*(.5-j/n))*(1+.07*np.sin(2*np.pi*(j*.37+t*2.1)))*(1+.012*np.sin(2*np.pi*5.4*t));ph=np.cumsum(f)/SR;src=(1-2*(ph%1))**3+.05*G.standard_normal(m);v=VOW[s];v2=VOW[list(VOW)[int(G.integers(8))]];y=np.zeros(m);h=np.linspace(0,1,8)
        for q,(p0,p1) in enumerate(zip(v,v2)):
            y+=[1,.62,.34][q]*sg.lfilter(*sg.iirpeak((p0*.75+p1*.25)/(SR/2),[7,10,12][q]),src)
        z=eq(G.standard_normal(c),('bp',float(G.choice([900,1500,2300,3000])),1.2))*R(.05,.3) if G.random()<.7 else np.zeros(c);out+=[fade(z,.004,.01),fade(norm(y,-20),.014,.03)]
    return np.concatenate(out)
def band(x,noise=-24):x=eq(sat(norm(x,-14)*2,2.2),('hp',420),('hp',380),('lp',2700),('lp',2900));return mix((norm(x,-20),0,0),(norm(eq(lick(G.standard_normal(len(x)),9,2),('hp',500),('lp',3000)),-20),noise+20,0))
def kchk(d=.09):x=eq(G.standard_normal(int(d*SR)),('hp',600),('lp',3200));return fade(norm(x,-18),.001,.012)
def scanner(i):
    """squelch opens, somebody speaks, it closes with a crackle"""
    P=['eAxi oxyA eix','xAio exa yoixe','oeyi xAxo iey','Aixe oyxi xeAo iy','yxoe Aix eoxyA','ioxe yAxi'];return mix((kchk(.07),0,0),(band(speech(P[i%6],[188,112,194,120,182,105][i%6],[5.8,5.1][i%2])),0,.10)) if i<0 else (lambda b:np.concatenate([kchk(.06),np.zeros(int(.03*SR)),b,kchk(.13)]))(band(speech(P[i%6],[188,112,194,120,182,105][i%6],[5.8,5.1][i%2])))
def paging():
    """the two tones that open a call to all cars"""
    n=int(.62*SR);t=np.arange(n)/SR;return np.concatenate([kchk(.05),band(fade(np.sin(2*np.pi*853*t),.01,.01),-26),band(fade(np.sin(2*np.pi*1122*t),.01,.02),-26),kchk(.08)])
def static():d=4.4;return loop(norm(lick(eq(G.standard_normal(int((d)*SR)),('hp',500),('lp',2900)),12,3),-20))
