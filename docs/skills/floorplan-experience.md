---
name: floorplan-experience
description: Turn any floor plan into a cinematic interactive property website - intro film over the clouds, clickable façade, floors lifting away to a 3D cutaway plan on a dark misty stage, and 360° room tours, in a dark editorial serif style. Use this skill whenever the user shares a floor plan, blueprint, unit layout or building render and wants a website, showcase, virtual tour, walkthrough or sales presentation from it, or asks for "the same style as the Résidence site", even if they do not name the skill.
---

# Floor plan experience

Builds a static site from a `project.json` and a folder of media. The engine and stylesheet are finished: **do not rewrite them for a new project**. The work is in producing good media, tracing hotspots and checking the result.

## The journey
Overture (loader, name rises letter by letter) → intro film → façade with clickable floors → floor-lift film → cutaway plan with room pins → zoom into a 360° room → back out the same way. Without a façade, it opens straight on the plan.

## Workflow

### 1. Take stock
Find what the user gave: plan drawing(s), façade or exterior render, room renders, 360° panoramas, films, project name, level codes, room names, language. Read every plan carefully and list, per level: rooms, doors, windows, balconies, stairs, lift. Ask one question only if the plan is unreadable or it is unclear which drawing belongs to which level.

### 2. Choose the tier
State it to the user before building.

| Tier | Needs | Result |
|---|---|---|
| A. Plan only | plan image(s) | Styled plan with room pins. No generator needed. |
| B. Stills | + cutaway render, façade, panoramas | Full navigation with crossfades |
| C. Cinematic | + intro and level films | The complete reference experience |

Missing media never blocks a build: each is optional except one plan image per level. Never present a placeholder or another room's panorama as the real room without saying so.

### 3. Produce missing media
Read `references/asset-prompts.md`. Use whatever image or video generator is connected. Check model options and cost, then get the user's approval before spending credits. With no generator, give the user the filled-in prompts and build Tier A now.

### 4. Normalise media
```bash
python scripts/prepare_media.py image raw/facade.png media/facade.jpg
python scripts/prepare_media.py image raw/plan.png media/plan-1.jpg --pad
python scripts/prepare_media.py pano raw/living.png media/living-360.jpg
python scripts/prepare_media.py video raw/up1.mp4 media/up1.mp4
python scripts/prepare_media.py reverse media/up1.mp4 media/down1.mp4
```
Normalise **before** tracing: coordinates refer to the 16:9 output.

### 5. Write project.json
Copy `examples/residence.project.json` (the original 4-level building) and edit. Paths are relative to the file.

```json
{
  "name": "Maison Verde",
  "tagline": "An architectural experience",
  "intro": "media/intro.mp4",
  "facade": {"image": "media/facade.jpg"},
  "levels": [{
    "code": "R+1",
    "plan": "media/plan-1.jpg",
    "up": "media/up1.mp4",
    "down": "media/down1.mp4",
    "facade": {"poly": [[0.28,0.56],[0.73,0.56],[0.73,0.78],[0.28,0.78]], "center": [0.5,0.67]},
    "rooms": [{"label": "Living", "pano": "media/living-360.jpg",
               "poly": [[0.31,0.40],[0.46,0.23],[0.57,0.45],[0.47,0.59]], "center": [0.45,0.42]}]
  }]
}
```
List levels from lowest to highest. `intro`, `facade`, `up`, `down`, `pano` and `rooms` may be omitted. Optional `copy` overrides captions, each `[eyebrow, title, sub]`, keys `intro, facade, up, down, plan, pano`; `*words*` become italic. A `copy` entry applies to every level.

### 6. Trace hotspots
```bash
python scripts/hotspots.py grid media/plan-1.jpg grid.png     # view it, read coordinates
python scripts/hotspots.py check project.json check/          # view every overlay
```
Points are `[x, y]` fractions of the frame, origin top left. Follow the floor edges of each room (on a cutaway, a skewed shape, not a rectangle). Put `center` on open floor so the pin hides nothing, and keep pins at least 0.06 apart. On the façade, trace one band per floor, with bands that do not overlap. **View every check image and fix before building.** Guessed coordinates are the most common failure.

### 7. Build and verify
```bash
python scripts/build.py project.json site
python -m http.server -d site 8000
```
It must be served over HTTP: opening the file directly blocks 360° textures. If a headless browser is available, walk the whole journey and screenshot façade hover, plan, a room, and a 390px-wide view. Check:
- no console errors
- façade still matches the first frame of each `up` film, plan still matches its last frame (otherwise it jumps)
- hotspots sit on their rooms at desktop and phone widths
- the panorama has no visible seam and the horizon is level

### 8. Deliver
Zip `site/`. Any static host works. Tell the user the tier reached, which media are generated illustrations (not surveyed or to scale), and what is still missing.

## Rules that keep the style
Change content, not design. If the user asks for a restyle, edit the `:root` tokens first and read `references/design-system.md`. Read `references/interaction.md` before touching `app.js`.


---

# Reference 1 — Asset Prompts (eferences/asset-prompts.md)

# Media prompts
Fill `{…}` from the plan. Generate in this order, because each image is the reference for the next. Keep one material palette everywhere: light oak, off-white plaster, travertine, linen, dark bronze window frames.

## 1. Cutaway plan (per distinct level) - 16:9, attach the drawing
> Photorealistic isometric cutaway 3D render of exactly this floor plan. Keep every wall, door, window, balcony and stair in the same position and proportion. Roof removed, walls cut at full height with cream tops. Furnished: {room list with contents}. Light oak floors, off-white walls. The model floats centred, filling about 45% of the frame width, on a deep navy background with soft blue-grey mist and one soft shadow to the lower right. Camera 35° above, rotated 45°. No text, labels, dimensions or people.

Compare with the drawing wall by wall. Regenerate if rooms are moved, added, mirrored or lost.

## 2. Façade - 16:9
> Straight-on frontal architectural photograph of a {N}-storey residence over {ground floor}, each floor clearly readable as its own horizontal band. Window and balcony positions follow {plans}. Stone and warm plaster, glass balustrades, planting, neighbouring buildings and street trees framing both sides, soft late-afternoon light, a few small people. Building centred, fully in frame. No text.

Count the floors. The count must equal the number of levels.

## 3. Panoramas (per room) - 2:1, attach the cutaway
> Seamless 360° equirectangular interior panorama, 2:1, of the {room} in this apartment. Camera at 1.5m in the middle of the room, level horizon. {exact walls clockwise: windows, doors, furniture}. Same materials as the reference. Left and right edges join continuously. Warm soft daylight. No people or text.

Put the best view in the centre. Check the seam by placing the two edges side by side. Check that doors and windows match the plan.

## 4. Intro film - 16:9, about 4.5s, end frame = final façade image
> One continuous aerial shot: begins above soft white clouds, descends through mist over a low city, glides down to street level and settles exactly on the frontal view of the building. Smooth, no cuts.

## 5. Level films (per level) - 16:9, about 5s
Start frame = final façade image; end frame = that level's final cutaway image.
> Locked, elegant architectural animation. The floors of the building separate vertically. Floor {n} glides out to the centre while the city dissolves into deep navy mist. Its ceiling slab lifts away and fades, revealing the furnished interior. Settle perfectly still. No cuts, no new objects, no text.

If the model cannot take both end frames, make two clips (façade → closed floor slab, slab → cutaway) and concatenate with ffmpeg. Make `down` films with `prepare_media.py reverse`; do not generate them.

## Honesty
Generated renders are illustrations. Geometry can drift, so have the user confirm them against the drawing before they are used to sell property.


---

# Reference 2 — Design System (eferences/design-system.md)

# Design system
The feeling: a quiet gallery at dusk. One lit exhibit on a near-black wall, small museum-label type.

## Colour
| Token | Value | Use |
|---|---|---|
| --bg | #0e1117 | page; also the padding colour for plans |
| --bg-deep | #0a0c10 | hover dimming |
| --ink | #ebe6dd | primary text, active rules |
| --ink-2 | #a9a69f | secondary |
| --ink-3 | #6c6e72 | inactive |
| --stone | #d3c6b1 | italic accent |
| --line / --line-2 | ink at 10% / 22% | hairlines |

No saturated accent colour. Warmth comes from the renders (oak, travertine, linen).

## Type
- Instrument Serif: titles, level codes, chapter numerals. Italic for the emphasised half of a title ("The plan, *laid open*").
- Hanken Grotesk 300-600: everything else. Labels are 9-11px, uppercase, tracking 0.26-0.42em.

## Layout
Header (68px): brand and back button, numbered chapters centred. Stage: 16:9, max 1280px, edges feathered by a mask so it melts into the page. Caption (104px): eyebrow and title, one-line sentence, level index. Plan views add an inner vignette. A 4.5% film grain covers everything. Portrait phones have their own rules in style.css.

## Motion
Easing `cubic-bezier(.22,.8,.24,1)`. Text fades up 6px. Hairlines draw from the left. Nothing bounces. Still/film crossfade 0.26-0.34s; room zoom 2.6x over 0.76s.

## Hover language
Façade: rest of the image dims, outline appears, level number tick on the left, leader line and tag on the right. Plan: breathing ring and dot, frosted label; on hover the ring grows and the room outlines.

## Voice
Short, calm, architectural. Title = four or five words with an italic turn; sentence = one instruction or observation. No exclamation marks or sales language. Translate all strings together, including those hard-coded in app.js (chapters, back button, viewer hints).


---

# Reference 3 — Interaction & Engine Notes (eferences/interaction.md)

# Interaction and engine notes
Scenes: loading → intro → facade → up → plan → pano → plan → down → facade.
`busy` blocks input during a transition. Keep it set on every new async path.

| Behaviour | Detail |
|---|---|
| Loader | at least 1.9s; waits for stills, up to 15s for the intro film |
| Film start | play from 0, fade stills out 260ms |
| Film end | target still fades in 340ms before the end |
| Down films | played at 1.12x |
| Film fails, blocked, reduced motion | crossfade instead |
| Hover on a floor | preloads its film |
| Room | plan scales 2.6x toward the pin, viewer fades in over it |
| Viewer | drag with inertia, pinch/wheel fov 35-95, arrows and +/-, slow auto-rotate until touched |
| Keys | Escape goes back one step; hotspots are focusable, Enter/Space activate |

Hotspot coordinates are fractions of a 16:9 frame; `map()` corrects for object-fit cover cropping on narrower stages. On phones the sides are cropped, so keep the building and plan inside the middle 60% of the width.

Films are fetched as blobs so seeking works on simple servers. The viewer is a WebGL shader with no library; yaw 180° (image centre) is the opening view, so put each room's best angle in the middle of its panorama.

Differences from the original React site: rebuilt in plain JavaScript; autoplay refusal falls back to a crossfade (no "Begin" button); fullscreen labels use simple text glyphs.


---

# Bundled Files Inside `floorplan-experience.skill`

- `scripts/prepare_media.py` — normalizes images, panoramas, and videos (and reverses `up` films into `down` films)
- `scripts/hotspots.py` — draws coordinate grids and checks polygon overlays
- `scripts/build.py` — builds static `site/` from `project.json`
- `examples/residence.project.json` — sample 4-level building config
- `assets/template/index.html`, `app.js`, `style.css` — pre-built plain-JS WebGL panorama engine & editorial obsidian stylesheet