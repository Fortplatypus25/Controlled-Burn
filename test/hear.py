"""Looks at a recording made by sound.cjs: loudness over time, peaks, and a spectrogram with every sound that was started.
usage: hear.py scene [from to]"""
import sys,json,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'../tools/audio'))
from dsp import *
from PIL import Image,ImageDraw
import wave
S=os.path.join(os.environ.get('OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'),'');sc=sys.argv[1];w=wave.open(S+f'snd_{sc}.wav');x=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2).T/32768;fs=w.getframerate();J=json.load(open(S+f'snd_{sc}.json'));T=x.shape[1]/fs;a,b=(float(sys.argv[2]),float(sys.argv[3])) if len(sys.argv)>3 else (0,T)
def kw(y): # K-weighting
    y=sg.sosfilt(sg.butter(2,60/(fs/2),'high',output='sos'),y);h=sg.sosfilt(sg.butter(1,1500/(fs/2),'high',output='sos'),y);return y+h*.58
k=np.stack([kw(c) for c in x]);p=(k**2).sum(0);c=np.r_[0,np.cumsum(p)]
def lu(t0,t1):i,j=int(max(0,t0)*fs),int(min(T,t1)*fs);return -.691+10*np.log10((c[j]-c[i])/max(1,j-i)+1e-12)
win=[lu(t,t+.4) for t in np.arange(0,T-.4,.1)];st=[lu(t,t+3) for t in np.arange(0,max(.1,T-3),.5)];g=[v for v in win if v>-70];rel=10*np.log10(np.mean([10**(v/10) for v in g]))-10;I=10*np.log10(np.mean([10**(v/10) for v in g if v>rel]))
print(f"{sc}: {T:.1f}s  integrated {I:.1f} LUFS, loudest 0.4s {max(win):.1f}, quietest {min(win):.1f}, loudest 3s {max(st):.1f}, peak {20*np.log10(np.abs(x).max()):.2f} dBFS, samples at full scale {int((np.abs(x)>.9995).sum())}, left/right likeness {np.corrcoef(x)[0,1]:.2f}, DC {x.mean():.5f}")
if J.get('met'):
    E=np.array(J['met']).T
    for n,e in zip(J['bus'],E):
        m4=np.convolve(e,np.ones(4)/4,'valid');L=-.691+10*np.log10(m4+1e-9);act=L[L>-55];print(f"  part {n:6s} mean {-.691+10*np.log10(e.mean()+1e-9):6.1f}  typical {np.median(act) if len(act) else -99:6.1f}  loudest 0.4s {L.max():6.1f}  on {100*len(act)/len(L):3.0f}%")
m=J['marks'];m=[q for q in m if a<=q[0]<=b]
for i,(t,n) in enumerate(m):
    e=m[i+1][0] if i+1<len(m) else min(b,T);
    if e-t<.05:continue
    names={}
    for l in J['log']:
        if t-.02<=l[0]<e:names[l[2]]=names.get(l[2],0)+1
    print(f"  {t:6.2f} {n:22s} max {max(lu(u,u+.2) for u in np.arange(t,max(t+.05,min(e,T)-.2),.05)):6.1f}  ",' '.join(f'{k}×{v}' if v>1 else k for k,v in names.items()))
# tonal balance: level of each octave, whole recording
F=np.fft.rfft(x*np.hanning(x.shape[1]));P=(np.abs(F)**2).sum(0);fq=np.fft.rfftfreq(x.shape[1],1/fs);o=[31.5*2**i for i in range(10)];Lo=[10*np.log10(P[(fq>=v/2**.5)&(fq<v*2**.5)].sum()+1e-9) for v in o];mx=max(Lo);print('  octaves',' '.join(f'{v:.0f}:{l-mx:.0f}' for v,l in zip(o,Lo)))
# picture
N=2048;hop=max(1,int((b-a)*fs/1500));s=x.mean(0)[int(a*fs):int(b*fs)];s=np.pad(s,(N//2,N//2));fr=np.lib.stride_tricks.sliding_window_view(s,N)[::hop]*np.hanning(N);X=20*np.log10(np.abs(np.fft.rfft(fr))/N*4+1e-7);f=np.fft.rfftfreq(N,1/fs);H=300;yy=np.geomspace(40,18000,H);Z=np.stack([X[:,min(len(f)-1,int(v/f[1]))] for v in yy[::-1]]);Z=np.clip((Z+105)/85,0,1);cm=np.stack([np.clip(Z*3,0,1),np.clip(Z*3-1,0,1),np.clip(Z*3-2,0,1)],-1);im=Image.fromarray((cm*255).astype('u1'));W_=im.width;C=Image.new('RGB',(W_,H+190),(14,14,18));C.paste(im,(0,120));d=ImageDraw.Draw(C);px=lambda t:(t-a)/(b-a)*W_
for i,(t,n) in enumerate(m):d.line([(px(t),0),(px(t),H+190)],fill=(70,90,130));d.text((px(t)+2,(i%2)*11),n,fill=(150,200,255))
lane=[0]*8
for l in J['log']:
    if not a<=l[1]<=b:continue
    X0=px(l[1]);q=next((i for i in range(8) if lane[i]<X0),7);d.text((X0,24+q*12),l[2],fill=(255,190,110) if l[4]>-20 else (150,130,110));lane[q]=X0+6*len(l[2])+3
pts=[(px(t),H+190-1-max(0,(lu(t,t+.1)+60))*70/58) for t in np.arange(a,b-.1,(b-a)/750)];d.line(pts,fill=(120,255,160));[d.text((2,H+190-1-(v+60)*70/58-6),str(v),fill=(110,110,110)) for v in (-40,-20,-10)];C.save(S+f'snd_{sc}.png')
if sc=='places':
    print('  place                 left/right (dB)  loudness  brightness (Hz)  ear delay (ms)')
    for i,(t,n) in enumerate(J['marks'][:-1]):
        s=x[:,int((t+.0)*fs):int((t+.55)*fs)];s=sg.sosfilt(sg.butter(2,250/(fs/2),'high',output='sos'),s);e=(s**2).sum(1);X=np.abs(np.fft.rfft(s.sum(0)))**2;fq=np.fft.rfftfreq(s.shape[1],1/fs);cc=np.fft.irfft(np.fft.rfft(s[0],2*s.shape[1])*np.conj(np.fft.rfft(s[1],2*s.shape[1])));k=int(np.argmax(np.r_[cc[-60:],cc[:60]]))-60;print(f"  {n:22s} {10*np.log10(e[0]/e[1]):8.1f} {10*np.log10(e.sum()/s.shape[1]+1e-12):12.1f} {(X*fq).sum()/X.sum():12.0f} {k/fs*1000:14.2f}")
