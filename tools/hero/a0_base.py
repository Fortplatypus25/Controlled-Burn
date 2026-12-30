# Stage A0: what the clothes are cut from. MakeHuman's free body (CC0) in the hero's pose gives the volumes of jacket, shirt, trousers and boots,
# the skeleton and the skin weights; belt, loops and buckle are made here -> work/base.blend
from rlib import *
import numpy as np
from body import *
from skimage.measure import marching_cubes
from scipy import ndimage as nd
from mathutils.bvhtree import BVHTree
reset();S=pose();P,W=S['P'],S['W'];F=mh.FV[faces()];N=normals(P,F);H=.005
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# ---- distance to the body, measured from 25 points on every face
g=(np.arange(5)+.5)/5;u,v=[x.ravel() for x in np.meshgrid(g,g)];k=np.stack([(1-u)*(1-v),u*(1-v),u*v,(1-u)*v],1);Q=np.einsum('sk,fkc->fsc',k,P[F]).reshape(-1,3);Qn=np.einsum('sk,fkc->fsc',k,N[F]).reshape(-1,3);Qn/=np.linalg.norm(Qn,axis=1,keepdims=True);T=cKDTree(Q)
used=np.unique(F);TV=cKDTree(P[used])
def dist(p,mx=.12):
    d,i=T.query(p,distance_upper_bound=mx,workers=-1);ok=i<len(Q);o=np.full(len(p),mx);o[ok]=d[ok]*np.where(((p[ok]-Q[i[ok]])*Qn[i[ok]]).sum(1)<0,-1,1);return o
def grid(lo,hi):
    lo=np.array(lo);n=((np.array(hi)-lo)/H).astype(int)+1;return lo,np.stack(np.meshgrid(*[lo[i]+H*np.arange(n[i]) for i in range(3)],indexing='ij'),-1)
def capsule(p,a,b,ra,rb):a,b=np.array(a),np.array(b);u=b-a;t=np.clip(((p-a)@u)/(u@u),0,1);return np.linalg.norm(p-a-t[...,None]*u,axis=-1)-(ra+(rb-ra)*t)
def surface(f,lo,soft=1.2):
    """mesh of the volume f<0"""
    o=f<0
    for a in(0,1,2):o|=np.moveaxis(np.stack([nd.binary_fill_holes(q) for q in np.moveaxis(o,a,0)]),0,a)
    f=np.where(o&(f>0),-.02,np.clip(f,-.02,.02));V,Fc,_,_=marching_cubes(nd.gaussian_filter(f,soft),0);return V*H+lo,Fc[:,::-1]
def cut(V,Fc,f):
    """keeps f>0, cutting triangles exactly"""
    V=V.tolist();f=f.tolist();memo={};out=[]
    def x(a,b):
        k=(min(a,b),max(a,b))
        if k not in memo:t=f[a]/(f[a]-f[b]);V.append([V[a][i]+(V[b][i]-V[a][i])*t for i in range(3)]);memo[k]=len(V)-1
        return memo[k]
    for tri in Fc.tolist():
        p=[]
        for i in range(3):
            a,b=tri[i],tri[(i+1)%3]
            if f[a]>0:p.append(a)
            if (f[a]>0)!=(f[b]>0):p.append(x(a,b))
        out+=[(p[0],p[i],p[i+1]) for i in range(1,len(p)-1)]
    V=np.array(V);Fc=np.array(out);i=np.unique(Fc);m=np.zeros(len(V),int);m[i]=np.arange(len(i));return V[i],m[Fc]
def clean(V,Fc):
    """one sound piece: no double points, slivers or loose crumbs"""
    import bmesh
    bm=bmesh.new();vs=[bm.verts.new(v) for v in V.tolist()]
    for f in Fc.tolist():
        if len(set(f))==3:
            try:bm.faces.new([vs[i] for i in f])
            except ValueError:pass
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=2e-4);bmesh.ops.dissolve_degenerate(bm,dist=2e-4,edges=bm.edges);bmesh.ops.triangulate(bm,faces=bm.faces)
    for _ in range(8):
        seen=set();best=[]
        for f0 in bm.faces:
            if f0 in seen:continue
            st=[f0];seen.add(f0);g_=[]
            while st:
                q=st.pop();g_.append(q)
                for e in q.edges:
                    for k in e.link_faces:
                        if k not in seen:seen.add(k);st.append(k)
            if len(g_)>len(best):best=g_
        bs=set(best);bmesh.ops.delete(bm,geom=[q for q in bm.faces if q not in bs],context='FACES');bad=[v for v in bm.verts if not v.link_faces or any(len(e.link_faces)>2 for e in v.link_edges) or sum(e.is_boundary for e in v.link_edges)>2]
        if not bad:break
        bmesh.ops.delete(bm,geom=bad,context='VERTS')
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.verts.index_update();return np.array([v.co for v in bm.verts]),np.array([[v.index for v in f.verts] for f in bm.faces])
def weights(V,Fc,n=14):
    """skin weights of the body under every point, evened out over the cloth"""
    d,i=TV.query(V,8,workers=-1);w=1/(d+.004)**2;w=(W[used[i]]*(w/w.sum(1,keepdims=True))[...,None]).sum(1);from scipy.sparse import coo_matrix
    a=np.concatenate([Fc[:,0],Fc[:,1],Fc[:,2]]);b=np.concatenate([Fc[:,1],Fc[:,2],Fc[:,0]]);A=coo_matrix((np.ones(2*len(a)),(np.r_[a,b],np.r_[b,a])),shape=(len(V),)*2).tocsr();A.data[:]=1;D=np.maximum(np.asarray(A.sum(1)),1)
    for _ in range(n):w=w*.5+(A@w)/D*.5
    return w/w.sum(1,keepdims=True)
def make(name,V,Fc,w=None,uv=None):
    m=bpy.data.meshes.new(name);m.from_pydata(np.asarray(V).tolist(),[],[list(map(int,f)) for f in Fc]);o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o)
    for p in m.polygons:p.use_smooth=True
    if uv is not None:m.uv_layers.new(name='UVMap').data.foreach_set('uv',np.asarray(uv,'f4').ravel())
    if w is not None:
        for b in range(len(B)):
            q=np.nonzero(w[:,b]>.004)[0]
            if len(q):
                vg=o.vertex_groups.new(name=B[b])
                for i in q:vg.add([int(i)],float(w[i,b]),'REPLACE')
    return o
# ---- skeleton
a=bpy.data.armatures.new('Armature');arm=bpy.data.objects.new('Armature',a);bpy.context.scene.collection.objects.link(arm);bpy.context.view_layer.objects.active=arm;bpy.ops.object.mode_set(mode='EDIT');kid={}
for b,p in PARENT.items():kid.setdefault(p,[]).append(b)
for b in B:
    e=a.edit_bones.new(b);e.head=J[b];c=[q for q in kid.get(b,[]) if q in('Spine','Spine1','Spine2','Neck','Head','HeadTop_End') or q.endswith(('Arm','Hand','Leg','Foot','ToeBase','Toe_End','Middle1','2','3','4'))];t=J[c[0]] if c else J[b]+(J[b]-J[PARENT[b]])*.6;e.tail=t
for b,p in PARENT.items():
    if p:a.edit_bones[b].parent=a.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
# ---- jacket and shirt: shells around trunk and arms
lo,G=grid([-.58,-.24,.90],[.58,.24,1.60]);s_=G.shape[:3];p=G.reshape(-1,3);d=dist(p).reshape(s_);x,y,z=np.abs(G[...,0]),G[...,1],G[...,2]
armd=np.minimum(*[np.minimum(capsule(G,J[s+'Arm'],J[s+'ForeArm'],0,0),capsule(G,J[s+'ForeArm'],J[s+'Hand'],0,0)) for s in('Left','Right')]);tr=capsule(G,[0,0,.9],[0,.01,1.42],0,0);isarm=ss(-.03,.03,tr-.12-armd)
f=d-((np.interp(z,[.93,1.05,1.12,1.20,1.28,1.36,1.45],[.022,.020,.023,.027,.025,.019,.017])+np.interp(z,[.93,1.05,1.12,1.20,1.28,1.36,1.45],[.010,.012,.019,.024,.017,.006,0])*ss(.45,.95,x/np.hypot(x,y+.01)))*(1-isarm)+.013*isarm);f=np.maximum(f,z-1.545);jl=surface(f,lo,1.5);dw=(jl[0]-J['LeftHand']*[1,1,1])@((J['LeftHand']-J['LeftForeArm'])/np.linalg.norm(J['LeftHand']-J['LeftForeArm']));dr=(jl[0]-J['RightHand'])@((J['RightHand']-J['RightForeArm'])/np.linalg.norm(J['RightHand']-J['RightForeArm']))
V,Fc=cut(*jl,np.minimum(np.where(jl[0][:,0]>.3,-dw+.004,1),np.where(jl[0][:,0]<-.3,-dr+.004,1)));make('Base_Jacket',V,Fc,weights(V,Fc))
f=np.maximum(d-.015,np.maximum(np.maximum(z-1.50,.97-z),x-.19));V,Fc=surface(f,lo);make('Base_Shirt',V,Fc)
# ---- trousers: snug at the waist (a_garments trims the waistband when the cloth hangs), straight from the knee down
lo,G=grid([-.29,-.24,.04],[.29,.24,1.14]);s_=G.shape[:3];z=G[...,2];d=dist(G.reshape(-1,3)).reshape(s_);off=np.interp(z,[.05,.30,.52,.66,.85,.97,1.03,1.1],[.024,.019,.013,.012,.009,.005,.004,.004]);f=np.where(z<.17,.03,d-off) # the shoe is not part of it
E_=np.array([1,.80,1]) # wider from front to back than across
for s in('Left','Right'):f=np.minimum(f,np.where(z<J[s+'Leg'][2]+.02,capsule(G*E_,(J[s+'Leg']+[0,.004,0])*E_,(J[s+'Foot']+[0,-.010,-.04])*E_,.060,.058),1))
f=nd.gaussian_filter(np.clip(f,-.03,.03),(0,0,1.5));V,Fc=surface(f,lo,1.6);waist=lambda V:1.100+.16*(V[:,1]+.01)-V[:,2];V,Fc=cut(V,Fc,waist(V));V,Fc=cut(V,Fc,V[:,2]-.08);V,Fc=clean(V,Fc);make('Base_Trousers',V,Fc,weights(V,Fc));TP=BVHTree.FromPolygons(V.tolist(),Fc.tolist())
# ---- belt, seven loops, buckle
def ring(h,n=112):
    """points on the waistband h below its edge"""
    R=[]
    for i in range(n):
        t=2*math.pi*i/n;e=Vector((math.sin(t),-math.cos(t),0));q=Vector((0,-.012,1.0));c=Vector((0,-.012,0))
        for _ in range(4):
            c.z=q.z;hit=TP.ray_cast(c+e*.3,-e,.3)
            if hit[0]:q=hit[0]
            q.z=1.074+.16*(q.y+.01)-h
        R.append(np.array(q))
    R=np.array(R);R=nd.gaussian_filter1d(R,1.5,axis=0,mode='wrap');return R
def frames(R):
    t=np.roll(R,-1,0)-np.roll(R,1,0);t/=np.linalg.norm(t,axis=1,keepdims=True);up=np.array([0,-.16,1.])*[1,-1,1];up=up/np.linalg.norm(up);n=np.cross(t,up);n/=np.linalg.norm(n,axis=1,keepdims=True);s=np.sign((n*(R-R.mean(0))).sum());return t,n*s,np.cross(n*s,t)*np.sign((np.cross(n*s,t)@up).sum())
R=ring(.026);n_=len(R);t,nr,up=frames(R);L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.r_[R,R[:1]],axis=0),axis=1))];prof=[(-.0165,.0000),(-.0172,.0014),(-.0168,.0029),(-.0150,.0037),(-.0075,.0040),(0,.0041),(.0075,.0040),(.0150,.0037),(.0168,.0029),(.0172,.0014),(.0165,.0000)];m=len(prof)
V=np.array([R[i%n_]+up[i%n_]*a_+nr[i%n_]*(b_+.0012) for i in range(n_+1) for a_,b_ in prof]);Fc=[(i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k) for i in range(n_) for k in range(m-1)];q=V[Fc[5][0]],V[Fc[5][1]],V[Fc[5][3]]
if np.cross(q[1]-q[0],q[2]-q[0])@nr[0]<0:Fc=[f[::-1] for f in Fc]
one=np.zeros(len(B));one[BI['Hips']]=.72;one[BI['Spine']]=.28;make('Belt',V,Fc,np.tile(one,(len(V),1)),[(p_/.034*.14,L[i]/.25) for f in Fc for v_ in f for i,p_ in((v_//m,prof[v_%m][0]),)])
def boxy(c,ax_,sz,r,name,mat=1.,bend=0.):
    """small rounded block: superellipsoid grid, axes ax_ (rows), half sizes sz"""
    nu,nv=20,12;V=[];e=.42
    pw=lambda x:np.sign(x)*abs(x)**e
    for j in range(nv+1):
        for i in range(nu):
            a_=2*math.pi*i/nu;b_=math.pi*(j/nv-.5);V.append(c+ax_[0]*sz[0]*pw(math.cos(b_))*pw(math.cos(a_))+ax_[1]*sz[1]*pw(math.cos(b_))*pw(math.sin(a_))+ax_[2]*sz[2]*pw(math.sin(b_)))
    return np.array(V),[(j*nu+i,j*nu+(i+1)%nu,(j+1)*nu+(i+1)%nu,(j+1)*nu+i) for j in range(nv) for i in range(nu)]
def strip(path,out,wd,hw,th,cap=True):
    """flat band along a path: hw half width, th thickness"""
    pr=[(-1,.0),(-1,.7),(-.86,1),(.86,1),(1,.7),(1,.0)];V=np.array([path[i]+wd[i]*hw*a_+out[i]*th*b_ for i in range(len(path)) for a_,b_ in pr]);m=len(pr);return V,[(i*m+k,i*m+(k+1)%m,(i+1)*m+(k+1)%m,(i+1)*m+k) for i in range(len(path)-1) for k in range(m)]+[tuple(range(m))[::-1],tuple((len(path)-1)*m+k for k in range(m))]
def fix(V,Fc,c):
    """faces outwards from the middle line c"""
    s=sum(np.cross(V[f[1]]-V[f[0]],V[f[2]]-V[f[0]])@(V[list(f)].mean(0)-c) for f in Fc);return Fc if s>0 else [f[::-1] for f in Fc]
for j_,a_ in enumerate((38,83,138,180,222,277,322)):
    i=int(round(a_/360*n_))%n_;hts=[(.0235,.0006),(.0222,.0040),(.0195,.0060),(.0100,.0068),(-.0100,.0068),(-.0195,.0060),(-.0222,.0040),(-.0235,.0006)];path=np.array([R[i]+up[i]*h_+nr[i]*o_ for h_,o_ in hts]);tg=np.gradient(path,axis=0);tg/=np.linalg.norm(tg,axis=1,keepdims=True);out=np.cross(np.tile(t[i],(len(path),1)),tg);out*=np.sign(out[3]@nr[i]);V,Fc=strip(path,out,np.tile(t[i],(len(path),1)),.0062,.0016);make('Loop_%d'%j_,V,fix(V,Fc,path.mean(0)-nr[i]*.004),np.tile(one,(len(V),1)),np.zeros((sum(len(f) for f in Fc),2)))
# frame buckle with a prong, bent with the waist
c0=R[0]+nr[0]*.0062;T0,N0,U0=t[0],nr[0],up[0]
def bend(a_,b_,o_):return c0+T0*a_+U0*b_+N0*(o_-a_*a_*3.2)
hw,hh,rc,br=.0235,.0215,.0062,.0028;cen=[]
for k_ in range(4):
    sx,sy=((1,1),(-1,1),(-1,-1),(1,-1))[k_]
    for q_ in range(6):an=math.pi/2*(k_+q_/5);cen.append((sx*(hw-rc)+rc*math.cos(an),sy*(hh-rc)+rc*math.sin(an)))
cen=np.array(cen);nc=len(cen);tn=np.roll(cen,-1,0)-np.roll(cen,1,0);tn/=np.linalg.norm(tn,axis=1,keepdims=True);no=np.stack([tn[:,1],-tn[:,0]],1);V=[];M=10
for i in range(nc):
    for q_ in range(M):an=2*math.pi*q_/M;c_,s_n=math.cos(an),math.sin(an);V.append(bend(*(cen[i]+no[i]*br*1.15*np.sign(c_)*abs(c_)**.75),br*.8*np.sign(s_n)*abs(s_n)**.75))
Fc=[(i*M+q_,i*M+(q_+1)%M,((i+1)%nc)*M+(q_+1)%M,((i+1)%nc)*M+q_) for i in range(nc) for q_ in range(M)];V=np.array(V);mid=np.array([bend(*c_,0) for c_ in cen]);s=sum(np.cross(V[f[1]]-V[f[0]],V[f[2]]-V[f[0]])@(V[list(f)].mean(0)-mid[f[0]//M]) for f in Fc);Fc=Fc if s>0 else [f[::-1] for f in Fc];make('Buckle_Frame',V,Fc,np.tile(one,(len(V),1)),np.zeros((sum(len(f) for f in Fc),2)))
pa=[(-.0235,.0030),(-.0215,.0046),(-.012,.0043),(.004,.0034),(.016,.0036),(.0225,.0046),(.0262,.0036)];V=[];M=8
for a_,o_ in pa:
    for q_ in range(M):an=2*math.pi*q_/M;w_=.0019*(1 if a_<.02 else .8);V.append(bend(a_,math.cos(an)*w_,o_+math.sin(an)*w_*.8))
Fc=[(i*M+q_,i*M+(q_+1)%M,(i+1)*M+(q_+1)%M,(i+1)*M+q_) for i in range(len(pa)-1) for q_ in range(M)]+[tuple(range(M))[::-1],tuple((len(pa)-1)*M+q_ for q_ in range(M))];V=np.array(V);make('Buckle_Prong',V,fix(V,Fc,V.mean(0)),np.tile(one,(len(V),1)),np.zeros((sum(len(f) for f in Fc),2)))
# ---- feet: the last inside the boots
for s,x in(('Left',1),('Right',-1)):
    lo,G=grid([min(.05*x,.27*x),-.25,-.03],[max(.05*x,.27*x),.17,.20]);s_=G.shape[:3];z=G[...,2];y=G[...,1];f=dist(G.reshape(-1,3)).reshape(s_)-(.0070+.003*ss(-.12,-.16,y))
    tb,te=J[s+'ToeBase'],J[s+'Toe_End'];f=np.minimum(f,capsule(G,tb*[1,1,0]+[-.010*x,0,.058],te*[1,1,0]+[-.012*x,.018,.052],.034,.026));f=np.minimum(f,capsule(G,tb*[1,1,0]+[.022*x,.012,.052],te*[1,1,0]+[.010*x,.030,.049],.026,.021));V,Fc=surface(np.maximum(f,z-.19),lo,1.4);make('Base_Shoe'+s,V,Fc)
b_=make('Base_Body',P[used],np.searchsorted(used,F));b_.hide_render=True
# ---- neck for the collar of the shirt
q=P[used];k_=(q[:,2]>1.44)&(np.abs(q[:,0])<.125)&(np.arange(len(used))>=0);fm=k_[np.searchsorted(used,F)].all(1);Fn=np.searchsorted(used,F)[fm];i=np.unique(Fn);make('Base_Head',q[i],np.searchsorted(i,Fn))
for o in bpy.data.objects:
    if o.type=='MESH':print(o.name,len(o.data.vertices),np.array([v.co for v in o.data.vertices]).min(0).round(3),np.array([v.co for v in o.data.vertices]).max(0).round(3))
bpy.ops.wm.save_as_mainfile(filepath=WORK+'base.blend')
