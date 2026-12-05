# bl/bin/python build.py exp out [frames...]: build the PL coin beat in Cycles from the three.js export and render it
import bpy, json, sys, os, math, numpy as np
from mathutils import Matrix, Quaternion, Vector
EXP, OUT = sys.argv[1], sys.argv[2]; ONLY = [int(x) for x in sys.argv[3:]]
SPP = int(os.environ.get("SPP", "96")); RES = float(os.environ.get("RES", "1.0")); FSTOP = float(os.environ.get("FSTOP", "4.0"))
M = json.load(open(f"{EXP}/manifest.json")); os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
K = 10.0   # build at 10x so Cycles never works at sub-millimetre scale
root = bpy.data.objects.new("root", None); sc.collection.objects.link(root)
root.rotation_euler = (math.pi / 2, 0, 0); root.scale = (K, K, K)   # three.js is y-up; blender z-up
rd = lambda k, dt: np.fromfile(f"{EXP}/bin/{k}.bin", dtype=dt)

images = {}
def img(mp):
    if mp["id"] not in images:
        im = bpy.data.images.load(os.path.abspath(f"{EXP}/maps/{mp['id']}.png")); srgb = next(x for x in M["maps"] if x["id"] == mp["id"])["srgb"]
        im.colorspace_settings.name = "sRGB" if srgb else "Non-Color"; images[mp["id"]] = im
    return images[mp["id"]]
def tex_node(nt, ref, uvn):
    e = ref["m"]; t = nt.nodes.new("ShaderNodeTexImage"); t.image = img(ref); t.interpolation = "Cubic"
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(uvn.outputs["UV"], sep.inputs[0])
    cmb = nt.nodes.new("ShaderNodeCombineXYZ")
    for axis, (a, b, c) in enumerate([(e[0], e[3], e[6]), (e[1], e[4], e[7])]):
        m1 = nt.nodes.new("ShaderNodeMath"); m1.operation = "MULTIPLY_ADD"; nt.links.new(sep.outputs[0], m1.inputs[0]); m1.inputs[1].default_value = a; m1.inputs[2].default_value = c
        m2 = nt.nodes.new("ShaderNodeMath"); m2.operation = "MULTIPLY_ADD"; nt.links.new(sep.outputs[1], m2.inputs[0]); m2.inputs[1].default_value = b; nt.links.new(m1.outputs[0], m2.inputs[2])
        nt.links.new(m2.outputs[0], cmb.inputs[axis])
    nt.links.new(cmb.outputs[0], t.inputs[0]); return t

mats = {}
def material(mm, is_fig, name):
    key = json.dumps(mm, sort_keys=True) + str(is_fig)
    if key in mats: return mats[key]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes["Principled BSDF"]; uvn = nt.nodes.new("ShaderNodeUVMap")
    col = list(mm["color"]) + [1]; bs.inputs["Base Color"].default_value = col
    bs.inputs["Roughness"].default_value = mm["rough"]; bs.inputs["Metallic"].default_value = mm["metal"]
    if mm["clearcoat"]: bs.inputs["Coat Weight"].default_value = mm["clearcoat"]; bs.inputs["Coat Roughness"].default_value = max(0.03, mm["ccRough"])
    if mm["transmission"]: bs.inputs["Transmission Weight"].default_value = mm["transmission"]; bs.inputs["IOR"].default_value = mm["ior"]
    if mm["map"]:
        t = tex_node(nt, mm["map"], uvn); mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"; mix.inputs["Factor"].default_value = 1
        nt.links.new(t.outputs["Color"], mix.inputs["A"]); mix.inputs["B"].default_value = col; nt.links.new(mix.outputs["Result"], bs.inputs["Base Color"])
    if mm["roughMap"]:
        t = tex_node(nt, mm["roughMap"], uvn); sp = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(t.outputs["Color"], sp.inputs[0])
        mu = nt.nodes.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; nt.links.new(sp.outputs["Green"], mu.inputs[0]); mu.inputs[1].default_value = mm["rough"]; nt.links.new(mu.outputs[0], bs.inputs["Roughness"])
    bump_in = None
    if mm["bumpMap"]:
        t = tex_node(nt, mm["bumpMap"], uvn); b = nt.nodes.new("ShaderNodeBump"); b.inputs["Strength"].default_value = min(1.0, 0.12 * mm["bumpScale"]) 
        b.inputs["Distance"].default_value = float(os.environ.get("BD", "0.002")); nt.links.new(t.outputs["Color"], b.inputs["Height"]); bump_in = b
    if mm["normalMap"]:
        t = tex_node(nt, mm["normalMap"], uvn); n = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(t.outputs["Color"], n.inputs["Color"])
        if bump_in: nt.links.new(n.outputs[0], bump_in.inputs["Normal"])
        else: nt.links.new(n.outputs[0], bs.inputs["Normal"])
    if bump_in: nt.links.new(bump_in.outputs[0], bs.inputs["Normal"])
    if abs(mm["color"][0] - 0.479) < 0.01 and mm["metal"] == 1:   # the coin: worn satin copper, picks up the window rather than mirroring the dark cabinet base
        bs.inputs["Metallic"].default_value = 0.95; bs.inputs["Base Color"].default_value = (0.78, 0.36, 0.17, 1)
        for l in list(nt.links):
            if l.to_socket == bs.inputs["Roughness"]: nt.links.remove(l)
        bs.inputs["Roughness"].default_value = 0.40
    if is_fig:   # modelling clay: soft subsurface, a waxy sheen, fine fingerprint-scale lumps on top of the pitted map
        bs.inputs["Subsurface Weight"].default_value = 0.12; bs.inputs["Subsurface Radius"].default_value = (0.25, 0.35, 0.9); bs.inputs["Subsurface Scale"].default_value = 0.004 * K * 0.15
        bs.inputs["Roughness"].default_value = 0.68; bs.inputs["Specular IOR Level"].default_value = 0.3
        bs.inputs["Sheen Weight"].default_value = 0.04; bs.inputs["Sheen Roughness"].default_value = 0.6
        tc = nt.nodes.new("ShaderNodeTexCoord"); nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 9.0; nz.inputs["Detail"].default_value = 6; nz.inputs["Roughness"].default_value = 0.55
        nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
        b2 = nt.nodes.new("ShaderNodeBump"); b2.inputs["Strength"].default_value = 0.35; b2.inputs["Distance"].default_value = 0.01; nt.links.new(nz.outputs["Fac"], b2.inputs["Height"])
        if bump_in: nt.links.new(bump_in.outputs[0], b2.inputs["Normal"])
        nt.links.new(b2.outputs[0], bs.inputs["Normal"])
        hsv = nt.nodes.new("ShaderNodeHueSaturation"); hsv.inputs["Saturation"].default_value = 1.25; hsv.inputs["Value"].default_value = 0.62
        src = mix.outputs["Result"] if mm["map"] else None
        if src: nt.links.new(src, hsv.inputs["Color"])
        else: hsv.inputs["Color"].default_value = col
        nt.links.new(hsv.outputs[0], bs.inputs["Base Color"]); nt.links.new(hsv.outputs[0], bs.inputs["Subsurface Radius"]) if False else None
    mats[key] = m; return m

objs = {}
for x in M["meshes"]:
    P = rd(x["id"] + "_P", np.float32).reshape(-1, 3); I = rd(x["id"] + "_I", np.uint32)
    me = bpy.data.meshes.new(x["id"]); me.vertices.add(len(P)); me.vertices.foreach_set("co", P.ravel())
    nt = len(I) // 3; me.loops.add(len(I)); me.loops.foreach_set("vertex_index", I.astype(np.int32))
    me.polygons.add(nt); me.polygons.foreach_set("loop_start", np.arange(0, len(I), 3, dtype=np.int32)); me.polygons.foreach_set("loop_total", np.full(nt, 3, dtype=np.int32))
    me.update(calc_edges=True)
    if x["U"]:
        U = rd(x["id"] + "_U", np.float32).reshape(-1, 2); uvl = me.uv_layers.new(name="UVMap"); uvl.data.foreach_set("uv", U[I].ravel())
    me.polygons.foreach_set("use_smooth", np.ones(nt, dtype=bool))
    if x["N"]:
        N = rd(x["id"] + "_N", np.float32).reshape(-1, 3); me.normals_split_custom_set_from_vertices([tuple(v) for v in N])
    me.validate(clean_customdata=False)
    me.materials.append(material(x["mat"], x["fig"], x["id"]))
    o = bpy.data.objects.new(x["id"], me); sc.collection.objects.link(o); o.parent = root
    if not x["cast"]: o.visible_shadow = False
    objs[x["id"]] = o

# camera
cd = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cd); sc.collection.objects.link(cam); cam.parent = root; sc.camera = cam
cd.sensor_fit = "VERTICAL"; cd.sensor_height = 24.0; cd.dof.use_dof = True; cd.dof.aperture_fstop = FSTOP; cd.dof.aperture_blades = 7; cd.dof.aperture_ratio = 1.0
# lights: the window sun (soft disc), plus the room as a dim gradient world
L = M["light"]; sl = next(l for l in L if l["type"] == "DirectionalLight")
sd = bpy.data.lights.new("sun", "SUN"); sd.energy = 4.2; sd.color = sl["color"]; sd.angle = math.radians(3.5)
sun = bpy.data.objects.new("sun", sd); sc.collection.objects.link(sun); sun.parent = root
d = Vector(sl["pos"]).normalized(); sun.rotation_mode = "QUATERNION"; sun.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; wn = w.node_tree; bg = wn.nodes["Background"]
grad_sky, grad_gnd = Vector((0.58, 0.62, 0.69)), Vector((0.06, 0.05, 0.045))
tc = wn.nodes.new("ShaderNodeTexCoord"); sep = wn.nodes.new("ShaderNodeSeparateXYZ"); wn.links.new(tc.outputs["Generated"], sep.inputs[0])
ma = wn.nodes.new("ShaderNodeMath"); ma.operation = "MULTIPLY_ADD"; ma.inputs[1].default_value = 0.5; ma.inputs[2].default_value = 0.5; wn.links.new(sep.outputs[2], ma.inputs[0])
ramp = wn.nodes.new("ShaderNodeValToRGB"); wn.links.new(ma.outputs[0], ramp.inputs[0])
ramp.color_ramp.elements[0].position = 0.42; ramp.color_ramp.elements[0].color = list(grad_gnd) + [1]; ramp.color_ramp.elements[1].position = 0.62; ramp.color_ramp.elements[1].color = list(grad_sky) + [1]
wn.links.new(ramp.outputs[0], bg.inputs["Color"]); bg.inputs["Strength"].default_value = 0.6
# the window: a large soft area light along the sun direction, so metal and glaze get a real highlight shape
ad = bpy.data.lights.new("win", "AREA"); ad.shape = "RECTANGLE"; ad.size = 0.9; ad.size_y = 1.3; ad.energy = 60.0; ad.color = sl["color"]
win = bpy.data.objects.new("win", ad); sc.collection.objects.link(win); win.parent = root
win.location = Vector((0.10, 0.0, 0.03)) + d * 1.6; win.rotation_mode = "QUATERNION"; win.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)

# animation: one keyed matrix per frame for the camera and each clay part
F = M["frames"]; f0 = F[0]["i"]
def m4(e): return Matrix([[e[0], e[4], e[8], e[12]], [e[1], e[5], e[9], e[13]], [e[2], e[6], e[10], e[14]], [e[3], e[7], e[11], e[15]]])
for o in [cam] + [objs[k] for k in F[0]["parts"]]: o.rotation_mode = "QUATERNION"
for f in F:
    n = f["i"] - f0 + 1; c = f["cam"]
    cam.location = c["pos"]; q = c["quat"]; cam.rotation_quaternion = Quaternion((q[3], q[0], q[1], q[2]))
    cam.keyframe_insert("location", frame=n); cam.keyframe_insert("rotation_quaternion", frame=n)
    cd.angle_y = math.radians(c["fov"]); cd.keyframe_insert("lens", frame=n)
    cd.clip_start = max(1e-4, c["near"] * K * 0.5); cd.keyframe_insert("clip_start", frame=n)
    # focus: the figure's chest
    fp = Vector(f["figPos"]); fp.y += 1.1 * f["figScale"]; cd.dof.focus_distance = (Vector(c["pos"]) - fp).length * K; cd.dof.keyframe_insert("focus_distance", frame=n)
    for k, (e, vis) in f["parts"].items():
        o = objs[k]; loc, rot, scl = m4(e).decompose(); o.location = loc; o.rotation_quaternion = rot; o.scale = scl
        o.keyframe_insert("location", frame=n); o.keyframe_insert("rotation_quaternion", frame=n); o.keyframe_insert("scale", frame=n)
        o.hide_render = not vis; o.keyframe_insert("hide_render", frame=n)
for o in bpy.data.objects:
    if o.animation_data and o.animation_data.action:
        for fc in getattr(o.animation_data.action, "fcurves", []):
            for kp in fc.keyframe_points: kp.interpolation = "LINEAR"
sc.frame_start, sc.frame_end = 1, len(F)

# render settings
sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.02
cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"; cy.max_bounces = 6; cy.diffuse_bounces = 3; cy.glossy_bounces = 3; cy.transmission_bounces = 6
cy.caustics_reflective = False; cy.caustics_refractive = False; cy.blur_glossy = 1.0
sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = 0.5
sc.render.resolution_x, sc.render.resolution_y = int(1080 * RES), int(1920 * RES); sc.render.resolution_percentage = 100
sc.render.fps = 30; sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = float(os.environ.get("EXPO", "0.0"))
sc.render.image_settings.file_format = "PNG"; sc.render.film_transparent = False
cy.film_exposure = 1.0
sc.render.threads_mode = "FIXED"; sc.render.threads = int(os.environ.get("THREADS", "4"))
import time
frames = ONLY or list(range(1, len(F) + 1))
for n in frames:
    p = f"{OUT}/{F[n-1]['i']:05d}.png"
    if os.path.exists(p) and os.path.getsize(p) > 0: continue
    t = time.time(); sc.frame_set(n); sc.render.filepath = p; bpy.ops.render.render(write_still=True); print("frame", F[n-1]["i"], round(time.time() - t, 1), "s", flush=True)
