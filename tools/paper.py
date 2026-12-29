"""Burnt paper panels for the interface (RGBA webp)."""
import os,numpy as np
from scipy.ndimage import gaussian_filter as gf, distance_transform_edt as edt
from PIL import Image
def g(h,w,s,seed):
    n=gf(np.random.default_rng(seed).standard_normal((h,w)).astype('f4'),s,mode='wrap');return (n-n.mean())/n.std()
S=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def sheet(name,w,h,seed,edge,q=86,holes=0):
    yy,xx=np.mgrid[0:h,0:w].astype('f4');d=np.minimum(np.minimum(xx,w-1-xx),np.minimum(yy,h-1-yy))
    n=g(h,w,38,seed)*.55+g(h,w,14,seed+1)*.3+g(h,w,4,seed+2)*.14;f=d-edge*(.75+.42*n)
    for i in range(holes):
        r=np.random.default_rng(seed+50+i);f=np.minimum(f,np.hypot(xx-r.uniform(.1,.9)*w,yy-r.choice([r.uniform(.04,.12),r.uniform(.88,.96)])*h)-r.uniform(8,22)*(1+.4*n))
    ins=edt(f>0).astype('f4');a=S(0,2.2,ins)
    fib=g(h,w,(.6,7),seed+5)*.5+g(h,w,(7,.6),seed+6)*.5;big=g(h,w,90,seed+7);sp=S(2.6,3.4,g(h,w,1.4,seed+8))
    base=np.array([.80,.715,.575])*(1+.035*fib+.05*big)[...,None];base*=(1-.35*sp)[...,None]
    crease=np.exp(-((xx-w*.52+g(h,w,60,seed+9)*4)/2.2)**2)*.12+np.exp(-((yy-h*.47)/2.)**2)*.10;base*=(1-crease)[...,None]
    t=ins+n*7;c1=S(edge*2.4,edge*.7,t);c2=S(edge*.95,edge*.2,t)
    c=base*(1-c1[...,None]*np.array([.38,.58,.78]));c=c*(1-c2[...,None])+np.array([.035,.026,.022])*(1+.5*fib[...,None]*.3)*c2[...,None]
    em=np.exp(-((ins-3.2)/2.6)**2)*S(.0,1.1,g(h,w,9,seed+11));c=c+em[...,None]*np.array([1.,.30,.05])
    Image.fromarray((np.dstack([np.clip(c,0,1),a])*255).astype('uint8')).save(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+f'/game/assets/{name}.webp',quality=q,method=6)
sheet('paper',1100,1100,3,34,82,5);sheet('scrap',760,150,21,15,84)
