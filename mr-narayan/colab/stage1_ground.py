#!/usr/bin/env python3
"""
Mr. Narayan Residence — STAGE 1: Ground Floor (+0'-0")
Detailed CAD-accurate Blender 4.2+ Cycles Build + 5 Verification Renders

Source: MR.NARAYAN PRESENTATION LAYOUT.pdf (Page 1 — Ground Floor)
  Plot: 29'-4" (X) × 51'-8" (Y) | 1 ft = 0.3048 m | 1 in = 0.0254 m
  North (+Y) = MAIN ROAD FRONTAGE (Otta 23'-7"×5'-7" + Shop-1 & Shop-2 11'-0"×16'-10" each)
  South (-Y) = BACK RESIDENTIAL LANE (Entry Gate + Parking 22'-10"×21'-11" + Lift/Stairs)
  West  (-X) = 4'-7½" Landscaped Setback Strip
  East  (+X) = Lift (5'-0"×4'-6") + Foyer (5'-0"×4'-9") + C.Toilet (5'-0"×5'-0") + Stair UP 1..12

Saves:
  /content/stage1_out/stage1_ground.blend   (checkpoint loaded by Stage 2)
  /content/stage1_out/s1_iso_cutaway.jpg
  /content/stage1_out/s1_main_road_hero.jpg
  /content/stage1_out/s1_back_lane_entry.jpg
  /content/stage1_out/s1_interior_shop1.jpg
  /content/stage1_out/s1_interior_parking_foyer.jpg
"""

import argparse
import math
import os
import random
import sys

import bpy
from mathutils import Vector

FT = 0.3048
IN = 0.0254

EXT_WALL = 9.0 * IN    # 9" brick/RCC exterior wall (0.2286 m)
INT_WALL = 4.5 * IN    # 4.5" interior partition (0.1143 m)
CLEAR_H = 10.0 * FT    # 10'-0" clear Ground Floor height
SLAB_T = 6.0 * IN      # 6" slab thickness


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--out", default="./stage1_out")
    p.add_argument("--samples", type=int, default=64)
    p.add_argument("--width", type=int, default=1600)
    p.add_argument("--height", type=int, default=900)
    return p.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_cycles(samples=64, w=1600, h=900):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.025
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    sc.cycles.max_bounces = 8
    sc.cycles.diffuse_bounces = 4
    sc.cycles.glossy_bounces = 4
    sc.cycles.transmission_bounces = 6

    prefs = bpy.context.preferences.addons["cycles"].preferences
    gpu_ok = False
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == backend]
            if gpus:
                for d in prefs.devices:
                    d.use = d.type == backend
                sc.cycles.device = "GPU"
                gpu_ok = True
                print(f"[Cycles] GPU enabled: {backend} ({len(gpus)} device(s))")
                break
        except Exception:
            continue
    if not gpu_ok:
        sc.cycles.device = "CPU"
        print("[Cycles] No GPU found — using CPU")

    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "JPEG"
    sc.render.image_settings.quality = 94
    vt_items = [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items]
    sc.view_settings.view_transform = "AgX" if "AgX" in vt_items else "Filmic"
    sc.view_settings.exposure = -0.75


def setup_blue_hour_world():
    w = bpy.data.worlds.new("BlueHourWorld")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    rmp = nt.nodes.new("ShaderNodeValToRGB")
    rmp.color_ramp.elements[0].position = 0.0
    rmp.color_ramp.elements[0].color = (0.045, 0.06, 0.095, 1.0)
    mid = rmp.color_ramp.elements.new(0.16)
    mid.color = (0.14, 0.17, 0.27, 1.0)
    rmp.color_ramp.elements[1].position = 0.58
    rmp.color_ramp.elements[1].color = (0.014, 0.024, 0.058, 1.0)
    bg.inputs["Strength"].default_value = 0.45
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], rmp.inputs["Fac"])
    nt.links.new(rmp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def make_mat(name, base, rough=0.55, metal=0.0, coat=0.0, ior=1.45,
             emission=None, em_str=0.0, wood=False, tile=0.0, bump=0.0, bump_str=0.05, glass=False):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["IOR"].default_value = ior
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.5

    if glass:
        # 3d-seowool dual-pane Fresnel architectural glass
        out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        transp = nt.nodes.new("ShaderNodeBsdfTransparent")
        transp.inputs["Color"].default_value = (0.90, 0.95, 0.98, 1.0)
        gloss = nt.nodes.new("ShaderNodeBsdfGlossy")
        gloss.inputs["Color"].default_value = (0.95, 0.98, 1.0, 1.0)
        gloss.inputs["Roughness"].default_value = 0.025
        lw = nt.nodes.new("ShaderNodeLayerWeight")
        lw.inputs["Blend"].default_value = 0.22
        mix = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(lw.outputs["Fresnel"], mix.inputs["Fac"])
        nt.links.new(transp.outputs["BSDF"], mix.inputs[1])
        nt.links.new(gloss.outputs["BSDF"], mix.inputs[2])
        nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
        return mat

    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_str

    if wood:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1.5, 11.5, 1.0)
        ns = nt.nodes.new("ShaderNodeTexNoise")
        ns.inputs["Scale"].default_value = 4.6
        ns.inputs["Detail"].default_value = 7.0
        rmp = nt.nodes.new("ShaderNodeValToRGB")
        rmp.color_ramp.elements[0].color = (base[0] * 0.70, base[1] * 0.66, base[2] * 0.60, 1.0)
        rmp.color_ramp.elements[1].color = (min(1, base[0] * 1.14), min(1, base[1] * 1.10), min(1, base[2] * 1.04), 1.0)
        bp = nt.nodes.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = 0.07
        nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], ns.inputs["Vector"])
        nt.links.new(ns.outputs["Fac"], rmp.inputs["Fac"])
        nt.links.new(rmp.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(ns.outputs["Fac"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], bsdf.inputs["Normal"])
    elif tile > 0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        br = nt.nodes.new("ShaderNodeTexBrick")
        br.offset = 0.0
        br.inputs["Scale"].default_value = tile
        br.inputs["Mortar Size"].default_value = 0.022
        br.inputs["Color1"].default_value = (*base, 1.0)
        br.inputs["Color2"].default_value = (base[0] * 0.90, base[1] * 0.90, base[2] * 0.91, 1.0)
        br.inputs["Mortar"].default_value = (base[0] * 0.44, base[1] * 0.44, base[2] * 0.46, 1.0)
        bp = nt.nodes.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = 0.08
        nt.links.new(tc.outputs["Object"], br.inputs["Vector"])
        nt.links.new(br.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(br.outputs["Fac"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], bsdf.inputs["Normal"])
    elif bump > 0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        ns = nt.nodes.new("ShaderNodeTexNoise")
        ns.inputs["Scale"].default_value = bump
        ns.inputs["Detail"].default_value = 6.0
        bp = nt.nodes.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = bump_str
        nt.links.new(tc.outputs["Object"], ns.inputs["Vector"])
        nt.links.new(ns.outputs["Fac"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def get_mats():
    return {
        "plaster": make_mat("ExtPlaster", (0.86, 0.82, 0.76), rough=0.80, bump=24.0, bump_str=0.05),
        "travertine": make_mat("NaturalTravertine", (0.70, 0.65, 0.58), rough=0.68, tile=1.6),
        "coping": make_mat("StoneCoping", (0.78, 0.74, 0.67), rough=0.62, bump=16.0),
        "oak": make_mat("WhiteOak", (0.58, 0.44, 0.30), rough=0.34, coat=0.18, wood=True),
        "walnut": make_mat("Walnut", (0.27, 0.17, 0.10), rough=0.32, coat=0.22, wood=True),
        "basalt": make_mat("BasaltPaver", (0.14, 0.15, 0.17), rough=0.58, tile=1.8),
        "terrazzo": make_mat("ShopTerrazzo", (0.76, 0.72, 0.66), rough=0.24, coat=0.35, tile=2.0),
        "wet_tile": make_mat("WetTile", (0.72, 0.68, 0.62), rough=0.28, coat=0.25, tile=2.8),
        "quartz": make_mat("Quartz", (0.91, 0.89, 0.84), rough=0.16, coat=0.45),
        "bronze": make_mat("DarkBronze", (0.075, 0.08, 0.09), rough=0.28, metal=0.88),
        "steel": make_mat("BrushedSteel", (0.74, 0.75, 0.77), rough=0.24, metal=0.96),
        "brass": make_mat("BrushedBrass", (0.78, 0.60, 0.35), rough=0.24, metal=0.94),
        "ceramic": make_mat("Porcelain", (0.94, 0.93, 0.91), rough=0.12, coat=0.5),
        "glass": make_mat("ArchGlass", (0.82, 0.90, 0.94), rough=0.02, ior=1.52, glass=True),
        "led_warm": make_mat("LED2700K", (1.0, 0.84, 0.60), emission=(1.0, 0.76, 0.44), em_str=12.0),
        "stripe": make_mat("BayStripe", (0.84, 0.80, 0.70), rough=0.72),
        "grass": make_mat("CourtyardGrass", (0.16, 0.26, 0.12), rough=0.86, bump=45.0),
        "leaf": make_mat("OliveLeaf", (0.18, 0.29, 0.14), rough=0.66),
        "leaf_hi": make_mat("OliveLeafHi", (0.28, 0.42, 0.18), rough=0.60),
        "asphalt": make_mat("WetAsphalt", (0.04, 0.045, 0.055), rough=0.24, bump=38.0, bump_str=0.07),
        "car_dark": make_mat("CarObsidian", (0.045, 0.052, 0.068), rough=0.12, metal=0.78, coat=1.0),
        "car_silver": make_mat("CarSilver", (0.64, 0.67, 0.71), rough=0.14, metal=0.86, coat=0.95),
        "oled": make_mat("CarGlass", (0.025, 0.03, 0.04), rough=0.06, coat=0.9),
        "mirror": make_mat("Mirror", (0.92, 0.93, 0.94), rough=0.01, metal=1.0),
    }


def make_coll(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def box(name, size_m, loc_m, mat, bevel_m=0.0, rot=(0, 0, 0), coll=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc_m, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size_m
    bpy.ops.object.transform_apply(scale=True)
    if bevel_m > 0:
        m = o.modifiers.new("Bevel", "BEVEL")
        m.width = bevel_m
        m.segments = 2
    o.data.materials.append(mat)
    if coll:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        coll.objects.link(o)
    return o


def box_ft(name, size_ft, loc_ft, mat, bevel_in=0.0, rot=(0, 0, 0), coll=None):
    return box(name, tuple(v * FT for v in size_ft), tuple(v * FT for v in loc_ft), mat, bevel_in * IN, rot, coll)


def wall_ft(x1, y1, x2, y2, z0=0.0, h_ft=10.0, thick_m=EXT_WALL, mat=None, cap_mat=None, coll=None):
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    if ln < 0.05:
        return
    ang = math.atan2(dy, dx)
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    box("Wall", (ln * FT, thick_m, h_ft * FT), (cx * FT, cy * FT, (z0 + h_ft / 2) * FT), mat, bevel_m=0.008, rot=(0, 0, ang), coll=coll)
    if cap_mat:
        box("WallCap", (ln * FT + 0.015, thick_m + 0.02, 0.03), (cx * FT, cy * FT, (z0 + h_ft) * FT), cap_mat, rot=(0, 0, ang), coll=coll)


def wall_door_ft(x1, y1, x2, y2, z0=0.0, door_pos=0.5, door_w=3.3, door_h=7.2,
                 h_ft=10.0, thick_m=INT_WALL, mat=None, frame_mat=None, leaf_mat=None, open_ang=0.55, coll=None):
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    ux, uy = dx / ln, dy / ln
    ang = math.atan2(dy, dx)
    d0 = max(0.05, ln * door_pos - door_w / 2)
    d1 = min(ln - 0.05, ln * door_pos + door_w / 2)
    wall_ft(x1, y1, x1 + ux * d0, y1 + uy * d0, z0, h_ft, thick_m, mat, coll=coll)
    wall_ft(x1 + ux * d1, y1 + uy * d1, x2, y2, z0, h_ft, thick_m, mat, coll=coll)
    hx, hy = x1 + ux * ((d0 + d1) / 2), y1 + uy * ((d0 + d1) / 2)
    if h_ft - door_h > 0.1:
        box("DoorHeader", ((d1 - d0) * FT, thick_m, (h_ft - door_h) * FT),
            (hx * FT, hy * FT, (z0 + door_h + (h_ft - door_h) / 2) * FT), mat, rot=(0, 0, ang), coll=coll)
    if frame_mat:
        for px, py in ((x1 + ux * d0, y1 + uy * d0), (x1 + ux * d1, y1 + uy * d1)):
            box("Jamb", (0.055, thick_m + 0.03, door_h * FT), (px * FT, py * FT, (z0 + door_h / 2) * FT), frame_mat, rot=(0, 0, ang), coll=coll)
    if leaf_mat and open_ang != 0.0:
        pivot = Vector(((x1 + ux * d0) * FT, (y1 + uy * d0) * FT, z0 * FT))
        la = ang + open_ang
        lw = (door_w - 0.15) * FT
        cx = pivot.x + math.cos(la) * lw / 2
        cy = pivot.y + math.sin(la) * lw / 2
        box("DoorLeaf", (lw, 0.045, (door_h - 0.06) * FT), (cx, cy, (z0 + door_h / 2) * FT), leaf_mat, bevel_m=0.006, rot=(0, 0, la), coll=coll)


def storefront_ft(x1, y1, x2, y2, z0=0.0, h_ft=8.8, mats=None, coll=None):
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    ang = math.atan2(dy, dx)
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    box("GlassFront", (ln * FT, 0.02, h_ft * FT), (cx * FT, cy * FT, (z0 + h_ft / 2) * FT), mats["glass"], rot=(0, 0, ang), coll=coll)
    box("BaseTrack", (ln * FT, 0.12, 0.08), (cx * FT, cy * FT, z0 * FT + 0.04), mats["bronze"], rot=(0, 0, ang), coll=coll)
    box("TopTrack", (ln * FT, 0.14, 0.10), (cx * FT, cy * FT, (z0 + h_ft) * FT), mats["bronze"], rot=(0, 0, ang), coll=coll)
    panels = 3
    for i in range(panels + 1):
        t = i / panels
        box("Mullion", (0.05, 0.11, h_ft * FT), ((x1 + dx * t) * FT, (y1 + dy * t) * FT, (z0 + h_ft / 2) * FT), mats["bronze"], rot=(0, 0, ang), coll=coll)
    # Brushed brass vertical pull handles on center entry leaf
    hx, hy = cx - 0.15, cy + 0.08
    box("Handle", (0.03, 0.06, 0.95), (hx * FT, hy * FT, (z0 + 3.6) * FT), mats["brass"], bevel_m=0.005, coll=coll)
    # Half-raised corrugated rolling steel shutter box + slats
    for sy in (7.6, 8.05, 8.5, 8.95, 9.4):
        box("ShutterSlat", (ln * FT + 0.08, 0.09, 0.10), (cx * FT, (cy + 0.25) * FT, (z0 + sy) * FT), mats["bronze"], bevel_m=0.01, rot=(0, 0, ang), coll=coll)
    # Recessed warm soffit LED bar above storefront
    box("SoffitLED", (ln * FT - 0.3, 0.06, 0.025), (cx * FT, (cy + 0.6) * FT, (z0 + 9.75) * FT), mats["led_warm"], coll=coll)


def add_light(kind, loc_ft, energy, color=(1.0, 0.85, 0.64), size_ft=3.0, rot=(0, 0, 0), coll=None):
    ld = bpy.data.lights.new(kind, type=kind)
    ld.energy = energy
    ld.color = color
    if kind == "AREA":
        ld.size = size_ft * FT
    elif kind == "POINT":
        ld.shadow_soft_size = size_ft * FT
    o = bpy.data.objects.new(ld.name, ld)
    o.location = Vector(loc_ft) * FT
    o.rotation_euler = rot
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def add_tree_ft(cx, cy, z0=0.0, scale=1.0, seed=1, mats=None, coll=None):
    rng = random.Random(seed)
    box_ft("Planter", (1.6 * scale, 1.6 * scale, 1.25 * scale), (cx, cy, z0 + 0.62 * scale), mats["travertine"], bevel_in=0.6, coll=coll)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.11 * scale * FT, depth=3.2 * scale * FT, location=(cx * FT, cy * FT, (z0 + 2.1 * scale) * FT))
    tr = bpy.context.active_object
    tr.data.materials.append(mats["walnut"])
    if coll:
        for c in list(tr.users_collection):
            c.objects.unlink(tr)
        coll.objects.link(tr)
    for i in range(44):
        a = i * 2.39996 + rng.uniform(-0.2, 0.2)
        r = rng.uniform(0.15, 1.35) * scale
        lz = z0 + rng.uniform(2.5, 4.6) * scale
        box_ft("Leaf", (rng.uniform(0.38, 0.58) * scale, rng.uniform(0.20, 0.30) * scale, 0.04 * scale),
               (cx + math.cos(a) * r, cy + math.sin(a) * r, lz),
               mats["leaf"] if rng.random() > 0.38 else mats["leaf_hi"],
               rot=(rng.uniform(-0.55, 0.55), rng.uniform(-0.45, 0.45), a), coll=coll)


def add_sedan_ft(cx, cy, z0, body_mat, mats, coll=None):
    # Sleek multi-tier sculpted sedan (bumper/chassis, hood, sloped cabin, dark glazing, mirrors, 4 spoke wheels, LED bars)
    box_ft("Chassis", (5.8, 13.8, 1.15), (cx, cy, z0 + 1.18), body_mat, bevel_in=3.8, coll=coll)
    box_ft("HoodTrim", (5.5, 4.2, 0.55), (cx, cy + 4.3, z0 + 1.72), body_mat, bevel_in=2.8, coll=coll)
    box_ft("Cabin", (4.8, 6.4, 1.42), (cx, cy - 0.35, z0 + 2.38), body_mat, bevel_in=4.5, coll=coll)
    box_ft("Windshield", (4.5, 5.9, 0.92), (cx, cy - 0.35, z0 + 2.36), mats["oled"], bevel_in=2.5, coll=coll)
    for sx in (-2.75, 2.75):
        box_ft("Mirror", (0.55, 0.32, 0.25), (cx + sx, cy + 1.8, z0 + 2.15), body_mat, bevel_in=0.6, coll=coll)
        for sy in (-4.1, 4.1):
            bpy.ops.mesh.primitive_cylinder_add(radius=0.98 * FT, depth=0.58 * FT, location=((cx + sx) * FT, (cy + sy) * FT, (z0 + 0.98) * FT), rotation=(0, math.pi / 2, 0))
            tire = bpy.context.active_object
            tire.data.materials.append(mats["bronze"])
            bpy.ops.mesh.primitive_cylinder_add(radius=0.62 * FT, depth=0.62 * FT, location=((cx + sx) * FT, (cy + sy) * FT, (z0 + 0.98) * FT), rotation=(0, math.pi / 2, 0))
            rim = bpy.context.active_object
            rim.data.materials.append(mats["steel"])
            for o in (tire, rim):
                if coll:
                    for c in list(o.users_collection):
                        c.objects.unlink(o)
                    coll.objects.link(o)
    for sx in (-1.9, 1.9):
        box_ft("HeadLED", (1.25, 0.12, 0.16), (cx + sx, cy + 6.9, z0 + 1.42), mats["led_warm"], coll=coll)


def build_stage1_ground(mats):
    env = make_coll("00_Site_Context")
    c0 = make_coll("01_Ground_Floor")

    # Road / Sidewalk Context (North Main Road + South Back Lane)
    box_ft("MainRoad", (140, 48, 0.5), (0, 50.0, -0.55), mats["asphalt"], coll=env)
    box_ft("BackLane", (140, 40, 0.5), (0, -46.0, -0.55), mats["asphalt"], coll=env)
    box_ft("CurbN", (140, 0.6, 0.35), (0, 26.2, -0.15), mats["coping"], coll=env)
    box_ft("CurbS", (140, 0.6, 0.35), (0, -26.2, -0.15), mats["coping"], coll=env)

    # Exact Plot Slab: 29'-4" (X: -14.67..+14.67) × 51'-8" (Y: -25.83..+25.83)
    box_ft("PlotSlab", (29.33, 51.67, 0.5), (0, 0, -0.25), mats["travertine"], coll=c0)

    # West 4'-7½" Landscaped Setback Strip (-14.67 .. -10.04)
    box_ft("WestGarden", (4.62, 51.67, 0.14), (-12.35, 0, 0.07), mats["grass"], coll=c0)
    for i, y in enumerate((-21, -13, -5, 3, 11, 19)):
        box_ft("StepStone", (2.2, 1.4, 0.18), (-12.3, y + 3.2, 0.12), mats["coping"], bevel_in=0.4, coll=c0)
        add_tree_ft(-12.3, y, 0.14, 0.85, seed=10 + i, mats=mats, coll=c0)
        add_light("POINT", (-12.3, y + 0.8, 0.9), 42, (1.0, 0.78, 0.48), size_ft=0.5, coll=c0)
    wall_ft(-14.67, -25.83, -14.67, 25.83, 0.0, 5.2, INT_WALL, mats["travertine"], mats["coping"], coll=c0)

    # Main Road Otta Plinth (23'-7" × 5'-7" at North +Y) + 2 Entry Steps
    box_ft("OttaPlinth", (24.7, 5.6, 0.8), (2.3, 23.0, 0.4), mats["terrazzo"], bevel_in=0.5, coll=c0)
    box_ft("OttaStep", (24.7, 1.2, 0.4), (2.3, 26.2, 0.2), mats["coping"], bevel_in=0.4, coll=c0)
    for bx in (-8.5, 1.9, 13.0):
        box_ft("OttaBollard", (0.45, 0.45, 2.2), (bx, 25.4, 1.5), mats["bronze"], bevel_in=0.4, coll=c0)
        box_ft("BollardGlow", (0.38, 0.38, 0.22), (bx, 25.4, 2.4), mats["led_warm"], coll=c0)

    # Twin Commercial Bays: Shop-1 & Shop-2 (11'-0" × 16'-10" each)
    box_ft("ShopFloor", (24.4, 16.8, 0.12), (2.2, 11.8, 0.46), mats["terrazzo"], coll=c0)
    wall_ft(-10.0, 20.2, -10.0, -25.8, 0.0, 10.0, EXT_WALL, mats["plaster"], mats["coping"], coll=c0)
    wall_ft(14.4, 20.2, 14.4, -25.8, 0.0, 10.0, EXT_WALL, mats["plaster"], mats["coping"], coll=c0)
    wall_ft(1.9, 20.2, 1.9, 3.4, 0.4, 9.6, INT_WALL, mats["plaster"], mats["coping"], coll=c0)
    # Rear double-door openings from Shop-1 & Shop-2 straight into Parking Bay
    wall_door_ft(-10.0, 3.4, 1.9, 3.4, 0.4, 0.5, 3.6, 7.6, 9.6, EXT_WALL, mats["plaster"], mats["walnut"], mats["oak"], 0.6, coll=c0)
    wall_door_ft(1.9, 3.4, 9.1, 3.4, 0.4, 0.5, 3.4, 7.6, 9.6, EXT_WALL, mats["plaster"], mats["walnut"], mats["oak"], -0.5, coll=c0)
    # Storefront glazing + rolling shutters + fascia beam
    storefront_ft(-9.5, 20.2, 1.4, 20.2, 0.4, 8.8, mats, c0)
    storefront_ft(2.4, 20.2, 13.9, 20.2, 0.4, 8.8, mats, c0)
    box_ft("ShopFascia", (25.2, 1.8, 1.1), (2.2, 20.5, 9.8), mats["travertine"], bevel_in=0.6, coll=c0)

    # Furnished Shop-1 & Shop-2 interiors (counters, walnut display shelves, LED track glow)
    for sx in (-4.0, 8.1):
        box_ft("ReceptionBase", (5.2, 1.85, 2.95), (sx, 11.4, 1.98), mats["walnut"], bevel_in=0.6, coll=c0)
        box_ft("ReceptionTop", (5.35, 2.0, 0.16), (sx, 11.4, 3.52), mats["quartz"], bevel_in=0.4, coll=c0)
        # Back-wall fluted shelving + recessed warm LED shelves
        box_ft("DisplayBack", (0.7, 10.6, 8.4), (sx + (-5.1 if sx < 0 else 5.1), 12.2, 4.7), mats["walnut"], coll=c0)
        for sz in (2.8, 4.8, 6.8):
            box_ft("ShelfLED", (0.45, 9.6, 0.08), (sx + (-4.7 if sx < 0 else 4.7), 12.2, sz), mats["led_warm"], coll=c0)
        add_light("AREA", (sx, 12.6, 9.2), 210, (1.0, 0.85, 0.62), size_ft=5.2, coll=c0)

    # Parking Bay (22'-10" × 21'-11") — South Back Lane Entry
    box_ft("ParkingFloor", (19.1, 29.2, 0.12), (-0.45, -11.2, 0.06), mats["basalt"], coll=c0)
    for x in (-7.4, -0.8, 5.8):
        box_ft("BayLine", (0.22, 16.0, 0.02), (x, -10.5, 0.13), mats["stripe"], coll=c0)
    add_sedan_ft(-4.1, -10.2, 0.12, mats["car_dark"], mats, c0)
    add_sedan_ft(2.5, -10.2, 0.12, mats["car_silver"], mats, c0)
    # Back-Lane Motorized Horizontal Slatted Gate (half-open revealing warm garage)
    for gy in (7.4, 8.0, 8.6, 9.2, 9.8):
        box_ft("GateSlat", (18.6, 0.28, 0.26), (-0.5, -25.6, gy), mats["bronze"], bevel_in=0.4, coll=c0)
    box_ft("GateSoffitLED", (17.0, 0.20, 0.08), (-0.5, -24.5, 9.9), mats["led_warm"], coll=c0)
    add_light("AREA", (-0.8, -10.5, 9.4), 145, (1.0, 0.82, 0.58), size_ft=6.8, coll=c0)
    # South gate stone piers with warm uplights
    for px in (-10.0, 9.0):
        box_ft("GatePier", (1.2, 1.2, 7.6), (px, -25.6, 3.8), mats["travertine"], bevel_in=0.5, coll=c0)
        add_light("POINT", (px, -26.5, 0.8), 65, (1.0, 0.76, 0.45), size_ft=0.5, coll=c0)

    # East Residential Core: Lift (5'-0"×4'-6") + Foyer (5'-0"×4'-9") + C.Toilet (5'-0"×5'-0") + Stair UP 1..12
    box_ft("CoreFloor", (5.3, 29.2, 0.16), (11.75, -11.2, 0.18), mats["wet_tile"], coll=c0)
    wall_door_ft(9.1, 3.4, 9.1, -12.0, 0.0, 0.54, 3.5, 7.6, 10.0, INT_WALL, mats["plaster"], mats["walnut"], mats["oak"], 0.45, coll=c0)
    wall_ft(9.1, -1.6, 14.4, -1.6, 0.0, 10.0, INT_WALL, mats["plaster"], mats["coping"], coll=c0)
    wall_ft(9.1, -6.6, 14.4, -6.6, 0.0, 10.0, INT_WALL, mats["plaster"], mats["coping"], coll=c0)
    wall_ft(9.1, -12.0, 14.4, -12.0, 0.0, 10.0, INT_WALL, mats["plaster"], mats["coping"], coll=c0)
    # Elevator Portal & Brushed Steel Sliding Doors
    box_ft("LiftFrame", (4.7, 0.35, 8.2), (11.75, -1.35, 4.1), mats["bronze"], bevel_in=0.3, coll=c0)
    box_ft("LiftDoorL", (1.95, 0.12, 7.2), (10.75, -1.25, 3.6), mats["steel"], bevel_in=0.2, coll=c0)
    box_ft("LiftDoorR", (1.95, 0.12, 7.2), (12.75, -1.25, 3.6), mats["steel"], bevel_in=0.2, coll=c0)
    # Foyer console + mirror + warm sconce
    box_ft("FoyerConsole", (1.3, 3.2, 2.7), (13.6, -4.1, 1.55), mats["walnut"], bevel_in=0.4, coll=c0)
    box_ft("FoyerMirror", (0.12, 2.4, 3.6), (14.1, -4.1, 5.2), mats["mirror"], coll=c0)
    add_light("POINT", (11.75, -4.1, 8.4), 140, (1.0, 0.80, 0.54), size_ft=1.2, coll=c0)
    # C.Toilet sanitaryware
    box_ft("WC", (1.4, 2.1, 1.5), (12.8, -9.8, 0.9), mats["ceramic"], bevel_in=2.0, coll=c0)
    box_ft("Vanity", (2.2, 1.4, 0.65), (13.0, -7.6, 2.8), mats["quartz"], bevel_in=0.5, coll=c0)
    # Dog-leg Staircase UP 1..12 with slim bronze handrail
    for i in range(12):
        t = i / 12.0
        sy = -24.2 + t * 11.4
        sz = 0.25 + t * 6.8
        box_ft("StairTread", (4.8, 1.05, 0.28), (11.75, sy, sz), mats["oak"], bevel_in=0.3, coll=c0)
    box_ft("StairRail", (0.12, 12.2, 0.16), (9.45, -18.5, 4.9), mats["bronze"], rot=(math.radians(30), 0, 0), coll=c0)


def render_cam(name, pos_ft, target_ft, out_path, lens=32, shift_y=0.0):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.shift_y = shift_y
    cd.clip_start = 0.08
    cd.clip_end = 400.0
    cam = bpy.data.objects.new(name, cd)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = Vector(pos_ft) * FT
    d = (Vector(target_ft) - Vector(pos_ft)) * FT
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    bpy.context.scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[Saved] {out_path}")
    bpy.data.objects.remove(cam, do_unlink=True)


def main():
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    clear_scene()
    setup_cycles(args.samples, args.width, args.height)
    setup_blue_hour_world()
    mats = get_mats()
    build_stage1_ground(mats)

    # Save editable Stage 1 checkpoint (Stage 2 will load & stack R+1 directly on top)
    blend_path = os.path.join(args.out, "stage1_ground.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[Checkpoint] {blend_path}")

    # 5 Verification Views following 3d-seowool camera-presets.md
    render_cam("IsoCutaway", (-56, -54, 58), (1.0, 0.0, 2.0), os.path.join(args.out, "s1_iso_cutaway.jpg"), lens=45)
    render_cam("MainRoadHero", (-16, 56, 6.2), (1.5, 18.0, 5.4), os.path.join(args.out, "s1_main_road_hero.jpg"), lens=32, shift_y=0.05)
    render_cam("BackLaneEntry", (-14, -52, 6.0), (1.0, -14.0, 5.2), os.path.join(args.out, "s1_back_lane_entry.jpg"), lens=32, shift_y=0.05)
    render_cam("InteriorShop1", (-4.2, 6.2, 5.4), (-4.0, 24.0, 5.0), os.path.join(args.out, "s1_interior_shop1.jpg"), lens=21)
    render_cam("InteriorParkingFoyer", (-3.5, -22.5, 5.4), (10.5, -5.0, 4.8), os.path.join(args.out, "s1_interior_parking_foyer.jpg"), lens=21)


if __name__ == "__main__":
    main()
