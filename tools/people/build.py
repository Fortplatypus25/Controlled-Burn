"""Builds the people of Pickett County from MakeHuman parts (CC0): body with its own face, clothes repainted for a farm town in 1994,
hats, beards and masks made here. Writes work/<name>.raw (geometry for pack.mjs) and the two textures of each person.
usage: MHDATA=<folder with the packs and pictures> python3 build.py [names]"""
import sys,os,math,json
import numpy as np,cv2,numba as nb
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import mh
from cast import CAST
HERE=os.path.dirname(os.path.abspath(__file__))+'/';OUT=os.path.normpath(HERE+'../../game/assets/people')+'/';WORK=HERE+'work/'
for d in(OUT,WORK):os.makedirs(d,exist_ok=True)
SZ=1024
B=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot']
FI=[f+i for f in('Thumb','Index','Middle','Ring','Little') for i in '12'];B+=['LeftHand'+f for f in FI]+['RightHand'+f for f in FI];BI={b:i for i,b in enumerate(B)}
PAR=[-1,0,1,2,3,4,3,6,7,8,3,10,11,12,0,14,15,0,17,18]+[q for s in(0,1) for k in range(5) for q in(9+4*s,20+10*s+2*k)]
def bone(n):
    s='Left' if n.endswith('.L') else 'Right';k=n.split('.')[0]
    for a,b in(('root','Hips'),('pelvis','Hips'),('spine05','Spine'),('spine04','Spine'),('spine03','Spine1'),('spine','Spine2'),('breast','Spine2'),('neck','Neck')):
        if k.startswith(a):return b
    for a,b in(('clavicle','Shoulder'),('shoulder','Shoulder'),('upperarm','Arm'),('lowerarm','ForeArm'),('wrist','Hand'),('metacarpal','Hand'),('upperleg','UpLeg'),('lowerleg','Leg'),('foot','Foot'),('toe','Foot')):
        if k.startswith(a):return s+b
    if k.startswith('finger'):
        f,j=int(k[6]),int(k[8]);return s+'Hand'+['Thumb','Index','Middle','Ring','Little'][f-1]+('1' if j==1 else '2')
    return 'Head'
M=np.zeros((len(mh.BN),len(B)),'f4')
for i,n in enumerate(mh.BN):M[i,BI[bone(n)]]=1
def skeleton(V):
    j=mh.joints(V);h=lambda n:j[n+'____head'];P=np.zeros((len(B),3));mid=(h('upperleg01.L')+h('upperleg01.R'))/2
    for n,q in(('Hips',mid+[0,.38,0]),('Spine',h('spine05')),('Spine1',h('spine03')),('Spine2',h('spine02')),('Neck',h('neck01')),('Head',h('head'))):P[BI[n]]=q
    for s,e in(('Left','.L'),('Right','.R')):
        for n,q in(('Shoulder','clavicle'),('Arm','upperarm01'),('ForeArm','lowerarm01'),('Hand','wrist'),('UpLeg','upperleg01'),('Leg','lowerleg01'),('Foot','foot'),('HandThumb1','finger1-1'),('HandThumb2','finger1-2'),('HandIndex1','finger2-1'),('HandIndex2','finger2-2'),('HandMiddle1','finger3-1'),('HandMiddle2','finger3-2'),('HandRing1','finger4-1'),('HandRing2','finger4-2'),('HandLittle1','finger5-1'),('HandLittle2','finger5-2')):P[BI[s+n]]=h(q+e)
    return P
# ---------- small tools ----------
@nb.njit(cache=True)
def raster(uv,val,H,W,out,own,ids):
    for f in range(len(uv)):
        a,b,c=uv[f];d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(d)<1e-9:continue
        for y in range(max(0,int(np.floor(min(a[1],b[1],c[1])-.5))),min(H-1,int(np.ceil(max(a[1],b[1],c[1])+.5)))+1):
            for x in range(max(0,int(np.floor(min(a[0],b[0],c[0])-.5))),min(W-1,int(np.ceil(max(a[0],b[0],c[0])+.5)))+1):
                px,py=x+.5,y+.5;w1=((px-a[0])*(c[1]-a[1])-(py-a[1])*(c[0]-a[0]))/d;w2=((b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]))/d;w0=1-w1-w2
                if w0>-.001 and w1>-.001 and w2>-.001:
                    own[y,x]=ids[f]
                    for k in range(val.shape[2]):out[y,x,k]=w0*val[f,0,k]+w1*val[f,1,k]+w2*val[f,2,k]
@nb.njit(cache=True)
def ray(o,d,A,E1,E2,mx):
    t=mx
    for i in range(len(A)):
        e1=E1[i];e2=E2[i];p0=d[1]*e2[2]-d[2]*e2[1];p1=d[2]*e2[0]-d[0]*e2[2];p2=d[0]*e2[1]-d[1]*e2[0];det=e1[0]*p0+e1[1]*p1+e1[2]*p2
        if abs(det)<1e-12:continue
        i_=1/det;s0=o[0]-A[i,0];s1=o[1]-A[i,1];s2=o[2]-A[i,2];u=(s0*p0+s1*p1+s2*p2)*i_
        if u<0 or u>1:continue
        q0=s1*e1[2]-s2*e1[1];q1=s2*e1[0]-s0*e1[2];q2=s0*e1[1]-s1*e1[0];v=(d[0]*q0+d[1]*q1+d[2]*q2)*i_
        if v<0 or u+v>1:continue
        w=(e2[0]*q0+e2[1]*q1+e2[2]*q2)*i_
        if w>1e-4 and w<t:t=w
    return t
def tris(F):t=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]);return t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])]
def lum(a):return a[...,0]*.3+a[...,1]*.59+a[...,2]*.11
def blur(a,s):return cv2.GaussianBlur(a.astype('f4'),(0,0),s,borderType=cv2.BORDER_REPLICATE)
def noise(h,w,cell,seed,o=3):
    r=np.random.default_rng(seed);n=np.zeros((h,w),'f4');k=1.;t=0
    for i in range(o):
        c=max(2,cell/2**i);g=r.random((int(h/c)+3,int(w/c)+3)).astype('f4');n+=k*cv2.resize(g,(w,h),interpolation=cv2.INTER_CUBIC);t+=k;k*=.55
    return n/t
def ss(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
srgb=lambda h:np.array([int(h[i:i+2],16) for i in(0,2,4)],'f4')/255
@nb.njit(cache=True)
def _near(I,H,W):
    out=np.zeros((H,W,2),nb.int32)
    return out
def fill(img,mask):
    """spreads the colours of the island over its surroundings, so that nothing bleeds in at the seams"""
    if mask.all() or not mask.any():return img
    _,l=cv2.distanceTransformWithLabels((~mask).astype('u1'),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL);ys,xs=np.nonzero(mask);t=np.zeros((l.max()+1,2),int);t[l[ys,xs]]=np.stack([ys,xs],1);q=t[l];return img[q[...,0],q[...,1]]
class Piece:
    """a part of a person: corners F into co, U into uv; pictures c (h,w,3 linear-ish 0..1), a, n (h,w,2), kind numbers"""
    def __init__(s,co,F,U,uv,c,a=None,n=None,rough=.8,tint=0,W=None,imp=1.,dx=None,name='',flag=0,size=0,kind=0,metal=0,part=0):
        s.part=part
        s.co,s.F,s.U,s.uv,s.c,s.a,s.n,s.tint,s.W,s.imp,s.dx,s.name,s.flag,s.size,s.kind,s.metal=co,F,U,uv,c,a,n,tint,W,imp,dx,name,flag,size,kind,metal
        s.r=np.full(c.shape[:2],rough,'f4') if np.ndim(rough)==0 else rough;s.o=np.ones(c.shape[:2],'f4');s.sway=np.zeros(len(co))
    def islands(s):
        U=s.U;a=np.concatenate([U[:,0],U[:,1],U[:,2]]);b=np.concatenate([U[:,1],U[:,2],U[:,3]]);m=U.max()+1;_,l=connected_components(coo_matrix((np.ones(len(a)),(a,b)),(m,m)),False);return np.unique(l[U[:,0]],return_inverse=True)[1]
    def maps(s,ids=None):
        """picture of the owner and of the place (decimetres) of every texel"""
        H,W=s.c.shape[:2];T=np.concatenate([[0,1,2],[0,2,3]]).reshape(2,3);uv=s.uv[s.U][:,T].reshape(-1,3,2)*[W,-H]+[0,H];P=s.co[s.F][:,T].reshape(-1,3,3).astype('f4');own=np.full((H,W),-1,'i4');out=np.zeros((H,W,3),'f4');i=np.repeat(ids if ids is not None else s.islands(),2).astype('i4');raster(uv,P,H,W,out,own,i);return out,own
SKIN_T=dict(male=(197,150,127),female=(205,160,139),african=(108,71,53)) # what skin measures, sRGB; the pictures of the library are much too red
def smooth(F,U,uv,n):
    """one step of Catmull-Clark: every four-cornered face becomes four. Gives the new corners and the matrix that makes the new points (and all that hangs on them) out of the old"""
    from scipy.sparse import csr_matrix
    nf=len(F);a=F.ravel();b=np.roll(F,-1,1).ravel();fi=np.repeat(np.arange(nf),4);k=np.sort(np.stack([a,b],1),1);e,ei=np.unique(k,axis=0,return_inverse=True);ei=ei.ravel();ne=len(e);cnt=np.bincount(ei,minlength=ne)
    Fm=csr_matrix((np.full(nf*4,.25),(fi,a)),(nf,n));Ee=csr_matrix((np.full(ne*2,.5),(np.repeat(np.arange(ne),2),e.ravel())),(ne,n));EF=csr_matrix((1/cnt[ei],(ei,fi)),(ne,nf));inn=cnt==2;D=lambda v:csr_matrix((v,(np.arange(len(v)),np.arange(len(v)))),(len(v),)*2)
    Em=D(np.where(inn,.5,1.))@Ee+D(np.where(inn,.5,0.))@(EF@Fm);nb_=np.zeros(n,bool);nb_[e[~inn].ravel()]=1;val=np.bincount(e.ravel(),minlength=n);nfv=np.bincount(a,minlength=n);use=val>0;q=np.maximum(val,1).astype(float)
    VF=csr_matrix((1/nfv[a],(a,fi)),(n,nf))@Fm;VE=csr_matrix((1/q[e.ravel()],(e.ravel(),np.repeat(np.arange(ne),2))),(n,ne))@Ee;eb=e[~inn];VB=csr_matrix((np.full(len(eb)*2,.5),(eb.ravel(),np.repeat(np.arange(len(eb)),2))),(n,len(eb)))@Ee[np.nonzero(~inn)[0]];ok=use&~nb_&(val>2)
    Vm=D(np.where(ok,1/q,0))@VF+D(np.where(ok,2/q,0))@VE+D(np.where(ok,(q-3)/q,0))@D(np.ones(n))+D(np.where(nb_,.75,0))@D(np.ones(n))+D(np.where(nb_,.25,0))@VB+D(np.where(~ok&~nb_,1.,0))
    from scipy.sparse import vstack
    M_=vstack([Vm,Em,Fm]).tocsr();E4=ei.reshape(-1,4)+n;ff=np.arange(nf)+n+ne;F2=np.stack([np.stack([F[:,i],E4[:,i],ff,E4[:,(i+3)%4]],1) for i in range(4)],1).reshape(-1,4)
    c_=uv[U];m_=(c_+np.roll(c_,-1,1))/2;g_=c_.mean(1);U2=np.stack([np.stack([c_[:,i],m_[:,i],g_,m_[:,(i+3)%4]],1) for i in range(4)],1).reshape(-1,2);uq,iv=np.unique(np.round(U2*65536).astype('i8'),axis=0,return_inverse=True);return F2,iv.reshape(-1,4),uq/65536,M_
def readc(f,size=None):
    a=cv2.imread(mh.A+f,cv2.IMREAD_UNCHANGED);a=a if a.ndim==3 else np.repeat(a[...,None],3,2)
    if size and a.shape[0]!=size:a=cv2.resize(a,(size,size),interpolation=cv2.INTER_AREA if a.shape[0]>size else cv2.INTER_CUBIC)
    a=a.astype('f4')/255;return a[...,2::-1].copy(),(a[...,3].copy() if a.shape[2]==4 else None)
def readn(f,size):
    a,_=readc(f,size);return a[...,:2]*2-1
def slope(h,k):gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8;n=np.stack([-gx*k,gy*k],-1);return n/np.sqrt(1+(n**2).sum(-1,keepdims=True))
def folds(n,s=6):
    """light and dark of the folds, worked out from the normal map: hollows darker, ridges lighter"""
    d=cv2.Sobel(n[...,0],cv2.CV_32F,1,0,ksize=3)-cv2.Sobel(n[...,1],cv2.CV_32F,0,1,ksize=3);return blur(d,1.2)*.5+blur(d,s)*2.2
# ---------- cloth ----------
import drape
KIND=dict(plain=0,skin=1,jersey=2,denim=3,flannel=4,check=4,chambray=4,buffalo=4,floral=4,dots=4,stripe=6,canvas=5,twill=5,tweed=6,leather=7,felt=8,straw=9,rubber=10,metal=11,mesh=12)
HANG=dict(jersey=(.03,.085,.1),flannel=(.03,.075,.25),buffalo=(.03,.07,.3),check=(.025,.065,.25),chambray=(.03,.075,.2),denim=(.02,.06,.65),canvas=(.02,.05,.85),twill=(.02,.045,.6),tweed=(.01,.022,.9),stripe=(.01,.020,.9),floral=(.02,.045,.2)) # extra cloth around, along the limb, stiffness
ROUGH=dict(jersey=.93,denim=.88,flannel=.95,buffalo=.95,check=.9,chambray=.9,canvas=.86,twill=.84,tweed=.95,stripe=.88,floral=.88)
def hang(q,V,N,how,seed,inner=(),over=False):
    """lets a garment settle on the body and turns its folds into a normal map"""
    F,co=q.F,q.co;E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,3]],F[:,[3,0]]]);E.sort(1);E=E[E[:,0]!=E[:,1]];u,k=np.unique(E,axis=0,return_counts=True);bd=np.unique(u[k==1]);lab=connected_components(coo_matrix((np.ones(len(u)),(u[:,0],u[:,1])),(len(co),)*2),False)[1];used=np.unique(F);fl=lab[F[:,0]]
    lo,ax,al,st,pin,inn=(np.zeros(len(co)) for _ in range(6));ax=np.zeros((len(co),3));J=mh.joints(V);W=q.p.weights()
    for i,n in enumerate(mh.BN):
        d=J[n+'____tail']-J[n+'____head'];d=d/max(1e-9,np.linalg.norm(d))
        if n.startswith(('spine','neck','head','pelvis','root','breast','clavicle','shoulder')):d=np.array([0,1.,0])
        ax+=W[:,i:i+1]*d*(-1 if d[1]<0 else 1)
    near=np.zeros(len(co))
    for j,r_ in(('lowerarm01.L',.9),('lowerarm01.R',.9),('lowerleg01.L',1.1),('lowerleg01.R',1.1),('upperarm01.L',1.),('upperarm01.R',1.),('upperleg01.L',1.),('upperleg01.R',1.)):near=np.maximum(near,np.exp(-(np.linalg.norm(co-J[j+'____head'],axis=1)/r_)**2))
    big=[]
    for c in np.unique(fl):
        m=np.nonzero(lab==c)[0];p=co[m];nf=(fl==c).sum()
        if nf<150 or np.ptp(p,0).max()<2.2:continue
        big.append(c);kinds=[how.get(int(i),'twill') for i in np.unique(q.isl[fl==c])];w=HANG.get(kinds[0],(.02,.05,.5));lo[m],st[m]=w[0],w[2];b=np.intersect1d(m,bd);y0,y1=p[:,1].min(),p[:,1].max();legs=y0<-5 and q.name.find('dress')<0;al[m]=w[1]*(1+near[m]);inn[m]=any(int(i) in inner for i in np.unique(q.isl[fl==c]))
        if legs and y1<3.5:pin[m[p[:,1]>y1-.38]]=1;pin[b[co[b,1]<-6]]=1
        elif legs:pin[m[p[:,1]>y1-.5]]=1;pin[b[co[b,1]<-6]]=.995;pin[m[(p[:,1]>hipy(J)+.8)&(p[:,1]<hipy(J)+1.1)]]=.8
        elif y1<2.6:pin[m[p[:,1]>y1-.35]]=1;al[m]=.01;lo[m]=.03
        else:pin[b[(co[b,1]>4.6)&(np.abs(co[b,0])<1.5)]]=1;pin[b[np.abs(co[b,0])>2.2]]=.97;pin[b[(co[b,1]<2.)&(np.abs(co[b,0])<2.2)]]=.9
    if not big:return
    fl_=np.full(len(co),float(over));n=mh.normals(co,F)
    for c in big:
        m=np.nonzero(lab==c)[0];oth=[k for k in big if k!=c]
        if not oth:continue
        t=co[tris(F[np.isin(fl,oth)])];tr=cKDTree(t.mean(1))
        for i in m:
            nn=np.array(tr.query_ball_point(co[i],.8))
            if len(nn) and ray(co[i]+n[i]*.02,-n[i],t[nn,0],t[nn,1]-t[nn,0],t[nn,2]-t[nn,0],.45)<.44:fl_[i]=1
    sel=np.isin(fl,big);Fb,Ub=F[sel],q.U[sel];vi,f=np.unique(Fb,return_inverse=True);f=f.reshape(Fb.shape);body=(mh.REG[mh.FV]!=255).all(1);bv=np.unique(mh.FV[body]);c=V[mh.FV[body]].mean(1);cn=N[mh.FV[body]].mean(1);cn/=np.maximum(np.linalg.norm(cn,axis=1,keepdims=True),1e-9)
    P,F_,U_,uv_,src,lv=drape.drape(co[vi],f,Ub,q.uv,np.concatenate([V[bv],c]),np.concatenate([N[bv],cn]),lo[vi],pin[vi],ax[vi],al[vi],seed=seed,inner=inn[vi],stiff=st[vi],floor=fl_[vi],gravity=30.,time=.5,settle=.6);low=P[:len(vi)];S_=q.c.shape[0];sl,m=drape.bake(P,F_,U_,uv_,low,f,Ub,q.uv,S_,raster)
    old=q.n/np.sqrt(np.maximum(1-(q.n**2).sum(-1,keepdims=True),.05));s=old*.45+sl*m[...,None];q.n=(s/np.sqrt(1+(s**2).sum(-1,keepdims=True))).astype('f4');mv=low-co[vi];d,i=cKDTree(co[vi]).query(co,k=3);w=1/(d+.02);new=co+(mv[i]*(w/w.sum(1,keepdims=True))[...,None]).sum(1);new[vi]=low;q.co=new
hipy=lambda J:(J['upperleg01.L____head']+J['upperleg01.R____head'])[1]/2
def weave(h,w,seed):r=np.random.default_rng(seed);n=r.random((h,w)).astype('f4');return (cv2.GaussianBlur(n,(0,0),sigmaX=.5,sigmaY=3)+cv2.GaussianBlur(n,(0,0),sigmaX=3,sigmaY=.5)-1)*2.2
def plaid(p,q,kind):
    """p,q in centimetres along the two threads; 0..1 brightness and a second thread colour's share"""
    band=lambda x,per,a,b:(((x/per)%1)>=a)&(((x/per)%1)<b)
    if kind=='buffalo':x=band(p,7.,0,.5)*1.;y=band(q,7.,0,.5)*1.;return 1-.42*(x+y),0*x
    if kind=='flannel':x=band(p,6.2,0,.36)*1.+band(p,6.2,.52,.58)*.6;y=band(q,6.2,0,.36)*1.+band(q,6.2,.52,.58)*.6;z=band(p,6.2,.70,.735)*1.+band(q,6.2,.70,.735)*1.;return 1-.34*(x+y)+.22*z,z
    if kind=='check':x=band(p,1.6,0,.5)*1.;y=band(q,1.6,0,.5)*1.;return 1-.24*(x+y),0*x
    if kind=='stripe':return 1-.45*band(p,2.4,0,.18),0*p
    if kind=='dots':a=((p/1.8)%1)-.5;b=((q/1.8+.5*(np.floor(p/1.8)%2))%1)-.5;d=a*a+b*b<.028;return 1-.0*p,d*1.
    if kind=='floral':
        r=0*p
        for s,(ox,oy,per) in enumerate(((0,0,3.1),(1.7,1.4,4.3),(.8,2.6,5.2))):a=(((p+ox)/per)%1)-.5;b=(((q+oy)/per)%1)-.5;t=np.arctan2(b,a);d=np.hypot(a,b);r=np.maximum(r,(d<.13+.05*np.cos(5*t))*(1-.35*s))
        return 1-.10*r,r
    return 1+0*p,0*p
def cloth(pc,isl,sel,kind,seed,base=1.,keep=0.,wear=1.,second=.0):
    """repaints the islands `sel`: light cloth that takes its colour in the game, with folds, fading, wear at the ridges and its own roughness"""
    P,own=pc._m;m=np.isin(own,sel);ys,xs=np.nonzero(m)
    if not len(ys):return
    y0,y1,x0,x1=max(0,ys.min()-6),ys.max()+7,max(0,xs.min()-6),xs.max()+7;c=pc.c[y0:y1,x0:x1];n=pc.n[y0:y1,x0:x1];h,w=c.shape[:2];q=P[y0:y1,x0:x1];mm=m[y0:y1,x0:x1]
    dx=np.abs(np.diff(q[...,1],axis=0));ok=mm[1:]&mm[:-1];gx=np.linalg.norm(np.diff(q,axis=0),axis=-1);d=np.median(gx[ok&(gx>0)]) if (ok&(gx>0)).any() else .01;yy,xx=np.mgrid[0:h,0:w].astype('f4');cm=d*10
    wn=n*mm[...,None];pt,z=plaid((xx+4*blur(wn[...,0],8))*cm,(yy+4*blur(wn[...,1],8))*cm,kind);f=folds(wn,9);sd=max(.05,np.abs(f[mm]).std());f=np.clip(f/sd,-3,3);old=lum(c);old=old/max(1e-3,np.median(old[mm]));dn=kind=='denim'
    v=base*pt*np.clip(1+f*.022,.9,1.08)*(old*keep+1-keep)*(1-.10*wear*(noise(h,w,90,seed+1)-.5));col=np.repeat(v[...,None],3,2);col=col*(1-z[...,None]*second)+z[...,None]*second*1.25
    ridge=ss(.7,2.4,f)*wear;fade=ss(.45,.8,noise(h,w,55,seed+2))*.09*wear+ridge*(.16 if dn else .05);col=col*(1-fade[...,None])+fade[...,None]*(np.array([1.12,1.08,1.0],'f4') if dn else 1.);cav=ss(.5,2.6,-f);col*=(1-.035*cav)[...,None]
    if dn:col*=(1+.05*(cv2.resize(np.random.default_rng(seed).random((max(2,h//3),w)).astype('f4'),(w,h))-.5)*2)[...,None] # uneven threads
    c[mm]=col[mm];pc.r[y0:y1,x0:x1][mm]=(ROUGH.get(kind,.88)-.10*ridge+.04*cav)[mm];pc.o[y0:y1,x0:x1][mm]=(1-.15*cav-.05*ss(0,1.4,-f))[mm]
def dirt(pc,seed,hem=.6,knee=.3,all_=.12,col=(.30,.22,.14)):
    P,own=pc._m;H,W=own.shape;n=noise(H,W,70,seed,4);fine=noise(H,W,9,seed+3,3);k=hem*ss(-6.0,-7.7,P[...,1])*(.25+.75*ss(.35,.65,n))+knee*np.exp(-((P[...,1]+3.0)/.9)**2)*ss(0,.8,P[...,2])*(.3+.7*ss(.4,.7,n))+all_*(.20+.22*ss(.40,.85,noise(H,W,60,seed+7,5)))+all_*.9*(1-pc.o);k=np.clip(k*(.45+.75*ss(.3,.7,fine))*.62,0,.8)[...,None]*(own>=0)[...,None];pc.c[:]=pc.c*(1-k)+np.array(col,'f4')*np.clip(lum(pc.c)[...,None]*.6+.55,0,1.2)*k
    if col[0]<.2:pc.r[:]=pc.r*(1-.45*k[...,0]) # oil makes cloth shine
SLEEVE=[np.zeros(3),np.array([1.,0,0])]
def turnout(pc,m,P):
    """the broad reflecting bands of a fire fighter's coat"""
    y=P[...,1];ax=np.abs(P[...,0]);arm=ax>2.35;b=np.zeros(m.shape,bool);r=lambda v,c,w:np.abs(v-c)<w
    out=m&~arm&(r(y,3.1,.27)|r(y,-.3,.27));inn=m&~arm&(r(y,3.1,.13)|r(y,-.3,.13));s=(np.stack([ax,y,P[...,2]],-1)-SLEEVE[0])@SLEEVE[1]
    out|=m&arm&(r(s,1.75,.25)|r(s,4.55,.25));inn|=m&arm&(r(s,1.75,.12)|r(s,4.55,.12));f=lum(pc.c)/.17;pc.c[out]=(np.array([.72,.80,.10],'f4')*f[...,None])[out];pc.c[inn]=(np.array([.80,.80,.78],'f4')*f[...,None])[inn]
def turnout2(pc,m,P):
    y=P[...,1];out=m&(np.abs(y+5.6)<.27);inn=m&(np.abs(y+5.6)<.13);f=lum(pc.c)/.17;pc.c[out]=(np.array([.72,.80,.10],'f4')*f[...,None])[out];pc.c[inn]=(np.array([.80,.80,.78],'f4')*f[...,None])[inn]
PAINT=dict(turnout=turnout,turnout2=turnout2)
# ---------- parts made here ----------
def grid(fn,nu,nv,wrap=False,fold=1):
    u=np.linspace(0,1,nu+1);v=np.linspace(0,1,nv+1);uv=np.stack(np.meshgrid(u,v),-1).reshape(-1,2);co=np.array([fn(a,b) for a,b in uv]);F=[]
    for j in range(nv):
        for i in range(nu):q=[j*(nu+1)+i,j*(nu+1)+i+1,(j+1)*(nu+1)+i+1,(j+1)*(nu+1)+i];F.append(q)
    F=np.array(F);U=F.copy()
    if wrap:F=np.where(F%(nu+1)==nu,F-nu,F)
    return co,F,U,uv
def keepf(q,k):q.F,q.U,q.isl=q.F[k],q.U[k],q.isl[k]
def shape(q,f,o):
    hd=o.get('drop',{}).get(f)
    if hd:keepf(q,~np.isin(q.isl,hd))
    if o.get('long') and f=='female_elegantsuit01':m=np.unique(q.F[q.isl==0]);y1=q.co[m,1].max();y0=q.co[m,1].min();k=np.clip((y1-.9-q.co[m,1])/(y1-.9-y0),0,1);q.co[m,1]-=o['long']*k**1.4;c=q.co[m].mean(0);q.co[m]=c+(q.co[m]-c)*np.stack([1+.13*k,1+0*k,1+.13*k],1)
def under(A_,B_):
    """one garment beneath another: what would stick out is pushed below, what nobody can see goes"""
    t=B_.co[tris(B_.F)];tr=cKDTree(t.mean(1));n=mh.normals(A_.co,A_.F);mv=np.zeros(len(A_.co));cov=np.zeros(len(A_.co),bool)
    for i in np.unique(A_.F):
        nn=np.array(tr.query_ball_point(A_.co[i],.9))
        if not len(nn):continue
        d=ray(A_.co[i]+n[i]*.6,-n[i],t[nn,0],t[nn,1]-t[nn,0],t[nn,2]-t[nn,0],1.1)
        if d<1.09:e=.6-d;mv[i]=min(0,e-.09);cov[i]=e>-.5
    ed=np.concatenate([A_.F[:,[0,1]],A_.F[:,[1,2]],A_.F[:,[2,3]],A_.F[:,[3,0]]]);ad=coo_matrix((np.ones(len(ed)),(ed[:,0],ed[:,1])),(len(A_.co),)*2).tocsr();ad=ad+ad.T;dg=np.maximum(np.asarray(ad.sum(1)).ravel(),1)
    for _ in range(4):mv=np.minimum(mv,ad@mv/dg*.92)
    A_.co=A_.co+n*mv[:,None];ins=~cov
    for _ in range(2):ins=ins|((ad@ins)>0) # leave a margin that reaches under the edge
    k=ins[A_.F].any(1);keepf(A_,k)
    if np.ndim(A_.tint):A_.tint=A_.tint[k]
    if np.ndim(A_.kind):A_.kind=A_.kind[k]
class Head:
    """measures of a head and its radius in every direction, for things that sit on it"""
    def __init__(s,V,hair=None):
        j=mh.joints(V);s.eye=(j['eye.L____head']+j['eye.R____head'])/2;b=np.unique(mh.FV[(mh.REG[mh.FV]!=255).all(1)]);P=V[b];s.top=P[:,1].max();h=P[(P[:,1]>s.eye[1]-.9)&(np.abs(P[:,0])<.95)];s.back=h[h[:,1]>s.eye[1]][:,2].min();s.front=h[h[:,1]>s.eye[1]+.5][:,2].max();s.C=np.array([0,s.eye[1]+.25,(s.back+s.front)/2]);s.P=h[h[:,1]>s.eye[1]-.2]
        if hair is not None:pass
        d=s.P-s.C;s.r=np.linalg.norm(d,axis=1);s.d=d/s.r[:,None]
    def rad(s,d,sg=.16):
        c=s.d@(d/np.linalg.norm(d));w=np.exp((c-1)/(sg*sg/2));return (w*s.r).sum()/w.sum()
    def rim(s,a,lift=0.):return s.eye[1]+.62+lift-.42*(1-math.cos(a))/2 # height of the hat line around the head, a=0 in front
    def dome(s,off,h,shape=1.,lift=0.,crease=0.):
        def f(u,v):
            a=(u-.5)*2*math.pi;y0=s.rim(a,lift);el0=math.asin(np.clip((y0-s.C[1])/s.rad(np.array([math.sin(a),.35,math.cos(a)])),-1,1));e=el0+(math.pi/2-el0)*v;d=np.array([math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)]);p=s.C+d*(s.rad(d)+off);k=ss(0,1,v);p[1]+=h*(k**shape)+crease*0;return p
        return f
def cap(H,o):
    ring=H.dome(.085,0,1)
    def f(u,v):
        a=(u-.5)*2*math.pi;b=ring(u,0);y1=H.top+.10+.10*max(0,math.cos(a))*(1-v)**.5;hs=(1-v**2.7)**.52;t=math.sin(v*math.pi/2)**.92;p=np.array([b[0]*hs,b[1]+(y1-b[1])*t,H.C[2]+(b[2]-H.C[2])*hs]);d=p-H.C;l=np.linalg.norm(d);mn=H.rad(d)+.055;return H.C+d/l*max(l,mn)
    A=grid(f,30,11,True);w=1.0
    def bill(u,v):
        a=(u-.5)*2*w;t=v if v<=.5 else 1-v;k=t*2;p=f(a/(2*math.pi)+.5,0);L=.76*math.cos(a/w*math.pi/2*.985)**.62;d=np.array([math.sin(a)*.38,0,1.]);p=p+d/np.linalg.norm(d)*L*k;p[1]-=(.10+.30*(a/w)**2)*k*(L/.76)**.9;p[1]+=-.030 if v>.5 else .0;return p
    c=np.array([0,H.top+.10,H.C[2]]);n=8
    def button(u,v):a=u*2*math.pi;q=v*math.pi/2;return c+np.array([math.sin(a)*math.cos(q)*.055,math.sin(q)*.035-.012,math.cos(a)*math.cos(q)*.055])
    return [(A,'crown'),(grid(bill,18,8),'bill'),(grid(button,8,3,True),'button')]
def brimmed(H,o):
    r=o.get('brim',.95);curl=o.get('curl',.45);h=o.get('h',1.05);dip=o.get('dip',.22);dome=H.dome(.10,0,1)
    def crown(u,v):
        a=(u-.5)*2*math.pi;b=dome(u,0);y=H.top+.09+h*.30;f=max(0,math.cos(a));side=abs(math.sin(a))
        if v<.70:t=v/.70;p=b.copy();k=1-.13*t**1.6;p[0]*=k*(1-.10*t*f);p[2]=H.C[2]+(p[2]-H.C[2])*k;p[1]=b[1]+(y-b[1])*math.sin(t*math.pi/2)**.85;p[1]-=.10*f**3*t*t;return p
        t=(v-.70)/.30;k=.87*max(0.,math.cos(min(1.,t)*math.pi/2))**.62;p=np.array([b[0]*k*(1-.10*f*(1-t)),y+.05*math.sin(t*math.pi)*(1-t)-.10*f**3*(1-t),H.C[2]+(b[2]-H.C[2])*k]);p[1]-=dip*math.exp(-(p[0]/.20)**2)*ss(0,.8,t)*(1-.25*f);return p
    def brim(u,v):
        a=(u-.5)*2*math.pi;b=dome(u,0);t=v if v<=.5 else 1-v;k=t*2;n=np.array([math.sin(a),0,math.cos(a)*1.12]);p=b+n*r*k;p[1]+=curl*abs(math.sin(a))**2.2*k**1.7-.13*abs(math.cos(a))**2*k**1.4;p[1]+=-.03 if v>.5 else 0;return p
    def band(u,v):p=crown(u,.03+v*.14);n=np.array([p[0],0,p[2]-H.C[2]]);return p+n/np.linalg.norm(n)*.03
    return [(grid(crown,36,18,True),'crown'),(grid(brim,40,8,True),'brim'),(grid(band,36,1,True),'band')]
def helmet(H,o):
    base=H.dome(.30,.42,.6,-.05)
    def dome(u,v):
        p=base(u,v);a=(u-.5)*2*math.pi;r=.035*abs(math.cos(a*2))**30*math.sin(math.pi*min(1,v*1.05));n=p-H.C;return p+n/np.linalg.norm(n)*r
    def brim(u,v):
        a=(u-.5)*2*math.pi;b=base(u,0);t=v if v<=.5 else 1-v;k=t*2;L=.42+.62*max(0,-math.cos(a))**1.5;n=np.array([math.sin(a),0,math.cos(a)]);p=b+n*L*k;p[1]-=.10*k+.30*max(0,-math.cos(a))**2*k;p[1]+=-.04 if v>.5 else 0;return p
    def shield(u,v):a=(u-.5)*.62;p=base(a/(2*math.pi)+.5,.06+.42*v);n=np.array([math.sin(a),0,math.cos(a)]);k=1-.35*max(0,v-.7)/.3;p[0]*=k;return p+n*.10
    return [(grid(dome,30,12,True),'shell'),(grid(brim,36,8,True),'shell'),(grid(shield,6,6),'shield')]
def shell(V,fs,off,N):
    """a skin of its own over the faces `fs` of the body: masks, bandanas, beards"""
    F=mh.FV[fs];i,f=np.unique(F,return_inverse=True);return V[i]+N[i]*(off[i][:,None] if np.ndim(off) else off),f.reshape(F.shape),i
def thin(V,H):
    """how much light gets through: ears, nose wings, fingers"""
    e=np.abs(V[:,0]);ear=ss(.70,.86,e)*(np.abs(V[:,1]-H.eye[1]+.15)<.55)*(np.abs(V[:,2]-H.C[2])<.6);nose=np.exp(-((e-.13)/.09)**2-((V[:,1]-H.eye[1]+.42)/.12)**2)*(V[:,2]>H.front-.1);fin=np.zeros(len(V));W=mh.W0
    for i,n in enumerate(mh.BN):
        if n.startswith('finger'):fin+=W[:,i]
    return np.clip(ear*.95+nose*.45+fin*.45,0,1)
bodyf=lambda:(mh.REG[mh.FV]!=255).all(1)
def bones(t):
    """'nose-hump+ .6, eye-scale- .3, round .8' -> names of the shape library with their strength"""
    out={}
    for q in t.split(','):
        n,k=q.split();k=float(k);n=n.replace('+','-incr') if n[-1]=='+' else n[:-1]+'-decr' if n[-1]=='-' else n;g=n.split('-')[0]
        if g in('eye','ear','cheek'):
            for d in 'lr':out[{'eye':'eyes','ear':'ears','cheek':'cheek'}[g]+'/'+d+'-'+n]=k
        elif g in('nose','mouth','chin','neck','forehead','eyebrows','head'):out[g+'/'+n]=k
        else:out['head/head-'+n]=k
    for n in out:assert n in ALLN,n
    return out
ALLN=set(mh.names())
def person(name):
    o=CAST[name];rs=np.random.default_rng(o.get('face',7));more=bones(o['bones']) if 'bones' in o else {}
    for k_,q_ in o.get('more',{}).items():more[k_]=max(q_,more.get(k_,0))
    for t,a in(('head/head-oval',.5),('head/head-round',.45),('head/head-rectangular',.45),('head/head-square',.4),('head/head-invertedtriangular',.4),('head/head-diamond',.3)):more.setdefault(t,a*max(0,rs.random()-.45)*1.6)
    for a,b,k in(('nose/nose-hump-incr','nose/nose-hump-decr',.5),('nose/nose-point-down','nose/nose-point-up',.45),('nose/nose-nostrils-width-incr','nose/nose-nostrils-width-decr',.4),('chin/chin-width-incr','chin/chin-width-decr',.45),('chin/chin-height-incr','chin/chin-height-decr',.35),('mouth/mouth-lowerlip-volume-decr','mouth/mouth-lowerlip-volume-incr',.35),('mouth/mouth-scale-horiz-incr','mouth/mouth-scale-horiz-decr',.4),('forehead/forehead-temple-decr','forehead/forehead-temple-incr',.4),('cheek/*-cheek-bones-incr','cheek/*-cheek-bones-decr',.45),('cheek/*-cheek-volume-incr','cheek/*-cheek-volume-decr',.45),('eyes/*-eye-bag-incr','eyes/*-eye-bag-decr',.4),('eyes/*-eye-scale-incr','eyes/*-eye-scale-decr',.25),('ears/*-ear-scale-incr','ears/*-ear-scale-decr',.4),('ears/*-ear-wing-incr','ears/*-ear-wing-decr',.4),('eyebrows/eyebrows-trans-down','eyebrows/eyebrows-trans-up',.35),('nose/nose-scale-horiz-incr','nose/nose-scale-horiz-decr',.35)):
        q=rs.uniform(-1,1)*k*.7;n_=a if q>0 else b;(a.replace('*','l') in more or b.replace('*','l') in more) or more.setdefault(n_,abs(q))
    for a in('l-eye-height2-decr','r-eye-height2-decr'):more.setdefault('eyes/'+a,.10)
    for n_,k in(('eyes/%s-eye-height1-incr',.22),('eyes/%s-eye-corner1-down',.25),('ears/%s-ear-wing-incr',.3),('cheek/%s-cheek-volume-incr',.25),('cheek/%s-cheek-bones-incr',.2)): # no face is the same on both sides
        n_=n_%'lr'[int(rs.random()<.5)];more[n_]=more.get(n_,0)+rs.uniform(.2,1)*k
    for n_ in('nose/nose-trans-','mouth/mouth-trans-'):n_+=('in','out')[int(rs.random()<.5)];more.setdefault(n_,rs.uniform(.05,.22))
    V=mh.body(o.get('male',1),o.get('age',.55),o.get('muscle',.55),o.get('weight',.52),o.get('height',.55),o.get('race',{'caucasian':1}),more=more)
    N=mh.normals(V,mh.FV);H=Head(V);race=max(o.get('race',{'caucasian':1}),key=lambda k:o.get('race',{'caucasian':1})[k]);dex=[]
    U_='expression/units/'+race+'/'
    for mix in({'eyebrows-*-inner-up':.75,'eyebrows-*-up':.35,'eye-*-opened-up':.9,'mouth-open':.75,'mouth-retraction':.5,'neck-platysma':.6},{'eye-*-closure':1.},{'mouth-open':.55,'mouth-part-later':.2}):
        X=V.copy()
        for k,q in mix.items():
            for s in(('left','right') if '*' in k else ('',)):mh.add(X,U_+k.replace('*',s),q)
        dex.append(X)
    ps=[];hide=np.zeros(mh.NV,bool);prox=[];jj=mh.joints(V);SLEEVE[0]=jj['upperarm01.L____head'];SLEEVE[1]=jj['wrist.L____head']-SLEEVE[0];SLEEVE[1]=SLEEVE[1]/np.linalg.norm(SLEEVE[1])
    def proxy(f,**k):
        p=mh.Proxy(f);co=p.fit(V);m=p.m['material'];c,a=readc(m['diffuse'],k.pop('px',2048));H_=c.shape[0];nf=m.get('normal');n=readn(nf,H_) if nf else slope(blur(lum(c),1.),k.pop('bump',5.));k.pop('bump',0)
        q=Piece(co,p.F,p.U,p.uv,c,a if m['alpha']!='opaque' else None,n,W=p.weights()@M,dx=[p.fit(X)-co for X in dex],name=f,**k);q.p=p;hide[p.dele]=1;prox.append(q);ps.append(q);return q
    for f in o['fit']:
        q=proxy('outfit_'+f,rough=.86);q.isl=q.islands();shape(q,f,o)
    for f in o['fit']:
        q=next(q for q in prox if q.name=='outfit_'+f);isl=q.isl;how={i:h['cloth'] for sel,h in o['paint'].get(f,[]) if 'cloth' in h for i in sel};hang(q,V,N,how,o.get('face',7),o.get('inner',{}).get(f,()),f in o.get('under',{}).values());q._m=q.maps(isl);tid=np.zeros(200,int);kd=np.zeros(200,int);kd[:]=KIND['twill']
        for sel,how in o['paint'].get(f,[]):
            sel=list(range(isl.max()+1)) if sel=='all' else sel
            if 'tint' in how:tid[sel]=how['tint']
            kd[sel]=KIND[how.get('cloth',how.get('kind','twill'))]
            if 'cloth' in how:cloth(q,isl,sel,how['cloth'],o.get('face',7)*13+sel[0],how.get('base',.92),how.get('keep',0.),how.get('wear',1.),how.get('second',0.))
            if 'mul' in how:m=np.isin(q._m[1],sel);q.c[m]=np.clip(q.c[m]*np.array(how['mul'],'f4'),0,1)
            if 'grey' in how:m=np.isin(q._m[1],sel);g=lum(q.c);q.c[m]=np.clip(g[m][:,None]*how['grey'],0,1)
            if 'fn' in how:PAINT[how['fn']](q,np.isin(q._m[1],sel),q._m[0])
        dirt(q,o.get('face',7),*o.get('dirt',(.5,.3,.14)));q.tint=tid[isl];q.kind=kd[isl]
        if o.get('belt') and f=='male_casualsuit01':y=q.co[q.F].mean(1)[:,1];k=(q.tint==2)&(y>y[q.tint==2].max()-.42);q.tint[k]=0;q.kind[k]=KIND['leather']
        sw=o.get('sway',{}).get(f)
        if sw is not None:q.sway[np.unique(q.F[np.isin(isl,sw)])]=1
    for f,sel in o.get('lift',{}).items():
        q=next(q for q in prox if q.name=='outfit_'+f);v=np.unique(q.F[np.isin(q.isl,sel)]);q.co[v]+=mh.normals(q.co,q.F)[v]*.03
    for a,b in o.get('under',{}).items():under(next(q for q in prox if q.name=='outfit_'+a),next(q for q in prox if q.name=='outfit_'+b))
    if o.get('shoes'):proxy('shoes_'+o['shoes'],rough=.55,px=1024,imp=.8,kind=KIND['leather']);prox[-1].c*=np.array(o.get('shoecol',(.62,.58,.55)),'f4')
    import hair;fb=mh.FV[bodyf()];S=hair.Scalp(V,fb,N,H,o.get('face',7));S.M=dict(mouth=(jj['oris05____tail'][1]+jj['oris01____tail'][1])/2,mx=jj['oris07.L____tail'][0]+.05,nose=jj['oris06____head'][1],chin=jj['jaw____tail'][1],lid=jj['orbicularis03.L____tail'][1],ex=jj['eye.L____head'][0]);hs,ho=o.get('hair') or (None,{});rimf=lambda p:H.rim(math.atan2(p[0],p[2]-H.C[2]),.02)-p[1];S.kill=None
    if hs:hair.style(S,hs,ho)
    if o.get('hat'):S.cards=[(a,b,g+4*(rimf(a[0][0])<.05 or max(-rimf(q[0]) for q in a)>.16),h_,u_) for a,b,g,h_,u_ in S.cards]
    if hs or o.get('capline'): # hair colour painted on the scalp below the strands
        ll=(ho or {}).get('line',0.);L_=lambda p:S.line(p,ll);fs=np.nonzero(bodyf()&np.array([L_(p)>-.12 and p[1]>H.eye[1]-1.2 for p in V[mh.FV].mean(1)]))[0]
        if hs=='ring':fs=fs[(V[mh.FV[fs]].mean(1)[:,1]-H.eye[1])/S.k<.74]
        co_,F2,vi=shell(V,fs,.010,N);lv=np.array([min(L_(p),((.66-(p[1]-H.eye[1])/S.k) if hs=='ring' else 9)) for p in co_]);uv2=np.stack([np.arctan2(co_[:,0],co_[:,2]-S.C.z)/(2*math.pi)+.5,(co_[:,1]-co_[:,1].min())/np.ptp(co_[:,1])],1);cx=uv2[F2][:,:,0];wr=np.ptp(cx,axis=1)>.5;U2=np.arange(F2.size).reshape(F2.shape);uv3=uv2[F2].reshape(-1,2).copy();q_=uv3.reshape(-1,4,2);q_[wr]=np.where((q_[wr][:,:,:1]<.5)&(np.arange(2)==0),q_[wr]+[1,0],q_[wr]);uv3=q_.reshape(-1,2)/[1.05,1.02]+[.0,.01];g_=np.random.default_rng(4).random((256,512)).astype('f4');st_=np.clip(.5+(cv2.GaussianBlur(g_,(0,0),sigmaX=.6,sigmaY=5)-.5)*4,0,1);lp=np.zeros((256,512,3),'f4');raster((uv3[U2][:,[[0,1,2],[0,2,3]]].reshape(-1,3,2)*[512,-256]+[0,256]).astype('f8'),np.repeat(lv[F2][:,[[0,1,2],[0,2,3]]].reshape(-1,3,1),3,2).astype('f4'),256,512,lp,np.full((256,512),-1,'i4'),np.zeros(len(F2)*2,'i4'));al=ss(-.05,.15,lp[...,0]-.07+(st_-.5)*.24)*(1. if hs!='ring' else .8);ps.append(Piece(co_,F2,U2,uv3,np.repeat((.30+.42*st_)[...,None],3,2),al,slope(st_,1.2),rough=.62,tint=3,W=(mh.W0@M)[vi],dx=[(X-V)[vi] for X in dex],name='scalp',size=260,flag=1))
    proxy('eyelashes_eyelashes01',rough=.7,px=256,size=40,flag=1);y=proxy('eyes_low-poly',rough=.12,px=512,size=84)if False else None
    y=mh.Proxy('eyes_low-poly');c,_=readc('eyes_%s.png'%o.get('eyes','brown'),512);co=y.fit(V);ps.append(Piece(co,y.F,y.U,y.uv,c,None,np.zeros(c.shape[:2]+(2,),'f4'),rough=.1,W=y.weights()@M,dx=[y.fit(X)-co for X in dex],name='eyes',size=88))
    m_=o.get('male',1)
    if 'balaclava' not in o.get('mask',[]):hair.brows(S,m_,**{**dict(k=1.1 if m_ else .9,w=1. if m_ else .62,high=rs.uniform(-.02,.03),arch=rs.uniform(.3,1.1),slant=rs.uniform(-.05,.05),gap=rs.uniform(-.02,.03)),**o.get('brow',{})})
    for w in o.get('mask',[]):
        kd_=w.rstrip('0123456789')
        if kd_ in('beard','goatee','moustache','full'):hair.beard(S,kd_,{'':1.,'1':.7,'2':1.,'3':1.4}[w[len(kd_):]])
    t=mh.Proxy('teeth_teeth_shape01');c,_=readc('teeth_teeth_shape01.png',512);co=t.fit(V);ps.append(Piece(co,t.F,t.U,t.uv,c*.8,None,np.zeros(c.shape[:2]+(2,),'f4'),rough=.3,W=t.weights()@M,dx=[t.fit(X)-co for X in dex],name='teeth',size=40))
    # body: only what can be seen
    bod=bodyf();ctr=V[mh.FV].mean(1);G=[q for q in prox if q.name.startswith(('outfit','shoes'))];A=np.concatenate([q.co[tris(q.F)] for q in G]);E1=A[:,1]-A[:,0];E2=A[:,2]-A[:,0];A0=A[:,0];hid=hide.copy()
    if o.get('cover',1):
        tr=cKDTree(A.mean(1));vi=np.unique(mh.FV[bod]);vi=vi[(V[vi,1]<H.eye[1]-1.6)]
        near=tr.query_ball_point(V[vi],.75);N=np.asarray(N,'f8')
        for i,nn in zip(vi,near):
            if hid[i] or not nn:continue
            nn=np.array(nn)
            if ray(V[i]-N[i]*.02,N[i],A0[nn],E1[nn],E2[nn],.42)<.42:
                t1=np.cross(N[i],[0,1,0]) if abs(N[i][1])<.9 else np.array([1.,0,0]);t1/=np.linalg.norm(t1);t2=np.cross(N[i],t1);far=np.array(tr.query_ball_point(V[i],1.5))
                if all(ray(V[i]-N[i]*.02,(N[i]*.62+(t1*math.cos(a)+t2*math.sin(a))*.785),A0[far],E1[far],E2[far],1.3)<1.3 for a in np.arange(6)*math.pi/3):hid[i]=1
    show=bod&~hid[mh.FV].all(1)
    sk=o['skin'];c,_=readc('skin_'+sk+'.jpg',2048);Q0,own0=Piece(V,mh.FV[show],mh.FU[show],mh.UV,c,None,None).maps();g=lum(c);P=mh.UV[mh.FU]
    n=slope(g-blur(g,9),7.);tg=SKIN_T['african' if 'african' in sk else 'female' if 'female' in sk else 'male'];fr_=(own0>=0)&(np.abs(Q0[...,1]-H.eye[1]+.12)<.62)&(Q0[...,2]>H.C[2]+.30)&(np.abs(Q0[...,0])<.55);md=np.median(c[fr_],axis=0);lr=(lum(c)/lum(md[None,None])[0,0])[...,None];c=np.clip((np.array(tg,'f4')/255*np.clip(lr,.02,3)**.82+(c-md*lr)*.42)*np.array(o.get('tone',(1,1,1)),'f4'),0,1).astype('f4');F2_,U2_,uv2_,MS=smooth(mh.FV[show],mh.FU[show],mh.UV,len(V));NB_=MS@np.asarray(N,'f8');NB_/=np.maximum(np.linalg.norm(NB_,axis=1,keepdims=True),1e-9);body=Piece(MS@V,F2_,U2_,uv2_,c,None,n,rough=.56,tint=5,W=MS@(mh.W0@M),dx=[MS@(X-V) for X in dex],name='body',imp=1.45,kind=1);body._m=body.maps();Q,own=body._m;ey=H.eye[1];fz=Q[...,2]>H.C[2]+.25;tz=np.exp(-((Q[...,1]-ey-.45)/.35)**2-(Q[...,0]/.42)**2)*fz+np.exp(-((Q[...,1]-ey+.35)/.25)**2-(Q[...,0]/.15)**2)*fz;lip=np.exp(-(Q[...,0]/.26)**2-((Q[...,1]-ey+1.0)/.075)**2)*fz;hd=ss(5.6,5.9,Q[...,1]);body.r[:]=.60-.06*hd-.10*np.clip(tz,0,1)-.20*lip+.10*(noise(2048,2048,14,9,3)-.5)+.05*(g<np.median(g[own>=0])*.8);cv_=blur(g,1.5)-blur(g,9);body.o[:]=np.clip(1+cv_*5,.55,1);c*=(1-.10*ss(.02,.09,-cv_))[...,None]
    flush=np.exp(-((np.abs(Q[...,0])-.42)/.22)**2-((Q[...,1]-H.eye[1]+.42)/.28)**2)*(Q[...,2]>H.C[2]+.3)+np.exp(-(Q[...,0]/.13)**2-((Q[...,1]-H.eye[1]+.38)/.2)**2)*(Q[...,2]>H.C[2]+.4);c[:]=c*(1-flush[...,None]*np.array([.0,.10,.10],'f4')*o.get('flush',1))
    if hs or o.get('capline'): # roots under the skin and the first fine hairs: the hairline fades out
        an_=np.abs(np.arctan2(Q[...,0],Q[...,2]-S.C.z));lt=(Q[...,1]-ey)/S.k-np.interp(an_,hair.HA,hair.HZ)-(ho or {}).get('line',0.)-.22*(ho or {}).get('recede',0)*ss(.2,.75,np.abs(Q[...,0]))*ss(.3,.8,Q[...,2]-S.C.z);lt=np.minimum(lt,.56-(Q[...,1]-ey)/S.k)-.06 if hs=='ring' else lt
        rr_=np.random.default_rng(8).random(c.shape[:2]).astype('f4');fn_=np.clip(.5+(blur(rr_,.7)-.5)*2.,0,1);sc_=ss(-.08,.20,lt+(fn_-.5)*.12)*(own>=0)*(Q[...,1]>ey-1.15);c[:]=c*(1-sc_[...,None]*np.array([.62,.60,.57],'f4')*(.8+.35*fn_[...,None]));body.r[:]=body.r+.12*sc_
    if S.cards:
        import hair,hairocc;hx=S.mesh=hair.mesh(S,None);b_=np.unique(mh.FV[bodyf()]);b_=b_[V[b_,1]>H.eye[1]-2.6];vol=hairocc.Volume(hx,V[b_].astype('f8'),N[b_],np.clip((np.minimum(hx['U'][hx['F'].reshape(-1,2,3)[:,0,0],0],hx['U'][hx['F'].reshape(-1,2,3)[:,0,1],0])*8).astype(int),0,7));A_,B_=vol.at(hx['P'],hx['N']);hx['X'][:,0]=np.clip(A_*1.9,0,1);hx['N']=np.clip(B_*1.15,-1,1).astype('f4')
        # contact shadow of the hair on the skin, per texel (a quarter of the texels, then smoothed up)
        sm=(own[::2,::2]>=0)&(Q[::2,::2,1]>H.eye[1]-2.2);nq=np.zeros((2048,2048,3),'f4');t_=tris(body.F);tu=tris(body.U);raster((body.uv[tu]*[2048,-2048]+[0,2048]).astype('f8'),NB_[t_].astype('f4'),2048,2048,nq,np.full((2048,2048),-1,'i4'),np.zeros(len(t_),'i4'));q_=Q[::2,::2][sm];m_=nq[::2,::2][sm];m_=m_/np.maximum(np.linalg.norm(m_,axis=1,keepdims=True),1e-6);A2,_=vol.at(q_,m_,rays=36,far=.9,cosw=True,free=.12,kappa=.75,near=0.);oc=np.ones(sm.shape,'f4');oc[sm]=A2;oc=cv2.resize(cv2.GaussianBlur(oc,(0,0),1.1),(2048,2048),interpolation=cv2.INTER_LINEAR);body.o*=np.clip(oc*1.06,.05,1);under_=np.clip(1-oc,0,1)[...,None];c[:]=c*(1-under_*np.array([.34,.42,.46],'f4')) # what gets through has crossed skin and hair: warmer and darker
    st=o.get('stubble',0)
    fm=lambda y0,y1,w:ss(y0-.12,y0+.02,Q[...,1])*ss(y1+.12,y1-.02,Q[...,1])*w
    if st:
        r=np.random.default_rng(3);sp=blur(r.random(c.shape[:2]).astype('f4'),.7);jaw=ss(H.eye[1]-.62,H.eye[1]-.85,Q[...,1])*ss(H.eye[1]-1.75,H.eye[1]-1.35,Q[...,1])*ss(H.C[2]-.38,H.C[2]+.12,Q[...,2])*(1-np.exp(-(Q[...,0]/.27)**2-((Q[...,1]-H.eye[1]+.78)/.075)**2));k=(st*jaw*(.35+.9*ss(.5,.58,sp)))[...,None]*(own>=0)[...,None];c[:]=c*(1-k*.75)+np.array(o.get('stubcol',(.16,.13,.11)),'f4')*k*.75
    if o.get('grime'):k=(o['grime']*ss(.42,.95,noise(2048,2048,60,5,4))*(1-.7*ss(H.eye[1]-1.5,H.eye[1]-1.1,Q[...,1])))[...,None];c[:]=c*(1-k)+np.array([.16,.11,.08],'f4')*k
    body.thin=MS@thin(V,H);ps.insert(0,body)
    # hats, masks and beards
    HW=np.zeros(len(B),'f4');HW[BI['Head']]=1;SK=dict(crown='straw' if o.get('hat')=='straw' else 'felt' if o.get('hat') in('stetson','fedora') else 'twill',brim='straw' if o.get('hat')=='straw' else 'felt',band='leather',bill='twill',button='twill',shell='leather',shield='leather')
    def own_(parts,paint,tints,rough,sizes):
        for (co,F,U,uv),k in parts:
            s=sizes.get(k,160);h=int(s*o.get('ar',{}).get(k,.5));c,a=paint(k,h*2,s*2);ps.append(Piece(co,F,U,uv,c,a,slope(blur(lum(c),1),2.),rough=rough.get(k,.8),tint=tints.get(k,0),part=1,W=np.tile(HW,(len(co),1)),dx=None,name='own_'+k,size=s,flag=2,kind=KIND[SK.get(k,'plain')]))
    hat=o.get('hat')
    if hat:
        import wear;parts,paint,tints,rough,sizes=wear.make(hat,H,o,dict(cap=cap,brimmed=brimmed,helmet=helmet,grid=grid,noise=noise,ss=ss,srgb=srgb,blur=blur,weave=weave));own_(parts,paint,tints,rough,sizes)
    if o.get('mask'):
        import wear
        for w in o['mask']:
            if w.rstrip('0123456789') in('beard','goatee','moustache','full'):continue
            fs,off,c,edge,tint,rough,sz=wear.mask(w,V,N,H,mh,dict(noise=noise,ss=ss,srgb=srgb,blur=blur,weave=weave));co,F,vi=shell(V,fs,off,N);u=wear.wrapuv(co,H);co[:,0]=np.where((w=='balaclava')&(np.abs(co[:,0])>.74)&(np.abs(co[:,1]-H.eye[1]+.15)<.62),np.sign(co[:,0])*(.74+(np.abs(co[:,0])-.74)*.22),co[:,0]);co=wear.tent(co,F,V[mh.FV[fs]],H,dict(bandana=60,balaclava=14)[w],ray,tris);F,Um,u,MM=smooth(F,F,u,len(co));co=MM@co;ev=edge(co);kp=ev[F].mean(1)>0;na=np.bincount(F.ravel(),minlength=len(co));nk=np.bincount(F[kp].ravel(),minlength=len(co));bd=np.nonzero((nk>0)&(nk<na))[0];nm=mh.normals(co,F)[bd]
            for _ in range(5): # the hem: border points slide over the face to the exact edge
                p_=co[bd];g_=np.stack([(edge(p_+d_)-edge(p_-d_))/.02 for d_ in np.eye(3)*.01],1);g_-=nm*(g_*nm).sum(1,keepdims=True);st_=-(edge(p_)/np.maximum((g_**2).sum(1),.15))[:,None]*g_;ln=np.linalg.norm(st_,axis=1,keepdims=True);co[bd]=p_+st_*np.minimum(1,.05/np.maximum(ln,1e-9))
            F,Um=F[kp],Um[kp];h_,w_=c.shape[:2];pm=np.zeros((h_,w_,3),'f4');raster((u[Um][:,[[0,1,2],[0,2,3]]].reshape(-1,3,2)*[w_,-h_]+[0,h_]).astype('f8'),co[F][:,[[0,1,2],[0,2,3]]].reshape(-1,3,3).astype('f4'),h_,w_,pm,np.full((h_,w_),-1,'i4'),np.zeros(len(F)*2,'i4'));e_=edge(pm.reshape(-1,3)).reshape(h_,w_);a=None;c=c*(1-.35*np.exp(-((e_-.035)/.012)**2))[...,None];c=c.astype('f4');ps.append(Piece(co,F,Um,u,c,a,slope(blur(lum(c),1),3.),rough=rough,tint=tint,W=MM@(mh.W0@M)[vi],dx=[MM@((X-V)[vi]*.8) for X in dex],name='mask_'+w,size=sz,flag=1,kind=KIND['jersey' if w=='balaclava' else 'flannel']))
            gone_=np.zeros(mh.NV,bool);cv_=V[vi];gone_[vi]=(edge(cv_)>(.20 if w=='bandana' else .12))&((np.abs(cv_[:,0])<.72)|(w=='balaclava'));q=ps[0];gone=((MS@gone_.astype('f8'))>.985)[q.F].all(1);q.F,q.U=q.F[~gone],q.U[~gone]
    if o.get('extra'):
        import wear
        for w in o['extra']:
            co,F,U,uv,c,a,tint,rough,sz,Wt=wear.extra(w,V,H,mh,[q for q in ps if q.name.startswith(('outfit','body'))],dict(noise=noise,ss=ss,srgb=srgb,blur=blur,weave=weave,grid=grid,ray=ray,tris=tris,HW=HW));ps.append(Piece(co,F,U,uv,c,a,slope(blur(lum(c),1),2.),rough=rough,tint=tint,W=Wt,name='extra_'+w,size=sz,flag=2,part={'glasses':2,'apron':3}.get(w,0),kind=KIND[dict(apron='canvas',dutybelt='leather',badge='metal',glasses='plain',airtank='metal').get(w,'plain')],metal=dict(badge=1.,glasses=.0,airtank=.0).get(w,0)));ps[-1].sway[:]=w=='apron'
    return V,ps,H,S
def atlas(ps):
    """cuts all pictures into islands and packs them into one square"""
    ch=[]
    for pi,q in enumerate(ps):
        H,W=q.c.shape[:2];isl=q.islands();g=256;own=np.full((g,g),-1,'i4');par=list(range(isl.max()+1))
        def root(i):
            while par[i]!=i:i=par[i]
            return i
        T=q.uv[q.U];lo=T.min(1);hi=T.max(1)
        if q.flag==1 or q.size:par=[0]*len(par)
        else:
            for k in range(isl.max()+1):
                own2=np.full((g,g),-1,'i4');t=T[isl==k][:,[[0,1,2],[0,2,3]]].reshape(-1,3,2)*[g,-g]+[0,g];raster(t,np.zeros((len(t),3,1),'f4'),g,g,np.zeros((g,g,1),'f4'),own2,np.zeros(len(t),'i4'));m=own2>=0;o=own[m];o,c=np.unique(o[o>=0],return_counts=True)
                for i,n in zip(o,c):
                    if n>max(4,.12*m.sum()):par[root(k)]=root(i)
                own[m&(own<0)]=k
        r=np.array([root(k) for k in range(len(par))])[isl]
        for k in np.unique(r):
            f=r==k;a=lo[f].min(0);b=hi[f].max(0);P=q.co[q.F[f]];Aw=(np.linalg.norm(np.cross(P[:,2]-P[:,0],P[:,3]-P[:,1]),axis=1)/2).sum();t=T[f];Au=(np.abs((t[:,2]-t[:,0])[:,0]*(t[:,3]-t[:,1])[:,1]-(t[:,2]-t[:,0])[:,1]*(t[:,3]-t[:,1])[:,0])/2).sum();px=np.array([(b[0]-a[0])*W,(b[1]-a[1])*H])
            if px.min()<.6 or Au<1e-9:px=np.maximum(px,1)
            sc=q.size/max(px) if q.size else math.sqrt(Aw/max(Au*W*H,1e-6))*q.imp*((2.5 if P[:,:,2].mean()>0 and np.ptp(P[:,:,1])>1.2 else .55) if q.name=='body' and P[:,:,1].mean()>5.5 else 1)
            ch.append(dict(p=pi,f=f,a=a,b=b,px=px,sc=sc,fix=bool(q.size)))
    def pack(k):
        R=[]
        for i,c in enumerate(ch):s=min(1.,c['sc'] if c['fix'] else c['sc']*k);w,h=np.maximum(np.ceil(c['px']*s),2).astype(int)+6;R.append((h,w,i,s))
        R.sort(key=lambda r:(-r[0],-r[1]));sky=[[0,0,SZ]];pos={}
        for h,w,i,s in R:
            best=None
            for a in range(len(sky)):
                x=sky[a][0]
                if x+w>SZ:break
                y=0;b=a;rest=w
                while rest>0:y=max(y,sky[b][1]);rest-=sky[b][2];b+=1
                if y+h<=SZ and (best is None or y<best[0]):best=(y,x)
            if best is None:return None
            y,x=best;pos[i]=(x,y,w,h,s);new=[]
            for s0,s1,s2 in sky:
                if s0+s2<=x or s0>=x+w:new.append([s0,s1,s2]);continue
                if s0<x:new.append([s0,s1,x-s0])
                if s0+s2>x+w:new.append([x+w,s1,s0+s2-x-w])
            new.append([x,y+h,w]);sky=sorted(new)
        return pos
    lo,hi=1.,200.;best=None
    for _ in range(18):
        m=math.sqrt(lo*hi);r=pack(m)
        if r:best=r;lo=m
        else:hi=m
    C=np.zeros((SZ,SZ,4),'f4');C[...,3]=1;Nn=np.zeros((SZ,SZ,4),'f4');Nn[...,2:]=1;done=np.zeros((SZ,SZ),bool);UVs=[np.zeros((len(q.F),4,2)) for q in ps]
    for i,c in enumerate(ch):
        q=ps[c['p']];H,W=q.c.shape[:2];x,y,w,h,s=best[i];x0=c['a'][0]*W;y0=(1-c['b'][1])*H;iw,ih=w-6,h-6;kx,ky=iw/c['px'][0],ih/c['px'][1]
        # source window with the 3 texel border
        X0,Y0=x0-3/kx,y0-3/ky;X1,Y1=x0+(iw+3)/kx,y0+(ih+3)/ky;xi=np.clip(np.arange(int(math.floor(X0)),int(math.ceil(X1))+1),0,W-1);yi=np.clip(np.arange(int(math.floor(Y0)),int(math.ceil(Y1))+1),0,H-1);src=q.c[np.ix_(yi,xi)];nn=np.concatenate([q.n[np.ix_(yi,xi)],q.r[np.ix_(yi,xi)][...,None],q.o[np.ix_(yi,xi)][...,None]],-1);al=q.a[np.ix_(yi,xi)] if q.a is not None else None
        if q.flag!=1 and not q.size:
            t=q.uv[q.U[c['f']]][:,[[0,1,2],[0,2,3]]].reshape(-1,3,2)*[W,-H]+[0,H]-[xi[0] if X0>=0 else math.floor(X0),yi[0] if Y0>=0 else math.floor(Y0)];ow=np.full(src.shape[:2],-1,'i4');raster(t.astype('f8'),np.zeros((len(t),3,1),'f4'),*src.shape[:2],np.zeros(src.shape[:2]+(1,),'f4'),ow,np.zeros(len(t),'i4'));mk=ow>=0;src=fill(src,mk);nn=fill(nn,mk)
        elif al is not None:src=fill(src,al>.4)
        mx=np.float32([[ (xi.size and 1)*w/(X1-X0),0,-(X0-math.floor(X0))*w/(X1-X0)],[0,h/(Y1-Y0),-(Y0-math.floor(Y0))*h/(Y1-Y0)]])
        def put(a):
            sg=max(0,.42*max((X1-X0)/w,(Y1-Y0)/h)-.3);a=blur(a,sg) if sg>.25 else a.astype('f4');yy,xx=np.mgrid[0:h,0:w].astype('f4');return cv2.remap(a,(X0-math.floor(X0)+(xx+.5)*(X1-X0)/w-.5).astype('f4'),(Y0-math.floor(Y0)+(yy+.5)*(Y1-Y0)/h-.5).astype('f4'),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        C[y:y+h,x:x+w,:3]=put(src);Nn[y:y+h,x:x+w]=put(nn);done[y:y+h,x:x+w]=1
        if al is not None:a=put(al);C[y:y+h,x:x+w,3]=np.clip((a-.5)*1.5+.55,0,1)
        t=q.uv[q.U[c['f']]];UVs[c['p']][c['f']]=np.stack([(x+3+(t[...,0]*W-x0)*kx)/SZ,(y+3+((1-t[...,1])*H-y0)*ky)/SZ],-1)
    C=np.where(done[...,None],C,.0);C[...,3]=np.where(done,C[...,3],1);return C,Nn,UVs,lo
def ao(co,F,N,n=40):
    import bpy # brings mathutils along
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    t=tris(F);T=BVHTree.FromPolygons(co.tolist(),t.tolist());i=np.arange(n)+.5;ph=np.arccos(1-2*i/n);th=math.pi*(1+5**.5)*i;D=np.stack([np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)],1);A=np.ones(len(co))
    for v in range(len(co)):
        nn=N[v];p=Vector(co[v]+nn*.03);c=D@nn;s=0.;w=0.
        for d,k in zip(D,c):
            if k>.08:
                q=T.ray_cast(p,Vector(d),6.);w+=k;s+=k*(1 if q[0] is None else min(1,q[3]/6.)**.6)
        A[v]=s/max(w,1e-6)
    return A
def chains(ps,S,V,J,hx):
    """parts that swing: skirts, aprons and coat tails hang on eight short chains round the hips, long hair on its own"""
    names=[];par=[];jt=[];ends=[];hip=J[BI['Hips']];wy=hip[1]+.30
    sw=[q for q in ps if q.sway.any()]
    if sw:
        A=np.concatenate([q.co[(q.sway>0)&np.isin(np.arange(len(q.co)),q.F)] for q in sw]);A=A[A[:,1]<wy+.1];an=np.arctan2(A[:,0],A[:,2]-hip[2]);rd=np.hypot(A[:,0],A[:,2]-hip[2]);full=len(A)>30;node=[];lows=[]
        for c in range(8):
            a=c*math.pi/4;d=np.abs((an-a+math.pi)%(2*math.pi)-math.pi);m=d<.45
            if m.sum()<4:m=d<.8
            if m.sum()<4:node.append(None);continue
            yb=A[m,1].min();lows.append(yb);u=np.array([math.sin(a),0,math.cos(a)]);r0=rd[m&(A[:,1]>wy-.5)].mean() if (m&(A[:,1]>wy-.5)).any() else rd[m].mean();r1=rd[m&(A[:,1]<yb+.6)].mean();L=wy-yb;node.append([hip*[1,0,1]+u*(r0+(r1-r0)*t)+[0,wy-L*t,0] for t in(0,.5,1.)])
        yb=min(lows);idx=[]
        for c in range(8):
            if node[c] is None:idx.append(None);continue
            b=len(B)+len(names);idx.append(b);names+=['Sk%da'%c,'Sk%db'%c];par+=[0,b];jt+=[node[c][0],node[c][1]];ends.append(dict(b=[b,b+1],end=node[c][2],k='cloth',col=c))
        for q in sw:
            W=np.concatenate([q.W,np.zeros((len(q.co),64-q.W.shape[1]),'f4')],1)
            for i in np.nonzero((q.sway>0)&(q.co[:,1]<wy))[0]:
                p=q.co[i];a=(math.atan2(p[0],p[2]-hip[2])/(math.pi/4))%8;c0=int(a)%8;f=a-int(a);t=0;w=np.zeros(64,'f4')
                for c,k in((c0,1-f),((c0+1)%8,f)):
                    if idx[c] is None:continue
                    L=node[c][0][1]-node[c][2][1];z=(wy-p[1])/max(L,.2)*2;m=float(ss(.75,1.25,z));w[idx[c]]+=k*(1-m);w[idx[c]+1]+=k*m
                if w.sum()<.01:continue
                k=float(ss(0,.45,wy-p[1]));W[i]=W[i]*(1-k)+w/w.sum()*k
            q.W=W
    if hx is not None and len(hx['P']):
        g=hx['X'][:,2].astype(int);W=np.zeros((len(g),64),'f4');W[:,BI['Head']]=1;P=hx['P'];hx['W']=W
        for grp in(1,2):
            for sd in((0,) if grp==2 else (0,) if S.kind in('pony','mullet') else (1,-1)):
                m=(g==grp)&((P[:,0]*sd>0) if sd else True)
                if m.sum()<40:continue
                y1=S.tie.y-.05 if S.kind=='pony' else S.E-.55*S.k;y0=np.percentile(P[m,1],4);ns=3 if S.kind=='pony' else 2
                if y1-y0<.5:continue
                pt=[];
                for i in range(ns+1):
                    y=y1+(y0-y1)*i/ns;n=m&(np.abs(P[:,1]-y)<.22);pt.append(P[n].mean(0)*[1,0,1]+[0,y,0] if n.any() else pt[-1]-[0,(y1-y0)/ns,0])
                b=len(B)+len(names)
                for i in range(ns):names.append('Hr%d%s%d'%(grp,'abc'[sd],i));par.append(BI['Head'] if i==0 else b+i-1);jt.append(pt[i])
                ends.append(dict(b=list(range(b,b+ns)),end=pt[-1],k='hair',col=-1));z=np.clip((y1-P[m,1])/(y1-y0),-.2,1)*ns;w=np.zeros((m.sum(),64),'f4')
                for i in range(ns):w[:,b+i]=np.clip(np.minimum(z-i+.5,1),0,1)*np.clip(np.minimum(i+1.5-z,1) if i<ns-1 else 1,0,1)
                hd=np.clip(.5-z*1.6,0,1);w[:,BI['Head']]=hd*1.;w/=w.sum(1,keepdims=True);W[np.nonzero(m)[0]]=w
    return names,par,jt,ends
def make(name):
    import hair
    V,ps,H,S=person(name);C,Nn,UVs,dens=atlas(ps);foot=min(q.co[np.unique(q.F),1].min() for q in ps if len(q.F));J=skeleton(V);hx=S.mesh if S.cards else None;o_=CAST[name]
    if hx is not None: # brows and beard follow the face
        X=[q for q in ps if q.name=='body'][0];face=hx['X'][:,2]==3;hx['M']=np.zeros((len(face),3,3));vis=np.unique(mh.FV[bodyf()]);_,i=cKDTree(V[vis]).query(hx['P'][face]);hx['M'][face]=np.stack([d[vis[i]] for d in X.dx],1)
    nm,pr,jt,ends=chains(ps,S,V,J,hx);nb_=len(B)+len(nm)
    P,Nq,UQ,W,E,R,FQ,PN=[],[],[],[],[],[],[],[];o=0;allco=[];allF=[];k=0
    for q in ps:allF.append(q.F+k);allco.append(q.co);k+=len(q.co)
    aco=np.concatenate(allco);aF=np.concatenate(allF);aN=mh.normals(aco,aF);used=np.unique(aF);AO=np.ones(len(aco));AO[used]=ao(aco,aF,aN)[used];k=0
    adj=coo_matrix((np.ones(len(aF)*4),(aF.ravel(),aF[:,[1,2,3,0]].ravel())),(len(aco),)*2).tocsr();adj=adj+adj.T;dg=np.maximum(np.asarray(adj.sum(1)).ravel(),1)
    for _ in range(2):AO=.5*AO+.5*(adj@AO)/dg
    for pi,(q,uv) in enumerate(zip(ps,UVs)):
        if not len(q.F):k+=len(q.co);continue
        cv=q.F.ravel();cu=uv.reshape(-1,2);e4=lambda a:np.repeat(a,4) if np.ndim(a) else np.full(len(cv),a);tn=e4(q.tint);kd=e4(q.kind)+16*q.part;key=np.concatenate([cv[:,None],np.round(cu*SZ*8).astype(int),tn[:,None],kd[:,None]],1);u,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.reshape(-1,4);vi=cv[ix];w=np.zeros((len(vi),80),'f4');w[:,:q.W.shape[1]]=q.W[vi];mt=q.thin[vi] if hasattr(q,'thin') else np.full(len(vi),float(q.metal))
        P.append(q.co[vi]);Nq.append(aN[k+vi]);UQ.append(cu[ix]);R.append(np.stack([AO[k+vi],tn[ix],kd[ix],mt],1));W.append(w);E.append(np.stack([d[vi] for d in q.dx],1) if q.dx is not None else np.zeros((len(vi),3,3)));t=tris(inv);FQ.append(t+o);PN.append([q.name,len(t)]);o+=len(vi);k+=len(q.co)
    P,W,E=np.concatenate(P),np.concatenate(W),np.concatenate(E);S_=lambda a:(np.asarray(a)-[0,foot,0])*.1
    def four(W):top=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,top,1);return top,w/np.maximum(w.sum(1,keepdims=True),1e-6)
    top,w=four(W);nh=len(hx['P']) if hx is not None else 0
    h=dict(name=name,bones=B+nm,par=PAR+pr,joints=np.round(S_(np.concatenate([J,np.array(jt).reshape(-1,3)])),4).tolist(),chains=[dict(b=e['b'],end=np.round(S_(e['end']),4).tolist(),k=e['k'],col=e['col']) for e in ends],nv=len(P),nt=int(sum(len(f) for f in FQ)),nh=nh,nc=len(hx['F']) if nh else 0,cards=hx['cards'].tolist() if nh else [],eye=np.round(S_(H.eye),4).tolist(),top=round(float((H.top-foot)*.1),3),height=round(float((P[:,1].max()-foot)*.1),3),tints=o_.get('tints',{}),pair=o_.get('pair',0),male=o_.get('male',1),kinds=o_.get('kinds',[]),dens=round(dens*10,1),radii=limbs(V,J),parts=PN);js=json.dumps(h).encode();js+=b' '*(-len(js)%4)
    with open(WORK+name+'.raw','wb') as f:
        f.write(np.uint32([len(js)]).tobytes()+js);wr=lambda *A:[f.write(np.asarray(a).astype('<f4').tobytes()) for a in A];wi=lambda *A:[f.write(np.asarray(a).astype('<u4').tobytes()) for a in A]
        wr(S_(P),np.concatenate(Nq),np.concatenate(UQ),np.concatenate(R),w,E.reshape(-1,9)*.1);wi(top,np.concatenate(FQ))
        if nh:t2,w2=four(hx['W']);wr(S_(hx['P']),hx['S']*.1,hx['N'],hx['T'],hx['U'],hx['X'],w2,hx['M'].reshape(-1,9)*.1);wi(t2,hx['F'])
    from PIL import Image
    c=(np.clip(C,0,1)*255+.5).astype('u1');Image.fromarray(c,'RGBA').save(OUT+name+'_c.webp',quality=86,method=5,alpha_quality=80,exact=True);z=Nn.copy();z[...,:2]=z[...,:2]*.5+.5;Image.fromarray((np.clip(z,0,1)*255+.5).astype('u1'),'RGBA').save(OUT+name+'_n.webp',quality=84,method=5,alpha_quality=70,exact=True);Image.fromarray(c[...,:3]).save(WORK+name+'_atlas.png')
    print(name,'tris',h['nt'],'verts',len(P),'hair',h['nc'],'height',h['height'],'texels/dm %.0f'%dens,'chains',len(ends),[(q.name,len(q.F)) for q in ps],flush=True)
def limbs(V,J):
    """thickness of legs and torso in metres, for cloth that must not pass through them"""
    f=lambda a,b,t:float(np.median(np.sort(np.linalg.norm(np.cross(V-J[BI[a]],(J[BI[b]]-J[BI[a]])/np.linalg.norm(J[BI[b]]-J[BI[a]])),axis=1)[np.abs((V-J[BI[a]])@((J[BI[b]]-J[BI[a]])/np.linalg.norm(J[BI[b]]-J[BI[a]]))-t*np.linalg.norm(J[BI[b]]-J[BI[a]]))<.15])[:40])*.1);return [round(f('LeftUpLeg','LeftLeg',.3),3),round(f('LeftUpLeg','LeftLeg',.9),3),round(f('LeftLeg','LeftFoot',.5),3)]
if __name__=='__main__':
    names=sys.argv[1:] or list(CAST)
    for n in names:make(n)
