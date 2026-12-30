"""python3 ao.py names…: work/<name>.sim -> work/<name>.ao. Splits long edges (so that sheet metal can be dented and shading has corners to sit on),
then sends rays from every corner of every triangle: how much of the sky and of the ground beside the car it sees."""
import sys,os,json,time,numpy as np
from numba import njit,prange
W=os.path.dirname(os.path.abspath(__file__))+'/work/'
LONG={3:(.17,.32),2:(.42,.80),1:(9,9),0:(9,9)} # longest edge: paint, everything else
def load(n):
    b=open(W+n+'.sim','rb').read();h=int.from_bytes(b[:4],'little');H=json.loads(b[4:4+h]);o={}
    for m in H: a=4+h+m['at'];F=np.frombuffer(b,'<f4',m['nv']*8,a).reshape(-1,8).astype(np.float64);I=np.frombuffer(b,'<u4',m['ni'],a+m['nv']*32).reshape(-1,3).astype(np.int64);A=np.frombuffer(b,'u1',m['nv']*4,a+m['nv']*32+m['ni']*4).reshape(-1,4).copy();o[m['k']]=[F.copy(),I.copy(),A]
    return o
def refine(F,T,A,lp,lo):
    for _ in range(6):
        n=len(F);E=np.stack([T,np.roll(T,-1,1)],2);a=E.min(2);b=E.max(2);key=a*n+b;uq,inv=np.unique(key,return_inverse=True);inv=inv.reshape(key.shape);ia,ib=uq//n,uq%n;L=np.linalg.norm(F[ia,:3]-F[ib,:3],axis=1);P=F[:,:3];ar=np.linalg.norm(np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]),axis=1);hg=np.zeros(len(uq));np.maximum.at(hg,inv.ravel(),np.repeat(ar,3)/np.maximum(L[inv.ravel()],1e-9));w=(L>np.where(A[ia,0]<2,lp,lo))&(hg>.045)
        if not w.any(): break
        ix=np.full(len(uq),-1);ix[w]=n+np.arange(w.sum());M=(F[ia[w]]+F[ib[w]])/2;M[:,3:6]/=np.maximum(np.linalg.norm(M[:,3:6],axis=1,keepdims=True),1e-9);F=np.vstack([F,M]);A=np.vstack([A,A[ia[w]]]);mid=ix[inv];nc=(mid>=0).sum(1);out=[T[nc==0]]
        i=np.where(nc==1)[0]
        if len(i): e=np.argmax(mid[i]>=0,1);X=T[i,e];Y=T[i,(e+1)%3];Z=T[i,(e+2)%3];m=mid[i,e];out+=[np.stack([X,m,Z],1),np.stack([m,Y,Z],1)]
        i=np.where(nc==2)[0]
        if len(i):
            e=np.argmin(mid[i]>=0,1);k=(e+2)%3;X=T[i,k];Y=T[i,(k+1)%3];Z=T[i,(k+2)%3];p=mid[i,k];q=mid[i,(k+2)%3];d=(np.linalg.norm(F[p,:3]-F[Z,:3],axis=1)<=np.linalg.norm(F[q,:3]-F[Y,:3],axis=1))[:,None];out+=[np.stack([X,p,q],1),np.where(d,np.stack([p,Y,Z],1),np.stack([p,Y,q],1)),np.where(d,np.stack([p,Z,q],1),np.stack([Y,Z,q],1))]
        i=np.where(nc==3)[0]
        if len(i): X,Y,Z=T[i].T;p,q,r=mid[i].T;out+=[np.stack(v,1) for v in((X,p,r),(p,Y,q),(r,q,Z),(p,q,r))]
        T=np.vstack(out)
    return F,T,A
@njit(cache=True)
def build(lo,hi,ce,leaf):
    n=len(ce);idx=np.arange(n);cap=2*n+2;B=np.empty((cap,6),np.float32);C=np.full((cap,2),-1,np.int32);R=np.zeros((cap,2),np.int32);st=[(0,0,n)];m=1
    while len(st):
        k,a,b=st.pop();mn=np.full(3,1e30);mx=np.full(3,-1e30);c0=np.full(3,1e30);c1=np.full(3,-1e30)
        for i in range(a,b):
            j=idx[i]
            for d in range(3): mn[d]=min(mn[d],lo[j,d]);mx[d]=max(mx[d],hi[j,d]);c0[d]=min(c0[d],ce[j,d]);c1[d]=max(c1[d],ce[j,d])
        B[k,:3]=mn;B[k,3:]=mx
        if b-a<=leaf: R[k,0]=a;R[k,1]=b;continue
        d=np.argmax(c1-c0);s=idx[a:b];o=np.argsort(ce[s,d]);idx[a:b]=s[o];q=(a+b)//2;C[k,0]=m;C[k,1]=m+1;st.append((m,a,q));st.append((m+1,q,b));m+=2
    return B[:m],C[:m],R[:m],idx
@njit(cache=True,fastmath=True)
def hit(o,d,V0,E1,E2,B,C,R,tmax):
    """distance to the first triangle (tmax = none)"""
    ix,iy,iz=1/(d[0] if abs(d[0])>1e-9 else 1e-9),1/(d[1] if abs(d[1])>1e-9 else 1e-9),1/(d[2] if abs(d[2])>1e-9 else 1e-9);st=np.empty(64,np.int32);sp=1;st[0]=0;t=tmax
    while sp:
        sp-=1;k=st[sp];b=B[k];a0=(b[0]-o[0])*ix;a1=(b[3]-o[0])*ix;n=min(a0,a1);f=max(a0,a1);a0=(b[1]-o[1])*iy;a1=(b[4]-o[1])*iy;n=max(n,min(a0,a1));f=min(f,max(a0,a1));a0=(b[2]-o[2])*iz;a1=(b[5]-o[2])*iz;n=max(n,min(a0,a1));f=min(f,max(a0,a1))
        if f<max(n,0.) or n>t: continue
        if C[k,0]>=0: st[sp]=C[k,0];st[sp+1]=C[k,1];sp+=2;continue
        for i in range(R[k,0],R[k,1]):
            e1=E1[i];e2=E2[i];px=d[1]*e2[2]-d[2]*e2[1];py=d[2]*e2[0]-d[0]*e2[2];pz=d[0]*e2[1]-d[1]*e2[0];det=e1[0]*px+e1[1]*py+e1[2]*pz
            if abs(det)<1e-12: continue
            q=1/det;tx=o[0]-V0[i,0];ty=o[1]-V0[i,1];tz=o[2]-V0[i,2];u=(tx*px+ty*py+tz*pz)*q
            if u<-1e-5 or u>1.00001: continue
            qx=ty*e1[2]-tz*e1[1];qy=tz*e1[0]-tx*e1[2];qz=tx*e1[1]-ty*e1[0];v=(d[0]*qx+d[1]*qy+d[2]*qz)*q
            if v<-1e-5 or u+v>1.00001: continue
            w=(e2[0]*qx+e2[1]*qy+e2[2]*qz)*q
            if 1e-4<w<t: t=w
    return t
@njit(parallel=True,cache=True,fastmath=True)
def light(P,N,V0,E1,E2,B,C,R,box,ground,rays):
    n=len(P);out=np.zeros(n)
    for i in prange(n):
        nn=N[i];s=1. if nn[2]>=0 else -1.;a=-1/(s+nn[2]);b=nn[0]*nn[1]*a;t0=np.array([1+s*nn[0]*nn[0]*a,s*b,-s*nn[0]]);t1=np.array([b,s+nn[1]*nn[1]*a,-nn[1]]);o=P[i]+nn*.004;sm=0.;ph=((i*.7548776662)%1.)*6.2831853
        for k in range(rays):
            u=(k+.5)/rays;r=np.sqrt(u);w=k*2.399963229+ph;x=r*np.cos(w);y=r*np.sin(w);z=np.sqrt(1-u);d=t0*x+t1*y+nn*z;tg=1e9
            if ground and d[1]<-1e-4: tg=max(0.,-o[1]/d[1])
            t=hit(o,d,V0,E1,E2,B,C,R,min(tg,2.6))
            if t<min(tg,2.6): sm+=.62*(t/(t+.55))**1.3 # sheet metal: the further away, the more light comes back from it
            elif tg<2.6 or tg<1e8:
                gx=o[0]+d[0]*tg;gz=o[2]+d[2]*tg;dx=max(max(box[0]-gx,gx-box[2]),0.);dz=max(max(box[1]-gz,gz-box[3]),0.);q=np.sqrt(dx*dx+dz*dz);sm+=.10+.90*min(1.,q/.55)
            else: sm+=1
        out[i]=sm/rays
    return out
def main(n):
    t0=time.time();o=load(n);wheel=n[:2]=='w_';H=[];B_=[];at=0;msg=[]
    for l in(3,2,1,0):
        g={k:o[k+str(l)] for k in('main','glass') if k+str(l) in o};lp,lo=(9,9) if wheel else LONG[l]
        for k in g: g[k]=refine(*g[k],lp,lo)
        F,T,A=g['main'];P=F[:,:3];V=P[T];ce=V.mean(1);BB,C,R,ix=build(V.min(1),V.max(1),ce,4);V=V[ix];V0,E1,E2=V[:,0].copy(),(V[:,1]-V[:,0]).copy(),(V[:,2]-V[:,0]).copy();lo_=P.min(0);hi=P.max(0);box=np.array([lo_[0]+.10,lo_[2]+.10,hi[0]-.10,hi[2]-.10])
        for k in('main','glass'):
            if k not in g: continue
            F,T,A=g[k];ao=light(F[:,:3].copy(),F[:,3:6].copy(),V0,E1,E2,BB,C,R,box,not wheel,96 if l==3 else 160);A[:,3]=np.clip(np.round(ao*255),0,255);f=F.astype('<f4').tobytes();i=T.astype('<u4').tobytes();a=A.astype('u1').tobytes();H.append(dict(k=k+str(l),nv=len(F),ni=T.size,at=at));B_+=[f,i,a];at+=len(f)+len(i)+len(a);msg.append(f'{k[0]}{l} {len(T)}t {len(F)}v')
    h=json.dumps(H).encode();h+=b' '*(-(len(h)+4)%4);open(W+n+'.ao','wb').write(len(h).to_bytes(4,'little')+h+b''.join(B_));print(n,' '.join(msg),round(time.time()-t0,1),'s',flush=True)
if __name__=='__main__': [main(n) for n in sys.argv[1:]]
