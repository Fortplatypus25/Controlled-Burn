"""Tileable PBR textures made from noise: metal, facade (windows) and the noise map. Per material: _c.jpg colour, _n.jpg normal, _r.jpg (R=ao G=roughness B=metal).
Asphalt, concrete, brick and wood are here too, but the game uses scans for those (scans.py). usage: textures.py [names to write]"""
import sys,os,numpy as np
from scipy.ndimage import gaussian_filter as gf, distance_transform_edt as edt
from PIL import Image
N=1024;out=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/game/assets/';WANT=sys.argv[1:] or ['metal','facade','noise'];yy,xx=np.mgrid[0:N,0:N].astype('f4')
def g(s,seed,ax=None):
    n=np.random.default_rng(seed).standard_normal((N,N)).astype('f4');n=gf(n,s if ax is None else ax,mode='wrap');return (n-n.mean())/n.std()
def fbm(seed,s=128,o=7,p=.55):
    a=0;w=1
    for i in range(o):a=a+w*g(max(s/2**i,.6),seed+i);w*=p
    return a/a.std()
def S(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def save(n,c,h,r,m=0,st=6,ao=None):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*st;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*st
    l=np.sqrt(dx*dx+dy*dy+1);nm=np.stack([-dx/l,dy/l,1/l],-1)*.5+.5
    if ao is None:ao=np.clip(1-(gf(h,8,mode='wrap')-h)*1.6,.25,1)
    R=np.stack([ao,np.clip(r,.03,1),np.broadcast_to(np.asarray(m,'f4'),(N,N))],-1)
    if n not in WANT:return
    for s,a,q in(('c',c,90),('n',nm,92),('r',R,88)):Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save(f'{out}{n}_{s}.jpg',quality=q,subsampling=0 if s!='c' else 2)
def cells(n,seed):
    r=np.random.default_rng(seed);p=r.random((n,2))*N;m=np.ones((N,N),bool);m[p[:,0].astype(int),p[:,1].astype(int)]=0
    d,i=edt(np.tile(m,(3,3)),return_indices=True);d=d[N:2*N,N:2*N];i=i[:,N:2*N,N:2*N]%N
    return d.astype('f4'),np.random.default_rng(seed+1).random((N,N)).astype('f4')[i[0],i[1]]
def crack(seed,w=.035,s=90):
    a=np.abs(fbm(seed,s,6,.6));mask=S(.2,1.2,g(90,seed+40));return S(w,0,a)*mask
col=lambda a,b,t:np.asarray(a)*(1-t[...,None])+np.asarray(b)*t[...,None]
# asphalt: aggregate stones in tar, cracks, tar patches, oil
d,v=cells(26000,1);stone=np.clip(1-d/3.6,0,1)**.6*(.5+.5*v);big=fbm(3);ck=crack(11)
h=.35*stone+.05*big-.8*ck+.05*g(.8,9);wear=S(-.5,1.6,big+.4*g(20,8))
c=col([.035,.037,.04],[.115,.113,.108],np.clip(stone*(.35+.5*v)+.35*wear,0,1));c*=(1+.10*big)[...,None];c*=(1-.75*ck)[...,None]
oil=S(1.3,2.3,g(45,30));c*=(1-.5*oil)[...,None]
save('asphalt',c,h,.86-.12*stone-.35*oil+.05*big,0,3.2)
# concrete panels with tie holes, streaks, stains
b=fbm(50);fine=g(1,60);P=N//2
ex=np.minimum(xx%P,P-xx%P);ey=np.minimum(yy%P,P-yy%P);j=S(5,1.5,np.minimum(ex,ey))
hx,hy=(xx%P)-P*.2,(yy%P)-P*.2;hole=0
for a in(.2,.8):
    for e in(.2,.8):hole=np.maximum(hole,S(9,6,np.hypot((xx%P)-P*a,(yy%P)-P*e)))
pores=S(1.9,2.6,g(1.8,61));ck=crack(70,.02);streak=S(.2,2.4,g(0,62,(150,5))+.4*b)
h=.03*b+.02*fine-.55*j-.8*hole-.35*pores-.4*ck
c=col([.30,.295,.285],[.46,.45,.43],S(-2,2,b));c*=(1+.03*fine-.28*streak-.45*j-.55*hole-.3*pores-.45*ck)[...,None]
save('concrete',c,h,.80+.07*b*.5+.05*streak,0,5)
# brick
bw,bh=N//8,N//16;row=(yy//bh).astype(int);x2=(xx+(row%2)*bw/2)%N;cid=(x2//bw).astype(int);rv=np.random.default_rng(5).random((16,8,3)).astype('f4')[row%16,cid%8]
wob=g(5,80)*1.4;dx=np.minimum(x2%bw,bw-x2%bw)+wob;dy=np.minimum(yy%bh,bh-yy%bh)+wob*.8;e=S(3,9,np.minimum(dx,dy));n=fbm(81,20,5,.7)
h=e*(.75+.25*rv[...,0])+.09*n*e+.04*g(1,82);c=col([.17,.055,.038],[.33,.13,.085],rv[...,1]);c=c*(1+.16*n)[...,None]
soot=S(-.3,1.8,fbm(85,120));c*=(1-.5*soot)[...,None]
mort=np.array([.24,.225,.21])*(1+.12*n)[...,None]*(1-.4*soot)[...,None];c=c*e[...,None]+mort*(1-e)[...,None]
save('brick',c,h,.9-.1*e+.03*n,0,4)
# weathered steel plate: paint chips, rust, seams
b=fbm(100);P=N//2;j=S(4,1,np.minimum(np.minimum(xx%P,P-xx%P),np.minimum(yy%P,P-yy%P)))
sc=S(2.0,2.8,g(0,101,(1,60)))+S(2.2,3,g(0,102,(50,1)));rust=S(.55,1.35,b+.45*g(6,103)+1.5*j);chip=S(.35,.5,b+.45*g(6,103)+1.3*j)
riv=0
for a in(.06,.35,.65,.94):
    for q in(.06,.94):riv=np.maximum(riv,S(9,5,np.hypot((xx%P)-P*a,(yy%P)-P*q)))
h=.12*(1-chip)+.1*rust*g(2,104)*.4-.6*j+.6*riv-.05*sc
c=col([.40,.41,.42],[.52,.53,.54],S(-2,2,g(60,105)))*(1-.12*sc)[...,None];ru=col([.13,.05,.025],[.33,.14,.055],S(-1.5,1.5,g(4,106)))
c=c*(1-rust)[...,None]+ru*rust[...,None];c*=(1-.55*j)[...,None]
save('metal',c,h,.42+.45*rust+.1*sc,np.clip(.75*(1-rust),0,1),5)
# wood planks
pw=N//6;pi=(xx//pw).astype(int)%6;rv=np.random.default_rng(8).random((6,3)).astype('f4')[pi]
warp=g(60,110)*14+rv[...,0]*400;gr=np.sin((xx+warp)*.23+2.2*g(30,111,(90,12)))*.5+.5;fi=g(0,112,(28,.9))
e=S(1.5,6,np.minimum(xx%pw,pw-xx%pw)+g(3,113))
h=e*.9+.12*gr+.07*fi;c=col([.20,.115,.058],[.42,.275,.155],np.clip(.55*gr+.45*rv[...,1]+.1*fi,0,1))*(.35+.65*e)[...,None]*(1-.25*S(0,2,fbm(114)))[...,None]
save('wood',c,h,.72+.12*(1-gr),0,3.5)
# facade: 4x4 windows per tile. colour/normal/rough + emissive interior light
P=N//4;wx,wy=xx%P,yy%P;ix,iy=(xx//P).astype(int),(yy//P).astype(int);rg=np.random.default_rng(77)
def box(x0,x1,y0,y1,s=2):return S(x0-s,x0+s,wx)*S(x1+s,x1-s,wx)*S(y0-s,y0+s,wy)*S(y1+s,y1-s,wy)
fr=box(P*.14,P*.86,P*.14,P*.82);gl=box(P*.18,P*.82,P*.18,P*.78);mul=np.maximum(S(5,3,abs(wx-P*.5)),S(5,3,abs(wy-P*.42)));gl=gl*(1-mul);sill=box(P*.1,P*.9,P*.82,P*.87)
b=fbm(120);h=.6*(1-fr)+.45*fr*(1-gl)+.9*sill+.03*b*(1-gl)-.25*S(4,1.5,np.minimum(wy,P-wy))
wall=col([.21,.20,.195],[.33,.315,.30],S(-2,2,b));wall*=(1-.35*S(P*.86,P,wy)*S(0,2,g(0,121,(80,4))+1)*box(P*.1,P*.9,P*.8,P*2))[...,None]
c=wall*(1-fr)[...,None]+np.array([.05,.05,.055])*(fr*(1-gl))[...,None]+np.array([.012,.017,.022])*gl[...,None];c=c*(1-sill)[...,None]+wall*1.25*sill[...,None]
save('facade',c,h,.85*(1-gl)+(.10+.03*g(12,130))*gl,.0,4)
em=np.zeros((N,N,3),'f4')
for a in range(4):
    for q in range(4):
        m=(ix==a)&(iy==q);on=rg.random()<.36;tint=np.array([[1,.62,.30],[1,.75,.48],[.62,.80,1]][rg.integers(3)])
        fall=.55+.45*S(P*.8,P*.2,wy);cur=np.where((wx<P*(.18+.2*rg.random()))|(wx>P*(.82-.2*rg.random())),.35,1);blind=np.where(wy<P*(.2+.5*rg.random()),.45+.15*np.sign(np.sin(wy*.9)),1)
        em[m]=((gl*fall*cur*blind)[...,None]*tint*(rg.uniform(.5,1) if on else .012))[m]
if 'facade' in WANT:Image.fromarray((np.clip(em,0,1)*255).astype('uint8')).save(out+'facade_e.jpg',quality=88)
# puddle/dirt mask + tiling noise (R low freq, G mid, B high) used by many shaders
q=lambda a:S(-2.4,2.4,a)
if 'noise' in WANT:Image.fromarray((np.stack([q(fbm(200,110,5,.5)),q(fbm(210,28,5,.6)),q(fbm(220,7,4,.7))],-1)*255).astype('uint8')).resize((512,512),Image.LANCZOS).save(out+'noise.png')
