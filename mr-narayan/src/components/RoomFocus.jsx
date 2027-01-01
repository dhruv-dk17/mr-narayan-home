import React, { useEffect, useRef, useState } from "react";

// High-craft architectural Space Focus inspector:
// Zooms smoothly onto the room's location on the 3D isometric dollhouse (or 2D CAD sheet) with drag-to-pan & scroll-to-zoom.
export default function RoomFocus({ plateSrc, cadSrc, spot, levelCode, initialCad = false, onReady }) {
  const hostRef = useRef(null);
  const [useCadPrint, setUseCadPrint] = useState(initialCad);
  const [zoom, setZoom] = useState(2.15);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);

  const centerPt = useCadPrint && spot.cadC ? spot.cadC : spot.c;

  useEffect(() => {
    setUseCadPrint(initialCad);
  }, [initialCad]);

  useEffect(() => {
    setZoom(2.15);
    setPan({
      x: (0.5 - centerPt[0]) * 100,
      y: (0.5 - centerPt[1]) * 100,
    });
    const t = requestAnimationFrame(() => requestAnimationFrame(() => onReady?.()));
    return () => cancelAnimationFrame(t);
  }, [spot.id, useCadPrint]);

  const onDown = (e) => {
    if (e.target.closest("button")) return;
    hostRef.current?.setPointerCapture?.(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };
  const onMove = (e) => {
    if (!dragRef.current || !hostRef.current) return;
    const w = hostRef.current.clientWidth || 1000;
    const h = hostRef.current.clientHeight || 562;
    const dx = ((e.clientX - dragRef.current.x) / w) * 100 / zoom;
    const dy = ((e.clientY - dragRef.current.y) / h) * 100 / zoom;
    setPan({
      x: Math.max(-42, Math.min(42, dragRef.current.px + dx)),
      y: Math.max(-42, Math.min(42, dragRef.current.py + dy)),
    });
  };
  const onUp = () => {
    dragRef.current = null;
  };
  const onWheel = (e) => {
    e.preventDefault();
    setZoom((z) => Math.max(1.1, Math.min(3.8, z - e.deltaY * 0.0018)));
  };

  return (
    <div
      className="room-focus"
      ref={hostRef}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
      role="region"
      aria-label={`${spot.label} architectural detail`}
    >
      <div
        className="room-focus-stage"
        style={{
          transform: `scale(${zoom.toFixed(3)}) translate(${pan.x.toFixed(2)}%, ${pan.y.toFixed(2)}%)`,
        }}
      >
        <img
          src={useCadPrint ? cadSrc : plateSrc}
          alt={`${levelCode} ${spot.label} architectural plan`}
          className="room-focus-img"
          draggable="false"
        />
      </div>

      <div className="room-focus-vignette" aria-hidden="true" />

      <div className="room-focus-card">
        <div className="rfc-top">
          <span className="rfc-tag">{spot.facing}</span>
          <button type="button" className="rfc-toggle" onClick={() => setUseCadPrint((v) => !v)}>
            {useCadPrint ? "3D Dollhouse" : "CAD Sheet"}
          </button>
        </div>
        <h3>{spot.label}</h3>
        <p className="rfc-size">{spot.size}</p>
        <p className="rfc-note">{spot.note}</p>
        <div className="rfc-zoom">
          <button type="button" onClick={() => setZoom((z) => Math.min(3.8, z + 0.45))} aria-label="Zoom in">+</button>
          <button type="button" onClick={() => setZoom((z) => Math.max(1.1, z - 0.45))} aria-label="Zoom out">−</button>
          <button type="button" onClick={() => { setZoom(2.15); setPan({ x: (0.5 - centerPt[0]) * 100, y: (0.5 - centerPt[1]) * 100 }); }}>
            Center
          </button>
        </div>
      </div>
    </div>
  );
}
