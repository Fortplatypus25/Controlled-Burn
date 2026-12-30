"""The body under the hero's clothes: MakeHuman's CC0 body in his own pose and proportions, with its skeleton and skin weights.
Metres, z up, he looks towards -y (Blender's axes)."""
import sys,os
import numpy as np
from paths import *
sys.path.insert(0,ROOT+'tools/people')
import mh
from scipy.spatial import cKDTree
# ---- joints of a man of 1.86 m with his arms a little away from the body
def unit(v):v=np.array(v,float);return v/np.linalg.norm(v)
J={'Hips':[0,-.010,1.020],'Spine':[0,-.013,1.118],'Spine1':[0,0,1.247],'Spine2':[0,.020,1.368],'Neck':[0,.031,1.520],'Head':[0,-.008,1.638],'HeadTop_End':[0,-.010,1.840]}
_a=dict(Shoulder=[.047,.038,1.508],Arm=[.170,.038,1.503],UpLeg=[.095,-.007,1.024],Leg=[.1255,-.001,.567],Foot=[.152,.042,.108])
_a['ForeArm']=(np.array(_a['Arm'])+.298*unit([.500,.072,-.863])).tolist();_a['Hand']=(np.array(_a['ForeArm'])+.268*unit([.548,-.350,-.760])).tolist()
for s,x in(('Left',1),('Right',-1)):
    for k,v in _a.items():J[s+k]=[v[0]*x,v[1],v[2]]
J={k:np.array(v,float) for k,v in J.items()}
PARENT={'Hips':None,'Spine':'Hips','Spine1':'Spine','Spine2':'Spine1','Neck':'Spine2','Head':'Neck','HeadTop_End':'Head'}
FG=['Thumb','Index','Middle','Ring','Pinky']
for s in('Left','Right'):
    PARENT.update({s+'Shoulder':'Spine2',s+'Arm':s+'Shoulder',s+'ForeArm':s+'Arm',s+'Hand':s+'ForeArm',s+'UpLeg':'Hips',s+'Leg':s+'UpLeg',s+'Foot':s+'Leg',s+'ToeBase':s+'Foot',s+'Toe_End':s+'ToeBase'})
    for f in FG:
        for i in(1,2,3,4):PARENT[s+'Hand'+f+str(i)]=s+'Hand' if i==1 else s+'Hand'+f+str(i-1)
B=list(PARENT);BI={b:i for i,b in enumerate(B)}
def bone(n):
    s='Left' if n.endswith('.L') else 'Right';k=n.split('.')[0]
    for a,b in(('root','Hips'),('pelvis','Hips'),('spine05','Spine'),('spine04','Spine'),('spine03','Spine1'),('spine','Spine2'),('breast','Spine2'),('neck','Neck')):
        if k.startswith(a):return b
    for a,b in(('clavicle','Shoulder'),('shoulder','Shoulder'),('upperarm','Arm'),('lowerarm','ForeArm'),('wrist','Hand'),('metacarpal','Hand'),('upperleg','UpLeg'),('lowerleg','Leg'),('foot','Foot'),('toe','ToeBase')):
        if k.startswith(a):return s+b
    if k.startswith('finger'):return s+'Hand'+FG[int(k[6])-1]+k[8]
    return 'Head'
ax=lambda a:np.stack([a[...,0],-a[...,2],a[...,1]],-1)*.1 # MakeHuman's decimetres, y up -> metres, z up
def rot(a,b):
    a,b=unit(a),unit(b);v=np.cross(a,b);c=a@b
    if c<-.9999:return -np.eye(3)
    K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def axang(a,t):a=unit(a);K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
MIX=dict(male=1,age=.5,muscle=.60,weight=.46,height=.55)
HAND=.0945 # size of head and hands: metres for one of MakeHuman's decimetres
def pose():
    """vertices in the hero's pose, joints (fingers included), weights for his bones"""
    V=mh.body(**MIX);j=mh.joints(V);h=lambda n:ax(j[n+'____head']);t=lambda n:ax(j[n+'____tail']);X=ax(V);M=np.zeros((len(mh.BN),len(B)),'f4')
    for i,n in enumerate(mh.BN):M[i,BI[bone(n)]]=1
    W=mh.W0@M;W/=np.maximum(W.sum(1,keepdims=True),1e-6);H={'Hips':(h('upperleg01.L')+h('upperleg01.R'))/2+[0,0,.004],'Spine':h('spine05'),'Spine1':h('spine03'),'Spine2':h('spine02'),'Neck':h('neck01'),'Head':h('head')}
    for s,e in(('Left','.L'),('Right','.R')):
        for n,q in(('Shoulder','clavicle'),('Arm','upperarm01'),('ForeArm','lowerarm01'),('Hand','wrist'),('UpLeg','upperleg01'),('Leg','lowerleg01'),('Foot','foot')):H[s+n]=h(q+e)
        H[s+'ToeBase']=np.mean([h(f'toe{i}-1{e}') for i in(1,2,3)],0);H[s+'Toe_End']=np.mean([t(f'toe{i}-3{e}') if i>1 else t(f'toe1-2{e}') for i in(1,2,3)],0)
        for f in range(5):
            for i in(1,2,3):H[s+'Hand'+FG[f]+str(i)]=h(f'finger{f+1}-{i}{e}')
            H[s+'Hand'+FG[f]+'4']=t(f'finger{f+1}-3{e}')
    T={};k=HAND*10 # rotation+scale and place of every bone
    def along(a,b,c,d,w):
        """turns a->b into c->d; stretched to its length, w: thickness"""
        u=unit(b-a);R=rot(u,d-c);L=np.linalg.norm(d-c)/np.linalg.norm(b-a);return R@(np.eye(3)*w+np.outer(u,u)*(L-w))
    # trunk: hips and shoulders give the height, the spine its curve; the head hangs from the eyes
    z0,z1=H['LeftUpLeg'][2],H['LeftArm'][2];Z0,Z1=J['LeftUpLeg'][2],J['LeftArm'][2];sp=sorted([(H[n][2],H[n][1]) for n in('Spine','Spine1','Spine2','Neck')]);jy=sorted([(J[n][2],J[n][1]) for n in('Hips','Spine','Spine1','Spine2','Neck')])
    zt=Z0+(X[:,2]-z0)*(Z1-Z0)/(z1-z0);kx=np.interp(X[:,2],[z0,z1],[J['LeftUpLeg'][0]/H['LeftUpLeg'][0],J['LeftArm'][0]/H['LeftArm'][0]]);sy=np.interp(X[:,2],[q[0] for q in sp],[q[1] for q in sp]);ty=np.interp(zt,[q[0] for q in jy],[q[1] for q in jy])
    torso=np.stack([X[:,0]*kx,(X[:,1]-sy)*.94+ty,zt],1);eye=(h('eye.L')+h('eye.R'))/2;head=(X-eye)*k+[0,-.0945,1.7235];q=np.clip((X[:,2]-(H['Neck'][2]-.03))/(H['Head'][2]-H['Neck'][2]+.03),0,1);q=(q*q*(3-2*q))[:,None];neck=torso*(1-q)+head*q
    for s in('Left','Right'):
        o=H[s+'Foot'];J[s+'ToeBase']=J[s+'Foot']+(H[s+'ToeBase']-o)*1.02;J[s+'Toe_End']=J[s+'Foot']+(H[s+'Toe_End']-o)*1.02
    for s,x in(('Left',1),('Right',-1)):
        for a,b,w in(('Arm','ForeArm',1.),('ForeArm','Hand',.97),('UpLeg','Leg',.96),('Leg','Foot',.98)):T[s+a]=(along(H[s+a],H[s+b],J[s+a],J[s+b],w),H[s+a],J[s+a])
        # the hand keeps its natural place on the forearm; the whole forearm turns until the thumb is in front
        R=rot(H[s+'Hand']-H[s+'ForeArm'],J[s+'Hand']-J[s+'ForeArm']);d=unit(J[s+'Hand']-J[s+'ForeArm']);q=R@(H[s+'HandIndex1']-H[s+'HandPinky1']);q-=d*(q@d);f=np.array([-.30*x,-1,-.0]);f-=d*(f@d);an=np.arctan2(np.cross(unit(q),unit(f))@d,unit(q)@unit(f));Rr=axang(d,an);T[s+'Hand']=(Rr@R*k,H[s+'Hand'],J[s+'Hand']);a=T[s+'ForeArm'];T[s+'ForeArm']=(Rr@a[0],a[1],a[2])
        for f in FG:
            for i in(1,2,3,4):
                n=s+'Hand'+f+str(i);J[n]=T[s+'Hand'][0]@(H[n]-H[s+'Hand'])+J[s+'Hand'];T[n]=T[s+'Hand']
        T[s+'Foot']=(np.eye(3)*1.02,H[s+'Foot'],J[s+'Foot']);T[s+'ToeBase']=T[s+'Foot']
    P=np.zeros_like(X)
    for b,(R,a,c) in T.items():
        w=W[:,BI[b]:BI[b]+1]
        if w.any():P+=w*((X-a)@R.T+c)
    for b,q in(('Hips',torso),('Spine',torso),('Spine1',torso),('Spine2',torso),('LeftShoulder',torso),('RightShoulder',torso),('Neck',neck),('Head',head)):P+=W[:,BI[b]:BI[b]+1]*q
    return dict(P=P,W=W,X=X,H=H,T=T,V=V)
def faces():return (mh.REG[mh.FV]!=255).all(1) # body without the helper shapes
def normals(P,F):
    n=np.zeros_like(P);a,b,c,d=(P[F[:,k]] for k in range(4));f=np.cross(c-a,d-b)
    for k in range(4):np.add.at(n,F[:,k],f)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
