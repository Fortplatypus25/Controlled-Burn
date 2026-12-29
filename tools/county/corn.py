# a cob of sweet corn, shaded kernel by kernel (picture for the seed billboard)
import numpy as np, sys
from PIL import Image, ImageFilter
rng=np.random.default_rng(3); W,H=520,900; S=2; w,h=W*S,H*S; y,x=np.mgrid[0:h,0:w].astype(float); X=(x/w-.5)*2.6; Y=1-y/h*1.0
v=np.clip((y/h-.05)/.80,0,1); R=.62*np.sqrt(np.clip(1-((.62-v)/.622)**2*(v<.62)-((v-.62)/.62)**2*.30*(v>=.62),0,1)); cob=(np.abs(X)<R)&(y/h>.05)&(y/h<.86)
u=np.where(cob,X/np.maximum(R,1e-3),0); th=np.arcsin(np.clip(u,-1,1)); rows=16; a=th/np.pi*rows; i=np.floor(a); fa=a-i-.5; b=v*34+((i%2)*.5)+.25*np.cos(th); j=np.floor(b); fb=b-j-.5
q=1-((np.abs(fa)*2.02)**3+(np.abs(fb)*2.02)**3); bump=np.clip(q,0,1)**.5; nx=np.sin(th)*.92+fa*1.0*bump; ny=-fb*1.05; nz=np.cos(th)*.9+.25; n=np.sqrt(nx*nx+ny*ny+nz*nz); L=np.array([-.45,.55,.70]); d=np.clip((nx*L[0]+(-ny)*-L[1]*-1*-1+nz*L[2])/n,0,1); hv=np.clip((nx*-.24+ny*.30+nz*.92)/n,0,1)**60
rnd=np.sin(i*127.1+j*311.7)*43758.5; rnd=rnd-np.floor(rnd); col=np.stack([.98-.05*rnd,.74-.12*rnd,.16+.10*rnd],-1); c=col*(.26+.86*d)[...,None]*(.42+.58*bump)[...,None]+hv[...,None]*.55
im=np.zeros((h,w,4)); im[cob,:3]=c[cob]; im[cob,3]=1
def leaf(x0,y0,x1,y1,x2,y2,wid,shade,side):
    t=np.linspace(0,1,260); px=(1-t)**2*x0+2*t*(1-t)*x1+t*t*x2; py=(1-t)**2*y0+2*t*(1-t)*y1+t*t*y2; best=np.full((h//4,w//4),9.); bt=np.zeros_like(best); yy,xx=np.mgrid[0:h//4,0:w//4]; xx=xx*4/w; yy=yy*4/h*(H/W)
    s=np.zeros_like(best)
    for k in range(260):
        k2=min(259,k+1); k1=max(0,k-1); tx,ty=px[k2]-px[k1],(py[k2]-py[k1])*(H/W); m=np.hypot(tx,ty); dd=np.hypot(xx-px[k],yy-py[k]*(H/W)); u=dd<best; best[u]=dd[u]; bt[u]=t[k]; s[u]=((xx-px[k])*ty/m-(yy-py[k]*(H/W))*tx/m)[u]
    ww=wid*np.sin(np.pi*np.clip(bt*.86+.14,0,1))**.75+.004; m=np.asarray(Image.fromarray((np.clip((ww-best)*400,0,1)*255).astype(np.uint8)).resize((w,h),Image.BICUBIC))/255.; q=np.asarray(Image.fromarray((s/ww).astype(np.float32)).resize((w,h),Image.BICUBIC)); tt=np.asarray(Image.fromarray(bt.astype(np.float32)).resize((w,h),Image.BICUBIC))
    rib=.5+.5*np.sin(q*26+tt*3); l=(.40+.36*np.clip(.5-q*side*.62,0,1.2)+.10*rib)*shade*(1-.25*np.exp(-(q*7)**2)*-1); g=np.stack([.44*l*1.25,.66*l*1.25,.17*l*1.2],-1); g=g*(1+.10*np.sin(tt*40+q*6)[...,None]*.4)
    A=m[...,None]; im[...,:3]=im[...,:3]*(1-A)+g*A; im[...,3]=np.maximum(im[...,3],m)
leaf(.50,.985,.06,.86,.13,.30,.115,.80,1); leaf(.50,.985,.94,.86,.89,.26,.115,1.05,-1); leaf(.50,.99,.22,.88,.33,.50,.105,1.18,1); leaf(.50,.99,.80,.90,.70,.55,.10,.92,-1); leaf(.5,.985,.52,.86,.50,.66,.085,1.0,1)
o=Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)).resize((W,H),Image.LANCZOS); o.save(sys.argv[1])
