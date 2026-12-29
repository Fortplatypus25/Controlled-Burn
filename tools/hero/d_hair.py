# Stage D: middle-part hair from strand cards that flow over the skull
import sys
from rlib import *
import bmesh,numpy as np
from mathutils import Vector,Quaternion
from mathutils.bvhtree import BVHTree
from PIL import Image,ImageDraw,ImageFilter
W=WORK;rng=np.random.default_rng(11);R=lambda a,b:float(rng.uniform(a,b))
# ---- strand atlas: 8 clumps, root at the bottom (v=0)
def atlas():
    N=2048;S=8;w=N//S;col=np.zeros((N,N,3),'f4');A=np.zeros((N,N),'f4');Z=np.zeros((N,N),'f4')-1;NX=np.zeros((N,N),'f4');RG=np.full((N,N),.5,'f4')
    for s in range(S):
        n=[95,85,75,60,48,34,20,9][s];y=np.arange(N)/N # 0 root .. 1 tip
        for i in range(n):
            x0=R(.06,.94);gather=R(.25,.6)*(.5-x0);x=x0+gather*y**1.6+.018*np.sin(y*R(3,8)+R(0,6))*y+R(-.05,.05)*y*y;ln=R(.72,1.0) if s<5 else R(.6,.99);y0=R(0,.09);wd=R(1.1,2.6)*(1 if s<6 else .8);tone=R(0,1);z=R(0,1);px=x*w
            for k in range(-4,5):
                xi=np.round(px).astype(int)+k;d=np.abs(xi-px);t=np.clip(1-y/ln,0,1);ww=wd*np.clip(t*5,0,1)*np.clip((y-y0)*22,0,1);a=np.clip(ww-d+.5,0,1);ok=(xi>1)&(xi<w-2)&(a>0);r=np.nonzero(ok)[0];c=xi[ok]+s*w;m=z>Z[r,c]-0;up=a[ok]>.5
                shade=.62+.38*np.clip(1-(d[ok]/np.maximum(ww[ok],.5))**2,0,1);base=np.array([.200,.110,.056])*(1-tone)+np.array([.430,.262,.148])*tone;g=(1+.28*y[r])*shade
                sel=(m&up)|(A[r,c]<.05);rr,cc=r[sel],c[sel];col[rr,cc]=base*g[sel][:,None];Z[rr,cc]=z;NX[rr,cc]=np.clip(((xi-px)[ok]/np.maximum(ww[ok],.6))[sel],-1,1)*.75;RG[rr,cc]=.34+.22*tone;A[r,c]=np.maximum(A[r,c],a[ok])
    # bleed colour into transparent texels for clean mips
    from scipy.ndimage import distance_transform_edt
    ix=distance_transform_edt(A<.3,return_indices=True)[1];col=col[ix[0],ix[1]];NX=NX[ix[0],ix[1]];RG=RG[ix[0],ix[1]];ZZ=np.clip(Z[ix[0],ix[1]],0,1)
    nz=np.sqrt(1-NX**2);f=lambda a:Image.fromarray((np.clip(a[::-1],0,1)*255).astype('u1')).resize((1024,1024),Image.LANCZOS);f(np.stack([NX*.5+.5,NX*0+.5,nz*.5+.5],-1)).save(W+'hair_n.png');f(np.stack([.35+.65*ZZ,RG,RG*0],-1)).save(W+'hair_orm.png')
    im=np.concatenate([np.clip(col,0,1)**(1/2.2),A[...,None]],-1)[::-1];Image.fromarray((im*255).astype('u1'),'RGBA').resize((1024,1024),Image.LANCZOS).save(W+'hair.png')
atlas()
bpy.ops.wm.open_mainfile(filepath=W+'c2.blend');O=bpy.data.objects;H=O['Wolf3D_Head'];bm=bmesh.new();bm.from_mesh(H.data);bm.normal_update();T=BVHTree.FromBMesh(bm)
C=Vector((0,-.022,1.735))
ha=[0,.35,.65,.95,1.2,1.42,1.6,1.85,2.1,2.5,3.15];hz=[1.789,1.790,1.787,1.776,1.752,1.733,1.764,1.748,1.698,1.666,1.652]
az=lambda p:abs(math.atan2(p.x,-(p.y-C.y)));line=lambda p:p.z-float(np.interp(az(p),ha,hz))
V=[];F=[];UV=[];NR=[];CO=[]
def surf(p):q=T.find_nearest(p);return q[0],q[1]
hug=lambda p:.10+.35*min(1,max(0,(1.745-p.z)/.05))
def card(root,d,L,clear,width,strip,tilt,grav,shade,flick=0,n=11):
    q,nr=surf(root);p=q+nr*.001;P=[p.copy()];N=[nr.copy()];st=L/n;d=d.normalized()
    for i in range(n):
        t=(i+1)/n;d=(d+Vector((0,0,-1))*grav*(.5+t)*1.0).normalized();p=p+d*st;q,nr=surf(p);dist=(p-q).dot(nr) if (p-q).length<.05 else .05;c=clear*min(1,t*3.2)
        if p.z<1.66 and p.y<-.03:c*=1.2
        if dist<c:p=q+nr*c;d=(p-P[-1]).normalized()
        elif p.z>1.690:p=q+nr*(c+(dist-c)*hug(p));d=(d*.35+(p-P[-1]).normalized()*.65).normalized()
        if flick and t>.75:p=p+nr*flick*.6*(t-.75)
        P.append(p.copy());N.append(((p-C).normalized()*.6+nr*.4).normalized())
    b=len(V);u0=strip/8+.004;u1=(strip+1)/8-.004;fl=rng.random()<.5
    for i,(p,nn) in enumerate(zip(P,N)):
        t=i/n;tg=(P[min(i+1,n)]-P[max(i-1,0)]).normalized();s=nn.cross(tg).normalized();s=Quaternion(tg,tilt)@s;w=width*(.55+.6*math.sin(min(1,t*1.15)*math.pi*.62))*(1-.45*max(0,t-.65)/.35)*.5
        for k in(-1,0,1):
            q=p+s*w*k-nn*(abs(k)*w*w*7);V.append(q);UV.append(((u0 if fl else u1)+((u1-u0) if fl else (u0-u1))*(k+1)/2,t*.985+.005));NR.append((nn+s*k*.35).normalized());dk=min(1,.55+t*1.2);CO.append(shade*dk)
    for i in range(n):
        for k in(0,1):a=b+i*3+k;F.append((a,a+1,a+4,a+3))
pts=[]
for f in bm.faces:
    c=f.calc_center_median()
    if line(c)>-.004+.0065*math.sin(c.x*310)*math.sin(c.x*127+1):pts.append((c,f.calc_area()))
ar=np.array([a for _,a in pts]);cum=np.cumsum(ar)/ar.sum()
def sample():
    c,_=pts[int(np.searchsorted(cum,rng.random()))];return Vector((c.x+R(-.006,.006),c.y+R(-.006,.006),c.z))
def flow(p,lay):
    """growth direction, length, gravity for a root"""
    a=az(p);s=1 if p.x>=0 else -1;x=abs(p.x);top=max(0,min(1,(p.z-1.785)/.035));front=max(0,min(1,(-.045-p.y)/.06));back=max(0,min(1,(p.y-.015)/.05))
    if top>.0 and back<.95:
        d=Vector((s*(1.0-.15*front),-.42*front+.42*back+R(-.10,.10),.42*(1-min(1,x/.07))+.10*top));L=.158+.040*front-.022*back-x*.45;g=.125
    else:d=Vector((s*.30,-.10*(1-back)+.25*back+R(-.08,.08),-1));L=.070+.008*back+R(0,.015);g=.12
    if back>.6 and p.z<1.80:d=Vector((s*.12+R(-.12,.12),.25,-1));L=.062+R(-.008,.012);g=.10
    if a>1.0 and a<1.75 and p.z<1.785:L=min(L,max(.030,(p.z-1.725)*1.15+.012)) # short over the ears
    return d,L,g
for lay,(cnt,cl,wd,strips,sh) in enumerate([(320,.0040,.021,(0,1,2),.46),(420,.0085,.0145,(1,2,3),.68),(420,.0135,.0125,(2,3,4,5),.90),(260,.0165,.0110,(4,5,6),1.0),(110,.0200,.0100,(6,7,7),1.05)]):
    for i in range(cnt):
        p=sample();d,L,g=flow(p,lay);k=line(p);cc=cl*(.35+.65*min(1,max(0,k)/.02));card(p,d,L*R(.86,1.06),cc*R(.85,1.2),wd*R(.8,1.2),int(rng.choice(strips)),R(-.35,.35),g*R(.8,1.25),sh*R(.88,1.1),flick=.02*R(0,1))
# the parting: paired cards lifting off either side of the centre line
for i in range(104):
    y=np.interp(i/103,[0,1],[-.112,.045])+R(-.003,.003);s=1 if i%2 else -1;q=T.ray_cast(Vector((s*R(.001,.005),y,1.95)),Vector((0,0,-1)))
    if q[0] is None or line(q[0])<-.006:continue
    f=max(0,min(1,(-.045-y)/.06));card(q[0],Vector((s*.75,-.50*f+R(-.08,.08)+.25*max(0,y)*8,.62)),(.170+.035*f)*R(.9,1.05),.0165*R(.9,1.15),.0135*R(.85,1.15),int(rng.choice((1,2,3,4))),R(-.25,.25),.13*R(.85,1.15),.95*R(.9,1.08),flick=.03)
# curtain fringe
for i in range(90):
    s=1 if i%2 else -1;x=R(.002,.045);y=-.100+x*.35;q=T.ray_cast(Vector((s*x,y,1.95)),Vector((0,0,-1)))
    if q[0] is None:continue
    card(q[0],Vector((s*R(.62,.95),-.62,.50)),R(.150,.185),.0135*R(.8,1.3),.0115*R(.8,1.2),int(rng.choice((2,3,4,5,6))),R(-.4,.4),.145*R(.9,1.15),R(.9,1.08),flick=.05)
# crown: hair falling back from the end of the parting
for i in range(190):
    y=R(.000,.085);x=R(0,.034);sg=1 if i%2 else -1;q=T.ray_cast(Vector((sg*x,y,1.95)),Vector((0,0,-1)))
    if q[0] is None:continue
    if q[0].z<1.775:continue
    k=(y-.0)/.085;card(q[0],Vector((sg*(R(.25,.8)*(1-k)+R(-.1,.25)),.45+.5*k,.35*(1-k))),R(.085,.12),.0140*R(.6,1.2),.0145*R(.85,1.2),int(rng.choice((1,2,3,4,5))),R(-.3,.3),.12,R(.8,1.02),flick=.02)
# short nape and sideburn hair
for i in range(110):
    a=R(1.95,3.14)*(1 if i%2 else -1);z=float(np.interp(abs(a),ha,hz))+R(-.004,.03);dv=Vector((math.sin(a),-math.cos(a),0));q=T.ray_cast(Vector((C.x,C.y+.0,z))+dv*.2,-dv);card(q[0],Vector((dv.x*.1,.05,-1)),R(.022,.045),.004*R(.6,1.3),.016,int(rng.choice((1,2,3,4))),R(-.3,.3),.05,R(.6,.85),n=5)
for i in range(36):
    s=1 if i%2 else -1;a=R(1.16,1.42)*s;z=R(1.735,1.775);dv=Vector((math.sin(a),-math.cos(a),0));q=T.ray_cast(Vector((C.x,C.y,z))+dv*.2,-dv);card(q[0],Vector((0,.05,-1)),R(.016,.03),.0025*R(.6,1.3),.012,int(rng.choice((3,4,5))),R(-.2,.2),.02,R(.6,.8),n=4)
def add(name,V,F,UV,NR,CO):
    m=bpy.data.meshes.new(name);m.from_pydata([tuple(v) for v in V],[],F);o=O.new(name,m);bpy.context.scene.collection.objects.link(o);l=m.uv_layers.new(name='UVMap');vi=np.array([x.vertex_index for x in m.loops]);l.data.foreach_set('uv',np.array(UV,'f4')[vi].ravel());c=m.color_attributes.new('Color','BYTE_COLOR','CORNER');cc=np.clip(np.array(CO,'f4')[vi],0,1);c.data.foreach_set('color',np.stack([cc,cc,cc,np.ones_like(cc)],-1).ravel())
    for p in m.polygons:p.use_smooth=True
    m.normals_split_custom_set_from_vertices([tuple(n) for n in NR]);return o
h=add('Hair',V,F,UV,NR,CO)
# scalp cap so no skin shows between strands
cv=[];idx={};cf=[]
for f in bm.faces:
    if all(line(v.co)>.006 for v in f.verts):
        for v in f.verts:
            if v.index not in idx:idx[v.index]=len(cv);cv.append(v)
        cf.append(tuple(idx[v.index] for v in f.verts))
add('HairCap',[v.co+v.normal*min(.0032,max(.0006,line(v.co)*.12)) for v in cv],cf,[(.5/8+.08*math.sin(v.co.y*60),.3+v.co.z*0) for v in cv],[v.normal for v in cv],[.42]*len(cv));print('cap',len(cv),len(cf))
print('hair',len(V),len(F));bpy.ops.wm.save_as_mainfile(filepath=W+'d.blend')
im=bpy.data.images.load(W+'hair.png');m=bpy.data.materials.new('Hair');m.use_nodes=True;n=m.node_tree.nodes;t=n.new('ShaderNodeTexImage');t.image=im;b=n['Principled BSDF'];k=m.node_tree.links;vc=n.new('ShaderNodeVertexColor');vc.layer_name='Color';mx=n.new('ShaderNodeVectorMath');mx.operation='MULTIPLY';k.new(t.outputs[0],mx.inputs[0]);k.new(vc.outputs[0],mx.inputs[1]);k.new(mx.outputs[0],b.inputs['Base Color']);k.new(t.outputs[1],b.inputs['Alpha']);b.inputs['Roughness'].default_value=.45
h.data.materials.append(m);mc=bpy.data.materials.new('Cap');mc.use_nodes=True;mc.node_tree.nodes['Principled BSDF'].inputs[0].default_value=(.05,.026,.013,1);O['HairCap'].data.materials.append(mc)
for o in O:
    if o.type=='MESH':o.hide_render=not(o.name.startswith('Hair') or o.name in('Wolf3D_Head','EyeLeft','EyeRight','Lashes','Brows','J_Collar','Shirt'))
S=W;light(1.3)
shot(S+'a0.png',(0,-.95,1.72),(0,0,1.71),(560,680),62,24);shot(S+'a1.png',(.62,-.72,1.76),(0,0,1.71),(560,680),62,24);shot(S+'a2.png',(.95,.1,1.74),(0,0,1.71),(560,680),62,24);shot(S+'a3.png',(-.4,.75,2.0),(0,0,1.72),(560,680),62,24)
