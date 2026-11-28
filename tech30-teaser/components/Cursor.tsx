"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/app/lib/utils";

const RING_TIME_CONSTANT_SEC = 0.04; // ~95% catch-up in 120ms, ~97.6% in 150ms
const IDLE_EPSILON_PX = 0.1;

export default function Cursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    const reducedMotion = prefersReducedMotion();
    let mx = 0;
    let my = 0;
    let rx = 0;
    let ry = 0;
    let initialized = false;
    let rafId: number | null = null;
    let lastTime = 0;
    let expanded = false;

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const loop = (now: number) => {
      if (document.hidden) {
        rafId = null;
        return;
      }

      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
      lastTime = now;

      const factor = 1 - Math.exp(-dt / RING_TIME_CONSTANT_SEC);
      rx += (mx - rx) * factor;
      ry += (my - ry) * factor;

      if (
        Math.abs(mx - rx) < IDLE_EPSILON_PX &&
        Math.abs(my - ry) < IDLE_EPSILON_PX
      ) {
        rx = mx;
        ry = my;
        ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
        rafId = null;
        return;
      }

      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      rafId = requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (rafId !== null || document.hidden || reducedMotion) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);
    };

    const onMove = (e: MouseEvent) => {
      mx = e.clientX;
      my = e.clientY;
      dot.style.transform = `translate3d(${mx}px, ${my}px, 0)`;

      if (!initialized) {
        initialized = true;
        rx = mx;
        ry = my;
        ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
        dot.style.visibility = "visible";
        ring.style.visibility = "visible";
        return;
      }

      if (reducedMotion) {
        rx = mx;
        ry = my;
        ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
        return;
      }

      startLoop();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else if (initialized && !reducedMotion && (rx !== mx || ry !== my)) {
        startLoop();
      }
    };

    window.addEventListener("mousemove", onMove);
    document.addEventListener("visibilitychange", onVisibilityChange);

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

    const onOver = (e: PointerEvent) => {
      if (isInteractive(e.target as Element) && !expanded) {
        expand();
        expanded = true;
      }
    };

    const onOut = (e: PointerEvent) => {
      if (expanded && !isInteractive(e.relatedTarget as Element | null)) {
        shrink();
        expanded = false;
      }
    };

    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);

    return () => {
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stopLoop();
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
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
          visibility: "hidden",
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
          visibility: "hidden",
        }}
      />
    </>
  );
}
