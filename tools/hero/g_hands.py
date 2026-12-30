# Stage G: the hands. MakeHuman's free hand (CC0) with three joints for every finger, its nails, and skin made here: folds over the joints, creases,
# tendons, veins, pores -> work/hands.blend and tex/hands_{c,n,orm}.webp. The right hand is the mirrored left one.
from rlib import *
from body import *
import numpy as np,numba as nb,cv2,bmesh
from PIL import Image
from mathutils.bvhtree import BVHTree
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1));R=1024
S=pose();P,W=S['P'],S['W'];k=faces();F,FU=mh.FV[k],mh.FU[k];o=J['LeftHand'];d=unit(o-J['LeftForeArm']);c=P[F].mean(1);t=(c-o)@d;q=(c[:,0]>.3)&(t>-.070);F,FU=F[q],FU[q];c=c[q]
xh=unit(J['LeftHandMiddle1']-o);z_=J['LeftHandIndex1']-J['LeftHandPinky1'];zh=unit(z_-xh*(z_@xh));yh=np.cross(zh,xh) # along the hand, thumb side, back of the hand
# ---- where the nails sit on the last joints: from root to tip and across, as they are modelled
fn=np.cross(P[F[:,2]]-P[F[:,0]],P[F[:,3]]-P[F[:,1]]);ar=np.linalg.norm(fn,axis=1);fn/=ar[:,None];FI={};NA={'Thumb':(.575,.975,-7.1,6.6),'Index':(.425,.955,-5.5,5.1),'Middle':(.415,.950,-4.9,5.6),'Ring':(.500,.965,-5.3,5.6),'Pinky':(.600,.965,-4.2,4.3)}
for f in FG:
    q=[J['LeftHand'+f+str(i)] for i in(1,2,3,4)];dt=unit(q[3]-q[2]);L=np.linalg.norm(q[3]-q[2]);w3=W[F][:,:,BI['LeftHand'+f+'3']].mean(1);dn=yh if f!='Thumb' else unit(yh*.6+zh*.5);dn=unit(dn-dt*(dn@dt));s=(c-q[2])@dt/L
    for _ in range(4):m=(w3>.35)&(fn@dn>.82)&(s>.5)&(s<1);dn=unit((fn[m]*ar[m][:,None]).sum(0));dn=unit(dn-dt*(dn@dt))
    s0,s1,l0,l1=NA[f];FI[f]=dict(q=q,dt=dt,dn=dn,lt=np.cross(dt,dn),L=L,s0=s0,s1=s1,l0=l0*1e-3,l1=l1*1e-3)
# ---- mesh, unwrapping, one step of subdivision
reset();ids=np.unique(F);Fi=np.searchsorted(ids,F);fl=[list(dict.fromkeys(f)) for f in Fi.tolist()];m=bpy.data.meshes.new('Hands');m.from_pydata(P[ids].tolist(),[],fl);ob=bpy.data.objects.new('Hands',m);bpy.context.scene.collection.objects.link(ob);bpy.context.view_layer.objects.active=ob;ob.select_set(True)
for b in range(len(B)):
    i=np.nonzero(W[ids][:,b]>.003)[0]
    if len(i):
        vg=ob.vertex_groups.new(name=B[b]);[vg.add([int(j)],float(W[ids[j],b]),'REPLACE') for j in i]
uvat={}
for f,u in zip(Fi.tolist(),FU.tolist()):
    for a,b,ua,ub in zip(f,f[1:]+f[:1],u,u[1:]+u[:1]):
        if a!=b:uvat.setdefault((min(a,b),max(a,b)),set()).add((ua,ub) if a<b else (ub,ua))
for e in m.edges:e.use_seam=len(uvat.get((min(e.vertices),max(e.vertices)),()))>1
m.uv_layers.new(name='UVMap');bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.unwrap(method='MINIMUM_STRETCH',margin=.004);bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.average_islands_scale();bpy.ops.uv.pack_islands(rotate=True,margin=.006,shape_method='CONCAVE');bpy.ops.object.mode_set(mode='OBJECT')
sb=ob.modifiers.new('s','SUBSURF');sb.levels=1;sb.uv_smooth='PRESERVE_BOUNDARIES';sb.boundary_smooth='PRESERVE_CORNERS';bpy.ops.object.modifier_apply(modifier='s')
for p in m.polygons:p.use_smooth=True
n=len(m.vertices);V=np.empty(n*3);m.vertices.foreach_get('co',V);V=V.reshape(-1,3);N=np.empty(n*3);m.vertices.foreach_get('normal',N);N=N.reshape(-1,3);m.calc_loop_triangles();nt=len(m.loop_triangles);tv=np.empty(nt*3,'i4');tl=np.empty(nt*3,'i4');tp=np.empty(nt,'i4');m.loop_triangles.foreach_get('vertices',tv);m.loop_triangles.foreach_get('loops',tl);m.loop_triangles.foreach_get('polygon_index',tp);uv=np.empty(len(m.loops)*2,'f4');m.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2);tv=tv.reshape(-1,3);tuv=uv[tl.reshape(-1,3)]
gn={g.index:g.name for g in ob.vertex_groups};wf=np.zeros((n,5))
for v in m.vertices:
    for g in v.groups:
        nm=gn[g.group]
        for j,f in enumerate(FG):
            if nm.startswith('LeftHand'+f):wf[v.index,j]+=g.weight
# ---- how open every point is: rays over the half sphere
T=BVHTree.FromPolygons(V.tolist(),tv.tolist());rs=np.random.default_rng(3);K=72;a_=rs.random((K,2));dr=np.stack([np.sqrt(a_[:,0])*np.cos(a_[:,1]*2*np.pi),np.sqrt(a_[:,0])*np.sin(a_[:,1]*2*np.pi),np.sqrt(1-a_[:,0])],1);ao=np.zeros(n)
for i in range(n):
    nn=N[i];u=unit(np.cross(nn,[0,0,1] if abs(nn[2])<.9 else [1,0,0]));D=dr[:,:1]*u+dr[:,1:2]*np.cross(nn,u)+dr[:,2:]*nn;p0=Vector(V[i]+nn*.0006);s=0
    for e in D:
        h=T.ray_cast(p0,Vector(e),.06);s+=1 if h[0] is None else min(1,h[3]/.06)*.8
    ao[i]=s/K
# ---- per texel: place, normal, finger, openness
@nb.njit(cache=True)
def raster(uv,val,H,W,out,own):
    for f in range(len(uv)):
        a,b,c=uv[f];d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(d)<1e-9:continue
        for y in range(max(0,int(np.floor(min(a[1],b[1],c[1])-.5))),min(H-1,int(np.ceil(max(a[1],b[1],c[1])+.5)))+1):
            for x in range(max(0,int(np.floor(min(a[0],b[0],c[0])-.5))),min(W-1,int(np.ceil(max(a[0],b[0],c[0])+.5)))+1):
                px,py=x+.5,y+.5;w1=((px-a[0])*(c[1]-a[1])-(py-a[1])*(c[0]-a[0]))/d;w2=((b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]))/d;w0=1-w1-w2
                if w0>-.02 and w1>-.02 and w2>-.02:
                    own[y,x]=f
                    for k in range(val.shape[2]):out[y,x,k]=w0*val[f,0,k]+w1*val[f,1,k]+w2*val[f,2,k]
val=np.concatenate([V,N,wf,ao[:,None]],1);out=np.zeros((R,R,val.shape[1]));own=np.full((R,R),-1,'i4');raster((tuv*R).astype('f8'),val[tv],R,R,out,own);ok=own>=0;print('used',ok.mean().round(3))
def grow(a,mask,n=10):
    """carries the border outwards so that no seam shows"""
    a=a.copy();m_=mask.astype('f4')
    for _ in range(n):
        w=cv2.blur(m_,(3,3));b=cv2.blur(a*(m_[...,None] if a.ndim==3 else m_),(3,3));g=(m_<.5)&(w>1e-4);a[g]=b[g]/(w[g][:,None] if a.ndim==3 else w[g]);m_[g]=1
    return a
out=grow(out.astype('f4'),ok,12);p=out[...,:3];nr=out[...,3:6];nr=nr/np.maximum(np.linalg.norm(nr,axis=-1,keepdims=True),1e-6);wf=out[...,6:11];ao=out[...,11];nm=np.zeros((R,R),'f4')
for j,f in enumerate(FG): # rounded at the root, nearly straight sides
    q=FI[f];t=(p-q['q'][2])@q['dt'];l=(p-q['q'][2])@q['lt'];h=(p-q['q'][2])@q['dn'];hw=(q['l1']-q['l0'])/2;l=l-(q['l0']+q['l1'])/2;a,b=q['s0']*q['L'],q['s1']*q['L'];rc=np.where(t<(a+b)/2,hw*.80,hw*.42);x=np.abs(l)-hw+rc;y=np.abs(t-(a+b)/2)-(b-a)/2+rc;sd=np.minimum(np.maximum(x,y),0)+np.hypot(np.maximum(x,0),np.maximum(y,0))-rc;nm=np.maximum(nm,ss(.00022,-.00022,sd)*(wf[...,j]>.5)*(nr@q['dn']>.15))
X,Y,Z=(p-o)@xh,(p-o)@yh,(p-o)@zh;bk=nr@yh;M=1e3
r=np.random.default_rng(8);g_=lambda a,s:cv2.GaussianBlur(a.astype('f4'),(0,0),s)
def noise(cell,seed):
    """even noise in space, not in the picture: a value lattice looked up by place; cell in metres"""
    q=p/cell+np.random.default_rng(seed).random(3)*50;i=np.floor(q).astype(int);f=q-i;f=f*f*(3-2*f);h=lambda a,b,c:(lambda n:n-np.floor(n))(np.sin(a*127.1+b*311.7+c*74.7+seed*17.3)*43758.5453);s=0
    for x in(0,1):
        for y in(0,1):
            for z in(0,1):s=s+h(i[...,0]+x,i[...,1]+y,i[...,2]+z)*(f[...,0] if x else 1-f[...,0])*(f[...,1] if y else 1-f[...,1])*(f[...,2] if z else 1-f[...,2])
    return s*2-1
n1,n2,n3,n4=noise(.018,1),noise(.0065,2),noise(.0022,3),noise(.0009,4);H=np.zeros((R,R),'f4');red=np.zeros((R,R),'f4');dark=np.zeros((R,R),'f4');vein=np.zeros((R,R),'f4');dors=ss(-.05,.45,bk);palm=ss(.05,-.45,bk);kn=np.zeros((R,R),'f4')
line=lambda x,w:np.exp(-(x/w)**2)
for j,f in enumerate(FG):
    q=FI[f];Q=q['q'];mk=ss(.35,.75,wf[...,j]);s=np.zeros((R,R),'f4')+9;best=np.full((R,R),9.);L=0;lat=np.zeros((R,R),'f4');dd=np.zeros((R,R),'f4');S_=[0]
    for i in range(3):
        e=Q[i+1]-Q[i];le=np.linalg.norm(e);e=e/le;dv=unit(q['dn']-e*(q['dn']@e));t=(p-Q[i])@e;tc=np.clip(t,-.03 if i==0 else 0,le+.02 if i==2 else le);ds=np.linalg.norm(p-Q[i]-tc[...,None]*e,axis=-1);b=ds<best;best=np.where(b,ds,best);s=np.where(b,L+tc,s);lt=np.cross(e,dv);lat=np.where(b,(p-Q[i])@lt,lat);dd=np.where(b,nr@dv,dd);L+=le;S_.append(L)
    up=ss(.0,.55,dd)*mk;dn_=ss(-.0,-.5,dd)*mk;wv=.0011*n2+.0006*n3
    # folds of loose skin over the joints: they part round the knuckle like an eye
    for jt,(num,sp,dp,ex) in((1,(6,.00150,.00020,.0085)),(2,(4,.00125,.00010,.0060))) if f!='Thumb' else ((2,(6,.00160,.00017,.0095)),):
        v=(s-S_[jt]+(.0010 if jt==1 else 0)+wv*.9)/(1+(lat/(ex*.95))**2*.9)
        for i in range(-num//2,num//2+1):
            am=dp*(1-abs(i)/(num/2+1.6))*(.75+.5*r.random());h=line(v-(i+.5)*sp-(.0002*(r.random()-.5)),.00030+.0001*r.random())*up*ss(ex*1.25,ex*.5,np.abs(lat));H-=h*am;dark+=h*.34*am/.0002
        b=np.exp(-((s-S_[jt])/.0075)**2-(lat/.0085)**2)*up;red+=b*(.75 if jt==1 else .35);H+=b*(.0004 if jt==1 else 0);kn+=b
    # creases on the inside
    for jt,ofs,dp in((1,-.0010,.00036),(1,.0012,.00026),(2,.0002,.00030)) if f!='Thumb' else ((2,-.0004,.00034),(1,.0010,.00022)):h=line(s-S_[jt]-ofs+wv*.6+lat*lat*8,.00042)*dn_;H-=h*dp;dark+=h*.55;red+=h*.4
    if f!='Thumb':h=line(s-S_[1]*.44+wv*.6-lat*lat*7,.00050)*dn_;H-=h*.00038;dark+=h*.6;red+=h*.5
    tip=ss(S_[2]+.006,S_[3],s)*mk;red+=tip*.45*(1-.4*up)
    # finger prints: whorls on the pads
    pad=np.exp(-((s-S_[2]-.55*q['L'])/.0085)**2)*dn_;H+=np.sin(np.hypot((s-S_[2]-.62*q['L'])*.8,lat)*2*np.pi/.00052)*pad*.000016
for y in(-.0015,.0050):h=line(X-y-Z*Z*3+.0008*n2,.00055)*palm*ss(.034,.024,np.abs(Z));H-=h*.0003;dark+=h*.35
def curve(pts,n=60):
    pts=np.array(pts,float);t=np.linspace(0,len(pts)-1,n);i=np.clip(t.astype(int),0,len(pts)-2);f=(t-i)[:,None];g=lambda k:pts[np.clip(i+k,0,len(pts)-1)];a,b,c,d=g(-1),g(0),g(1),g(2);return .5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f**2+(-a+3*b-3*c+d)*f**3)
def dist(C):
    """distance to a curve drawn on the hand (X, Z in metres) and how far along"""
    best=np.full((R,R),9.);at=np.zeros((R,R))
    for i in range(len(C)-1):
        a,b=C[i],C[i+1];e=b-a;l=e@e;t=np.clip(((X-a[0])*e[0]+(Z-a[1])*e[1])/l,0,1);dq=np.hypot(X-a[0]-t*e[0],Z-a[1]-t*e[1]);q=dq<best;best=np.where(q,dq,best);at=np.where(q,(i+t)/(len(C)-1),at)
    return best,at
for pts,dp,w in(([(.071,-.041),(.079,-.022),(.084,-.003),(.090,.012)],.00042,.0007),([(.068,.036),(.066,.016),(.058,-.006),(.043,-.027)],.00038,.0007),([(.069,.036),(.056,.017),(.036,.007),(.012,.003)],.00045,.0008),([(.072,-.006),(.050,-.004),(.026,-.007)],.00014,.0006)):
    D_,at=dist(curve(pts));h=line(D_+.0005*n3,w)*palm*ss(0,.10,at)*ss(1,.86,at);H-=h*dp*.85;dark+=h*.34;red+=h*.5
hand=1-np.clip(wf.sum(-1),0,1)
for j,f in enumerate(FG[1:]): # tendons fan out from the wrist to the knuckles
    Q=J['LeftHand'+f+'1']-o;D_,at=dist(np.array([[-.012,.004-.0025*j],[Q@xh*.45,(Q@zh)*.52],[Q@xh,Q@zh]]));H+=line(D_,.0021)*dors*(.00012+.00042*ss(.35,.9,at))*ss(1.02,.93,at)*hand
    b=np.exp(-((X-Q@xh)/.0075)**2-((Z-Q@zh)/.0075)**2)*dors;H+=b*.0007;red+=b*.65;kn+=b*.8
VE=[[(.086,-.0195),(.066,-.0155),(.044,-.0125),(.022,-.0060),(-.004,-.0050),(-.034,-.0085),(-.070,-.0060)],[(.088,.0045),(.071,.0050),(.055,-.0015),(.038,-.0105)],[(.083,.0230),(.062,.0215),(.044,.0165),(.022,.0175),(-.004,.0205),(-.036,.0150),(-.070,.0170)],[(.071,.0050),(.058,.0110),(.050,.0190)],[(.022,.0175),(.010,.0080),(-.004,-.0050)]]
for v,(pts,am) in enumerate(zip(VE,(1,.8,1,.6,.55))):D_,at=dist(curve(np.array(pts)+[0,0]));D_=D_+.0009*n2;h=line(D_,.0016)*dors*am*(1-kn.clip(0,1))*ss(0,.12,at);H=np.maximum(H,H+h*.00036);vein=np.maximum(vein,line(D_,.0021)*dors*am)
# fine skin: a net of tiny diamonds, pores, and the plain ridges of the nails
cr=np.abs(n4)*.6+np.abs(noise(.00125,5))*.6;H-=(1-nm)*(1.6e-5*(1-cr)+1.2e-5*np.clip(-n4-.45,0,1))*(1-.5*palm)
H*=(1-nm);ln=np.zeros((R,R));lun=np.zeros((R,R));fre=np.zeros((R,R))
for j,f in enumerate(FG):
    q=FI[f];t=((p-q['q'][2])@q['dt']/q['L']-q['s0'])/(q['s1']-q['s0']);l=((p-q['q'][2])@q['lt']-(q['l0']+q['l1'])/2)/((q['l1']-q['l0'])/2+1e-6);mk=ss(.5,.9,wf[...,j])*nm;ln+=mk*np.sin(l*24+n3)*.5;lun+=mk*ss(.20 if f=='Thumb' else .10,.0,t-.06+.16*l*l)*(1 if f in('Thumb','Index','Middle') else .5);fre+=mk*ss(.90,.97,t+.05*l*l)
H+=nm*ln*5e-6;edge=np.clip(cv2.GaussianBlur(nm,(0,0),2.6)*(1-nm)*4,0,1)*ok+4*nm*(1-nm)*.5
# ---- colours in linear light, the same skin as the face
tone=np.load(WORK+'tone.npy') if os.path.exists(WORK+'tone.npy') else np.array([.52,.335,.262]);tone=np.asarray(tone,float).reshape(-1)[:3];print('tone',tone.round(3));e=lambda a:a[...,None]
a=tone*(1+.06*e(n1)*np.array([.6,1,1.1])+.055*e(n2)*np.array([.5,1,1.1])+.04*e(n3));a=a*(1+e(palm)*np.array([.07,-.02,-.03]));red=np.clip(red,0,1.2)+.10*np.clip(n1,0,1);a=a*(1-e(red)*np.array([.03,.20,.19]));a=a*(1-e(np.clip(dark,0,1))*np.array([.24,.40,.42]));a=a*(1-e(vein*(1-.5*red))*np.array([.115,.055,.015]))
sp=np.clip(noise(.0034,9)-.62,0,1)*dors*2.2;a=a*(1-e(sp)*np.array([.16,.25,.30])) # a few freckles
nc=np.array([.560,.325,.262])*(1+.05*e(n2))*(1-.05*e(ln));nc=nc*(1-e(lun))+np.array([.62,.445,.385])*e(lun);nc=nc*(1-e(fre))+np.array([.62,.53,.435])*e(fre);a=a*(1-e(nm))+nc*e(nm);a=a*(1-e(np.clip(edge,0,1))*np.array([.22,.36,.38]));a=a*(.70+.30*e(ao)) # the openness itself goes to its own channel
rough=.545+.05*n2-.055*palm+.05*np.clip(kn,0,1)+.06*np.clip(dark,0,1);rough=rough*(1-nm)+.36*nm+.05*fre
thin=np.clip(wf.sum(-1),0,1)*.20+.05
def slopes(H):
    """height in metres -> slope along u and v, with the true size of a texel at that place"""
    du=np.linalg.norm(cv2.Sobel(p.astype('f4'),cv2.CV_32F,1,0,ksize=3)/8,axis=-1);dv=np.linalg.norm(cv2.Sobel(p.astype('f4'),cv2.CV_32F,0,1,ksize=3)/8,axis=-1);md=np.median(du[ok]);du=np.clip(du,md*.5,md*2);dv=np.clip(dv,md*.5,md*2);H=H.astype('f4');return cv2.Sobel(H,cv2.CV_32F,1,0,ksize=3)/8/du,cv2.Sobel(H,cv2.CV_32F,0,1,ksize=3)/8/dv
sx,sy=slopes(grow(H.astype('f4'),ok,8));nn=np.stack([-np.clip(sx,-1.2,1.2),-np.clip(sy,-1.2,1.2),np.ones_like(sx)],-1);nn/=np.linalg.norm(nn,axis=-1,keepdims=True)
def out_(n,im,srgb=False,q=92):im=np.clip(grow(im.astype('f4'),ok,14),0,1);im=im**(1/2.2) if srgb else im;Image.fromarray((im[::-1]*255+.5).astype('u1')).save(TEX+n+'.webp',quality=q,method=6)
out_('hands_c',a,True);out_('hands_n',nn*.5+.5,q=93);out_('hands_orm',np.stack([.12+.88*ao,rough,thin],-1))
# ---- the right hand
m.materials.clear();rt=ob.copy();rt.data=m.copy();rt.name='HandR';bpy.context.scene.collection.objects.link(rt);x=V.copy();x[:,0]*=-1;rt.data.vertices.foreach_set('co',x.ravel());rt.data.flip_normals();[setattr(g,'name',g.name.replace('Left','Right')) for g in rt.vertex_groups];ob.name='HandL'
print('vertices',n,'triangles',nt);bpy.ops.wm.save_as_mainfile(filepath=WORK+'hands.blend')
if os.environ.get('SHOTS'):
    mt=bpy.data.materials.new('s');mt.use_nodes=True;ns=mt.node_tree.nodes;l=mt.node_tree.links;bs=ns['Principled BSDF']
    for f,s in(('c',0),('n',1),('orm',2)):
        Image.open(TEX+f'hands_{f}.webp').save(WORK+f'hv_{f}.png');t=ns.new('ShaderNodeTexImage');t.image=bpy.data.images.load(WORK+f'hv_{f}.png')
        if f=='c':l.new(t.outputs[0],bs.inputs['Base Color'])
        elif f=='n':t.image.colorspace_settings.name='Non-Color';nn_=ns.new('ShaderNodeNormalMap');l.new(t.outputs[0],nn_.inputs[1]);l.new(nn_.outputs[0],bs.inputs['Normal'])
        else:t.image.colorspace_settings.name='Non-Color';se=ns.new('ShaderNodeSeparateColor');l.new(t.outputs[0],se.inputs[0]);l.new(se.outputs[1],bs.inputs['Roughness'])
    bs.inputs['Subsurface Weight'].default_value=.25;bs.inputs['Subsurface Scale'].default_value=.006
    for q in(ob,rt):q.data.materials.clear();q.data.materials.append(mt)
    bpy.ops.wm.save_as_mainfile(filepath=WORK+'hands_view.blend')
