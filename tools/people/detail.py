"""Fine surface of skin, cloth, leather, straw, metal ... : 12 tiles of 4 cm, 512 pixels each -> game/assets/people/detail.webp
r, g: normal   b: cavity (darkens or lightens the colour, .5 = no change)   a: roughness (.5 = no change)"""
import os,sys,math
import numpy as np
from PIL import Image
N=512;rng=np.random.default_rng(5);y,x=np.mgrid[0:N,0:N].astype('f4');U=(x+.5)/N;V=(y+.5)/N
fx=np.fft.fftfreq(N)[None]*N;fy=np.fft.fftfreq(N)[:,None]*N
def noise(f0,f1=None,ax=1.,rot=0.):
    """tileable noise with waves per tile between f0 and f1; ax stretches it into fibres"""
    f1=f1 or f0*2;c,s=math.cos(rot),math.sin(rot);a=fx*c+fy*s;b=(-fx*s+fy*c)*ax;r=np.hypot(a,b);w=np.exp(-((np.log(np.maximum(r,1e-3))-math.log(math.sqrt(f0*f1)))/max(.35,math.log(f1/f0)/2))**2);n=np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N,N)))*w));return (n/n.std()).astype('f4')
def cells(k,jit=.9):
    """distance to the nearest and second nearest point of a jittered k x k grid"""
    p=np.stack(np.meshgrid(np.arange(k),np.arange(k),indexing='ij'),-1)+.5+(rng.random((k,k,2))-.5)*jit;gy,gx=(V*k),(U*k);iy,ix=np.floor(gy).astype(int),np.floor(gx).astype(int);d1=np.full((N,N),9.,'f4');d2=d1.copy()
    for a in(-1,0,1):
        for b in(-1,0,1):
            q=p[(iy+a)%k,(ix+b)%k];d=np.hypot(q[...,0]+np.floor((iy+a)/k)*k-gy,q[...,1]+np.floor((ix+b)/k)*k-gx);d2=np.where(d<d1,d1,np.minimum(d2,d));d1=np.minimum(d1,d)
    return d1,d2
ss=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
def weave(nu,nv,pat,soft=.9,wob=.25,fuzz=.15):
    """warp nu threads, weft nv threads; pat(i,j) true where the warp lies on top. returns height, warp-on-top"""
    wx=noise(4,10)*wob/nu*.35;wy=noise(4,10)*wob/nv*.35;a=(U+wx)*nu;b=(V+wy)*nv;i,j=np.floor(a).astype(int)%nu,np.floor(b).astype(int)%nv;fu,fv=a%1-.5,b%1-.5;top=pat(i,j).astype('f4')
    # a thread is round across and bends down where it goes under
    pw=lambda i,j:pat(i%nu,j%nv).astype('f4');up=np.where(fv>0,pw(i,j+1),pw(i,j-1));lr=np.where(fu>0,pw(i+1,j),pw(i-1,j));k=np.abs(fv)*2;warp=np.sqrt(np.maximum(0,1-(fu*2*soft)**2))*.6+(top*(1-k*k*.5)+up*k*k*.5)*.55;k=np.abs(fu)*2;weft=np.sqrt(np.maximum(0,1-(fv*2*soft)**2))*.6+((1-top)*(1-k*k*.5)+(1-lr)*k*k*.5)*.55
    vw=rng.random(nu)[i]*.12;vf=rng.random(nv)[j]*.12;h=np.maximum(warp+vw,weft+vf);t=(warp+vw>weft+vf).astype('f4');h=h+noise(60,160,6,0)*fuzz*.12*t+noise(60,160,6,math.pi/2)*fuzz*.12*(1-t);return h,t
def out(h,k,cav,rough):
    """h in thread heights, k slope"""
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k;n=np.stack([-dx,-dy,np.ones_like(h)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True);return np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,np.clip(cav,0,1),np.clip(rough,0,1)],-1)
def norm(h):h=h-h.mean();return h/(np.abs(h).max()+1e-6)
T=[]
# 1 skin: pores and the fine net of lines between them
d1,d2=cells(44);e1,e2=cells(30);net=ss(.0,.22,d2-d1);net2=ss(.0,.16,e2-e1);pore=ss(.24,.02,d1)*(rng.random((44,44))[(V*44).astype(int)%44,(U*44).astype(int)%44]>.45);h=net*.55+net2*.45-pore*.9+noise(8,20)*.12;T.append(out(h,.75,.5+norm(h)*.13,.5+(1-net)*.10+pore*.12+noise(10,30)*.03))
# 2 jersey: rows of little v
cu=(U+noise(3,8)*.0012)*42;cv=(V+noise(3,8)*.0014)*52;f=cu%1;sl=np.abs(f-.5);a=(cv+sl*1.15)%1;h=np.sqrt(np.maximum(0,1-((sl-.25)/.25)**2))*.7+np.sin(a*math.pi)*.5+noise(70,170)*.07;T.append(out(h,1.0,.5+norm(h)*.16,.5+noise(20,60)*.03))
# 3 denim: warp of blue over white weft, three over one
h,t=weave(76,56,lambda i,j:(i+j)%3!=0,.92,.5);sl=noise(3,40,10,0)*.5;T.append(out(h,1.15,.44+norm(h)*.16+(1-t)*.34+sl*.05,.5+norm(h)*.06))
# 4 flannel: soft two by two with a nap
h,t=weave(60,60,lambda i,j:((i+j)%4)<2,.8,.6,.8);nap=noise(30,120,3,.8);h=h*.55+nap*.12;T.append(out(h,.9,.5+norm(h)*.12+nap*.02,.54+nap*.02))
# 5 canvas and twill: tight, fine
h,t=weave(96,64,lambda i,j:(i+2*j)%3!=0,.95,.4);T.append(out(h,1.0,.5+norm(h)*.13,.5+norm(h)*.04))
# 6 tweed: thick yarn in herringbone with knots
pat=lambda i,j:(np.where((i//8)%2==0,i+j,i-j)%4)<2
h,t=weave(48,44,pat,.8,1.0,1.);nub=ss(1.7,2.6,noise(14,30));h=h*.8+nub*.5+noise(40,120)*.1;T.append(out(h,1.0,.5+norm(h)*.14+noise(12,40)*.045+nub*.12,.55+noise(20,60)*.02))
# 7 leather: grain cells with creases
d1,d2=cells(26,1.);e1,e2=cells(58,1.);g=ss(.0,.28,d2-d1)*.7+ss(0,.3,e2-e1)*.3;cr=np.abs(noise(3,8));cr=ss(.10,.0,cr)*.5;h=g-cr+noise(8,20)*.08;T.append(out(h,1.1,.5+norm(h)*.12,.5+(1-g)*.12+noise(4,14)*.05))
# 8 felt: matted hair
h=sum(noise(24,90,7,r) for r in(.2,1.1,2.0,2.8))*.25+noise(6,16)*.2;T.append(out(h,.35,.5+h*.05,.55+h*.02))
# 9 straw: flat plait
h,t=weave(18,18,lambda i,j:(i+j)%2==0,.72,.5,.3);fib=noise(50,150,14,0)*t+noise(50,150,14,math.pi/2)*(1-t);h=h+fib*.05;T.append(out(h,1.3,.5+norm(h)*.20+fib*.04+(rng.random((18,18))[(V*18).astype(int)%18,(U*18).astype(int)%18]-.5)*.12,.5+fib*.03))
# 10 rubber: dull grain
h=noise(40,120)*.3+noise(6,18)*.2;T.append(out(h,.30,.5+noise(4,20)*.035,.5+noise(8,40)*.05))
# 11 metal: brushed, scratched
sc=np.maximum(0,noise(20,200,40,.3)-2.1)+np.maximum(0,noise(20,200,40,1.9)-2.3);h=noise(60,220,30,0)*.25-sc*.8;T.append(out(h,.28,.5-sc*.10+noise(3,10)*.03,.5+noise(3,12)*.06+sc*.12+noise(60,200,30,0)*.03))
# 12 mesh: honeycomb of thread
k=16;a,b=U*k,V*k*7/8*8/7;row=np.floor(b);a2=a+(row%2)*.5;du=(a2%1-.5);dv=(b%1-.5);r=np.maximum(np.abs(du)*1.0+np.abs(dv)*.55,np.abs(dv)*1.05);hole=ss(.40,.30,r);h=(1-hole)*(1+noise(60,160)*.08);T.append(out(h,1.6,.5-hole*.48+norm(h)*.02,.5+hole*.2))
A=np.concatenate(T,0);im=Image.fromarray((np.clip(A,0,1)*255+.5).astype('u1'),'RGBA');o=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../game/assets/people/detail.webp');im.save(o,quality=78,alpha_quality=70,exact=True,method=5);print(im.size,os.path.getsize(o)>>10,'KB')
if len(sys.argv)>1:
    s=np.concatenate([np.concatenate([np.concatenate([T[r*6+c][:256,:256,:3],np.repeat(T[r*6+c][:256,:256,2:3],3,2)],0) for c in range(6)],1) for r in(0,1)],0);Image.fromarray((np.clip(s,0,1)*255).astype('u1')).save(sys.argv[1])
