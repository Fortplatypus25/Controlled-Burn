# Stage A: patterns from the base outfit -> jacket, shirt, trousers, boots; drape with a cloth sim
import sys
from rlib import *
import bmesh,numpy as np,random
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
W=WORK;import os
WHAT=sys.argv[1]
bpy.ops.wm.open_mainfile(filepath=W+'base.blend')
arm=bpy.data.objects['Armature'];J={b.name:arm.matrix_world@b.head_local for b in arm.data.bones}
def act(o):bpy.ops.object.select_all(action='DESELECT');o.hide_set(False);o.select_set(True);bpy.context.view_layer.objects.active=o
jk=bpy.data.objects['Base_Jacket'];jk.name='Jacket';pt=bpy.data.objects['Base_Trousers'];pt.name='Pants';inner=bpy.data.objects['Base_Shirt']
act(pt);mm=pt.modifiers.new('d','DECIMATE');mm.ratio=9000/len(pt.data.polygons);bpy.ops.object.modifier_apply(modifier='d') # the remesher likes it even and light
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def bvh(os):
    bm=bmesh.new()
    for o in os:bm.from_mesh(o.data)
    t=BVHTree.FromBMesh(bm);bm.free();return t
head=bpy.data.objects['Base_Head']
# ---- shirt: rings cast out from the spine onto the suit's inner form, closing to a crew neck
T=bvh([inner,pt]);H=bvh([head]);NA=72;rows=[]
def cast(t,o,d,mx):
    h=t.ray_cast(Vector(o),Vector(d),mx);return h[3] if h[0] else None
zs=np.linspace(1.035,1.455,26);R=np.zeros((len(zs),NA));C=[]
for i,z in enumerate(zs):
    C.append((0,float(np.interp(z,[.95,1.12,1.25,1.37,1.52],[-.012,-.015,-.005,-.005,.015])),z))
    for k in range(NA):
        a=k/NA*2*math.pi;d=(math.sin(a),-math.cos(a),0);r=cast(T,C[i],d,.24);lim=1/math.sqrt((math.sin(a)/.172)**2+(math.cos(a)/.128)**2);R[i,k]=min(r if r else lim,lim)
from scipy.ndimage import gaussian_filter
R=gaussian_filter(R,(1.6,1.6),mode=('nearest','wrap'))-.013
P=[[Vector((C[i][0]+math.sin(k/NA*2*math.pi)*R[i,k],C[i][1]-math.cos(k/NA*2*math.pi)*R[i,k],zs[i])) for k in range(NA)] for i in range(len(zs))]
neck=[]
for k in range(NA):
    a=k/NA*2*math.pi;f=(1+math.cos(a))/2;z=1.580-.040*f;c=Vector((0,.006-.010*f,z));d=Vector((math.sin(a),-math.cos(a),0));h=H.ray_cast(c,d,.2);r=h[3] if h[0] else .075;neck.append(c+d*(r+.0045))
nk=np.array([list(v) for v in neck]);nk=gaussian_filter(nk,(1.5,0),mode='wrap')
base=np.array([[list(v) for v in P[-1]]])[0];tan=base-np.array([list(v) for v in P[-3]])
N=9
for j in range(1,N+1):
    t=j/N;b0=base;b3=nk;b1=base+np.array([0,0,1])*.055*np.abs(np.sin(np.arange(NA)/NA*2*np.pi))[:,None]+np.array([0,0,.02]);b2=nk+(base-nk)*np.array([.45,.45,.12]);q=(1-t)**3*b0+3*(1-t)**2*t*b1+3*(1-t)*t*t*b2+t**3*b3;P.append([Vector(v) for v in q])
P=[P[0]]+[[ (lambda h,v:v if (h[0] is None or (v-h[0]).dot(h[1])>.005 or h[3]>.03) else h[0]+h[1]*.005)(H.find_nearest(v),v) for v in r] for r in P[1:]]
P.append([Vector(v)+Vector((0,0,-.006))-(Vector(v)-Vector((0,.012,v[2]))).normalized()*.004 for v in nk]) # rolled collar edge
V=[v for r in P for v in r];F=[(i*NA+k,i*NA+(k+1)%NA,(i+1)*NA+(k+1)%NA,(i+1)*NA+k) for i in range(len(P)-1) for k in range(NA)]
me=bpy.data.meshes.new('Shirt');me.from_pydata(V,[],F);sh=bpy.data.objects.new('Shirt',me);bpy.context.scene.collection.objects.link(sh)
uv=me.uv_layers.new(name='UVMap')
for p in me.polygons:
    for li,vi in zip(p.loop_indices,p.vertices):
        k=vi%NA;i=vi//NA
        if k==0 and any(v%NA>NA/2 for v in p.vertices):k=NA
        uv.data[li].uv=(k/NA,i/(len(P)-1))
# ---- limb mannequin for collisions
def cap(name,pts,rad,n=20):
    vs=[];fs=[];ps=[]
    for i in range(len(pts)-1):
        for s in range(8):ps.append((pts[i].lerp(pts[i+1],s/8),rad[i]+(rad[i+1]-rad[i])*s/8,(pts[i+1]-pts[i]).normalized()))
    ps.append((pts[-1],rad[-1],ps[-1][2]))
    for c,r,d in ps:
        u=d.orthogonal().normalized();v=d.cross(u)
        for k in range(n):a=k/n*2*math.pi;vs.append(c+(u*math.cos(a)+v*math.sin(a))*r)
    for i in range(len(ps)-1):
        for k in range(n):fs.append((i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k))
    m=bpy.data.meshes.new(name);m.from_pydata(vs,[],fs);o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o);bm=bmesh.new();bm.from_mesh(m);bmesh.ops.holes_fill(bm,edges=bm.edges);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(m);bm.free();return o
def mid(a,b,t):return J[a].lerp(J[b],t)
col=[]
for s in('Left','Right'):
    col.append(cap(s+'ArmC',[mid(s+'Shoulder',s+'Arm',.75),J[s+'Arm'],J[s+'ForeArm'],J[s+'Hand']],[.048,.05,.039,.028]))
    x=1 if s=='Left' else -1
    col.append(cap(s+'LegC',[J[s+'UpLeg']+Vector((0,0,-.05)),mid(s+'UpLeg',s+'Leg',.5),J[s+'Leg'],mid(s+'Leg',s+'Foot',.4),J[s+'Foot']],[.076,.071,.053,.052,.04]))
# ---- pre-shape + drape
def sub(o,l):
    act(o);m=o.modifiers.new('s','SUBSURF');m.levels=l;m.render_levels=l;bpy.ops.object.modifier_apply(modifier='s')
for o in (jk,pt):o.data.shape_keys and o.shape_key_clear()
def gw(o,names):
    ids={o.vertex_groups[n].index for n in names if n in o.vertex_groups};return np.array([sum(g.weight for g in v.groups if g.group in ids) for v in o.data.vertices])
def co(o):a=np.empty(len(o.data.vertices)*3);o.data.vertices.foreach_get('co',a);return a.reshape(-1,3)
def setco(o,a):o.data.vertices.foreach_set('co',a.ravel());o.data.update()
def boundary(o):
    bm=bmesh.new();bm.from_mesh(o.data);b=np.array([v.is_boundary for v in bm.verts]);bm.free();return b
# ---- jacket: solid volume from the suit + torso + arms, then cut the openings
def clip(V,F,f): # keep f>0, cutting triangles exactly
    V=[tuple(v) for v in V];f=list(f);cache={};out=[]
    def x(a,b):
        k=(min(a,b),max(a,b))
        if k not in cache:t=f[a]/(f[a]-f[b]);V.append(tuple(V[a][i]+(V[b][i]-V[a][i])*t for i in range(3)));f.append(0);cache[k]=len(V)-1
        return cache[k]
    for tri in F:
        p=[]
        for i in range(3):
            a,b=tri[i],tri[(i+1)%3]
            if f[a]>0:p.append(a)
            if (f[a]>0)!=(f[b]>0):p.append(x(a,b))
        for i in range(1,len(p)-1):out.append((p[0],p[i],p[i+1]))
    return np.array(V),np.array(out)
def jacket():
    from skimage.measure import marching_cubes
    from scipy import ndimage as nd
    from scipy.spatial import cKDTree
    h=.005;lo=np.array([-.56,-.24,.90]);n=(np.array([.56,.24,1.62])-lo)/h;n=n.astype(int)+1;g=np.stack(np.meshgrid(*[lo[i]+h*np.arange(n[i]) for i in range(3)],indexing='ij'),-1).reshape(-1,3)
    jp=co(jk);jp=jp[jp[:,2]>.93]
    d=cKDTree(jp).query(g,distance_upper_bound=.02)[0];occ=d<.006
    # torso loft interior
    ang=np.arctan2(g[:,0],-(g[:,1]-np.interp(g[:,2],zs,[c[1] for c in C])))%(2*np.pi);rr=np.hypot(g[:,0],g[:,1]-np.interp(g[:,2],zs,[c[1] for c in C]))
    zi=np.clip((g[:,2]-zs[0])/(zs[-1]-zs[0])*(len(zs)-1),0,len(zs)-1);rad=nd.map_coordinates(np.concatenate([R,R[:,:1]],1),[zi,ang/(2*np.pi)*NA],order=1,mode='nearest');occ|=(rr<rad+.012)&(g[:,2]<1.47)
    sv=np.array([list(v) for r in P[-11:-1] for v in r]);t=cKDTree(sv);dd,ii=t.query(g,distance_upper_bound=.03);occ|=dd<.012
    def capd(a,b,ra,rb):
        a,b=np.array(a),np.array(b);u=b-a;t=np.clip(((g-a)@u)/(u@u),0,1);return np.linalg.norm(g-a-t[:,None]*u,axis=1)-(ra+(rb-ra)*t)
    for s in('Left','Right'):
        for a,b,ra,rb in((mid(s+'Shoulder',s+'Arm',.6),J[s+'Arm'],.056,.062),(J[s+'Arm'],J[s+'ForeArm'],.062,.053),(J[s+'ForeArm'],J[s+'Hand'],.053,.041)):occ|=capd(a,b,ra,rb)<0
    o=occ.reshape(n);b=nd.generate_binary_structure(3,1);ball=np.linalg.norm(np.stack(np.meshgrid(*[np.arange(-4,5)]*3,indexing='ij'),-1),axis=-1)<=4.2;o=nd.binary_closing(np.pad(o,6),ball)[6:-6,6:-6,6:-6];o=np.pad(o,1)
    for ax in(0,1,2):
        o|=np.stack([nd.binary_fill_holes(q) for q in np.moveaxis(o,ax,0)]).transpose({0:(0,1,2),1:(1,0,2),2:(1,2,0)}[ax])
    f=nd.gaussian_filter(o.astype('f4'),1.9);V,F,_,_=marching_cubes(f,.42);V=(V-1)*h+lo;F=F[:,::-1]
    lab=None
    smo=lambda a,b,x:smooth(a,b,x)
    V,F=clip(V,F,V[:,2]-.985-.10*0-.012*np.cos(np.arctan2(V[:,0],-V[:,1]))*0)
    for s,x in(('Left',1),('Right',-1)):
        d=np.array(J[s+'Hand']-J[s+'ForeArm']);d/=np.linalg.norm(d);q=(np.array(J[s+'Hand'])+d*.012-V)@d;q=np.where(V[:,0]*x>.30,q,1.);V,F=clip(V,F,q)
    z=V[:,2];nk=np.hypot(V[:,0]/.086,(V[:,1]-.012)/.080)-1;nk=np.where(z>1.45,nk,1.);nk=np.maximum(nk,(1.50-z)*30)
    w=np.interp(z,[.98,1.1,1.3,1.42,1.50,1.56],[.092,.080,.078,.074,.080,.088]);fr=(np.abs(V[:,0])-w)/.08;fr=np.where(V[:,1]<.0,fr,np.where((z>1.46)&(V[:,1]<.03),np.maximum(fr,V[:,1]*30),1.))
    V,F=clip(V,F,np.minimum(nk,fr))
    m=bpy.data.meshes.new('J');m.from_pydata([tuple(v) for v in V],[],[tuple(int(i) for i in t) for t in F]);bm=bmesh.new();bm.from_mesh(m);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6);bmesh.ops.dissolve_degenerate(bm,dist=1e-5,edges=bm.edges);bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    seen=set();best=[]
    for f0 in bm.faces:
        if f0 in seen:continue
        st=[f0];seen.add(f0);gx=[]
        while st:
            q=st.pop();gx.append(q)
            for e in q.edges:
                for k in e.link_faces:
                    if k not in seen:seen.add(k);st.append(k)
        if len(gx)>len(best):best=gx
    bs=set(best);bmesh.ops.delete(bm,geom=[q for q in bm.faces if q not in bs],context='FACES');
    for it in range(6):
        bad=[v for v in bm.verts if not v.is_manifold or any(len(e.link_faces)>2 for e in v.link_edges)]
        bad+=[v for v in bm.verts if sum(e.is_boundary for e in v.link_edges)>2]
        lo_=[v for v in bm.verts if not v.link_faces]
        if not bad and not lo_:break
        print('bad',len(bad),len(lo_));bmesh.ops.delete(bm,geom=list(set(bad+lo_)),context='VERTS')
    for it in range(12): # relax ragged cut edges along the boundary only
        nb={v:[e.other_vert(v).co.copy() for e in v.link_edges if e.is_boundary] for v in bm.verts if v.is_boundary}
        for v,q in nb.items():
            if len(q)==2:v.co=v.co*.5+(q[0]+q[1])*.25
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(m);bm.free();print('shell',len(m.vertices),len(m.polygons));return m
def quads(o,n,src=None):
    act(o)
    if src is None:src=o.copy();src.data=o.data.copy();bpy.context.scene.collection.objects.link(src)
    act(o)
    print(o.name,bpy.ops.object.quadriflow_remesh(mode='FACES',target_faces=n,use_preserve_boundary=True,use_preserve_sharp=False,use_mesh_symmetry=False,smooth_normals=False,seed=1),len(o.data.vertices),len(o.data.polygons))
    o.vertex_groups.clear();m=o.modifiers.new('dt','DATA_TRANSFER');m.object=src;m.use_vert_data=True;m.data_types_verts={'VGROUP_WEIGHTS'};m.vert_mapping='POLYINTERP_NEAREST';m.layers_vgroup_select_src='ALL';m.layers_vgroup_select_dst='NAME';act(o);bpy.ops.object.datalayout_transfer(modifier='dt');bpy.ops.object.modifier_apply(modifier='dt');bpy.data.objects.remove(src,do_unlink=True)
    act(o);sm=o.modifiers.new('sm','CORRECTIVE_SMOOTH') if 0 else None
old=jk.copy();old.data=jk.data.copy();bpy.context.scene.collection.objects.link(old)
if WHAT=='jk':
    jk.data=jacket();[jk.vertex_groups.new(name=g.name) for g in old.vertex_groups if g.name not in jk.vertex_groups];act(jk);mm=jk.modifiers.new('d','DECIMATE');mm.ratio=.3;bpy.ops.object.modifier_apply(modifier='d');quads(jk,4400,old)
    bm=bmesh.new();bm.from_mesh(jk.data) # the remesher seals the cuffs: reopen them
    for x,sd in((1,'Left'),(-1,'Right')):
        d=(J[sd+'Hand']-J[sd+'ForeArm']).normalized();c=J[sd+'Hand']-d*.002;fs=[f for f in bm.faces if f.calc_center_median().x*x>.32];ge=fs+list({e for f in fs for e in f.edges})+list({v for f in fs for v in f.verts});bmesh.ops.bisect_plane(bm,geom=ge,plane_co=c,plane_no=d,clear_outer=True)
    bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if v.is_boundary],dist=.003);bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=5);bm.to_mesh(jk.data);bm.free()
    assert len(jk.data.vertices)<9000
    lo=jk.copy();lo.data=jk.data.copy();lo.name='JacketLo';bpy.context.scene.collection.objects.link(lo);sub(jk,1)
if WHAT=='pt':quads(pt,3000);lo=pt.copy();lo.data=pt.data.copy();lo.name='PantsLo';bpy.context.scene.collection.objects.link(lo);sub(pt,1);bpy.data.objects.remove(old,do_unlink=True)
for o in (jk,pt):o.data.shape_keys and o.shape_key_clear()
rng=np.random.default_rng(4)
def drape(o,start,pin,frames,shrink,bend,mass=.4,tension=30,gap=.0035):
    setco(o,start);o.shape_key_add(name='B');k=o.data.shape_keys
    vg=o.vertex_groups.new(name='PIN')
    for i,w in enumerate(pin):
        if w>.001:vg.add([i],float(w),'REPLACE')
    c=o.modifiers.new('cloth','CLOTH');s=c.settings;s.quality=8;s.mass=mass;s.tension_stiffness=tension;s.compression_stiffness=tension;s.shear_stiffness=tension*.4;s.bending_stiffness=bend;s.vertex_group_mass='PIN';s.shrink_min=shrink;s.shrink_max=shrink;s.air_damping=2;s.tension_damping=12;s.bending_damping=.6
    cs=c.collision_settings;cs.collision_quality=3;cs.distance_min=gap;cs.use_self_collision=False;c.point_cache.frame_start=1;c.point_cache.frame_end=frames
    sc=bpy.context.scene;sc.frame_end=frames
    for f in range(1,frames+1):sc.frame_set(f)
    dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg);a=np.empty(len(o.data.vertices)*3);e.data.vertices.foreach_get('co',a);o.modifiers.clear();o.shape_key_clear();setco(o,a.reshape(-1,3));o.vertex_groups.remove(o.vertex_groups['PIN']);print(o.name,'drape moved',float(np.abs(a.reshape(-1,3)-start).max()),'nan',bool(np.isnan(a).any()))
def collide(o,on=True):
    if on:o.modifiers.new('col','COLLISION');o.collision.thickness_outer=.004;o.collision.cloth_friction=8
    else:o.modifiers.clear()
bpy.context.scene.gravity=(0,0,-9.8)
# trousers: widen the calf a little, gather the hem above the boot
a=co(pt)
for x,s in((1,'Left'),(-1,'Right')):
    m=np.sign(a[:,0])==x;z=a[:,2];ax=np.array([np.interp(z,[.126,.567,1.02],[J[s+'Foot'][i],J[s+'Leg'][i],J[s+'UpLeg'][i]]) for i in(0,1)]).T
    k=1-smooth(.42,.20,z)*.0-.42*smooth(.36,.235,z)*1;k=np.where(z<.36,1-.40*smooth(.36,.24,z),1+.05*smooth(.95,.75,z)*smooth(.36,.5,z))
    for i in(0,1):a[m,i]=(ax[:,i]+(a[:,i]-ax[:,i])*k)[m]
z=a[:,2].copy();a[:,2]=np.where(z<.62,z+.050*smooth(.60,.10,z),z) # shortened: becomes slack that folds
pin=np.clip(smooth(1.0,1.05,z)+smooth(.285,.245,a[:,2]),0,1);bdb=boundary(pt)
if WHAT=='pt':
    for o in col:
        if 'Leg' in o.name:collide(o)
    rest=co(pt)
    def slackdrape(o,start,rest,*q,**k): # rest lengths come from the unshortened pattern
        drape(o,start,*q,**k)
    a+=rng.normal(0,.0006,a.shape)
    drape(pt,a,pin,30,-.05,.4,tension=25)
else:
    # jacket, put on over the trousers as they hang (stage 'pt' has to be done first)
    with bpy.data.libraries.load(W+'a_pt.blend') as (s_,d_):d_.objects=['Pants']
    pt.data=d_.objects[0].data;TT=bvh([pt]);b=co(jk)
    for i in np.nonzero((b[:,2]<1.12)&(np.abs(b[:,0])<.30))[0]:
        h=TT.find_nearest(Vector(b[i]))
        if h[0] and h[3]<.06 and (Vector(b[i])-h[0]).dot(h[1])<.009:b[i]=h[0]+h[1]*.009
    setco(jk,b);wa=gw(jk,['LeftForeArm','RightForeArm','LeftHand','RightHand']);st=b.copy()
    for x,s in((1,'Left'),(-1,'Right')):
        d=np.array(J[s+'Hand']-J[s+'ForeArm']);L=np.linalg.norm(d);d/=L;t=((b-np.array(J[s+'ForeArm']))@d)/L;m=np.sign(b[:,0])==x
        st[m]-=(d[None]*(.006*smooth(0,.9,t)*(wa>.3))[:,None])[m]
    bd=boundary(jk);cuff=(np.abs(st[:,0])>.38)&bd
    pin=np.clip(smooth(1.43,1.50,b[:,2])*(np.abs(b[:,0])<.17)+cuff*1.,0,1);st+=rng.normal(0,.0007,st.shape)
    for o in col:
        if o.modifiers:o.modifiers.clear()
        if 'Arm' in o.name:collide(o)
    collide(sh);collide(pt)
    drape(jk,st,pin,30,-.018,2.2,mass=.6,tension=40)
    collide(sh,False);collide(pt,False)
    for o in col:o.modifiers.clear()
if WHAT=='jk':
    # the shirt is tucked in: cut along the waistband, everything below lies inside
    bm=bmesh.new();bm.from_mesh(sh.data)
    for z_ in(1.0785,1.0745):bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,-.01,z_),plane_no=Vector((0,-.16,1)).normalized())
    bm.to_mesh(sh.data);bm.free();q=co(sh)
    for i in np.nonzero(q[:,2]-.16*(q[:,1]+.01)<1.0786)[0]:
        h=TT.find_nearest(Vector(q[i]))
        if h[0] and h[3]<.05 and (Vector(q[i])-h[0]).dot(h[1])>-.0035:p_=h[0]-h[1]*.0035;q[i,0],q[i,1]=p_.x,p_.y
    setco(sh,q)
    # the hem is two layers of stiff leather: it takes no sharp creases
    q=co(jk);E_=np.empty(len(jk.data.edges)*2,'i4');jk.data.edges.foreach_get('vertices',E_);E_=E_.reshape(-1,2);ba=boundary(jk);bd=ba&(q[:,2]<1.12)&(np.abs(q[:,0])<.30);cu=ba&(np.abs(q[:,0])>.38);st_=np.where(bd|cu,0,99)
    for _ in range(7):np.minimum.at(st_,E_[:,0],st_[E_[:,1]]+1);np.minimum.at(st_,E_[:,1],st_[E_[:,0]]+1)
    hw=np.clip(1-st_/7,0,1)*(st_<99)*((q[:,2]<1.10)|(np.abs(q[:,0])>.36));bn=np.zeros(len(q),bool);bm=bmesh.new();bm.from_mesh(jk.data);be={tuple(sorted(v.index for v in e.verts)) for e in bm.edges if e.is_boundary};bm.free();isb=np.array([tuple(sorted(e)) in be for e in E_.tolist()])
    front=ba&~bd; # front edges and the ends of the sleeves stay
    side=E_[isb&bd[E_[:,0]]&bd[E_[:,1]]];al=E_[~isb]
    for _ in range(26):
        t=np.zeros_like(q);n=np.zeros(len(q))
        for a_,b_ in((0,1),(1,0)):
            m=~bd[al[:,a_]];np.add.at(t,al[m,a_],q[al[m,b_]]);np.add.at(n,al[m,a_],1);np.add.at(t,side[:,a_],q[side[:,b_]]);np.add.at(n,side[:,a_],1)
        k=(n>1)&~front;q[k]+=((t[k]/n[k][:,None]-q[k])*(hw[k]*.6)[:,None])
    setco(jk,q)
    # room for belt and loops: where they would show through, the jacket gives way softly
    wear=bvh([pt,sh]+[o for o in bpy.data.objects if o.name=='Belt' or o.name.startswith('Loop_')]);q=co(jk);n_=np.empty(len(q)*3);jk.data.vertices.foreach_get('normal',n_);n_=n_.reshape(-1,3);need=np.zeros(len(q))
    for i in np.nonzero((q[:,2]<1.16)&(q[:,2]>.90)&(np.abs(q[:,0])<.26))[0]:
        v,n=Vector(q[i]),Vector(n_[i]);h=wear.ray_cast(v-n*.002,n,.03);need[i]=h[3]+.0025 if h[0] else max(0,.0045-(lambda g:g[3] if g[0] else 1)(wear.ray_cast(v,-n,.0045)))
    E_=np.empty(len(jk.data.edges)*2,'i4');jk.data.edges.foreach_get('vertices',E_);E_=E_.reshape(-1,2);dg_=np.maximum(np.bincount(E_.ravel(),minlength=len(q)),1);w=need.copy()
    for _ in range(3):t=w.copy();np.maximum.at(t,E_[:,0],w[E_[:,1]]*.88);np.maximum.at(t,E_[:,1],w[E_[:,0]]*.88);w=t
    for _ in range(8):t=np.bincount(E_[:,0],w[E_[:,1]],len(q))+np.bincount(E_[:,1],w[E_[:,0]],len(q));w=np.maximum(need,w*.5+t/dg_*.5)
    print('gives way',(need>0).sum(),need.max().round(4));setco(jk,q+n_*w[:,None])
setco(lo,co(jk if WHAT=='jk' else pt)[:len(lo.data.vertices)])
if WHAT=='pt': # a clean waistband, a finger's breadth above the belt
    for o in(pt,lo):
        bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,-.01,1.0735),plane_no=Vector((0,-.16,1)).normalized(),clear_outer=True);bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if v.is_boundary or any(e.is_boundary for e in v.link_edges)],dist=.0022);bm.to_mesh(o.data);bm.free()
        q=co(o);n_=np.empty(len(q)*3);o.data.vertices.foreach_get('normal',n_);setco(o,q-n_.reshape(-1,3)*(.0032*smooth(1.018,1.031,q[:,2]-.16*(q[:,1]+.01)))[:,None]) # the belt presses it in
lo.hide_render=True
bpy.data.objects.remove(inner,do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=W+f'a_{WHAT}.blend')
S=W
for o in bpy.data.objects:
    if o.type=='MESH':
        for p in o.data.polygons:p.use_smooth=True
        o.hide_render=o in col or o is lo or o.name=='Base_Body'
def mt(o,c,r=.5):
    m=bpy.data.materials.new('c');m.use_nodes=True;n=m.node_tree.nodes['Principled BSDF'];n.inputs['Base Color'].default_value=(*c,1);n.inputs['Roughness'].default_value=r;o.data.materials.clear();o.data.materials.append(m)
mt(jk,(.12,.11,.11),.35);mt(sh,(.05,.05,.05),.9);mt(pt,(.12,.12,.12),.7)
light(1.6)
if WHAT=='jk':pt.hide_render=False;shot(S+'a0.png',(.5,-1.6,1.45),(0,0,1.25),(800,900),45,8);shot(S+'a1.png',(-1.0,1.6,1.5),(0,0,1.25),(700,900),45,8)
else:jk.hide_render=True;shot(S+'a2.png',(.9,-2.2,.8),(0,0,.6),(600,900),52,8);shot(S+'a3.png',(-.9,2.2,.8),(0,0,.6),(600,900),52,8)
