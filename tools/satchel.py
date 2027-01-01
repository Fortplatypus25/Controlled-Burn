"""The leather of the satchel panel: scanned leather lit from the upper left, a stitched seam, worn spots, burnt edges (RGBA webp). usage: python3 satchel.py <folder with the leather scan>"""
import os,sys,numpy as np
from scipy.ndimage import gaussian_filter as gf, distance_transform_edt as edt, map_coordinates
from PIL import Image
SRC=sys.argv[1]; OUT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/game/assets/ui/'
def g(h,w,s,seed):
    n=gf(np.random.default_rng(seed).standard_normal((h,w)).astype('f4'),s,mode='wrap');return (n-n.mean())/n.std()
S=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def tex(k,w,h,z):
    a=np.asarray(Image.open(f'{SRC}/fabric_leather_01_{k}.jpg').convert('RGB'),'f4')/255; n=int(1024*z); a=np.asarray(Image.fromarray((a*255).astype('u1')).resize((n,n),Image.LANCZOS),'f4')/255
    return np.tile(a,(h//n+1,w//n+1,1))[:h,:w]
def leather(name,w,h,seed,edge,seam,q=84,dark=1.):
    yy,xx=np.mgrid[0:h,0:w].astype('f4');d=np.minimum(np.minimum(xx,w-1-xx),np.minimum(yy,h-1-yy))
    n=g(h,w,34,seed)*.5+g(h,w,13,seed+1)*.3+g(h,w,4,seed+2)*.12;ins=edt(d-edge*(.7+.4*n)>0).astype('f4');a=S(0,2.2,ins)
    # height: soft folds, the padded rim, the groove of the seam and its stitches, a few scratches
    H=g(h,w,120,seed+3)*2.4+g(h,w,34,seed+4)*.5; q0=d-seam; H+=5*np.exp(-((q0-9)/9)**2)-4.2*np.exp(-(q0/2.4)**2)
    along=np.where((np.minimum(xx,w-1-xx)<np.minimum(yy,h-1-yy)),yy,xx);ph=(along%15)/15;st=np.exp(-(q0/1.7)**2)*S(.10,.2,ph)*S(.92,.80,ph);H+=st*7.5
    r=np.random.default_rng(seed+9)
    for i in range(int(w*h/26000)):
        x,y,t,l=r.uniform(0,w),r.uniform(0,h),r.normal(.7,.5),r.uniform(14,90);c,s=np.cos(t),np.sin(t);u=(xx-x)*c+(yy-y)*s;v=-(xx-x)*s+(yy-y)*c+u*u*r.normal(0,.0012);H-=np.exp(-(v/1.1)**2)*S(l,l*.7,np.abs(u))*r.uniform(.5,1.6)
    N=tex('nor_gl',w,h,.62)*2-1;gy,gx=np.gradient(H);nx,ny=N[...,0]*.9-gx*.32,N[...,1]*.9+gy*.32;nz=np.ones_like(nx);l=np.sqrt(nx*nx+ny*ny+1);nx,ny,nz=nx/l,ny/l,nz/l
    L=np.array([-.42,.62,.66]);L/=np.linalg.norm(L);dif=np.clip(nx*L[0]+ny*L[1]+nz*L[2],0,1);hv=L+np.array([0,0,1]);hv/=np.linalg.norm(hv);ro=tex('rough',w,h,.62)[...,0];sp=np.clip(nx*hv[0]+ny*hv[1]+nz*hv[2],0,1)**(26*(1.35-ro))
    base=tex('diff',w,h,.62);lum=base.mean(2,keepdims=True);wear=S(.4,1.9,g(h,w,60,seed+5)*.7+g(h,w,7,seed+6)*.5+3*np.exp(-((q0-9)/7)**2)-.6)
    col=np.array([.235,.112,.062])*(.55+.9*lum/lum.mean())*(1-wear[...,None]*.0)+np.array([.17,.105,.06])*wear[...,None]*.55
    lite=(.34+.95*dif)[...,None]*(1-.28*S(.2,1.,np.hypot((xx/w-.42)*1.0,(yy/h-.35)*.9))[...,None]);c=col*lite*dark+sp[...,None]*np.array([1,.86,.7])*.085*(1-ro)[...,None]*1.7
    c=c*(1-st[...,None]*.9)+np.array([.62,.47,.29])*(.45+.7*dif)[...,None]*st[...,None]*.9
    t=ins+n*6;c2=S(edge*1.25,edge*.25,t);c=c*(1-c2[...,None])+np.array([.028,.02,.017])*(1+.3*g(h,w,1.6,seed+8))[...,None]*c2[...,None];em=np.exp(-((ins-3)/2.4)**2)*S(-.2,1.2,g(h,w,9,seed+11));c=c+em[...,None]*np.array([1.,.30,.05])*.95
    Image.fromarray((np.dstack([np.clip(c,0,1)**(1/1.12),a])*255).astype('uint8')).save(OUT+name+'.webp',quality=q,method=6);print(name,w,h,os.path.getsize(OUT+name+'.webp'))
leather('leather',760,1240,5,26,46)
