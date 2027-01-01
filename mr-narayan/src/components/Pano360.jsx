import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const lonLatToVec = (lonDeg, latDeg, out, radius = 420) => {
  const phi = THREE.MathUtils.degToRad(90 - latDeg);
  const theta = THREE.MathUtils.degToRad(lonDeg);
  return out.set(
    radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
};

const PortalArrow = ({ kind }) => {
  if (kind === "up") {
    return (
      <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 10V2M2.5 5.5L6 2l3.5 3.5" />
      </svg>
    );
  }
  if (kind === "down") {
    return (
      <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 2v8M2.5 6.5L6 10l3.5-3.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 6h8M6.5 2.5L10 6l-3.5 3.5" />
    </svg>
  );
};

/**
 * Persistent WebGL 360° sphere viewer — keeps the GPU context alive across
 * room switches for zero black-flash, silky FOV fly-in transitions, and
 * locked 60fps Matterport-style 3D portal tag projection.
 */
export default function Pano360({ src, portals = [], onPortal, onReady }) {
  const hostRef = useRef(null);
  const portalRefs = useRef([]);
  const portalsRef = useRef(portals);
  portalsRef.current = portals;

  const matRef = useRef(null);
  const stateRef = useRef({
    lon: 180,
    lat: -4,
    fov: 75,
    targetFov: 75,
    vLon: 0,
    vLat: 0,
    drag: false,
    lastX: 0,
    lastY: 0,
    auto: false,
    zoomingTo: null,
    dirty: true,
  });
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const rendererRef = useRef(null);
  const loaderRef = useRef(null);

  const [loaded, setLoaded] = useState(false);
  const [fading, setFading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  // 1) Mount ONE persistent WebGLRenderer (never torn down between rooms!)
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch {
      setFailed(true);
      onReadyRef.current?.();
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "pano-canvas";
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;
    loaderRef.current = new THREE.TextureLoader();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 1100);
    const geo = new THREE.SphereGeometry(500, 72, 48);
    geo.scale(-1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0x0e1117 });
    matRef.current = mat;
    scene.add(new THREE.Mesh(geo, mat));

    // Pre-allocated vectors (zero GC pauses in 60fps loop!)
    const projVec = new THREE.Vector3();
    const worldVec = new THREE.Vector3();
    const normVec = new THREE.Vector3();
    const camDir = new THREE.Vector3();

    const projectPortals = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      camera.getWorldDirection(camDir);
      const list = portalsRef.current || [];
      for (let i = 0; i < list.length; i++) {
        const dom = portalRefs.current[i];
        if (!dom) continue;
        const p = list[i];
        lonLatToVec(p.lon, p.lat, worldVec, 420);
        normVec.copy(worldVec).normalize();
        const dot = normVec.dot(camDir);
        if (dot <= 0.18) {
          dom.style.opacity = "0";
          dom.style.pointerEvents = "none";
          continue;
        }
        projVec.copy(worldVec).project(camera);
        if (projVec.z < -1 || projVec.z > 1) {
          dom.style.opacity = "0";
          dom.style.pointerEvents = "none";
          continue;
        }
        const x = (projVec.x * 0.5 + 0.5) * w;
        const y = (-projVec.y * 0.5 + 0.5) * h;
        const inView = x > -60 && x < w + 60 && y > -40 && y < h + 40;
        const edgeFade = inView ? Math.min(1, (dot - 0.18) / 0.25) : 0;
        dom.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        dom.style.opacity = edgeFade.toFixed(2);
        dom.style.pointerEvents = edgeFade > 0.25 ? "auto" : "none";
      }
    };

    const resize = () => {
      if (!el.clientWidth || !el.clientHeight) return;
      renderer.setSize(el.clientWidth, el.clientHeight, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      stateRef.current.dirty = true;
      projectPortals();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    const pointers = new Map();
    let pinchDist = 0;
    const MIN_FOV = 35, MAX_FOV = 95;

    const onDown = (e) => {
      if (e.target.closest?.(".pano-portal")) return;
      el.setPointerCapture?.(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      const st = stateRef.current;
      st.auto = false;
      st.zoomingTo = null;
      if (pointers.size === 1) {
        st.drag = true;
        st.lastX = e.clientX;
        st.lastY = e.clientY;
        st.vLon = st.vLat = 0;
        el.classList.add("grabbing");
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinchDist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
    };
    const onMove = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      const st = stateRef.current;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        st.targetFov = THREE.MathUtils.clamp(st.targetFov - (d - pinchDist) * 0.12, MIN_FOV, MAX_FOV);
        pinchDist = d;
        return;
      }
      if (!st.drag) return;
      const k = st.fov / el.clientHeight;
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      st.vLon = -dx * k;
      st.vLat = dy * k;
      st.lon += st.vLon;
      st.lat = THREE.MathUtils.clamp(st.lat + st.vLat, -85, 85);
    };
    const onUp = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 0) {
        stateRef.current.drag = false;
        el.classList.remove("grabbing");
      }
    };
    const onWheel = (e) => {
      e.preventDefault();
      const st = stateRef.current;
      st.auto = false;
      st.zoomingTo = null;
      st.targetFov = THREE.MathUtils.clamp(st.targetFov + e.deltaY * 0.04, MIN_FOV, MAX_FOV);
    };
    const onKey = (e) => {
      const st = stateRef.current;
      st.auto = false;
      if (e.key === "ArrowLeft") st.lon -= 4;
      else if (e.key === "ArrowRight") st.lon += 4;
      else if (e.key === "ArrowUp") st.lat = Math.min(85, st.lat + 4);
      else if (e.key === "ArrowDown") st.lat = Math.max(-85, st.lat - 4);
      else if (e.key === "+" || e.key === "=") st.targetFov = Math.max(MIN_FOV, st.targetFov - 4);
      else if (e.key === "-") st.targetFov = Math.min(MAX_FOV, st.targetFov + 4);
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);

    let raf = 0;
    let lastT = performance.now();
    const prev = { lon: NaN, lat: NaN, fov: NaN };

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      const st = stateRef.current;

      if (st.zoomingTo) {
        const ease = 1 - Math.pow(0.0018, dt);
        st.auto = false;
        st.lon += (st.zoomingTo.lon - st.lon) * ease;
        st.lat += (st.zoomingTo.lat - st.lat) * ease;
        st.targetFov = 46;
      } else if (!st.drag) {
        st.lon += st.vLon;
        st.lat = THREE.MathUtils.clamp(st.lat + st.vLat, -85, 85);
        st.vLon *= Math.pow(0.04, dt);
        st.vLat *= Math.pow(0.04, dt);
        if (Math.abs(st.vLon) < 0.002) st.vLon = 0;
        if (Math.abs(st.vLat) < 0.002) st.vLat = 0;
        if (st.auto) st.lon += dt * 1.6;
      }

      const fovEase = 1 - Math.pow(0.004, dt);
      st.fov += (st.targetFov - st.fov) * fovEase;
      if (Math.abs(st.targetFov - st.fov) < 0.01) st.fov = st.targetFov;

      if (!st.dirty && st.lon === prev.lon && st.lat === prev.lat && st.fov === prev.fov) return;
      st.dirty = false;
      prev.lon = st.lon;
      prev.lat = st.lat;
      prev.fov = st.fov;

      camera.fov = st.fov;
      camera.updateProjectionMatrix();
      const phi = THREE.MathUtils.degToRad(90 - st.lat);
      const theta = THREE.MathUtils.degToRad(st.lon);
      camera.lookAt(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
      renderer.render(scene, camera);
      projectPortals();
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      mat.map?.dispose();
      mat.dispose();
      geo.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      matRef.current = null;
      rendererRef.current = null;
    };
  }, []);

  // 2) Smoothly swap room texture on the persistent GPU sphere (zero context rebuild!)
  useEffect(() => {
    const mat = matRef.current;
    const loader = loaderRef.current;
    const renderer = rendererRef.current;
    if (!mat || !loader || !renderer || !src) return;

    let dead = false;
    setFailed(false);
    setFading(true);

    const loadTex = (retry) => {
      loader.load(
        src,
        (tex) => {
          if (dead) return tex.dispose();
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
          tex.minFilter = THREE.LinearFilter;
          const oldMap = mat.map;
          mat.map = tex;
          mat.color.set(0xffffff);
          mat.needsUpdate = true;
          oldMap?.dispose();

          // Instant crisp arrival — no auto-rotate or FOV bounce
          const st = stateRef.current;
          st.zoomingTo = null;
          st.lon = 180;
          st.lat = -4;
          st.vLon = 0;
          st.vLat = 0;
          st.fov = 75;
          st.targetFov = 75;
          st.auto = false;
          st.dirty = true;

          setLoaded(true);
          requestAnimationFrame(() => {
            if (!dead) {
              setFading(false);
              onReadyRef.current?.();
            }
          });
        },
        undefined,
        () => {
          if (dead) return;
          if (retry) setTimeout(() => !dead && loadTex(false), 1200);
          else {
            setFailed(true);
            setFading(false);
            onReadyRef.current?.();
          }
        }
      );
    };
    loadTex(true);
    return () => {
      dead = true;
    };
  }, [src, retryKey]);

  const handlePortalClick = (e, p) => {
    e.stopPropagation();
    onPortal?.(p);
  };

  return (
    <div className={`pano${fading ? " is-fading" : ""}`} ref={hostRef} tabIndex={0} aria-label="Panorama 360°">
      {loaded && !fading && portals.length > 0 && (
        <div className="pano-portals" aria-label="Connected rooms">
          {portals.map((p, idx) => (
            <button
              key={`${p.toLevel}-${p.toRoom}-${idx}`}
              ref={(el) => (portalRefs.current[idx] = el)}
              className={`pano-portal kind-${p.kind || "next"}`}
              style={{ opacity: 0, pointerEvents: "none" }}
              onClick={(e) => handlePortalClick(e, p)}
              title={`Step into ${p.label}`}
            >
              <span className="pp-ring" aria-hidden="true">
                <PortalArrow kind={p.kind} />
              </span>
              <span className="pp-label">{p.label}</span>
            </button>
          ))}
        </div>
      )}

      {!loaded && !failed && (
        <div className="pano-loading">
          <span className="hair" />
          Preparing the room
        </div>
      )}
      {failed && (
        <div className="pano-loading" style={{ pointerEvents: "auto" }}>
          This view is unavailable
          <button className="retry" onClick={() => setRetryKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
