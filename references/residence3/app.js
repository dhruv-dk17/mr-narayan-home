import config from './config.js';
import { FLOORS, SLABS, ROOMS, PLAN, LIGHT, DAY, NIGHT } from './data.js';

const $ = id => document.getElementById(id);
const root = document.documentElement;
const stage = $('stage'), camera = $('camera'), plane = $('plane'), film = $('film'), facade = $('facade');
const haze = $('haze'), title = $('title'), marks = $('marks'), pins = $('pins'), floors = $('floors'), tourBox = $('tour');
const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8], SVG = 'http://www.w3.org/2000/svg';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = () => matchMedia('(pointer: coarse)').matches;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const points = s => s.split(' ').map(p => p.split(',').map(Number));
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

/* ───────── Wording ───────── */

const t = {
  page: 'eight floors to explore',
  pick: 'Eight floors. Choose yours.',
  pickMore: 'The building opens onto the plan of the floor you choose.',
  floor: n => `Floor ${n}`,
  plan: 'Two bedrooms, a living room open to the kitchen, and a terrace.',
  planHint: 'Choose a room to view it in 360°.',
  planAlt: n => `3D plan of floor ${n}: two bedrooms, a living room open to the kitchen, a bathroom and a terrace`,
  rooms: { 'living-room': 'Living room', 'bedroom-1': 'Bedroom 1', 'bedroom-2': 'Bedroom 2' },
  look: touch => `Drag to look around, ${touch ? 'pinch' : 'scroll'} to zoom.`,
  typical: 'Typical view: the interior may vary from floor to floor.',
  back: 'Building', backPlan: n => `Floor ${n} plan`,
  opening: n => `Loading floor ${n}`,
  facts: { area: 'Area', price: 'Price', status: 'Status' }, states: { available: 'Available', reserved: 'Reserved', sold: 'Sold' },
  contact: 'Contact us',
  ask: n => (n ? `Hello, I would like information about the apartment on floor ${n}.` : 'Hello, I would like information about the residence.'),
  floorsNav: 'Floors', roomsNav: 'Rooms', zoomIn: 'Zoom in', zoomOut: 'Zoom out', view: r => `360° view: ${r}`,
};

/* ───────── Address: #/floor-5/living-room ───────── */

function parse() {
  const m = /^#\/floor-([1-8])(?:\/(living-room|bedroom-1|bedroom-2))?$/.exec(location.hash);
  return m ? { view: m[2] ? 'room' : 'plan', level: +m[1], room: m[2] || null } : { view: 'facade', level: null, room: null };
}
const path = s => (s.view === 'facade' ? '#/' : `#/floor-${s.level}${s.view === 'room' ? `/${s.room}` : ''}`);
const parent = s => (s.view === 'room' ? { view: 'plan', level: s.level } : { view: 'facade' });

/* ───────── Page light ───────── */

const pair = h => [h.slice(0, 6), h.slice(6)].map(c => [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)));
const TRACK = Object.fromEntries(Object.entries(LIGHT).map(([n, s]) => [n, s.split(' ').map(pair)]));
const REST = { facade: pair(DAY), plan: pair(NIGHT), room: pair('d8cec4e6ddd2') };
const blend = (a, b, k) => a.map((c, i) => c.map((v, j) => v + (b[i][j] - v) * k));
const lin = v => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const lum = c => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
let light = REST.facade;

function setLight(l) {
  light = l;
  const [sky, ground] = l.map(c => `rgb(${c.map(Math.round).join(' ')})`);
  root.style.setProperty('--sky', sky);
  root.style.setProperty('--ground', ground);
  const ink = lum(l[0]) > .26 ? 'day' : 'night';   // where dark and light text read equally well
  if (root.dataset.ink !== ink) root.dataset.ink = ink;
}
function trackAt(n, k) {
  const s = TRACK[n], x = clamp(k) * (s.length - 1), i = Math.min(s.length - 2, Math.floor(x));
  return blend(s[i], s[i + 1], x - i);
}
function tintBrowser(view) {             // browser bar on phones
  const c = view === 'room' ? light[0] : pad.getImageData(AW / 2, 0, 1, 1).data;
  document.querySelector('meta[name=theme-color]').content = `rgb(${[c[0], c[1], c[2]].map(Math.round)})`;
}

/* ───────── Framing: the picture keeps one size and one place, from the façade to the plan ───────── */

let tallest = 0;
function reserve(fresh) {                // on phones the caption row is as tall as its longest text, so nothing moves when the text changes
  if (matchMedia('(min-aspect-ratio: 13/10) and (min-width: 560px)').matches) return;
  const box = $('caption'), lines = [...box.children].filter(e => e.id !== 'rooms'), filled = n => Object.values(config.floors?.[n] || {}).some(Boolean);
  const views = [{ view: 'facade' }, ...LEVELS.filter(n => n === 1 || filled(n)).map(level => ({ view: 'plan', level })), { view: 'room', level: 1, room: 'living-room' }];
  tallest = Math.max(fresh ? 0 : tallest, ...views.map(v => { write(v); return Math.max(...lines.map(e => e.getBoundingClientRect().bottom)) - box.getBoundingClientRect().top; }));
  write(state);
  root.style.setProperty('--caption', `${Math.ceil(tallest)}px`);
}
function layout() {
  const w = plane.offsetWidth, h = w * 9 / 16;
  if (!w) return;
  root.style.setProperty('--u', 1600 / w);   // units of the drawings per pixel, for lines of constant width
  const s = stage.getBoundingClientRect(), b = document.body.getBoundingClientRect(), kx = AW / b.width, ky = AH / b.height;
  cols = spread(AW, (s.left - b.left + plane.offsetLeft - w / 2) * kx, w * kx, TW);
  rows = spread(AH, (s.top - b.top + plane.offsetTop - h / 2) * ky, h * ky, TH);
  if (!run) settle(state);
}

/* ───────── The air around the picture ─────────
   media/air.webp: the sky of each film, cleared of every object, as 25 samples of 8 x 9 points per floor.
   It is extended to the edges of the page, so the picture sits in it with no visible frame.
   Computed point by point, to look the same in every browser. */

const TW = 8, TH = 9, STEPS = 24, AW = 96, AH = 54;
const sheet = (width, height) => el('canvas', { width, height }).getContext('2d', { willReadFrequently: true });
const pad = sheet(AW, AH), air = $('air').getContext('2d'), page = pad.createImageData(AW, AH).data.fill(255);
const sky = new Image();
let cols = null, rows = null, tones = null;
sky.onload = () => {
  const c = sheet(sky.naturalWidth, sky.naturalHeight);
  c.drawImage(sky, 0, 0);
  tones = c.getImageData(0, 0, sky.naturalWidth, sky.naturalHeight).data;
  if (!run) layout();
};
sky.src = 'media/air.webp';
const reach = d => .6 * (1 - Math.exp(-d / .6));   // past the edge, the slope of the sky fades out gently
function spread(size, from, length, cells) {       // for each point of the page: [sample, share of the next one]
  return Array.from({ length: size }, (_, p) => {
    const u = (p + .5 - from) / length * cells - .5, last = cells - 1;
    if (u <= 0) return [0, -reach(-u)];
    if (u >= last) return [last - 1, 1 + reach(u - last)];
    return [Math.floor(u), u % 1];
  });
}
function extend(level, k, alpha = 1) {   // k = 0: façade, k = 1: plan of the floor
  if (!cols || !tones) return;
  const s = clamp(k) * STEPS, i = Math.min(STEPS - 1, Math.floor(s)), f = s - i, line = TW * (STEPS + 1) * 4;
  const at = (r, c, v) => { const o = (((level || 1) - 1) * TH + r) * line + (i * TW + c) * 4 + v; return tones[o] + (tones[o + TW * 4] - tones[o]) * f; };
  const band = new Float32Array(TW * 3);
  for (let y = 0, o = 0; y < AH; y++) {
    const [r, a] = rows[y];
    for (let c = 0; c < TW; c++) for (let v = 0; v < 3; v++) { const m = at(r, c, v); band[c * 3 + v] = m + (at(r + 1, c, v) - m) * a; }
    for (let x = 0; x < AW; x++, o += 4) {
      const [c, b] = cols[x];
      for (let v = 0; v < 3; v++) { const m = band[c * 3 + v]; page[o + v] = m + (band[c * 3 + 3 + v] - m) * b; }
    }
  }
  pad.putImageData(new ImageData(page, AW, AH), 0, 0);
  air.globalAlpha = alpha; air.drawImage(pad.canvas, 0, 0);
}
const settle = (s, alpha) => { if (s.view !== 'room') extend(s.level, s.view === 'plan' ? 1 : 0, alpha); };

/* ───────── Pictures and films ───────── */

const PLAN_SIZES = '(min-aspect-ratio: 13/10) min(1120px, 78vw), min(1120px, 136vw)';
function makePlan(n) {
  const k = PLAN[n], set = ext => [1280, 2048].map(w => `media/plan-${k}-${w}.${ext} ${w}w`).join(', ');
  const source = el('source', { type: 'image/avif', sizes: PLAN_SIZES, srcset: set('avif') });
  const img = el('img', { draggable: false, alt: '' });
  const p = el('picture', { className: 'still still--plan off' }, source, img);
  img.sizes = PLAN_SIZES; img.srcset = set('webp'); img.src = `media/plan-${k}-1280.webp`;
  p.ready = img.decode().then(() => true, () => false);
  p.level = n;
  return p;
}

const av1 = (async () => {
  try {
    const i = await navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType: 'video/mp4; codecs="av01.0.08M.10"', width: 1280, height: 720, bitrate: 1500000, framerate: 60 } });
    return i.supported && i.smooth && !coarse();   // phones and tablets: H.264, which all of them play
  } catch { return false; }
})();
const films = new Map();
function getFilm(key) {
  if (films.has(key)) return films.get(key);
  const f = { part: 0, stop: new AbortController() };
  f.url = (async () => {
    const r = await fetch(`media/${key}${await av1 ? '.av1' : ''}.mp4`, { signal: f.stop.signal });
    if (!r.ok) throw new Error(r.status);
    const size = +r.headers.get('content-length'), reader = r.body.getReader(), bits = [];
    for (let got = 0, c; !(c = await reader.read()).done;) { bits.push(c.value); got += c.value.length; f.part = size ? got / size : 0; }
    return URL.createObjectURL(new Blob(bits, { type: 'video/mp4' }));
  })();
  f.url.then(u => { f.ready = u; }, () => films.delete(key));
  films.set(key, f);
  return f;
}
const thrifty = () => { const c = navigator.connection; return !!c && (c.saveData || /2g|3g/.test(c.effectiveType || '')); };
const warmed = new Set();
function warm(n) {                       // when a floor is hovered: its film and its plan
  if (warmed.has(n)) return;
  warmed.add(n);
  getFilm(`e${n}-in`);
  makePlan(n);
}

/* ───────── Highlight ───────── */

function spot(shape) {
  if (shape) {
    const d = `M${shape.split(' ').join('L')}Z`, [veil, edge] = haze.children;
    veil.setAttribute('d', `M-6000-6000H7600V6900H-6000Z${d}`); edge.setAttribute('d', d);
  }
  haze.classList.toggle('on', !!shape);
}
function point(level, room) {
  const plan = state.view === 'plan';
  for (const a of document.querySelectorAll('.mark, .floors a')) a.classList.toggle('on', !room && +a.dataset.level === level);
  for (const a of pins.querySelectorAll('a')) a.classList.toggle('on', !!room && a.dataset.room === room);
  pins.classList.toggle('picked', !!room);
  if (run) return;
  spot(room && plan ? ROOMS[PLAN[state.level]][room] : level && !plan ? FLOORS[level] : null);
}

/* ───────── Building the markers ───────── */

const mid = (a, b) => (a + b) / 2;
function slab(n) {                       // outline of the slab, its point in the true place
  const [a, b, c] = points(SLABS[n]), x = v => ((v - a[0]) / (c[0] - a[0]) * 74).toFixed(1), top = Math.min(a[1], b[1], c[1]);
  const y = v => (1 + (v - top) * .32).toFixed(1);
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 74 14'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<path d="M0 ${y(a[1])}L${x(b[0])} ${y(b[1])}L74 ${y(c[1])}"/>`;
  return s;
}
function zones(list) {                   // clickable areas on the picture (for the pointer; the keyboard uses the markers)
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 1600 900'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = list.map(([href, data, pts]) => `<a href="${href}" tabindex="-1" ${data}><polygon points="${pts}" pathLength="1"/></a>`).join('');
  return s;
}
function buildFacade() {
  marks.replaceChildren(zones(LEVELS.map(n => [`#/floor-${n}`, `data-level="${n}"`, FLOORS[n]])), ...LEVELS.map(n => {
    const y = points(SLABS[n])[2][1] - (n === 1 ? 14 : 0);   // number 1 sits above the trees
    const m = el('a', { className: 'mark', href: `#/floor-${n}` }, el('i', {}), el('b', { textContent: n }));
    m.dataset.level = n; m.style.top = `${((y - 9) / 9).toFixed(2)}%`; m.style.setProperty('--i', n);
    const s = config.floors?.[n]?.status;
    m.classList.toggle('sold', s === 'sold');
    m.setAttribute('aria-label', t.floor(n) + (t.states[s] ? `, ${t.states[s]}` : ''));
    return m;
  }));
  floors.setAttribute('aria-label', t.floorsNav);
  floors.replaceChildren(...LEVELS.map(n => {
    const a = el('a', { href: `#/floor-${n}` }, slab(n), el('b', { textContent: n }));
    a.dataset.level = n; a.setAttribute('aria-label', t.floor(n));
    return a;
  }));
}
const FLOOR = 441;                       // height of the points on the plan, on the floor of every room
const middle = (shape, y = FLOOR) => {   // middle of a room along that line
  const x = shape.flatMap((a, i) => { const b = shape[(i + 1) % shape.length]; return a[1] > y !== b[1] > y ? [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])] : []; });
  return mid(Math.min(...x), Math.max(...x));
};
function buildPins(n) {                  // rooms: their outline on the walls, a point on the floor, their name above the plan
  const rooms = ROOMS[PLAN[n]], names = ['bedroom-1', 'living-room', 'bedroom-2'];
  pins.classList.remove('picked');
  pins.replaceChildren(zones(names.map((r, i) => [`#/floor-${n}/${r}`, `data-room="${r}" style="--i:${i}"`, rooms[r]])), ...names.map((r, i) => {
    const a = el('a', { className: 'pin', href: `#/floor-${n}/${r}` }, el('b', { textContent: t.rooms[r] }), el('i', {}));
    a.dataset.room = r; a.setAttribute('aria-label', t.view(t.rooms[r]));
    a.style.left = `${(middle(points(rooms[r])) / 16).toFixed(2)}%`; a.style.setProperty('--i', i);
    return a;
  }));
}

/* ───────── Text of the view ───────── */

const ARROW = '<svg viewBox="0 0 18 12" aria-hidden="true"><path d="M17 6H1.500M6 1 1 6l5 5"/></svg>';
function setContact(s) {
  const c = config.contact || {}, link = $('contact'), msg = t.ask(s.level);
  const href = c.whatsapp ? `https://wa.me/${c.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`
    : c.phone ? `tel:${c.phone.replace(/[^+\d]/g, '')}`
    : c.email ? `mailto:${c.email}?subject=${encodeURIComponent(msg)}` : '';
  link.hidden = !href;
  if (href) { link.href = href; link.textContent = t.contact; if (c.whatsapp) { link.target = '_blank'; link.rel = 'noopener'; } }
}
function write(s) {
  const name = config.name || 'Residence', facts = $('facts'), info = config.floors?.[s.level] || {};
  root.dataset.view = s.view;
  $('name').textContent = name;
  title.textContent = s.view === 'facade' ? t.pick : s.view === 'plan' ? t.floor(s.level) : t.rooms[s.room];
  document.title = s.view === 'facade' ? `${name}, ${t.page}` : `${s.view === 'room' ? `${t.rooms[s.room]}, ` : ''}${t.floor(s.level)} | ${name}`;
  $('text').textContent = s.view === 'facade' ? t.pickMore : s.view === 'plan' ? t.plan : t.look(coarse());
  $('hint').hidden = s.view === 'facade';
  $('hint').textContent = s.view === 'plan' ? t.planHint : t.typical;
  const back = $('back');
  back.hidden = s.view === 'facade';
  back.href = path(parent(s));
  back.innerHTML = ARROW; back.append(s.view === 'room' ? t.backPlan(s.level) : t.back);
  const rows = s.view === 'plan' ? [['area', /^[\d.,]+$/.test(info.area) ? `${info.area} m²` : info.area], ['price', info.price], ['status', t.states[info.status]]].filter(r => r[1]) : [];
  facts.hidden = !rows.length;
  facts.replaceChildren(...rows.map(([k, v]) => el('div', {}, el('dt', { textContent: t.facts[k] }), el('dd', { textContent: v }))));
  const rooms = $('rooms');
  rooms.hidden = s.view !== 'room';
  rooms.setAttribute('aria-label', t.roomsNav);
  rooms.replaceChildren(...(s.view === 'room' ? ['bedroom-1', 'living-room', 'bedroom-2'].map(r => {
    const a = el('a', { href: `#/floor-${s.level}/${r}`, textContent: t.rooms[r] });
    if (r === s.room) a.setAttribute('aria-current', 'page');
    return a;
  }) : []));
  for (const a of floors.children) +a.dataset.level === s.level ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  setContact(s);
}
async function caption(s) {              // short fade of the text
  root.classList.add('swap');
  await sleep(200);
  write(s);
  root.classList.remove('swap');
  $('say').textContent = document.title;
}

/* ───────── Transitions ───────── */

class Run {                              // a running transition that can be interrupted
  constructor() { this.over = false; this.stop = new Promise(r => { this.cut = () => { this.over = true; r('cut'); }; }); }
  wait(p) { return Promise.race([typeof p === 'number' ? sleep(p) : p, this.stop]); }
}
let run = null, state = { view: 'facade', level: null, room: null }, plan = null, tour = null, order = 0, chain = Promise.resolve();

const frames = (ms, fn) => new Promise(done => {
  const t0 = performance.now(), end = setTimeout(() => { fn(1); done(); }, ms + 300);
  const step = now => { const k = clamp((now - t0) / ms); fn(k); if (k < 1) requestAnimationFrame(step); else { clearTimeout(end); done(); } };
  requestAnimationFrame(step);
});
function glide(ms, s) {                  // light and air towards the resting state of a view
  const l0 = light;
  let e0 = 0;
  return frames(ms, k => {
    const e = smooth(0, 1, k);
    setLight(blend(l0, REST[s.view], e));
    if (e > e0) { settle(s, (e - e0) / (1 - e0)); e0 = e; }
  });
}
function rest(s) {                       // exact final state of a view
  root.dataset.place = s.view;
  facade.classList.toggle('off', s.view !== 'facade');
  for (const p of plane.querySelectorAll('.still--plan')) if (p !== plan) p.remove();
  if (s.view === 'facade') { plan?.remove(); plan = null; } else plan?.classList.remove('off');
  film.pause(); setTimeout(() => { if (!run) film.classList.remove('on'); }, 400);   // after the still has faded in
  tourBox.classList.toggle('on', s.view === 'room');
  if (s.view !== 'room') tour?.close();
  camera.getAnimations().forEach(a => a.cancel());
  camera.style.opacity = s.view === 'room' ? 0 : '';
  setLight(REST[s.view]);
  settle(s);
  spot(null);
  if (s.view === 'plan') { buildPins(s.level); plan.querySelector('img').alt = t.planAlt(s.level); } else pins.replaceChildren();
  tintBrowser(s.view);
}
async function usePlan(n) {
  if (plan?.level === n) return plan;
  const p = makePlan(n);
  plane.append(p);
  await Promise.race([p.ready, sleep(5000)]);
  return p;
}

function waiting(n, f) {                 // message only when the wait is noticeable
  const show = setTimeout(() => { $('waitText').textContent = t.opening(n); $('wait').hidden = false; }, 400);
  const tick = setInterval(() => { $('waitBar').style.transform = `scaleX(${f.part})`; }, 80);
  return () => { clearTimeout(show); clearInterval(tick); $('wait').hidden = true; };
}

// Plays a film; dir = 1 opens the floor, -1 closes the tower. Returns false when a plain fade is needed.
async function play(r, n, dir, next) {
  // Smooth when the whole film comes in time; on a slow line it plays while it arrives, never dropped for being slow
  const key = `e${n}-${dir > 0 ? 'in' : 'out'}`, f = getFilm(key), clear = waiting(n, f);
  await r.wait(Promise.race([f.url.catch(() => null), sleep(8000)]));
  if (!f.ready && f.part > .35) await r.wait(Promise.race([f.url.catch(() => null), sleep(12000)]));   // well on its way: wait for the rest
  let url = f.ready;
  if (!url && !r.over) { f.stop.abort(); url = `media/${key}${await av1 ? '.av1' : ''}.mp4`; }
  if (r.over) { clear(); return false; }
  film.src = url;
  // Ask for the film first, then wait for it: the video tag loads nothing before play(), above all on iPhone.
  const started = film.play().then(() => true, () => false);
  const playing = await r.wait(Promise.race([started, sleep(8000)]));
  clear();
  if (playing !== true) { film.pause(); return false; }
  film.classList.add('on');
  await r.wait(Promise.race([new Promise(ok => (film.requestVideoFrameCallback ? film.requestVideoFrameCallback(ok) : setTimeout(ok, 120))), sleep(900)]));
  spot(null);
  root.dataset.place = 'film';
  const old = dir > 0 ? facade : plan;
  for (const p of [old, next]) p.style.transition = 'none';
  await new Promise(done => {
    let seen = -1, still = 0, live = true;
    const step = () => {                 // everything follows the clock of the film, even on a slow device
      const d = film.duration, at = film.currentTime, p = dir > 0 ? at / d : 1 - at / d;
      setLight(trackAt(n, p)); extend(n, p);
      old.style.opacity = 1 - smooth(0, .3, at);
      next.style.opacity = smooth(d - .34, d - .04, at);
      if (dir < 0 && d - at < .3) root.dataset.place = 'facade';
    };
    const beat = setInterval(() => {     // end, interruption or stalled film
      if (document.hidden) return;
      still = film.currentTime === seen ? still + 1 : 0; seen = film.currentTime;
      if (film.ended || r.over || still > 80) { live = false; clearInterval(beat); done(); }   // 5 s without a new image: give up
    }, 60);
    const loop = () => { if (!live || film.ended || r.over) return; step(); requestAnimationFrame(loop); };
    loop();
  });
  old.classList.add('off'); next.classList.remove('off');
  for (const p of [old, next]) { p.style.transition = ''; p.offsetWidth; p.style.opacity = ''; }
  await sleep(r.over ? 280 : 60);
  return true;
}

const MOVES = {
  async open(r, s) {                     // façade → plan
    spot(FLOORS[s.level]);
    const text = caption(s), next = await r.wait(usePlan(s.level));
    if (next === 'cut') return fade(r, s);
    plan = next;
    const ok = await play(r, s.level, 1, plan);
    if (!ok) plan.classList.remove('off');
    facade.classList.add('off'); spot(null);
    root.dataset.place = 'plan';
    await Promise.all([text, glide(ok && !r.over ? 160 : 420, s)]);
  },
  async close(r, s, from) {              // plan → façade
    root.classList.add('swap'); root.dataset.view = 'facade';   // the title waits until the tower has closed
    const ok = await play(r, from.level, -1, facade);
    facade.classList.remove('off'); root.dataset.place = 'facade';
    await Promise.all([caption(s), glide(ok && !r.over ? 160 : 420, s), ok ? 0 : sleep(280)]);
  },
  async lift(r, s, from) {               // from floor to floor, like a lift
    const text = caption(s), old = plan, next = makePlan(s.level), up = s.level > from.level ? 1 : -1;
    plane.append(next);
    await r.wait(Promise.race([next.ready, sleep(5000)]));
    plan = next; next.classList.remove('off');
    if (!r.over) {
      const o = { duration: 720, easing: 'cubic-bezier(.3,.65,.2,1)', fill: 'both' };
      const a = old.animate([{ translate: '0 0', opacity: 1 }, { opacity: 0, offset: .55 }, { translate: `0 ${up * 16}%`, opacity: 0 }], o);
      const b = next.animate([{ translate: `0 ${up * -16}%`, opacity: 0 }, { opacity: .2, offset: .3 }, { translate: '0 0', opacity: 1 }], o);
      await r.wait(Promise.all([a.finished, b.finished]));
      b.cancel();
    }
    await text;
  },
  async enter(r, s) {                    // plan → room
    const text = caption(s), shape = ROOMS[PLAN[s.level]][s.room], w = plane.offsetWidth, c = [middle(points(shape)), FLOOR];
    spot(shape);
    camera.style.transformOrigin = `${plane.offsetLeft + (c[0] / 1600 - .5) * w}px ${plane.offsetTop + (c[1] / 900 - .5) * w * 9 / 16}px`;
    const ready = openTour(s), l0 = light;
    const dive = camera.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(2.300)', opacity: 0 }], { duration: 780, easing: 'cubic-bezier(.55,.05,.4,1)', fill: 'forwards' });
    await r.wait(360);
    await r.wait(Promise.race([ready, sleep(12000)]));
    tourBox.classList.add('on'); root.dataset.place = 'room';
    await Promise.all([text, dive.finished, frames(520, k => setLight(blend(l0, REST.room, smooth(0, 1, k))))]);
  },
  async leave(r, s) {                    // room → plan
    const text = caption(s);
    tourBox.classList.remove('on'); root.dataset.place = 'plan';
    camera.style.opacity = '';
    camera.getAnimations().forEach(a => a.cancel());
    const back = camera.animate([{ transform: 'scale(2.300)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 640, easing: 'cubic-bezier(.2,.7,.2,1)' });
    await Promise.all([text, back.finished, glide(520, s)]);
  },
  async swap(r, s) {                     // from room to room
    const text = caption(s);
    tourBox.classList.remove('on');
    await sleep(320);
    await Promise.race([openTour(s), sleep(12000)]);
    tourBox.classList.add('on');
    await text;
  },
  fade: (r, s) => fade(r, s),
};
async function fade(r, s) {              // every other path
  const text = caption(s);
  stage.style.transition = 'opacity .22s'; stage.style.opacity = air.canvas.style.opacity = 0;
  await sleep(230);
  if (s.view !== 'facade') plan = await usePlan(s.level);
  if (s.view === 'room') await Promise.race([openTour(s), sleep(12000)]);
  const l = light; rest(s); setLight(l);
  stage.style.opacity = air.canvas.style.opacity = '';
  await Promise.all([text, glide(320, s)]);
}

let tourModule = null;
async function openTour(s) {
  tourModule ||= import('./tour360.js');
  tour ||= (await tourModule).createTour(tourBox, calm);
  tour.label(t.view(t.rooms[s.room]), t.zoomIn, t.zoomOut);
  // only one bedroom view was supplied: bedroom 2, mirrored on the plan, shows it mirrored
  return s.room === 'living-room' ? tour.open('media/view-living-room.webp', { yaw: .4 }) : tour.open('media/view-bedroom.webp', { yaw: .33, mirror: s.room === 'bedroom-2' });
}

const kind = (a, b) => (a.view === 'facade' && b.view === 'plan' ? 'open' : a.view === 'plan' && b.view === 'facade' ? 'close'
  : a.view === 'plan' && b.view === 'plan' ? 'lift' : a.view === 'plan' && b.view === 'room' && a.level === b.level ? 'enter'
  : a.view === 'room' && b.view === 'plan' && a.level === b.level ? 'leave' : a.view === 'room' && b.view === 'room' && a.level === b.level ? 'swap' : 'fade');

function go() {                          // the address is in charge; a newer request cuts the previous one
  const mine = ++order, held = document.activeElement !== document.body;
  run?.cut();
  chain = chain.then(async () => {
    if (mine !== order) return;
    const to = parse(), from = state;
    if (path(to) === path(from)) return;
    if (from.view === 'facade') point(null);   // a floor lit by a finger
    run = new Run(); state = to;
    root.dataset.moving = '';
    try { await MOVES[kind(from, to)](run, to, from); } catch (e) {   // whatever happens, nothing may stay hidden
      console.error(e);
      stage.style.opacity = air.canvas.style.opacity = ''; root.classList.remove('swap');
      if (to.view !== 'facade') plan = await usePlan(to.level);
      write(to);
    }
    rest(to);
    run = null;
    delete root.dataset.moving;
    const a = document.activeElement;
    if (floors.contains(a) && to.view === 'plan') floors.querySelector('[aria-current]').focus({ preventScroll: true });
    else if (held && (!a || a === document.body || getComputedStyle(a).visibility === 'hidden')) title.focus({ preventScroll: true });   // the chosen marker is gone
    ahead(to);
  });
}
function ahead(s) {                      // prepares the next step when the network allows it
  if (thrifty()) return;
  if (s.view === 'plan') setTimeout(() => {
    if (state.view !== 'plan' || state.level !== s.level) return;
    getFilm(`e${s.level}-out`);
    tourModule ||= import('./tour360.js');
    for (const v of ['living-room', 'bedroom']) new Image().src = `media/view-${v}.webp`;
  }, 500);
}

/* ───────── Listeners ───────── */

const target = e => e.target.closest?.('[data-level], [data-room]');
document.addEventListener('pointerover', e => { const a = target(e); if (!a) return; const n = +a.dataset.level || null; if (n && state.view === 'facade' && e.pointerType !== 'touch') warm(n); point(n, a.dataset.room); });
document.addEventListener('pointerout', e => {
  if (e.pointerType === 'touch' && state.view === 'facade') return;   // the floor under the finger stays lit once it lifts
  if (target(e) && target({ target: e.relatedTarget || document }) !== target(e)) point(null);
});

/* A finger sliding over the building, or along the floor bar under it, lights the floors one after the other,
   as a mouse does. It opens nothing: opening stays a tap. */
let finger = null, slid = false;
const under = e => +document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-level]')?.dataset.level || null;
function follow(n) {
  finger.level = n; point(n);
  clearTimeout(finger.dwell);
  if (n) finger.dwell = setTimeout(warm, 250, n);   // only a floor the finger stops on is loaded
}
function lift(e) {
  if (e.pointerId !== finger?.id) return;
  clearTimeout(finger.dwell);
  if (e.type === 'pointercancel') point(null);      // two fingers: the page is being zoomed
  else if (finger.level) warm(finger.level);
  finger = null;
}
document.addEventListener('pointerdown', e => {
  if (!e.isPrimary) return;
  slid = false;
  if (e.pointerType !== 'touch' || state.view !== 'facade') return;
  finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
  follow(under(e));                                 // beside the building or on the text: the light goes out
});
document.addEventListener('pointermove', e => {
  if (e.pointerId !== finger?.id) return;
  if (Math.hypot(e.clientX - finger.x, e.clientY - finger.y) > 16) slid = true;
  const n = under(e);
  if (n && n !== finger.level) follow(n);
});
document.addEventListener('pointerup', lift);
document.addEventListener('pointercancel', lift);
document.addEventListener('click', e => { if (slid && e.detail) { e.preventDefault(); e.stopPropagation(); } slid = false; }, true);
// Low power mode and some in-app browsers only let a film play if a tap has started it once
document.addEventListener('click', () => {
  if (!film.paused || film.classList.contains('on')) return;
  film.play().catch(() => {}); film.pause();
}, true);
// The whole visit stays one step in the browser's history: one press of Back leaves the site, from any floor or room
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  location.replace(a.getAttribute('href'));   // 'hashchange' still fires
});
document.addEventListener('contextmenu', e => { if (finger) e.preventDefault(); });   // a finger resting before it slides
document.addEventListener('dragstart', e => { if (target(e)) e.preventDefault(); });
document.addEventListener('focusin', e => { const a = target(e); if (a?.matches(':focus-visible')) point(+a.dataset.level || null, a.dataset.room); });
document.addEventListener('focusout', e => { if (target(e)) point(null); });
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape') { if (run) run.cut(); else if (state.view !== 'facade') location.replace(path(parent(state))); }
  const step = { ArrowUp: 1, ArrowDown: -1 }[e.key];
  if (step && state.view === 'plan' && !run) { const n = clamp(state.level + step, 1, 8); e.preventDefault(); location.replace(`#/floor-${n}`); }
});
window.addEventListener('hashchange', go);
new ResizeObserver(layout).observe(stage);
let across = innerWidth;
window.addEventListener('resize', () => { if (innerWidth !== across) { across = innerWidth; reserve(true); } });
document.fonts?.addEventListener?.('loadingdone', () => reserve());   // the row may grow for the web font, never shrink: the picture stays put

/* ───────── Arrival ───────── */

async function arrive() {
  run = new Run();                       // a click while loading does not wait for the arrival to end
  state = parse();
  buildFacade(); reserve(true); write(state); layout();
  if (state.view === 'facade') {
    const pictures = [facade.querySelector('img'), sky].map(i => i.decode().catch(() => {}));
    await run.wait(Promise.race([Promise.all(pictures), sleep(4500)]));
  } else {
    facade.classList.add('off'); setLight(REST[state.view]);
    plan = await usePlan(state.level);
    if (state.view === 'room') await run.wait(Promise.race([openTour(state).catch(() => {}), sleep(12000)]));
  }
  run = null;
  layout(); rest(state);
  delete root.dataset.boot;
  ahead(state);
  if (state.view === 'facade' && !coarse() && !thrifty()) setTimeout(async () => {   // computer: the films follow, one by one
    for (const n of [5, 4, 6, 3, 7, 2, 8, 1]) { warm(n); await getFilm(`e${n}-in`).url.catch(() => {}); }
  }, 2500);
}
chain = arrive().catch(e => { console.error(e); run = null; delete root.dataset.boot; });
