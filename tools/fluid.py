"""3D combustion simulation -> 8x8 flipbook. R=heat, G=opacity, B=smoke lighting.
usage: fluid.py burst|flame|smoke"""
import numpy as np, scipy.fft as F, sys, os
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
from PIL import Image
mode=sys.argv[1]; rng=np.random.default_rng({'burst':4,'flame':9,'smoke':21}[mode])
NX,NY,NZ=(112,144,88) if mode=='flame' else (120,120,96)
f=np.float32
X,Y,Z=np.meshgrid(*[np.arange(n,dtype=f) for n in(NX,NY,NZ)],indexing='ij')
kx,ky,kz=np.meshgrid(F.fftfreq(NX),F.fftfreq(NY),F.rfftfreq(NZ),indexing='ij')
kx,ky,kz=[k.astype(f)*2*np.pi for k in(kx,ky,kz)];k2=kx**2+ky**2+kz**2;k2[0,0,0]=1
def noise(s,seed):
    n=gaussian_filter(np.random.default_rng(seed).standard_normal((NX,NY,NZ)).astype(f),s,mode='wrap');return n/n.std()
def project(u,v,w,div=None):
    U,V,W=[F.rfftn(a,workers=1) for a in(u,v,w)]
    d=1j*(kx*U+ky*V+kz*W)
    if div is not None:d-=F.rfftn(div,workers=1)
    p=-d/k2
    return [F.irfftn(A-1j*k*p,s=(NX,NY,NZ),workers=1).astype(f) for A,k in((U,kx),(V,ky),(W,kz))]
def adv(q,u,v,w,dt,mode='constant'):
    return map_coordinates(q,[X-dt*u,Y-dt*v,Z-dt*w],order=1,mode=mode)
def confine(u,v,w,e):
    g=lambda a,i:(np.roll(a,-1,i)-np.roll(a,1,i))*.5
    a,b,c=g(w,1)-g(v,2),g(u,2)-g(w,0),g(v,0)-g(u,1)
    m=np.sqrt(a*a+b*b+c*c);nx,ny,nz=g(m,0),g(m,1),g(m,2);l=np.sqrt(nx*nx+ny*ny+nz*nz)+1e-4
    nx/=l;ny/=l;nz/=l
    return e*(ny*c-nz*b),e*(nz*a-nx*c),e*(nx*b-ny*a)
u=v=w=np.zeros((NX,NY,NZ),f);T=np.zeros_like(u);S=np.zeros_like(u)
cx,cz=NX/2,NZ/2
n1=noise(3,1)+.6*noise(1.4,2)
if mode!='flame':
    cy=NY*.42;R=np.sqrt((X-cx)**2+(Y-cy)**2+(Z-cz)**2)
    r0=17 if mode=='burst' else 20
    m=np.clip((r0+n1*3.5-R)/3,0,1);T=m*(1.7 if mode=='burst' else .35);S=m*(.25 if mode=='burst' else 1.1)
    k=np.exp(-(R/(r0*1.2))**2)*(3.4 if mode=='burst' else 1.2)*(1+.35*noise(4,3))
    u=(X-cx)/r0*k;v=(Y-cy)/r0*k;w=(Z-cz)/r0*k
    u,v,w=u+noise(5,5)*.5*m,v+noise(5,6)*.5*m,w+noise(5,7)*.5*m
frames=[];sub={'burst':2,'flame':2,'smoke':3}[mode];warm=100 if mode=='flame' else 0
total=64+(16 if mode=='flame' else 0)
def render():
    # light from upper-left front through smoke
    s=gaussian_filter(S,.6)
    od=np.cumsum(s[:,::-1],1)[:,::-1]*(.055 if mode=='burst' else .10)
    od2=np.cumsum(s,0)*(.045 if mode=='burst' else .09)
    light=.62*np.exp(-od)+.38*np.exp(-od2)
    a=1-np.exp(-s*(.16 if mode!='flame' else .10))
    hot=np.clip(T,0,3);em=(hot**2.0)*.085
    tr=np.cumprod(1-a[:,:,::-1],2);tr=np.concatenate([np.ones_like(tr[:,:,:1]),tr[:,:,:-1]],2)
    a_,l_,e_=a[:,:,::-1],light[:,:,::-1],em[:,:,::-1]
    A=(tr*a_).sum(2);L=(tr*a_*l_).sum(2)/np.maximum(A,1e-3);E=(tr*e_).sum(2)
    return np.stack([E,A,L],0)
for i in range(warm+total*sub):
    dt=1.
    if mode=='flame':
        r=np.sqrt((X-cx)**2+(Z-cz)**2)
        t=i*.35;fl=1+.35*np.sin(X*.33+t)+.35*np.sin(Z*.41-t*1.3)+.3*np.sin(X*.7+Z*.6+t*2.1)
        src=np.clip((15*fl-r+4*n1*np.sin(t+X*.2))/5,0,1)*np.exp(-((Y-12)/4.)**2);u=u+src*.10*np.sin(t*1.7+Y*.2+Z*.15);w=w+src*.10*np.cos(t*1.3+X*.17)
        T=np.maximum(T,src*1.45);S=np.maximum(S,src*.12)
    div=None
    if mode=='burst' and i<10: div=np.clip(T,0,1)*.06*(1-i/10)
    cu,cv,cw=confine(u,v,w,{'burst':.5,'flame':.62,'smoke':.5}[mode])
    b={'burst':.06,'flame':.085,'smoke':.16}[mode]
    u=u+cu;v=v+cv+b*T-.004*S;w=w+cw
    u,v,w=project(u,v,w,div)
    u,v,w=[adv(a,u,v,w,dt,'grid-wrap')*.992 for a in(u,v,w)] if True else 0
    T0=T;T=adv(T,u,v,w,dt);S=adv(S,u,v,w,dt)
    cool={'burst':.0085,'flame':.0105,'smoke':.01}[mode]
    burn=np.clip(T,0,3);T=np.maximum(0,T-cool*(.45+burn**1.5))
    S=S+np.where((T<.75)&(T>.02),.028 if mode=='burst' else (.002 if mode=='flame' else 0),0)
    S*={'burst':.986,'flame':.95,'smoke':.989}[mode]
    if mode=='flame':
        top=np.clip((NY-Y)/22,0,1);T*=top;S*=top;v*=np.clip((NY-Y)/10,0,1)
    if i>=warm and (i-warm)%sub==0: frames.append(render())
    if i%20==0:print(mode,i,T.max(),S.max(),np.abs(v).max(),flush=True)
fr=np.stack(frames)  # n,3,NX,NY
if mode=='flame':     # crossfade the tail into the head for a seamless loop
    for j in range(16):
        a=(j+.5)/16;fr[j]=fr[64+j]*(1-a)+fr[j]*a
    fr=fr[:64]
C=256;atlas=np.zeros((2048,2048,3),f)
eN=np.percentile(fr[:,0],99.7);print('norm',eN,fr[:,1].max())
yy,xx=np.mgrid[0:C,0:C]/(C-1.)*2-1;edge=np.clip((1-np.maximum(abs(xx),abs(yy)))/.12,0,1);edge=edge*edge*(3-2*edge)
for j in range(64):
    im=[]
    for c in range(3):
        a=fr[j,c].T[::-1]
        n=max(a.shape);P=np.zeros((n,n),f)if c<2 else np.full((n,n),.5,f);oy,ox=(n-a.shape[0]),(n-a.shape[1])//2;P[oy//2 if mode!='flame' else oy:,ox:ox+a.shape[1]][:a.shape[0]]=a
        im.append(zoom(P,C/n,order=3))
    E,A,L=im
    fd=np.clip((63-j)/12,0,1) if mode!='flame' else 1
    E=np.clip(E/eN,0,1)**.6*edge*fd;A=np.clip(A,0,1)*edge*fd;L=np.clip(L,0,1)
    y,x=divmod(j,8);atlas[y*C:y*C+C,x*C:x*C+C]=np.stack([E,A,L],-1)
im=Image.fromarray((atlas*255).clip(0,255).astype('uint8'))
im.save(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+f'/game/assets/{mode}.jpg',quality=90,subsampling=0)
