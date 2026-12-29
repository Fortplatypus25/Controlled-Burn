"""Shapes that make every face its own. The shape library's targets are turned into displacement fields in the space round a head
(eye level = 0, one unit = a tenth of a metre on a normal head), so that skin, eyes, teeth, hair, beard, glasses and hat follow the same field.
The game mixes the axes for every single person. Output: game/assets/people/faces.bin (axis, y, z, x>=0; three signed bytes each), mirrored for x<0."""
import sys,zlib,json,math
import numpy as np
from scipy.spatial import cKDTree
import scipy.ndimage as nd
import mh
NX,NY,NZ=16,56,32 # half width
XM,Y0,Y1,Z0,Z1=1.15,-1.95,1.65,-2.3,.75
AX=dict(
 jaw=[('chin/chin-width-*',.8),('chin/chin-bones-*',.6),('head/head-square',.45),('head/head-invertedtriangular',-.45)],
 chinlong=[('chin/chin-height-*',.9)],
 chinout=[('chin/chin-prominent-*',.8),('chin/chin-prognathism-*',.35)],
 cheeks=[('cheek/@-cheek-volume-*',1.),('cheek/@-cheek-inner-*',.5),('head/head-fat-*',.25)],
 bones=[('cheek/@-cheek-bones-*',1.)],
 noselong=[('nose/nose-scale-vert-*',.8),('nose/nose-point-down',.45),('nose/nose-point-up',-.45)],
 nosewide=[('nose/nose-scale-horiz-*',.55),('nose/nose-nostrils-width-*',.5),('nose/nose-volume-*',.6),('nose/nose-width2-*',.4)],
 nosehump=[('nose/nose-hump-*',.9),('nose/nose-scale-depth-*',.5)],
 nosecurve=[('nose/nose-curve-convex',.6),('nose/nose-curve-concave',-.6),('nose/nose-width1-*',.4)],
 eyesapart=[('eyes/@-eye-trans-out',.65),('eyes/@-eye-trans-in',-.65)],
 eyessize=[('eyes/@-eye-scale-*',.65),('eyes/@-eye-height2-*',.3)],
 eyestilt=[('eyes/@-eye-corner2-up',.7),('eyes/@-eye-corner2-down',-.7),('eyes/@-eye-eyefold-angle-up',.4),('eyes/@-eye-eyefold-angle-down',-.4)],
 brow=[('eyebrows/eyebrows-trans-forward',.75),('eyebrows/eyebrows-trans-backward',-.6),('eyebrows/eyebrows-trans-down',.35),('eyebrows/eyebrows-trans-up',-.35)],
 mouthwide=[('mouth/mouth-scale-horiz-*',.8)],
 lips=[('mouth/mouth-lowerlip-volume-*',.7),('mouth/mouth-upperlip-volume-*',.7),('mouth/mouth-scale-vert-*',.4)],
 mouthhigh=[('mouth/mouth-trans-up',.45),('mouth/mouth-trans-down',-.45)],
 headwide=[('head/head-scale-horiz-*',.75),('head/head-round',.35),('head/head-oval',-.35)],
 headlong=[('head/head-scale-vert-*',.7),('head/head-rectangular',.4),('head/head-round',-.2)],
 forehead=[('forehead/forehead-scale-vert-*',.6),('forehead/forehead-temple-*',.6),('forehead/forehead-nubian-*',.35)],
 ears=[('ears/@-ear-scale-*',.7),('ears/@-ear-wing-*',.6),('ears/@-ear-lobe-*',.5)],
 heavy=[('neck/neck-double-*',.8),('head/head-fat-*',.6),('head/head-age-*',.25)],
 crooked=[('nose/nose-trans-in',.35),('nose/nose-trans-out',-.35),('mouth/mouth-trans-in',.35),('mouth/mouth-trans-out',-.35)],
)
def field(V,H0,scale,tr,B):
    pass
def main(out):
    names=set(mh.names());F=[];G=np.meshgrid(np.linspace(0,1,NX),np.linspace(0,1,NY),np.linspace(0,1,NZ),indexing='ij')
    # node places: narrower cells in the middle of the face and in front
    X=XM*G[0]**1.45;Y=Y0+(Y1-Y0)*G[1];Z=Z0+(Z1-Z0)*G[2]**.62;Q=np.stack([X,Y,Z],-1).reshape(-1,3);acc={}
    for male in(1,0):
        V=mh.body(male,.58,.5,.5,.5);j=mh.joints(V);E=(j['eye.L____head']+j['eye.R____head'])/2;b=np.unique(mh.FV[(mh.REG[mh.FV]!=255).all(1)]);k=(V[b,1].max()-E[1])/1.27;P=(V-E)/k;near=(P[:,1]>-2.6)&(np.abs(P[:,0])<1.5);use=np.nonzero(near)[0];T=cKDTree(P[use]);sp=np.stack([np.gradient(X,axis=0),np.full(X.shape,(Y1-Y0)/(NY-1)),np.gradient(Z,axis=2)],-1).reshape(-1,3)
        d,i=T.query(Q,k=24);d2=(((P[use[i]]-Q[:,None])/np.maximum(sp[:,None],.05))**2).sum(-1);m=d2.min(1,keepdims=True);w=np.exp(-(d2-m)*.9);w/=w.sum(1,keepdims=True)
        for a,L in AX.items():
            D=np.zeros_like(V)
            for n,q in L:
                for s in('lr' if '@' in n else ' '):
                    n1=n.replace('@',s)
                    if '*' in n1:
                        for suf,sg in(('incr',.5),('decr',-.5)):
                            t=n1.replace('*',suf);assert t in names,t;W=np.zeros_like(V);mh.add(W,t,1.);D+=W*q*sg
                    else:assert n1 in names,n1;W=np.zeros_like(V);mh.add(W,n1,1.);D+=W*q
            f=(D[use[i]]/k*w[...,None]).sum(1);acc[a]=acc.get(a,0)+f*.5
    fade=np.clip((Q[:,1]-Y0-.02)/.45,0,1);fade=fade*fade*(3-2*fade);A=[]
    for a in AX:
        f=(acc[a]*fade[:,None]).reshape(NX,NY,NZ,3);g=np.concatenate([f[::-1]*[-1 if a!='crooked' else 1,1,1],f],0) if a!='crooked' else np.concatenate([f[:1]*0+f[:1]]*NX+[f],0)
        f=np.stack([nd.gaussian_filter(g[...,c],(.8,.8,.8),mode='nearest') for c in range(3)],-1)[NX:]
        if a!='crooked':f[0,...,0]*=.0
        A.append(f)
    A=np.array(A);mx=np.abs(A).reshape(len(A),-1).max(1);q=np.round(A/mx[:,None,None,None,None]*127).astype('i1') # axis,x,y,z,3
    q=q.transpose(0,4,3,2,1) # axis, component, z, y, x: neighbours are alike, packs well
    h=json.dumps(dict(names=list(AX),max=[round(float(m)*.1,5) for m in mx],n=[NX,NY,NZ],box=[XM,Y0,Y1,Z0,Z1],px=1.45,pz=.62)).encode();h+=b' '*(-len(h)%4);body=np.diff(np.concatenate([np.zeros(q.shape[:-1]+(1,),'i2'),q.astype('i2')],-1),axis=-1).astype('i1').tobytes();z=zlib.compress(body,9)
    open(out,'wb').write(np.uint32([len(h),len(z)]).tobytes()+h+z);print(len(z)//1024,'KB',{a:round(float(m),2) for a,m in zip(AX,mx)})
if __name__=='__main__':main(sys.argv[1])
