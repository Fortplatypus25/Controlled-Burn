"""Pressed sheet metal: a car body is a loft of rounded cross-sections. Windows, wheel arches, doors and lids are cut into the finished surface along
exact outlines; every gap between two panels is a real gap. Everything here works on plain numpy meshes."""
import numpy as np

# ---------- curves ----------
def curve(*keys):
    """straight pieces through (place, value[, rounding]) whose corners are rounded; a number is a constant"""
    if len(keys)==1 and not hasattr(keys[0],'__len__'):
        c=float(keys[0]); f=lambda t:np.full(np.shape(t),c); f.keys=[]; return f
    K=sorted(((k[0],k[1],k[2] if len(k)>2 else 0.) for k in keys),key=lambda k:k[0]); z=np.array([k[0] for k in K]);v=np.array([k[1] for k in K]);r=[k[2] for k in K];m=np.diff(v)/np.diff(z)
    def f(t):
        t=np.asarray(t,float);y=np.interp(t,z,v)
        for i in range(1,len(z)-1):
            R=min(r[i],(z[i]-z[i-1])*.5,(z[i+1]-z[i])*.5)
            if R<=0: continue
            d=t-z[i];y=np.where(np.abs(d)<R,v[i]+(m[i-1]+m[i])/2*d+(m[i]-m[i-1])/(4*R)*(d*d+R*R),y)
        return y
    f.keys=[(k[0],k[2]) for k in K]; return f
as_curve=lambda c:c if callable(c) else curve(*c) if isinstance(c,(list,tuple)) else curve(c)

# ---------- meshes ----------
class Mesh:
    """P places, N normals, Q (place along the car, height, width before bending, and place in the section), D direction into which the sheet is thick, T triangles, L label of each triangle"""
    def __init__(s,P=None,N=None,Q=None,T=None,L=None,D=None):
        s.P=np.zeros((0,3)) if P is None else np.asarray(P,float); s.N=np.zeros_like(s.P) if N is None else np.asarray(N,float); s.Q=np.zeros((len(s.P),4)) if Q is None else np.asarray(Q,float); s.D=s.N.copy() if D is None else np.asarray(D,float)
        s.T=np.zeros((0,3),int) if T is None else np.asarray(T,int); s.L=np.zeros(len(s.T),int) if L is None else np.asarray(L,int)
    def copy(s): return Mesh(s.P.copy(),s.N.copy(),s.Q.copy(),s.T.copy(),s.L.copy(),s.D.copy())
    def pick(s,mask):
        """only these triangles, with their own vertices"""
        T=s.T[mask];u,i=np.unique(T,return_inverse=True); return Mesh(s.P[u],s.N[u],s.Q[u],i.reshape(-1,3),s.L[mask],s.D[u])
    def add(s,o):
        n=len(s.P); s.P=np.vstack([s.P,o.P]);s.N=np.vstack([s.N,o.N]);s.Q=np.vstack([s.Q,o.Q]);s.D=np.vstack([s.D,o.D]);s.T=np.vstack([s.T,o.T+n]);s.L=np.concatenate([s.L,o.L]); return s
    def flip(s): s.T=s.T[:,::-1]; s.N=-s.N; return s
    def mirror(s): m=s.copy(); m.P[:,0]*=-1; m.N[:,0]*=-1; m.T=m.T[:,::-1]; return m
def norm(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)

def _divide(M,mid):
    """splits the triangles whose edges carry a new vertex (mid: one column per edge 01, 12, 20; -1 = none)"""
    T=M.T;nc=(mid>=0).sum(1);keep=nc==0;out=[T[keep]];lab=[M.L[keep]];one=np.where(nc==1)[0]
    if len(one): e=np.argmax(mid[one]>=0,1);A=T[one,e];B=T[one,(e+1)%3];C=T[one,(e+2)%3];m=mid[one,e];out+=[np.stack([A,m,C],1),np.stack([m,B,C],1)];lab+=[M.L[one]]*2
    two=np.where(nc==2)[0]
    if len(two):
        e=np.argmin(mid[two]>=0,1);a0=(e+2)%3 # the corner opposite the edge that is not cut stands alone
        A=T[two,a0];B=T[two,(a0+1)%3];C=T[two,(a0+2)%3];m1=mid[two,a0];m2=mid[two,(a0+2)%3];d1=np.linalg.norm(M.P[m1]-M.P[C],axis=1)<=np.linalg.norm(M.P[m2]-M.P[B],axis=1)
        out+=[np.stack([A,m1,m2],1),np.where(d1[:,None],np.stack([m1,B,C],1),np.stack([m1,B,m2],1)),np.where(d1[:,None],np.stack([m1,C,m2],1),np.stack([B,C,m2],1))];lab+=[M.L[two]]*3
    al=np.where(nc==3)[0]
    if len(al): A,B,C=T[al].T;x,y,z=mid[al].T;out+=[np.stack(q,1) for q in((A,x,z),(x,B,y),(z,y,C),(x,y,z))];lab+=[M.L[al]]*4
    M.T=np.vstack(out);M.L=np.concatenate(lab)
def _mix(M,ia,ib,t): mix=lambda A:np.vstack([A,A[ia]*(1-t)+A[ib]*t]);M.P=mix(M.P);M.Q=mix(M.Q);M.N=norm(mix(M.N));M.D=norm(mix(M.D))
def _edges(M): T=M.T;E=np.stack([T,np.roll(T,-1,1)],2);n=len(M.P);a=np.minimum(E[...,0],E[...,1]);b=np.maximum(E[...,0],E[...,1]);return E,a.astype(np.int64)*n+b,n
def cut(M,f,snap=4e-4,root=None):
    """splits the triangles along f = 0 (f: one value per vertex). Returns the field on the new vertices; afterwards no triangle has both signs.
    root(ia, ib, t): finds the exact crossing on every edge where f is not linear"""
    f=np.where(np.abs(f)<snap,0.,f);s=np.sign(f);E,key,n=_edges(M);x=s[E[...,0]]*s[E[...,1]]<0
    if not x.any(): return f
    uq,inv=np.unique(key[x],return_inverse=True);ia,ib=uq//n,uq%n;t=f[ia]/(f[ia]-f[ib]);t=root(ia,ib,t,f) if root else t;_mix(M,ia,ib,t[:,None]);mid=np.full(x.shape,-1);mid[x]=inv+n;_divide(M,mid);return np.concatenate([f,np.zeros(len(uq))])
def halve(M,want):
    """puts a new vertex in the middle of every edge that is wanted: want(ia, ib) -> mask. Returns the number of new vertices"""
    E,key,n=_edges(M);uq,inv=np.unique(key,return_inverse=True);ia,ib=uq//n,uq%n;w=want(ia,ib)
    if not w.any(): return 0
    ix=np.full(len(uq),-1);ix[w]=n+np.arange(w.sum());_mix(M,ia[w],ib[w],np.full((w.sum(),1),.5));_divide(M,ix[inv].reshape(key.shape));return int(w.sum())
def side(M,f): """which side of the cut each triangle lies on: mean of the field""" ; return f[M.T].sum(1)

def ring(pts,rad,n=6):
    """polygon with rounded corners -> many points. rad: one radius or one per corner"""
    P=np.asarray(pts,float);k=len(P);rad=np.broadcast_to(rad,k);out=[]
    for i in range(k):
        A,B,C=P[i-1],P[i],P[(i+1)%k];u,v=A-B,C-B;lu,lv=np.linalg.norm(u),np.linalg.norm(v);u/=lu;v/=lv;th=np.arccos(np.clip(u@v,-1,1));t=min(rad[i]/max(np.tan(th/2),1e-3),.48*lu,.48*lv)
        if t<1e-4: out.append(B[None]);continue
        q=np.linspace(0,1,n+1)[:,None];out.append((1-q)**2*(B+u*t)+2*q*(1-q)*B+q*q*(B+v*t))
    return np.vstack(out)
def sdf(poly,x,y):
    """signed distance to a closed outline (negative inside)"""
    a=np.asarray(poly);b=np.roll(a,-1,0);p=np.stack([x,y],1);d=np.full(len(p),1e9);inn=np.zeros(len(p),bool)
    for A,B in zip(a,b):
        e=B-A;w=p-A;h=np.clip((w@e)/max(e@e,1e-12),0,1);d=np.minimum(d,np.hypot(*(w-h[:,None]*e).T)); c=(A[1]>p[:,1])!=(B[1]>p[:,1])
        with np.errstate(divide='ignore',invalid='ignore'): inn^=c&(p[:,0]<(B[0]-A[0])*(p[:,1]-A[1])/(B[1]-A[1])+A[0])
    return np.where(inn,-d,d)

def rim(M,inside):
    """directed edges (a, b) between the chosen triangles and the rest: a -> b as in the chosen ones"""
    T=M.T[inside];E=np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);n=len(M.P);k=E[:,0].astype(np.int64)*n+E[:,1];r=E[:,1].astype(np.int64)*n+E[:,0];U=M.T[~inside];F=np.vstack([U[:,[0,1]],U[:,[1,2]],U[:,[2,0]]]);kf=F[:,0].astype(np.int64)*n+F[:,1]; return E[np.isin(r,kf)&~np.isin(r,k)]
def wall(P0,P1,E,label,flip=False):
    """strip between two copies of an outline: P0, P1 places of the same vertices, E edges"""
    a,b=E[:,0],E[:,1];n=len(E);P=np.vstack([P0[a],P0[b],P1[b],P1[a]]);i=np.arange(n);T=np.vstack([np.stack([i,i+n,i+2*n],1),np.stack([i,i+2*n,i+3*n],1)]);N=norm(np.cross(P0[b]-P0[a],P1[a]-P0[a]));w=Mesh(P,np.vstack([N]*4),None,T,np.full(2*n,label)); 
    # soft shading along the strip: average the normals of the edges that meet in a vertex
    ids=np.concatenate([a,b,b,a]);u,inv=np.unique(ids,return_inverse=True);S=np.zeros((len(u),3));np.add.at(S,inv,w.N);S=norm(S[inv]);ok=(S*w.N).sum(1)>.6;w.N=np.where(ok[:,None],S,w.N); return w.flip() if flip else w

# ---------- the body ----------
class Shell:
    """pts: corners of the half section from the sill to the middle of the roof, each {x, y, r (radius), b (bulge of the piece that follows)} as curves over z. bend(x, y, z) -> places after the plan curvature"""
    def __init__(s,pts,bend=None): s.C=[{k:as_curve(p.get(k,0)) for k in 'xyrb'} for p in pts]; s.K=len(pts); s.bend=bend or (lambda x,y,z:(x,y,z))
    def raw(s,z,u):
        K=s.K;X=np.array([c['x'](z) for c in s.C]);Y=np.array([c['y'](z) for c in s.C]);R=np.array([c['r'](z) for c in s.C]);B=np.array([c['b'](z) for c in s.C]);X=np.vstack([X,-X[-2:-1]]);Y=np.vstack([Y,Y[-2:-1]]);i=np.arange(len(z));k=np.clip(np.floor(u).astype(int),0,K-2);f=u-k;p=lambda j:np.stack([X[j,i],Y[j,i]],1)
        b,c=p(k),p(k+1);a=np.where((k>0)[:,None],p(np.maximum(k-1,0)),2*b-c);d=p(k+2)
        def tang(A,C0,D,r):
            U,V=A-C0,D-C0;lu,lv=np.linalg.norm(U,axis=1),np.linalg.norm(V,axis=1);U/=np.maximum(lu,1e-9)[:,None];V/=np.maximum(lv,1e-9)[:,None];turn=np.pi-np.arccos(np.clip((U*V).sum(1),-1,1));m=np.minimum(lu,lv);t=np.minimum(np.maximum(r*np.tan(turn/2),.16*m*np.exp(-(turn/.12)**2)),.46*m); return U,V,np.maximum(t,1e-5)[:,None]
        Ub,Vb,tb=tang(a,b,c,R[k,i]);Uc,Vc,tc=tang(b,c,d,R[k+1,i]);q=np.clip(.5+f*2,.5,1)[:,None];A1=(1-q)**2*(b+Ub*tb)+2*q*(1-q)*b+q*q*(b+Vb*tb);q=np.clip((f-.75)*2,0,.5)[:,None];A2=(1-q)**2*(c+Uc*tc)+2*q*(1-q)*c+q*q*(c+Vc*tc);g=np.clip((f-.25)*2,0,1)[:,None];S=(b+Vb*tb)*(1-g)+(c+Uc*tc)*g
        o=np.where((f<.25)[:,None],A1,np.where((f>.75)[:,None],A2,S));e=c-b;n=norm(np.stack([e[:,1],-e[:,0]],1)); return o+n*(B[k,i]*np.sin(np.pi*f)**2)[:,None]
    def at(s,z,u): o=s.raw(z,u);x,y,w=s.bend(o[:,0],o[:,1],z);return np.stack([x,y,w],1),o
    def ev(s,z,u):
        """places, normals and places before bending"""
        P,o=s.at(z,u);h=2e-3;lo,hi,za,zb=s.lim;a,_=s.at(z,np.minimum(u+h,hi));b,_=s.at(z,np.maximum(u-h,lo));c,_=s.at(np.minimum(z+h,zb),u);d,_=s.at(np.maximum(z-h,za),u);N=norm(np.cross(a-b,c-d));mid=np.abs(u-(s.K-1))<1e-6;N[mid,0]=0;N=norm(N);P[mid,0]=0;return P,N,o
    def mesh(s,zs,us):
        """half body on a grid; label = piece of the section"""
        zs=np.asarray(zs,float);us=np.asarray(us,float);Z,U=np.meshgrid(zs,us,indexing='ij');sh=Z.shape;z,u=Z.ravel(),U.ravel();s.lim=(us[0],us[-1],zs[0],zs[-1]);P,N,o=s.ev(z,u)
        n,m=sh;i=np.arange(n*m).reshape(sh);A,B,C,D=i[:-1,:-1].ravel(),i[1:,:-1].ravel(),i[1:,1:].ravel(),i[:-1,1:].ravel();k=np.linalg.norm(P[A]-P[C],axis=1)<=np.linalg.norm(P[B]-P[D],axis=1);T=np.empty((2*len(A),3),int);T[0::2]=np.where(k[:,None],np.stack([A,B,C],1),np.stack([A,B,D],1));T[1::2]=np.where(k[:,None],np.stack([A,C,D],1),np.stack([B,C,D],1))
        L=np.repeat(np.tile(np.floor((us[:-1]+us[1:])/2).astype(int),n-1),2);M=Mesh(P,N,np.stack([z,o[:,1],o[:,0],u],1),T,L); ar=np.linalg.norm(np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]),axis=1);M.T=T[ar>1e-9];M.L=L[ar>1e-9]
        fn=np.cross(P[M.T[:,1]]-P[M.T[:,0]],P[M.T[:,2]]-P[M.T[:,0]]);
        if (fn*N[M.T].mean(1)).sum()<0: M.T=M.T[:,::-1]
        return M
def stations(a,b,step,*curves,n=4,extra=()):
    """where to cut the loaf: every `step`, and finer where a curve bends"""
    z=list(np.linspace(a,b,max(2,int(np.ceil((b-a)/step))+1)))+list(extra)
    for c in curves:
        for k,r in getattr(c,'keys',[]):
            if a<k<b: z+=[k] if r<=0 else list(np.linspace(max(a,k-r),min(b,k+r),n+1))
    z=np.array(sorted(z));o=[z[0]]
    for q in z[1:]:
        if q-o[-1]>max(.004,step*.10): o.append(q)
    o[-1]=b; return np.array(o)
def places(K,arc=4,flat=2):
    """places in the section: arc steps per rounded corner, flat steps per piece (one number or one per piece)"""
    flat=np.broadcast_to(flat,K-1);o=[]
    if arc<2: return np.array(sorted(set(np.round([k+i/flat[k] for k in range(K-1) for i in range(flat[k])]+[K-1],5))))
    for k in range(K-1): o+=[k+.25*i/(arc/2) for i in range(int(arc//2)+(0 if arc>=2 else 1))]+[k+.25+.5*i/flat[k] for i in range(flat[k])]+[k+.75+.25*i/(arc/2) for i in range(int(arc//2))]
    return np.array(sorted(set(np.round(o+[K-1],5))))
