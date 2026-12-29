import bpy,sys,math,random
from mathutils import Vector
src,out=sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
obs=[o for o in bpy.context.scene.objects if o.type=='MESH']; print([ (o.name,tuple(round(v,3) for v in o.dimensions)) for o in obs])
a=obs[0]; bpy.ops.object.select_all(action='DESELECT'); a.select_set(True); bpy.context.view_layer.objects.active=a; bpy.ops.object.transform_apply(location=False,rotation=True,scale=True); r=a.dimensions.x/2
random.seed(4); P=[(-2.05,0,0),(0,-.25,0),(2.05,.1,0),(-1.05,.9,1.55),(1.0,.75,1.6),(.0,1.9,.2),(-.1,.9,3.05)]
for i,(x,y,z) in enumerate(P):
    o=a if i==0 else a.copy(); 
    if i: bpy.context.collection.objects.link(o)
    o.rotation_mode='XYZ'; o.rotation_euler=(random.uniform(-.5,.5),random.uniform(-.5,.5),random.uniform(0,6)); o.location=(x*r,y*r,z*r)
sc=bpy.context.scene; cam=bpy.data.cameras.new('c'); c=bpy.data.objects.new('c',cam); sc.collection.objects.link(c); sc.camera=c; T=Vector((0,.4*r,1.75*r)); c.location=T+Vector((0,-17*r,4.2*r)); c.rotation_euler=(T-c.location).to_track_quat('-Z','Y').to_euler(); cam.lens=74
s=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN')); s.data.energy=3.2; s.data.color=(1,.90,.74); s.data.angle=.12; s.rotation_euler=(math.radians(48),math.radians(12),math.radians(-38)); sc.collection.objects.link(s)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.60,.72,.95,1); w.node_tree.nodes['Background'].inputs[1].default_value=.75
sc.render.engine='CYCLES'; sc.cycles.samples=72; sc.cycles.use_denoising=False; sc.render.film_transparent=True; sc.render.resolution_x=680; sc.render.resolution_y=560; sc.view_settings.view_transform='Standard'; sc.render.filepath=out; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; bpy.ops.render.render(write_still=True)
