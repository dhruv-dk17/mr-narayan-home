// 360° view: an equirectangular picture projected by a single shader, with no library.
const VERT = `#version 300 es
in vec2 p; out vec2 v;
void main() { v = p; gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D img; uniform vec2 size; uniform vec2 look; uniform vec2 lens; uniform float flip;
in vec2 v; out vec4 color;
const float PI = 3.141592653589793;
// Catmull-Rom: keeps the picture sharp when enlarged
vec3 sharp(vec2 uv) {
  vec2 q = uv * size, c = floor(q - .5) + .5, f = q - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w = w1 + w2;
  vec2 a = (c - 1.) / size, b = (c + w2 / w) / size, d = (c + 2.) / size;
  return texture(img, vec2(b.x, a.y)).rgb * w.x * w0.y + texture(img, vec2(a.x, b.y)).rgb * w0.x * w.y
       + texture(img, b).rgb * w.x * w.y + texture(img, vec2(d.x, b.y)).rgb * w3.x * w.y
       + texture(img, vec2(b.x, d.y)).rgb * w.x * w3.y
       + texture(img, a).rgb * w0.x * w0.y + texture(img, vec2(d.x, a.y)).rgb * w3.x * w0.y
       + texture(img, vec2(a.x, d.y)).rgb * w0.x * w3.y + texture(img, d).rgb * w3.x * w3.y;
}
void main() {
  vec3 r = normalize(vec3(v * lens, -1.));
  float s = sin(look.y), k = cos(look.y);
  r = vec3(r.x, r.y * k - r.z * s, r.y * s + r.z * k);
  vec2 uv = vec2((atan(r.x, -r.z) + look.x) / (2. * PI) + .5, .5 - asin(clamp(r.y, -1., 1.)) / PI);
  if (flip > .5) uv.x = 1. - uv.x;
  color = vec4(clamp(sharp(uv), 0., 1.), 1.);
}`;

const RAD = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const picture = src => new Promise((ok, ko) => {
  const i = new Image();
  i.onload = () => (i.decode ? i.decode().then(() => ok(i), () => ok(i)) : ok(i));
  i.onerror = () => ko(new Error(src));
  i.src = src;
});

export function createTour(box, calm) {
  const canvas = document.createElement('canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  let loc, image = null, flip = 0, frame = 0, last = 0, ticket = 0;
  const cam = { yaw: 0, pitch: 0, fov: 75, want: 75, vy: 0, vp: 0, drift: false };
  const down = new Map();
  let pinch = 0;

  function build() {
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    loc = Object.fromEntries(['size', 'look', 'lens', 'flip'].map(n => [n, gl.getUniformLocation(prog, n)]));
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  function upload() {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.uniform2f(loc.size, image.naturalWidth, image.naturalHeight);
  }
  function fit() {
    const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
  }
  // resting vertical field: wider when the frame is narrow
  const restFov = () => (canvas.clientWidth > canvas.clientHeight * 1.15 ? 64 : 78);

  function draw() {
    fit();
    const t = Math.tan(cam.fov * RAD / 2);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(loc.look, cam.yaw, cam.pitch);
    gl.uniform2f(loc.lens, t * canvas.width / canvas.height, t);
    gl.uniform1f(loc.flip, flip);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function tick(now) {
    frame = 0;
    if (!image || gl.isContextLost()) return;
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    if (!down.size) {
      cam.yaw += cam.vy * dt; cam.pitch += cam.vp * dt;
      const f = Math.exp(-4.2 * dt); cam.vy *= f; cam.vp *= f;
      if (cam.drift) cam.yaw += .045 * dt;
    }
    cam.pitch = clamp(cam.pitch, -80 * RAD, 80 * RAD);
    cam.fov += (cam.want - cam.fov) * (1 - Math.exp(-7 * dt));
    draw();
    if (cam.drift || down.size || Math.abs(cam.vy) + Math.abs(cam.vp) > .002 || Math.abs(cam.want - cam.fov) > .02) wake();
  }
  function wake() { if (!frame) { if (!last) last = performance.now(); frame = requestAnimationFrame(tick); } }
  function touch() { cam.drift = false; last = performance.now(); wake(); }

  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', e => {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    down.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    cam.vy = cam.vp = 0;
    if (down.size === 2) pinch = spread();
    touch();
  });
  canvas.addEventListener('pointermove', e => {
    const p = down.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Math.max(8, e.timeStamp - p.t) / 1000;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (down.size === 2) { const s = spread(); cam.want = clamp(cam.want * pinch / s, 34, 92); pinch = s; return; }
    const k = cam.fov * RAD / canvas.clientHeight;
    cam.yaw -= dx * k; cam.pitch += dy * k;
    cam.vy = cam.vy * .6 - dx * k / dt * .4; cam.vp = cam.vp * .6 + dy * k / dt * .4;
  });
  const up = e => {
    const p = down.get(e.pointerId);
    if (!p) return;
    if (e.timeStamp - p.t > 90 || calm()) cam.vy = cam.vp = 0;
    down.delete(e.pointerId); touch();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  const zoom = k => { cam.want = clamp(cam.want * k, 34, 92); touch(); };
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0011)); }, { passive: false });
  canvas.addEventListener('keydown', e => {
    const s = 7 * RAD, move = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
    if (move) { cam.vy += move[0] * 4; cam.vp += move[1] * 4; } else if (e.key === '+' || e.key === '=') zoom(.88); else if (e.key === '-') zoom(1.14); else return;
    e.preventDefault(); touch();
  });

  const tools = document.createElement('div');
  tools.className = 'zoom';
  const [plus, minus] = ['+', '\u2212'].map((c, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = c;
    b.addEventListener('click', () => zoom(i ? 1.2 : .83));
    tools.append(b);
    return b;
  });

  if (gl) {
    build();
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { build(); if (image) { upload(); wake(); } });
    new ResizeObserver(() => { if (image) { cam.want = clamp(cam.want, 34, 92); last = performance.now(); wake(); } }).observe(canvas);
    box.append(canvas, tools);
  }

  return {
    // yaw: horizontal fraction of the picture to look at on arrival
    async open(src, { yaw = .5, mirror = false } = {}) {
      const mine = ++ticket, pic = await picture(src);
      if (mine !== ticket) return;
      if (!gl) {
        const flat = Object.assign(document.createElement('div'), { className: 'flat' });
        pic.alt = ''; if (mirror) pic.style.scale = '-1 1';
        flat.append(pic); box.replaceChildren(flat);
        flat.scrollLeft = (mirror ? 1 - yaw : yaw) * flat.scrollWidth - flat.clientWidth / 2;
        return;
      }
      image = pic; flip = mirror ? 1 : 0; upload();
      Object.assign(cam, { yaw: (mirror ? .5 - yaw : yaw - .5) * 2 * Math.PI, pitch: -4 * RAD, vy: 0, vp: 0, drift: !calm(), want: restFov(), fov: restFov() + (calm() ? 0 : 14) });
      last = performance.now(); draw(); wake();
    },
    close() { ticket++; image = null; cancelAnimationFrame(frame); frame = 0; down.clear(); },
    label(view, zoomIn, zoomOut) {
      canvas.setAttribute('aria-label', view);
      plus.setAttribute('aria-label', zoomIn); minus.setAttribute('aria-label', zoomOut);
    },
  };
}
