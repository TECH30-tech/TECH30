import { useEffect, RefObject } from "react";
import gsap from "gsap";

export function useHeroGlitch(headlineRef: RefObject<HTMLHeadingElement | null>) {
  useEffect(() => {
    const headline = headlineRef.current;
    if (!headline) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lines = Array.from(headline.querySelectorAll<HTMLElement>(".ln"));

    const layersA: HTMLElement[] = [];
    const layersB: HTMLElement[] = [];
    lines.forEach((ln) => {
      const text = ln.dataset.text ?? ln.textContent ?? "";
      [layersA, layersB].forEach((bucket) => {
        const el = document.createElement("span");
        el.className = "glitch-layer";
        el.setAttribute("aria-hidden", "true");
        el.textContent = text;
        gsap.set(el, { opacity: 0 });
        ln.appendChild(el);
        bucket.push(el);
      });
    });

    const rand = (min: number, max: number) => min + Math.random() * (max - min);
    const clip = (y: number, h: number) =>
      `inset(${y.toFixed(1)}% 0 ${Math.max(0, 100 - y - h).toFixed(1)}% 0)`;

    // ── Event A: chromatic channel split (amber + steel, brand palette)
    function fireChromatic(intensity: number) {
      const dx = rand(2, 7) * intensity;
      const tl = gsap.timeline();

      const sliceA = clip(rand(5, 65), rand(12, 32));
      const sliceB = clip(rand(20, 75), rand(10, 28));

      gsap.set(layersA, { color: "oklch(0.70 0.20 32)", x: -dx, clipPath: sliceA, opacity: 0 });
      gsap.set(layersB, { color: "oklch(0.78 0.15 220)", x: dx, clipPath: sliceB, opacity: 0 });

      const hold = rand(0.03, 0.09);
      tl.to([...layersA, ...layersB], { opacity: rand(0.55, 0.82), duration: 0.014 })
        .to(layersA, { x: rand(1, dx * 0.6), duration: hold, ease: "none" }, "<")
        .to(layersB, { x: -rand(1, dx * 0.6), duration: hold, ease: "none" }, "<")
        .to([...layersA, ...layersB], { opacity: 0, x: 0, clipPath: "none", duration: 0.018 });

      // ~55% chance of a second tight flash
      if (Math.random() > 0.45) {
        const dx2 = rand(1, 5) * intensity;
        tl.add(() => {
          gsap.set(layersA, { clipPath: clip(rand(0, 75), rand(6, 20)), x: -dx2, opacity: 0 });
          gsap.set(layersB, { clipPath: clip(rand(15, 70), rand(8, 22)), x: dx2, opacity: 0 });
        })
          .to([...layersA, ...layersB], { opacity: rand(0.35, 0.6), duration: 0.012 })
          .to([...layersA, ...layersB], {
            opacity: 0, x: 0, clipPath: "none", duration: 0.016,
            delay: rand(0.018, 0.055),
          });
      }
      return tl;
    }

    // ── Event B: horizontal scan-line tear (fg colour, hard lateral slice)
    function fireScan(intensity: number) {
      const tl = gsap.timeline();
      const passes = Math.random() > 0.5 ? 2 : 1;
      for (let i = 0; i < passes; i++) {
        const y = rand(8, 82);
        const h = rand(5, 18);
        const dx = rand(5, 15) * intensity * (Math.random() > 0.5 ? 1 : -1);
        tl.add(() => {
          gsap.set(layersA, { color: "#e9e7e0", x: dx, clipPath: clip(y, h), opacity: 0 });
          gsap.set(layersB, { opacity: 0 });
        })
          .to(layersA, { opacity: rand(0.72, 1.0), duration: 0.012 })
          .to(layersA, { opacity: 0, duration: 0.018, delay: rand(0.014, 0.05) })
          .set(layersA, { x: 0, clipPath: "none" });
      }
      return tl;
    }

    // ── Event C: full-body blip — headline itself briefly jerks X
    function fireBlip(intensity: number) {
      const dx = rand(2, 6) * intensity;
      const tl = gsap.timeline();
      gsap.set(layersA, { color: "oklch(0.78 0.15 220)", x: dx * 2, clipPath: "none", opacity: 0 });
      gsap.set(layersB, { opacity: 0 });
      tl.to(lines, { x: dx, duration: 0.016, ease: "none" })
        .to(lines, { x: -dx * 0.35, duration: rand(0.03, 0.055), ease: "none" })
        .to(lines, { x: 0, duration: 0.03, ease: "power2.out" });
      tl.to(layersA, { opacity: rand(0.28, 0.48), duration: 0.014 }, 0)
        .to(layersA, { opacity: 0, x: 0, duration: 0.022, delay: 0.028 }, 0);
      return tl;
    }

    function fireGlitch(intensity = 1) {
      const r = Math.random();
      if (r < 0.5) return fireChromatic(intensity);
      if (r < 0.8) return fireScan(intensity);
      return fireBlip(intensity);
    }

    let ambientTimer: ReturnType<typeof setTimeout>;
    let hovering = false;

    function scheduleNext() {
      const ms = hovering ? rand(320, 820) : rand(4200, 10500);
      ambientTimer = setTimeout(() => {
        fireGlitch(hovering ? 1.6 : 1);
        scheduleNext();
      }, ms);
    }

    function onEnter() {
      hovering = true;
      clearTimeout(ambientTimer);
      // burst on hover entry — three rapid micro-glitches
      fireGlitch(1.5);
      setTimeout(() => fireGlitch(1.3), 75);
      setTimeout(() => fireGlitch(2.0), 160);
      scheduleNext();
    }

    function onLeave() {
      hovering = false;
      clearTimeout(ambientTimer);
      gsap.set([...layersA, ...layersB], { opacity: 0, x: 0, clipPath: "none" });
      gsap.set(lines, { x: 0 });
      scheduleNext();
    }

    headline.addEventListener("mouseenter", onEnter);
    headline.addEventListener("mouseleave", onLeave);

    // Tiny timing randomiser — keeps bursts feeling alive without noticeable drift
    const jitter = (base: number, spread: number) =>
      base + (Math.random() - 0.5) * 2 * spread;

    const fireBurst = () => {
      fireGlitch(1.5);
      setTimeout(() => fireGlitch(1.3), jitter(75, 12));
      setTimeout(() => fireGlitch(2.0), jitter(160, 18));
    };

    // Burst 1 — always fires right as the headline finishes its intro rise (~1.1 s)
    // First glitch is always a blip (text shake); the follow-ups are random as usual.
    const introTimer1 = setTimeout(() => {
      fireBlip(1.5);
      setTimeout(() => fireGlitch(1.3), jitter(75, 12));
      setTimeout(() => fireGlitch(2.0), jitter(160, 18));
    }, jitter(1100, 45));

    // Burst 2 — 55% chance; fires ~2.15 s in
    const fires2 = Math.random() < 0.55;
    let introTimer2: ReturnType<typeof setTimeout> | undefined;
    if (fires2) {
      introTimer2 = setTimeout(fireBurst, jitter(2150, 45));
    }

    // Start ambient glitching after the boot sequence finishes (~2.2 s)
    const initTimer = setTimeout(scheduleNext, 2600);

    return () => {
      clearTimeout(ambientTimer);
      clearTimeout(introTimer1);
      clearTimeout(introTimer2);
      clearTimeout(initTimer);
      headline.removeEventListener("mouseenter", onEnter);
      headline.removeEventListener("mouseleave", onLeave);
      layersA.forEach((el) => el.remove());
      layersB.forEach((el) => el.remove());
    };
  }, []);
}
