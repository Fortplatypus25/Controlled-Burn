# Stage D: curtain hair with a middle part. Clump guides + thin strand cards with lift and volume -> game/assets/hair.bin
import sys
from rlib import *
import bmesh,numpy as np,struct
from mathutils import Vector,Quaternion,noise
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from PIL import Image
from scipy import ndimage as nd
W=WORK;rng=np.random.default_rng(21);R=lambda a,b:float(rng.uniform(a,b));ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
def atlas(): # 8 locks, sparse to dense; colour is a grey variation, the game tints it
    N=2048;S=8;w=N//S;H=1024;V=np.zeros((H,N),'f4')+.5;A=np.zeros((H,N),'f4');Z=np.zeros((H,N),'f4')-1;NX=np.zeros((H,N),'f4');ID=np.zeros((H,N),'f4');y=np.arange(H)/H
    for s in range(S):
        n=[64,54,46,38,30,22,13,5][s];ph=R(0,6)
        for i in range(n):
            x0=.5+(i+.5-n/2)/n*.90+R(-.02,.02);con=R(.15,.5);x=.5+(x0-.5)*(1-con*y**1.7)+.020*np.sin(y*R(2,5)+ph)*y+.012*np.sin(y*R(6,12)+R(0,6))*y+R(-.09,.09)*y**2.5*(rng.random()<.35);ln=1-abs(rng.normal())*.16-(.25*rng.random() if rng.random()<.25 else 0);y0=R(0,.05);wd=R(1.1,2.1);px=x*w;z=R(0,1)
            for k in range(-3,4):
                xi=np.round(px).astype(int)+k;d=np.abs(xi-px);t=np.clip(1-y/max(ln,.3),0,1);ww=wd*np.clip(t*3.5,0,1)**.7*np.clip((y-y0)*40,0,1);a=np.clip(ww*.5-d+.5,0,1);ok=(xi>1)&(xi<w-2)&(a>.02);r=np.nonzero(ok)[0];c=xi[ok]+s*w;sel=(z>Z[r,c])&(a[ok]>.35)|(A[r,c]<.05);rr,cc=r[sel],c[sel];Z[rr,cc]=z;ID[rr,cc]=z;NX[rr,cc]=np.clip((xi-px)[ok]/np.maximum(ww[ok]*.5,.5),-1,1)[sel];A[r,c]=np.maximum(A[r,c],a[ok])
    ix=nd.distance_transform_edt(A<.3,return_indices=True)[1];Z=np.clip(Z[ix[0],ix[1]],0,1);ID=ID[ix[0],ix[1]];NX=NX[ix[0],ix[1]];dep=.45+.55*Z
    Image.fromarray((np.stack([ID,dep,NX*.5+.5,A],-1)[::-1]*255+.5).astype('u1'),'RGBA').save(TEX+'strands.png')
    Image.open(TEX+'strands.png').save(GAME+'hero/strands.webp',quality=88,alpha_quality=95,exact=True,method=5)
atlas()
bpy.ops.wm.open_mainfile(filepath=W+'c2.blend');O=bpy.data.objects;bm=bmesh.new();bm.from_mesh(O['Wolf3D_Head'].data);bm.normal_update();T=BVHTree.FromBMesh(bm);C=Vector((0,-.012,1.735))
ha=[0,.35,.65,.90,1.06,1.15,1.30,1.38,1.6,1.80,1.95,2.1,2.5,3.15];hz=[1.789,1.790,1.789,1.778,1.754,1.722,1.714,1.734,1.738,1.731,1.710,1.691,1.664,1.650]
az=lambda p:abs(math.atan2(p.x,-(p.y+.022)));line=lambda p:p.z-float(np.interp(az(p),ha,hz))
NP=12;SEG=25 # simulated points on a guide; points used to shape a strand
# smooth skull without the ears: hair flows over this shell, and is pushed off the real ears afterwards
hb=bmesh.new();[hb.verts.new(v.co) for v in bm.verts if v.co.z>1.632 and not(abs(v.co.x)>.0725 and v.co.z<1.748)];bmesh.ops.convex_hull(hb,input=hb.verts);bmesh.ops.triangulate(hb,faces=hb.faces);hb.normal_update();SH=BVHTree.FromBMesh(hb);C0=Vector((0,.004,1.735))
def shell(q):h=SH.find_nearest(q);n=(h[1]*.6+(q-C0).normalized()*.4).normalized();return h[0],n,(q-h[0]).dot(h[1])
def skinat(q):h=T.find_nearest(q);return h[0],h[1],(q-h[0]).dot(h[1]) # short hair lies on the real skin, long hair on the shell
ang=lambda q:abs(math.atan2(q.x,-(q.y+.004)))
def field(q,sg): # which way hair wants to run at this spot: out and back from the parting, back over the ears, down behind them
    bk=ss(.005,.055,q.y);s=sg*(1-bk)+max(-1,min(1,q.x/.05))*bk;a=ang(q);top=ss(1.772,1.808,q.z);dn=ss(1.72,2.45,a);fr=ss(-.050,-.092,q.y)
    side=Vector((s*.06,.92,-.36-.42*ss(1.775,1.752,q.z)))*(1-dn)+Vector((-s*.10,.16,-1))*dn
    burn=ss(1.42,1.34,a)*ss(1.04,1.10,a)*ss(1.752,1.742,q.z);side=side*(1-burn)+Vector((0,.30,-1))*burn
    return Vector((s*(.24+.54*ss(.001,.022,abs(q.x)))*(1-.12*fr),.66-.18*fr,.10*fr))*top+side*(1-top)
def phase(q): # shared by neighbouring hair, so whole locks bend together
    U=(q.y+.10)*.86+abs(q.x)*.62+max(0,1.80-q.z)*.60;return 2*math.pi*U/.066+(1.1 if q.x>0 else 0)+1.5*noise.noise(q*11)
def flow(p,sd=0):
    """length, side, lift"""
    sg=sd or (1 if p.x>=0 else -1);a=ang(p);top=ss(1.768,1.800,p.z);front=ss(-.03,-.085,p.y);back=ss(.01,.06,p.y);x=abs(p.x)
    side=(.012+.013*ss(1.30,1.38,a))+.088*ss(1.742,1.770,p.z) if a<1.72 else .043+.62*max(0,p.z-1.660)
    L=(.152+.022*front-.030*back-.20*x)*top+min(side,.115)*(1-top)
    lift=(.0185+.0060*front-.003*back)*top+(.0020+.0090*ss(1.740,1.775,p.z) if a<1.72 else .0055+.0080*ss(1.66,1.74,p.z))*(1-top)
    return L,sg,lift
def grow(p,nr,L,sg,lift,wave,jit,loose=0):
    st=L/(SEG-1);P=[p-nr*.0015];q=p.copy();D=field(p,sg).normalized();d=(D*(.55 if lift>.012 else 1)+nr*(1.0 if lift>.012 else .22)).normalized();lon=ss(.030,.075,L);srf=skinat if L<.034 else shell
    for i in range(1,SEG):
        t=i/(SEG-1);sl=t*L;h,n,dist=srf(q);F=field(q,sg)
        if loose:F=Vector((sg*.62,-.30*(1-t),-.35-.75*t)) # a few locks fall free beside the forehead
        F=(F-n*F.dot(n));F=F.normalized() if F.length>.05 else (d-n*d.dot(n)).normalized();k=1-math.exp(-st/.017);d=(d*(1-k)+F*k)
        lq=lift if lift<.012 else .0095+(lift-.0095)*math.exp(-(max(0,abs(q.x)-.020)/.030)**2);want=lq*min(1,(t*3.4)**.75)*(1-.25*ss(.45,.95,t))+.0030*lon*ss(.78,1,t);d=(d-n*d.dot(n)).normalized()+n*max(-.9,min(1.0,(want-dist)*36))*(1-math.exp(-sl/.006) if lift<.012 else 1);d.normalize()
        ph=phase(q)+jit;am=wave*lon*ss(.004,.036,sl)*(1.08+.50*t);sd=d.cross(n).normalized();q=q+(d+sd*(am*math.cos(ph))+n*(am*.62*math.sin(ph+.5))).normalized()*st
        if L>=.034:
            h,n,dd=shell(q);lo=.0020*ss(0,.012,sl+st)
            if dd<lo and dist>-.004:q=q+n*(lo-dd)*(1 if dd>-.002 else .35)
        h=T.find_nearest(q);dd=(q-h[0]).dot(h[1])
        lo=.0022 if L>=.034 else .0009
        if dd<lo and (q-h[0]).length<.03:q=h[0]+h[1]*lo
        P.append(q.copy())
    return P
# roots, denser along the hairline and the parting
fc=[(f.calc_center_median(),f.calc_area(),[v.co.copy() for v in f.verts]) for f in bm.faces];fc=[(c,a,v) for c,a,v in fc if line(c)>-.006];wt=np.array([a*(2.5 if line(c)<.014 and c.y<.02 else 1.5 if line(c)<.014 else 1)*(1.7 if c.z>1.790 else 1) for c,a,v in fc]);cum=np.cumsum(wt)/wt.sum()
def root():
    for _ in range(40):
        c,a,v=fc[int(np.searchsorted(cum,rng.random()))];r=rng.dirichlet(np.ones(len(v)));p=sum((q*float(k) for q,k in zip(v,r)),Vector((0,0,0)));jag=.0035*math.sin(p.x*330)*math.sin(p.x*119+1)+R(-.002,.004)
        if line(p)>jag and not(abs(p.x)<.0005 and p.y<.012 and p.z>1.77):break
    h=T.find_nearest(p);return h[0],h[1]
def proot(): # dense rows right beside the parting, all the way to the crown
    y=R(-.104,.040);sd=1 if rng.random()<.5 else -1;x=.0011*math.sin(y*95)+.0006*math.sin(y*260)+sd*(-.0021+abs(rng.normal())*.0038);h=T.ray_cast(Vector((x,y,2)),Vector((0,0,-1)))
    if h[0] is None or line(h[0])<(-.0055+abs(x)*.5+R(0,.003) if y<-.07 else -.001):return root()+(0,)
    return h[0],h[1],sd
# clump guides: Poisson-like spread over the scalp
G=[];tries=0
while len(G)<200 and tries<9000:
    tries+=1;p,nr=root();
    if all((p-g[0]).length>(.0105 if p.z>1.77 else .0120) or (p.x*g[0].x<0 and p.y<.015) for g in G):G.append((p,nr))
gd=[]
for p,nr in G:
    L,sg,li=flow(p);nz=noise.noise(p*28);L*=1+.16*nz+R(-.06,.06);gd.append((p,nr,L,grow(p,nr,L,sg,li*R(.88,1.16),R(.36,.56),R(-.35,.35))))
kd=KDTree(len(G));[kd.insert(g[0],i) for i,g in enumerate(gd)];kd.balance();print('guides',len(gd),tries)
VT=[];VP=[];VN=[];CUT=[0];VU=[];VG=[];VS=[];VF=[];IX=[];NC={'under':1100,'body':2050,'top':900,'part':1050,'stray':170,'baby':800,'short':1250,'loose':36}
def same(p,i):return p.x*gd[i][0].x>0 or p.z<1.76 or p.y>.015
def broot(): # fine short hairs that soften the front edge
    for _ in range(200):
        p,nr=root();e=line(p)
        if rng.random()<ss(.012,.0,e)*(1 if p.y<.01 else .35):return T.find_nearest(p-Vector((0,0,R(0,.0045))))[:2]
    return p,nr
lk=[(sg*x,z) for sg in(-1,1) for x,z in((.016,.0),(.036,.0))]
def shroot(): # sideburns and the edge around the ears: single fine hairs
    for _ in range(300):
        p,nr=root()
        if flow(p)[0]<.036 and rng.random()<ss(-.003,.012,line(p)):break
    return p,nr
def lroot():
    x,z=lk[int(rng.integers(len(lk)))];h=T.ray_cast(Vector((x+R(-.004,.004),-.3,1.7925+R(-.0015,.003))),Vector((0,1,0)));return h[0],h[1]
for kind,cnt in NC.items():
    for _ in range(cnt):
        p,nr,sd=proot() if kind=='part' else (broot()+(0,) if kind=='baby' else lroot()+(0,) if kind=='loose' else shroot()+(0,) if kind=='short' else root()+(0,));near=[(i,ds) for c,i,ds in kd.find_n(p,6) if (gd[i][0].x*sd>0 if sd else same(p,i))][:2] or [(kd.find(p)[1],.01)];near=(near*2)[:2];g=gd[near[0][0]];L,sg,li=flow(p,sd);k0={'under':.55,'body':1.0,'top':1.20,'part':1.10,'stray':1.5,'baby':.18,'loose':.62,'short':1}[kind]
        L*=R(.74,1.10)*(.86 if kind=='under' else 1);li*=.8 if sd else 1;tj=(p-g[0]).length
        if kind=='baby':L=R(.010,.030);li=.0035
        if kind=='short':L*=R(.9,1.3);li=R(.0015,.0045)
        if kind in('under','body','top','stray') and L<.036:continue
        if kind=='loose':L=R(.062,.088)
        own=grow(p,nr,L,sg,li*k0*R(.80,1.14),R(.30,.55) if kind!='stray' else R(.30,.50),R(-.45,.45)*(1.6 if kind=='stray' else 1),kind=='loose');cl=0 if kind in('stray','baby','loose','short') else R(.50,.90);f=min(1.0,L/g[2]);P=[]
        off=Vector((R(-1,1),R(-1,1),R(-1,1)))*.0032
        for i,q in enumerate(own):
            t=i/(SEG-1);gt=t*f*(SEG-1);a=min(SEG-2,int(gt));gp=g[3][a].lerp(g[3][a+1],gt-a);k=cl*ss(.10,.80,t)*max(0,1-tj/.030);P.append(q.lerp(gp+(p-g[0])*.40*(1-.50*t)+off*t+nr*(k0-1)*.006,k))
        strip={'under':(0,1,2),'body':(1,2,3,4),'top':(3,4,5,6),'part':(0,1,2,3),'stray':(7,7,6),'baby':(6,7),'loose':(5,6,7),'short':(4,5,6,6,7)}[kind];st=int(rng.choice(strip));wd={'under':.0125,'body':.0090,'top':.0075,'part':.0085,'stray':.006,'baby':.0055,'loose':.0055,'short':.0062}[kind]*R(.8,1.25);wd*=1 if kind in('baby','short') else (.6+.4*min(1,L/.05))*(.42+.58*ss(.002,.020,line(p)))
        b=len(VP);fl=1 if rng.random()<.5 else -1;tw=R(-.5,.5);n=15 if L>.105 else 11 if L>.060 else 7 if L>.03 else 5;idx=np.linspace(0,SEG-1,n);sh={'under':.42,'body':.78,'top':1.0,'part':.85,'stray':1.0,'baby':.9,'loose':1.0,'short':.85}[kind]*R(.9,1.1);E=[shell(q) for q in P];dp=np.array([e[2] for e in E]);av=np.convolve(np.pad(dp,4,mode='edge'),np.ones(9)/9,'valid')
        for j,ii in enumerate(idx):
            a=int(min(SEG-2,ii));q=P[a].lerp(P[a+1],ii-a);t=ii/(SEG-1);i0=int(round(ii));tg=(P[min(SEG-1,i0+1)]-P[max(0,i0-1)]).normalized();nn=E[i0][1];nn=(nn-tg*(nn.dot(tg)*.8)).normalized();s=nn.cross(tg).normalized();s=Quaternion(tg,tw*(.4+t))@s;w=wd*(.62+.55*math.sin(min(1,t*1.2+.12)*math.pi*.75))*(1-.5*ss(.7,1,t))*.5;tr=max(-1,min(1,(dp[i0]-av[i0])/.0016))
            for k in(-1,1):
                VT.append(tg);VP.append(q+s*w*k);VN.append((nn+s*k*.45).normalized());VU.append(((st+.5+.485*k*fl)/8,t));VF.append(f);VG.append((near[0][0],near[1][0],near[0][1]/(near[0][1]+near[1][1]+1e-6)*.5 if near[0][0]!=near[1][0] else 0));VS.append(max(0,min(1,sh*(.62+.38*ss(.0,.35,t))*(.70+.30*ss(.002,.020,dp[i0]))*(1+.38*tr-.10))))
        for j in range(n-1):a=b+j*2;IX+=[a,a+1,a+3,a,a+3,a+2]
        CUT.append(len(IX))
CH=[IX[a:b] for a,b in zip(CUT,CUT[1:])];PM=rng.permutation(len(CH));RW=[len(c)//6+1 for c in CH];IX=[i for c in PM for i in CH[c]] # shuffled, so drawing fewer thins the hair evenly
nv=len(VP);print('verts',nv,'tris',len(IX)//3)
Y=lambda A:np.stack([A[:,0],A[:,2],-A[:,1]],-1)
P=Y(np.array([tuple(v) for v in VP],'f4'));N=Y(np.array([tuple(v) for v in VN],'f4'));U=np.array(VU,'f4');Gd=np.array([[tuple(g[3][min(SEG-2,int(k))].lerp(g[3][min(SEG-2,int(k))+1],k-min(SEG-2,int(k)))) for k in np.linspace(0,SEG-1,NP)] for g in gd],'f4');Gd=Y(Gd.reshape(-1,3)).reshape(len(gd),NP,3)
lo=P.min(0);sz=float((P.max(0)-lo).max());vg=np.array(VG);I=np.array(IX,'u4')
with open(GAME+'hair.bin','wb') as f:
    f.write(struct.pack('<4sIIII4f',b'HAIR',nv,len(I),len(gd),NP,*lo.tolist(),sz));f.write(np.clip((P-lo)/sz*65535+.5,0,65535).astype('<u2').tobytes());f.write((U*65535+.5).astype('<u2').tobytes());f.write((Gd.astype('<f4')).tobytes());f.write(np.array([len(CH)]+[int(c)|RW[c]<<16 for c in PM],'<u4').tobytes())
    f.write((np.c_[N,N[:,:1]*0]*127).round().astype('i1').tobytes());f.write((np.c_[Y(np.array([tuple(v) for v in VT],'f4')),np.array(VF)]*127).round().astype('i1').tobytes());f.write(np.stack([vg[:,0],vg[:,1],vg[:,2]*255,np.array(VS)*255],-1).round().astype('u1').tobytes())
import os
if 'shot' not in sys.argv:print('bytes',os.path.getsize(GAME+'hair.bin'));sys.exit()
print('bytes',os.path.getsize(GAME+'hair.bin'))
m=bpy.data.meshes.new('Hair');m.from_pydata([tuple(v) for v in VP],[],[tuple(IX[i:i+3]) for i in range(0,len(IX),3)]);h=O.new('Hair',m);bpy.context.scene.collection.objects.link(h);l=m.uv_layers.new(name='UVMap');vi=np.array([x.vertex_index for x in m.loops]);l.data.foreach_set('uv',U[vi].ravel());m.normals_split_custom_set_from_vertices([tuple(n) for n in VN])
im=bpy.data.images.load(TEX+'strands.png');im.colorspace_settings.name='Non-Color';M=bpy.data.materials.new('H');M.use_nodes=True;n=M.node_tree.nodes;K=M.node_tree.links;t=n.new('ShaderNodeTexImage');t.image=im;b=n['Principled BSDF'];hb=n.new('ShaderNodeBsdfHairPrincipled');hb.inputs['Color'].default_value=(.09,.045,.022,1);tr=n.new('ShaderNodeBsdfTransparent');mx=n.new('ShaderNodeMixShader');K.new(t.outputs[1],mx.inputs[0]);K.new(tr.outputs[0],mx.inputs[1]);b.inputs['Base Color'].default_value=(.085,.045,.024,1);b.inputs['Roughness'].default_value=.4;K.new(b.outputs[0],mx.inputs[2]);K.new(mx.outputs[0],n['Material Output'].inputs[0]);m.materials.append(M)
hm=O['Wolf3D_Head'];sk=bpy.data.materials.new('sk');sk.use_nodes=True;tt=sk.node_tree.nodes.new('ShaderNodeTexImage');Image.open(TEX+'head_c.webp').convert('RGB').save(W+'hc.png');tt.image=bpy.data.images.load(W+'hc.png');sk.node_tree.links.new(tt.outputs[0],sk.node_tree.nodes['Principled BSDF'].inputs['Base Color']);hm.data.materials.clear();hm.data.materials.append(sk)
for o in O:
    if o.type=='MESH':o.hide_render=o.name not in('Hair','Wolf3D_Head','EyeLeft','EyeRight','Lashes','Brows','J_Collar','Shirt')
S=W;light(1.1)
sc=bpy.context.scene;sc.cycles.transparent_max_bounces=24
shot(S+'a0.png',(0,-.95,1.72),(0,0,1.72),(560,600),62,12);shot(S+'a1.png',(.62,-.72,1.76),(0,0,1.72),(560,600),62,12);shot(S+'a2.png',(.95,.1,1.74),(0,0,1.72),(560,600),62,12);shot(S+'a3.png',(-.4,.75,1.95),(0,0,1.72),(560,600),62,12)
