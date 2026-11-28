import { useEffect, useLayoutEffect, RefObject } from "react";
import gsap from "gsap";
import { prefersReducedMotion, randomRange, jitter } from "../lib/utils";

// Sequence times in seconds from mount. useBootReveal has the headline fully visible by about 1.2 s.
const HOLD_START = 1.2;
const HOLD_SECONDS = 2.5;
const BURST_AT = HOLD_START + HOLD_SECONDS;
const MEGA_AT = BURST_AT + 1;
const MEGA_DURATION = 1.5;

// Plays once: hold on the server-rendered text, burst, then one transition. `onSwap` changes the text.
// Only transform and opacity are tweened; clip-path and color are switched instantly.
export function useHeroGlitch(
  headlineRef: RefObject<HTMLHeadingElement | null>,
  onSwap: () => void
) {
  // Layout effect: switch before useBootReveal removes the cover, so the starting text never shows
  useLayoutEffect(() => {
    if (prefersReducedMotion()) onSwap();
  }, [onSwap]);

  useEffect(() => {
    const headline = headlineRef.current;
    if (!headline || prefersReducedMotion()) return;

    const lines = Array.from(headline.querySelectorAll<HTMLElement>(".ln"));
    const layersA = Array.from(headline.querySelectorAll<HTMLElement>('[data-layer="a"]'));
    const layersB = Array.from(headline.querySelectorAll<HTMLElement>('[data-layer="b"]'));
    const layers = [...layersA, ...layersB];

    const clip = (y: number, h: number) =>
      `inset(${y.toFixed(1)}% 0 ${Math.max(0, 100 - y - h).toFixed(1)}% 0)`;

    // ── Event A: chromatic channel split (amber + steel, brand palette)
    function fireChromatic(intensity: number) {
      const dx = randomRange(2, 7) * intensity;
      const tl = gsap.timeline();

      const sliceA = clip(randomRange(5, 65), randomRange(12, 32));
      const sliceB = clip(randomRange(20, 75), randomRange(10, 28));

      tl.set(layersA, { color: "oklch(0.70 0.20 32)", x: -dx, clipPath: sliceA, opacity: 0 })
        .set(layersB, { color: "oklch(0.78 0.15 220)", x: dx, clipPath: sliceB, opacity: 0 });

      const hold = randomRange(0.03, 0.09);
      tl.to([...layersA, ...layersB], { opacity: randomRange(0.55, 0.82), duration: 0.014 })
        .to(layersA, { x: randomRange(1, dx * 0.6), duration: hold, ease: "none" }, "<")
        .to(layersB, { x: -randomRange(1, dx * 0.6), duration: hold, ease: "none" }, "<")
        .to(layers, { opacity: 0, x: 0, duration: 0.018 })
        .set(layers, { clipPath: "none" });

      // ~55% chance of a second tight flash
      if (Math.random() > 0.45) {
        const dx2 = randomRange(1, 5) * intensity;
        tl.set(layersA, { clipPath: clip(randomRange(0, 75), randomRange(6, 20)), x: -dx2, opacity: 0 })
          .set(layersB, { clipPath: clip(randomRange(15, 70), randomRange(8, 22)), x: dx2, opacity: 0 })
          .to(layers, { opacity: randomRange(0.35, 0.6), duration: 0.012 })
          .to(layers, { opacity: 0, x: 0, duration: 0.016, delay: randomRange(0.018, 0.055) })
          .set(layers, { clipPath: "none" });
      }
      return tl;
    }

    // ── Event B: horizontal scan-line tear (fg colour, hard lateral slice)
    function fireScan(intensity: number) {
      const tl = gsap.timeline();
      const passes = Math.random() > 0.5 ? 2 : 1;
      for (let i = 0; i < passes; i++) {
        const y = randomRange(8, 82);
        const h = randomRange(5, 18);
        const dx = randomRange(5, 15) * intensity * (Math.random() > 0.5 ? 1 : -1);
        tl.set(layersA, { color: "#e9e7e0", x: dx, clipPath: clip(y, h), opacity: 0 })
          .set(layersB, { opacity: 0 })
          .to(layersA, { opacity: randomRange(0.72, 1.0), duration: 0.012 })
          .to(layersA, { opacity: 0, duration: 0.018, delay: randomRange(0.014, 0.05) })
          .set(layersA, { x: 0, clipPath: "none" });
      }
      return tl;
    }

    // ── Event C: full-body blip — headline itself briefly jerks X
    function fireBlip(intensity: number) {
      const dx = randomRange(2, 6) * intensity;
      const tl = gsap.timeline();
      tl.set(layersA, { color: "oklch(0.78 0.15 220)", x: dx * 2, clipPath: "none", opacity: 0 })
        .set(layersB, { opacity: 0 })
        .to(lines, { x: dx, duration: 0.016, ease: "none" })
        .to(lines, { x: -dx * 0.35, duration: randomRange(0.03, 0.055), ease: "none" })
        .to(lines, { x: 0, duration: 0.03, ease: "power2.out" });
      tl.to(layersA, { opacity: randomRange(0.28, 0.48), duration: 0.014 }, 0)
        .to(layersA, { opacity: 0, x: 0, duration: 0.022, delay: 0.028 }, 0);
      return tl;
    }

    function fireGlitch(intensity = 1) {
      const r = Math.random();
      if (r < 0.5) return fireChromatic(intensity);
      if (r < 0.8) return fireScan(intensity);
      return fireBlip(intensity);
    }

    // ── Generic text transition: three-phase mega glitch swaps displayed text
    function buildTransition() {
      const tl = gsap.timeline();

      const addChromatic = (at: number, dx: number, opTarget: number, hold: number) => {
        tl.set(layersA, { color: "oklch(0.70 0.20 32)", x: -dx, clipPath: clip(randomRange(0, 70), randomRange(10, 35)), opacity: 0 }, at);
        tl.set(layersB, { color: "oklch(0.78 0.15 220)", x: dx, clipPath: clip(randomRange(10, 80), randomRange(10, 30)), opacity: 0 }, at);
        tl.to(layers, { opacity: opTarget, duration: 0.014 }, at);
        tl.to(layers, { opacity: 0, x: 0, duration: 0.02 }, at + hold);
        tl.set(layers, { clipPath: "none" }, at + hold + 0.02);
      };

      // Phase 1 – Escalation: three chromatic waves ramping in intensity (t=0 → 0.19s)
      addChromatic(0,     10, 0.50, 0.022);
      tl.to(lines, { x: randomRange(-5, 5), duration: 0.012 }, 0);
      tl.to(lines, { x: 0, duration: 0.02 }, 0.012);

      addChromatic(0.065, 20, 0.72, 0.022);
      tl.to(lines, { x: randomRange(-10, 10), duration: 0.012 }, 0.065);
      tl.to(lines, { x: 0, duration: 0.02 }, 0.077);

      addChromatic(0.130, 32, 0.88, 0.022);
      tl.to(lines, { x: randomRange(-15, 15), duration: 0.012 }, 0.13);
      tl.to(lines, { x: 0, duration: 0.022 }, 0.142);

      // Phase 2 – Scan tears + violent horizontal jerk (t=0.19 → 0.30s)
      tl.set(layersA, { color: "#e9e7e0", x: 30, clipPath: clip(randomRange(0, 55), randomRange(10, 28)), opacity: 0 }, 0.195);
      tl.set(layersB, { color: "#e9e7e0", x: -22, clipPath: clip(randomRange(30, 85), randomRange(8, 20)), opacity: 0 }, 0.195);
      tl.to(layers, { opacity: 0.92, duration: 0.012 }, 0.195);
      tl.to(lines, { x: -20, duration: 0.012 }, 0.195);
      tl.to(layers, { opacity: 0, x: 0, duration: 0.018 }, 0.215);
      tl.set(layers, { clipPath: "none" }, 0.233);
      tl.to(lines, { x: 10, duration: 0.01 }, 0.215);
      tl.to(lines, { x: 0, duration: 0.018 }, 0.225);

      addChromatic(0.245, 38, 0.94, 0.022);
      tl.to(lines, { x: 16, duration: 0.01 }, 0.245);
      tl.to(lines, { x: -20, duration: 0.012 }, 0.255);
      tl.to(lines, { x: 0, duration: 0.018 }, 0.267);

      // Phase 3 – Peak corruption: full-field color flood, headline shakes, lines go dark (t=0.29 → 0.37s)
      tl.set(layersA, { color: "oklch(0.70 0.20 32)", x: -44, clipPath: "none", opacity: 0 }, 0.29);
      tl.set(layersB, { color: "oklch(0.78 0.15 220)", x: 44, clipPath: "none", opacity: 0 }, 0.29);
      tl.to(layers, { opacity: 1.0, duration: 0.01 }, 0.29);
      tl.to(headline, { x: 8, duration: 0.01 }, 0.29);
      tl.set(lines, { color: "oklch(0.70 0.20 32)" }, 0.29);
      tl.to(lines, { x: 22, duration: 0.012 }, 0.29);
      tl.to(headline, { x: -10, duration: 0.012 }, 0.30);
      tl.to(lines, { x: -28, duration: 0.014 }, 0.30);
      tl.to(headline, { x: 6, duration: 0.01 }, 0.312);
      tl.to(lines, { x: 14, duration: 0.01 }, 0.312);
      tl.to(headline, { x: 0, duration: 0.014 }, 0.322);
      tl.set(lines, { color: "#e9e7e0" }, 0.322);
      tl.to(lines, { x: 0, opacity: 0.04, duration: 0.012 }, 0.322); // lines nearly invisible

      // Full whiteout: layers saturate while lines are invisible (t=0.34 → 0.38s)
      tl.to(layers, { x: 0, opacity: 1.0, duration: 0.01 }, 0.34);

      // ── TEXT SWAP at peak darkness (t=0.38s)
      tl.call(onSwap, [], 0.38);
      tl.to(layers, { opacity: 0, duration: 0.02 }, 0.38);

      // New text snaps in with settling shocks (t=0.40 → 0.52s)
      tl.to(lines, { x: -14, opacity: 1, duration: 0.012 }, 0.40);
      tl.to(lines, { x: 8, duration: 0.014 }, 0.412);
      tl.to(lines, { x: 0, duration: 0.03, ease: "power3.out" }, 0.426);

      // Three decaying chromatic echoes as system stabilises (t=0.50 → 0.76s)
      addChromatic(0.50, 16, 0.38, 0.022);
      addChromatic(0.62, 10, 0.24, 0.020);
      addChromatic(0.72, 5,  0.13, 0.018);

      // Hard cleanup
      tl.set(layers, { opacity: 0, x: 0, clipPath: "none" }, 0.80);
      tl.set(lines, { x: 0, opacity: 1, color: "#e9e7e0" }, 0.80);
      tl.set(headline, { x: 0 }, 0.80);

      return tl;
    }

    // Three tight hits, used for the intro, the pre-transition burst and hover
    function buildCluster(intensity: number) {
      return gsap.timeline()
        .add(fireGlitch(intensity), 0)
        .add(fireGlitch(intensity * 0.85), jitter(0.075, 0.012))
        .add(fireGlitch(intensity * 1.3), jitter(0.16, 0.018));
    }

    let master: gsap.core.Timeline | undefined;
    let hoverTl: gsap.core.Timeline | undefined;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      master = tl;

      // Hold on the starting text with ambient glitches
      tl.add(buildCluster(1.5), 1.1);
      for (let at = 1.1 + randomRange(1, 2.2); at < BURST_AT - 0.3; at += randomRange(1, 2.2)) {
        tl.add(fireGlitch(2.2), at);
      }

      // About one second of escalating hits, ending before the transition starts
      for (let at = 0; at < 0.7; at += 0.14) {
        tl.add(buildCluster(1.5 + at * 2), BURST_AT + at);
      }

      tl.call(() => { hoverTl?.progress(1).kill(); }, [], MEGA_AT);
      const mega = buildTransition();
      tl.add(mega.timeScale(mega.duration() / MEGA_DURATION), MEGA_AT);
    });

    // A short burst that never changes the text; skipped while the transition runs
    function onEnter() {
      if (!master || hoverTl?.isActive()) return;
      if (master.time() >= MEGA_AT && master.progress() < 1) return;
      ctx.add(() => { hoverTl = buildCluster(1.5); });
    }

    function onVisibilityChange() {
      master?.paused(document.hidden);
      hoverTl?.paused(document.hidden);
    }

    onVisibilityChange();
    headline.addEventListener("mouseenter", onEnter);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      headline.removeEventListener("mouseenter", onEnter);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      ctx.revert();
    };
  }, [headlineRef, onSwap]);
}
