"""Small sound-processing kit: loading, filters, pitch, envelopes, loudness and spectrogram sheets. Everything is mono float32 at 44.1 kHz unless stated."""
import subprocess,numpy as np,os
from scipy import signal as sg
SR=44100
def load(path,ch=1):
    r=subprocess.run(['ffmpeg','-v','error','-i',path,'-f','f32le','-ac',str(ch),'-ar',str(SR),'-'],capture_output=True)
    if r.returncode:raise RuntimeError(path+': '+r.stderr.decode()[:200])
    x=np.frombuffer(r.stdout,'<f4').astype('f8');return x.reshape(-1,ch).T if ch>1 else x
def db(v):return 10**(v/20)
def fade(x,a=.003,b=.01):
    x=x.copy();n=min(len(x),int(a*SR));m=min(len(x),int(b*SR))
    if n:x[:n]*=np.sin(np.linspace(0,np.pi/2,n))**2
    if m:x[-m:]*=np.cos(np.linspace(0,np.pi/2,m))**2
    return x
def biq(kind,f,q=.707,g=0):
    A=10**(g/40);w=2*np.pi*min(f,SR*.49)/SR;c,s=np.cos(w),np.sin(w);al=s/(2*q)
    if kind=='lp':b=[(1-c)/2,1-c,(1-c)/2];a=[1+al,-2*c,1-al]
    elif kind=='hp':b=[(1+c)/2,-(1+c),(1+c)/2];a=[1+al,-2*c,1-al]
    elif kind=='bp':b=[al,0,-al];a=[1+al,-2*c,1-al]
    elif kind=='pk':b=[1+al*A,-2*c,1-al*A];a=[1+al/A,-2*c,1-al/A]
    elif kind=='ls':r=2*np.sqrt(A)*al;b=[A*((A+1)-(A-1)*c+r),2*A*((A-1)-(A+1)*c),A*((A+1)-(A-1)*c-r)];a=[(A+1)+(A-1)*c+r,-2*((A-1)+(A+1)*c),(A+1)+(A-1)*c-r]
    else:r=2*np.sqrt(A)*al;b=[A*((A+1)+(A-1)*c+r),-2*A*((A-1)+(A+1)*c),A*((A+1)+(A-1)*c-r)];a=[(A+1)-(A-1)*c+r,2*((A-1)-(A+1)*c),(A+1)-(A-1)*c-r]
    return np.array(b)/a[0],np.array(a)/a[0]
def eq(x,*bands):
    for k in bands:b,a=biq(*k);x=sg.lfilter(b,a,x)
    return x
def lp(x,f,n=1):
    for _ in range(n):x=eq(x,('lp',f))
    return x
def hp(x,f,n=1):
    for _ in range(n):x=eq(x,('hp',f))
    return x
def pitch(x,r):
    """r<1 is lower and longer, like slowing tape"""
    n=int(len(x)/r);y=np.interp(np.arange(n)*r,np.arange(len(x)),x) if r<=1 else sg.resample(x,n);return y
def pad(x,n):return np.concatenate([x,np.zeros(max(0,n-len(x)))])[:max(n,len(x))]
def mix(*parts):
    """(signal, gain dB, start seconds)"""
    n=max(int(t*SR)+len(s) for s,g,t in parts);o=np.zeros(n)
    for s,g,t in parts:i=int(t*SR);o[i:i+len(s)]+=s*db(g)
    return o
def envf(x,ms=10):n=max(1,int(ms*SR/1000));return np.sqrt(np.maximum(sg.oaconvolve(x*x,np.ones(n)/n,mode='same'),1e-14))
def curve(n,pts):
    """piecewise envelope: [(second, dB), ...]"""
    t=np.arange(n)/SR;return db(np.interp(t,[p[0] for p in pts],[p[1] for p in pts]))
def comp(x,th=-18,ratio=3,at=5,rel=80,makeup=0):
    e=envf(x,3);d=20*np.log10(e);over=np.maximum(0,d-th)*(1-1/ratio);g=np.empty_like(over);a=np.exp(-1/(at*SR/1000));r=np.exp(-1/(rel*SR/1000));
    k=32;o=over[::k];s=np.empty_like(o);v=0;a,r=a**k,r**k
    for i,u in enumerate(o):v=u+(v-u)*(a if u>v else r);s[i]=v
    g=np.interp(np.arange(len(x)),np.arange(len(o))*k,s);return x*db(makeup-g)
def sat(x,drive=1.5):return np.tanh(x*drive)/np.tanh(drive)
def limit(x,ceil=-1):
    c=db(ceil);p=np.abs(x);n=int(.004*SR);from scipy.ndimage import maximum_filter1d,uniform_filter1d
    g=np.minimum(1,c/np.maximum(maximum_filter1d(p,2*n+1),1e-9));return np.clip(x*uniform_filter1d(g,n),-c,c)
def kw(x):b,a=np.array([1.53512485958697,-2.69169618940638,1.19839281085285]),np.array([1,-1.69065929318241,.73248077421585]);x=sg.lfilter(b,a,x);return sg.lfilter([1,-2,1],[1,-1.99004745483398,.99007225036621],x)
def loud(x,win=.4):
    """loudest short stretch, LUFS (K-weighted)"""
    y=kw(x);n=min(len(y),int(win*SR));e=sg.oaconvolve(y*y,np.ones(n)/n,mode='valid') if len(y)>n else np.array([np.mean(y*y)]);return -.691+10*np.log10(max(e.max(),1e-12))
def level(x,lufs,win=.4,ceil=-1.5):x=x*db(lufs-loud(x,win));return limit(x,ceil) if np.abs(x).max()>db(ceil) else x
def onset(x,th=-34):e=20*np.log10(envf(x,3)+1e-9);i=np.argmax(e>e.max()+th);return max(0,i-int(.002*SR))
def trim(x,th=-52,lead=0,tail=.02):
    e=20*np.log10(envf(x,6)+1e-9);k=np.nonzero(e>e.max()+th)[0];return x[max(0,k[0]-int(lead*SR)):min(len(x),k[-1]+int(tail*SR))]
def cent(x):f,p=sg.welch(x,SR,nperseg=2048);return (f*p).sum()/p.sum()
def seam(x,over=.5):
    """turn a steady sound into a perfect loop: the end is blended (equal power) into the start"""
    n=int(over*SR);t=np.linspace(0,np.pi/2,n);y=x[:-n].copy();y[:n]=x[:n]*np.sin(t)+x[-n:]*np.cos(t);return y
def sheet(items,out,cols=5,w=300,h=150,top=16000,maxs=None):
    """grid of spectrograms: [(label, signal), ...]"""
    from PIL import Image,ImageDraw
    rows=(len(items)+cols-1)//cols;I=Image.new('RGB',(cols*w,rows*(h+16)),(12,12,16));d=ImageDraw.Draw(I);yy=np.linspace(0,1,h)[::-1];fr=40*(top/40)**yy
    for k,(lab,x) in enumerate(items):
        x=x[:int((maxs or 1e9)*SR)];f,t,S=sg.stft(x,SR,nperseg=1024,noverlap=1024-max(32,min(512,len(x)//w)),boundary='zeros');S=20*np.log10(np.abs(S)+1e-7);S=S-S.max();q=np.stack([np.interp(fr,f,S[:,j]) for j in np.linspace(0,S.shape[1]-1,w-4).astype(int)],1);v=np.clip((q+72)/72,0,1)
        im=np.stack([np.clip(v*2.2-.1,0,1),np.clip(v*1.9-.7,0,1),np.clip(np.where(v<.4,v*1.3,v*2-1.05),0,1)],-1);cx,cy=(k%cols)*w,(k//cols)*(h+16);I.paste(Image.fromarray((im*255).astype('u1')),(cx,cy+15))
        d.text((cx+3,cy+2),f'{lab[:30]} {len(x)/SR:.2f}s {loud(x):.0f}LU {cent(x)/1000:.1f}k',fill=(255,225,170))
    I.save(out)
