#!/usr/bin/env python3
"""
Mr. Narayan Residence — Blender 4.2+ Cycles Photoreal Render Pack
Grounded to exact CAD dimensions from MR.NARAYAN PRESENTATION LAYOUT.pdf
  Plot: 29'-4" × 51'-8" | Adajan, Surat | JD Design · Sushil Patel
  North (-Y in Blender? No: North = -Z in Three.js -> +Y in Blender, South = -Y)

Run on Google Colab (T4 GPU) or local Blender 4.2+:
  blender --background --python mr_narayan_blender_cycles.py -- --out /content/renders --samples 96
"""

import argparse
import json
import math
import os
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

FT = 0.3048  # feet -> meters


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    p = argparse.ArgumentParser()
    p.add_argument("--out", default="./renders", help="Output folder")
    p.add_argument("--samples", type=int, default=96, help="Cycles samples (64=fast, 128=hero)")
    p.add_argument("--width", type=int, default=1920)
    p.add_argument("--height", type=int, default=1080)
    p.add_argument("--pano-width", type=int, default=4096)
    p.add_argument("--skip-panos", action="store_true")
    p.add_argument("--only", default="", help="Optional comma list e.g. r1,facade")
    return p.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_cycles(samples=96, width=1920, height=1080):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.02
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    sc.cycles.max_bounces = 8
    sc.cycles.diffuse_bounces = 4
    sc.cycles.glossy_bounces = 4
    sc.cycles.transmission_bounces = 6
    sc.cycles.transparent_max_bounces = 6

    # Try GPU (CUDA / OPTIX) on Colab T4, gracefully fall back to CPU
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
                print(f"[Cycles] Using GPU backend: {backend} ({len(gpus)} device(s))")
                break
        except Exception:
            continue
    if not gpu_ok:
        sc.cycles.device = "CPU"
        print("[Cycles] No GPU detected — falling back to CPU")

    sc.render.resolution_x = width
    sc.render.resolution_y = height
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "JPEG"
    sc.render.image_settings.quality = 94
    sc.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    try:
        sc.view_settings.look = "AgX - Medium High Contrast" if sc.view_settings.view_transform == "AgX" else "Medium High Contrast"
    except Exception:
        pass
    sc.view_settings.exposure = 0.15


def make_world(bg_rgb=(0.014, 0.020, 0.032), strength=0.65):
    w = bpy.data.worlds.new("NightStudio")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (*bg_rgb, 1.0)
    bg.inputs["Strength"].default_value = strength
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def make_mat(name, color, roughness=0.5, metallic=0.0, coat=0.0, transmission=0.0,
             ior=1.45, emission=None, emission_strength=0.0, bump_scale=0.0, bump_strength=0.06,
             wood_grain=False, tile_grid=0.0):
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
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.5
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if wood_grain:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1.6, 12.0, 1.0)
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 4.2
        noise.inputs["Detail"].default_value = 8.0
        noise.inputs["Roughness"].default_value = 0.6
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (color[0] * 0.72, color[1] * 0.68, color[2] * 0.62, 1.0)
        ramp.color_ramp.elements[1].color = (min(1.0, color[0] * 1.12), min(1.0, color[1] * 1.08), min(1.0, color[2] * 1.02), 1.0)
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.08
        nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    elif tile_grid > 0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        brick = nt.nodes.new("ShaderNodeTexBrick")
        brick.offset = 0.0
        brick.inputs["Scale"].default_value = tile_grid
        brick.inputs["Mortar Size"].default_value = 0.025
        brick.inputs["Color1"].default_value = (*color, 1.0)
        brick.inputs["Color2"].default_value = (color[0] * 0.88, color[1] * 0.88, color[2] * 0.90, 1.0)
        brick.inputs["Mortar"].default_value = (color[0] * 0.45, color[1] * 0.45, color[2] * 0.47, 1.0)
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.09
        nt.links.new(tc.outputs["Object"], brick.inputs["Vector"])
        nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    elif bump_scale > 0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 6.0
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def get_mats():
    return {
        "wall": make_mat("TravertineWall", (0.80, 0.75, 0.67), roughness=0.78, bump_scale=18.0, bump_strength=0.05),
        "wall_cut": make_mat("CutCap", (0.91, 0.87, 0.80), roughness=0.62),
        "oak": make_mat("WhiteOak", (0.64, 0.50, 0.35), roughness=0.38, coat=0.18, wood_grain=True),
        "walnut": make_mat("Walnut", (0.31, 0.20, 0.12), roughness=0.36, coat=0.2, wood_grain=True),
        "basalt": make_mat("BasaltTile", (0.14, 0.15, 0.17), roughness=0.60, tile_grid=1.8),
        "wet_tile": make_mat("WetStone", (0.70, 0.66, 0.60), roughness=0.28, coat=0.25, tile_grid=2.4),
        "slab": make_mat("SlabStone", (0.68, 0.64, 0.58), roughness=0.74, bump_scale=14.0),
        "bronze": make_mat("DarkBronze", (0.08, 0.085, 0.095), roughness=0.30, metallic=0.88),
        "brass": make_mat("BrushedBrass", (0.78, 0.60, 0.36), roughness=0.26, metallic=0.92),
        "fabric": make_mat("BoucleCream", (0.84, 0.80, 0.73), roughness=0.92, bump_scale=65.0, bump_strength=0.04),
        "fabric_warm": make_mat("LinenWarm", (0.66, 0.59, 0.50), roughness=0.90, bump_scale=55.0, bump_strength=0.04),
        "leather": make_mat("CinemaLeather", (0.14, 0.10, 0.08), roughness=0.38, coat=0.18),
        "quartz": make_mat("CalacattaQuartz", (0.90, 0.88, 0.83), roughness=0.18, coat=0.45),
        "glass": make_mat("ArchGlass", (0.76, 0.86, 0.94), roughness=0.05, transmission=0.88, ior=1.48),
        "oled": make_mat("OLED", (0.03, 0.035, 0.042), roughness=0.09, coat=0.9),
        "dark_wall": make_mat("CinemaAcoustic", (0.07, 0.078, 0.095), roughness=0.88, bump_scale=35.0),
        "screen": make_mat("ProjectionScreen", (0.08, 0.11, 0.16), roughness=0.30, emission=(0.18, 0.28, 0.44), emission_strength=2.2),
        "glow_warm": make_mat("WarmLED", (1.0, 0.86, 0.64), roughness=0.2, emission=(1.0, 0.76, 0.44), emission_strength=10.5),
        "leaf": make_mat("OliveLeaf", (0.16, 0.26, 0.15), roughness=0.68),
        "leaf_hi": make_mat("OliveLeafHi", (0.24, 0.36, 0.19), roughness=0.62),
        "car_dark": make_mat("CarObsidian", (0.05, 0.06, 0.08), roughness=0.14, metallic=0.72, coat=1.0),
        "car_silver": make_mat("CarSilver", (0.62, 0.65, 0.70), roughness=0.16, metallic=0.84, coat=0.95),
        "mist": make_mat("MistFloor", (0.016, 0.024, 0.038), roughness=0.96),
        "wet_road": make_mat("WetRoad", (0.03, 0.035, 0.048), roughness=0.16, metallic=0.15, coat=0.8),
    }


def add_box(name, size, loc, mat, bevel=0.0, rot=(0, 0, 0), coll=None):
    sx, sy, sz = size[0] * FT, size[1] * FT, size[2] * FT
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(loc[0] * FT, loc[1] * FT, loc[2] * FT), rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        m = obj.modifiers.new("Bevel", "BEVEL")
        m.width = bevel * FT
        m.segments = 2
    obj.data.materials.append(mat)
    if coll is not None:
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        coll.objects.link(obj)
    return obj


def add_wall(x1, y1, x2, y2, h=7.4, thick=0.58, mat=None, cap_mat=None, z0=0.0, coll=None):
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    if ln < 0.05:
        return
    ang = math.atan2(dy, dx)
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    add_box("Wall", (ln, thick, h - 0.14), (cx, cy, z0 + (h - 0.14) / 2), mat, bevel=0.02, rot=(0, 0, ang), coll=coll)
    add_box("WallCap", (ln + 0.02, thick + 0.02, 0.14), (cx, cy, z0 + h - 0.07), cap_mat, rot=(0, 0, ang), coll=coll)


def add_slider(x1, y1, x2, y2, h=6.8, mats=None, z0=0.0, coll=None):
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    ang = math.atan2(dy, dx)
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    add_box("Track", (ln, 0.36, 0.18), (cx, cy, z0 + 0.09), mats["bronze"], rot=(0, 0, ang), coll=coll)
    add_box("GlassPane", (ln, 0.08, h), (cx, cy, z0 + h / 2), mats["glass"], rot=(0, 0, ang), coll=coll)
    n = max(2, round(ln / 4.0))
    for i in range(n + 1):
        t = i / n
        mx, my = x1 + dx * t, y1 + dy * t
        add_box("Mullion", (0.14, 0.24, h), (mx, my, z0 + h / 2), mats["bronze"], rot=(0, 0, ang), coll=coll)


def add_glass_rail(x1, y1, x2, y2, h=3.2, mats=None, z0=0.0, coll=None):
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    ang = math.atan2(dy, dx)
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    add_box("RailGlass", (ln, 0.08, h), (cx, cy, z0 + h / 2), mats["glass"], rot=(0, 0, ang), coll=coll)
    add_box("RailTop", (ln + 0.08, 0.18, 0.12), (cx, cy, z0 + h), mats["bronze"], rot=(0, 0, ang), coll=coll)
    n = max(2, round(ln / 4.2))
    for i in range(n + 1):
        t = i / n
        add_box("RailPost", (0.10, 0.14, h), (x1 + dx * t, y1 + dy * t, z0 + h / 2), mats["bronze"], rot=(0, 0, ang), coll=coll)


def add_light(kind, loc, energy, color=(1.0, 0.84, 0.62), size=2.0, rot=(0, 0, 0), coll=None):
    ld = bpy.data.lights.new(kind + "Light", type=kind)
    ld.energy = energy
    ld.color = color
    if kind == "AREA":
        ld.size = size * FT
    elif kind == "POINT":
        ld.shadow_soft_size = size * FT
    elif kind == "SUN":
        ld.angle = math.radians(14.0)
    obj = bpy.data.objects.new(ld.name, ld)
    obj.location = (loc[0] * FT, loc[1] * FT, loc[2] * FT)
    obj.rotation_euler = rot
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def add_bed(cx, cy, rot_z=0.0, king=True, mats=None, z0=0.0, coll=None):
    bw = 6.2 if king else 5.2
    bl = 6.8
    # Headboard (local +Y = head)
    ca, sa = math.cos(rot_z), math.sin(rot_z)
    def wp(lx, ly, lz):
        return (cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, z0 + lz)
    add_box("Headboard", (bw + 1.2, 0.34, 3.6), wp(0, bl / 2 + 0.15, 1.8), mats["walnut"], bevel=0.06, rot=(0, 0, rot_z), coll=coll)
    add_box("BedFrame", (bw + 0.3, bl, 0.8), wp(0, 0, 0.4), mats["walnut"], bevel=0.05, rot=(0, 0, rot_z), coll=coll)
    add_box("Mattress", (bw, bl - 0.3, 0.72), wp(0, -0.05, 1.12), mats["fabric"], bevel=0.18, rot=(0, 0, rot_z), coll=coll)
    add_box("Duvet", (bw + 0.14, bl * 0.58, 0.30), wp(0, -bl * 0.18, 1.48), mats["fabric_warm"], bevel=0.12, rot=(0, 0, rot_z), coll=coll)
    for sx in (-1, 1):
        add_box("Pillow", (bw * 0.42, 1.35, 0.36), wp(sx * bw * 0.23, bl / 2 - 1.0, 1.6), mats["fabric"], bevel=0.12, rot=(0, 0, rot_z), coll=coll)
        add_box("Nightstand", (1.4, 1.4, 1.35), wp(sx * (bw / 2 + 1.0), bl / 2 - 0.75, 0.68), mats["walnut"], bevel=0.04, rot=(0, 0, rot_z), coll=coll)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.28 * FT, location=tuple(v * FT for v in wp(sx * (bw / 2 + 1.0), bl / 2 - 0.75, 1.68)))
        orb = bpy.context.active_object
        orb.data.materials.append(mats["glow_warm"])
        if coll:
            for c in list(orb.users_collection):
                c.objects.unlink(orb)
            coll.objects.link(orb)
    add_light("POINT", wp(0, 0, 3.2), 140, (1.0, 0.79, 0.54), size=1.8, coll=coll)


def add_sofa_l(cx, cy, mats=None, z0=0.0, coll=None):
    add_box("Rug", (10.8, 8.8, 0.08), (cx + 0.8, cy - 0.4, z0 + 0.04), mats["fabric_warm"], bevel=0.02, coll=coll)
    add_box("SofaBaseA", (9.0, 3.1, 0.88), (cx, cy + 2.1, z0 + 0.46), mats["fabric"], bevel=0.18, coll=coll)
    add_box("SofaBackA", (9.0, 0.68, 1.95), (cx, cy + 3.4, z0 + 1.05), mats["fabric"], bevel=0.16, coll=coll)
    add_box("SofaBaseB", (3.2, 6.4, 0.88), (cx - 2.9, cy + 0.4, z0 + 0.46), mats["fabric"], bevel=0.18, coll=coll)
    add_box("SofaBackB", (0.68, 6.4, 1.95), (cx - 4.2, cy + 0.4, z0 + 1.05), mats["fabric"], bevel=0.16, coll=coll)
    add_box("CoffeeTable", (3.9, 2.5, 0.82), (cx + 1.2, cy - 1.4, z0 + 0.42), mats["quartz"], bevel=0.08, coll=coll)
    add_light("AREA", (cx + 0.4, cy, z0 + 5.8), 260, (1.0, 0.82, 0.60), size=4.5, coll=coll)


def add_botanical(cx, cy, z0=0.0, scale=1.0, mats=None, coll=None):
    add_box("Planter", (1.4 * scale, 1.4 * scale, 1.2 * scale), (cx, cy, z0 + 0.6 * scale), mats["slab"], bevel=0.08, coll=coll)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.12 * scale * FT, depth=2.9 * scale * FT, location=(cx * FT, cy * FT, (z0 + 1.9 * scale) * FT))
    tr = bpy.context.active_object
    tr.data.materials.append(mats["walnut"])
    if coll:
        for c in list(tr.users_collection):
            c.objects.unlink(tr)
        coll.objects.link(tr)
    for i in range(42):
        a = i * 2.39996
        r = ((i % 7) / 7.0) * 1.15 * scale + 0.15 * scale
        lx = cx + math.cos(a) * r
        ly = cy + math.sin(a) * r
        lz = z0 + 3.2 * scale + ((i % 5) - 2) * 0.25 * scale
        add_box("Leaf", (0.48 * scale, 0.24 * scale, 0.05 * scale), (lx, ly, lz),
                mats["leaf"] if i % 3 else mats["leaf_hi"],
                rot=(((i % 4) - 1.5) * 0.4, ((i % 3) - 1) * 0.35, a), coll=coll)


def add_car(cx, cy, mat, mats, z0=0.0, coll=None):
    add_box("CarBody", (5.6, 13.0, 1.45), (cx, cy, z0 + 1.2), mat, bevel=0.42, coll=coll)
    add_box("CarCabin", (4.6, 6.4, 1.35), (cx, cy - 0.3, z0 + 2.45), mat, bevel=0.45, coll=coll)
    add_box("CarGlass", (4.4, 5.7, 0.92), (cx, cy - 0.3, z0 + 2.42), mats["oled"], bevel=0.25, coll=coll)
    for wx in (-2.75, 2.75):
        for wy in (-3.9, 3.9):
            bpy.ops.mesh.primitive_cylinder_add(radius=0.95 * FT, depth=0.55 * FT, location=((cx + wx) * FT, (cy + wy) * FT, (z0 + 0.95) * FT), rotation=(0, math.pi / 2, 0))
            wh = bpy.context.active_object
            wh.data.materials.append(mats["bronze"])
            if coll:
                for c in list(wh.users_collection):
                    c.objects.unlink(wh)
                coll.objects.link(wh)


def add_stair(cx, cy, steps=12, ln=11.5, w=4.6, rise=7.2, mats=None, z0=0.0, coll=None):
    for i in range(steps):
        t = i / steps
        add_box("Step", (w, ln / steps + 0.08, 0.32), (cx, cy + ln / 2 - t * ln, z0 + 0.3 + t * (rise - 0.4)), mats["oak"], bevel=0.03, coll=coll)


def add_spiral(cx, cy, r=2.4, h=8.0, mats=None, z0=0.0, coll=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.22 * FT, depth=h * FT, location=(cx * FT, cy * FT, (z0 + h / 2) * FT))
    col = bpy.context.active_object
    col.data.materials.append(mats["bronze"])
    if coll:
        for c in list(col.users_collection):
            c.objects.unlink(col)
        coll.objects.link(col)
    for i in range(14):
        a = (i / 14.0) * math.pi * 1.9
        add_box("SpiralTread", (r, 0.85, 0.16), (cx + math.cos(a) * r / 2, cy + math.sin(a) * r / 2, z0 + 0.45 + (i / 14.0) * (h - 0.8)), mats["oak"], rot=(0, 0, a), coll=coll)


# Coordinate system: X = West(-14.67)..East(+14.67), Y = South/BackLane(-25.83)..North/MainRoad(+25.83), Z = Up
def build_level(level_id, mats, z0=0.0, coll=None):
    spots = {}
    if level_id == "g":
        add_box("Slab", (29.4, 51.7, 0.9), (0, 0, z0 - 0.45), mats["slab"], coll=coll)
        add_box("Paving", (24.7, 46.1, 0.12), (2.3, 0.1, z0 + 0.02), mats["basalt"], coll=coll)
        add_box("GreenStrip", (4.6, 51.7, 0.14), (-12.35, 0, z0 + 0.02), mats["leaf"], coll=coll)
        for y in (-22, -13, -4, 5, 14, 22):
            add_botanical(-12.4, y, z0, 0.72, mats, coll)
        add_box("Otta", (24.7, 5.6, 0.55), (2.3, 23.0, z0 + 0.25), mats["wet_tile"], coll=coll)
        add_wall(-10.0, 20.2, 14.4, 20.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(-10.0, 20.2, -10.0, -25.4, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(14.4, 20.2, 14.4, -25.4, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(1.9, 20.2, 1.9, 3.4, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(-10.0, 3.4, -5.0, 3.4, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(-1.6, 3.4, 5.0, 3.4, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(8.2, 3.4, 14.4, 3.4, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_slider(-9.2, 20.2, 1.2, 20.2, 6.4, mats, z0, coll)
        add_slider(2.6, 20.2, 13.6, 20.2, 6.4, mats, z0, coll)
        add_box("ShopFloor", (24.0, 16.6, 0.14), (2.2, 11.8, z0 + 0.08), mats["oak"], coll=coll)
        for sx in (-4.2, 7.8):
            add_box("Counter", (5.0, 1.8, 2.9), (sx, 12.0, z0 + 1.45), mats["walnut"], bevel=0.05, coll=coll)
            add_box("CounterTop", (5.0, 1.8, 0.18), (sx, 12.0, z0 + 2.95), mats["quartz"], bevel=0.04, coll=coll)
            add_light("AREA", (sx, 11.5, z0 + 5.8), 220, (1.0, 0.84, 0.60), size=4.0, coll=coll)
        add_car(-4.5, -8.2, mats["car_dark"], mats, z0, coll)
        add_car(2.8, -8.2, mats["car_silver"], mats, z0, coll)
        add_wall(9.1, 3.4, 9.1, -12.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(9.1, -1.6, 14.4, -1.6, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(9.1, -6.6, 14.4, -6.6, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(9.1, -12.0, 14.4, -12.0, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_box("LiftCore", (4.5, 4.1, 6.4), (11.75, 0.9, z0 + 3.2), mats["walnut"], bevel=0.05, coll=coll)
        add_stair(11.75, -18.6, 12, 12.0, 4.6, 6.8, mats, z0, coll)
        spots = {
            "otta": [[-10, 25.8, z0], [14.4, 25.8, z0], [14.4, 20.2, z0], [-10, 20.2, z0]],
            "shop-1": [[-10, 20.2, z0], [1.9, 20.2, z0], [1.9, 3.4, z0], [-10, 3.4, z0]],
            "shop-2": [[1.9, 20.2, z0], [14.4, 20.2, z0], [14.4, 3.4, z0], [1.9, 3.4, z0]],
            "parking": [[-10, 3.4, z0], [9.1, 3.4, z0], [9.1, -25.0, z0], [-10, -25.0, z0]],
            "foyer": [[9.1, 3.4, z0], [14.4, 3.4, z0], [14.4, -25.0, z0], [9.1, -25.0, z0]],
        }

    elif level_id == "r1":
        add_box("Slab", (24.8, 47.6, 0.9), (2.2, -0.4, z0 - 0.45), mats["slab"], coll=coll)
        add_box("FloorOak", (24.0, 36.2, 0.12), (2.2, 0.1, z0 + 0.02), mats["oak"], coll=coll)
        add_box("BalcFloor", (19.2, 4.8, 0.12), (-0.2, -21.4, z0 + 0.02), mats["basalt"], coll=coll)
        add_box("WashFloor", (14.0, 5.6, 0.12), (-2.8, 20.4, z0 + 0.02), mats["wet_tile"], coll=coll)
        add_wall(-9.8, 23.2, -9.8, -18.6, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(14.4, 23.2, 14.4, -23.6, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(-9.8, 23.2, 14.4, 23.2, 3.6, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        for i in range(14):
            add_box("Louver", (0.16, 0.3, 6.8), (-8.8 + i * 0.95, 23.1, z0 + 3.4), mats["walnut"], coll=coll)
        add_wall(4.0, 17.4, 14.4, 17.4, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(4.0, 17.4, 4.0, 5.0, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_bed(9.6, 11.4, math.pi / 2, False, mats, z0, coll)
        add_box("Wardrobe", (1.7, 9.2, 6.6), (13.3, 11.2, z0 + 3.3), mats["walnut"], coll=coll)
        add_wall(4.0, 5.0, 9.1, 5.0, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(4.0, 5.0, 4.0, -0.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_light("POINT", (6.5, 3.4, z0 + 3.2), 110, (1.0, 0.72, 0.36), size=1.2, coll=coll)
        add_box("KitchenRun", (2.3, 11.2, 2.9), (-8.3, 5.2, z0 + 1.45), mats["quartz"], bevel=0.05, coll=coll)
        add_box("KitchenPen", (6.2, 2.3, 2.9), (-4.5, -0.2, z0 + 1.45), mats["quartz"], bevel=0.05, coll=coll)
        add_box("DiningTop", (5.8, 3.1, 0.22), (-0.5, 8.2, z0 + 2.4), mats["quartz"], bevel=0.06, coll=coll)
        add_wall(9.1, -0.2, 9.1, -18.6, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_box("LiftCore", (4.5, 4.1, 6.6), (11.75, -2.4, z0 + 3.3), mats["walnut"], bevel=0.05, coll=coll)
        add_stair(11.75, -13.8, 13, 10.2, 4.6, 7.0, mats, z0, coll)
        add_slider(-9.4, -18.6, 9.0, -18.6, 6.6, mats, z0, coll)
        add_sofa_l(-3.4, -9.4, mats, z0, coll)
        add_box("TVConsole", (0.9, 8.2, 1.35), (8.2, -9.4, z0 + 0.68), mats["walnut"], bevel=0.04, coll=coll)
        add_box("TVPanel", (0.14, 5.8, 3.2), (8.5, -9.4, z0 + 3.2), mats["oled"], coll=coll)
        add_glass_rail(-9.8, -23.6, 9.2, -23.6, 3.2, mats, z0, coll)
        add_glass_rail(-9.8, -18.6, -9.8, -23.6, 3.2, mats, z0, coll)
        add_botanical(-7.8, -21.6, z0, 1.0, mats, coll)
        spots = {
            "wash": [[-9.8, 23.2, z0], [14.4, 23.2, z0], [14.4, 17.4, z0], [-9.8, 17.4, z0]],
            "bedroom-1": [[4.0, 17.4, z0], [14.4, 17.4, z0], [14.4, 5.0, z0], [4.0, 5.0, z0]],
            "kitchen": [[-9.8, 11.5, z0], [4.0, 11.5, z0], [4.0, -1.0, z0], [-9.8, -1.0, z0]],
            "pooja": [[4.0, 5.0, z0], [9.1, 5.0, z0], [9.1, -0.2, z0], [4.0, -0.2, z0]],
            "living": [[-9.8, -1.2, z0], [8.8, -1.2, z0], [8.8, -18.6, z0], [-9.8, -18.6, z0]],
            "balcony-r1": [[-9.8, -18.6, z0], [9.2, -18.6, z0], [9.2, -23.6, z0], [-9.8, -23.6, z0]],
        }

    elif level_id == "r2":
        add_box("Slab", (24.8, 47.6, 0.9), (2.2, -0.4, z0 - 0.45), mats["slab"], coll=coll)
        add_box("FloorOak", (24.0, 37.8, 0.12), (2.2, -0.4, z0 + 0.02), mats["oak"], coll=coll)
        add_box("BalcMain", (24.4, 4.4, 0.12), (2.2, 21.2, z0 + 0.02), mats["basalt"], coll=coll)
        add_box("BalcBack", (8.2, 4.8, 0.12), (10.3, -21.4, z0 + 0.02), mats["basalt"], coll=coll)
        add_wall(-9.8, 19.0, -9.8, -23.6, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(14.4, 19.0, 14.4, -23.6, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_slider(-4.0, 19.0, 14.0, 19.0, 6.6, mats, z0, coll)
        add_glass_rail(-9.8, 23.4, 14.4, 23.4, 3.2, mats, z0, coll)
        add_wall(-4.2, 19.0, -4.2, 5.0, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(-9.8, 5.0, 14.4, 5.0, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_bed(5.4, 12.2, 0.0, True, mats, z0, coll)
        add_wall(2.4, 5.0, 2.4, -6.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(-9.8, -6.2, 9.0, -6.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_bed(-3.5, -0.5, 0.0, False, mats, z0, coll)
        add_box("LiftCore", (4.5, 4.1, 6.6), (11.75, -2.4, z0 + 3.3), mats["walnut"], bevel=0.05, coll=coll)
        add_stair(11.75, -13.8, 13, 10.2, 4.6, 7.0, mats, z0, coll)
        add_wall(6.2, -6.2, 6.2, -18.8, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(-9.8, -23.6, 6.2, -23.6, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_bed(-2.2, -18.0, -math.pi / 2, True, mats, z0, coll)
        add_slider(6.4, -18.8, 14.0, -18.8, 6.6, mats, z0, coll)
        add_glass_rail(6.2, -23.6, 14.4, -23.6, 3.2, mats, z0, coll)
        add_botanical(12.4, -21.8, z0, 0.85, mats, coll)
        spots = {
            "balcony-main": [[-9.8, 23.4, z0], [14.4, 23.4, z0], [14.4, 19.0, z0], [-9.8, 19.0, z0]],
            "master-road": [[-9.8, 19.0, z0], [14.4, 19.0, z0], [14.4, 5.0, z0], [-9.8, 5.0, z0]],
            "bedroom-mid": [[-9.8, 5.0, z0], [2.4, 5.0, z0], [2.4, -6.2, z0], [-9.8, -6.2, z0]],
            "master-back": [[-9.8, -6.2, z0], [14.4, -6.2, z0], [14.4, -23.6, z0], [-9.8, -23.6, z0]],
        }

    elif level_id == "r3":
        add_box("Slab", (24.8, 48.2, 0.9), (2.2, -0.2, z0 - 0.45), mats["slab"], coll=coll)
        add_box("OpenTerrace", (24.2, 14.2, 0.12), (2.2, 16.8, z0 + 0.02), mats["basalt"], coll=coll)
        add_box("FloorOak", (24.0, 33.8, 0.12), (2.2, -7.2, z0 + 0.02), mats["oak"], coll=coll)
        add_glass_rail(-9.8, 23.8, 14.4, 23.8, 3.2, mats, z0, coll)
        add_glass_rail(-9.8, 23.8, -9.8, 9.5, 3.2, mats, z0, coll)
        add_botanical(-7.8, 20.5, z0, 1.0, mats, coll)
        add_spiral(11.4, 6.5, 2.4, 7.6, mats, z0, coll)
        add_wall(-9.8, 9.5, -9.8, -24.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(14.4, 16.0, 14.4, -24.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_slider(-9.4, 9.5, 2.6, 9.5, 6.6, mats, z0, coll)
        add_wall(2.8, 9.5, 2.8, -6.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(-9.8, -6.2, 9.0, -6.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        for ty in (5.8, 2.6):
            add_box("TreadmillBase", (6.0, 2.2, 0.35), (-5.6, ty, z0 + 0.25), mats["bronze"], bevel=0.05, coll=coll)
            add_box("TreadmillConsole", (0.45, 2.2, 3.5), (-8.4, ty, z0 + 1.8), mats["bronze"], bevel=0.05, coll=coll)
        add_box("CinemaFloor", (15.6, 17.6, 0.14), (-2.0, -15.2, z0 + 0.08), mats["dark_wall"], coll=coll)
        add_wall(-9.8, -24.2, 14.4, -24.2, 7.2, mat=mats["dark_wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_box("CinemaScreen", (11.5, 0.25, 4.8), (-2.2, -7.0, z0 + 3.9), mats["screen"], coll=coll)
        for ry in (-13.5, -19.2):
            for rx in (-6.4, -2.2, 2.0):
                add_box("ReclinerSeat", (2.7, 3.3, 1.15), (rx, ry, z0 + 0.8), mats["leather"], bevel=0.25, coll=coll)
                add_box("ReclinerBack", (2.7, 0.78, 2.2), (rx, ry - 1.25, z0 + 1.9), mats["leather"], bevel=0.22, coll=coll)
        add_box("LiftCore", (4.5, 4.1, 6.6), (11.75, -2.4, z0 + 3.3), mats["walnut"], bevel=0.05, coll=coll)
        add_stair(11.75, -13.8, 13, 10.2, 4.6, 7.0, mats, z0, coll)
        spots = {
            "open-terrace": [[-9.8, 23.8, z0], [14.4, 23.8, z0], [14.4, 9.5, z0], [-9.8, 9.5, z0]],
            "gym": [[-9.8, 9.5, z0], [2.8, 9.5, z0], [2.8, -6.2, z0], [-9.8, -6.2, z0]],
            "cinema": [[-9.8, -6.2, z0], [9.2, -6.2, z0], [9.2, -24.2, z0], [-9.8, -24.2, z0]],
        }

    elif level_id == "r4":
        add_box("Slab", (24.8, 48.2, 0.9), (2.2, -0.2, z0 - 0.45), mats["slab"], coll=coll)
        add_box("LowerDeck", (24.2, 14.2, 0.14), (2.2, 16.8, z0 + 0.02), mats["wet_tile"], coll=coll)
        add_box("UpperDeck", (23.0, 34.0, 0.28), (2.2, -7.2, z0 + 0.15), mats["basalt"], coll=coll)
        add_glass_rail(-9.8, 23.8, 14.4, 23.8, 3.1, mats, z0, coll)
        add_wall(-9.8, 23.8, -9.8, -24.2, 3.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(14.4, 23.8, 14.4, -24.2, 3.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(-9.8, -24.2, 14.4, -24.2, 3.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(6.2, 9.5, 14.2, 9.5, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(6.2, 9.5, 6.2, -3.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_wall(6.2, -3.2, 14.2, -3.2, 7.2, mat=mats["wall"], cap_mat=mats["wall_cut"], z0=z0, coll=coll)
        add_box("LiftCore", (4.5, 4.1, 6.6), (11.75, 0.5, z0 + 3.3), mats["walnut"], bevel=0.05, coll=coll)
        add_spiral(8.8, 5.8, 2.2, 7.0, mats, z0, coll)
        px, py = -2.2, -9.5
        for cx in (-7.5, 3.1):
            for cy in (-2.5, -16.5):
                add_box("PergolaCol", (0.42, 0.42, 7.4), (px + cx, py + cy, z0 + 3.7), mats["bronze"], coll=coll)
        for i in range(13):
            add_box("PergolaSlat", (11.4, 0.24, 0.28), (px - 2.2, py - 3.0 - i * 1.05, z0 + 7.4), mats["oak"], coll=coll)
        add_sofa_l(-2.5, -12.0, mats, z0, coll)
        add_botanical(-7.2, -3.2, z0 + 0.2, 1.15, mats, coll)
        add_botanical(9.8, -18.8, z0 + 0.2, 1.1, mats, coll)
        spots = {
            "lower-terrace": [[-9.8, 23.8, z0], [14.4, 23.8, z0], [14.4, 9.5, z0], [-9.8, 9.5, z0]],
            "sky-terrace": [[-9.8, 9.5, z0], [14.4, 9.5, z0], [14.4, -24.2, z0], [-9.8, -24.2, z0]],
        }
    return spots


def aim_camera(cam, pos, target, lens=50):
    cam.location = Vector(pos) * FT
    direction = (Vector(target) - Vector(pos)) * FT
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.data.type = "PERSP"
    cam.data.lens = lens


def project_spots(cam, spots):
    sc = bpy.context.scene
    out = {}
    for sid, pts in spots.items():
        poly = []
        for wx, wy, wz in pts:
            co = world_to_camera_view(sc, cam, Vector((wx * FT, wy * FT, wz * FT)))
            poly.append([round(co.x, 4), round(1.0 - co.y, 4)])
        cx = sum(p[0] for p in poly) / len(poly)
        cy = sum(p[1] for p in poly) / len(poly)
        out[sid] = {"poly": poly, "c": [round(cx, 4), round(cy, 4)]}
    return out


def render_dollhouse(level_id, args):
    clear_scene()
    setup_cycles(args.samples, args.width, args.height)
    mats = get_mats()
    make_world((0.012, 0.018, 0.030), strength=0.62)
    add_box("MistFloor", (340, 340, 0.2), (0, 0, -1.1), mats["mist"])
    # Warm golden architectural key + cool rim sky
    add_light("AREA", (-42, 32, 54), 16500, (1.0, 0.89, 0.74), size=24, rot=(math.radians(38), 0, math.radians(-130)))
    add_light("AREA", (44, -28, 38), 6800, (0.64, 0.78, 1.0), size=26, rot=(math.radians(48), 0, math.radians(52)))

    spots = build_level(level_id, mats)
    cd = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    aim_camera(cam, (-60, -64, 68), (2.2, -0.4, 2.0), lens=46)

    out_path = os.path.join(args.out, f"plan-{level_id}.jpg")
    bpy.context.scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print("[Done]", out_path)
    return project_spots(cam, spots)


def render_pano(room_id, args):
    clear_scene()
    setup_cycles(max(48, args.samples // 2), args.pano_width, args.pano_width // 2)
    mats = get_mats()
    make_world((0.02, 0.032, 0.058), strength=0.9)

    # Furnished architectural interior tailored per room
    if room_id == "living":
        add_box("Floor", (16, 18, 0.2), (0, 0, -0.1), mats["oak"])
        add_box("Ceil", (16, 18, 0.3), (0, 0, 10.4), mats["wall_cut"])
        add_box("Cove", (14.4, 0.25, 0.14), (0, 8.2, 10.1), mats["glow_warm"])
        add_wall(-8, -9, -8, 9, 10.4, mat=mats["wall"], cap_mat=mats["wall_cut"])
        add_wall(8, -9, 8, 9, 10.4, mat=mats["wall"], cap_mat=mats["wall_cut"])
        add_wall(-8, -9, 8, -9, 10.4, mat=mats["wall"], cap_mat=mats["wall_cut"])
        add_slider(-7.2, 9, 7.2, 9, 9.6, mats)
        add_botanical(-4.2, 12.2, 0, 1.15, mats)
        add_botanical(4.5, 12.5, 0, 1.0, mats)
        add_sofa_l(-1.5, -1.5, mats)
        add_box("TVPanel", (0.8, 8.0, 9.0), (7.3, 0, 4.5), mats["walnut"])
        add_box("TV", (0.16, 6.2, 3.6), (6.8, 0, 4.4), mats["oled"])
        cam_loc = (0.0, 0.8, 5.1)
    elif room_id == "cinema":
        add_box("Floor", (15, 18, 0.2), (0, 0, -0.1), mats["basalt"])
        add_box("Ceil", (15, 18, 0.3), (0, 0, 10.2), mats["dark_wall"])
        add_wall(-7.5, -9, -7.5, 9, 10.2, mat=mats["dark_wall"], cap_mat=mats["dark_wall"])
        add_wall(7.5, -9, 7.5, 9, 10.2, mat=mats["dark_wall"], cap_mat=mats["dark_wall"])
        add_wall(-7.5, -9, 7.5, -9, 10.2, mat=mats["dark_wall"], cap_mat=mats["dark_wall"])
        add_wall(-7.5, 9, 7.5, 9, 10.2, mat=mats["dark_wall"], cap_mat=mats["dark_wall"])
        add_box("Screen", (11.8, 0.25, 5.8), (0, 8.2, 4.8), mats["screen"])
        for ry in (0.5, -4.5):
            for rx in (-4.2, 0, 4.2):
                add_box("Seat", (2.8, 3.2, 1.2), (rx, ry, 0.8), mats["leather"], bevel=0.25)
                add_box("Back", (2.8, 0.8, 2.3), (rx, ry - 1.2, 2.0), mats["leather"], bevel=0.22)
        for y in (-5.5, -1.8, 1.9, 5.6):
            add_box("SconceL", (0.18, 0.26, 8.0), (-7.0, y, 4.2), mats["glow_warm"])
            add_box("SconceR", (0.18, 0.26, 8.0), (7.0, y, 4.2), mats["glow_warm"])
        add_light("AREA", (0, 6.2, 5.0), 420, (0.45, 0.65, 1.0), size=8.0, rot=(math.radians(90), 0, 0))
        cam_loc = (0.0, -2.5, 5.0)
    elif room_id == "master":
        add_box("Floor", (16, 15, 0.2), (0, 0, -0.1), mats["oak"])
        add_box("Ceil", (16, 15, 0.3), (0, 0, 10.0), mats["wall_cut"])
        add_wall(-8, -7.5, -8, 7.5, 10.0, mat=mats["wall"], cap_mat=mats["wall_cut"])
        add_wall(8, -7.5, 8, 7.5, 10.0, mat=mats["wall"], cap_mat=mats["wall_cut"])
        add_wall(-8, -7.5, 8, -7.5, 10.0, mat=mats["wall"], cap_mat=mats["wall_cut"])
        add_slider(-7.2, 7.5, 7.2, 7.5, 9.2, mats)
        add_bed(0, -2.8, math.pi, True, mats)
        add_box("Wardrobe", (1.8, 9.5, 9.2), (6.9, 0, 4.6), mats["walnut"])
        cam_loc = (0.0, 2.2, 5.0)
    else:  # shop
        add_box("Floor", (12, 18, 0.2), (0, 0, -0.1), mats["oak"])
        add_box("Ceil", (12, 18, 0.3), (0, 0, 10.5), mats["wall_cut"])
        add_wall(-6, -9, -6, 9, 10.5, mat=mats["wall"], cap_mat=mats["wall_cut"])
        add_wall(6, -9, 6, 9, 10.5, mat=mats["wall"], cap_mat=mats["wall_cut"])
        add_wall(-6, -9, 6, -9, 10.5, mat=mats["wall"], cap_mat=mats["wall_cut"])
        add_slider(-5.4, 9, 5.4, 9, 9.6, mats)
        add_box("Counter", (7.4, 2.2, 3.0), (0, -2.5, 1.5), mats["quartz"], bevel=0.06)
        add_box("ShelfL", (0.8, 12.0, 9.0), (-5.2, 0, 4.5), mats["walnut"])
        add_box("ShelfR", (0.8, 12.0, 9.0), (5.2, 0, 4.5), mats["walnut"])
        add_light("AREA", (0, 0, 9.8), 650, (1.0, 0.87, 0.66), size=6.0)
        cam_loc = (0.0, 2.4, 5.2)

    cd = bpy.data.cameras.new("PanoCam")
    cd.type = "PANO"
    cd.panorama_type = "EQUIRECTANGULAR"
    cam = bpy.data.objects.new("PanoCam", cd)
    cam.location = Vector(cam_loc) * FT
    cam.rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam

    out_path = os.path.join(args.out, f"pano-{room_id}.jpg")
    bpy.context.scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print("[Done pano]", out_path)


def main():
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    only = [s.strip() for s in args.only.split(",") if s.strip()]
    metrics = {}
    for lid in ("g", "r1", "r2", "r3", "r4"):
        if only and lid not in only:
            continue
        metrics[lid] = render_dollhouse(lid, args)

    if not args.skip_panos:
        for room in ("living", "cinema", "master", "shop"):
            if only and f"pano-{room}" not in only:
                continue
            render_pano(room, args)

    with open(os.path.join(args.out, "mr_narayan_metrics.json"), "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)
    print("[Complete] All Cycles renders saved to:", args.out)


if __name__ == "__main__":
    main()
