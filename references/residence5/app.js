import config from './config.js';
import manifest from './media/manifest.js';

const $ = id => document.getElementById(id);
const body = document.body, stage = $('stage'), frame = $('frame'), facade = $('facade'), room = $('room');
const films = [...document.querySelectorAll('.film')];
const windows = $('windows'), caption = $('caption'), key = $('key'), roomsNav = $('rooms'), spots = $('spots'), loading = $('loading');
const t = config.text;

const FLOORS = [4, 3, 2, 1], SIDES = ['left', 'right'], ROOMS = ['living', 'kitchen', 'bedroom'];
// Places on the facade, in units of a 1600 × 900 picture
const ROW = { 4: [199, 299], 3: [304, 417], 2: [422, 529], 1: [534, 647] };
const COLUMN = { left: [539, 801], right: [805, 1062] };
// Points to walk from room to room, placed on the right apartment's pictures (mirrored for the left one).
// `behind`: the way back lies behind the visitor, so the point stands on the floor in front.
const SPOTS = {
  living: [{ to: 'kitchen', x: 735, y: 478 }, { to: 'bedroom', x: 398, y: 470 }],
  kitchen: [{ to: 'bedroom', x: 118, y: 505 }, { to: 'living', x: 350, y: 765, behind: true }],
  bedroom: [{ to: 'kitchen', x: 300, y: 765, behind: true }],
};

const upright = matchMedia('(max-aspect-ratio: 23/20)');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));

/* ───────── Address: #/2-left/kitchen ───────── */

function parse() {
  const m = /^#\/([1-4])-(left|right)(?:\/(kitchen|bedroom))?$/.exec(location.hash);
  return m ? { view: 'home', level: +m[1], side: m[2], room: m[3] || 'living' } : { view: 'building' };
}
const path = s => (s.view === 'building' ? '#/' : `#/${s.level}-${s.side}${s.room === 'living' ? '' : `/${s.room}`}`);
// On a phone the whole visit is one step of the browser's history: "back" leaves the residence at once,
// for the site that led here. With a mouse every room stays a step of its own.
const handheld = matchMedia('(pointer: coarse)');
const travel = to => { if (handheld.matches) location.replace(to); else location.hash = to; };
const media = name => `media/${name}?v=${manifest.version}`;
const still = s => {                       // the smallest picture that is still sharp on this screen
  const need = geometry('home').w * devicePixelRatio;
  return `${s.room}-${s.side}-${[1280, 1920].find(w => w > need * .93) || 2560}.webp`;
};

/* ───────── Framing ───────── */

let pan = 0;                               // sideways look on upright screens
let seat = null;                           // where the picture stands now
let glide = null;
const snap = v => Math.round(v * devicePixelRatio) / devicePixelRatio;       // to whole pixels of the screen
function geometry(view) {
  const vw = stage.clientWidth, vh = stage.clientHeight;
  if (!upright.matches) {                  // centred, a little smaller than the screen: the films stay crisp
    const w = snap(Math.min(vw * .8, vh * .86 * 16 / 9, 1280)), h = snap(w * 9 / 16);
    return { x: snap((vw - w) / 2), y: snap((vh - h) / 2), w, h, vw, slack: 0 };
  }
  if (view === 'building') {               // the tower as large as the space allows
    const w = Math.min(vw * 2.3, vh * 1.15), h = w * 9 / 16;
    return { x: vw / 2 - w * .5005, y: vh * .53 - h * .51, w, h, vw, slack: 0 };
  }
  const h = vh * .66, w = Math.max(vw, h * 16 / 9), slack = (w - vw) / 2;
  return { x: -slack, y: (vh - h) / 2 + vh * .03, w, h, vw, slack };
}
function place(view, smooth = false) {
  const from = seat;
  seat = geometry(view);
  seat.pan = pan = clamp(pan, -seat.slack, seat.slack);
  glide?.cancel();
  for (const node of [frame, spots]) Object.assign(node.style, { left: `${seat.x}px`, top: `${seat.y}px`, width: `${seat.w}px`, height: `${seat.h}px`, translate: `${pan}px` });
  if (view === 'home') aim();
  else {                                   // the sky and street around the picture follow it
    stage.style.setProperty('--fy', `${seat.y}px`);
    stage.style.setProperty('--fh', `${seat.h}px`);
  }
  if (!smooth || !from || calm() || (from.x === seat.x && from.w === seat.w && from.pan === pan)) return;
  // the browser moves a finished picture; resizing it for every frame made phones work far harder
  glide = frame.animate([{ transform: `translate(${from.x + from.pan - seat.x - pan}px, ${from.y - seat.y}px) scale(${from.w / seat.w})` }, { transform: 'none' }],
    { duration: 1600, easing: 'cubic-bezier(.3, .65, .2, 1)' });
}
function slide(x) {                        // looking sideways only moves what is already drawn
  pan = seat.pan = clamp(x, -seat.slack, seat.slack);
  frame.style.translate = spots.style.translate = `${pan}px`;
  aim();
}
function aim() {                           // a point outside the screen waits at its edge
  const taken = [];
  for (const b of spots.children) {
    const x = seat.x + pan + (b.dataset.x / 1600) * seat.w, inside = clamp(x, 60, seat.vw - 60), y = (b.dataset.y / 900) * seat.h;
    const ahead = !b.classList.contains('behind');       // the way back keeps its own arrow
    const near = taken.some(p => Math.abs(p.x - inside) < 84 && Math.abs(p.y - y) < 96);
    b.classList.toggle('below', near);     // two points meeting at one edge stand one above the other
    taken.push({ x: inside, y });
    b.style.left = `${(((inside - seat.x - pan) / seat.w) * 100).toFixed(2)}%`;
    b.classList.toggle('away-left', ahead && x < inside);
    b.classList.toggle('away-right', ahead && x > inside);
  }
}
function dot(s) {                          // the points of the room on screen
  const list = s.view === 'home' ? SPOTS[s.room] : [];
  spots.replaceChildren(...list.map((p, i) => {
    const b = el('button', { type: 'button', className: `spot${p.behind ? ' behind' : ''}` }, el('i'), el('span', { textContent: t.rooms[p.to] }));
    b.dataset.to = p.to;
    b.dataset.x = s.side === 'left' && !p.behind ? 1600 - p.x : p.x;   // the way back stays clear of the apartment key
    b.dataset.y = p.y;
    b.style.top = `${p.y / 9}%`;
    b.style.setProperty('--i', i);
    b.setAttribute('aria-label', t.walkTo(t.rooms[p.to]));
    b.addEventListener('click', () => { if (state.view === 'home') travel(path({ ...state, room: p.to })); });
    return b;
  }));
}

/* ───────── Words ───────── */

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

function contactLink(s) {
  const c = config.contact || {}, link = $('contact'), msg = t.message(s.level, s.side);
  const href = c.whatsapp ? `https://wa.me/${c.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`
    : c.phone ? `tel:${c.phone.replace(/[^+\d]/g, '')}`
    : c.email ? `mailto:${c.email}?subject=${encodeURIComponent(msg)}` : '';
  link.hidden = !href;
  if (!href) return;
  Object.assign(link, { href, textContent: t.contact, target: c.whatsapp ? '_blank' : '', rel: 'noopener' });
}

function write(s) {
  const home = s.view === 'home', info = home ? config.apartments?.[`${s.level}-${s.side}`] || {} : {};
  $('name').textContent = config.name;
  $('back').hidden = !home;
  $('back').textContent = t.back;
  $('eyebrow').textContent = home ? t.apartment(s.level, s.side) : t.eyebrow;
  $('title').textContent = home ? t.rooms[s.room] : t.title;
  $('text').textContent = !home ? t.intro : upright.matches ? t.drag : t.hints[s.room];
  const facts = home ? [
    ['area', /^[\d.,]+$/.test(info.area) ? `${info.area} m²` : info.area],
    ['price', info.price],
    ['status', t.states[info.status]],
  ].filter(f => f[1]) : [];
  $('facts').hidden = !facts.length;
  $('facts').replaceChildren(...facts.map(([k, v]) => el('div', {}, el('dt', { textContent: t.facts[k] }), el('dd', { textContent: v }))));
  roomsNav.hidden = !home;
  for (const b of roomsNav.children) b.setAttribute('aria-current', String(home && b.dataset.room === s.room));
  for (const a of key.querySelectorAll('a')) {
    if (home && a.dataset.id === `${s.level}-${s.side}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  document.title = home ? `${t.rooms[s.room]} · ${t.apartment(s.level, s.side)} | ${config.name}` : config.name;
  contactLink(s);
}

async function rewrite(s) {
  caption.classList.add('swap');
  await sleep(230);
  write(s);
  caption.classList.remove('swap');
}

/* ───────── Motion ───────── */

const running = new Set();
function tween(node, frames, duration, easing = 'ease') {
  const a = node.animate(frames, { duration: calm() ? 1 : duration, easing, fill: 'both' });
  running.add(a);
  return a.finished.then(() => {
    Object.assign(node.style, frames.at(-1));
    a.cancel();
    running.delete(a);
  }, () => running.delete(a));
}
const NONE = 'translate(0%, 0%) scale(1, 1)';

function freeze() {                        // everything stops where it is
  for (const a of running) { try { a.commitStyles(); } catch { /* not on screen */ } a.cancel(); }
  running.clear();
  for (const v of films) { v.turn = null; v.pause(); }
}

async function patient(promise) {          // a thin line appears if something takes a while
  const slow = setTimeout(() => { loading.hidden = false; }, 300);
  try { return await promise; } finally { clearTimeout(slow); loading.hidden = true; }
}

/* ───────── Downloads ─────────
   On some networks one connection crawls, or stops for seconds, while another made at the same moment flies.
   A browser keeps two to every site: one for ordinary requests (way 0) and one for requests without credentials (way 1).
   So a file changes to the other connection when its own is bad, and goes on from where it was. */

const WAYS = ['same-origin', 'omit'], pace = [0, 0], halt = [-1e9, -1e9];              // megabits per second each has shown on this visit, and when it last stood still
const now = () => performance.now();
const fit = way => (now() - halt[way] < 4000 ? .3 : pace[way]);                        // what to expect of it at this moment
const rough = () => now() - Math.max(...halt) < 20000;
const saving = () => !!navigator.connection?.saveData;
const weak = way => {
  const known = pace[way] || pace[way ^ 1];
  return saving() || rough() || (known ? known < 8 : /2g|3g/.test(navigator.connection?.effectiveType || ''));
};
const heavy = (name, way) => manifest.light.includes(name) && !weak(way);              // the films with a lighter copy for weak networks
const address = (name, way) => media(name.endsWith('.webp') ? name : `${manifest.light.includes(name) && weak(way) ? 'light/' : ''}${name}.mp4`);
const rateOf = (name, way) => (heavy(name, way) ? 6.6 : 2.6);                          // megabits per second of film

let trip = 60;                             // ms to the server and back
function speed(bytes, ms, fresh) {         // megabits per second; a new connection first needs some trips to reach its speed
  const size = bytes * 8 / 1000;
  let found = size / Math.max(1, ms);
  for (let i = 0; fresh && i < 3; i++) found = size / Math.max(1, ms / 3, ms - trip * Math.max(0, Math.log2(1 + found * trip / 117) - 1));
  return found;
}

const length = name => (name.startsWith('floor') ? 3.8 : 2.4);                         // seconds of a film
const wholeIn = (name, way) => (pace[way] ? length(name) * rateOf(name, way) / fit(way) * 1000 + 100 : Infinity);        // ms until all of it can be here
const startIn = name => (pace[0] ? Math.max(400, wholeIn(name, 0) - length(name) * 1000 + 300) : 400);       // ms until it can start straight from the network

async function pull(item, name, way) {
  let src = address(name, way), parts = [];
  for (let failed = 0; !item.size || item.got < item.size; way ^= 1) {
    if (rough() && src !== address(name, way) && item.got < item.size * .5) {          // the whole light film is less than what is left
      src = address(name, way);
      parts = [];
      item.got = item.size = 0;
    }
    const asked = now(), before = item.got, fresh = !pace[way], stop = new AbortController();
    let first = 0, last = asked, looked = asked, stuck = false;
    item.stop = () => { item.over = true; stop.abort(); };
    const rate = until => (first ? speed(item.got - before, until - first, fresh) : 0);
    const watch = setInterval(() => {
      if (now() - looked > 400) last = now();                                          // held up itself, by a hidden tab or a busy phone
      looked = now();
      stuck = now() - last > (first ? 700 : 1500);
      const other = fit(way ^ 1);
      if (stuck) halt[way] = now();
      if (!item.racing && (stuck || (first && now() - first > 700 && rate(now()) < (other ? other * .4 : 5)))) stop.abort();
    }, 100);
    try {
      const r = await fetch(src, { credentials: WAYS[way], priority: item.wanted ? 'auto' : 'low', signal: stop.signal, headers: before ? { Range: `bytes=${before}-` } : {} });
      if (r.status !== (before ? 206 : 200)) throw new Error(`${r.status} ${src}`);
      first = last = now();
      if (!before) item.size = +r.headers.get('content-length');
      const reader = r.body.getReader();
      for (let piece; !(piece = await reader.read()).done;) { parts.push(piece.value); item.got += piece.value.length; last = now(); }
      if (!item.got) throw new Error(`empty ${src}`);
      item.size = item.got;
    } catch (error) {
      if (item.over || (item.got === before && ++failed > 5)) throw error;
      if (!stop.signal.aborted) await sleep(200 * failed);
    } finally {
      clearInterval(watch);
      const seen = rate(last);
      if (item.got - before > 5e4 && seen < 500) pace[way] = Math.max(.1, seen);        // faster than that comes from the browser's own store
      else if (stuck) pace[way] = .1;
    }
  }
  return parts;
}

const KEEP = 8;                            // how many films stay in memory
const store = new Map();                   // films and pictures, whole or on their way

function drop(name) {
  const item = store.get(name);
  store.delete(name);
  item?.stop?.();
  if (item?.url) URL.revokeObjectURL(item.url);
}

function bring(name, wanted = false, way = +(!pace[1] || fit(1) > fit(0))) {
  const known = store.get(name);
  if (known) { known.wanted ||= wanted; return known; }
  const film = !name.endsWith('.webp'), item = { got: 0, size: 0, since: now(), url: '', wanted, film };
  store.set(name, item);
  item.done = pull(item, name, way).then(parts => {
    if (store.get(name) !== item) return;
    item.url = URL.createObjectURL(new Blob(parts, { type: film ? 'video/mp4' : 'image/webp' }));
    let extra = [...store.values()].filter(x => x.film && x.url).length - KEEP;
    for (const [old, x] of store) if (extra > 0 && x.film && x.url && x !== item && !films.some(v => v.src === x.url)) { drop(old); extra--; }
  }).catch(() => { if (store.get(name) === item) store.delete(name); });
  return item;
}

async function show(node, name) {          // a picture lost on a weak network is asked for again
  node.dataset.name = name;
  for (let i = 1; i < 8 && node.dataset.name === name; i++) {
    await bring(name, true).done;
    const url = store.get(name)?.url;
    if (url && node.dataset.name === name) {
      node.src = url;
      await node.decode().catch(() => {});
      if (node.complete && node.naturalWidth) return;
    }
    await sleep(300 * i);
  }
}

/* ───────── Fetched ahead one after the other, the likeliest first ───────── */

let turn = 0;
async function ahead(names) {              // a new list replaces the old one
  const mine = ++turn;
  for (const [name, item] of store) if (!item.url && !item.wanted && !names.includes(name)) drop(name);
  if (calm() || saving()) return;
  for (const name of names) {
    if (mine !== turn) return;
    if (name) await bring(name).done;
  }
}

function prepare(s) {                      // what the visitor will probably want next
  if (s.view === 'building') { ahead(SIDES.map(side => still({ room: 'living', side }))); return; }
  const i = ROOMS.indexOf(s.room), way = (a, b) => ROOMS[a] && ROOMS[b] && `${ROOMS[a]}-${ROOMS[b]}-${s.side}`;
  const view = n => ROOMS[n] && still({ ...s, room: ROOMS[n] });
  ahead([way(i, i + 1), view(i + 1), way(i, i - 1), view(i - 1), manifest.films[`${s.level}-${s.side}`]?.out, i === 1 ? '' : way(1, 2 - i)]);
}

/* ───────── Films ───────── */

const buffered = v => (v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0);
const held = name => store.get(name)?.url;

function ready(v) {                        // loaded far enough to run to its end without a stop
  return new Promise(resolve => {
    const since = now();
    let base = null, loaded = 0, quiet = 0, beats = 0;
    const end = ok => { clearInterval(timer); for (const [name, f] of on) v.removeEventListener(name, f); resolve(ok); };
    const beat = () => {
      const have = buffered(v), rest = v.duration - have;
      quiet = v.readyState && have === loaded ? quiet + 1 : 0;
      loaded = have;
      if (have && rest < .1 && v.readyState > 2) return end(true);
      if (have && !base) base = { at: now(), have };
      const flow = base && now() - base.at > 200 && have > base.have ? (have - base.have) / (now() - base.at) : have / (now() - since);
      const need = rest / flow / 1000 * 1.2;                                             // seconds until the rest is here, with some to spare
      if (v.readyState > 2 && need + .5 < v.duration && (!rough() || have > Math.min(2, need + .8))) return end(true);
      // phones load only the outline of a film until it is asked to play: that is as ready as it gets
      if (v.networkState === 1 || (v.readyState < 2 && quiet > 10)) return end(true);
      if (++beats > 150) end(v.readyState > 2);
    };
    const on = [['canplaythrough', beat], ['suspend', beat], ['error', () => end(false)]];
    for (const [name, f] of on) v.addEventListener(name, f);
    const timer = setInterval(beat, 60);
  });
}

let spare = 0;
async function cue(name) {                 // a film ready to start, or null
  const v = films[spare ^= 1], mine = { name, on: false };
  turn++;                                  // whatever was being fetched ahead gives way
  for (const [other, x] of store) if (!x.url && !x.wanted && other !== name) drop(other);
  clear(v);
  v.turn = mine;
  const item = store.get(name);
  if (item && !item.url) {                 // already on its way: wait for the rest, unless a fresh start is quicker
    const left = (item.size - item.got) / (item.got / (now() - item.since));
    if (left < startIn(name) + 300) await item.done;
    else drop(name);
  }
  const waiting = () => v.turn === mine && !mine.on && !(v.readyState > 2 && buffered(v) > v.duration - .1);
  // straight from the network a film comes over the first connection. If that one is known to be bad, or makes no progress,
  // a second copy sets off on the other connection, and the first one ready is played
  const rescue = async () => {
    const other = Math.min(wholeIn(name, 1), pace[0] ? wholeIn(name, 0) : 5000);
    if (startIn(name) < 700 || wholeIn(name, 1) > startIn(name)) for (let begun = now(), moved = begun, have = 0; waiting() && !v.error; await sleep(80)) {
      const more = buffered(v);
      if (more > have || v.networkState !== 2) { have = more; moved = now(); }
      const left = have ? (v.duration - have) / have * (now() - begun) - have * 1000 : 0;                          // ms until this one can start
      const stuck = now() - moved > (have ? 500 : 1000);
      if (stuck) halt[0] = now();
      if (stuck || (now() - begun > 600 && left > other * 1.4 + 300)) break;
    }
    if (waiting()) {
      const copy = bring(name, false, 1);
      copy.racing = !v.error;              // both go on until one is there
      v.addEventListener('error', () => { copy.racing = false; }, { once: true });
      await copy.done;
    }
    if (!waiting() || !held(name)) return false;
    v.src = held(name);
    v.load();
    return true;
  };
  let ok = false;
  for (const src of [held(name), address(name, 0)]) {
    if (!src || ok || v.turn !== mine) continue;
    v.src = src;
    v.load();
    const rescued = src.startsWith('blob:') ? false : rescue();
    ok = await ready(v) || (await Promise.race([rescued, sleep(3000)]) && await ready(v));
  }
  return ok && v.turn === mine ? v : null;
}

const LIMIT = 6000;                        // ms a visitor waits for a film; after that the room opens without it
async function start(cued, rate = 1) {     // the film once it is moving, or null if there is none or the browser refuses
  const until = now() + LIMIT, v = await Promise.race([cued, sleep(LIMIT)]), mine = v?.turn;
  if (!mine) return null;
  const run = async limit => {
    while (now() < limit && v.turn === mine) {
      v.playbackRate = rate;
      const how = await Promise.race([v.play().then(() => 'on', error => error.name), sleep(limit - now())]);
      if (how === 'on') return v.turn === mine;
      if (how !== 'AbortError') return false;              // refused, or too late; 'AbortError' only means that its source changed
    }
    return false;
  };
  if (!await run(until)) return null;
  if (v.readyState < 4 && buffered(v) < Math.min(1.5, v.duration - .1)) {                // a phone starts with only a little loaded: better wait now than stop on the way
    v.pause();
    await Promise.race([ready(v), sleep(until - now())]);
    if (v.turn !== mine || !await run(now() + 1500)) return null;
  }
  mine.on = true;
  if (!held(mine.name)) drop(mine.name);   // a second copy on its way is no longer needed
  return v;
}

function finish(v, loaded) {               // resolves with the player on screen, and whether the film ran to its end
  return new Promise(resolve => {
    const mine = v.turn;
    if (!mine) return resolve({ v, whole: false });        // the visitor has already chosen something else
    let seen = -1, still = 0, far = 0, quiet = 0, changing = false, base = null, helped = false;
    const done = whole => {
      clearInterval(timer);
      v.removeEventListener('ended', ended);
      if (still > 5) loading.hidden = true;
      if (!held(mine.name)) drop(mine.name);
      resolve({ v, whole });
    };
    const ended = () => done(true);
    const relay = async () => {            // the network stopped, but a copy is in memory: the other player goes on from the same frame
      const w = films.find(f => f !== v);
      changing = true;
      clear(w);
      w.turn = mine;
      w.src = held(mine.name);
      w.load();
      await ready(w);
      w.currentTime = v.currentTime;
      w.playbackRate = v.playbackRate;
      await w.play().catch(() => {});
      await Promise.race([sleep(150), new Promise(r => w.requestVideoFrameCallback?.(r))]);
      changing = false;
      if (w.turn !== mine || v.turn !== mine) return;      // the visitor has gone elsewhere
      w.className = v.className;
      w.style.opacity = 1;
      v.removeEventListener('ended', ended);
      clear(v);
      v = w;
      v.addEventListener('ended', ended);
    };
    const timer = setInterval(() => {
      if (v.ended) return done(true);
      if (v.turn !== mine) return done(false);
      const have = buffered(v), all = have > v.duration - .1;
      if (all && loaded) { loaded(); loaded = null; }
      if (document.hidden || changing) return;
      const loads = !all && v.networkState === 2;                                        // a browser may also rest on purpose
      quiet = loads && have <= far ? quiet + 1 : 0;
      far = have;
      base ??= { at: now(), have };
      const passed = now() - base.at, flow = (have - base.have) / passed, left = (v.duration - have) / flow;      // ms until the rest is here
      const late = passed > 400 && left > (v.duration - v.currentTime) / v.playbackRate * 1000 && fit(1) > flow * 1000 * rateOf(mine.name, 0) * 1.5;
      if (loads && !helped && (quiet === 5 || late)) { helped = true; halt[0] = now(); bring(mine.name, true, 1); }      // it will run dry: a copy sets off on the other connection
      if (v.currentTime === seen) still++;
      else { if (still > 5) loading.hidden = true; still = 0; seen = v.currentTime; }
      if (still > 1 && !all && held(mine.name) && v.src !== held(mine.name) && !films.find(f => f !== v).hasAttribute('src')) return void relay();
      if (still === 6) loading.hidden = false;
      if (still > 45 || (v.paused && still > 3)) done(false);
    }, 80);
    v.addEventListener('ended', ended);
  });
}

function clear(v) {                        // off the screen, and out of the phone's memory
  v.turn = null;
  v.pause();
  v.removeAttribute('style');
  v.classList.remove('over');
  if (v.hasAttribute('src')) { v.removeAttribute('src'); v.load(); }
}

/* ───────── The exact resting state of each view ───────── */

function rest(s) {
  for (const a of running) a.cancel();
  running.clear();
  here = s;
  body.dataset.view = s.view;
  body.classList.remove('moving');
  facade.removeAttribute('style');
  if (s.view === 'building') {
    room.style.cssText = 'opacity:0';
  } else {
    if (!room.dataset.name?.startsWith(`${s.room}-${s.side}-`)) show(room, still(s));
    room.style.cssText = 'opacity:1';
    room.alt = `${t.rooms[s.room]}, ${t.apartment(s.level, s.side)}`;
    facade.style.opacity = 0;
  }
  films.forEach(clear);
  dot(s);
  place(s.view);
  light(null);
  document.querySelector('meta[name=theme-color]').content = s.view === 'building' ? '#c5cfda' : '#14110e';
}

/* ───────── Journeys: nothing on screen changes until the film is ready to run ───────── */

const later = f => { let p; return () => (p ??= f()); };           // the film comes first, then the picture it ends on
const windowCentre = s => [(COLUMN[s.side][0] + COLUMN[s.side][1]) / 2 / 16, (ROW[s.level][0] + ROW[s.level][1]) / 2 / 9];
const IN = [{ opacity: 0 }, { opacity: 1 }], OUT = [{ opacity: 1 }, { opacity: 0 }];

async function enter(to, alive) {          // street → living room
  const id = `${to.level}-${to.side}`, home = { ...to, room: 'living' }, film = !calm() && manifest.films[id]?.in;
  light(id, false);                        // the chosen window stays lit until the camera moves
  const picture = later(() => show(room, still(home)));
  if (!film || held(still(home)) || fit(1) > 8) picture();
  let v = film ? await patient(start(cue(film))) : null;
  if (!alive()) return;
  if (!v) await patient(picture());
  if (!alive()) return;
  body.classList.add('moving');
  pan = 0;
  const words = rewrite(home);
  if (v) {                                 // the film starts on the facade picture and ends on the living room picture
    await tween(v, IN, 120);
    if (!alive()) return;
    body.dataset.view = 'home';
    place('home', true);
    ({ v } = await finish(v, () => picture().then(() => { if (alive()) prepare(home); })));
    if (!alive()) return;
    await patient(picture());
    if (!alive()) return;
    await tween(room, IN, 160);
  } else {                                 // no film: the camera goes in through the window
    const [x, y] = windowCentre(to), g = seat;
    facade.style.transformOrigin = `${x}% ${y}%`;
    const move = `translate(${((g.w / 2 - g.w * x / 100) / g.w) * 100}%, ${((g.h / 2 - g.h * y / 100) / g.h) * 100}%) scale(6)`;
    tween(facade, [{ transform: 'translate(0%, 0%) scale(1)', opacity: 1 }, { opacity: 1, offset: .55 }, { transform: move, opacity: 0 }], 1500, 'cubic-bezier(.5,0,.6,1)');
    await sleep(850);
    if (!alive()) return;
    body.dataset.view = 'home';
    place('home', true);
    await tween(room, [{ opacity: 0, transform: 'translate(-9%, -9%) scale(1.18)' }, { opacity: 1, transform: NONE }], 950, 'ease-out');
  }
  await words;
  if (alive() && to.room !== 'living') await walk(home, to, alive);
}

async function leave(from, alive) {        // room → street
  const film = !calm() && manifest.films[`${from.level}-${from.side}`]?.out, to = { view: 'building' };
  const living = still({ ...from, room: 'living' }), picture = from.room === 'living' ? null : show(new Image(), living);
  const cued = film ? await patient(Promise.race([cue(film), sleep(LIMIT)])) : null;
  if (!alive()) return;
  body.classList.add('moving');
  const words = rewrite(to);
  if (picture) {                           // back to the living room first, quietly
    await patient(picture);
    if (alive()) await tween(room, OUT, 220);
    if (alive()) await show(room, living);
    if (alive()) await tween(room, IN, 220);
    if (!alive()) return;
  }
  let v = await patient(start(cued));
  if (!alive()) return;
  if (v) {                                 // the same film backwards: living room picture → facade picture
    v.classList.add('over');
    await tween(v, IN, 160);
    if (!alive()) return;
    room.style.opacity = 0;
    body.dataset.view = 'building';
    place('building', true);
    ({ v } = await finish(v));
    if (!alive()) return;
    facade.style.opacity = 1;
    await tween(v, OUT, 160);
  } else {
    body.dataset.view = 'building';
    place('building', true);
    const [x, y] = windowCentre(from);
    facade.style.transformOrigin = `${x}% ${y}%`;
    tween(room, [{ opacity: 1, transform: NONE }, { opacity: 0, transform: 'translate(-9%, -9%) scale(1.18)' }], 600, 'ease-in');
    await tween(facade, [{ transform: 'scale(4)', opacity: 0 }, { opacity: 1, offset: .4 }, { transform: 'scale(1)', opacity: 1 }], 1200, 'cubic-bezier(.3,.6,.2,1)');
  }
  await words;
}

async function walk(from, to, alive) {     // room → room inside one apartment
  const a = ROOMS.indexOf(from.room), b = ROOMS.indexOf(to.room), step = Math.sign(b - a), clips = [];
  for (let i = a; i !== b && !calm(); i += step) clips.push(`${ROOMS[i]}-${ROOMS[i + step]}-${to.side}`);
  for (const d of spots.children) d.classList.toggle('chosen', d.dataset.to === to.room);
  const picture = later(() => show(new Image(), still(to)));
  if (!clips.length || fit(1) > 8) picture();
  let words = null, shown = null, next = clips.length ? cue(clips[0]) : null;
  const depart = () => { body.classList.add('moving'); words ??= rewrite(to); };
  for (let i = 0; next; i++) {
    const v = await patient(start(next, clips.length > 1 ? 1.25 : 1));
    if (!alive()) return;
    if (!v) break;
    depart();
    next = clips[i + 1] ? cue(clips[i + 1]) : null;      // made ready while this one runs, so they join without a pause
    v.classList.add('over');
    if (shown) { v.style.opacity = 1; clear(shown); } else await tween(v, IN, 120);
    if (!alive()) return;
    shown = v;
    const run = await finish(v, next ? null : () => picture().then(() => { if (alive()) prepare(to); }));
    if (!alive()) return;
    shown = run.v;
    if (!run.whole) break;
  }
  await patient(picture());
  if (!alive()) return;
  depart();
  if (!shown) await tween(room, OUT, 250);
  if (alive()) await show(room, still(to));
  if (!alive()) return;
  if (shown) {
    room.style.opacity = 1;
    await tween(shown, OUT, 160);
  } else await tween(room, IN, 350);
  await words;
}

async function jump(to, alive) {           // any other change: a plain fade
  body.classList.add('moving');
  await tween(stage, [{ opacity: getComputedStyle(stage).opacity }, { opacity: 0 }], 220);
  if (alive() && to.view === 'home') await patient(show(room, still(to)));
  if (!alive()) return;
  write(to);
  rest(to);
  await tween(stage, IN, 320);
}

/* ───────── The address leads; a newer request cuts the running one ───────── */

let state = null;                          // where the address points
let here = null;                           // the view on screen
let order = 0, busy = false;

async function go() {
  const to = parse(), from = here, mine = ++order, alive = () => mine === order;
  const cut = busy && body.classList.contains('moving');  // the picture is already changing
  state = to;
  body.classList.remove('boot');           // a choice made while loading must not leave the page hidden
  loading.hidden = true;
  busy = true;
  if (cut) freeze();
  else films.forEach(clear);               // a film that was still loading for an earlier choice
  try {
    if (cut) await jump(to, alive);
    else if (path(to) === path(from)) ;    // the visitor changed their mind before anything moved
    else if (from.view === 'building') await enter(to, alive);
    else if (to.view === 'building') await leave(from, alive);
    else if (from.level === to.level && from.side === to.side) await walk(from, to, alive);
    else await jump(to, alive);
  } catch (error) {                        // whatever happens, nothing may stay hidden
    console.error(error);
  }
  if (!alive()) return;
  busy = false;
  stage.removeAttribute('style');
  write(to);
  rest(to);
  prepare(to);
}

/* ───────── Building the page ───────── */

const NS = 'http://www.w3.org/2000/svg';
const outline = id => { const [level, side] = id.split('-'); const [x0, x1] = COLUMN[side], [y0, y1] = ROW[level]; return `M${x0} ${y0}H${x1}V${y1}H${x0}Z`; };

let lit = null, soon = 0;
function light(id, fetchFilm = true) {
  lit = id;
  windows.classList.toggle('lit', !!id);
  for (const a of key.querySelectorAll('a')) a.classList.toggle('on', a.dataset.id === id);
  for (const n of document.querySelectorAll('.level')) n.classList.toggle('on', !!id && n.dataset.level === id[0]);
  clearTimeout(soon);
  if (!id) return;
  const [level, side] = id.split('-');
  $('veil').setAttribute('d', `M-2000-2000H3600V2900H-2000Z${outline(id)}`);
  $('edge').setAttribute('d', outline(id));
  $('tag').textContent = t.apartment(level, side);
  Object.assign($('tag').style, { left: `${(COLUMN[side][0] + COLUMN[side][1]) / 32}%`, top: `${(ROW[level][0] - 6) / 9}%` });
  if (fetchFilm) soon = setTimeout(() => { if (!busy && here.view === 'building') ahead([manifest.films[id]?.in, still({ room: 'living', side })]); }, 130);   // only where the mouse rests
}

function build() {
  for (const level of FLOORS) {
    for (const side of SIDES) {
      const [x0, x1] = COLUMN[side], [y0, y1] = ROW[level];
      const hit = document.createElementNS(NS, 'rect');
      for (const [k, v] of Object.entries({ x: x0, y: y0 - 2, width: x1 - x0, height: y1 - y0 + 5, 'data-id': `${level}-${side}` })) hit.setAttribute(k, v);
      $('hits').append(hit);
    }
    const n = el('span', { className: 'level', textContent: level });
    n.dataset.level = level;
    n.style.top = `${(ROW[level][0] + ROW[level][1]) / 18}%`;
    $('floorNumbers').append(n);
  }

  key.append(el('strong', { textContent: t.keyTitle }), el('span'), el('span', { className: 'side', textContent: t.left }), el('span', { className: 'side', textContent: t.right }));
  for (const level of FLOORS) {
    key.append(el('span', { textContent: level }));
    for (const side of SIDES) {
      const id = `${level}-${side}`, a = el('a', { href: `#/${id}` });
      a.dataset.id = id;
      a.classList.toggle('sold', config.apartments?.[id]?.status === 'sold');
      a.setAttribute('aria-label', t.apartment(level, side));
      key.append(a);
    }
  }

  for (const name of ROOMS) {
    const b = el('button', { type: 'button', textContent: t.rooms[name] });
    b.dataset.room = name;
    b.addEventListener('click', () => { if (state.view === 'home') travel(path({ ...state, room: name })); });
    roomsNav.append(b);
  }
}

/* ───────── Listeners ───────── */

function listen() {
  const id = e => e.target.closest?.('[data-id]')?.dataset.id || null;
  const hover = e => { if (e.pointerType !== 'touch' && !busy && here.view === 'building' && id(e) !== lit) light(id(e)); };
  for (const area of [windows, key]) {
    for (const name of ['pointerover', 'pointermove']) area.addEventListener(name, hover);
    area.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !busy) light(null); });
  }
  key.addEventListener('focusin', e => { if (e.target.matches(':focus-visible') && !busy) light(id(e)); });
  key.addEventListener('focusout', () => { if (!busy) light(null); });
  windows.addEventListener('click', e => { if (id(e)) travel(`#/${id(e)}`); });

  // an iPhone saving its battery starts a film only from a tap: the first one opens both players for good
  addEventListener('click', () => { for (const v of films) if (!v.hasAttribute('src')) { v.play().catch(() => {}); v.pause(); } }, { once: true, capture: true });

  // touch screens: a finger sliding over the building lights the windows as a mouse does; only a tap goes in
  let finger = null, sweptAt = -1e4;
  const under = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]')?.dataset.id || null;
  const mine = e => finger && e.pointerId === finger.pointer;
  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !e.isPrimary || state.view !== 'building' || busy) return;
    finger = { pointer: e.pointerId, x: e.clientX, y: e.clientY, at: under(e), slid: false };
    light(finger.at, false);
  });
  addEventListener('pointermove', e => {
    if (!mine(e)) return;
    finger.slid ||= Math.hypot(e.clientX - finger.x, e.clientY - finger.y) > 10;
    const at = under(e);
    if (at !== finger.at) light(finger.at = at, false);
  });
  addEventListener('pointerup', e => {
    if (!mine(e)) return;
    if (finger.slid) { sweptAt = performance.now(); light(finger.at); }     // stays lit, like a resting mouse
    finger = null;
  });
  addEventListener('pointercancel', e => { if (mine(e)) { finger = null; light(null); } });
  addEventListener('click', e => { if (performance.now() - sweptAt < 400) { e.preventDefault(); e.stopPropagation(); } }, true);
  addEventListener('contextmenu', e => { if (finger) e.preventDefault(); });   // holding still must not open a menu

  // upright screens: slide a finger to look across the room
  let drag = null;
  stage.addEventListener('pointerdown', e => { if (upright.matches && state.view === 'home' && !busy && !e.target.closest('.spot')) { drag = { x: e.clientX, pan }; stage.setPointerCapture(e.pointerId); } });
  stage.addEventListener('pointermove', e => { if (drag && !busy) slide(drag.pan + e.clientX - drag.x); });
  for (const name of ['pointerup', 'pointercancel']) stage.addEventListener(name, () => { drag = null; });

  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || state.view !== 'home') return;
    const i = ROOMS.indexOf(state.room);
    const next = e.key === 'Escape' ? { view: 'building' }
      : e.key === 'ArrowRight' && ROOMS[i + 1] ? { ...state, room: ROOMS[i + 1] }
      : e.key === 'ArrowLeft' && ROOMS[i - 1] ? { ...state, room: ROOMS[i - 1] } : null;
    if (next) travel(path(next));
  });

  addEventListener('click', e => {         // the links inside the page as well
    const link = handheld.matches && !(e.ctrlKey || e.metaKey || e.shiftKey) && e.target.closest?.('a[href^="#/"]');
    if (!link) return;
    e.preventDefault();
    travel(link.getAttribute('href'));
  });

  addEventListener('hashchange', go);
  addEventListener('resize', () => { if (!body.classList.contains('moving')) { place(here.view); write(here); } });
}

function measure() {                       // the network's speed, from the first picture
  const e = performance.getEntriesByType('resource').find(e => e.name.includes('/facade-'));
  if (!(e?.transferSize > 60000)) return;
  trip = clamp(e.responseStart - e.requestStart, 10, 400);
  pace[0] = speed(e.encodedBodySize, e.responseEnd - e.responseStart, true);
}

async function street() {                  // the facade, over the other connection if the first is stuck
  const drawn = facade.decode().catch(() => {});
  await Promise.race([drawn, sleep(2500)]);
  if (facade.complete && facade.naturalWidth) return;
  const name = 'facade-1920.webp';
  await Promise.race([drawn, bring(name, true, 1).done]);
  if (facade.complete && facade.naturalWidth || !store.get(name)?.url) return;
  facade.srcset = '';
  facade.src = store.get(name).url;
  await facade.decode().catch(() => {});
}

async function arrive() {
  build();
  state = here = parse();
  busy = true;
  place(state.view);
  write(state);
  listen();
  const first = state;
  const picture = state.view === 'home' ? show(room, still(state)) : street();
  const lettering = document.fonts.load('300 40px Jost').catch(() => {});                // the site's font, if it comes soon enough
  await patient(Promise.race([sleep(5000), Promise.all([picture, Promise.race([lettering, sleep(1200)])])]));
  measure();
  if (state !== first) return;             // the visitor has already chosen
  busy = false;
  rest(state);
  body.classList.remove('boot');
  prepare(state);
}

arrive().catch(error => { console.error(error); body.classList.remove('boot'); busy = false; });
