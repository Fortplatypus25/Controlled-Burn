# Stage C1: unwrap, join boots, tuck trousers, trim skin
import sys
from rlib import *
import bmesh,numpy as np
from mathutils.bvhtree import BVHTree
W=WORK;bpy.ops.wm.open_mainfile(filepath=W+'b.blend');O=bpy.data.objects
def act(o):bpy.ops.object.select_all(action='DESELECT');o.hide_set(False);o.select_set(True);bpy.context.view_layer.objects.active=o
def bv(o):bm=bmesh.new();bm.from_mesh(o.data);bm.normal_update();t=BVHTree.FromBMesh(bm);bm.free();return t
T=bv(O['JacketLo'])
for n in('PantsLo','Pants','Belt','P_Snaps')+tuple(o.name for o in O if o.name.startswith('Wolf3D_Outfit_Bottom')):
    o=O.get(n)
    if not o:continue
    for v in o.data.vertices:
        if v.co.z>.93:
            q=T.find_nearest(v.co)
            if q[0]:
                g=(v.co-q[0]).dot(q[1])
                if q[3]<.06 and g>-.009:v.co-=q[1]*(g+.009)
ST=bv(O['PantsLo'])
sh=O['Shirt'] # tuck the tee into the waistband
for v in sh.data.vertices:
    if v.co.z<1.085:
        q=ST.find_nearest(v.co);g=(v.co-q[0]).dot(q[1])
        if q[3]<.05 and g>-.005:v.co-=q[1]*(g+.005)
act(O['B_BootLeft']);O['B_BootRight'].select_set(True);bpy.ops.object.join();O['B_BootLeft'].name='Boots'
for n,ang in(('JacketLo',66),('PantsLo',66),('Boots',72)):
    o=O[n];act(o)
    while o.data.uv_layers:o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name='UVMap');bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(ang),island_margin=.004,scale_to_bounds=False);bpy.ops.object.mode_set(mode='OBJECT')
    # metric scale of the unwrap
    A=U=0;l=o.data.uv_layers[0].data
    for p in o.data.polygons:
        u=[l[i].uv for i in p.loop_indices];A+=p.area;U+=abs(sum(u[i].x*u[(i+1)%len(u)].y-u[(i+1)%len(u)].x*u[i].y for i in range(len(u))))/2
    k=(A/U)**.5;o['metres']=k;print(n,'metres per uv',round(k,3),'fill',round(U,2),'islands',len(o.data.vertices))
    for p in o.data.polygons:p.use_smooth=True
for o in list(O):
    if o.name.startswith('Wolf3D_Body') and max(v.co.z for v in o.data.vertices)<.4:bpy.data.objects.remove(o,do_unlink=True)
for o in [O['Wolf3D_Head']]+[o for o in O if o.name.startswith('Wolf3D_Body')]:
    act(o);o.modifiers.clear();o.data.shape_keys and o.shape_key_clear()
    if len(o.data.vertices)<2500:
        m=o.modifiers.new('s','SUBSURF');m.levels=1;m.uv_smooth='PRESERVE_BOUNDARIES';m.boundary_smooth='PRESERVE_CORNERS';bpy.ops.object.modifier_apply(modifier='s')
    for p in o.data.polygons:p.use_smooth=True
    print(o.name,len(o.data.vertices))
for n in('Wolf3D_Headwear','Wolf3D_Beard'):bpy.data.objects.remove(O[n],do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=W+'c.blend')
