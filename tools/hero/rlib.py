import bpy,math,sys
from paths import *
from mathutils import Vector
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(p):
    bpy.ops.import_scene.gltf(filepath=p)
def light(e=1):
    for (loc,en,s) in [((2,-3,3),260,2),((-3,-2,2),110,3),((0,3,3),200,2)]:
        l=bpy.data.lights.new('l','AREA');l.energy=en*e;l.size=s;o=bpy.data.objects.new('l',l);bpy.context.scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,0,1.1))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    w=bpy.data.worlds.new('w');bpy.context.scene.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.38,.42,1);w.node_tree.nodes['Background'].inputs[1].default_value=.5
def shot(path,frm,to,size=(600,800),lens=60,spp=12,ortho=None):
    if not os.environ.get('SHOTS'):return # preview pictures only when asked for: SHOTS=1 python3 b_details.py
    s=bpy.context.scene;c=bpy.data.cameras.new('c');c.lens=lens;o=bpy.data.objects.new('c',c);s.collection.objects.link(o);o.location=frm;o.rotation_euler=(Vector(to)-Vector(frm)).to_track_quat('-Z','Y').to_euler()
    if ortho:c.type='ORTHO';c.ortho_scale=ortho
    s.camera=o;s.render.engine='CYCLES';s.cycles.samples=spp;s.cycles.use_denoising=True;s.cycles.device='CPU';s.render.resolution_x,s.render.resolution_y=size;s.render.filepath=path;s.view_settings.view_transform='AgX';bpy.ops.render.render(write_still=True)
