#!/usr/bin/env python3
"""
Mr. Narayan Residence — Complete Stacked 5-Level Blender 4.2+ Model
+ Cinematic Walkthrough Videos + 360° Room Spin Videos + Cycles Keyframe Stills

Exact CAD fidelity from: MR.NARAYAN PRESENTATION LAYOUT.pdf
  Plot: 29'-4" × 51'-8" | Adajan, Surat | JD Design · Sushil Patel
  North (+Y) = MAIN ROAD FRONTAGE (Otta Plinth + Shop-1 & Shop-2 rolling shutters)
  South (-Y) = BACK RESIDENTIAL LANE ENTRY (Parking Gate + Foyer + Lift/Stairs)
  West  (-X) = 4'-7½"–5'-0" Landscaped Setback Strip
  East  (+X) = Aligned Lift (5'-0" × 4'-6") + Dog-leg & Spiral Staircase Core

Run on Google Colab T4 GPU:
  xvfb-run -a blender --background --python mr_narayan_full_walkthrough.py -- \
    --out /content/walkthrough_out --engine CYCLES --samples 24 --fps 24 --res 1280x720

Tip: Use `--engine BLENDER_EEVEE_NEXT` (requires xvfb/EGL) for very fast reference videos,
     or `--engine CYCLES --samples 20` (always works headless on T4 GPU with OIDN denoising!).
     Add `--quick` for a fast 5-second test render per video (`960x540`, `16` samples).
"""

import argparse
import json
import math
import os
import sys

import bpy
from mathutils import Vector

FT = 0.3048  # feet -> meters
FLOOR_H = 10.5  # floor-to-floor height (ft)
WALL_T = 0.58   # masonry wall thickness (ft)
SLAB_T = 0.55   # structural slab thickness (ft)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--out", default="./walkthrough_out")
    p.add_argument("--engine", default="CYCLES", choices=["CYCLES", "EEVEE"])
    p.add_argument("--samples", type=int, default=24)
    p.add_argument("--fps", type=int, default=24)
    p.add_argument("--res", default="1280x720")
    p.add_argument("--only", default="", help="Comma list of shot IDs, e.g. 00_exterior_orbit,spin_living")
    p.add_argument("--skip-spins", action="store_true")
    p.add_argument("--skip-walks", action="store_true")
    p.add_argument("--skip-keyframes", action="store_true")
    p.add_argument("--quick", action="store_true", help="Fast low-res preview pass")
    return p.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def configure_render(engine="CYCLES", width=1280, height=720, samples=24, fps=24):
    sc = bpy.context.scene
    sc.render.fps = fps
    sc.render.resolution_x = width
    sc.render.resolution_y = height
    sc.render.resolution_percentage = 100

    if engine == "EEVEE":
        items = [i.identifier for i in sc.render.bl_rna.properties["engine"].enum_items]
        sc.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in items else "BLENDER_EEVEE"
        try:
            sc.eevee.taa_render_samples = max(16, samples)
        except Exception:
            pass
    else:
        sc.render.engine = "CYCLES"
        sc.cycles.samples = samples
        sc.cycles.use_adaptive_sampling = True
        sc.cycles.adaptive_threshold = 0.04
        sc.cycles.use_denoising = True
        try:
            sc.cycles.denoiser = "OPENIMAGEDENOISE"
        except Exception:
            pass
        sc.cycles.max_bounces = 6
        sc.cycles.diffuse_bounces = 3
        sc.cycles.glossy_bounces = 3
        sc.cycles.transmission_bounces = 4
        sc.cycles.transparent_max_bounces = 4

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
                    print(f"[Cycles] GPU active: {backend} ({len(gpus)} device(s))")
                    break
            except Exception:
                continue
        if not gpu_ok:
            sc.cycles.device = "CPU"
            print("[Cycles] Falling back to CPU")

    vt_items = [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items]
    sc.view_settings.view_transform = "AgX" if "AgX" in vt_items else "Filmic"
    sc.view_settings.exposure = 0.25


def set_world_dusk():
    w = bpy.data.worlds.new("DuskWorld")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.04, 0.055, 0.085, 1.0)
    e1 = ramp.color_ramp.elements.new(0.18)
    e1.color = (0.12, 0.16, 0.25, 1.0)
    ramp.color_ramp.elements[1].position = 0.65
    ramp.color_ramp.elements[1].color = (0.015, 0.025, 0.055, 1.0)
    bg.inputs["Strength"].default_value = 1.0
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def make_mat(name, color, roughness=0.55, metallic=0.0, coat=0.0, transmission=0.0, ior=1.45,
             emission=None, emission_strength=0.0, wood=False, tile=0.0, bump=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    bsdf.inputs["IOR"].default_value = ior
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if wood:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1.5, 11.0, 1.0)
        ns = nt.nodes.new("ShaderNodeTexNoise")
        ns.inputs["Scale"].default_value = 4.5
        ns.inputs["Detail"].default_value = 6.0
        rmp = nt.nodes.new("ShaderNodeValToRGB")
        rmp.color_ramp.elements[0].color = (color[0] * 0.72, color[1] * 0.68, color[2] * 0.62, 1.0)
        rmp.color_ramp.elements[1].color = (min(1, color[0] * 1.12), min(1, color[1] * 1.08), min(1, color[2] * 1.02), 1.0)
        bp = nt.nodes.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = 0.06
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
        br.inputs["Mortar Size"].default_value = 0.025
        br.inputs["Color1"].default_value = (*color, 1.0)
        br.inputs["Color2"].default_value = (color[0] * 0.9, color[1] * 0.9, color[2] * 0.92, 1.0)
        br.inputs["Mortar"].default_value = (color[0] * 0.45, color[1] * 0.45, color[2] * 0.48, 1.0)
        nt.links.new(tc.outputs["Object"], br.inputs["Vector"])
        nt.links.new(br.outputs["Color"], bsdf.inputs["Base Color"])
    elif bump > 0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        ns = nt.nodes.new("ShaderNodeTexNoise")
        ns.inputs["Scale"].default_value = bump
        bp = nt.nodes.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = 0.04
        nt.links.new(tc.outputs["Object"], ns.inputs["Vector"])
        nt.links.new(ns.outputs["Fac"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def get_mats():
    return {
        "wall": make_mat("TravertineWall", (0.82, 0.77, 0.69), roughness=0.78, bump=16.0),
        "ext_stone": make_mat("FacadeStone", (0.64, 0.59, 0.53), roughness=0.74, tile=2.2),
        "oak": make_mat("WhiteOak", (0.64, 0.50, 0.35), roughness=0.40, coat=0.16, wood=True),
        "walnut": make_mat("Walnut", (0.30, 0.19, 0.12), roughness=0.38, coat=0.20, wood=True),
        "basalt": make_mat("Basalt", (0.14, 0.15, 0.17), roughness=0.62, tile=1.8),
        "wet_tile": make_mat("WetStone", (0.72, 0.68, 0.62), roughness=0.30, coat=0.25, tile=2.6),
        "bronze": make_mat("Bronze", (0.09, 0.095, 0.11), roughness=0.32, metallic=0.86),
        "brass": make_mat("Brass", (0.78, 0.60, 0.36), roughness=0.26, metallic=0.92),
        "fabric": make_mat("Boucle", (0.84, 0.80, 0.74), roughness=0.92, bump=55.0),
        "fabric_warm": make_mat("LinenWarm", (0.65, 0.58, 0.49), roughness=0.90),
        "leather": make_mat("Leather", (0.14, 0.10, 0.08), roughness=0.40, coat=0.18),
        "quartz": make_mat("Quartz", (0.90, 0.88, 0.83), roughness=0.18, coat=0.45),
        "glass": make_mat("Glass", (0.78, 0.87, 0.95), roughness=0.06, transmission=0.86, ior=1.48),
        "oled": make_mat("OLED", (0.03, 0.035, 0.045), roughness=0.10, coat=0.9),
        "dark_wall": make_mat("CinemaWall", (0.07, 0.08, 0.10), roughness=0.88, bump=28.0),
        "screen": make_mat("CinemaScreen", (0.08, 0.12, 0.18), emission=(0.20, 0.32, 0.52), emission_strength=2.6),
        "glow": make_mat("WarmLED", (1.0, 0.86, 0.64), emission=(1.0, 0.77, 0.46), emission_strength=8.5),
        "leaf": make_mat("LeafDark", (0.16, 0.27, 0.15), roughness=0.68),
        "leaf_hi": make_mat("LeafHi", (0.25, 0.38, 0.20), roughness=0.62),
        "car_dark": make_mat("CarDark", (0.05, 0.06, 0.08), roughness=0.14, metallic=0.72, coat=1.0),
        "car_silver": make_mat("CarSilver", (0.64, 0.67, 0.72), roughness=0.16, metallic=0.84, coat=0.95),
        "road": make_mat("WetRoad", (0.035, 0.04, 0.052), roughness=0.18, metallic=0.15, coat=0.78),
        "neighbor": make_mat("Neighbor", (0.09, 0.095, 0.11), roughness=0.92),
    }


def make_coll(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def box(name, size, loc, mat, bevel=0.0, rot=(0, 0, 0), coll=None):
    sx, sy, sz = size[0] * FT, size[1] * FT, size[2] * FT
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(loc[0] * FT, loc[1] * FT, loc[2] * FT), rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        m = o.modifiers.new("Bevel", "BEVEL")
        m.width = bevel * FT
        m.segments = 2
    o.data.materials.append(mat)
    if coll:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        coll.objects.link(o)
    return o


def wall(x1, y1, x2, y2, z0, h=FLOOR_H - SLAB_T, thick=WALL_T, mat=None, coll=None):
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    if ln < 0.05:
        return
    ang = math.atan2(dy, dx)
    box("Wall", (ln, thick, h), ((x1 + x2) / 2, (y1 + y2) / 2, z0 + h / 2), mat, rot=(0, 0, ang), coll=coll)


def wall_with_door(x1, y1, x2, y2, z0, door_pos=0.5, door_w=3.2, door_h=7.2, h=FLOOR_H - SLAB_T, thick=WALL_T, mat=None, frame_mat=None, coll=None):
    """Builds a real walkable wall split cleanly around a doorway opening (no blocking geometry!)."""
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    if ln <= door_w + 0.2:
        return
    ux, uy = dx / ln, dy / ln
    center_d = ln * door_pos
    d0 = max(0.05, center_d - door_w / 2)
    d1 = min(ln - 0.05, center_d + door_w / 2)
    # Left & right wall piers
    wall(x1, y1, x1 + ux * d0, y1 + uy * d0, z0, h, thick, mat, coll)
    wall(x1 + ux * d1, y1 + uy * d1, x2, y2, z0, h, thick, mat, coll)
    # Transom header above door
    hx, hy = x1 + ux * ((d0 + d1) / 2), y1 + uy * ((d0 + d1) / 2)
    ang = math.atan2(dy, dx)
    if h - door_h > 0.1:
        box("Header", (d1 - d0, thick, h - door_h), (hx, hy, z0 + door_h + (h - door_h) / 2), mat, rot=(0, 0, ang), coll=coll)
    # Slim walnut door jambs
    if frame_mat:
        box("JambL", (0.2, thick + 0.1, door_h), (x1 + ux * d0, y1 + uy * d0, z0 + door_h / 2), frame_mat, rot=(0, 0, ang), coll=coll)
        box("JambR", (0.2, thick + 0.1, door_h), (x1 + ux * d1, y1 + uy * d1, z0 + door_h / 2), frame_mat, rot=(0, 0, ang), coll=coll)


def slider(x1, y1, x2, y2, z0, h=8.0, mats=None, coll=None):
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    ang = math.atan2(dy, dx)
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    box("SliderTrack", (ln, 0.36, 0.18), (cx, cy, z0 + 0.09), mats["bronze"], rot=(0, 0, ang), coll=coll)
    box("SliderGlass", (ln, 0.08, h), (cx, cy, z0 + h / 2), mats["glass"], rot=(0, 0, ang), coll=coll)
    n = max(2, round(ln / 4.2))
    for i in range(n + 1):
        t = i / n
        box("Mullion", (0.14, 0.24, h), (x1 + dx * t, y1 + dy * t, z0 + h / 2), mats["bronze"], rot=(0, 0, ang), coll=coll)


def glass_rail(x1, y1, x2, y2, z0, h=3.4, mats=None, coll=None):
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    ang = math.atan2(dy, dx)
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    box("RailGlass", (ln, 0.08, h), (cx, cy, z0 + h / 2), mats["glass"], rot=(0, 0, ang), coll=coll)
    box("RailCap", (ln + 0.08, 0.18, 0.12), (cx, cy, z0 + h), mats["bronze"], rot=(0, 0, ang), coll=coll)
    n = max(2, round(ln / 4.5))
    for i in range(n + 1):
        t = i / n
        box("RailPost", (0.10, 0.14, h), (x1 + dx * t, y1 + dy * t, z0 + h / 2), mats["bronze"], rot=(0, 0, ang), coll=coll)


def light(kind, loc, energy, color=(1.0, 0.85, 0.64), size=3.0, rot=(0, 0, 0), coll=None):
    ld = bpy.data.lights.new(kind, type=kind)
    ld.energy = energy
    ld.color = color
    if kind == "AREA":
        ld.size = size * FT
    elif kind == "POINT":
        ld.shadow_soft_size = size * FT
    o = bpy.data.objects.new(ld.name, ld)
    o.location = Vector(loc) * FT
    o.rotation_euler = rot
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def add_bed(cx, cy, z0, rot_z=0.0, king=True, mats=None, coll=None):
    bw = 6.2 if king else 5.2
    bl = 6.8
    ca, sa = math.cos(rot_z), math.sin(rot_z)
    wp = lambda lx, ly, lz: (cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, z0 + lz)
    box("Headboard", (bw + 1.2, 0.34, 3.8), wp(0, bl / 2 + 0.15, 1.9), mats["walnut"], bevel=0.06, rot=(0, 0, rot_z), coll=coll)
    box("BedFrame", (bw + 0.3, bl, 0.82), wp(0, 0, 0.41), mats["walnut"], bevel=0.05, rot=(0, 0, rot_z), coll=coll)
    box("Mattress", (bw, bl - 0.3, 0.72), wp(0, -0.05, 1.15), mats["fabric"], bevel=0.16, rot=(0, 0, rot_z), coll=coll)
    box("Duvet", (bw + 0.14, bl * 0.58, 0.28), wp(0, -bl * 0.18, 1.48), mats["fabric_warm"], bevel=0.10, rot=(0, 0, rot_z), coll=coll)
    for sx in (-1, 1):
        box("Pillow", (bw * 0.42, 1.35, 0.36), wp(sx * bw * 0.23, bl / 2 - 1.0, 1.62), mats["fabric"], bevel=0.12, rot=(0, 0, rot_z), coll=coll)
        box("Stand", (1.4, 1.4, 1.35), wp(sx * (bw / 2 + 1.0), bl / 2 - 0.75, 0.68), mats["walnut"], rot=(0, 0, rot_z), coll=coll)
        box("Lamp", (0.5, 0.5, 0.5), wp(sx * (bw / 2 + 1.0), bl / 2 - 0.75, 1.65), mats["glow"], bevel=0.22, coll=coll)
    light("POINT", wp(0, 0, 7.6), 220, (1.0, 0.82, 0.58), size=2.2, coll=coll)


def add_sofa_l(cx, cy, z0, mats=None, coll=None):
    box("Rug", (10.8, 8.8, 0.08), (cx + 0.8, cy - 0.4, z0 + 0.04), mats["fabric_warm"], coll=coll)
    box("SofaBaseA", (9.0, 3.1, 0.88), (cx, cy + 2.1, z0 + 0.46), mats["fabric"], bevel=0.18, coll=coll)
    box("SofaBackA", (9.0, 0.68, 2.0), (cx, cy + 3.4, z0 + 1.08), mats["fabric"], bevel=0.16, coll=coll)
    box("SofaBaseB", (3.2, 6.4, 0.88), (cx - 2.9, cy + 0.4, z0 + 0.46), mats["fabric"], bevel=0.18, coll=coll)
    box("SofaBackB", (0.68, 6.4, 2.0), (cx - 4.2, cy + 0.4, z0 + 1.08), mats["fabric"], bevel=0.16, coll=coll)
    box("CoffeeTable", (3.9, 2.5, 0.82), (cx + 1.2, cy - 1.4, z0 + 0.42), mats["quartz"], bevel=0.08, coll=coll)
    light("AREA", (cx + 0.5, cy, z0 + 8.6), 340, (1.0, 0.84, 0.62), size=4.8, coll=coll)


def add_botanical(cx, cy, z0, scale=1.0, mats=None, coll=None):
    box("Planter", (1.4 * scale, 1.4 * scale, 1.2 * scale), (cx, cy, z0 + 0.6 * scale), mats["ext_stone"], bevel=0.06, coll=coll)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.12 * scale * FT, depth=2.9 * scale * FT, location=(cx * FT, cy * FT, (z0 + 1.9 * scale) * FT))
    tr = bpy.context.active_object
    tr.data.materials.append(mats["walnut"])
    if coll:
        for c in list(tr.users_collection):
            c.objects.unlink(tr)
        coll.objects.link(tr)
    for i in range(28):
        a = i * 2.39996
        r = ((i % 7) / 7.0) * 1.15 * scale + 0.15 * scale
        box("Leaf", (0.5 * scale, 0.24 * scale, 0.05 * scale),
            (cx + math.cos(a) * r, cy + math.sin(a) * r, z0 + 3.2 * scale + ((i % 5) - 2) * 0.25 * scale),
            mats["leaf"] if i % 3 else mats["leaf_hi"],
            rot=(((i % 4) - 1.5) * 0.4, ((i % 3) - 1) * 0.3, a), coll=coll)


def add_car(cx, cy, z0, mat, mats, coll=None):
    box("CarBody", (5.6, 13.0, 1.45), (cx, cy, z0 + 1.2), mat, bevel=0.42, coll=coll)
    box("CarCabin", (4.6, 6.4, 1.35), (cx, cy - 0.3, z0 + 2.45), mat, bevel=0.45, coll=coll)
    box("CarGlass", (4.4, 5.7, 0.92), (cx, cy - 0.3, z0 + 2.42), mats["oled"], bevel=0.25, coll=coll)
    for wx in (-2.75, 2.75):
        for wy in (-3.9, 3.9):
            bpy.ops.mesh.primitive_cylinder_add(radius=0.95 * FT, depth=0.55 * FT, location=((cx + wx) * FT, (cy + wy) * FT, (z0 + 0.95) * FT), rotation=(0, math.pi / 2, 0))
            wh = bpy.context.active_object
            wh.data.materials.append(mats["bronze"])
            if coll:
                for c in list(wh.users_collection):
                    c.objects.unlink(wh)
                coll.objects.link(wh)


def add_stair(cx, cy, z0, steps=14, ln=11.5, w=4.6, rise=FLOOR_H, mats=None, coll=None):
    for i in range(steps):
        t = i / steps
        box("Step", (w, ln / steps + 0.08, 0.30), (cx, cy + ln / 2 - t * ln, z0 + 0.3 + t * (rise - 0.3)), mats["oak"], coll=coll)


def add_spiral(cx, cy, z0, r=2.4, h=FLOOR_H, mats=None, coll=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.22 * FT, depth=h * FT, location=(cx * FT, cy * FT, (z0 + h / 2) * FT))
    col = bpy.context.active_object
    col.data.materials.append(mats["bronze"])
    if coll:
        for c in list(col.users_collection):
            c.objects.unlink(col)
        coll.objects.link(col)
    for i in range(16):
        a = (i / 16.0) * math.pi * 2.0
        box("SpiralTread", (r, 0.85, 0.16), (cx + math.cos(a) * r / 2, cy + math.sin(a) * r / 2, z0 + 0.5 + (i / 16.0) * (h - 0.8)), mats["oak"], rot=(0, 0, a), coll=coll)


def build_full_residence(mats):
    env = make_coll("Environment")
    box("RoadGround", (240, 240, 0.6), (0, 0, -0.35), mats["road"], coll=env)
    # Context massing silhouettes of neighboring Surat row houses
    box("NeighborW", (28, 52, 34), (-31, 0, 17), mats["neighbor"], coll=env)
    box("NeighborE", (28, 52, 30), (31, 0, 15), mats["neighbor"], coll=env)

    # --- LEVEL 00: GROUND (+0'-0") ---
    c0 = make_coll("Level_00_Ground")
    z0 = 0.0
    box("Slab0", (29.4, 51.7, SLAB_T), (0, 0, z0 - SLAB_T / 2), mats["ext_stone"], coll=c0)
    box("Paving0", (24.7, 46.1, 0.10), (2.3, 0.1, z0 + 0.02), mats["basalt"], coll=c0)
    box("WestGreen", (4.6, 51.7, 0.14), (-12.35, 0, z0 + 0.02), mats["leaf"], coll=c0)
    for y in (-22, -13, -4, 5, 14, 22):
        add_botanical(-12.4, y, z0, 0.85, mats, c0)
    # Main Road Otta plinth (North +Y)
    box("Otta", (24.7, 5.6, 0.55), (2.3, 23.0, z0 + 0.25), mats["wet_tile"], coll=c0)
    # Perimeter walls + real shopfronts (North +Y) + rear garage gate (South -Y)
    wall(-10.0, 20.2, -10.0, -25.4, z0, mat=mats["wall"], coll=c0)
    wall(14.4, 20.2, 14.4, -25.4, z0, mat=mats["wall"], coll=c0)
    wall(1.9, 20.2, 1.9, 3.4, z0, mat=mats["wall"], coll=c0)
    wall_with_door(-10.0, 3.4, 1.9, 3.4, z0, door_pos=0.5, door_w=3.6, mat=mats["wall"], frame_mat=mats["walnut"], coll=c0)
    wall_with_door(1.9, 3.4, 9.1, 3.4, z0, door_pos=0.5, door_w=3.6, mat=mats["wall"], frame_mat=mats["walnut"], coll=c0)
    slider(-9.4, 20.2, 1.3, 20.2, z0, 8.6, mats, c0)
    slider(2.5, 20.2, 13.8, 20.2, z0, 8.6, mats, c0)
    # Raised half-open rolling shutter slats over both Main-Road shops
    for sx in (-4.0, 8.1):
        for sy in (8.0, 8.5, 9.0, 9.5):
            box("Shutter", (10.6, 0.30, 0.30), (sx, 20.4, z0 + sy), mats["bronze"], coll=c0)
        box("ShopCounter", (5.2, 1.9, 3.0), (sx, 12.2, z0 + 1.5), mats["walnut"], bevel=0.05, coll=c0)
        box("ShopTop", (5.2, 1.9, 0.16), (sx, 12.2, z0 + 3.05), mats["quartz"], coll=c0)
        light("AREA", (sx, 12.0, z0 + 9.0), 420, (1.0, 0.86, 0.65), size=5.0, coll=c0)
    # Back-Lane Parking gate (half-open at 7.0 ft so cameras pass straight underneath!)
    box("BackGateHeader", (18.4, 0.35, 2.2), (-0.8, -25.3, z0 + 8.6), mats["bronze"], coll=c0)
    add_car(-4.5, -9.2, z0, mats["car_dark"], mats, c0)
    add_car(2.8, -9.2, z0, mats["car_silver"], mats, c0)
    light("AREA", (-1.0, -10.0, z0 + 9.2), 260, (1.0, 0.85, 0.66), size=6.0, coll=c0)
    # Lift, Foyer, C.Toilet & Dog-leg Stair UP
    wall_with_door(9.1, 3.4, 9.1, -12.0, z0, door_pos=0.45, door_w=3.4, mat=mats["wall"], frame_mat=mats["walnut"], coll=c0)
    wall(9.1, -1.6, 14.4, -1.6, z0, mat=mats["wall"], coll=c0)
    wall(9.1, -6.6, 14.4, -6.6, z0, mat=mats["wall"], coll=c0)
    wall(9.1, -12.0, 14.4, -12.0, z0, mat=mats["wall"], coll=c0)
    box("LiftShaft0", (4.5, 4.1, FLOOR_H), (11.75, 0.9, z0 + FLOOR_H / 2), mats["walnut"], coll=c0)
    add_stair(11.75, -18.8, z0, 14, 12.0, 4.6, FLOOR_H, mats, c0)

    # --- LEVEL 01: R+1 SOCIAL FLOOR (+10'-6") ---
    c1 = make_coll("Level_01_R1")
    z1 = FLOOR_H
    box("Slab1", (24.8, 47.6, SLAB_T), (2.2, -0.4, z1 - SLAB_T / 2), mats["ext_stone"], coll=c1)
    box("Oak1", (24.0, 36.2, 0.10), (2.2, 0.1, z1 + 0.02), mats["oak"], coll=c1)
    box("Balc1", (19.2, 4.8, 0.10), (-0.2, -21.4, z1 + 0.02), mats["basalt"], coll=c1)
    wall(-9.8, 23.2, -9.8, -18.6, z1, mat=mats["wall"], coll=c1)
    wall(14.4, 23.2, 14.4, -23.6, z1, mat=mats["wall"], coll=c1)
    wall(-9.8, 23.2, 14.4, 23.2, z1, h=3.6, mat=mats["wall"], coll=c1)
    for i in range(14):
        box("Louver1", (0.16, 0.30, 8.8), (-8.8 + i * 0.95, 23.1, z1 + 4.4), mats["walnut"], coll=c1)
    wall_with_door(4.0, 17.4, 14.4, 17.4, z1, door_pos=0.35, door_w=3.2, mat=mats["wall"], frame_mat=mats["walnut"], coll=c1)
    wall_with_door(4.0, 17.4, 4.0, 5.0, z1, door_pos=0.78, door_w=3.4, mat=mats["wall"], frame_mat=mats["walnut"], coll=c1)
    add_bed(9.6, 11.4, z1, math.pi / 2, False, mats, c1)
    wall_with_door(4.0, 5.0, 9.1, 5.0, z1, door_pos=0.5, door_w=2.8, mat=mats["wall"], frame_mat=mats["walnut"], coll=c1)
    wall(4.0, 5.0, 4.0, -0.2, z1, mat=mats["wall"], coll=c1)
    light("POINT", (6.5, 2.8, z1 + 4.2), 160, (1.0, 0.72, 0.36), size=1.4, coll=c1)
    box("KitchenRun", (2.3, 11.2, 2.9), (-8.3, 5.2, z1 + 1.45), mats["quartz"], bevel=0.05, coll=c1)
    box("KitchenPen", (6.2, 2.3, 2.9), (-4.5, -0.2, z1 + 1.45), mats["quartz"], bevel=0.05, coll=c1)
    box("DiningTable", (5.8, 3.1, 0.22), (-0.5, 8.2, z1 + 2.4), mats["quartz"], coll=c1)
    light("AREA", (-1.5, 7.5, z1 + 9.0), 300, (1.0, 0.85, 0.64), size=4.5, coll=c1)
    wall(9.1, -0.2, 9.1, -18.6, z1, mat=mats["wall"], coll=c1)
    box("LiftShaft1", (4.5, 4.1, FLOOR_H), (11.75, -2.4, z1 + FLOOR_H / 2), mats["walnut"], coll=c1)
    add_stair(11.75, -13.8, z1, 14, 10.2, 4.6, FLOOR_H, mats, c1)
    slider(-9.4, -18.6, 9.0, -18.6, z1, 8.6, mats, c1)
    add_sofa_l(-3.4, -9.4, z1, mats, c1)
    box("TVPanel1", (0.9, 8.2, 1.35), (8.2, -9.4, z1 + 0.68), mats["walnut"], coll=c1)
    box("TV1", (0.14, 5.8, 3.2), (8.5, -9.4, z1 + 3.2), mats["oled"], coll=c1)
    box("Cove1", (16.0, 0.25, 0.14), (-0.8, -17.6, z1 + 9.6), mats["glow"], coll=c1)
    glass_rail(-9.8, -23.6, 9.2, -23.6, z1, 3.4, mats, c1)
    glass_rail(-9.8, -18.6, -9.8, -23.6, z1, 3.4, mats, c1)
    add_botanical(-7.8, -21.6, z1, 1.1, mats, c1)

    # --- LEVEL 02: R+2 SLEEPING SUITES (+21'-0") ---
    c2 = make_coll("Level_02_R2")
    z2 = FLOOR_H * 2
    box("Slab2", (24.8, 47.6, SLAB_T), (2.2, -0.4, z2 - SLAB_T / 2), mats["ext_stone"], coll=c2)
    box("Oak2", (24.0, 37.8, 0.10), (2.2, -0.4, z2 + 0.02), mats["oak"], coll=c2)
    box("BalcMain2", (24.4, 4.4, 0.10), (2.2, 21.2, z2 + 0.02), mats["basalt"], coll=c2)
    box("BalcBack2", (8.2, 4.8, 0.10), (10.3, -21.4, z2 + 0.02), mats["basalt"], coll=c2)
    wall(-9.8, 19.0, -9.8, -23.6, z2, mat=mats["wall"], coll=c2)
    wall(14.4, 19.0, 14.4, -23.6, z2, mat=mats["wall"], coll=c2)
    slider(-4.0, 19.0, 14.0, 19.0, z2, 8.6, mats, c2)
    glass_rail(-9.8, 23.4, 14.4, 23.4, z2, 3.4, mats, c2)
    wall_with_door(-4.2, 19.0, -4.2, 5.0, z2, door_pos=0.72, door_w=3.0, mat=mats["wall"], frame_mat=mats["walnut"], coll=c2)
    wall_with_door(-9.8, 5.0, 14.4, 5.0, z2, door_pos=0.68, door_w=3.4, mat=mats["wall"], frame_mat=mats["walnut"], coll=c2)
    add_bed(5.4, 12.2, z2, 0.0, True, mats, c2)
    wall_with_door(2.4, 5.0, 2.4, -6.2, z2, door_pos=0.72, door_w=3.2, mat=mats["wall"], frame_mat=mats["walnut"], coll=c2)
    wall_with_door(-9.8, -6.2, 9.0, -6.2, z2, door_pos=0.80, door_w=3.4, mat=mats["wall"], frame_mat=mats["walnut"], coll=c2)
    add_bed(-3.5, -0.5, z2, 0.0, False, mats, c2)
    box("LiftShaft2", (4.5, 4.1, FLOOR_H), (11.75, -2.4, z2 + FLOOR_H / 2), mats["walnut"], coll=c2)
    add_stair(11.75, -13.8, z2, 14, 10.2, 4.6, FLOOR_H, mats, c2)
    wall_with_door(6.2, -6.2, 6.2, -18.8, z2, door_pos=0.35, door_w=3.4, mat=mats["wall"], frame_mat=mats["walnut"], coll=c2)
    wall(-9.8, -23.6, 6.2, -23.6, z2, mat=mats["wall"], coll=c2)
    add_bed(-2.2, -18.0, z2, -math.pi / 2, True, mats, c2)
    slider(6.4, -18.8, 14.0, -18.8, z2, 8.6, mats, c2)
    glass_rail(6.2, -23.6, 14.4, -23.6, z2, 3.4, mats, c2)
    add_botanical(12.4, -21.8, z2, 0.9, mats, c2)

    # --- LEVEL 03: R+3 GYM, CINEMA & OPEN TERRACE (+31'-6") ---
    c3 = make_coll("Level_03_R3")
    z3 = FLOOR_H * 3
    box("Slab3", (24.8, 48.2, SLAB_T), (2.2, -0.2, z3 - SLAB_T / 2), mats["ext_stone"], coll=c3)
    box("OpenTerr3", (24.2, 14.2, 0.10), (2.2, 16.8, z3 + 0.02), mats["basalt"], coll=c3)
    box("Oak3", (24.0, 33.8, 0.10), (2.2, -7.2, z3 + 0.02), mats["oak"], coll=c3)
    glass_rail(-9.8, 23.8, 14.4, 23.8, z3, 3.4, mats, c3)
    glass_rail(-9.8, 23.8, -9.8, 9.5, z3, 3.4, mats, c3)
    add_botanical(-7.8, 20.5, z3, 1.1, mats, c3)
    add_spiral(11.4, 6.5, z3, 2.4, FLOOR_H, mats, c3)
    wall(-9.8, 9.5, -9.8, -24.2, z3, mat=mats["wall"], coll=c3)
    wall(14.4, 16.0, 14.4, -24.2, z3, mat=mats["wall"], coll=c3)
    slider(-9.4, 9.5, 2.6, 9.5, z3, 8.6, mats, c3)
    wall_with_door(2.8, 9.5, 2.8, -6.2, z3, door_pos=0.72, door_w=3.4, mat=mats["wall"], frame_mat=mats["walnut"], coll=c3)
    wall_with_door(-9.8, -6.2, 9.0, -6.2, z3, door_pos=0.78, door_w=3.6, mat=mats["wall"], frame_mat=mats["walnut"], coll=c3)
    for ty in (5.8, 2.6):
        box("TreadmillBase", (6.0, 2.2, 0.35), (-5.6, ty, z3 + 0.25), mats["bronze"], coll=c3)
        box("TreadmillHead", (0.45, 2.2, 3.8), (-8.4, ty, z3 + 1.9), mats["bronze"], coll=c3)
    light("AREA", (-4.0, 2.0, z3 + 9.0), 280, (1.0, 0.87, 0.68), size=5.0, coll=c3)
    # Home Cinema (Acoustic dark room + giant Screen + 6 motorized recliners)
    box("CinemaFloor", (15.6, 17.6, 0.12), (-2.0, -15.2, z3 + 0.06), mats["dark_wall"], coll=c3)
    wall(-9.8, -24.2, 14.4, -24.2, z3, mat=mats["dark_wall"], coll=c3)
    box("CinemaScreen", (11.8, 0.25, 5.4), (-2.2, -7.0, z3 + 4.4), mats["screen"], coll=c3)
    for ry in (-13.5, -19.2):
        for rx in (-6.4, -2.2, 2.0):
            box("ReclinerSeat", (2.7, 3.3, 1.15), (rx, ry, z3 + 0.8), mats["leather"], bevel=0.25, coll=c3)
            box("ReclinerBack", (2.7, 0.78, 2.3), (rx, ry - 1.25, z3 + 1.95), mats["leather"], bevel=0.22, coll=c3)
    light("AREA", (-2.2, -9.2, z3 + 5.2), 260, (0.45, 0.68, 1.0), size=6.0, rot=(math.radians(90), 0, 0), coll=c3)
    box("LiftShaft3", (4.5, 4.1, FLOOR_H), (11.75, -2.4, z3 + FLOOR_H / 2), mats["walnut"], coll=c3)
    add_stair(11.75, -13.8, z3, 14, 10.2, 4.6, FLOOR_H, mats, c3)

    # --- LEVEL 04: TERRACE & PERGOLA (+42'-0") ---
    c4 = make_coll("Level_04_Terrace")
    z4 = FLOOR_H * 4
    box("Slab4", (24.8, 48.2, SLAB_T), (2.2, -0.2, z4 - SLAB_T / 2), mats["ext_stone"], coll=c4)
    box("LowerDeck", (24.2, 14.2, 0.14), (2.2, 16.8, z4 + 0.02), mats["wet_tile"], coll=c4)
    box("UpperDeck", (23.0, 34.0, 0.28), (2.2, -7.2, z4 + 0.15), mats["basalt"], coll=c4)
    glass_rail(-9.8, 23.8, 14.4, 23.8, z4, 3.2, mats, c4)
    wall(-9.8, 23.8, -9.8, -24.2, z4, h=3.2, mat=mats["wall"], coll=c4)
    wall(14.4, 23.8, 14.4, -24.2, z4, h=3.2, mat=mats["wall"], coll=c4)
    wall(-9.8, -24.2, 14.4, -24.2, z4, h=3.2, mat=mats["wall"], coll=c4)
    # Headroom tower
    wall(6.2, 9.5, 14.2, 9.5, z4, h=9.0, mat=mats["ext_stone"], coll=c4)
    wall(6.2, 9.5, 6.2, -3.2, z4, h=9.0, mat=mats["ext_stone"], coll=c4)
    wall(6.2, -3.2, 14.2, -3.2, z4, h=9.0, mat=mats["ext_stone"], coll=c4)
    box("TowerRoof", (8.2, 12.9, 0.5), (10.2, 3.15, z4 + 9.25), mats["ext_stone"], coll=c4)
    # Rooftop Pergola Lounge
    px, py = -2.2, -9.5
    for cx in (-7.5, 3.1):
        for cy in (-2.5, -16.5):
            box("PergolaCol", (0.45, 0.45, 8.2), (px + cx, py + cy, z4 + 4.1), mats["bronze"], coll=c4)
    for i in range(13):
        box("PergolaSlat", (11.4, 0.24, 0.28), (px - 2.2, py - 3.0 - i * 1.05, z4 + 8.2), mats["oak"], coll=c4)
    add_sofa_l(-2.5, -12.0, z4 + 0.15, mats, c4)
    add_botanical(-7.2, -3.2, z4 + 0.2, 1.2, mats, c4)
    add_botanical(9.8, -18.8, z4 + 0.2, 1.15, mats, c4)

    # Twilight architectural key sun + cool rim sky
    sun = light("SUN", (0, 0, 80), 2.4, (1.0, 0.88, 0.72), rot=(math.radians(52), math.radians(18), math.radians(140)), coll=env)
    sun.data.angle = math.radians(8.0)


def make_camera(name, lens=24):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.clip_start = 0.08
    cd.clip_end = 400.0
    cam = bpy.data.objects.new(name, cd)
    bpy.context.scene.collection.objects.link(cam)
    return cam


def key_cam(cam, frame, pos, target):
    cam.location = Vector(pos) * FT
    direction = (Vector(target) - Vector(pos)) * FT
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.keyframe_insert("location", frame=frame)
    cam.keyframe_insert("rotation_euler", frame=frame)


def render_mp4(cam, out_path, n_frames):
    sc = bpy.context.scene
    sc.camera = cam
    sc.frame_start = 1
    sc.frame_end = n_frames
    sc.render.image_settings.file_format = "FFMPEG"
    sc.render.ffmpeg.format = "MPEG4"
    sc.render.ffmpeg.codec = "H264"
    sc.render.ffmpeg.constant_rate_factor = "MEDIUM"
    sc.render.ffmpeg.ffmpeg_preset = "GOOD"
    sc.render.ffmpeg.gopsize = 15
    sc.render.filepath = out_path
    bpy.ops.render.render(animation=True)
    print(f"[Video] Saved {out_path} ({n_frames} frames)")


def render_still(cam, out_path, frame=1):
    sc = bpy.context.scene
    sc.camera = cam
    sc.frame_set(frame)
    sc.render.image_settings.file_format = "JPEG"
    sc.render.image_settings.quality = 94
    sc.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[Still] Saved {out_path}")


def main():
    args = parse_args()
    w, h = [int(x) for x in args.res.lower().split("x")]
    if args.quick:
        w, h, samples = 960, 540, min(16, args.samples)
    else:
        samples = args.samples
    fps = args.fps
    only = {s.strip() for s in args.only.split(",") if s.strip()}

    os.makedirs(args.out, exist_ok=True)
    kf_dir = os.path.join(args.out, "keyframes")
    os.makedirs(kf_dir, exist_ok=True)

    clear_scene()
    configure_render(args.engine, w, h, samples, fps)
    set_world_dusk()
    mats = get_mats()
    build_full_residence(mats)

    # Save complete editable .blend file!
    blend_path = os.path.join(args.out, "mr_narayan_full.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[Model] Saved full 5-level Blender file: {blend_path}")

    # Walk waypoints (in feet: X, Y, Z) at human eye level (z = floor + 5.2 ft)
    walks = {
        "00_exterior_orbit": {
            "lens": 28, "secs": 8,
            "type": "orbit", "center": (2.0, 0.0, 22.0), "radius": 88.0, "height": 26.0,
        },
        "01_ground_walk": {
            "lens": 22, "secs": 8,
            "pts": [
                ((-2.0, -34.0, 5.2), (-2.0, 0.0, 5.2)),
                ((-2.0, -14.0, 5.2), (-2.0, 12.0, 5.2)),
                ((-3.8, 3.0, 5.2), (-4.0, 16.0, 5.2)),
                ((-4.0, 14.0, 5.2), (-4.0, 26.0, 5.2)),
                ((8.0, 24.0, 5.2), (8.0, 6.0, 5.2)),
            ],
        },
        "02_r1_living_kitchen_walk": {
            "lens": 20, "secs": 10,
            "pts": [
                ((-2.0, -22.2, FLOOR_H + 5.2), (-2.0, -6.0, FLOOR_H + 5.2)),
                ((-2.0, -12.0, FLOOR_H + 5.2), (4.0, -9.0, FLOOR_H + 4.8)),
                ((1.5, -5.0, FLOOR_H + 5.2), (-3.0, 6.0, FLOOR_H + 5.0)),
                ((-2.0, 4.0, FLOOR_H + 5.2), (6.5, 3.2, FLOOR_H + 4.8)),
                ((5.5, 11.5, FLOOR_H + 5.2), (12.0, 11.5, FLOOR_H + 4.8)),
            ],
        },
        "03_r2_suites_walk": {
            "lens": 20, "secs": 10,
            "pts": [
                ((10.5, -21.5, FLOOR_H * 2 + 5.2), (0.0, -17.0, FLOOR_H * 2 + 5.0)),
                ((3.5, -14.0, FLOOR_H * 2 + 5.2), (-4.5, -17.0, FLOOR_H * 2 + 4.8)),
                ((4.5, -3.5, FLOOR_H * 2 + 5.2), (-3.5, 0.0, FLOOR_H * 2 + 4.8)),
                ((5.5, 10.0, FLOOR_H * 2 + 5.2), (5.5, 22.0, FLOOR_H * 2 + 5.0)),
                ((2.0, 21.6, FLOOR_H * 2 + 5.2), (14.0, 21.6, FLOOR_H * 2 + 5.0)),
            ],
        },
        "04_r3_cinema_gym_terrace_walk": {
            "lens": 20, "secs": 10,
            "pts": [
                ((-2.2, -21.5, FLOOR_H * 3 + 5.4), (-2.2, -7.0, FLOOR_H * 3 + 4.8)),
                ((4.8, -11.0, FLOOR_H * 3 + 5.2), (-3.5, 2.0, FLOOR_H * 3 + 5.0)),
                ((-3.5, 1.5, FLOOR_H * 3 + 5.2), (-3.5, 18.0, FLOOR_H * 3 + 5.0)),
                ((-3.5, 17.5, FLOOR_H * 3 + 5.2), (11.4, 7.0, FLOOR_H * 3 + 5.0)),
            ],
        },
        "05_r4_rooftop_walk": {
            "lens": 22, "secs": 8,
            "pts": [
                ((-5.0, -19.0, FLOOR_H * 4 + 5.4), (-2.0, -5.0, FLOOR_H * 4 + 5.2)),
                ((-2.0, -10.0, FLOOR_H * 4 + 5.4), (0.0, 12.0, FLOOR_H * 4 + 5.2)),
                ((2.0, 16.0, FLOOR_H * 4 + 5.4), (2.0, 28.0, FLOOR_H * 4 + 4.8)),
                ((10.0, 19.0, FLOOR_H * 4 + 6.0), (-4.0, -14.0, FLOOR_H * 4 + 4.6)),
            ],
        },
    }

    # 360° Eye-Level Interior Spins (every primary room!)
    spins = {
        "spin_shop1": (-4.0, 11.8, 5.2, 10.0),
        "spin_parking": (-1.5, -12.0, 5.2, 10.0),
        "spin_living": (-1.5, -9.8, FLOOR_H + 5.2, 10.0),
        "spin_kitchen": (-2.5, 5.0, FLOOR_H + 5.2, 10.0),
        "spin_master_back": (-1.5, -15.5, FLOOR_H * 2 + 5.2, 10.0),
        "spin_master_road": (4.0, 12.2, FLOOR_H * 2 + 5.2, 10.0),
        "spin_gym": (-3.0, 2.0, FLOOR_H * 3 + 5.2, 10.0),
        "spin_cinema": (-2.2, -16.5, FLOOR_H * 3 + 5.4, 10.0),
        "spin_terrace": (-2.0, -4.0, FLOOR_H * 4 + 5.4, 12.0),
    }

    manifest = {"fps": fps, "resolution": f"{w}x{h}", "engine": args.engine, "shots": []}

    if not args.skip_walks:
        for sid, cfg in walks.items():
            if only and sid not in only:
                continue
            n_frames = cfg["secs"] * fps
            cam = make_camera(sid, cfg["lens"])
            if cfg.get("type") == "orbit":
                cx, cy, cz = cfg["center"]
                r, ht = cfg["radius"], cfg["height"]
                for i in range(n_frames + 1):
                    f = i + 1
                    ang = (i / n_frames) * math.pi * 2.0
                    key_cam(cam, f, (cx + math.cos(ang) * r, cy + math.sin(ang) * r, ht), (cx, cy, cz))
            else:
                pts = cfg["pts"]
                for i, (pos, tgt) in enumerate(pts):
                    f = 1 + int(round((i / (len(pts) - 1)) * (n_frames - 1)))
                    key_cam(cam, f, pos, tgt)

            out_mp4 = os.path.join(args.out, f"{sid}.mp4")
            render_mp4(cam, out_mp4, n_frames)
            if not args.skip_keyframes:
                render_still(cam, os.path.join(kf_dir, f"{sid}_start.jpg"), 1)
                render_still(cam, os.path.join(kf_dir, f"{sid}_end.jpg"), n_frames)
            manifest["shots"].append({"id": sid, "file": f"{sid}.mp4", "frames": n_frames, "duration_s": cfg["secs"]})
            bpy.data.objects.remove(cam, do_unlink=True)

    if not args.skip_spins:
        spin_secs = 6
        n_frames = spin_secs * fps
        for sid, (cx, cy, cz, rad) in spins.items():
            if only and sid not in only:
                continue
            cam = make_camera(sid, 18)
            for i in range(n_frames + 1):
                f = i + 1
                ang = (i / n_frames) * math.pi * 2.0
                key_cam(cam, f, (cx, cy, cz), (cx + math.sin(ang) * rad, cy + math.cos(ang) * rad, cz))
            out_mp4 = os.path.join(args.out, f"{sid}.mp4")
            render_mp4(cam, out_mp4, n_frames)
            if not args.skip_keyframes:
                render_still(cam, os.path.join(kf_dir, f"{sid}_front.jpg"), 1)
            manifest["shots"].append({"id": sid, "file": f"{sid}.mp4", "frames": n_frames, "duration_s": spin_secs, "spin_360": True})
            bpy.data.objects.remove(cam, do_unlink=True)

    with open(os.path.join(args.out, "camera_manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"[Complete] {len(manifest['shots'])} walkthrough/360° videos written to {args.out}")


if __name__ == "__main__":
    main()
