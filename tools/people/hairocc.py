"""Occlusion volume for hair: the strands are splatted into density voxels, the head is solid, and from every strand node rays run
through that volume in 48 directions. What arrives is kept as a + b.L, the share of light that gets through from direction L -
so the game knows for the sun, a lamp or a fire how deep in the hair a strand lies. The same volume darkens the skin under hair, brows and beard."""
import math,numpy as np
from numba import njit,prange
from scipy.spatial import cKDTree
CELL=.032;COV=np.array([.80,.72,.62,.52,.42,.33,.24,.17],'f4') # how much of a card is really hair, dense to thin locks
def dirs(n):i=np.arange(n)+.5;ph=np.arccos(1-2*i/n);th=math.pi*(1+5**.5)*i;return np.stack([np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)],1).astype('f4')
@njit(cache=True)
def splat(P,S,F0,cov,lo,D):
    nx,ny,nz=D.shape
    for k in range(len(F0)):
        a=F0[k];b=a+2;w=2*math.sqrt(S[a,0]**2+S[a,1]**2+S[a,2]**2);l=math.sqrt(((P[b]-P[a])**2).sum());n=max(2,int(l/CELL*2)+1);m=max(2,int(w/CELL*2)+1);q=w*l*cov[k]/(n*m)/(CELL*CELL*CELL)
        for i in range(n):
            t=(i+.5)/n
            for j in range(m):
                u=((j+.5)/m)*2-1;x=(P[a,0]*(1-t)+P[b,0]*t+S[a,0]*u-lo[0])/CELL;y=(P[a,1]*(1-t)+P[b,1]*t+S[a,1]*u-lo[1])/CELL;z=(P[a,2]*(1-t)+P[b,2]*t+S[a,2]*u-lo[2])/CELL;ix=int(x);iy=int(y);iz=int(z)
                if 0<=ix<nx and 0<=iy<ny and 0<=iz<nz:D[ix,iy,iz]+=q
@njit(parallel=True,cache=True)
def trace(P,N,D,O,lo,dr,step,far,kappa,cosw,free,near,A,B):
    nx,ny,nz=D.shape
    for i in prange(len(P)):
        a=0.;bx=0.;by=0.;bz=0.;ws=0.
        for k in range(len(dr)):
            c=N[i,0]*dr[k,0]+N[i,1]*dr[k,1]+N[i,2]*dr[k,2]
            if cosw and c<=.05:continue
            w=c if cosw else 1.;ws+=w;tau=0.;t=step*.6;T=1.
            while t<far:
                x=int((P[i,0]+dr[k,0]*t-lo[0])/CELL);y=int((P[i,1]+dr[k,1]*t-lo[1])/CELL);z=int((P[i,2]+dr[k,2]*t-lo[2])/CELL)
                if x<0 or y<0 or z<0 or x>=nx or y>=ny or z>=nz:break
                if O[x,y,z] and t>free:tau=1e3;break
                tau+=D[x,y,z]*step*kappa*(1. if near<=0 else min(1.,max(0.,(t-near*.45)/near)))
                if tau>7:break
                t+=step
            T=math.exp(-tau);a+=T*w;bx+=T*w*dr[k,0];by+=T*w*dr[k,1];bz+=T*w*dr[k,2]
        A[i]=a/max(ws,1e-6);B[i,0]=3*bx/max(ws,1e-6);B[i,1]=3*by/max(ws,1e-6);B[i,2]=3*bz/max(ws,1e-6)
class Volume:
    def __init__(s,hx,V,VN,strips):
        """hx: result of hair.mesh; V, VN: skin around the head; strips: lock number of every card quad"""
        P=hx['P'].astype('f8');S=hx['S'].astype('f8');s.lo=np.minimum(P.min(0),V.min(0))-.12;hi=np.maximum(P.max(0),V.max(0))+.12;n=np.minimum(((hi-s.lo)/CELL).astype(int)+1,170);s.D=np.zeros(n,'f4');F=hx['F'].reshape(-1,2,3)[:,0,0].astype('i8');splat(P,S,F,COV[strips].astype('f8'),s.lo,s.D)
        import scipy.ndimage as nd
        s.D=nd.gaussian_filter(s.D,.7);G=np.stack(np.meshgrid(*[np.arange(k) for k in n],indexing='ij'),-1).reshape(-1,3)*CELL+s.lo+CELL/2;d,i=cKDTree(V).query(G,workers=4,distance_upper_bound=1.6);ok=np.isfinite(d);ins=np.zeros(len(G),bool);ins[ok]=((G[ok]-V[i[ok]])*VN[i[ok]]).sum(1)<-.03;s.O=ins.reshape(n)
    def at(s,P,N,rays=48,far=1.5,cosw=False,free=.09,kappa=.55,lift=.02,near=.055):
        """near: hair this close to the strand itself does not count, or the outermost layer of hair combed flat would lie in its own shadow"""
        A=np.zeros(len(P),'f4');B=np.zeros((len(P),3),'f4');trace(P.astype('f8')+N*lift,N.astype('f8'),s.D,s.O,s.lo,dirs(rays).astype('f8'),CELL*.9,far,kappa,cosw,free,near,A,B);return A,B
