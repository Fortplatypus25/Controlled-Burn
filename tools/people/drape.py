"""Hangs the clothes on the bodies: every garment is refined and simulated as cloth (position based dynamics with stretch, shear and bending),
so that it sags, bunches up at elbows and knees and gets real folds. Gives back the settled garment and its folds as a normal map."""
import numpy as np,numba as nb,math
from scipy.spatial import cKDTree
def subdiv(co,F,U,uv):
    """one Catmull-Clark step; old vertices keep their numbers"""
    D=co.shape[1];n=len(co);nf=len(F);E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,3]],F[:,[3,0]]]);E.sort(1);u,inv,cnt=np.unique(E[:,0]*n+E[:,1],return_inverse=True,return_counts=True);e=np.stack([u//n,u%n],1);ne=len(e);fp=co[F].mean(1);ei=inv.reshape(4,nf).T
    bd=cnt==1;s=np.zeros((ne,D));np.add.at(s,ei.ravel(),np.repeat(fp,4,0));mid=(co[e[:,0]]+co[e[:,1]])/2;ep=np.where(bd[:,None],mid,(co[e[:,0]]+co[e[:,1]]+s)/4)
    val=np.zeros(n);np.add.at(val,e.ravel(),1);Q=np.zeros((n,D));k=np.zeros(n);np.add.at(Q,F.ravel(),np.repeat(fp,4,0));np.add.at(k,F.ravel(),1);R=np.zeros((n,D));np.add.at(R,e[:,0],mid);np.add.at(R,e[:,1],mid);v_=np.maximum(val,1)[:,None];new=(Q/np.maximum(k,1)[:,None]+2*R/v_+(v_-3)*co)/v_
    be=e[bd];B=np.zeros((n,D));bc=np.zeros(n);np.add.at(B,be[:,0],co[be[:,1]]);np.add.at(B,be[:,1],co[be[:,0]]);np.add.at(bc,be.ravel(),1);isb=bc>0;ok=bc==2;new[isb]=co[isb];new[ok]=.75*co[ok]+.125*B[ok];new[val==0]=co[val==0]
    P=np.concatenate([new,ep,fp]);o=n+ne;f=np.arange(nf)+o;G=[]
    for c in range(4):G.append(np.stack([F[:,c],n+ei[:,c],f,n+ei[:,(c+3)%4]],1))
    # the pictures' corners are split evenly
    m=len(uv);UE=np.concatenate([U[:,[0,1]],U[:,[1,2]],U[:,[2,3]],U[:,[3,0]]]);UE.sort(1);uu,ui=np.unique(UE[:,0]*m+UE[:,1],return_inverse=True);ue=np.stack([uu//m,uu%m],1);ui=ui.reshape(4,nf).T;UV=np.concatenate([uv,uv[ue].mean(1),uv[U].mean(1)]);fo=np.arange(nf)+m+len(ue);H=[]
    for c in range(4):H.append(np.stack([U[:,c],m+ui[:,c],fo,m+ui[:,(c+3)%4]],1))
    return P,np.concatenate(G),np.concatenate(H),UV,np.tile(np.arange(nf),4)
@nb.njit(cache=True,fastmath=True)
def solve(P,V,w,I,J,L,K,q,n,lo,hi,g,sub,dt,fr):
    """`sub` small steps between two searches for the nearest skin"""
    m=len(P);X=P.copy();dx=0.
    for _ in range(sub):
        for i in range(m):
            for c in range(3):X[i,c]=P[i,c]
            if w[i]==0:continue
            V[i,1]-=g*dt
            for c in range(3):V[i,c]*=.985;P[i,c]+=V[i,c]*dt
        for k in range(len(I)):
            a,b=I[k],J[k];wa,wb=w[a],w[b]
            if wa+wb==0:continue
            x=P[a,0]-P[b,0];y=P[a,1]-P[b,1];z=P[a,2]-P[b,2];d=math.sqrt(x*x+y*y+z*z)+1e-9;s=(d-L[k])/(d*(wa+wb+K[k]/(dt*dt)));P[a,0]-=x*s*wa;P[a,1]-=y*s*wa;P[a,2]-=z*s*wa;P[b,0]+=x*s*wb;P[b,1]+=y*s*wb;P[b,2]+=z*s*wb
        for i in range(m):
            if w[i]==0:continue
            d=(P[i,0]-q[i,0])*n[i,0]+(P[i,1]-q[i,1])*n[i,1]+(P[i,2]-q[i,2])*n[i,2];e=lo[i]-d if d<lo[i] else hi[i]-d if d>hi[i] else 0.
            if e!=0:
                for c in range(3):P[i,c]+=n[i,c]*e
                if d<lo[i]: # cloth clings to the skin it lies on
                    for c in range(3):X[i,c]+=(P[i,c]-X[i,c])*fr
        for i in range(m):
            for c in range(3):V[i,c]=(P[i,c]-X[i,c])/dt
def normals(P,F):
    t=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]);c=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]]);n=np.zeros_like(P);[np.add.at(n,t[:,k],c) for k in range(3)];return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def drape(co,F,U,uv,body,bn,loose,pin,axis=None,along=None,seed=1,target=26000,time=1.0,inner=None,gravity=30.,stiff=None,settle=.55,floor=None):
    """co in decimetres; body points and their normals; loose: extra cloth per vertex (0.04 = four percent); pin: 1 = held, 0 = free;
    axis: direction of the limb, along: extra cloth in that direction; stiff: 1 = heavy cloth with few broad folds"""
    n0=len(co);P,F_,U_,uv_,src=co,F,U,uv,np.arange(len(F));lv=0;A=np.concatenate([np.stack([loose,pin,inner if inner is not None else np.zeros(n0),along if along is not None else loose,stiff if stiff is not None else np.zeros(n0),floor if floor is not None else np.zeros(n0)],1),axis if axis is not None else np.tile([0,1.,0],(n0,1))],1).astype(float)
    while len(F_)*4<=target*1.6:
        P2,G,H,UV,s=subdiv(P,F_,U_,uv_);A2,_,_,_,_=subdiv(A,F_,U_,uv_);P,F_,U_,uv_,src=P2,G,H,UV,src[s];A=A2;lv+=1
    m=len(P);e_=np.clip(A[:,0],0,.3);pn=np.clip(A[:,1],0,1);inn=A[:,2]>.5;T=cKDTree(body);d,i=T.query(P);d0=((P-body[i])*bn[i]).sum(1);r=np.random.default_rng(seed);N=normals(P,F_)
    # an uneven start, so that the folds are not the same left and right
    c=.55;gp=np.floor(P/c).astype(int);fr=P/c-gp;fr=fr*fr*(3-2*fr);h=lambda a:np.sin(a[:,0]*127.1+a[:,1]*311.7+a[:,2]*74.7+seed*13.3)*43758.5453%1;z=0
    for dx in(0,1):
        for dy in(0,1):
            for dz in(0,1):z=z+h(gp+[dx,dy,dz])*np.where(dx,fr[:,0],1-fr[:,0])*np.where(dy,fr[:,1],1-fr[:,1])*np.where(dz,fr[:,2],1-fr[:,2])
    E=np.concatenate([F_[:,[0,1]],F_[:,[1,2]],F_[:,[2,3]],F_[:,[3,0]]]);E.sort(1);E=np.unique(E,axis=0);D=np.concatenate([F_[:,[0,2]],F_[:,[1,3]]])
    # bending: the two far ends of neighbouring quads, over their common edge
    ed={};opp=np.concatenate([np.stack([F_[:,k],F_[:,(k+1)%4],F_[:,(k+3)%4],F_[:,(k+2)%4]],1) for k in range(4)]);fl=opp[:,0]>opp[:,1];opp[fl]=opp[fl][:,[1,0,3,2]];o=np.lexsort((opp[:,1],opp[:,0]));opp=opp[o];same=(opp[1:,0]==opp[:-1,0])&(opp[1:,1]==opp[:-1,1]);a=opp[:-1][same];b=opp[1:][same];Bd=np.concatenate([np.stack([a[:,2],b[:,2]],1),np.stack([a[:,3],b[:,3]],1)]);Bd=np.unique(np.sort(Bd,1),axis=0);Bd=Bd[Bd[:,0]!=Bd[:,1]]
    Ax=A[:,6:9]/np.maximum(np.linalg.norm(A[:,6:9],axis=1,keepdims=True),1e-6);ea=A[:,3];sf=A[:,4]
    def L(e):
        d=P[e[:,0]]-P[e[:,1]];l=np.linalg.norm(d,axis=1);c=((d/np.maximum(l,1e-9)[:,None]*(Ax[e[:,0]]+Ax[e[:,1]])/2).sum(1))**2;c0=(e_[e[:,0]]+e_[e[:,1]])/2;return l*(1+c0+((ea[e[:,0]]+ea[e[:,1]])/2-c0)*c)
    I=np.concatenate([E,D,Bd]);Ln=np.concatenate([L(E),L(D),L(Bd)]);sB=(sf[Bd[:,0]]+sf[Bd[:,1]])/2;K=np.concatenate([np.full(len(E),1e-8),np.full(len(D),1.2e-4),9e-4*(.12**sB)]);p=r.permutation(len(I));I,Ln,K=I[p],Ln[p],K[p]
    w=np.where(pn>.98,0.,1-pn*.9);lo=np.where(d0<.035,d0*.9,np.maximum(.03,d0*np.where(inn,.85,np.where(A[:,5]>.2,.97,.35))));hi=d0+np.where(inn,.03,.55);V=np.zeros_like(P);P=P+N*((z-.5)*.05*(1-pn))[:,None];P0=P.copy();dt=1/420;steps=int(time/dt/6)
    # first the extra cloth buckles into folds where it is, then it sags and settles
    for k in range(steps):
        t=k/steps;_,i=T.query(P,workers=2);solve(P,V,w,I[:,0].astype('i8'),I[:,1].astype('i8'),Ln,K,body[i],bn[i],lo,hi,gravity*max(0,min(1,(t-settle)*6)),6,dt,.85 if t<settle else .5)
    return P,F_,U_,uv_,src,lv
def bake(P,F_,U_,uv_,lowco,lowF,lowU,uv,size,raster):
    """difference between the fine folds and the smooth low-detail garment, as tangent space slopes"""
    hn=normals(P,F_).astype('f4');ln=normals(lowco,lowF).astype('f4');T3=np.array([[0,1,2],[0,2,3]])
    t=lowU[:,T3].reshape(-1,3);f=lowF[:,T3].reshape(-1,3);a,b,c=uv[t[:,0]],uv[t[:,1]],uv[t[:,2]];A,B_,C=lowco[f[:,0]],lowco[f[:,1]],lowco[f[:,2]];du1,du2=b-a,c-a;det=du1[:,0]*du2[:,1]-du1[:,1]*du2[:,0];det=np.where(np.abs(det)<1e-12,1e-12,det)[:,None];tx=((B_-A)*du2[:,1:2]-(C-A)*du1[:,1:2])/det;tx/=np.maximum(np.linalg.norm(tx,axis=1,keepdims=True),1e-9)
    # tangents smoothed inside each island of the picture
    k=len(uv);vt=np.zeros((k,3));vn=np.zeros((k,3));sg=np.zeros(k)
    for j in range(3):np.add.at(vt,t[:,j],tx);np.add.at(vn,t[:,j],ln[f[:,j]]);np.add.at(sg,t[:,j],np.sign(det[:,0]))
    vn/=np.maximum(np.linalg.norm(vn,axis=1,keepdims=True),1e-9);vt-=vn*(vt*vn).sum(1,keepdims=True);vt/=np.maximum(np.linalg.norm(vt,axis=1,keepdims=True),1e-9);vb=np.cross(vn,vt)*np.sign(sg)[:,None]
    H=W=size
    def ras(uvs,vals):
        out=np.zeros((H,W,vals.shape[-1]),'f4');own=np.full((H,W),-1,'i4');raster((uvs*[W,-H]+[0,H]).astype('f8'),vals.astype('f4'),H,W,out,own,np.zeros(len(uvs),'i4'));return out,own>=0
    hi,m=ras(uv_[U_[:,T3].reshape(-1,3)],hn[F_[:,T3].reshape(-1,3)]);lo,_=ras(uv[t],np.concatenate([vn[t],vt[t],vb[t]],-1));u=lambda q:q/np.maximum(np.linalg.norm(q,axis=-1,keepdims=True),1e-6);hi=u(hi);n,tt,bb=u(lo[...,:3]),u(lo[...,3:6]),u(lo[...,6:]);x=(hi*tt).sum(-1);y=(hi*bb).sum(-1);z=np.maximum((hi*n).sum(-1),.15);return np.where(m[...,None],np.stack([x/z,y/z],-1),0).astype('f4'),m
