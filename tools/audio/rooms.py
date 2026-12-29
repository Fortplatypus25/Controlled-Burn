"""Echoes of the actual map. Rays leave a sound in the plaza (or on a roof), bounce between the game's own building boxes, lose energy per bounce and per metre of air, and every arrival at the listener becomes one tiny echo in a stereo impulse response.
usage: rooms.py solids.json out_dir"""
import sys,json;from dsp import *
G=np.random.default_rng(5);C=343.;BANDS=(400,1600,5000);WALL=np.array([.03,.05,.09,.18]);SOIL=np.array([.02,.04,.07,.13]);ROUGH=.24;AIR=np.array([.002,.006,.028,.09]) # share absorbed per bounce, dB per metre
def cast(o,d,lo,hi):
    with np.errstate(divide='ignore',invalid='ignore'):inv=1/np.where(np.abs(d)<1e-9,1e-9,d);t0=(lo[None]-o[:,None])*inv[:,None];t1=(hi[None]-o[:,None])*inv[:,None]
    a=np.minimum(t0,t1);b=np.maximum(t0,t1);n=a.max(2);f=b.min(2);n=np.where((f>=n)&(n>1e-4),n,np.inf);k=n.argmin(1);r=np.arange(len(o));t=n[r,k];ax=a[r,k].argmax(1);nm=np.zeros_like(d);nm[r,ax]=-np.sign(d[r,ax]);g=np.where(d[:,1]<-1e-9,-o[:,1]/np.where(d[:,1]<-1e-9,d[:,1],-1),np.inf);gr=(g>1e-4)&(g<t);t=np.where(gr,g,t);nm[gr]=(0,1,0);return t,nm,gr
def trace(S,L,box,n=60000,depth=46,secs=2.6):
    lo,hi=box[:,:3],box[:,3:];S,L=np.array(S,float),np.array(L,float);z=G.uniform(-1,1,n);p=G.uniform(0,2*np.pi,n);r=np.sqrt(1-z*z);d=np.stack([r*np.cos(p),z,r*np.sin(p)],1);o=np.repeat(S[None],n,0);E=np.full((n,4),1/n);T=np.zeros(n);out=[];mir=np.zeros(n,bool)
    for k in range(depth):
        t,nm,gr=cast(o,d,lo,hi);ok=np.isfinite(t)&((T+np.where(np.isfinite(t),t,0))<secs*C);w=L-o;al=np.clip((w*d).sum(1),0,np.where(np.isfinite(t),t,1e3));q=np.linalg.norm(o+d*al[:,None]-L,axis=1);i=np.nonzero(mir&(q<1.6)&(al>0))[0] # mirror-like echoes that pass the listener
        if len(i):out.append((T[i]+al[i],d[i],E[i]/(np.pi*1.6**2)*10**(-AIR*(T[i]+al[i])[:,None]/10)))
        o,d,E,T,t,nm,gr=[q[ok] for q in (o,d,E,T,t,nm,gr)]
        if not len(o):break
        h=o+d*t[:,None];T=T+t;E=E*(1-np.where(gr[:,None],SOIL,WALL));v=L-h;q=np.linalg.norm(v,axis=1);v/=q[:,None];cs=(v*nm).sum(1);see=cs>0;i=np.nonzero(see)[0]
        if len(i):
            tt,_,_=cast(h[i]+nm[i]*.01,v[i],lo,hi);i=i[tt>=q[i]-.05];sc=ROUGH;a=E[i]*sc*(cs[i]/(np.pi*np.maximum(q[i],1.5)**2))[:,None];out.append((T[i]+q[i],-v[i],a*10**(-AIR*(T[i]+q[i])[:,None]/10)))
        E=E*1.;sp=d-2*(d*nm).sum(1)[:,None]*nm;rd=G.standard_normal(d.shape);rd/=np.linalg.norm(rd,axis=1)[:,None];rd+=nm;rd/=np.linalg.norm(rd,axis=1)[:,None]+1e-9;rough=G.random(len(d))<ROUGH;mir=~rough;d=np.where(rough[:,None],rd,sp);o=h+nm*.002
    return tuple(np.concatenate(x) for x in zip(*out))
def impulse(S,L,box,secs,skip):
    t,dr,e=trace(S,L,box,secs=secs);n=int(secs*SR);y=np.zeros((2,n));az=dr[:,0];keep=t/C>skip/C;t,az,e=t[keep],az[keep],e[keep];sg_=np.where(G.random(len(t))<.5,1.,-1.)
    for b in range(4):
        for c,s in ((0,-1),(1,1)):
            i=((t/C+np.maximum(0,-az*s)*.00062)*SR).astype(int);ok=i<n;w=np.zeros(n);np.add.at(w,i[ok],(np.sqrt(e[:,b])*sg_*np.sqrt(.5*(1+.72*az*s)+.08*(b<1)))[ok]);
            lo=BANDS[b-1] if b else None;hi=BANDS[b] if b<3 else None;sos=sg.butter(2,lo/(SR/2),'high',output='sos') if hi is None else sg.butter(2,hi/(SR/2),'low',output='sos') if lo is None else sg.butter(2,[lo/(SR/2),hi/(SR/2)],'band',output='sos');y[c]+=sg.sosfilt(sos,w)
    return np.stack([fade(hp(q,60),.0005,.35) for q in y]),t/C,e
def wav(path,y,sr=SR):
    import wave;y=y*.9/np.abs(y).max();q=np.clip(np.round(y.T*32767+G.uniform(-.5,.5,y.T.shape)),-32768,32767).astype('<i2');w=wave.open(path,'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes(q.tobytes());w.close()
if __name__=='__main__':
    s=np.array(json.load(open(sys.argv[1]))['s']);v=(s[:,3:]-s[:,:3]).prod(1);box=s[np.argsort(-v)[:46]]
    for name,S,L,secs,skip in (('street',(2,1.4,9),(0,2.3,14),2.4,6.5),('roof',(-8,12.4,-36),(-7,13.2,-41),2.,6.)):
        y,t,e=impulse(S,L,box,secs,skip);en=y.sum(0)**2;c=10*np.log10(np.cumsum(en[::-1])[::-1]/en.sum()+1e-12);a,b=[np.argmax(c<q)/SR for q in (-5,-25)];wav(f'{sys.argv[2]}/ir_{name}.wav',y);print(f'{name}: {len(t)} echoes, first {t.min()*1000:.0f} ms, decay time {3*(b-a):.2f} s, left/right likeness {np.corrcoef(y)[0,1]:.2f}, energy {10*np.log10(e.sum(0)).round(1)} dB per band')
        np.save(f'{sys.argv[2]}/ir_{name}.npy',y)
