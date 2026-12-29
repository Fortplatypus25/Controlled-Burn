"""MakeHuman's free (CC0) body, shapes, clothes and hair, read from the packs of ara3d-data (npm, CC0). Plain numpy.
MakeHuman space: decimetres, y up, z forward. `body()` gives the shaped body, `Proxy` clothes that follow it."""
import gzip,json,os,struct,functools
import numpy as np
A=os.environ.get('MHDATA') or os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../sources/people'))+'/'
TY={'Uint32Array':'<u4','Float32Array':'<f4','Uint8Array':'u1','Uint16Array':'<u2'}
@functools.lru_cache(None)
def pack(f):
    b=gzip.decompress(open(A+f+'.pack','rb').read());n=struct.unpack('<I',b[4:8])[0];h=json.loads(b[8:8+n]);return h['meta'],{a['name']:np.frombuffer(b,TY[a['type']],a['length'],8+n+a['offset']) for a in h['arrays']}
def _j(x):return json.loads(x) if isinstance(x,str) else x
BM,BA=pack('base');V0=BA['positions'].reshape(-1,3).astype(float);UV=BA['uvs'].reshape(-1,2);NV=len(V0)
def faces(a,sizes=None):
    s=sizes if sizes is not None else a.get('faceSizes');o=0
    v,u=a['faceVerts'],a['faceUVs']
    if s is None:return v.reshape(-1,4).astype(int),u.reshape(-1,4).astype(int)
    F=np.zeros((len(s),4),int);U=np.zeros((len(s),4),int);e=np.cumsum(s);b=e-s
    for k in range(4):i=b+np.minimum(k,s-1);F[:,k]=v[i];U[:,k]=u[i]
    return F,U
FV,FU=faces(BA);REG=BA['regions'];BONES=_j(BM['bones']);JOINTS=_j(BM['joints']);BN=[b['name'] for b in BONES]
W0=np.zeros((NV,len(BONES)),'f4')
for i in range(NV):
    a,b=BA['wOff'][i],BA['wOff'][i+1];W0[i,BA['wBone'][a:b]]+=BA['wVal'][a:b]
@functools.lru_cache(None)
def _t():
    m,a=pack('targets');return _j(m['targets']),a
def names():return list(_t()[0])
@functools.lru_cache(4096)
def target(n):
    t,a=_t();o,l,s=t[n];g=lambda k:((a[k+'lo'][o:o+l].astype(int)|(a[k+'hi'][o:o+l].astype(int)<<8)).astype('<u2').astype('<i2'))*s
    return np.cumsum(a['idx'][o:o+l].astype(int)),np.cumsum(np.stack([g('x'),g('y'),g('z')],1),0) # stored as differences
def add(V,n,k):
    if abs(k)<1e-4:return
    if n not in _t()[0]:
        if '--v' in os.sys.argv:print('missing',n)
        return
    i,d=target(n);np.add.at(V,i,d*k)
def tri(x,lo,mid,hi):return {lo:max(0,1-2*x),mid:1-abs(2*x-1),hi:max(0,2*x-1)}
def body(male=1,age=.5,muscle=.5,weight=.5,height=.5,race={'caucasian':1},cup=.5,firm=.5,prop=.5,more={}):
    """age .5 = 25 years, 1 = 90 years. All sliders 0..1 like in MakeHuman"""
    V=V0.copy();G={'male':male,'female':1-male};old=max(0,(age-.5)*2);AG={'young':1-old,'old':old};MU=tri(muscle,'minmuscle','averagemuscle','maxmuscle');WE=tri(weight,'minweight','averageweight','maxweight');HE={'minheight':max(0,1-2*height),'maxheight':max(0,2*height-1)};PR={'uncommonproportions':max(0,1-2*prop),'idealproportions':max(0,2*prop-1)}
    CU=tri(cup,'mincup','averagecup','maxcup');FI=tri(firm,'minfirmness','averagefirmness','maxfirmness')
    for g,a in G.items():
        for y,b in AG.items():
            if a*b<1e-3:continue
            for r,c in race.items():add(V,f'macrodetails/{r}-{g}-{y}',a*b*c)
            for m,c in MU.items():
                for w,d in WE.items():
                    k=a*b*c*d
                    if k<1e-3:continue
                    add(V,f'macrodetails/universal-{g}-{y}-{m}-{w}',k)
                    for h,e in HE.items():add(V,f'macrodetails/height/{g}-{y}-{m}-{w}-{h}',k*e)
                    for p,e in PR.items():add(V,f'macrodetails/proportions/{g}-{y}-{m}-{w}-{p}',k*e)
                    if g=='female':
                        for q,e in CU.items():
                            for f,z in FI.items():add(V,f'breast/{g}-{y}-{m}-{w}-{q}-{f}',k*e*z)
    for n,k in more.items():
        for s in (('l','r') if '/*-' in n else ('',)):add(V,n.replace('*',s) if s else n,k)
    return V
def joints(V):return {k:V[v].mean(0) for k,v in JOINTS.items()}
def normals(V,F):
    n=np.zeros_like(V);a,b,c,d=(V[F[:,k]] for k in range(4));f=np.cross(c-a,d-b)
    for k in range(4):np.add.at(n,F[:,k],f)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
class Proxy:
    def __init__(s,f):
        s.f=f;s.m,a=pack(f);n=s.m['vertexCount'];s.R=a['refs'].reshape(n,3).astype(int);s.W=a['weights'].reshape(n,3).astype(float);s.O=a['offsets'].reshape(n,3).astype(float);s.F,s.U=faces(a);s.uv=a['uvs'].reshape(-1,2);s.dele=a['deleteVerts'].astype(int);s.n=n
    def fit(s,V):
        c=s.m['scale'];k=np.array([abs(V[c[i][0]][i]-V[c[i][1]][i])/c[i][2] if c and c[i] else 1. for i in range(3)]);return (V[s.R]*s.W[...,None]).sum(1)+s.O*k
    def weights(s):return (W0[s.R]*s.W[...,None].clip(0)).sum(1)
