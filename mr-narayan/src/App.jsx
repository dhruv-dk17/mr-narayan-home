import React, { Component, Suspense, useCallback, useEffect, useRef, useState } from "react";
import HotspotLayer, { remapCover } from "./components/HotspotLayer";
import RoomFocus from "./components/RoomFocus";
import { LEVEL_SPECS, PROJECT_META } from "./data/narayanSpecs";
import { CHAPTERS, CLIPS, COPY, FACADE, LEVEL_ORDER, LEVELS, ROOM_PORTALS, SITE, levelPlan } from "./data/residence.config";

const Pano360 = React.lazy(() => import("./components/Pano360"));

const RETURN_RATE = 1.12;
const REVEAL_LEAD_SEC = 0.34;
const STILL_MS = 340;
const VIDEO_FADE_MS = 260;
const FALLBACK_MS = 700;
const OVERTURE_MIN_MS = 1900;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const decodeImg = (src) => {
  const i = new Image();
  i.src = src;
  return i.decode ? i.decode().catch(() => {}) : Promise.resolve();
};
const seekZero = (v) =>
  new Promise((res) => {
    if (v.readyState >= 2 && v.currentTime === 0) return res();
    let tm;
    const done = () => {
      clearTimeout(tm);
      v.removeEventListener("seeked", done);
      res();
    };
    v.addEventListener("seeked", done);
    tm = setTimeout(done, 800);
    try {
      v.currentTime = 0;
    } catch {
      done();
    }
  });
const waitFirstFrame = (v, timeout = 3000) =>
  new Promise((res, rej) => {
    const tm = setTimeout(() => rej(new Error("no frame")), timeout);
    const ok = () => {
      clearTimeout(tm);
      res();
    };
    if ("requestVideoFrameCallback" in v) v.requestVideoFrameCallback(ok);
    else {
      const onT = () => {
        v.removeEventListener("timeupdate", onT);
        ok();
      };
      v.addEventListener("timeupdate", onT);
      setTimeout(ok, 160);
    }
  });

const EditorialTitle = ({ text }) =>
  text.split(/\*(.+?)\*/g).map((part, idx) => (idx % 2 ? <em key={idx}>{part}</em> : <React.Fragment key={idx}>{part}</React.Fragment>));

const ArrowSvg = () => (
  <svg viewBox="0 0 16 10" width="16" height="10" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 5H1.5M5.5 1L1.5 5l4 4" />
  </svg>
);

const FullscreenSvg = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true">
    <path d="M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5" />
  </svg>
);

const CloseSvg = () => (
  <svg viewBox="0 0 14 14" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
    <path d="M2 2l10 10M12 2L2 12" />
  </svg>
);

class PanoErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onReady?.();
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="pano">
          <div className="pano-loading">This view is unavailable</div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [phase, setPhase] = useState("loading"); // loading | intro | facade | moving | plan | pano
  const [levelId, setLevelId] = useState(null);
  const [spot, setSpot] = useState(null);
  const [planStyle, setPlanStyle] = useState("plate"); // "plate" (3D dollhouse) | "cad" (CAD blueprint)
  const [liftDir, setLiftDir] = useState(0);
  const [showSpecs, setShowSpecs] = useState(false);

  const [showFacade, setShowFacade] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const [activeClip, setActiveClip] = useState(null);
  const [stillMs, setStillMs] = useState(STILL_MS);
  const [needTap, setNeedTap] = useState(false);
  const [movingMeta, setMovingMeta] = useState(null);
  const [planZoom, setPlanZoom] = useState(false);
  const [showPano, setShowPano] = useState(false);
  const [pseudoFs, setPseudoFs] = useState(false);
  const [hoverId, setHoverId] = useState(null);
  const [overtureDone, setOvertureDone] = useState(false);
  const [progress, setProgress] = useState(0);
  const [waitingFilm, setWaitingFilm] = useState(false);

  const stageRef = useRef(null);
  const videosRef = useRef({});
  const busyRef = useRef(false);
  const exitLockRef = useRef(false);
  const levelIdRef = useRef(null);
  levelIdRef.current = levelId;
  const [aspect, setAspect] = useState(16 / 9);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || !window.ResizeObserver) return;
    const ro = new ResizeObserver(() => el.clientHeight && setAspect(el.clientWidth / el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const loadedClips = useRef({});
  const failedClips = useRef(new Set());
  const loadClip = useCallback((key) => {
    if (loadedClips.current[key]) return loadedClips.current[key];
    const p = (async () => {
      const v = videosRef.current[key];
      if (!v) return false;
      try {
        const res = await fetch(`./media/${key}.mp4`);
        if (!res.ok) return false;
        const blob = await res.blob();
        v.src = URL.createObjectURL(blob);
        v.load();
        return await new Promise((resolve) => {
          const done = (ok) => resolve(ok);
          v.addEventListener("loadeddata", () => done(true), { once: true });
          v.addEventListener("error", () => done(false), { once: true });
          setTimeout(() => done(v.readyState >= 2), 8000);
        });
      } catch {
        return false;
      }
    })();
    loadedClips.current[key] = p;
    p.then((ok) => {
      if (!ok && loadedClips.current[key] === p) delete loadedClips.current[key];
    });
    return p;
  }, []);

  useEffect(() => {
    setShowFacade(true);
    setOvertureDone(true);
    setPhase("facade");
    Promise.all(["./media/facade.jpg", "./media/plan-g.jpg", "./media/plan-r1.jpg", "./media/plan-r2.jpg", "./media/plan-r3.jpg", "./media/plan-r4.jpg"].map(decodeImg));
  }, []);

  const fallbackFade = useCallback((fromKind, toKind, onDone) => {
    setActiveClip(null);
    setStillMs(FALLBACK_MS);
    if (fromKind === "facade") setShowFacade(false);
    if (fromKind === "plan") setShowPlan(false);
    if (toKind === "facade") setShowFacade(true);
    if (toKind === "plan") setShowPlan(true);
    setTimeout(() => {
      onDone?.();
      busyRef.current = false;
    }, FALLBACK_MS + 40);
  }, []);

  const playClip = useCallback(
    async (key, fromKind, toKind, onDone, autoPlayAttempt = true) => {
      busyRef.current = true;
      const v = videosRef.current[key];
      let ok = Boolean(v) && !failedClips.current.has(key);
      if (ok) {
        const slowTimer = setTimeout(() => setWaitingFilm(true), 250);
        ok = await Promise.race([loadClip(key), sleep(15000).then(() => false)]);
        clearTimeout(slowTimer);
        setWaitingFilm(false);
      }
      if (!ok) return fallbackFade(fromKind, toKind, onDone);

      await seekZero(v);
      try {
        await v.play();
      } catch (err) {
        if (!autoPlayAttempt && err?.name === "NotAllowedError") {
          setNeedTap(true);
          busyRef.current = false;
          return;
        }
        return fallbackFade(fromKind, toKind, onDone);
      }
      try {
        await waitFirstFrame(v);
      } catch {
        v.pause();
        return fallbackFade(fromKind, toKind, onDone);
      }

      setNeedTap(false);
      setActiveClip(key);
      setStillMs(VIDEO_FADE_MS);
      if (fromKind === "facade") setShowFacade(false);
      if (fromKind === "plan") setShowPlan(false);

      let revealed = false;
      let finished = false;
      let onTimeUpdate = null;
      const reveal = () => {
        if (revealed) return;
        revealed = true;
        setStillMs(STILL_MS);
        if (toKind === "facade") setShowFacade(true);
        if (toKind === "plan") setShowPlan(true);
      };
      const finish = async () => {
        if (finished) return;
        finished = true;
        v.removeEventListener("ended", finish);
        v.removeEventListener("error", finish);
        if (onTimeUpdate) v.removeEventListener("timeupdate", onTimeUpdate);
        reveal();
        await sleep(STILL_MS + 40);
        setActiveClip(null);
        v.pause();
        onDone?.();
        busyRef.current = false;
        seekZero(v);
      };

      if ("requestVideoFrameCallback" in v) {
        const tick = (_now, meta) => {
          if (v.duration - meta.mediaTime <= REVEAL_LEAD_SEC) reveal();
          if (!finished) v.requestVideoFrameCallback(tick);
        };
        v.requestVideoFrameCallback(tick);
      } else {
        onTimeUpdate = () => {
          if (v.duration - v.currentTime <= REVEAL_LEAD_SEC) reveal();
        };
        v.addEventListener("timeupdate", onTimeUpdate);
      }
      v.addEventListener("ended", finish);
      v.addEventListener("error", finish);
    },
    [fallbackFade, loadClip]
  );

  useEffect(() => {
    if (phase === "intro" && !busyRef.current) {
      playClip("intro", null, "facade", () => setPhase("facade"), false);
    }
  }, [phase, playClip]);

  const enterLevel = useCallback(
    (id) => {
      setHoverId(null);
      setSpot(null);
      setShowPano(false);
      setPlanZoom(false);
      setActiveClip(null);
      setLiftDir(0);
      setLevelId(id);
      setShowFacade(false);
      setShowPlan(true);
      setPhase("plan");
    },
    []
  );

  const backToFacade = useCallback(() => {
    setHoverId(null);
    setShowPano(false);
    setPlanZoom(false);
    setActiveClip(null);
    setSpot(null);
    setShowPlan(false);
    setShowFacade(true);
    setPhase("facade");
    setLevelId(null);
  }, []);

  const enterRoom = useCallback((s, targetLevelId = null) => {
    setHoverId(null);
    if (targetLevelId && targetLevelId !== levelIdRef.current) {
      setLevelId(targetLevelId);
    }
    setSpot(s);
    setPlanZoom(false);
    setPhase("pano");
    setShowPano(true);
  }, []);

  const handlePortalJump = useCallback((portal) => {
    const targetPlan = levelPlan(portal.toLevel);
    const targetSpot = targetPlan.spots.find((x) => x.id === portal.toRoom) || targetPlan.spots[0];
    if (targetSpot) {
      enterRoom(targetSpot, portal.toLevel);
    }
  }, [enterRoom]);

  const backToPlan = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    setPseudoFs(false);
    setShowPano(false);
    setPlanZoom(false);
    setShowPlan(true);
    setPhase("plan");
    setSpot(null);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
      return;
    }
    if (el.requestFullscreen) el.requestFullscreen().catch(() => setPseudoFs((v) => !v));
    else setPseudoFs((v) => !v);
  }, []);

  useEffect(() => {
    const onFs = () => setPseudoFs(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (showSpecs) setShowSpecs(false);
      else if (phase === "pano" && !document.fullscreenElement) pseudoFs ? setPseudoFs(false) : backToPlan();
      else if (phase === "plan") backToFacade();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [backToFacade, backToPlan, phase, pseudoFs, showSpecs]);

  const jumpChapter = (idx) => {
    if (busyRef.current) return;
    if (idx === 1) backToFacade();
    else if (idx === 2) enterLevel(levelId || "r1");
    else if (idx === 3) {
      const lid = levelId || "r3";
      setLevelId(lid);
      enterRoom(levelPlan(lid).spots[0]);
    }
  };

  const lv = levelId ? LEVELS[levelId] : null;
  const plan = levelPlan(levelId);
  const spec = LEVEL_SPECS[levelId || "r1"];
  const isCad = planStyle === "cad";
  const hoveredFacadeSpot = FACADE.spots.find((s) => s.id === hoverId);
  const glowClip = hoveredFacadeSpot
    ? `polygon(${hoveredFacadeSpot.poly.map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`).join(", ")})`
    : "polygon(0 0, 0 0, 0 0)";

  const chapterIndex =
    phase === "loading" || phase === "intro" ? 0 : phase === "facade" ? 1 : phase === "plan" || phase === "moving" ? (movingMeta?.to === "facade" ? 1 : 2) : 3;
  const isPlanLike = phase === "plan" || phase === "pano" || (phase === "moving" && movingMeta?.to === "plan");

  const activeSpotPt = spot ? (isCad && spot.cadC ? spot.cadC : spot.c) : [0.5, 0.5];
  const zoomOrigin = remapCover(activeSpotPt, plan.ratio, aspect);

  const copy =
    phase === "moving" && movingMeta
      ? movingMeta.to === "plan"
        ? COPY.up(lv)
        : COPY.down
      : phase === "plan" && lv
      ? hoverId
        ? (() => {
            const hs = plan.spots.find((x) => x.id === hoverId);
            return hs ? { eyebrow: `${lv.code} · ${hs.facing} · ${hs.size}`, title: hs.label, sub: hs.note } : COPY.plan(lv);
          })()
        : COPY.plan(lv)
      : phase === "pano" && lv && spot
      ? COPY.room(lv, spot)
      : phase === "facade"
      ? hoverId
        ? (() => {
            const sp = LEVEL_SPECS[hoverId];
            return { eyebrow: `Level ${sp.n} · ${sp.code} · ${sp.footprint}`, title: sp.title || sp.code, sub: sp.summary };
          })()
        : COPY.facade
      : COPY.intro;

  const backInfo =
    phase === "pano"
      ? { fn: backToPlan, short: COPY.actions.toPlan, label: COPY.actions.toPlanLong }
      : phase === "plan"
      ? { fn: backToFacade, short: COPY.actions.toFacade, label: COPY.actions.toFacade }
      : null;

  return (
    <div className={`app scene-${phase}${isPlanLike ? " plan-like" : ""}`}>
      {!overtureDone && (
        <div className={`overture${phase === "loading" ? "" : " gone"}`}>
          <div className="ov-in">
            <span className="mark" aria-hidden="true" />
            <h1 className="ov-name" aria-label={SITE.name}>
              {[...SITE.name.toUpperCase()].map((ch, i) => (
                <span key={i} style={{ "--i": i }}>
                  {ch === " " ? "\u00A0" : ch}
                </span>
              ))}
            </h1>
            <p className="ov-tag">{COPY.overture.tag}</p>
            <div className="ov-meter">
              <i className={phase === "loading" ? "live" : "done"} style={phase === "loading" ? { transform: `scaleX(${progress})` } : undefined} />
            </div>
          </div>
        </div>
      )}

      <header className={`top${backInfo ? " has-back" : ""}`}>
        <div className="lnav">
          <div className="brand">
            <span className="mark" aria-hidden="true" />
            <span className="nm">{SITE.name}</span>
          </div>
          {backInfo && <i className="sep" aria-hidden="true" />}
          <div className="ret">
            {backInfo && (
              <button className="back" onClick={backInfo.fn} aria-label={backInfo.label}>
                <span className="ic">
                  <ArrowSvg />
                </span>
                <span className="tx">
                  <small>{COPY.actions.returnTo}</small>
                  <em>{backInfo.short}</em>
                </span>
              </button>
            )}
          </div>
        </div>

        <nav className="chapters" aria-label="Journey">
          {CHAPTERS.map((label, idx) => {
            const cls = idx < chapterIndex ? "past" : idx === chapterIndex ? "now" : "next";
            const clickable = idx >= 1 && (idx !== chapterIndex);
            return clickable ? (
              <button key={label} className={`chap ${cls}`} onClick={() => jumpChapter(idx)}>
                <b>{String(idx + 1).padStart(2, "0")}</b>
                <span>{label}</span>
              </button>
            ) : (
              <div key={label} className={`chap ${cls}`} aria-current={cls === "now" ? "step" : undefined}>
                <b>{String(idx + 1).padStart(2, "0")}</b>
                <span>{label}</span>
              </div>
            );
          })}
        </nav>

        <div className="mchap" aria-hidden="true">
          <b>{String(chapterIndex + 1).padStart(2, "0")}</b>
          <span>{CHAPTERS[chapterIndex]}</span>
        </div>

        <div className="top-tools">
          {(phase === "plan" || phase === "pano") && (
            <button
              className={`tool-link${isCad ? " on" : ""}`}
              onClick={() => setPlanStyle((s) => (s === "plate" ? "cad" : "plate"))}
              title="Toggle 3D isometric dollhouse vs original architectural CAD sheet"
            >
              {isCad ? "3D Dollhouse" : "CAD Sheet"}
            </button>
          )}
          <button className={`tool-link${showSpecs ? " on" : ""}`} onClick={() => setShowSpecs((v) => !v)}>
            CAD Specs
          </button>
        </div>
      </header>

      <main className="main">
        <div className="exhibit">
          <div className={`stage${pseudoFs ? " pseudo-fs" : ""}${phase === "plan" ? " is-plan" : ""}`} ref={stageRef}>
            {CLIPS.map((key) => (
              <video
                key={key}
                ref={(el) => {
                  videosRef.current[key] = el;
                  if (el && key.endsWith("r")) {
                    el.defaultPlaybackRate = RETURN_RATE;
                    el.playbackRate = RETURN_RATE;
                  }
                }}
                className={`layer vid${activeClip === key ? " on" : ""}`}
                muted
                playsInline
                preload="auto"
                disablePictureInPicture
              />
            ))}

            <img
              className="layer img facade-img"
              style={{ opacity: showFacade ? 1 : 0, "--still": `${stillMs}ms` }}
              src={FACADE.img}
              alt={FACADE.alt}
              draggable="false"
            />
            <img
              className="layer img facade-glow"
              style={{ opacity: showFacade && hoverId ? 0.9 : 0, clipPath: glowClip }}
              src={FACADE.glowImg}
              alt=""
              aria-hidden="true"
              draggable="false"
            />

            <div
              key={levelId || "none"}
              className={`layer planwrap${liftDir > 0 ? " lift-up" : liftDir < 0 ? " lift-down" : ""}`}
              style={{
                opacity: showPlan ? 1 : 0,
                "--still": `${stillMs}ms`,
                transformOrigin: `${zoomOrigin[0]}% ${zoomOrigin[1]}%`,
                transform: planZoom ? "scale(2.6)" : "scale(1)",
              }}
            >
              <img className="fill" src={isCad ? plan.cad : plan.plate} alt={`Level ${lv ? lv.code : ""} architectural plan`} draggable="false" />
            </div>

            <div className="edge" aria-hidden="true" />

            <div className={`layer ui${phase === "facade" ? " on" : ""}`}>
              {phase === "facade" && (
                <HotspotLayer
                  kind="facade"
                  spots={FACADE.spots}
                  ratio={FACADE.ratio}
                  aspect={aspect}
                  hover={hoverId}
                  onHover={(id) => {
                    setHoverId(id);
                    id && loadClip(id);
                  }}
                  onPick={(s) => enterLevel(s.id)}
                  hint="Five levels of Mr. Narayan Residence"
                />
              )}
            </div>

            <div className={`layer ui${phase === "plan" ? " on" : ""}`}>
              {phase === "plan" && (
                <HotspotLayer
                  kind="plan"
                  spots={plan.spots}
                  ratio={plan.ratio}
                  aspect={aspect}
                  hover={hoverId}
                  onHover={setHoverId}
                  onPick={enterRoom}
                  hint="Spaces of this level"
                  isCad={isCad}
                />
              )}
            </div>

            {phase === "pano" && spot && (
              <div className={`layer pano-wrap${showPano ? " on" : ""}`}>
                <PanoErrorBoundary onReady={() => setShowPano(true)}>
                  {spot.pano ? (
                    <Suspense fallback={<div className="pano"><div className="pano-loading"><span className="hair" />Preparing 360° view</div></div>}>
                      <Pano360
                        src={spot.pano}
                        portals={ROOM_PORTALS[spot.id] || []}
                        onPortal={handlePortalJump}
                        onReady={() => setTimeout(() => !exitLockRef.current && setShowPano(true), 240)}
                      />
                    </Suspense>
                  ) : (
                    <RoomFocus
                      plateSrc={plan.plate}
                      cadSrc={plan.cad}
                      spot={spot}
                      levelCode={lv?.code || ""}
                      initialCad={isCad}
                      onReady={() => setShowPano(true)}
                    />
                  )}
                </PanoErrorBoundary>

                <div className="pano-ui">
                  <button className="fs-back" onClick={backToPlan} aria-label={COPY.actions.toPlanLong}>
                    <ArrowSvg />
                    <span>{COPY.actions.toPlanLong}</span>
                  </button>
                  <div className="pano-room-rail">
                    {plan.spots.map((s) => (
                      <button key={s.id} className={s.id === spot.id ? "on" : ""} onClick={() => enterRoom(s)}>
                        {s.label}
                        {s.pano ? " · 360°" : ""}
                      </button>
                    ))}
                  </div>
                  <button className="icon" onClick={toggleFullscreen} aria-label={pseudoFs ? COPY.actions.exitFullscreen : COPY.actions.fullscreen}>
                    <FullscreenSvg />
                  </button>
                </div>
              </div>
            )}

            {waitingFilm && (
              <div className="wait" role="status">
                <span className="hair" />
                {COPY.overture.film}
              </div>
            )}
            {phase === "intro" && needTap && (
              <button className="begin" onClick={() => playClip("intro", null, "facade", () => setPhase("facade"), true)}>
                <span className="play" aria-hidden="true" />
                {COPY.actions.begin}
              </button>
            )}
          </div>

          <section className="caption">
            <div className="stmt" key={`${phase}-${levelId}-${hoverId}`}>
              <p className="eyebrow">{copy.eyebrow}</p>
              <h2 className="title">
                <EditorialTitle text={copy.title} />
              </h2>
            </div>
            <p className="sub">{copy.sub}</p>
            <div className={`levels${phase === "facade" || phase === "plan" ? " live" : ""}`} role="group" aria-label="Levels">
              {LEVEL_ORDER.map((id) => (
                <button
                  key={id}
                  className={`lv${levelId === id ? " cur" : ""}${hoverId === id ? " hov" : ""}`}
                  onClick={() => enterLevel(id)}
                  onPointerEnter={() => phase === "facade" && setHoverId(id)}
                  onPointerLeave={() => phase === "facade" && setHoverId(null)}
                >
                  <b>{LEVELS[id].n}</b>
                  <em>{LEVELS[id].code}</em>
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>

      {showSpecs && (
        <aside className="specs-drawer" aria-label="CAD Architectural Specifications">
          <div className="specs-head">
            <div>
              <small>
                {PROJECT_META.architect} · {PROJECT_META.plot}
              </small>
              <h3>{spec ? `${LEVELS[spec.id].n} · ${LEVELS[spec.id].code} (${spec.footprint})` : PROJECT_META.name}</h3>
            </div>
            <button className="specs-close" onClick={() => setShowSpecs(false)} aria-label="Close specifications">
              <CloseSvg />
            </button>
          </div>
          <p className="specs-sum">{spec.summary}</p>
          <p className="specs-core">{PROJECT_META.orientation}</p>
          <div className="specs-grid">
            {spec.rooms.map((r) => (
              <div key={r.name} className="specs-card">
                <strong>{r.name}</strong>
                <span>{r.size}</span>
                <small>{r.note}</small>
              </div>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}
