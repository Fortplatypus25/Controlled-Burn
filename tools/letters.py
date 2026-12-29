"""Tiling fire that fills the letters and icons of the interface: burning (letterfire) and charred (letterchar)."""
import os,numpy as np
from scipy.ndimage import gaussian_filter as gf, map_coordinates as mc
from PIL import Image
OUT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/game/assets/';N=384;yy,xx=np.mgrid[0:N,0:N].astype(float)
def n(s,seed):a=gf(np.random.default_rng(seed).standard_normal((N,N)),s,mode='wrap');return (a-a.mean())/a.std()
f=n((26,7),1)*.75+n((11,4),2)*.45;f=mc(f,[yy+n(14,3)*10,xx+n(14,4)*9],mode='grid-wrap',order=1);f=(f-f.mean())/f.std();h=np.clip(.5+f*.26,0,1);stops=[0,.12,.32,.6,.85,1]
def ramp(c,name):c=np.array(c,float);o=np.dstack([np.interp(h,stops,c[:,i]) for i in range(3)]);Image.fromarray(o.clip(0,255).astype('uint8')).save(f'{OUT}{name}.webp',quality=84,method=6)
ramp([[176,52,14],[226,84,24],[255,132,44],[255,184,92],[255,224,160],[255,246,214]],'letterfire');ramp([[14,7,4],[20,10,5],[30,14,7],[46,18,8],[122,34,6],[176,52,8]],'letterchar')
