"""Everything that is bolted to the sheet metal: bumpers, grilles, lamps, wheels, seats, engines, signs. One Build is one level of detail (D = 2 close, 1 middle, 0 far) of one vehicle."""
import numpy as np, json, re, os
from shell import *
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
SIGNS=json.loads(re.search(r'SIGNS = (\{.*?\})\s*;',open(HERE+'../../game/js/signs.js').read(),re.S).group(1))
MATS='paint paint2 chrome trim gap tyre rim cloth vinyl head tail amber white wood under beacon beacon2 sign planks mirror mesh plate glass iron steel rust canvas gauge belt lensrim'.split(); MAT={n:i for i,n in enumerate(MATS)}
TINT='own a b c d black red yellow blue green orange cream grey dgrey brown tan rust white silver navy maroon brass'.split(); TIN={n:i for i,n in enumerate(TINT)}
PART='body hood trunk doorL doorR doorL2 doorR2 steer wiper flag bulb1 bulb2'.split(); PAR={n:i for i,n in enumerate(PART)}
def rot(ax=0,ay=0,az=0):
    a,b,c=np.radians([ax,ay,az]);X=np.array([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]]);Y=np.array([[np.cos(b),0,np.sin(b)],[0,1,0],[-np.sin(b),0,np.cos(b)]]);Z=np.array([[np.cos(c),-np.sin(c),0],[np.sin(c),np.cos(c),0],[0,0,1]]);return Y@X@Z
def ears(p):
    """triangles of a simple outline (counter-clockwise)"""
    p=np.asarray(p,float);n=len(p);I=list(range(n));a=(p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1]).sum()
    if a<0:I=I[::-1]
    T=[];cr=lambda a,b,c:(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);guard=0
    while len(I)>3 and guard<9999:
        guard+=1;best=None
        for k in range(len(I)):
            i,j,l=I[k-1],I[k],I[(k+1)%len(I)];A,B,C=p[i],p[j],p[l];ar=cr(A,B,C)
            if ar<=1e-12: 
                if abs(ar)<=1e-12 and best is None: best=(1e8,k,False)
                continue
            q=p[[m for m in I if m not in(i,j,l)]];s1=(B[0]-A[0])*(q[:,1]-A[1])-(B[1]-A[1])*(q[:,0]-A[0]);s2=(C[0]-B[0])*(q[:,1]-B[1])-(C[1]-B[1])*(q[:,0]-B[0]);s3=(A[0]-C[0])*(q[:,1]-C[1])-(A[1]-C[1])*(q[:,0]-C[0])
            if ((s1>1e-10)&(s2>1e-10)&(s3>1e-10)).any(): continue
            e=max(((A-B)**2).sum(),((B-C)**2).sum(),((A-C)**2).sum())/ar
            if best is None or e<best[0]: best=(e,k,True)
        if best is None: break
        _,k,real=best
        if real: T.append([I[k-1],I[k],I[(k+1)%len(I)]])
        del I[k]
    if len(I)==3:T.append(I)
    T=np.array(T);return T[:,::-1] if a<0 else T
class Build:
    def __init__(s,D): s.D=D;s.G={'main':[],'glass':[]};s.M=np.eye(3);s.O=np.zeros(3);s.part='body';s.st=[];s.info={}
    # ----- placing
    def at(s,x=0,y=0,z=0,ax=0,ay=0,az=0,k=1): return _At(s,x,y,z,ax,ay,az,k)
    def add(s,P,N,T,mat,tint='own',uv=None,part=None):
        if not len(T): return s
        P=np.asarray(P,float);N=np.asarray(N,float);T=np.asarray(T);n=len(P);m=np.asarray(mat) if not isinstance(mat,str) else MAT[mat];t=TIN[tint] if isinstance(tint,str) else tint;W=P@s.M.T+s.O;Nw=norm(N@np.linalg.inv(s.M))
        if np.linalg.det(s.M)<0:T=T[:,::-1]
        s.G['glass' if mat=='glass' else 'main'].append((W,Nw,T,np.zeros((n,2)) if uv is None else np.asarray(uv,float),np.stack([np.broadcast_to(m,n),np.broadcast_to(t,n),np.full(n,PAR[part or s.part]),np.zeros(n)],1).astype(int)));return s
    def mesh(s,M,mat,tint='own',part=None): return s.add(M.P,M.N,M.T,mat,tint,None,part)
    def faces(s,q,mat,tint='own',uv=None,both=False,part=None):
        """flat pieces, each a list of corners (counter-clockwise)"""
        for i,p in enumerate(q):
            p=np.asarray(p,float);n=norm(np.cross(p[1]-p[0],p[2]-p[0]));k=len(p);T=np.array([[0,j,j+1] for j in range(1,k-1)]);u=None if uv is None else uv[i];s.add(p,np.tile(n,(k,1)),T,mat,tint,u,part)
            if both:s.add(p,np.tile(-n,(k,1)),T[:,::-1],mat,tint,u,part)
        return s
    # ----- shapes
    def box(s,x0,y0,z0,x1,y1,z1,mat,tint='own',rd=.008,part=None,skip=''):
        """box with rounded edges close up"""
        lo=np.array([min(x0,x1),min(y0,y1),min(z0,z1)],float);hi=np.array([max(x0,x1),max(y0,y1),max(z0,z1)],float);r=min(rd,.45*min(hi-lo)) if s.D>1 else 0;names={(0,-1):'L',(0,1):'R',(1,-1):'D',(1,1):'U',(2,-1):'B',(2,1):'F'}
        V=[];N=[];T=[];idx={}
        for a in range(3):
            for sg in(-1,1):
                if names[a,sg] in skip: continue
                b,c=(a+1)%3,(a+2)%3;base=len(V);n=np.zeros(3);n[a]=sg
                for u,v in((-1,-1),(1,-1),(1,1),(-1,1)):
                    p=np.zeros(3);p[a]=hi[a] if sg>0 else lo[a];p[b]=(hi[b]-r) if u>0 else (lo[b]+r);p[c]=(hi[c]-r) if v>0 else (lo[c]+r);k=[0,0,0];k[a]=sg;k[b]=u;k[c]=v;idx[a,tuple(k)]=len(V);V.append(p);N.append(n)
                q=[base,base+1,base+2,base+3];T+=[[q[0],q[1],q[2]],[q[0],q[2],q[3]]] if sg>0 else [[q[0],q[2],q[1]],[q[0],q[3],q[2]]]
        if r>0:
            V_=np.array(V);N_=np.array(N)
            def tri(i,j,k):
                n=np.cross(V_[j]-V_[i],V_[k]-V_[i]);m=N_[i]+N_[j]+N_[k];T.append([i,j,k] if n@m>0 else [i,k,j])
            for a in range(3):
                b=(a+1)%3;c=(a+2)%3
                for sb in(-1,1):
                    for sc in(-1,1):
                        K=[]
                        for e in(-1,1): k=[0,0,0];k[a]=e;k[b]=sb;k[c]=sc;K.append(tuple(k))
                        if (b,K[0]) in idx and (c,K[0]) in idx: p=[idx[b,K[0]],idx[b,K[1]],idx[c,K[1]],idx[c,K[0]]];tri(p[0],p[1],p[2]);tri(p[0],p[2],p[3])
            for k in np.ndindex(2,2,2):
                k=tuple(2*q-1 for q in k)
                if all((a,k) in idx for a in range(3)):tri(idx[0,k],idx[1,k],idx[2,k])
        return s.add(V,N,T,mat,tint,None,part)
    def bar(s,a,b,w,h,mat,tint='own',rd=.006,up=(0,1,0),part=None):
        """box from a to b, w wide and h high"""
        a=np.asarray(a,float);b=np.asarray(b,float);z=b-a;L=np.linalg.norm(z);z/=L;u=np.asarray(up,float);u=np.array([1.,0,0]) if abs(z@u)>.98 else u;x=norm(np.cross(u,z));y=np.cross(z,x)
        with _Mat(s,np.stack([x,y,z],1),a): s.box(-w/2,-h/2,0,w/2,h/2,L,mat,tint,rd,part)
        return s
    def lathe(s,pr,n,mat,tint='own',axis='x',uv=None,a0=0,a1=2*np.pi,mats=None,part=None):
        """turned shape: profile [[radius, place along the axis] ..]; smooth where it bends little"""
        pr=np.asarray(pr,float);n=max(5,int(round(n*[.38,.62,1][s.D])));w=np.linspace(a0,a1,n+1);sn,cs=np.sin(w),np.cos(w);d=np.diff(pr,axis=0);L=np.hypot(*d.T);nr=np.stack([d[:,1],-d[:,0]],1)/np.maximum(L,1e-9)[:,None];v=np.concatenate([[0],np.cumsum(L)])
        for i in range(len(d)):
            if L[i]<1e-7: continue
            na=nr[i]+(nr[i-1] if i and nr[i-1]@nr[i]>.5 and L[i-1]>1e-7 else 0);nb=nr[i]+(nr[i+1] if i+1<len(d) and nr[i+1]@nr[i]>.5 and L[i+1]>1e-7 else 0);P=[];N=[];U=[]
            for (r,h),m,q in((pr[i],na,v[i]),(pr[i+1],nb,v[i+1])): P.append(np.stack([r*sn,r*cs,np.full(n+1,h)],1));N.append(np.stack([m[0]*sn,m[0]*cs,np.full(n+1,m[1])],1));U.append(np.stack([w/(2*np.pi),np.full(n+1,q)],1))
            P=np.vstack(P);N=norm(np.vstack(N));k=np.arange(n);T=np.vstack([np.stack([k,k+n+1,k+1],1),np.stack([k+1,k+n+1,k+n+2],1)]);fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]);
            if (fn*N[T].mean(1)).sum()<0:T=T[:,::-1]
            if axis=='x':P=P[:,[2,1,0]]*[1,1,-1];N=N[:,[2,1,0]]*[1,1,-1]
            elif axis=='y':P=P[:,[1,2,0]];N=N[:,[1,2,0]]
            s.add(P,N,T,mats[i] if mats else mat,tint,np.vstack(U),part)
        return s
    def cyl(s,a,b,r,n,mat,tint='own',r2=None,cap=3,part=None):
        a=np.asarray(a,float);b=np.asarray(b,float);z=b-a;L=np.linalg.norm(z);z/=L;x=norm(np.cross([0,1,0] if abs(z[1])<.95 else [1,0,0],z));y=np.cross(z,x);r2=r if r2 is None else r2;e=min(.004,r*.2,L*.2) if s.D>1 else 0
        pr=([[0,0]] if cap&1 else [])+([[r-e,0],[r,e]] if e and cap&1 else [[r,0]])+([[r2,L-e],[r2-e,L]] if e and cap&2 else [[r2,L]])+([[0,L]] if cap&2 else [])
        with _Mat(s,np.stack([x,y,z],1),a): s.lathe(pr,n,mat,tint,'z',part=part)
        return s
    def sweep(s,prof,path,mat,tint='own',up=(0,1,0),closed=False,caps=True,part=None,round_=False,mats=None):
        """a profile [[right, up] ..] (counter-clockwise when closed) drawn along a path"""
        p=np.asarray(path,float);q=np.asarray(prof,float);n,m=len(p),len(q);d=np.gradient(p,axis=0) if not round_ else np.roll(p,-1,0)-np.roll(p,1,0);d=norm(d);u=np.tile(np.asarray(up,float),(n,1));x=norm(np.cross(u,d));y=np.cross(d,x)
        ks=np.arange(m if closed else m-1);nr=[];
        for k in ks: e=q[(k+1)%m]-q[k];nr.append([e[1],-e[0]])
        nr=norm(np.array(nr));T=[];rows=n+(1 if round_ else 0);ix=np.arange(rows)%n;V=[];NN=[]
        for c,k in enumerate(ks):
            a,b=q[k],q[(k+1)%m];pa=nr[c-1] if (closed or c) else nr[c];pb=nr[(c+1)%len(ks)] if (closed or c+1<len(ks)) else nr[c];na=nr[c]+(pa if pa@nr[c]>.5 else 0);nb=nr[c]+(pb if pb@nr[c]>.5 else 0)
            P=np.vstack([p[ix]+x[ix]*a[0]+y[ix]*a[1],p[ix]+x[ix]*b[0]+y[ix]*b[1]]);N=norm(np.vstack([x[ix]*na[0]+y[ix]*na[1],x[ix]*nb[0]+y[ix]*nb[1]]));i=np.arange(rows-1);t=np.vstack([np.stack([i,i+rows,i+1],1),np.stack([i+1,i+rows,i+rows+1],1)]);fn=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]])
            if (fn*N[t].mean(1)).sum()<0:t=t[:,::-1]
            s.add(P,N,t,mats[c] if mats else mat,tint,None,part)
        if caps and closed and not round_:
            t=ears(q)
            for e,sg in((0,-1),(n-1,1)): P=p[e]+x[e]*q[:,:1]+y[e]*q[:,1:];s.add(P,np.tile(d[e]*sg,(m,1)),t if (np.cross(P[t[0,1]]-P[t[0,0]],P[t[0,2]]-P[t[0,0]])@(d[e]*sg))>0 else t[:,::-1],mat,tint,None,part)
        return s
    def tube(s,path,r,n,mat,tint='own',closed=False,part=None):
        n=max(4,int(round(n*[.5,.7,1][s.D])));w=np.arange(n)/n*2*np.pi;pr=np.stack([np.cos(w)*r,np.sin(w)*r],1);p=np.asarray(path,float);d=norm(p[-1]-p[0]) if not closed else np.zeros(3);nrm=np.cross(p[1]-p[0],p[2]-p[1]) if len(p)>2 else np.zeros(3);up=nrm if np.linalg.norm(nrm)>1e-9 else ([1,0,0] if abs(d[1])>.9 else [0,1,0]);return s.sweep(pr,p,mat,tint,up=norm(np.asarray(up,float)),closed=True,round_=closed,part=part)
    def patch(s,f,nu,nv,mat,tint='own',uv=None,both=False,part=None,flip=False):
        """curved surface f(u, v) -> (.., 3) for arrays u, v in 0..1; front where du x dv points"""
        k=[.4,.65,1][s.D];nu=max(1,int(round(nu*k)));nv=max(1,int(round(nv*k)));U,V=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1));u,v=U.ravel(),V.ravel();e=2e-3;P=f(u,v);N=norm(np.cross(f(np.minimum(u+e,1),v)-f(np.maximum(u-e,0),v),f(u,np.minimum(v+e,1))-f(u,np.maximum(v-e,0))));w=nu+1;i=(np.arange(nv)[:,None]*w+np.arange(nu)).ravel();T=np.vstack([np.stack([i,i+1,i+w+1],1),np.stack([i,i+w+1,i+w],1)])
        if flip:N=-N;T=T[:,::-1]
        uv_=np.stack([u,v],1) if uv is None else uv(u,v) if callable(uv) else uv;s.add(P,N,T,mat,tint,uv_,part)
        if both:s.add(P,-N,T[:,::-1],mat,tint,uv_,part)
        return s
    def plate(s,poly,z0,z1,mat,tint='own',rd=.004,back=True,part=None,face=None):
        """flat shape in x, y as a plate from z0 to z1 with a rounded front rim"""
        q=np.asarray(poly,float);a=(q[:,0]*np.roll(q[:,1],-1)-np.roll(q[:,0],-1)*q[:,1]).sum();q=q if a>0 else q[::-1];n=len(q);e=np.roll(q,-1,0)-q;en=norm(np.stack([e[:,1],-e[:,0]],1));vn=norm(en+np.roll(en,1,0));r=rd if s.D>1 else 0;k=1/np.maximum((vn*en).sum(1),.5);inn=q-vn*(r*k)[:,None];t=ears(q);z=lambda p,h:np.column_stack([p,np.full(len(p),h)])
        s.add(z(inn,z1),np.tile([0,0,1.],(n,1)),t,face or mat,tint,q,part)
        if back:s.add(z(q,z0),np.tile([0,0,-1.],(n,1)),t[:,::-1],mat,tint,None,part)
        for i in range(n):
            j=(i+1)%n;na=vn[i] if vn[i]@en[i]>.8 else en[i];nb=vn[j] if vn[j]@en[i]>.8 else en[i];z2=z1-r;P=[[*q[i],z0],[*q[j],z0],[*q[j],z2],[*q[i],z2]];N=[[*na,0],[*nb,0],[*nb,0],[*na,0]];T=[[0,1,2],[0,2,3]]
            if r:P+=[[*inn[j],z1],[*inn[i],z1]];N+=[[0,0,1],[0,0,1]];T+=[[3,2,4],[3,4,5]]
            s.add(P,N,T,mat,tint,None,part)
        return s
    def sign(s,name,x,y,z,w,h,ax=0,ay=0,az=0,part=None,mat='sign'):
        """a picture from the sign atlas, middle at x, y, z, facing +z before it is turned"""
        a=SIGNS[name]
        with s.at(x,y,z,ax,ay,az): s.add([[-w/2,-h/2,0],[w/2,-h/2,0],[w/2,h/2,0],[-w/2,h/2,0]],np.tile([0,0,1.],(4,1)),[[0,1,2],[0,2,3]],mat,'own',[[a[0],a[3]],[a[2],a[3]],[a[2],a[1]],[a[0],a[1]]],part)
        return s
    def soft(s,x0,y0,z0,x1,y1,z1,mat,tint='own',rd=.05,puff=.015,n=6,tuft=0,part=None):
        """cushion: a box with very round edges and full faces; tuft: seams across it"""
        lo=np.array([x0,y0,z0],float);hi=np.array([x1,y1,z1],float);c=(lo+hi)/2;h=(hi-lo)/2;r=min(rd,.49*h.min()*2*.98);n=max(2,int(round(n*[.35,.7,1][s.D])))
        for a in range(3):
            for sg in(-1,1):
                b,d=(a+1)%3,(a+2)%3
                def f(u,v,a=a,b=b,d=d,sg=sg):
                    p=np.zeros((len(u),3));sb=np.sin((u-.5)*np.pi*.5)/np.sin(np.pi/4);sd=np.sin((v-.5)*np.pi*.5)/np.sin(np.pi/4)
                    if sg<0:sb=-sb
                    p[:,a]=sg*h[a];p[:,b]=sb*h[b];p[:,d]=sd*h[d];q=np.clip(p,-h+r,h-r);e=p-q;l=np.maximum(np.linalg.norm(e,axis=1),1e-9);p=q+e/l[:,None]*np.minimum(r,np.maximum(l,r))[:,None]
                    pf=puff*(1-sb**2)*(1-sd**2)
                    if tuft: pf=pf-.012*np.exp(-((((p[:,0]+c[0])/tuft+.5)%1-.5)*tuft/.012)**2)*(sg>0 or a!=1)
                    p[:,a]+=sg*pf;return p+c
                s.patch(f,n*(3 if tuft and b==0 else 1),n*(3 if tuft and d==0 else 1),mat,tint,part=part)
        return s
    def done(s):
        o={}
        for k,l in s.G.items():
            if not l:o[k]=None;continue
            c=np.cumsum([0]+[len(g[0]) for g in l]);P,N,U,A=[np.vstack([g[i] for g in l]) for i in(0,1,3,4)];T=np.vstack([g[2]+c[i] for i,g in enumerate(l)]);q=np.round(np.hstack([P*4000,N*60,U*8000,A]),0).astype(np.int64);_,i,v=np.unique(q,axis=0,return_index=True,return_inverse=True);T=v.ravel()[T];ok=(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2]);o[k]=[P[i],N[i],T[ok],U[i],A[i]]
        return o
class _Mat:
    def __init__(s,b,M,O): s.b,s.M,s.O=b,M,O
    def __enter__(s): b=s.b;s.o=(b.M,b.O);b.O=b.M@np.asarray(s.O,float)+b.O;b.M=b.M@s.M;return b
    def __exit__(s,*a): s.b.M,s.b.O=s.o
class _At(_Mat):
    def __init__(s,b,x,y,z,ax,ay,az,k): super().__init__(b,rot(ax,ay,az)@np.diag(np.broadcast_to(k,3)).astype(float),[x,y,z])
