# Stage F: weights, merge by material, export geometry. Textures are assigned by material name in the game
import sys
from rlib import *
import bmesh,numpy as np,random
from mathutils import Vector,noise
W=WORK;bpy.ops.wm.open_mainfile(filepath=W+'d.blend');O=bpy.data.objects;arm=O['Armature'];J={b.name:arm.matrix_world@b.head_local for b in arm.data.bones};ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
def act(o,*r):
    bpy.ops.object.select_all(action='DESELECT')
    for x in r+(o,):x.hide_set(False);x.select_set(True)
    bpy.context.view_layer.objects.active=o
D=.25;vao=np.load(W+'vao.npz')
def mat(o,n):
    M=bpy.data.materials.get('M_'+n) or bpy.data.materials.new('M_'+n);o.data.materials.clear();o.data.materials.append(M)
for o in O:
    if o.type=='MESH' and o.name in vao:
        a=o.data.color_attributes.get('Color') or o.data.color_attributes.new('Color','BYTE_COLOR','CORNER');v=np.clip(vao[o.name],0,1)
        if len(v)==len(a.data):v=v**.8;a.data.foreach_set('color',np.stack([v,v,v,v*0+1],-1).ravel())
    elif o.type=='MESH' and not o.name.startswith('Hair'):
        for a in list(o.data.color_attributes):o.data.color_attributes.remove(a)
co=O['J_Collar'];m_=11;n_=len(co.data.vertices)//m_;vs=co.data.vertices
for i in range(n_):
    d=min(i,n_-1-i);k=ss(6,0,d)
    if k>0:
        lo=[vs[i*m_+j].co.copy() for j in range(m_)]
        for j in range(4,m_-2):t=(j-3)/(m_-5);b=lo[0].lerp(lo[8],t);vs[i*m_+j].co=lo[j].lerp(b+(lo[j]-b)*.22,k)
# metric UVs for tiling parts
belt=[o for o in O if o.name=='Belt' or o.name.startswith('Wolf3D_Outfit_Bottom')]
for o in belt:
    act(o);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.cube_project(cube_size=D);bpy.ops.object.mode_set(mode='OBJECT')
    c=[v.co for v in o.data.vertices];buckle=min(v.y for v in c)<-.13 and max(abs(v.x) for v in c)<.035;mat(o,'Metal' if buckle else 'Leather' if o.name=='Belt' else 'Webbing')
sh=O['Shirt'];u=sh.data.uv_layers[0].data
for l in u:l.uv=(l.uv.x*4,l.uv.y*2.4)
mat(sh,'Jersey')
for v in sh.data.vertices: # soft wrinkles in the tee
    p=v.co;t=noise.noise(Vector((p.x*7+p.z*5,p.y*7,p.z*13-abs(p.x)*9)))*.6+noise.noise(Vector((p.x*22,p.y*22,p.z*9)))*.25;k=ss(1.06,1.12,p.z)*ss(1.50,1.42,p.z);v.co+=Vector((p.x,p.y,0)).normalized()*t*.0045*k
def transfer(o,srcs):
    o.vertex_groups.clear();m=o.modifiers.new('dt','DATA_TRANSFER');m.object=srcs;m.use_vert_data=True;m.data_types_verts={'VGROUP_WEIGHTS'};m.vert_mapping='POLYINTERP_NEAREST';m.layers_vgroup_select_src='ALL';m.layers_vgroup_select_dst='NAME';act(o);bpy.ops.object.datalayout_transfer(modifier='dt');bpy.ops.object.modifier_apply(modifier='dt')
def merge(pre,name,mt):
    q=[o for o in O if o.type=='MESH' and o.name.startswith(pre) and o.data.materials and o.data.materials[0] and o.data.materials[0].name==mt]
    if not q:return None
    act(q[0],*q[1:])
    if len(q)>1:bpy.ops.object.join()
    q[0].name=name;q[0].data.name=name;return q[0]
pl=O['PantsLo'];jl=O['JacketLo'];keep=[]
b0=O['Boots'];mat(b0,'Boots');mat(jl,'Jacket');mat(pl,'Pants')
for mt in('Leather','Metal'):o=merge('J_','JT_'+mt,mt);mat(o,mt);keep.append(o)
for mt in('Ripstop','Rubber','Webbing','Metal'):
    o=merge('P_','PT_'+mt,mt)
    if o:mat(o,mt);transfer(o,pl);keep.append(o)
for mt in('BootLeather','Rubber','Webbing','Metal'):
    o=merge('B_','BT_'+mt,mt)
    if o:mat(o,mt);keep.append(o)
def foot(o):
    o.vertex_groups.clear();G={}
    for s in('Left','Right'):
        for n in('Leg','Foot','ToeBase'):G[s+n]=o.vertex_groups.new(name=s+n)
    for v in o.data.vertices:
        s='Left' if v.co.x>0 else 'Right';l=ss(.115,.185,v.co.z+.10*(v.co.y-.03));t=ss(-.060,-.115,v.co.y)*(1-l)
        for n,w in(('Leg',l),('ToeBase',t),('Foot',1-l-t)):
            if w>.004:G[s+n].add([v.index],w,'REPLACE')
for o in keep+[b0]:
    if o.name.startswith('BT_') or o is b0:foot(o)
transfer(sh,jl)
for v in sh.data.vertices: # collar of the tee follows the neck a little
    pass
for o in belt:
    if o.name=='Belt':continue
bo=merge('Wolf3D_Outfit_Bottom','BeltLoops','M_Webbing');bk=merge('Wolf3D_Outfit_Bottom','Buckle','M_Metal')
def head(o):o.vertex_groups.clear();o.vertex_groups.new(name='Head').add(list(range(len(o.data.vertices))),1,'REPLACE')
def neck(o): # head bone above the jaw line, neck below it, chest under the shirt
    N=o.vertex_groups.new(name='Neck');S2=o.vertex_groups.new(name='Spine2');Hg=o.vertex_groups['Head']
    for v in o.data.vertices:
        z=v.co.z+.55*(-v.co.y-.02)*(v.co.y<-.02);hw=ss(1.545,1.605,z+ (.0 if v.co.y<0 else .0));sw=ss(1.555,1.520,v.co.z)*(1-hw)
        Hg.add([v.index],max(hw,1e-4),'REPLACE');N.add([v.index],max(1-hw-sw,0),'REPLACE');S2.add([v.index],sw,'REPLACE')

for v in O['Brows'].data.vertices:v.co+=(v.co-Vector((0,.0,1.72))).normalized()*.0011
bpy.data.objects.remove(O['Hair'],do_unlink=True);bpy.data.objects.remove(O['HairCap'],do_unlink=True) # hair ships separately, see d_hair2.py
hd=O['Wolf3D_Head'];mat(hd,'Head');act(O['Wolf3D_Body'],O['Wolf3D_Body.002']);bpy.ops.object.join();mat(O['Wolf3D_Body'],'Hands');act(O['EyeLeft'],O['EyeRight']);bpy.ops.object.join();mat(O['EyeLeft'],'Eye');mat(O['Lashes'],'Lash');mat(O['Brows'],'Brow');[head(O[n]) for n in('Wolf3D_Head','EyeLeft','Lashes','Brows')];neck(hd)
def collar(): # lift the tee off the neck, give it a ribbed band, and let both move with the neck they rest on
    from mathutils.bvhtree import BVHTree
    hb=bmesh.new();hb.from_mesh(hd.data);hb.normal_update();T=BVHTree.FromBMesh(hb);b=bmesh.new();b.from_mesh(sh.data);uv=b.loops.layers.uv.active;dl=b.verts.layers.deform.verify()
    for g in('Head','Neck','Spine2'):
        if g not in sh.vertex_groups:sh.vertex_groups.new(name=g)
    gi=[sh.vertex_groups[g].index for g in('Head','Neck','Spine2')]
    for _ in range(2):
        for v in b.verts:
            if v.co.z>1.44:
                h=T.find_nearest(v.co);d=(v.co-h[0]).dot(h[1])
                if d<.0034 and (v.co-h[0]).length<.035:v.co=h[0]+h[1]*.0034
    E={e for e in b.edges if e.is_boundary and e.verts[0].co.z>1.4};e=next(iter(E));E.discard(e);L=[e.verts[0],e.verts[1]]
    while True:
        x=[f for f in L[-1].link_edges if f in E]
        if not x:break
        E.discard(x[0]);L.append(x[0].other_vert(L[-1]))
    L=L[:-1] if L[0]==L[-1] else L;n=len(L);R=[]
    for it in range(3): # even out the opening
        co=[v.co.copy() for v in L]
        for i,v in enumerate(L):v.co=co[i]*.5+(co[i-1]+co[(i+1)%n])*.25
    pr=((-.0022,.0030),(-.0022,.0060),(.0010,.0074),(.0060,.0078),(.0105,.0070),(.0132,.0050),(.0136,.0030),(.0110,.0014));base=[v.co.copy() for v in L]
    for u,o in pr:
        row=[]
        for p in base:
            h=T.find_nearest(p);up=Vector((0,0,1));up=(up-h[1]*up.dot(h[1])).normalized();q=T.find_nearest(p+up*u);row.append(b.verts.new(q[0]+q[1]*o))
        R.append(row)
    ln=[0];[ln.append(ln[-1]+(base[(i+1)%n]-base[i]).length) for i in range(n)];up_=base[1]-base[0];flip=None
    for j in range(len(pr)-1):
        for i in range(n):
            k=(i+1)%n;q=[R[j][i],R[j][k],R[j+1][k],R[j+1][i]]
            if flip is None:
                nr=(q[1].co-q[0].co).cross(q[3].co-q[0].co);h=T.find_nearest(q[0].co);flip=(pr[2][0]-pr[1][0])*0+nr.dot(Vector((0,0,-1)))<0
            f=b.faces.new(q[::-1] if flip else q);f.smooth=True
            for l,(x,y) in zip(f.loops,([(i,j),(i+1,j),(i+1,j+1),(i,j+1)][::-1] if flip else [(i,j),(i+1,j),(i+1,j+1),(i,j+1)])):l[uv].uv=(ln[x]*9,y*.022)
    for v in b.verts:
        if v.co.z<1.46:continue
        k=ss(.045,.006,min((v.co-p).length for p in base))
        if k<=0:continue
        z=v.co.z+.55*(-v.co.y-.02)*(v.co.y<-.02);hw=ss(1.545,1.605,z);sw=ss(1.555,1.520,v.co.z)*(1-hw);w=v[dl]
        for g in list(w.keys()):w[g]*=1-k
        for g,x in zip(gi,(hw,1-hw-sw,sw)):w[g]=w.get(g,0)+x*k
    b.normal_update();b.to_mesh(sh.data);print('collar',n,flip)
collar()
ex=keep+[b0,sh,pl,jl,O['Belt'],bo,bk,hd,O['Wolf3D_Body'],O['EyeLeft'],O['Lashes'],O['Brows']]
nm={'PantsLo':'Pants_','JacketLo':'Jacket_','Wolf3D_Head':'Head_','Wolf3D_Body':'Hands_','EyeLeft':'Eyes_','Lashes':'Lash_','Brows':'Brow_','Shirt':'Shirt_'}
tot=0
for o in list(O):
    if o.type=='MESH' and o not in ex:bpy.data.objects.remove(o,do_unlink=True)
for o in ex:
    o.name=nm.get(o.name,o.name);o.data.name=o.name;o.hide_render=False;o.modifiers.clear();o.parent=arm;o.matrix_parent_inverse.identity()
    if o.vertex_groups:
        act(o);bpy.ops.object.vertex_group_limit_total(limit=4);bpy.ops.object.vertex_group_normalize_all(lock_active=False)
        z=[v.index for v in o.data.vertices if not v.groups]
        if z:print('unweighted',o.name,len(z));o.vertex_groups[0].add(z,1,'REPLACE')
        m=o.modifiers.new('a','ARMATURE');m.object=arm
    while len(o.data.uv_layers)>1:o.data.uv_layers.remove(o.data.uv_layers[-1])
    print(o.name,len(o.data.vertices),len(o.data.polygons),[g.name for g in o.vertex_groups][:3]);
act(arm);[o.select_set(True) for o in ex]
bpy.ops.export_scene.gltf(filepath=W+'hero_raw.glb',use_selection=True,export_format='GLB',export_materials='EXPORT',export_image_format='NONE',export_animations=False,export_skins=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_morph=False,export_yup=True,export_normals=True,export_tangents=False)
