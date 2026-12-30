# Stage C1: unwrap, join boots, tuck trousers, trim skin
import sys
from rlib import *
import bmesh,numpy as np
from mathutils.bvhtree import BVHTree
W=WORK;bpy.ops.wm.open_mainfile(filepath=W+'b.blend');O=bpy.data.objects
def act(o):bpy.ops.object.select_all(action='DESELECT');o.hide_set(False);o.select_set(True);bpy.context.view_layer.objects.active=o
def bv(o):bm=bmesh.new();bm.from_mesh(o.data);bm.normal_update();t=BVHTree.FromBMesh(bm);bm.free();return t
T=bv(O['JacketLo'])
for n in('PantsLo','Pants','Belt','P_Snaps')+tuple(o.name for o in O if o.name.startswith(('Loop_','Buckle_'))):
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
def under(c):
    if c[0]!='J':return None
    bm=bmesh.new()
    for n in('PantsLo','ShirtLo','Shirt','Pants'):
        if n in O:bm.from_mesh(O[n].data)
    bm.normal_update();b=BVHTree.FromBMesh(bm);bm.free();return b
def press(cloth,pre,deep=.0025): # folds must not poke through the bands, pockets and pads sewn on top of them
    bm=bmesh.new()
    for o in O:
        if o.type=='MESH' and o.name.startswith(pre) and not o.name.startswith(('J_Teeth','J_Snaps','P_Snaps','J_Collar')):bm.from_mesh(o.data)
    bm.normal_update();B_=BVHTree.FromBMesh(bm);bm.free();un=under(cloth[0])
    for c in cloth:
        o=O[c];n=len(o.data.vertices);N_=[v.normal.copy() for v in o.data.vertices];need=np.zeros(n)
        for v in o.data.vertices:
            h=B_.ray_cast(v.co+N_[v.index]*.0004,-N_[v.index],.011)
            if h[0] and h[1].dot(N_[v.index])>.25:need[v.index]=h[3]+deep
            else:
                h=B_.ray_cast(v.co-N_[v.index]*.0004,N_[v.index],deep)
                if h[0]:need[v.index]=deep-h[3]
                else: # beside a band the cloth rises out from under it, no fold may jump over the edge
                    h=B_.find_nearest(v.co,.034)
                    if h[0]:
                        q=v.co-h[0];up=q.dot(N_[v.index]);side=(q-N_[v.index]*up).length;lim=side*.42-.0022
                        if h[1].dot(N_[v.index])>-.6 and up>lim:need[v.index]=min(up-lim,.012)
        room=np.full(n,.05) # never as deep as what is worn beneath
        for v in o.data.vertices:
            h=un and un.ray_cast(v.co+N_[v.index]*.002,-N_[v.index],.03)
            if h and h[0]:room[v.index]=max(h[3]-.002-.0028,0)
        E_=np.array([e.vertices[:] for e in o.data.edges]);dg=np.maximum(np.bincount(E_.ravel(),minlength=n),1);w=need.copy()
        for _ in range(2):t=np.bincount(E_[:,0],w[E_[:,1]],n)+np.bincount(E_[:,1],w[E_[:,0]],n);w=np.maximum(need,w*.4+t/dg*.6)
        w=np.minimum(w,room)
        for v in o.data.vertices:v.co-=N_[v.index]*w[v.index]
        print(c,'pressed down',int((need>0).sum()),need.max().round(4))
press(('PantsLo','Pants'),'P_');press(('JacketLo','Jacket'),'J_')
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
bpy.data.objects.remove(O['Base_Body'],do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=W+'c.blend')
