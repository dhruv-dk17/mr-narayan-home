import React, { useRef } from "react";
import { LEVELS } from "../data/residence.config";

export function remapCover([x, y], mediaRatio, stageAspect = 16 / 9) {
  if (stageAspect > mediaRatio) {
    const scale = mediaRatio / stageAspect;
    y = (y - (1 - scale) / 2) / scale;
  } else {
    const scale = stageAspect / mediaRatio;
    x = (x - (1 - scale) / 2) / scale;
  }
  return [x * 100, y * 100];
}

export default function HotspotLayer({ kind, spots, ratio, aspect = 16 / 9, hover, onHover, onPick, hint, isCad = false }) {
  const viewH = Math.round(1000 / ratio);
  const getPoly = (spot) => (isCad && spot.cadPoly ? spot.cadPoly : spot.poly);
  const getCenter = (spot) => (isCad && spot.cadC ? spot.cadC : spot.c);
  const toPts = (poly) => poly.map(([x, y]) => `${(x * 1000).toFixed(1)},${(y * viewH).toFixed(1)}`).join(" ");
  const spanX = (poly) => {
    const xs = poly.map((p) => remapCover(p, ratio, aspect)[0]);
    return [Math.min(...xs), Math.max(...xs)];
  };

  const lastRef = useRef(null);
  const active = spots.find((s) => s.id === hover);
  if (active) lastRef.current = active;
  const shown = active || lastRef.current;
  const maskD = shown && `M0 0H1000V${viewH}H0Z M${toPts(getPoly(shown)).split(" ").join(" L")}Z`;

  return (
    <>
      <svg className={`hotspots ${kind}`} viewBox={`0 0 1000 ${viewH}`} preserveAspectRatio="xMidYMid slice" role="group" aria-label={hint}>
        {shown && <path className={`dim${active ? " on" : ""}`} fillRule="evenodd" d={maskD} />}
        {spots.map((spot) => (
          <g
            key={spot.id}
            className={`spot${hover === spot.id ? " is-on" : ""}`}
            role="button"
            tabIndex={0}
            aria-label={kind === "facade" ? `Level ${LEVELS[spot.id].n}, ${LEVELS[spot.id].code}` : `${spot.label}, ${spot.size}`}
            onClick={() => onPick(spot)}
            onPointerEnter={() => onHover(spot.id)}
            onPointerLeave={() => onHover(null)}
            onFocus={() => onHover(spot.id)}
            onBlur={() => onHover(null)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPick(spot);
              }
            }}
          >
            <polygon points={toPts(getPoly(spot))} />
          </g>
        ))}
      </svg>

      <div className={`ann ${kind}`} aria-hidden="true">
        {kind === "facade" &&
          spots.map((spot) => {
            const lv = LEVELS[spot.id];
            const [minX, maxX] = spanX(getPoly(spot));
            const midY = remapCover(getCenter(spot), ratio, aspect)[1];
            const isOn = hover === spot.id;
            return (
              <React.Fragment key={spot.id}>
                <span className={`tick${isOn ? " on" : ""}`} style={{ left: `${minX - 0.8}%`, top: `${midY}%` }}>
                  <b>{lv.n}</b>
                  <i />
                </span>
                <span className={`lead${isOn ? " on" : ""}`} style={{ left: `${maxX + 0.8}%`, top: `${midY}%`, width: `${Math.max(8, Math.min(12, 92 - maxX))}%` }}>
                  <i className="ln" />
                  <span className="tag">
                    <small>Level {lv.n}</small>
                    <em>{lv.code}</em>
                  </span>
                </span>
              </React.Fragment>
            );
          })}

        {kind === "plan" &&
          spots.map((spot) => {
            const [cx, cy] = remapCover(getCenter(spot), ratio, aspect);
            const flipThreshold = isCad ? 50 : 46;
            const flip = aspect < 1.2
              ? cx > 56
              : cx < flipThreshold || cx > 78;
            return (
              <span key={spot.id} className={`pin${hover === spot.id ? " on" : ""}${flip ? " flip" : ""}`} style={{ left: `${cx}%`, top: `${cy}%` }}>
                <i className="ring" />
                <i className="dot" />
                <span className="lb">
                  <em>{spot.label}</em>
                  <small>{spot.pano ? "360°" : spot.size}</small>
                </span>
              </span>
            );
          })}
      </div>
    </>
  );
}
