# bl/bin/python build.py exp out i0 i1 [frames...]: build the PL long film (16:9) in Cycles from pl-long/blender/export.mjs and render it.
# Frames come from self-contained 150-frame blocks (exp/frames/BNNN.json; later frames list only changed parts).
import bpy, json, sys, os, math, numpy as np
from mathutils import Matrix, Quaternion, Vector
EXP, OUT = sys.argv[1], sys.argv[2]; I0, I1 = int(sys.argv[3]), int(sys.argv[4]); ONLY = [int(x) for x in sys.argv[5:]]
SPP = int(os.environ.get("SPP", "96")); RES = float(os.environ.get("RES", "1.0")); FSTOP = float(os.environ.get("FSTOP", "4.0"))
M = json.load(open(f"{EXP}/manifest.json")); os.makedirs(OUT, exist_ok=True); HERE = os.path.dirname(os.path.abspath(__file__))
W0, H0, BL = M["W"], M["H"], M["block"]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
K = float(os.environ.get("K", "10"))   # build at 10x (the micro chapters at 1e4x) so Cycles never works at a tiny scale
root = bpy.data.objects.new("root", None); sc.collection.objects.link(root)
root.rotation_euler = (math.pi / 2, 0, 0); root.scale = (K, K, K)   # three.js is y-up; blender z-up
if K > 10: root.location = (0, 0.0014 * K, 0)   # recentre on the key contact (three.js z=1.4 mm -> blender -y)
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

mats = {}; ghost_mats = []; fig_mats = []
def material(mm, is_fig, name):
    key = json.dumps(mm, sort_keys=True) + str(is_fig) + name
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
    if mm["map"] and mm["rough"] == 0.95 and mm["bumpScale"] == 3 and "Box" in name:   # runner pile: graphite and magenta bands across the runner, by world depth (three.js onBeforeCompile)
        bi = nt.nodes.new("ShaderNodeTexImage"); bi.image = bpy.data.images.load(os.path.join(HERE, "../../blender/bands.png")); bi.extension = "EXTEND"; bi.interpolation = "Linear"
        tco = nt.nodes.new("ShaderNodeTexCoord"); sp = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tco.outputs["Object"], sp.inputs[0])
        # object space here is three.js mesh space; world z_three = mesh z + offset, so use the world output instead
        geo = nt.nodes.new("ShaderNodeNewGeometry"); sp2 = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(geo.outputs["Position"], sp2.inputs[0])
        dv = nt.nodes.new("ShaderNodeMath"); dv.operation = "DIVIDE"; nt.links.new(sp2.outputs[1], dv.inputs[0]); dv.inputs[1].default_value = 0.42 * K
        cl = nt.nodes.new("ShaderNodeClamp"); nt.links.new(dv.outputs[0], cl.inputs[0])
        cv = nt.nodes.new("ShaderNodeCombineXYZ"); cv.inputs[0].default_value = 0.5; nt.links.new(cl.outputs[0], cv.inputs[1]); nt.links.new(cv.outputs[0], bi.inputs[0])
        mb = nt.nodes.new("ShaderNodeMix"); mb.data_type = "RGBA"; mb.blend_type = "MULTIPLY"; mb.inputs["Factor"].default_value = 1
        nt.links.new(mix.outputs["Result"], mb.inputs["A"]); nt.links.new(bi.outputs["Color"], mb.inputs["B"]); nt.links.new(mb.outputs["Result"], bs.inputs["Base Color"])
    if mm["side"] == 0 and "Plane" in name:   # three.js draws these walls one-sided: see through their backs
        out = nt.nodes["Material Output"]; tr = nt.nodes.new("ShaderNodeBsdfTransparent"); geo = nt.nodes.new("ShaderNodeNewGeometry"); mxs = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(geo.outputs["Backfacing"], mxs.inputs[0]); nt.links.new(bs.outputs[0], mxs.inputs[1]); nt.links.new(tr.outputs[0], mxs.inputs[2]); nt.links.new(mxs.outputs[0], out.inputs["Surface"])
    if abs(mm["color"][0] - 0.479) < 0.01 and mm["metal"] == 1:   # the coin: worn satin copper, picks up the window rather than mirroring the dark cabinet base
        bs.inputs["Metallic"].default_value = 0.95; bs.inputs["Base Color"].default_value = (0.78, 0.36, 0.17, 1)
        for l in list(nt.links):
            if l.to_socket == bs.inputs["Roughness"]: nt.links.remove(l)
        bs.inputs["Roughness"].default_value = 0.40
    if is_fig:   # modelling clay: soft subsurface, a waxy sheen, fine fingerprint-scale lumps on top of the pitted map
        bs.inputs["Subsurface Weight"].default_value = 0.12; bs.inputs["Subsurface Radius"].default_value = (0.25, 0.35, 0.9); bs.inputs["Subsurface Scale"].default_value = 0.004 * K * 0.15; fig_mats.append(bs)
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
    if "Plane" in name and mm["metal"] == 1 and mm["bumpMap"]:   # the key's micro grooves: satin, so the figure doesn't read as two
        for l in list(nt.links):
            if l.to_socket == bs.inputs["Roughness"]: nt.links.remove(l)
        bs.inputs["Roughness"].default_value = 0.6
    if mm["type"] == "MeshBasicMaterial":   # the ghost: flat, see-through by a per-frame factor
        out = nt.nodes["Material Output"]; em = nt.nodes.new("ShaderNodeEmission"); em.inputs["Color"].default_value = col; em.inputs["Strength"].default_value = 0.8
        tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mxs = nt.nodes.new("ShaderNodeMixShader"); mxs.name = "ghostmix"; mxs.inputs[0].default_value = 1 - mm["opacity"]
        nt.links.new(em.outputs[0], mxs.inputs[2]); nt.links.new(tr.outputs[0], mxs.inputs[1]); nt.links.new(mxs.outputs[0], out.inputs["Surface"]); ghost_mats.append(m)
    elif mm["transparent"] and mm["opacity"] < 1:
        bs.inputs["Alpha"].default_value = mm["opacity"]
    mats[key] = m; return m

objs = {}; drop_obj = None; drop_base = None
for x in M["meshes"]:
    P = rd(x["id"] + "_P", np.float32).reshape(-1, 3); I = rd(x["id"] + "_I", np.uint32)
    me = bpy.data.meshes.new(x["id"]); me.vertices.add(len(P)); me.vertices.foreach_set("co", P.ravel())
    nt = len(I) // 3; me.loops.add(len(I)); me.loops.foreach_set("vertex_index", I.astype(np.int32))
    me.polygons.add(nt); me.polygons.foreach_set("loop_start", np.arange(0, len(I), 3, dtype=np.int32)); me.polygons.foreach_set("loop_total", np.full(nt, 3, dtype=np.int32))
    me.update(calc_edges=True)
    if x["U"]:
        U = rd(x["id"] + "_U", np.float32).reshape(-1, 2); uvl = me.uv_layers.new(name="UVMap"); uvl.data.foreach_set("uv", U[I].ravel())
    me.polygons.foreach_set("use_smooth", np.ones(nt, dtype=bool))
    if x.get("drop"): drop_base = P.copy()
    if x["N"] and not x.get("drop"):
        N = rd(x["id"] + "_N", np.float32).reshape(-1, 3); me.normals_split_custom_set_from_vertices([tuple(v) for v in N])
    me.validate(clean_customdata=False)
    me.materials.append(material(x["mat"], x["fig"], x["name"]))
    o = bpy.data.objects.new(x["id"], me); sc.collection.objects.link(o); o.parent = root
    if not x["cast"]: o.visible_shadow = False; o["cast0"] = False
    objs[x["id"]] = o; o["diag"] = float(np.linalg.norm(P.max(0) - P.min(0))) if len(P) else 0.0
    if x.get("drop"): drop_obj = o

# camera
cd = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cd); sc.collection.objects.link(cam); cam.parent = root; sc.camera = cam
cd.clip_end = 50.0 * K; cd.sensor_fit = "VERTICAL"; cd.sensor_height = 24.0; cd.dof.use_dof = True; cd.dof.aperture_fstop = FSTOP; cd.dof.aperture_blades = 7; cd.dof.aperture_ratio = 1.0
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

# animation: keyed world matrices for everything that moves, for frames I0-1 .. I1 (one either side for motion blur)
def load_frames(a, z):
    F, cur = {}, {}
    for b in range(max(0, a) // BL, (z - 1) // BL + 1):
        p = f"{EXP}/frames/B{b:03d}.json"
        if not os.path.exists(p): continue
        for f in json.load(open(p)):
            if f["i"] % BL == 0: cur = {}
            cur.update(f["parts"]); f["parts"] = dict(cur); F[f["i"]] = f
    return F
want = sorted(set(ONLY)) if ONLY else list(range(I0, I1))
F = {}
for a, z in sorted({((i - 1) // BL * BL, (i + 1) // BL * BL + BL) for i in want}):
    if a not in F: F.update(load_frames(a, z))
need = {j for i in want for j in (i - 1, i, i + 1)}; rng = sorted(j for j in need if j in F)
def m4(e): return Matrix([[e[0], e[4], e[8], e[12]], [e[1], e[5], e[9], e[13]], [e[2], e[6], e[10], e[14]], [e[3], e[7], e[11], e[15]]])
moving = set()
for k in objs:
    ref = F[rng[0]]["parts"].get(k)
    if ref is None: continue
    if any(F[i]["parts"][k] != ref for i in rng): moving.add(k)
for k, o in objs.items():
    o.rotation_mode = "QUATERNION"; e, vis = F[rng[0]]["parts"][k]; loc, rot, scl = m4(e).decompose(); o.location, o.rotation_quaternion, o.scale = loc, rot, scl; o.hide_render = not vis
cam.rotation_mode = "QUATERNION"
for i in rng:
    n = i + 1; c = F[i]["cam"]
    cam.location = c["pos"]; q = c["quat"]; cam.rotation_quaternion = Quaternion((q[3], q[0], q[1], q[2]))
    cam.keyframe_insert("location", frame=n); cam.keyframe_insert("rotation_quaternion", frame=n)
    cd.angle_y = math.radians(c["fov"]); cd.keyframe_insert("lens", frame=n)
    cd.clip_start = max(1e-6, c["near"] * K * 0.5); cd.keyframe_insert("clip_start", frame=n)
    for k in moving:
        o = objs[k]; e, vis = F[i]["parts"][k]; loc, rot, scl = m4(e).decompose(); o.location = loc; o.rotation_quaternion = rot; o.scale = scl
        o.keyframe_insert("location", frame=n); o.keyframe_insert("rotation_quaternion", frame=n); o.keyframe_insert("scale", frame=n)
        o.hide_render = not vis; o.keyframe_insert("hide_render", frame=n)
for o in bpy.data.objects:
    ad = o.animation_data
    if ad and ad.action:
        for fc in getattr(ad.action, "fcurves", []):
            for kp in fc.keyframe_points: kp.interpolation = "LINEAR"
sc.frame_start, sc.frame_end = I0 + 1, I1
def focus(i):
    """Autofocus: the figure's chest when it is on screen, else whatever is under the frame centre."""
    f = F[i]; bpy.context.view_layer.update(); camw = cam.matrix_world.translation.copy()
    fm = f.get("figMid")
    figvis = any(v[1] for k2, v in f["parts"].items() if k2.startswith("fig"))
    if figvis and fm and fm[2] and 0 < fm[0] < W0 and 0 < fm[1] < H0:
        fp = Vector(f["figPos"]); fp.y += 1.1 * f["figScale"]; d = (root.matrix_world @ fp - camw).length
    else:
        dg = bpy.context.evaluated_depsgraph_get(); dirv = cam.matrix_world.to_quaternion() @ Vector((0, 0, -1))
        o0 = camw + dirv * cd.clip_start; hit = False
        for _ in range(12):   # step past objects hidden in this frame (ghost, hidden figure)
            hit, loc, nor, idx, ob, _m = sc.ray_cast(dg, o0, dirv)
            if not hit or not ob.hide_render: break
            o0 = loc + dirv * 1e-6
        d = (loc - camw).length if hit else 10.0
    cd.dof.focus_distance = d
    real = d / K; cd.dof.aperture_fstop = FSTOP * max(1.0, (0.05 / max(real, 1e-7)) ** 0.6)   # keep macro shots from going all blur
# render settings
sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.02
cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"; cy.max_bounces = int(os.environ.get("BOUNCES", "5")); cy.diffuse_bounces = 2; cy.glossy_bounces = 2; cy.transmission_bounces = 5
cy.caustics_reflective = False; cy.caustics_refractive = False; cy.blur_glossy = 1.0
sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = 0.5
sc.render.resolution_x, sc.render.resolution_y = int(W0 * RES), int(H0 * RES); sc.render.resolution_percentage = 100
sc.render.fps = 30; sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = float(os.environ.get("EXPO", "0.0"))
sc.render.use_persistent_data = True; sc.render.image_settings.file_format = "PNG"; sc.render.film_transparent = False
cy.film_exposure = 1.0
sc.render.threads_mode = "FIXED"; sc.render.threads = int(os.environ.get("THREADS", "4"))
if os.environ.get("DEVICE"):   # GPU render (e.g. DEVICE=OPTIX or CUDA on a rented card); same samples and settings as the CPU
    pr = bpy.context.preferences.addons["cycles"].preferences; pr.compute_device_type = os.environ["DEVICE"]; pr.get_devices()
    for d in pr.devices: d.use = d.type != "CPU"
    cy.device = "GPU"; sc.render.threads_mode = "AUTO"; cy.denoising_use_gpu = True; print("devices", [(d.name, d.type, d.use) for d in pr.devices], flush=True)
import time
def inside_objs():
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); cw = cam.matrix_world; o = cw.translation.copy(); q = cw.to_quaternion(); bad = set()
    for dv in [(0, 0, -1), (1, 0, -1), (-1, 0, -1), (0, 1, -1), (0, -1, -1), (0, 0, 1), (0, 1, 0), (0, -1, 0)]:
        d = (q @ Vector(dv)).normalized(); hit, loc, nor, idx, ob, _ = sc.ray_cast(dg, o + d * cd.clip_start, d)
        if hit and nor.dot(d) > 0 and not ob.hide_render: bad.add(ob)
    return bad
def per_frame(i):
    f = F[i]
    for o in objs.values(): o.visible_camera = True
    for spec in os.environ.get("HIDE", "").split(","):   # HIDE=s26:14493-14591 hides a mesh outright (no camera, no shadow) on those frames
        if ":" in spec:
            k, r = spec.split(":"); a, b = map(int, r.split("-"))
            if k in objs: objs[k].visible_shadow = objs[k].visible_camera = not (a <= i <= b)
    for o in inside_objs():   # safety net: an object the camera ended up inside is hidden from the camera for this frame
        if not o.name.startswith("fig"): o.visible_camera = False
    # micro chapters (shots 19-30): objects hundreds of times the figure's size (key, runner, chair...) cast no shadow, so the tiny
    # world keeps the window light it has in the approved previews instead of sitting in the key's real shade
    figH = f["figScale"] * 1.75; micro = 19 <= f["shot"] <= 33
    camd = float(np.linalg.norm(np.array(f["cam"]["pos"]) - np.array(f["figPos"]))); lim = 150 * max(figH, camd)
    for spec in os.environ.get("HOLDLIM", "").split(","):   # HOLDLIM=14493-14600: keep the shadow-cull size limit of the range's first frame (no shadows popping in mid pull-back)
        if "-" in spec:
            a, b = map(int, spec.split("-"))
            if a <= i <= b:
                f0 = F.get(a, f); micro = True
                lim = 150 * max(f0["figScale"] * 1.75, float(np.linalg.norm(np.array(f0["cam"]["pos"]) - np.array(f0["figPos"]))))
    for bs in fig_mats: bs.inputs["Subsurface Scale"].default_value = 0.004 * K * 0.15 * min(1.0, figH / 0.15)   # clay glow scales with the figure
    for k, o in objs.items():
        if k.startswith("fig") or not o.get("diag"): continue
        sz = o["diag"] * max(o.matrix_world.to_scale()) / K
        o.visible_shadow = not (micro and sz > lim) and o.get("cast0", True) and o.visible_camera
    for m in ghost_mats: m.node_tree.nodes["ghostmix"].inputs[0].default_value = f.get("ghostOp", 0.18)
    # the seam and ledge shots sit in the crumb's and the tile edge's shade: lift them to match the chapters around them
    sc.view_settings.exposure = float(os.environ.get("EXPO", "0.0")) + {14: 0.2, 15: 0.6, 16: 0.6, 17: 0.6, 18: 1.4}.get(f["shot"], 0.0)
    if drop_obj is not None:
        v = drop_base.copy(); d = f.get("dent")
        if d:
            loc, depth, r = np.array(d[:3], dtype=np.float32), d[3], d[4]; n = v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)
            k = np.exp(-((np.linalg.norm(v - loc, axis=1) / r) ** 2)); v = v - n * (depth * k)[:, None]
        drop_obj.data.vertices.foreach_set("co", v.astype(np.float32).ravel()); drop_obj.data.update()
if os.environ.get("PICK"):   # debug: name the meshes under a 5x3 grid of rays for each frame
    for i in want:
        sc.frame_set(i + 1); per_frame(i); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); cw = cam.matrix_world; o = cw.translation.copy(); q = cw.to_quaternion(); hits = []
        tx = math.tan(cd.angle_x / 2); ty = math.tan(cd.angle_y / 2)
        for yy in (0.5, 0, -0.5):
            for xx in (-0.8, -0.4, 0, 0.4, 0.8):
                d = (q @ Vector((xx * tx, yy * ty, -1))).normalized(); p0 = o + d * cd.clip_start; nm = "-"
                for _ in range(20):
                    hit, loc, nor, idx, ob, _m = sc.ray_cast(dg, p0, d)
                    if not hit: break
                    if ob.visible_camera and not ob.hide_render: nm = ob.name + ("<" if nor.dot(d) > 0 else ""); break
                    p0 = loc + d * 1e-7
                hits.append(nm)
        print("pick", i, " ".join(hits), flush=True)
    sys.exit(0)
if os.environ.get("CHECK"):   # report frames whose camera sits inside a mesh (first hit is a back face) instead of rendering
    for i in want:
        sc.frame_set(i + 1); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); cw = cam.matrix_world; o = cw.translation.copy(); q = cw.to_quaternion(); bad = []
        for dv in [(0, 0, -1), (1, 0, -1), (-1, 0, -1), (0, 1, -1), (0, -1, -1), (0, 0, 1), (0, 1, 0), (0, -1, 0)]:
            d = (q @ Vector(dv)).normalized(); hit, loc, nor, idx, ob, _ = sc.ray_cast(dg, o + d * cd.clip_start, d)
            if hit and nor.dot(d) > 0: bad.append(ob.name)
        print("check", i, F[i]["shot"], len(bad), ",".join(sorted(set(bad))), flush=True)
    sys.exit(0)
OLDF = {}
if os.environ.get("BORDER_OLD"):   # patch render: only the box around the new figure and the old one (same camera), for compositing into the finished frame
    from bpy_extras.object_utils import world_to_camera_view
    for b in sorted({j // BL for j in want}):
        for fr in json.load(open(f"{os.environ['BORDER_OLD']}/frames/B{b:03d}.json")): OLDF[fr["i"]] = fr
def set_border(i):
    bpy.context.view_layer.update(); xs, ys = [], []
    for k, o in objs.items():
        if not k.startswith("fig") or o.hide_render: continue
        for c in o.bound_box:
            v = world_to_camera_view(sc, cam, o.matrix_world @ Vector(c))
            if v.z > 0: xs.append(v.x); ys.append(v.y)
    f = OLDF[i]
    for key in ("figTop", "figMid", "figFoot"):
        x, y = f[key][0] / W0, 1 - f[key][1] / H0; xs.append(x); ys.append(y)
    h = max(ys) - min(ys); pad = max(0.03, 0.4 * h)
    sc.render.use_border = True; sc.render.use_crop_to_border = False
    sc.render.border_min_x, sc.render.border_max_x = max(0, min(xs) - pad), min(1, max(xs) + pad)
    sc.render.border_min_y, sc.render.border_max_y = max(0, min(ys) - pad), min(1, max(ys) + pad)
    print("border", i, [round(v, 3) for v in (sc.render.border_min_x, sc.render.border_min_y, sc.render.border_max_x, sc.render.border_max_y)], flush=True)
for i in want:
    if i >= 16200: continue   # the end card (540 s on) is drawn in the finish, not rendered
    p = f"{OUT}/{i:05d}.png"
    if os.path.exists(p) and os.path.getsize(p) > 0: continue
    cut = any(j in F and F[j]["shot"] != F[i]["shot"] for j in (i - 1, i + 1))   # no motion blur across a cut (it smeared the frame either side)
    sc.render.use_motion_blur = not cut
    t = time.time(); sc.frame_set(i + 1); per_frame(i); focus(i)
    if os.environ.get("BORDER_OLD"): set_border(i)
    sc.render.filepath = p; bpy.ops.render.render(write_still=True); print("frame", i, round(time.time() - t, 1), "s", flush=True)
