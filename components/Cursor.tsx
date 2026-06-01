"use client";

import { useEffect, useRef } from "react";

export default function Cursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let rx = mx;
    let ry = my;
    let rafId: number;
    let expanded = false;

    const onMove = (e: MouseEvent) => {
      mx = e.clientX;
      my = e.clientY;
      dot.style.transform = `translate(${mx}px, ${my}px)`;
    };

    function loop() {
      rx += (mx - rx) * 0.12;
      ry += (my - ry) * 0.12;
      if (ring) ring.style.transform = `translate(${rx}px, ${ry}px)`;
      rafId = requestAnimationFrame(loop);
    }

    window.addEventListener("mousemove", onMove);
    rafId = requestAnimationFrame(loop);

    const expand = () => {
      ring.style.width = "56px";
      ring.style.height = "56px";
      ring.style.opacity = "0.16";
      ring.style.marginTop = "-28px";
      ring.style.marginLeft = "-28px";
    };

    const shrink = () => {
      ring.style.width = "36px";
      ring.style.height = "36px";
      ring.style.opacity = "0.35";
      ring.style.marginTop = "-18px";
      ring.style.marginLeft = "-18px";
    };

    const isInteractive = (el: Element | null): boolean =>
      !!el?.closest("a, button, input, #headline");

    const onOver = (e: MouseEvent) => {
      if (isInteractive(e.target as Element) && !expanded) {
        expand();
        expanded = true;
      }
    };

    const onOut = (e: MouseEvent) => {
      if (expanded && !isInteractive(e.relatedTarget as Element | null)) {
        shrink();
        expanded = false;
      }
    };

    document.addEventListener("mouseover", onOver);
    document.addEventListener("mouseout", onOut);

    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(rafId);
      document.removeEventListener("mouseover", onOver);
      document.removeEventListener("mouseout", onOut);
    };
  }, []);

  return (
    <>
      <div
        ref={ringRef}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          zIndex: 9999,
          pointerEvents: "none",
          mixBlendMode: "difference",
          borderRadius: "50%",
          width: 36,
          height: 36,
          border: "1px solid #fff",
          opacity: 0.35,
          marginTop: -18,
          marginLeft: -18,
          transition:
            "width 0.22s ease, height 0.22s ease, opacity 0.22s ease, margin 0.22s ease",
        }}
      />
      <div
        ref={dotRef}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          zIndex: 9999,
          pointerEvents: "none",
          mixBlendMode: "difference",
          borderRadius: "50%",
          width: 8,
          height: 8,
          background: "#fff",
          marginTop: -4,
          marginLeft: -4,
        }}
      />
    </>
  );
}
