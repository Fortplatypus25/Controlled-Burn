# Stage B: collar, zips, bands, pockets, pads, boots. Low-poly parts named by role; J_* parts are wrap-bound to the jacket cloth at runtime
import sys
from rlib import *
import bmesh,numpy as np
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
W=WORK
bpy.ops.wm.open_mainfile(filepath=W+'a_jk.blend')
for n in('Pants','PantsLo') :
    o=bpy.data.objects.get(n)
    if o:bpy.data.objects.remove(o,do_unlink=True)
with bpy.data.libraries.load(W+'a_pt.blend') as (a,b):b.objects=['Pants','PantsLo']
for o in b.objects:bpy.context.scene.collection.objects.link(o)
O=bpy.data.objects;arm=O['Armature'];J={b.name:arm.matrix_world@b.head_local for b in arm.data.bones}
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
def bv(o):
    bm=bmesh.new();bm.from_mesh(o.data);bm.normal_update();t=BVHTree.FromBMesh(bm);bm.free();return t
def make(name,V,F,uv=None,col=None,mat=None,flat=False):
    m=bpy.data.meshes.new(name);m.from_pydata([tuple(v) for v in V],[],F);o=O.new(name,m);bpy.context.scene.collection.objects.link(o)
    if uv:
        l=m.uv_layers.new(name='UVMap')
        for p in m.polygons:
            us=[uv[v] for v in p.vertices]
            for li,u in zip(p.loop_indices,us):l.data[li].uv=u
    if mat:
        M=bpy.data.materials.get(mat) or bpy.data.materials.new(mat);m.materials.append(M)
    for p in m.polygons:p.use_smooth=not flat
    return o
def loops(o):
    bm=bmesh.new();bm.from_mesh(o.data);bm.normal_update();E=[e for e in bm.edges if e.is_boundary];adj={}
    for e in E:
        a,b=e.verts;adj.setdefault(a,[]).append(b);adj.setdefault(b,[]).append(a)
    out=[];seen=set()
    for s in adj:
        if s in seen:continue
        L=[s];seen.add(s)
        while True:
            n=[x for x in adj[L[-1]] if x not in seen]
            if not n:break
            L.append(n[0]);seen.add(n[0])
        out.append([v.co.copy() for v in L])
    bm.free();return sorted(out,key=lambda l:-len(l))
def resample(P,step,closed=False):
    P=[Vector(p) for p in P]+([Vector(P[0])] if closed else []);d=[0]
    for a,b in zip(P,P[1:]):d.append(d[-1]+(b-a).length)
    n=max(2,round(d[-1]/step));q=[];j=0
    for i in range(n+(0 if closed else 1)):
        t=d[-1]*i/n
        while j<len(d)-2 and d[j+1]<t:j+=1
        q.append(P[j].lerp(P[j+1],(t-d[j])/max(1e-9,d[j+1]-d[j])))
    return q
def relax(P,n,closed=False):
    for _ in range(n):
        Q=[p.copy() for p in P]
        for i in range(0 if closed else 1,len(P)-(0 if closed else 1)):P[i]=Q[i]*.5+(Q[i-1]+Q[(i+1)%len(P)])*.25
    return P
D=.25 # metres per detail-texture tile
def sweep(name,P,T,prof,mat,side,closed=False,push=None,cap=True):
    """prof(s01)->[(u,v)], u along the surface away from the edge, v off the surface"""
    n=len(P);V=[];uv=[];L=0;m=None
    for i in range(n+(1 if closed else 0)):
        p=P[i%n];q=P[(i+1)%n] if(closed or i<n-1) else p;r=P[(i-1)%n] if(closed or i>0) else p;t=(q-r).normalized();h=T.find_nearest(p);N=h[1];b=side(i%n,p,t,N);b=(b-t*b.dot(t)).normalized()
        if i:L+=(P[i%n]-P[i-1]).length
        pr=prof(i/max(1,n-1));m=len(pr);w=0
        for k,(u,v) in enumerate(pr):
            c=p+b*u;hh=T.find_nearest(c);c=(hh[0]+hh[1]*v) if u>.0015 else (p+b*u+N*v)
            if k:w+=math.hypot(pr[k][0]-pr[k-1][0],pr[k][1]-pr[k-1][1])
            V.append(c);uv.append((w/D,L/D))
    R=n+(1 if closed else 0);F=[(i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k) for i in range(R-1) for k in range(m-1)]
    if cap and not closed:F+=[tuple(range(m)),tuple((R-1)*m+k for k in range(m))[::-1]]
    o=make(name,V,F,uv,mat=mat);bm=bmesh.new();bm.from_mesh(o.data);
    # orient faces off the surface
    s=0
    for f in bm.faces:
        c=f.calc_center_median();h=T.find_nearest(c);s+=f.normal.dot(h[1])*f.calc_area() if (c-h[0]).dot(h[1])>.001 else 0
    if s<0:bmesh.ops.reverse_faces(bm,faces=bm.faces)
    bm.to_mesh(o.data);bm.free();return o
def patch(name,T,origin,dirs,nu,nv,off,mat,fromd):
    """grid(u,v in 0..1)->ray target; off(u,v)->height"""
    V=[];uv=[];P0={}
    for i in range(nv+1):
        for k in range(nu+1):
            c=origin(k/nu,i/nv);d=dirs(k/nu,i/nv);h=T.ray_cast(c,d,fromd)
            if h[0] is None:h=T.find_nearest(c)
            V.append(h[0]+(h[1]*.6+d*.4).normalized()*off(k/nu,i/nv));P0[i,k]=len(V)-1
    A=np.array([list(v) for v in V]).reshape(nv+1,nu+1,3);w=np.linalg.norm(A[nv//2,1:]-A[nv//2,:-1],axis=1).sum();hh=np.linalg.norm(A[1:,nu//2]-A[:-1,nu//2],axis=1).sum()
    for i in range(nv+1):
        for k in range(nu+1):uv.append((k/nu*w/D,i/nv*hh/D))
    F=[(P0[i,k],P0[i,k+1],P0[i+1,k+1],P0[i+1,k]) for i in range(nv) for k in range(nu)];o=make(name,V,F,uv,mat=mat)
    p=o.data.polygons[len(F)//2];
    if p.normal.dot(dirs(.5,.5))<0:o.data.flip_normals()
    return o
def disc(c,n,r,h,seg=10):
    u=n.orthogonal().normalized();v=n.cross(u);V=[c+n*h];F=[]
    for j,(rr,hh) in enumerate(((r*.7,h),(r,h*.5),(r,-.001))):
        for k in range(seg):a=k/seg*2*math.pi;V.append(c+(u*math.cos(a)+v*math.sin(a))*rr+n*hh)
    F=[(0,1+k,1+(k+1)%seg) for k in range(seg)]+[(1+j*seg+k,1+(j+1)*seg+k,1+(j+1)*seg+(k+1)%seg,1+j*seg+(k+1)%seg) for j in(0,1) for k in range(seg)]
    return V,F
def join(parts):V=[];F=[];[ (F.extend([tuple(i+len(V) for i in f) for f in fs]),V.extend(vs)) for vs,fs in parts];return V,F
# ================= jacket =================
jl=O['JacketLo'];JT=bv(O['Jacket']);Ls=loops(jl);print('loops',[len(l) for l in Ls]);main=Ls[0]
i0=max(range(len(main)),key=lambda i:main[i].z+ (main[i].y*2)) # nape
main=main[i0:]+main[:i0]
if sum(p.x for p in main[:20])<0:main=main[::-1]
main=resample(main,.009,True);main=relax(main,2,True);n=len(main)
lowL=next(i for i in range(n) if main[i].z<1.0);lowR=next(i for i in range(n-1,0,-1) if main[i].z<1.0);print('hem from',lowL,lowR,n)
cn=lambda i:next(j for j in i if main[j].z<1.478)
nL=cn(range(n));nR=cn(range(n-1,0,-1));neck=main[nR:]+main[:nL+1];frontL=main[nL:lowL+1];frontR=main[lowR:nR+1][::-1];hem=main[lowL:lowR+1]
ctr=Vector((0,.0,1.25))
inward=lambda i,p,t,N:(lambda b:b if b.dot(Vector((p.x,p.y*0,0)))>0 else -b)(N.cross(t))
up=lambda i,p,t,N:(lambda b:b if b.z>0 else -b)(N.cross(t))
def facing(w,th=.0032):return lambda s:[(.030,-.004),(.012,-.0045),(0,-.0035),(-.0028,-.0005),(-.0015,.0030),(.004,th+.0012),(w*.5,th+.0008),(w-.003,th+.0008),(w-.0008,th*.6),(w,.0002)]
fL=resample(frontL,.010);fR=resample(frontR,.010)
sweep('J_FrontL',fL,JT,facing(.030),'Leather',inward);sweep('J_FrontR',fR,JT,facing(.030),'Leather',inward)
hm=resample(hem,.010)
for _ in range(10):hm=[hm[0]]+[hm[i-1]*.25+hm[i]*.5+hm[i+1]*.25 for i in range(1,len(hm)-1)]+[hm[-1]] # the band irons out small kinks of the edge
sweep('J_Hem',hm,JT,facing(.038,.0042),'Leather',up)
for l,s in((Ls[1],0),(Ls[2],1)):
    x=1 if l[0].x>0 else -1;d=(J['LeftForeArm' if x>0 else 'RightForeArm']-J['LeftHand' if x>0 else 'RightHand']).normalized();c=relax(resample(l,.009,True),6,True)
    sweep('J_Cuff'+('L' if x>0 else 'R'),c,JT,facing(.040,.004),'Leather',lambda i,p,t,N:(lambda b:b if b.dot(d)>0 else -b)(N.cross(t)),True)
# zipper teeth down both fronts
def teeth(P,off):
    out=[];P=resample(P,.0052)
    for i in range(1,len(P)-1):
        p=P[i];t=(P[i+1]-P[i-1]).normalized();N=JT.find_nearest(p)[1];b=inward(0,p,t,N).normalized();c=p-b*.0045+N*.0012;hx,hy,hz=t*.0014,b*.0032,N*.0013
        vs=[c+hx*sx+hy*sy+hz*sz for sx in(-1,1) for sy in(-1,1) for sz in(-1,1)];out.append((vs,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(1,5,7,3),(0,2,6,4)]))
    return join(out)
for nme,P in(('L',frontL),('R',frontR)):
    V,F=teeth(P,0);make('J_Teeth'+nme,V,F,[(v.x/D,v.z/D) for v in V],mat='Metal',flat=True)
    # pull tab
    p=resample(P,.01)[int(len(P)*.75)];N=JT.find_nearest(p)[1]
    if nme=='R':pass
# collar: rises from the neck seam, folds over and lies on the shoulders
nk=relax(resample(neck,.010),8);cx=Vector((0,.012,0));V=[];uv=[];m=0;L=0
for i,p in enumerate(nk):
    s=i/(len(nk)-1);end=smooth(.0,.16,min(s,1-s));o=Vector((p.x,p.y-cx.y,0)).normalized();t=(nk[min(i+1,len(nk)-1)]-nk[max(0,i-1)]).normalized();f=1-end
    o=(o+Vector((math.copysign(.9,p.x),-.15,0))*f).normalized();drop=.040+.030*f;wide=.042+.020*f
    pr=[(-.004,-.010),(-.003,.004),(.001,.020-.006*f),(.005,.030-.010*f),(.011,.0345-.012*f),(.019,.032-.012*f),(.030,.024-.012*f),(.030+(wide-.030)*.5,.036-drop*.62),(wide,.036-drop),(wide+.0015,.036-drop-.003),(wide-.003,.036-drop-.002)]
    m=len(pr);w=0
    if i:L+=(p-nk[i-1]).length
    for k,(a,h) in enumerate(pr):
        c=p+o*a+Vector((0,0,h))
        if k>=6:
            q=JT.find_nearest(c);g=(c-q[0]).dot(q[1]);need=.007 if k<10 else .003
            if k in(7,8,9):c=q[0]+q[1]*(need+(.004 if k==7 else 0)) if g<.05 else c
            elif g<need:c=q[0]+q[1]*need
        if k:w+=math.hypot(pr[k][0]-pr[k-1][0],pr[k][1]-pr[k-1][1])
        V.append(c);uv.append((w/D,L/D))
A=np.array([list(v) for v in V]).reshape(len(nk),m,3)
from scipy.ndimage import gaussian_filter1d
B=gaussian_filter1d(A,1.6,axis=0,mode='nearest');B[0],B[-1]=A[0],A[-1];V=[Vector(v) for v in B.reshape(-1,3)]
F=[(i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k) for i in range(len(nk)-1) for k in range(m-1)]+[tuple(range(m)),tuple((len(nk)-1)*m+k for k in range(m))[::-1]]
co=make('J_Collar',V,F,uv,mat='Leather');co.data.polygons[(len(nk)//2)*(m-1)+7].normal.dot(Vector((0,1,.3)))<0 and co.data.flip_normals()
# welt pockets with zips + epaulettes + snaps
fwd=Vector((0,-1,0));metal=[]
def strip(name,pts,dirs,w,th,mat,round_=True,on=False):
    P=[]
    for p,d in zip(pts,dirs):
        h=JT.ray_cast(p-(d*.03 if on else d*0),d,.4);P.append(h[0] if h[0] else JT.find_nearest(p)[0])
    P=resample(relax(P,3),.010);V=[];uv=[];L=0;pf=[(-1,.0),(-.94,.75),(-.75,1),(-.3,1.1),(.3,1.1),(.75,1),(.94,.75),(1,.0)];m=len(pf)
    for i,p in enumerate(P):
        t=(P[min(i+1,len(P)-1)]-P[max(0,i-1)]).normalized();N=JT.find_nearest(p)[1];b=N.cross(t).normalized();L=i*.010;e=min(i,len(P)-1-i);sc=[.62,.9][e] if e<2 and round_ else 1
        for a,h in pf:
            c=p+b*a*w*.5*sc;q=JT.find_nearest(c);V.append(q[0]+q[1]*(h*th+.0004));uv.append((a*w*.5/D,L/D))
    F=[(i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k) for i in range(len(P)-1) for k in range(m-1)]+[tuple(range(m)),tuple((len(P)-1)*m+k for k in range(m))[::-1]];o=make(name,V,F,uv,mat=mat)
    q=o.data.polygons[(len(P)//2)*(m-1)+3];q.normal.dot(JT.find_nearest(q.center)[1])<0 and o.data.flip_normals();return P
for x,s in((1,'L'),(-1,'R')):
    a=Vector((x*.155,0,1.175));b=Vector((x*.118,0,1.055));P=strip('J_Pocket'+s,[a.lerp(b,i/8) for i in range(9)],[(fwd+Vector((x*.25,0,0))).normalized()]*9,.022,.0032,'Leather');strip('J_PocketZip'+s,[p for p in P[1:-1]],[JT.find_nearest(p)[1] for p in P[1:-1]],.006,.0046,'Metal',on=True);metal.append(disc(JT.find_nearest(P[1])[0],JT.find_nearest(P[1])[1],.005,.0065))
    e0=Vector((x*.104,.030,1.42));e1=Vector((x*.188,.036,1.42));P=strip('J_Epaulette'+s,[e0.lerp(e1,i/9) for i in range(10)],[Vector((0,0,1))]*10,.036,.0042,'Leather')
    q=JT.find_nearest(P[1]);metal.append(disc(q[0],q[1],.0065,.0072))
    if s=='L':
        a=Vector((.075+.055,0,1.365));b=Vector((.075+.115,0,1.392));
P=strip('J_Chest',[Vector((.118,0,1.350)).lerp(Vector((.158,0,1.372)),i/6)+Vector((.0,0,0)) for i in range(7)],[fwd]*7,.018,.003,'Leather');strip('J_ChestZip',P[:],[JT.find_nearest(p)[1] for p in P],.005,.0044,'Metal',on=True)
for l in(frontL,frontR): # lapel + hem snaps
    q=resample(l,.01)
    for i in(3,len(q)-3):
        p=q[i];t=(q[i+1]-q[i-1]).normalized();h=JT.find_nearest(p);b=inward(0,p,t,h[1]).normalized();h=JT.find_nearest(p+b*.018);metal.append(disc(h[0],h[1],.0058,.0068))
V,F=join(metal);make('J_Snaps',V,F,[(v.x/D,v.z/D) for v in V],mat='Metal')
# ================= trousers =================
pl=O['PantsLo'];bm=bmesh.new();bm.from_mesh(pl.data);bmesh.ops.delete(bm,geom=[f for f in bm.faces if max(v.co.z for v in f.verts)<.268],context='FACES');bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS');bm.to_mesh(pl.data);bm.free();PT=bv(O['Pants']);hard=[]
def leg(s,z):
    a,b=(J[s+'UpLeg'],J[s+'Leg']) if z>J[s+'Leg'].z else (J[s+'Leg'],J[s+'Foot']);return a.lerp(b,(a.z-z)/(a.z-b.z))
edge=lambda u,v,e:min(smooth(0,e,u),smooth(0,e,1-u),smooth(0,e,v),smooth(0,e,1-v))
for s,x in(('Left',1),('Right',-1)):
    def grid(z0,z1,a0,a1):
        ang=lambda u:a0+(a1-a0)*u;return (lambda u,v:leg(s,z0+(z1-z0)*v)),(lambda u,v:Vector((x*math.cos(ang(u)),-math.sin(ang(u)),0)))
    o,d=grid(.630,.790,-.62,.62);patch('P_Cargo'+s,PT,o,d,12,10,lambda u,v:-.002+.0165*edge(u,v,.14)+.002*math.sin(u*9+v*5)*edge(u,v,.3),'Ripstop',.2)
    o,d=grid(.752,.812,-.68,.68);patch('P_Flap'+s,PT,o,d,12,5,lambda u,v:(.0195*edge(u,1,.10)*(smooth(0,.10,v) if v<.5 else 1)-(.016*smooth(.80,1,v)))-.0015,'Ripstop',.2)
    for u in(.22,.78):
        c=o(u,.28);dd=d(u,.28);h=PT.ray_cast(c,dd,.2);hard.append(disc(h[0]+dd*.017,dd,.0065,.0035))
    o,d=grid(.505,.632,.92,2.26);patch('P_Knee'+s,PT,o,d,14,12,lambda u,v:-.002+.012*edge(u,v,.13)+(.004 if abs(v-.33)>.03 and abs(v-.66)>.03 and .12<u<.88 and .1<v<.9 else 0),'Rubber',.2)
    for z in(.515,.622): # pad straps
        P=[]
        for k in range(30):
            a=k/30*2*math.pi;c=leg(s,z);dd=Vector((math.cos(a),math.sin(a),0));h=PT.ray_cast(c,dd,.2);P.append(h[0]+dd*.0015 if h[0] else c+dd*.07)
        P=relax(P,3,True);V=[];uv=[]
        for k in range(31):
            p=P[k%30];dd=(p-leg(s,z)).normalized()
            for a,h in((-.011,-.002),(-.0105,.0028),(.0105,.0028),(.011,-.002)):V.append(p+dd*h+Vector((0,0,a)));uv.append((a/D,k*.012/D))
        F=[(k*4+j,(k+1)*4+j,(k+1)*4+j+1,k*4+j+1) for k in range(30) for j in range(3)];w=make('P_Strap%s%d'%(s,int(z*1000)),V,F,uv,mat='Webbing');w.data.polygons[1].normal.dot(Vector((1,0,0)))<0 and w.data.flip_normals()
V,F=join(hard);make('P_Snaps',V,F,[(v.x/D,v.z/D) for v in V],mat='Metal')
# ================= boots =================
def boots():
    from skimage.measure import marching_cubes
    from scipy import ndimage as nd
    shoes=[o for o in O if o.name.startswith('Base_Shoe')];main=sorted(shoes,key=lambda o:-len(o.data.vertices))[:2];h=.004
    NS=84
    for so in main:
        h=.004
        cs=[so.matrix_world@v.co for v in so.data.vertices];x=1 if cs[0].x>0 else -1;s='Left' if x>0 else 'Right';T=bv(so)
        lo=np.array([min(c.x for c in cs)-.05,min(c.y for c in cs)-.05,-.03]);hi=np.array([max(c.x for c in cs)+.05,max(c.y for c in cs)+.05,.34]);nn=((hi-lo)/h).astype(int)+1;g=np.stack(np.meshgrid(*[lo[i]+h*np.arange(nn[i]) for i in range(3)],indexing='ij'),-1)
        occ=np.zeros(nn,bool)
        for idx in np.ndindex(*nn):
            p=Vector(g[idx])
            if p.z>.15 or p.z<-.01:continue
            q=T.find_nearest(p,.012)
            if q[0]:occ[idx]=(p-q[0]).length<.0055
        gx,gy,gz=g[...,0],g[...,1],g[...,2]
        zz=[.03,.08,.126,.18,.24,.30];ax=np.interp(gz,zz,[J[s+'Foot'].x-x*.004]*3+[leg(s,z).x for z in(.18,.24,.30)]);ay=np.interp(gz,zz,[.052,.050,.040,.028,.022,.018]);rx=np.interp(gz,zz,[.040,.044,.044,.050,.057,.062]);ry=np.interp(gz,zz,[.055,.062,.058,.058,.064,.068])
        occ|=(((gx-ax)/rx)**2+((gy-ay)/ry)**2<1)&(gz>.03)&(gz<.300)
        for (yy,rxx,ryy,rzz) in((-.130,.048,.054,.050),(-.085,.051,.06,.058)):occ|=(((gx-(J[s+'ToeBase'].x+x*.004))/rxx)**2+((gy-yy)/ryy)**2+((gz-.022)/rzz)**2<1)&(gz>-.0)
        ball=np.linalg.norm(np.stack(np.meshgrid(*[np.arange(-5,6)]*3,indexing='ij'),-1),axis=-1)<=5.2;occ=nd.binary_closing(np.pad(occ,7),ball)
        for a in(0,1,2):occ|=np.moveaxis(np.stack([nd.binary_fill_holes(q) for q in np.moveaxis(occ,a,0)]),0,a)
        f=nd.gaussian_filter(occ.astype('f4'),1.7);V,F,_,_=marching_cubes(f,.5);V=(V-7)*h+lo;m=bpy.data.meshes.new('b');m.from_pydata(V.tolist(),[],F[:,::-1].tolist());o=O.new('B_Boot'+s,m);bpy.context.scene.collection.objects.link(o)
        bm=bmesh.new();bm.from_mesh(m);bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,.286),plane_no=(0,0,1),clear_outer=True);bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,.016),plane_no=(0,0,-1),clear_outer=True);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(m);bm.free()
        bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;d=o.modifiers.new('d','DECIMATE');d.ratio=2600/len(m.polygons);bpy.ops.object.modifier_apply(modifier='d');bpy.data.materials.get('BootLeather') or bpy.data.materials.new('BootLeather');o.data.materials.append(bpy.data.materials['BootLeather'])
        for p in o.data.polygons:p.use_smooth=True
        BT=bv(o)
        # sole: footprint outline, lugged edge and heel
        foot=[(Vector((v.co.x,v.co.y,0))) for v in o.data.vertices if v.co.z<.045];import scipy.spatial as sp;pts=np.array([[p.x,p.y] for p in foot]);hu=pts[sp.ConvexHull(pts).vertices];C=hu.mean(0);out=[]
        for k in range(NS):
            a=k/NS*2*math.pi;a=a-.30*math.sin(2*a);dv=np.array([math.sin(a),-math.cos(a)]);t=max([(Vector((b[0].x-C[0],b[0].y-C[1],0))).length if b[0] else 0 for b in [BT.ray_cast(Vector((C[0],C[1],zz_))+Vector((dv[0],dv[1],0))*.3,Vector((-dv[0],-dv[1],0)),.3) for zz_ in(.018,.026,.034)]]);out.append((dv,t))
        r=np.array([t for _,t in out]);r=nd.gaussian_filter1d(r,1,mode='wrap')+.0035;V=[];uv=[];prof=[(-.006,.036),(.0015,.033),(.003,.026),(.003,.014),(.0005,.004),(-.004,0)];R=[]
        for k in range(NS+1):
            dv=out[k%NS][0]
            for q,(a,z) in enumerate(prof):
                y=C[1]+dv[1]*(r[k%NS]+a);heel=smooth(.0,.012,y);inst=smooth(-.045,-.03,y)*(1-heel);lug=.0022*(k%2)*(1 if q in(3,4) else 0);V.append(Vector((C[0]+dv[0]*(r[k%NS]+a-lug),C[1]+dv[1]*(r[k%NS]+a-lug),z+(.009*inst if q>3 else 0))));uv.append((q*.012/D,k*.012/D))
        m=6;F=[(k*m+q,(k+1)*m+q,(k+1)*m+q+1,k*m+q+1) for k in range(NS) for q in range(m-1)];V.append(Vector((C[0],C[1],.004)));uv.append((0,0));F+=[(k*m+5,(k+1)*m+5,len(V)-1) for k in range(NS)];so2=make('B_Sole'+s,V,F,uv,mat='Rubber');so2.data.polygons[2*5].normal.dot(Vector((out[2][0][0],out[2][0][1],0)))<0 and so2.data.flip_normals()
        # laces + eyelets up the front, tongue ridge
        def front(z,off):
            c=Vector((np.interp(z,zz,[J[s+'Foot'].x]*3+[leg(s,q).x for q in(.18,.24,.30)]),.02,z));d=Vector((off,-1,.75 if z<.13 else .15)).normalized();h=BT.ray_cast(c+d*.25,-d,.4);return h[0],h[1]
        zs=[.108,.128,.150,.174,.198,.222,.246,.268];V=[];F=[];uv=[];ey=[]
        def tube(p0,n0,p1,n1,r=.0021,lift=.004):
            b=len(V);M=6
            for i in range(M+1):
                t=i/M;p=p0.lerp(p1,t);n=(n0.lerp(n1,t)).normalized();hh=BT.find_nearest(p);p=hh[0]+hh[1]*(lift*math.sin(math.pi*t)*.8+.0018);d=(p1-p0).normalized();a=n.cross(d).normalized()
                for q in range(5):an=q/5*2*math.pi;V.append(p+a*math.cos(an)*r*1.5+n*math.sin(an)*r);uv.append((q*.003/D,t*.05/D))
            for i in range(M):
                for q in range(5):F.append((b+i*5+q,b+(i+1)*5+q,b+(i+1)*5+(q+1)%5,b+i*5+(q+1)%5))
        E=[[front(z,sg*(.36 if z<.14 else .30)) for z in zs] for sg in(-1,1)]
        for i in range(len(zs)):
            for q in(0,1):ey.append(disc(E[q][i][0],E[q][i][1],.0042,.0018,8))
            if i<len(zs)-1:tube(*E[0][i],*E[1][i+1]);tube(*E[1][i],*E[0][i+1],lift=.0062)
        tube(*E[0][0],*E[1][0]);tube(*E[0][-1],*E[1][-1]);make('B_Lace'+s,V,F,uv,mat='Webbing');V2,F2=join(ey);make('B_Eyelet'+s,V2,F2,[(0,0)]*len(V2),mat='Metal')
        # padded collar at the top of the shaft
        V=[];uv=[]
        for k in range(33):
            a=k/32*2*math.pi;c=leg(s,.282);dd=Vector((math.sin(a),-math.cos(a),0));h=BT.ray_cast(c+dd*.2,-dd,.4);p=h[0] if h[0] else c+dd*.06
            for a2 in range(9):t=a2/8*math.pi*1.25-.6;V.append(p+dd*(math.cos(t)*.0065-.003)+Vector((0,0,math.sin(t)*.011-.001)));uv.append((a2*.004/D,k*.012/D))
        F=[(k*9+j,(k+1)*9+j,(k+1)*9+j+1,k*9+j+1) for k in range(32) for j in range(8)];w=make('B_Pad'+s,V,F,uv,mat='BootLeather');w.data.polygons[4].normal.dot(Vector((0,-1,0)))<0 and w.data.flip_normals()
    for so in shoes:bpy.data.objects.remove(so,do_unlink=True)
boots()
for o in O:
    if o.type=='MESH' and o.name[:2] in('J_','P_','B_'):print(o.name,len(o.data.vertices),end=' | ')
bpy.ops.wm.save_as_mainfile(filepath=W+'b.blend')
def mt(o,c,r=.5,me=0):
    for m in o.data.materials:
        if m:m.use_nodes=True;n=m.node_tree.nodes['Principled BSDF'];n.inputs['Base Color'].default_value=(*c,1);n.inputs['Roughness'].default_value=r;n.inputs['Metallic'].default_value=me
C={'Leather':((.018,.016,.016),.38,0),'Metal':((.55,.52,.48),.3,1),'Ripstop':((.02,.021,.023),.85,0),'Rubber':((.012,.012,.012),.6,0),'Webbing':((.025,.024,.023),.8,0),'BootLeather':((.16,.07,.03),.45,0)}
for o in O:
    if o.type!='MESH':continue
    for p in o.data.polygons:p.use_smooth=p.use_smooth
    o.hide_render=o.name in('Base_Body','JacketLo','PantsLo') or o.name.endswith('C') and ('Arm' in o.name or 'Leg' in o.name)
    for m in o.data.materials:
        if m and m.name in C:mt(o,*C[m.name])
def solo(o,n):o.data.materials.clear();o.data.materials.append(bpy.data.materials[n])
[setattr(p,'use_smooth',True) for n in('Jacket','Pants','Shirt') for p in O[n].data.polygons]
solo(O['Jacket'],'Leather');solo(O['Pants'],'Ripstop');solo(O['Shirt'],'Ripstop')
S=W
O['Pants'].hide_render=True;O['PantsLo'].hide_render=False;solo(O['PantsLo'],'Ripstop')
light(3.2);shot(S+'a0.png',(.5,-1.6,1.45),(0,0,1.25),(800,900),45,8);shot(S+'a1.png',(-1.0,1.6,1.5),(0,0,1.25),(600,900),45,8);shot(S+'a2.png',(1.1,-2.0,.8),(0,0,.5),(650,900),52,8);shot(S+'a3.png',(.7,-.75,.35),(.13,0,.14),(650,900),55,8)
