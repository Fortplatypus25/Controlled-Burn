# Stage C1b: a realistic generic head from MakeHuman's CC0 base mesh, targets, eyes, brows and lashes -> work/c2.blend
import sys
from rlib import *
import numpy as np,gzip,json,struct,bmesh
T_=MH;W=WORK
V=[];UV=[];F=[];FU=[];G=[];gr=''
for l in open(T_+'base.obj'):
    p=l.split()
    if not p:continue
    if p[0]=='v':V.append([float(x) for x in p[1:4]])
    elif p[0]=='vt':UV.append([float(x) for x in p[1:3]])
    elif p[0]=='g':gr=p[1]
    elif p[0]=='f':q=[x.split('/') for x in p[1:]];F.append([int(x[0])-1 for x in q]);FU.append([int(x[1])-1 for x in q]);G.append(gr)
V=np.array(V);UV=np.array(UV)
def tgt(n,k):
    for l in open(T_+'targets/'+n+'.target'):
        if l[0] in'#\n':continue
        p=l.split();V[int(p[0])]+=k*np.array([float(x) for x in p[1:4]])
MIX={'macrodetails/caucasian-male-young':1,'macrodetails/universal-male-young-averagemuscle-averageweight':1,'head/head-rectangular':.30,'head/head-oval':.25,'chin/chin-width-incr':.18,'chin/chin-bones-incr':.35,'chin/chin-prominent-incr':.20,'head/head-fat-decr':.25,'eyebrows/eyebrows-trans-down':.12,'eyebrows/eyebrows-angle-up':.22,'mouth/mouth-scale-horiz-incr':.15}
for s in'lr':MIX.update({f'cheek/{s}-cheek-bones-incr':.35,f'cheek/{s}-cheek-volume-decr':.25,f'eyes/{s}-eye-height2-decr':.40,f'eyes/{s}-eye-eyefold-down':.35,f'eyes/{s}-eye-scale-decr':.10})
import os
for k,v in list(MIX.items())+[('asym/'+f[:-7],a) for f,a in((x,0 if 'brown' in x else .13 if 'eye' in x or 'mouth' in x else .20) for x in sorted(os.listdir(T_+'targets/asym')) if x.endswith('-1-l.target') or x.endswith('-3-r.target'))]:
    try:tgt(k,v)
    except FileNotFoundError:print('missing',k)
B=lambda a:np.stack([a[...,0],-a[...,2],a[...,1]],-1)*.1
def pack(f):
    b=gzip.decompress(open(T_+f+'.pack','rb').read());n=struct.unpack('<I',b[4:8])[0];h=json.loads(b[8:8+n]);A={a['name']:np.frombuffer(b,{'Uint32Array':'<u4','Float32Array':'<f4','Uint8Array':'u1'}[a['type']],a['length'],8+n+a['offset']) for a in h['arrays']};return h['meta'],A
def fit(ref,w,off,sc):
    s=np.array([abs(V[sc[0][0]][0]-V[sc[0][1]][0])/sc[0][2],abs(V[sc[1][0]][1]-V[sc[1][1]][1])/sc[1][2],abs(V[sc[2][0]][2]-V[sc[2][1]][2])/sc[2][2]]);return (V[ref]*w[...,None]).sum(1)+off*s
bpy.ops.wm.open_mainfile(filepath=W+'c.blend');O=bpy.data.objects;arm=O['Armature']
# scale and place: chin to crown, eyes over the old ones, neck running down the collar
bod=[i for i,g in enumerate(G) if g=='body'];top=max(V[i][1] for f in bod for i in F[f]);hd=[f for f in bod if min(V[i][1] for i in F[f])>5.2]
xx=np.array(sorted({i for f in hd for i in F[f]}));P=V[xx];chin=P[(np.abs(P[:,0])<.1)&(P[:,2]>P[:,2].max()-.75)][:,1];eye=V[14598:14700].mean(0)
print('head top',top,'eye y',eye[1],'front z',P[:,2].max(),'back',P[:,2].min(),'width',P[:,0].max())
SC=.94;off=np.array([0,0,0.])
def place(a):return B(a)*SC+off
e0=place(eye[None])[0];off=np.array([0,-.0945-e0[1],1.7235-e0[2]]);print('eye',place(eye[None])[0],'top',place(np.array([[0,top,0]]))[0])
def mk(name,co,f,uv,fu,keepw=None):
    m=bpy.data.meshes.new(name);m.from_pydata(co.tolist(),[],f);l=m.uv_layers.new(name='UVMap');l.data.foreach_set('uv',np.array([uv[j] for q in fu for j in q],'f4').ravel());o=O.new(name,m);bpy.context.scene.collection.objects.link(o)
    for p in m.polygons:p.use_smooth=True
    return o
def cut(fs,co,uv):
    ids=sorted({i for f in fs for i in F[f]});mp={i:k for k,i in enumerate(ids)};return co[ids],[[mp[i] for i in F[f]] for f in fs],uv,[FU[f] for f in fs]
A=place(V);zc=1.515;_k=np.clip((1.578-A[:,2])/.028,0,1);_b=A[:,2]>1.45;A[_b,0]*=(1-.24*_k[_b]);A[_b,1]=.02+(A[_b,1]-.02)*(1-.24*_k[_b])
def sel(f):c=A[F[f]].mean(0);return c[2]>zc and abs(c[0])<.118
mu=[UV[FU[f]].mean(0) for f in range(len(F))];hf=[f for f in bod if sel(f) and mu[f][0]>.60 and .14<mu[f][1]<.83];nf=[f for f in bod if sel(f) and mu[f][0]<.62 and mu[f][1]>.80 and math.hypot(A[F[f]].mean(0)[0],A[F[f]].mean(0)[1]-.02)<.092];fs=hf+nf
u=np.array([UV[j] for f in hf for j in FU[f]]);lo,hi=u.min(0),u.max(0);S0=float(hi[1]-lo[1])*1.012;print('uv',lo,hi,'neck',len(nf));NU=[];NF=[]
for f in hf:NF.append(list(range(len(NU),len(NU)+len(F[f]))));NU+=[((UV[j]-lo)/S0+[.004,.006]).tolist() for j in FU[f]]
for f in nf:
    p=A[F[f]];an=np.arctan2(p[:,0],-(p[:,1]-.02));m=math.atan2(p[:,0].mean(),-(p[:,1].mean()-.02));an=m+(an-m+math.pi)%(2*math.pi)-math.pi;NF.append(list(range(len(NU),len(NU)+len(F[f]))));NU+=[[.55+.43*float(np.clip((z-1.50)/.16,0,1)),.02+.96*(t/(2*math.pi)+.5)] for z,t in zip(p[:,2],an)]
for n in('Wolf3D_Head','EyeLeft','EyeRight','Wolf3D_Teeth'):bpy.data.objects.remove(O[n],do_unlink=True)
ids=sorted({i for f in fs for i in F[f]});mp={i:k for k,i in enumerate(ids)};h=mk('Wolf3D_Head',A[ids],[[mp[i] for i in F[f]] for f in fs],NU,NF);l=h.data.uv_layers.new(name='src');l.data.foreach_set('uv',np.array([UV[j] for f in fs for j in FU[f]],'f4').ravel());h.data.uv_layers.active_index=0;bpy.context.view_layer.objects.active=h
m=h.modifiers.new('s','SUBSURF');m.levels=1;m.uv_smooth='PRESERVE_BOUNDARIES';[o.select_set(False) for o in O];h.select_set(True);bpy.ops.object.modifier_apply(modifier='s')
# eyes
ov=[];ouv=[];of=[];ofu=[]
for l in open(T_+'high-poly.obj'):
    p=l.split()
    if not p:continue
    if p[0]=='v':ov.append(p[1:4])
    elif p[0]=='vt':ouv.append([float(x) for x in p[1:3]])
    elif p[0]=='f':q=[x.split('/') for x in p[1:]];of.append([int(x[0])-1 for x in q]);ofu.append([int(x[1])-1 for x in q])
sc=[None]*3;ref=[];on=False
for l in open(T_+'high-poly.mhclo'):
    p=l.split()
    if not p or p[0][0]=='#':continue
    if p[0] in('x_scale','y_scale','z_scale'):sc['xyz'.index(p[0][0])]=[int(p[1]),int(p[2]),float(p[3])]
    elif p[0]=='verts':on=True
    elif on:
        if len(p)==9:ref.append([float(x) for x in p])
        elif len(p)==1:ref.append([float(p[0])]*3+[1,0,0,0,0,0])
        else:break
ref=np.array(ref);E=place(fit(ref[:,:3].astype(int),ref[:,3:6],ref[:,6:],sc));print('eyes',E.shape,len(ov),[(float(a),float(b)) for a,b in zip(E.min(0),E.max(0))])
for n,s in(('EyeLeft',1),('EyeRight',-1)):
    fk=[k for k,f in enumerate(of) if E[f].mean(0)[0]*s>0];ids=sorted({i for k in fk for i in of[k]});mp={i:k for k,i in enumerate(ids)};mk(n,E[ids],[[mp[i] for i in of[k]] for k in fk],np.array(ouv),[ofu[k] for k in fk]);print(n,len(ids))
for n,f in(('Lashes','eyelashes_eyelashes01'),('Brows','eyebrows_eyebrow012')):
    M,a=pack(f);nv=M['vertexCount'];R=a['refs'].reshape(nv,3).astype(int);co=place(fit(R,a['weights'].reshape(nv,3),a['offsets'].reshape(nv,3),M['scale']));fv=[];fu=[];k=0
    for s in a['faceSizes'].tolist():fv.append(a['faceVerts'][k:k+s].tolist());fu.append(a['faceUVs'][k:k+s].tolist());k+=s
    o=mk(n,co,fv,a['uvs'].reshape(-1,2),fu);print(n,nv,[(round(float(x),3),round(float(y),3)) for x,y in zip(co.min(0),co.max(0))])

def act(o):
    [x.select_set(False) for x in O];o.hide_set(False);o.hide_render=False;o.select_set(True);bpy.context.view_layer.objects.active=o
sc_=bpy.context.scene;sc_.render.engine='CYCLES';sc_.cycles.device='CPU';sc_.cycles.samples=4
for f,on in(('skin_young_caucasian_male','head_src'),):
    m=bpy.data.materials.new('b');m.use_nodes=True;n=m.node_tree.nodes;L=m.node_tree.links;t=n.new('ShaderNodeTexImage');t.image=bpy.data.images.load(T_+f+'.jpg');t.interpolation='Cubic';uvn=n.new('ShaderNodeUVMap');uvn.uv_map='src';L.new(uvn.outputs[0],t.inputs[0]);e=n.new('ShaderNodeEmission');L.new(t.outputs[0],e.inputs[0]);L.new(e.outputs[0],n['Material Output'].inputs[0]);d=n.new('ShaderNodeTexImage');d.image=bpy.data.images.new(on,2048,2048);n.active=d;h.data.materials.clear();h.data.materials.append(m);act(h);bpy.ops.object.bake(type='EMIT',margin=24);d.image.filepath_raw=W+on+'.png';d.image.file_format='PNG';d.image.save()
h.data.uv_layers.remove(h.data.uv_layers['src']);h.data.materials.clear()
bpy.ops.wm.save_as_mainfile(filepath=W+'c2.blend')
def img(o,f,al=False,rough=.5):
    m=bpy.data.materials.new(o.name);m.use_nodes=True;n=m.node_tree.nodes;t=n.new('ShaderNodeTexImage');t.image=bpy.data.images.load(f);b=n['Principled BSDF'];b.inputs['Roughness'].default_value=rough;m.node_tree.links.new(t.outputs[0],b.inputs['Base Color'])
    if al:m.node_tree.links.new(t.outputs[1],b.inputs['Alpha'])
    o.data.materials.clear();o.data.materials.append(m);return m
mm=img(O['Wolf3D_Head'],W+'head_src.png');mm.node_tree.nodes['Principled BSDF'].inputs['Subsurface Weight'].default_value=.3;mm.node_tree.nodes['Principled BSDF'].inputs['Subsurface Scale'].default_value=.01
for n in('EyeLeft','EyeRight'):img(O[n],T_+'eyes_brown.png',True,.1)
img(O['Lashes'],T_+'eyelashes_eyelashes01.png',True);img(O['Brows'],T_+'eyebrows_eyebrow012.png',True)
for o in O:
    if o.type=='MESH':o.hide_render=o.name not in('Wolf3D_Head','EyeLeft','EyeRight','Lashes','Brows','J_Collar','Shirt')
S=W;light(1.0)
shot(S+'a0.png',(0,-.95,1.70),(0,0,1.69),(640,760),62,20);shot(S+'a1.png',(.62,-.72,1.72),(0,0,1.69),(640,760),62,20);shot(S+'a2.png',(.95,-.03,1.70),(0,0,1.69),(640,760),62,16)
