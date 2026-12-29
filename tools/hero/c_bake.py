# Stage C2: bake <what>: normal + AO + position (EXR) for one garment, or vertex AO for the small parts
import sys
from rlib import *
import numpy as np
W=WORK;what=sys.argv[1];bpy.ops.wm.open_mainfile(filepath=W+('c2.blend' if what=='head' else 'c.blend'));O=bpy.data.objects;sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.use_denoising=False;sc.render.threads_mode='FIXED';sc.render.threads=2
lim=[o for o in O if o.name.endswith('C') and ('Arm' in o.name or 'Leg' in o.name)]
for o in lim:bpy.data.objects.remove(o,do_unlink=True)
def act(o,*r):
    bpy.ops.object.select_all(action='DESELECT')
    for x in r+(o,):x.hide_set(False);x.hide_render=False;x.select_set(True)
    bpy.context.view_layer.objects.active=o
CFG={'jacket':('JacketLo','Jacket',2048),'pants':('PantsLo','Pants',2048),'boots':('Boots',None,1024),'hands':('Wolf3D_Body',None,1024),'head':('Wolf3D_Head',None,1024)}
def mat(im,pos=False):
    m=bpy.data.materials.new('b');m.use_nodes=True;n=m.node_tree.nodes;t=n.new('ShaderNodeTexImage');t.image=im;n.active=t;t.select=True
    if pos:
        g=n.new('ShaderNodeNewGeometry');e=n.new('ShaderNodeEmission');m.node_tree.links.new(g.outputs['Position'],e.inputs[0]);m.node_tree.links.new(e.outputs[0],n['Material Output'].inputs[0])
    return m
def save(im,f):a=np.empty(im.size[0]*im.size[1]*4,'f4');im.pixels.foreach_get(a);np.save(W+f,a.reshape(im.size[1],im.size[0],4)[:,:,:3].astype('f2' if 'pos' not in f else 'f4'))
if what in CFG:
    lo,hi,R=CFG[what];L=O[lo];H=O.get(hi) if hi else None
    if H:
        for p in H.data.polygons:p.use_smooth=True
    if what=='hands':act(L,O['Wolf3D_Body.002']);bpy.ops.object.join()
    for x in('Jacket','Pants')+(('Brows','Lashes') if what=='head' else ()):O[x].hide_render=True # hair cards must not shade the skin they sit on
    if what=='pants':O['JacketLo'].hide_render=False
    for kind in sys.argv[2:] or('normal','pos','ao'):
        if kind=='normal' and not H:continue
        im=bpy.data.images.new(kind,R if kind!='ao' else R//2,R if kind!='ao' else R//2,float_buffer=True,alpha=False);im.colorspace_settings.name='Non-Color';L.data.materials.clear();L.data.materials.append(mat(im,kind=='pos'))
        if kind=='normal':
            act(L,H);sc.cycles.samples=4;bpy.ops.object.bake(type='NORMAL',use_selected_to_active=True,cage_extrusion=.012,max_ray_distance=.03,margin=8)
        elif kind=='pos':act(L);H and setattr(H,'hide_render',True);sc.cycles.samples=1;bpy.ops.object.bake(type='EMIT',margin=8,use_selected_to_active=False)
        else:
            act(L);sc.cycles.samples=40;w=bpy.data.worlds.new('w');sc.world=w;w.light_settings.distance=.14;bpy.ops.object.bake(type='AO',margin=8,use_selected_to_active=False)
        save(im,f'{what}_{kind}.npy');print(what,kind)
else:
    for x in('Jacket','Pants'):O[x].hide_render=True
    w=bpy.data.worlds.new('w');sc.world=w;w.light_settings.distance=.10;sc.cycles.samples=48;out={}
    for o in [o for o in O if o.type=='MESH' and (o.name[:2] in('J_','P_','B_') or o.name in('Shirt','Belt') or o.name.startswith('Wolf3D_Outfit_Bottom') or o.name.startswith('Wolf3D_Body'))]:
        a=o.data.color_attributes.get('Color') or o.data.color_attributes.new('Color','BYTE_COLOR','CORNER');o.data.color_attributes.active_color=a;o.data.attributes.render_color_index=0;act(o);bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
        c=np.empty(len(a.data)*4,'f4');a.data.foreach_get('color',c);out[o.name]=c.reshape(-1,4)[:,0]
    np.savez(W+'vao.npz',**out);print('verts',len(out))
