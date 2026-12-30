"""Where the recordings live and how to cut them. S('camp1') loads a whole clip, C('camp1',1.2,.8) cuts .8 s from 1.2 s."""
import os,glob,functools,numpy as np
from dsp import *
ROOT=os.path.normpath(os.path.dirname(os.path.abspath(__file__))+'/../../sources/recordings')
@functools.lru_cache(None)
def find(n):
    if '/' in n:
        for e in ('','.wav','.mp3','.flac','.ogg'):
            if os.path.isfile(f'{ROOT}/{n}{e}'):return f'{ROOT}/{n}{e}'
    for pat in (f'esc50/{n}-*.wav',f'esc50/{n}-*.flac',f'esc50/{n}.wav',f'esc50/{n}.flac',f'sonic-pi/{n}.flac',f'blanket/{n}.ogg',f'game-sound-effects/*/{n}.mp3',f'short-video-sfx/{n}.*',f'short-video-sfx/**/{n}*'):
        g=sorted(glob.glob(f'{ROOT}/{pat}',recursive=True))
        if g:return g[0]
    raise FileNotFoundError(n)
@functools.lru_cache(400)
def raw(n):x=load(find(n));x=x-np.mean(x);x.setflags(write=False);return x
USED=set()
def S(n):USED.add(find(n));return raw(n).copy()
def C(n,t,d,a=.003,b=.02):x=S(n);i=int(t*SR);return fade(x[i:i+int(d*SR)],a,b)
def hits(x,th=9,gap=.12,floor=-45):
    """start times of separate sounds: where the level jumps well above what came just before"""
    e=20*np.log10(envf(x,4)+1e-9);k=int(.005*SR);e=e[::k];top=e.max();out=[];last=-9
    for i in range(1,len(e)):
        b=e[max(0,i-12):i-1].mean() if i>2 else -120;t=i*.005
        if e[i]>top+floor and e[i]-b>th and t-last>gap:out.append(round(max(0,t-.005),3));last=t
        elif e[i]-b>th:last=max(last,t-gap*.5)
    return out
