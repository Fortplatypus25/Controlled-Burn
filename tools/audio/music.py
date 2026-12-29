"""The score: four stereo layers that loop in step (strings, pulse, drums, brass) and a few single moments. All played by the recorded orchestra in orch.py.
usage: music.py out_dir"""
import sys,subprocess,time;from orch import *
G=np.random.default_rng(11);BEAT=24500;BAR=4*BEAT;S16=BEAT//4;BARS=8;LEN=BARS*BAR;TAIL=int(5.5*SR)
@functools.lru_cache(None)
def tuned(p,midi,base,slow=0):
    x=stereo(p);x=x-x.mean(1,keepdims=True);f,_=pitchof(x.mean(0),near=hz(base));r=hz(midi)/f;m=x.mean(0);e=20*np.log10(envf(m,4)+1e-9);on=max(0,int(np.argmax(e>e.max()-20))-int(.004*SR));st=max(0,on-int(.03*SR));x=x[:,st:];lead=on-st
    if slow:e2=e[st:st+int(.4*SR)];lead=max(lead,int(np.argmax(e2>e2.max()-slow))-int(.006*SR))
    n=int(x.shape[1]/r)
    if abs(r-1)>1e-4:k=sfft.next_fast_len(x.shape[1]);y=np.pad(x,((0,0),(0,k-x.shape[1])));n2=int(round(k/r));x=sg.resample(y,n2,axis=1)[:,:n]
    return x/np.abs(x).max(),int(lead/r)
def pick(inst,midi,rr):
    D=notes(inst);best=min(D,key=lambda k:abs(k[0]+12*k[1]+24-midi)+(.3 if k[0]+12*k[1]+24<midi else 0));L_=D[best];return L_[rr%len(L_)],best[0]+12*best[1]+24
class Track:
    def __init__(s,n=LEN+TAIL):s.d=np.zeros((2,n));s.w=np.zeros((2,n))
    def add(s,x,t,g=0,pan=0,wet=-10):
        t=int(t);
        if t<0:x=x[:,-t:];t=0
        x=x[:,:s.d.shape[1]-t];b=np.array([[np.cos((pan+1)*np.pi/4)],[np.sin((pan+1)*np.pi/4)]])*1.414;s.d[:,t:t+x.shape[1]]+=x*b*db(g);s.w[:,t:t+x.shape[1]]+=x*b*db(g+wet)
    def note(s,inst,midi,t,dur=None,g=0,pan=0,wet=-10,a=.0,r=.25,rr=None,late=0):
        p,b=pick(inst,midi,int(G.integers(9)) if rr is None else rr);x,lead=tuned(p,midi,b,{'tbnst':7,'tubast':7,'tbnf':9,'hornf':9,'tuba':10,'tbn':9}.get(inst,0));x=x.copy()
        if dur:n=min(x.shape[1],int((dur+r)*SR));x=x[:,:n];k=min(n,int(r*SR));x[:,-k:]*=np.cos(np.linspace(0,np.pi/2,k))**2
        if a:k=min(x.shape[1],int(a*SR));x[:,:k]*=np.sin(np.linspace(0,np.pi/2,k))**2
        s.add(x,t-lead+late*SR+G.normal(0,.0035)*SR,g+G.normal(0,.5),pan,wet)
    def hit(s,file,t,g=0,pan=0,wet=-12,semi=0,dur=None):
        x,lead=drum(file,semi);x=x if not dur else x[:,:int(dur*SR)]*np.cos(np.linspace(0,np.pi/2,min(x.shape[1],int(dur*SR))))**.6;s.add(x,t-lead+G.normal(0,.003)*SR,g+G.normal(0,.6),pan,wet)
    def out(s,wrap=True):
        y=s.d+np.stack([sg.oaconvolve(s.w[c],HALL[c])[:s.d.shape[1]] for c in (0,1)])
        if wrap:z=y[:,:LEN].copy();z[:,:y.shape[1]-LEN]+=y[:,LEN:];return z
        return y
@functools.lru_cache(None)
def drum(file,semi):
    x=stereo(sorted(glob.glob(f'{ROOT}/{file}'))[0]);x=x-x.mean(1,keepdims=True);e=20*np.log10(envf(x.mean(0),3)+1e-9);on=max(0,int(np.argmax(e>e.max()-22))-int(.003*SR));x=x[:,on:];r=2**(semi/12)
    if semi:x=np.stack([pitch(c,r) for c in x])
    return x/np.abs(x).max(),int(.003*SR)
def hall(t60=2.3,n=int(2.8*SR)):
    """a dark stone hall: separate decay for lows and highs, a few early walls"""
    t=np.arange(n)/SR;o=[]
    for c in (0,1):
        z=G.standard_normal(n);lo=sg.sosfilt(sg.butter(2,500/(SR/2),output='sos'),z);hi=sg.sosfilt(sg.butter(2,2600/(SR/2),'high',output='sos'),z);mi=z-lo-hi;y=lo*10**(-3*t/(t60*1.15))+mi*10**(-3*t/t60)+hi*.7*10**(-3*t/(t60*.5));y*=np.minimum(1,t/.045);y=np.concatenate([np.zeros(int(.018*SR)),y])[:n]
        for k in range(9):i=int(G.uniform(.011,.07)*SR);y[i]+=G.choice([-1,1])*G.uniform(4,9)*np.exp(-i/SR*16)
        o.append(hp(lp(y,7800),110))
    o=np.stack(o);return o/np.sqrt((o**2).sum(1).mean())*.55
import scipy.fft as sfft
HALL=hall()
#        bass  cello pair  minor?  timpani
BARS_=[(26,(50,57),1),(26,(50,57),1),(34,(50,58),0),(34,(53,58),0),(31,(50,55),1),(31,(50,58),1),(27,(51,55),0),(33,(49,57),1)]
ROOTS=[38,38,34,34,43,43,39,45]
AIR_=[[(62,4)],[(65,3),(64,1)],[(62,4)],[(65,4)],[(67,4)],[(70,3),(69,1)],[(67,4)],[(64,2),(61,2)]]
def strings():
    T=Track()
    for b,(lo,cc,mn) in enumerate(BARS_):
        t=b*BAR;d=BAR/SR
        if b==0 or BARS_[b-1][0]!=lo:
            k=2 if b+1<8 and BARS_[b+1][0]==lo else 1;T.note('bsus',lo if lo>=28 else lo+12,t-.1*SR,min(4.6,d*k),-7,.25,-9,.35,.7);
            if lo<28:T.note('bsus',lo,t-.1*SR,min(4.6,d*k),-10,.2,-9,.4,.7)
        for i,m in enumerate(cc):T.note('csus',m,t-.14*SR,d+.12,-9-i,.3-.1*i,-7,.42,.55)
        q=t
        for m,l in AIR_[b]:T.note('vsus',m,q-.13*SR,l*BEAT/SR+.1,-10,-.25,-5,.3,.5);q+=l*BEAT
    for b,m,l in ((4,55,2),(6,51,1),(7,52,1)):T.note('horn',m,b*BAR-.05*SR,l*BAR/SR,-17,-.5,-3,.5,.8)
    T.hit('susCymb1-bow-1.wav',3*BAR+2*BEAT,-24,-.4,-4);T.hit('susCymb1-bow-3.wav',7*BAR,-25,.4,-4);T.hit('bassdrum_rub2_v1.wav',1*BAR,-19,.1,-5);T.hit('bassdrum_rub4_v1.wav',5*BAR,-20,-.1,-5);return T.out()
ACC=[1,0,0,1,0,0,1,0,0,0,1,0,1,0,0,0]
def line(b):
    R_=ROOTS[b];mn=b not in (2,3,6);A=[0,7,12,8 if mn else 9,7];k=0;o=[]
    for i in range(16):
        if ACC[i]:o.append((R_+A[k],1));k+=1
        else:o.append((R_,0))
    if b in (3,7):o[13],o[14],o[15]=(R_+3+(not mn),.5),(R_+5,.6),(R_+7,.8)
    return o
def pulse():
    T=Track()
    for b in range(8):
        for i,(m,a) in enumerate(line(b)):
            t=b*BAR+i*S16;T.note('cspic' if a else 'cspicp',m if m>=36 else m+12 if not a else m+12,t,.32,-5 if a else -12.5-(i%2)*1.5,.28,-11,0,.12)
            if a==1:T.note('bspic',(m if m<48 else m-12),t,.4,-6,.12,-12,0,.15)
            if b>=4 and i%2==0:T.note('vspic',ROOTS[b]+(24 if ROOTS[b]<44 else 12)+(7 if i%4==2 else 0),t,.25,-13 if i%4 else -10,-.3,-9,0,.12)
        if b%2==0:T.hit('Timpani3_Hit_v3_rr1_Sum.wav' if b in (0,) else 'Timpani2_Hit_v3_rr1_Sum.wav' if b==2 else 'Timpani5_Hit_v3_rr1_Sum.wav' if b==4 else 'Timpani3_Hit_v3_rr1_Sum.wav',b*BAR,-12,-.1,-8,{0:.67,2:-.41,4:.6,6:1.67}[b])
    return T.out()
MAL=['EthnicLargeMallet_hit_ff_1.wav','EthnicLargeMallet_hit_ff_2.wav','EthnicLargeMallet_hit_f_1.wav'];STK=['EthnicLargeSticks_hit_f_1.wav','EthnicLargeSticks_hit_f_2.wav','EthnicLargeSticks_hit_mf_1.wav','EthnicLargeSticks_hit_mf_2.wav'];HND=['EthnicLargeHand_hit_mp_%d.wav'%i for i in (1,2,3,4)]
def drums():
    T=Track();rnd=lambda L_:L_[int(G.integers(len(L_)))]
    A=[1,0,.35,.8,0,.3,.95,0,.35,0,.85,.3,.7,0,.4,.5];B=[1,0,.35,.8,.3,0,.95,.35,0,.6,.85,0,.75,.4,.6,.7]
    for b in range(8):
        P=B if b%2 else A;fill=b in (3,7)
        for i in range(16):
            t=b*BAR+i*S16;v=P[i]
            if fill and i>=8:v=.5+.5*(i-8)/7
            if v>.55:T.hit(rnd(MAL),t,-5+9*(v-1),.05,-11,-3);T.hit(rnd(MAL),t+.006*SR,-9+9*(v-1),-.45,-9,-5);T.hit(rnd(STK),t+.003*SR,-13+8*(v-1),.45,-9,-1)
            elif v>0:T.hit(rnd(HND),t,-15+8*v,[-.4,.4][i%2],-9,-2)
            if fill and i>=12:T.hit(rnd(STK),t+S16//2,-15,.4,-9,0)
        T.hit('bdrum_fff_%d.wav'%(1+b%2),b*BAR,-3,0,-9)
        for i in ((6,10) if b%2==0 else (6,12)):T.hit('bdrum_ff_1.wav',b*BAR+i*S16,-7,0,-10)
        for i in (4,12):T.hit('BrakeDrum1_Hammer_v%d_Sum.wav'%(2+(i==12)),b*BAR+i*S16,-17,.25,-6,-7);T.hit('Snare2-HitSN_v6_rr%d_Sum.wav'%(1+b%2) if glob.glob(ROOT+'/Snare2-HitSN_v6*') else 'Snare2-HitSN_v5_rr%d_Sum.wav'%(1+b%2),b*BAR+i*S16,-12,-.1,-8,-2)
        for i in range(16):
            if i%4 and G.random()<.75:T.hit('Snare2-taps_v%d_rr%d_Sum.wav'%(3+int(G.integers(2)),1+i%2),b*BAR+i*S16,-24+3*(i%4==2),-.15,-9)
        if b in (0,4):T.hit('Anvil_Hit1_v3_Sum.wav',b*BAR,-19,.4,-5,-5)
    T.hit('cymbal-crash1_ff_rr1.wav',0,-13,.35,-9);T.hit('cymbal-crash1_mf_rr1.wav',4*BAR,-15,-.35,-9)
    x,_=drum('susCymb1-cresc-Short_v1.wav',0);k=int(np.argmax(envf(x.mean(0),60)));T.hit('susCymb1-cresc-Short_v1.wav',8*BAR-k,-14,.2,-8);return T.out()
def brass():
    T=Track();MEL=[[(50,4)],[(53,3),(52,1)],[(50,4)],[(53,4)],[(55,4)],[(58,3),(57,1)],[(55,4)],[(52,2),(49,2)]]
    for b in range(8):
        R_=ROOTS[b];lo=R_ if R_<42 else R_-12;t=b*BAR;mn=b not in (2,3,6)
        T.note('tuba',lo if lo>=32 else lo+12,t,BAR/SR*.9,-7,.15,-8,.02,.25)
        T.note('tbnf',lo+(12 if lo<33 else 0),t,BAR/SR*.55,-9,.45,-8,.01,.3);T.note('tbnf',lo+7+(12 if lo<33 else 0),t,BAR/SR*.55,-10,.3,-8,.01,.3)
        for i in ((10,12) if b%2==0 else (6,10,12,14)):
            for m,g in ((lo+(12 if lo<34 else 0),-6),(lo+7+(12 if lo<34 else 0),-8),(lo+12+(12 if lo<34 else 0),-10)):T.note('tbnst',m,t+i*S16,.3,g-2,.4,-8,0,.15)
            T.note('tubast',lo if lo>=33 else lo+12,t+i*S16,.3,-7,.1,-9,0,.15)
        q=t
        for m,l in MEL[b]:T.note('hornf',m,q-.02*SR,l*BEAT/SR,-7,-.5,-5,.03,.35);T.note('horn',m,q-.01*SR,l*BEAT/SR,-10,-.65,-5,.05,.4);q+=l*BEAT
    return T.out()
def moment(k):
    T=Track(int(9*SR));z=int(.02*SR)
    if k=='start':
        T.hit('bdrum_fff_1.wav',z,-1,0,-7);T.hit('Timpani3_Hit_v4_rr1_Sum.wav',z,-4,-.1,-7,.52);T.hit('gongHit_f.wav',z,-13,.2,-9,-2,5);T.hit('cymbal-crash1_ff_rr2.wav',z,-14,.3,-8)
        for m,g in ((38,-4),(45,-6),(50,-8),(33,-7)):T.note('tbnf',m,z,1.5,g,.4,-6,0,.9);
        T.note('tuba',38,z,1.6,-5,.1,-6,0,.9);T.note('hornf',50,z,1.7,-6,-.5,-5,0,1.);T.note('hornf',45,z,1.7,-8,-.6,-5,0,1.)
        for m in (38,50):T.note('cspic',m,z,.5,-6,.3,-7)
        T.note('csusf',38,z,2.2,-10,.3,-6,0,1.2);T.note('bspic',26,z,.6,-5,.1,-8);T.hit('Anvil_Hit1_v3_Sum.wav',z,-17,.4,-5,-7)
    if k=='rise':
        x,_=drum('susCymb1-cresc-Median_v1.wav',0);p=int(np.argmax(envf(x.mean(0),60)));e=int(3.6*SR);T.hit('susCymb1-cresc-Median_v1.wav',e-p,-7,.2,-8);r=stereo(ROOT+'/Timpani3_Roll_v3_rr1_Sum.wav');r=pitch(r[0],2**(.6/12)),pitch(r[1],2**(.6/12));r=np.stack(r)[:,:e];r=r/np.abs(r).max()*np.linspace(.1,1,r.shape[1])**1.6;T.add(r,e-r.shape[1],-4,-.1,-8)
        for m,g in ((38,-8),(45,-9),(51,-10)):
            q,b_=pick('ctrem',m,1);w,_=tuned(q,m,b_);w=w[:,:e]*np.linspace(.05,1,min(e,w.shape[1]))**1.4;T.add(w,e-w.shape[1],g,.3,-7)
        T.d[:,e:]*=np.exp(-np.arange(T.d.shape[1]-e)/SR*14)
    if k=='win':
        for m,g,i,p in ((26,-6,'bsus',.2),(38,-6,'csus',.3),(45,-7,'csus',.25),(50,-8,'csus',.2),(57,-9,'vsus',-.2),(62,-10,'vsus',-.3),(64,-13,'vsus',-.35)):T.note(i,m,z,4.2,g,p,-5,.5,2.2)
        for m,g in ((38,-9),(45,-10),(50,-9)):T.note('horn',m,z+.25*SR,3.4,g,-.5,-3,.5,2)
        T.hit('bdrum_mp_1.wav',z,-8,0,-7);T.hit('Timpani3_Hit_v1_rr1_Sum.wav',z,-12,-.1,-6,.6);T.hit('susCymb1-bow-1.wav',z+.5*SR,-22,.3,-4)
    if k=='slow': # a perfect dodge: time drags
        T.hit('bdrum_fff_1.wav',z,-5,0,-6,-9);T.hit('gongHit_f.wav',z,-9,.15,-5,-7,3.2);T.hit('susCymb1-bow-2.wav',z+.02*SR,-11,.35,-4,-7,3.);T.hit('susCymb1-bow-4.wav',z+.05*SR,-13,-.4,-4,-3,2.6)
        for m,g in ((38,-12),(39,-14),(45,-14)):T.note('ctrem',m,z,1.3,g,.3,-5,.25,1.1)
    if k=='dead':
        T.hit('gongHit_fff.wav',z,-6,.1,-8,-4,7);T.hit('bdrum_fff_2.wav',z,-3,0,-6,-2);T.hit('bassdrum_rub3_v1.wav',z+.2*SR,-9,0,-5,-3)
        for j,(a,b_) in enumerate(((50,57),(49,56),(45,53),(38,50))):T.note('csusf',a,z+j*1.1*SR,1.25,-8-j,.3,-5,.15,.7+.5*(j==3));T.note('csus',b_,z+j*1.1*SR,1.25,-10-j,.2,-5,.15,.7+.5*(j==3))
        T.note('bsus',26,z+3.3*SR,3,-7,.1,-6,.3,1.8)
    y=T.out(False);e=envf(y.mean(0),50);n=int(np.nonzero(e>e.max()*db(-46))[0][-1]);y=y[:,:n];return np.stack([fade(c,.001,min(1.2,n/SR*.3)) for c in y])
def master(y,lufs,th=-20,ratio=1.8):
    y=np.stack([hp(eq(c,('pk',300,.8,-1.5),('hs',7000,.7,1.5)),32) for c in y]);m=y.mean(0);l=loud(m,3);y=y*db(-20-l);e=envf(np.sqrt((y**2).mean(0)),12);g=db(-np.maximum(0,20*np.log10(e+1e-9)-th)*(1-1/ratio));g=sg.oaconvolve(g,np.hanning(int(.09*SR))/np.hanning(int(.09*SR)).sum(),mode='same');y=y*g;l=loud(np.sqrt((y**2).mean(0))*np.sign(y.mean(0)),3) if 0 else loud(y.mean(0),3);return y*db(lufs-l)
LAYERS=dict(strings=(strings,-29),pulse=(pulse,-27),drums=(drums,-24),brass=(brass,-26));MOMENTS=dict(start=-17,rise=-22,win=-23,slow=-22,dead=-20)
def job(k):
    global G;G=np.random.default_rng(sum(map(ord,k)));y=LAYERS[k][0]() if k in LAYERS else moment(k);return k,master(y,LAYERS[k][1] if k in LAYERS else MOMENTS[k],*(() if k in LAYERS else (-16,1.5))).astype('f4')
def render(out,rate=144):
    from multiprocessing import Pool
    with Pool(4) as P:R_=P.map(job,[*LAYERS,*MOMENTS],chunksize=1)
    gap=int(.14*SR);click=np.zeros((2,int(.35*SR)));c=int(.05*SR);click[:,c:c+3]=(.45,.9,.45);parts=[click];pos=click.shape[1];ix={'loop':{},'one':{}}
    for k,y in R_:
        pk=np.abs(y).max();g=max(0,-1.5-20*np.log10(pk));g=min(g,14);y=y*db(g);y=y if np.abs(y).max()<db(-1) else np.stack([limit(q,-1) for q in y])
        if k in LAYERS:r=int(.09*SR);z=np.concatenate([y[:,-r:],y,y[:,:r]],1);ix['loop'][k]=[round((pos+r)/SR,6),round((pos+r+y.shape[1])/SR,6),round(float(-g),2)]
        else:z=y;ix['one'][k]=[round(pos/SR,5),round(y.shape[1]/SR,4),round(float(-g),2)]
        parts+=[z,np.zeros((2,gap))];pos+=z.shape[1]+gap
    y=np.concatenate(parts,1).T.astype('<f4');p=f'{out}/music.mp3';subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','libmp3lame','-b:a',f'{rate}k','-compression_level','0',p],input=y.tobytes(),check=True);print(f'music: {len(y)/SR:.1f} s stereo, {os.path.getsize(p)/1e6:.2f} MB');return ix,dict(R_)
if __name__=='__main__':
    t0=time.time();ix,R_=render(sys.argv[1]);json.dump(ix,open(sys.argv[1]+'/music.json','w'))
    for k,y in R_.items():m=y.mean(0);print(f"{k:8s} {y.shape[1]/SR:6.2f}s LU(3s) {loud(m,3):5.1f} LU(.4) {loud(m):5.1f} peak {20*np.log10(np.abs(y).max()):5.1f} width {np.corrcoef(y)[0,1]:.2f} cent {cent(m):.0f} seam {np.abs(y[:,0]-y[:,-1]).max()/y.std():.2f}")
    sheet([(k,y.mean(0)) for k,y in R_.items()],sys.argv[1]+'/music.png',cols=4,w=375,h=190,top=12000);print(round(time.time()-t0,1),'s')
