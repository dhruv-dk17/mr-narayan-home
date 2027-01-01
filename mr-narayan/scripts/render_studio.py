import argparse, json, os
import numpy as np
from PIL import Image, ImageFilter
from playwright.sync_api import sync_playwright

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
URL = "http://127.0.0.1:8765/mr-narayan/scripts/studio_render.html"

def make_mist_bg(w=1920, h=1080, seed=42):
    rng = np.random.default_rng(seed)
    # Multi-octave smooth mist matching residence2/media/plan-a.jpg (#0e1117 -> #1f2e45 cloud)
    yy, xx = np.mgrid[0:h, 0:w]
    nx = (xx - w * 0.5) / (w * 0.44)
    ny = (yy - h * 0.5) / (h * 0.46)
    rad = np.exp(-(nx * nx * 0.9 + ny * ny * 1.15))

    acc = np.zeros((h, w), dtype=np.float32)
    for scale, weight in [(16, 0.42), (32, 0.30), (64, 0.18), (128, 0.10)]:
        gh, gw = max(2, h // scale), max(2, w // scale)
        noise = rng.random((gh, gw), dtype=np.float32)
        up = np.array(Image.fromarray((noise * 255).astype(np.uint8)).resize((w, h), Image.Resampling.BICUBIC), dtype=np.float32) / 255.0
        acc += up * weight

    cloud = np.clip((acc - 0.35) * 1.55, 0.0, 1.0) * rad
    bg = np.zeros((h, w, 3), dtype=np.float32)
    base = np.array([14.0, 17.0, 23.0])        # #0e1117
    mist = np.array([40.0, 56.0, 79.0])        # atmospheric midnight slate mist
    for c in range(3):
        bg[:, :, c] = base[c] + (mist[c] - base[c]) * cloud * 0.92
    return Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8), "RGB")

def composite_dollhouse(raw_rgba_path, out_jpg_path, w=1920, h=1080):
    fg = Image.open(raw_rgba_path).convert("RGBA").resize((w, h), Image.Resampling.LANCZOS)
    bg = make_mist_bg(w, h)
    # Soft cast floor shadow matching 3/4 warm key light (offset down-right)
    alpha = fg.split()[3]
    shad = Image.new("RGBA", (w, h), (4, 6, 10, 0))
    shad_mask = Image.new("L", (w, h), 0)
    shad_mask.paste(alpha, (26, 20))
    shad_mask = shad_mask.filter(ImageFilter.GaussianBlur(28))
    shad_arr = (np.array(shad_mask, dtype=np.float32) * 0.56).astype(np.uint8)
    shad.putalpha(Image.fromarray(shad_arr))
    out = Image.alpha_composite(bg.convert("RGBA"), shad)
    out = Image.alpha_composite(out, fg).convert("RGB")
    out.save(out_jpg_path, quality=94, optimize=True)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--test-r1", action="store_true")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--out", default=r"d:\3dhome final 2\mr-narayan\public\media")
    args = ap.parse_args()

    os.makedirs(args.out, exist_ok=True)
    tmp_dir = os.path.join(args.out, "_tmp")
    os.makedirs(tmp_dir, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=EDGE,
            headless=True,
            args=["--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": 2560, "height": 1440})
        page.on("pageerror", lambda e: print("PAGEERR:", e))
        page.on("console", lambda m: m.type == "error" and print("CONERR:", m.text))
        page.goto(URL, wait_until="networkidle")
        page.wait_for_function("() => window.__studioReady === true", timeout=15000)

        levels = ["r1"] if args.test_r1 else ["g", "r1", "r2", "r3", "r4"]
        projected = {}
        for lid in levels:
            spots = page.evaluate(f"() => window.renderDollhouse('{lid}', [-62, 72, 66], [2.2, 1.8, 0.4])")
            projected[lid] = spots
            raw = os.path.join(tmp_dir, f"plan-{lid}-raw.png")
            page.screenshot(path=raw)
            out_jpg = (
                r"C:\Users\NILAXI\.gemini\antigravity\brain\51a01b46-84da-4669-89d2-ef8c73ebca48\scratch\test_plan_r1.jpg"
                if args.test_r1
                else os.path.join(args.out, f"plan-{lid}.jpg")
            )
            Image.open(raw).convert("RGB").resize((1920, 1080), Image.Resampling.LANCZOS).save(out_jpg, quality=94, optimize=True)
            print("Saved", out_jpg)

        if args.all:
            # Render 3D Main Road Frontage dusk elevation (1344x756 + glow layer)
            mf_spots = page.evaluate("() => window.renderMainFacade(false)")
            projected["facade_main"] = mf_spots
            raw_mf = os.path.join(tmp_dir, "facade-main-raw.png")
            page.screenshot(path=raw_mf)
            mf_img = Image.open(raw_mf).convert("RGB").resize((1344, 756), Image.Resampling.LANCZOS)
            # Soft feather into #0e1117 obsidian edges matching facade.jpg
            arr = np.array(mf_img, dtype=np.float32)
            yy, xx = np.mgrid[0:756, 0:1344]
            mask_x = np.clip(1.0 - np.abs((xx - 672.0) / 610.0) ** 3.2, 0.0, 1.0)
            mask_y = np.clip(1.0 - np.abs((yy - 388.0) / 365.0) ** 4.0, 0.0, 1.0)
            vign = (mask_x * mask_y)[:, :, None]
            bg0 = np.array([14.0, 17.0, 23.0], dtype=np.float32)
            mf_out = Image.fromarray(np.clip(bg0 + (arr - bg0) * vign, 0, 255).astype(np.uint8), "RGB")
            mf_jpg = os.path.join(args.out, "facade-main.jpg")
            mf_out.save(mf_jpg, quality=94, optimize=True)
            # Nocturnal glow layer for hovered level windows
            glow_arr = arr.copy()
            glow_arr[:, :, 0] = np.clip(glow_arr[:, :, 0] * 1.48 + 24, 0, 255)
            glow_arr[:, :, 1] = np.clip(glow_arr[:, :, 1] * 1.28 + 12, 0, 255)
            glow_arr[:, :, 2] = np.clip(glow_arr[:, :, 2] * 0.96, 0, 255)
            Image.fromarray(np.clip(bg0 + (glow_arr - bg0) * vign, 0, 255).astype(np.uint8), "RGB").save(
                os.path.join(args.out, "facade-main-glow.jpg"), quality=92, optimize=True
            )
            print("Saved", mf_jpg)

            # Render 4096x2048 360° equirectangular interior panoramas (at 2048x1024 fast sharp -> 4096x2048)
            page.set_viewport_size({"width": 2560, "height": 1280})
            for room in ["shop", "living", "master", "cinema", "terrace"]:
                page.evaluate(f"() => window.renderPano360('{room}')")
                raw = os.path.join(tmp_dir, f"pano-{room}.png")
                page.screenshot(path=raw)
                out_jpg = os.path.join(args.out, f"pano-{room}.jpg")
                Image.open(raw).convert("RGB").resize((3840, 1920), Image.Resampling.LANCZOS).save(out_jpg, quality=92, optimize=True)
                print("Saved pano", out_jpg)
            json.dump(projected, open(os.path.join(args.out, "dollhouse_metrics.json"), "w"), indent=2)

        browser.close()

if __name__ == "__main__":
    main()
