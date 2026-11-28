import { useEffect, RefObject } from "react";
import gsap from "gsap";
import { prefersReducedMotion, randomRange, jitter } from "../lib/utils";
import { HEADLINE } from "../lib/homeContent";

export function useHeroGlitch(headlineRef: RefObject<HTMLHeadingElement | null>) {
  useEffect(() => {
    const headline = headlineRef.current;
    if (!headline) return;

    const lines = Array.from(headline.querySelectorAll<HTMLElement>(".ln"));

    // Replaces only the text node, so glitch layers survive
    const setLineText = (ln: HTMLElement, text: string) => {
      for (const node of Array.from(ln.childNodes)) {
        if (node.nodeType === 3) { node.textContent = text; break; }
      }
      ln.setAttribute("data-text", text);
    };

    if (prefersReducedMotion()) {
      lines.forEach((ln, i) => setLineText(ln, HEADLINE.live[i]));
      gsap.set([headline, ...lines], { autoAlpha: 1, x: 0 });
      return;
    }

    // Server HTML holds the live copy; start from the old copy while the boot cover still hides it
    lines.forEach((ln, i) => setLineText(ln, HEADLINE.from[i]));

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

    const clip = (y: number, h: number) =>
      `inset(${y.toFixed(1)}% 0 ${Math.max(0, 100 - y - h).toFixed(1)}% 0)`;

    // ── Event A: chromatic channel split (amber + steel, brand palette)
    function fireChromatic(intensity: number) {
      const dx = randomRange(2, 7) * intensity;
      const tl = gsap.timeline();

      const sliceA = clip(randomRange(5, 65), randomRange(12, 32));
      const sliceB = clip(randomRange(20, 75), randomRange(10, 28));

      gsap.set(layersA, { color: "oklch(0.70 0.20 32)", x: -dx, clipPath: sliceA, opacity: 0 });
      gsap.set(layersB, { color: "oklch(0.78 0.15 220)", x: dx, clipPath: sliceB, opacity: 0 });

      const hold = randomRange(0.03, 0.09);
      tl.to([...layersA, ...layersB], { opacity: randomRange(0.55, 0.82), duration: 0.014 })
        .to(layersA, { x: randomRange(1, dx * 0.6), duration: hold, ease: "none" }, "<")
        .to(layersB, { x: -randomRange(1, dx * 0.6), duration: hold, ease: "none" }, "<")
        .to([...layersA, ...layersB], { opacity: 0, x: 0, clipPath: "none", duration: 0.018 });

      // ~55% chance of a second tight flash
      if (Math.random() > 0.45) {
        const dx2 = randomRange(1, 5) * intensity;
        tl.add(() => {
          gsap.set(layersA, { clipPath: clip(randomRange(0, 75), randomRange(6, 20)), x: -dx2, opacity: 0 });
          gsap.set(layersB, { clipPath: clip(randomRange(15, 70), randomRange(8, 22)), x: dx2, opacity: 0 });
        })
          .to([...layersA, ...layersB], { opacity: randomRange(0.35, 0.6), duration: 0.012 })
          .to([...layersA, ...layersB], {
            opacity: 0, x: 0, clipPath: "none", duration: 0.016,
            delay: randomRange(0.018, 0.055),
          });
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
        tl.add(() => {
          gsap.set(layersA, { color: "#e9e7e0", x: dx, clipPath: clip(y, h), opacity: 0 });
          gsap.set(layersB, { opacity: 0 });
        })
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
      gsap.set(layersA, { color: "oklch(0.78 0.15 220)", x: dx * 2, clipPath: "none", opacity: 0 });
      gsap.set(layersB, { opacity: 0 });
      tl.to(lines, { x: dx, duration: 0.016, ease: "none" })
        .to(lines, { x: -dx * 0.35, duration: randomRange(0.03, 0.055), ease: "none" })
        .to(lines, { x: 0, duration: 0.03, ease: "power2.out" });
      tl.to(layersA, { opacity: randomRange(0.28, 0.48), duration: 0.014 }, 0)
        .to(layersA, { opacity: 0, x: 0, duration: 0.022, delay: 0.028 }, 0);
      return tl;
    }

    function fireGlitch(intensity = 1) {
      const r = Math.random();
      if (r < 0.5) return trackTl(fireChromatic(intensity));
      if (r < 0.8) return trackTl(fireScan(intensity));
      return trackTl(fireBlip(intensity));
    }

    let transitioning = false;
    let hasTransitioned = false;
    const activeTimers = new Set<ReturnType<typeof setTimeout>>();
    const activeTimelines = new Set<gsap.core.Timeline>();

    const trackTl = (tl: gsap.core.Timeline) => {
      activeTimelines.add(tl);
      const prev = tl.eventCallback("onComplete");
      tl.eventCallback("onComplete", () => {
        activeTimelines.delete(tl);
        if (typeof prev === "function") prev();
      });
      return tl;
    };

    const scheduleTimeout = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        activeTimers.delete(id);
        fn();
      }, ms);
      activeTimers.add(id);
      return id;
    };

    const clearTrackedTimeout = (id: ReturnType<typeof setTimeout> | undefined) => {
      if (id === undefined) return;
      clearTimeout(id);
      activeTimers.delete(id);
    };

    // ── Generic text transition: three-phase mega glitch swaps displayed text
    function fireTextTransition(newTexts: readonly string[], onComplete?: () => void) {
      const tl = gsap.timeline({ onComplete });

      const addChromatic = (at: number, dx: number, opTarget: number, hold: number) => {
        tl.call(() => {
          gsap.set(layersA, { color: "oklch(0.70 0.20 32)", x: -dx, clipPath: clip(randomRange(0, 70), randomRange(10, 35)), opacity: 0 });
          gsap.set(layersB, { color: "oklch(0.78 0.15 220)", x: dx, clipPath: clip(randomRange(10, 80), randomRange(10, 30)), opacity: 0 });
        }, [], at);
        tl.to([...layersA, ...layersB], { opacity: opTarget, duration: 0.014 }, at);
        tl.to([...layersA, ...layersB], { opacity: 0, x: 0, clipPath: "none", duration: 0.02 }, at + hold);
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
      tl.call(() => {
        gsap.set(layersA, { color: "#e9e7e0", x: 30, clipPath: clip(randomRange(0, 55), randomRange(10, 28)), opacity: 0 });
        gsap.set(layersB, { color: "#e9e7e0", x: -22, clipPath: clip(randomRange(30, 85), randomRange(8, 20)), opacity: 0 });
      }, [], 0.195);
      tl.to([...layersA, ...layersB], { opacity: 0.92, duration: 0.012 }, 0.195);
      tl.to(lines, { x: -20, duration: 0.012 }, 0.195);
      tl.to([...layersA, ...layersB], { opacity: 0, x: 0, clipPath: "none", duration: 0.018 }, 0.215);
      tl.to(lines, { x: 10, duration: 0.01 }, 0.215);
      tl.to(lines, { x: 0, duration: 0.018 }, 0.225);

      addChromatic(0.245, 38, 0.94, 0.022);
      tl.to(lines, { x: 16, duration: 0.01 }, 0.245);
      tl.to(lines, { x: -20, duration: 0.012 }, 0.255);
      tl.to(lines, { x: 0, duration: 0.018 }, 0.267);

      // Phase 3 – Peak corruption: full-field color flood, headline shakes, lines go dark (t=0.29 → 0.37s)
      tl.call(() => {
        gsap.set(layersA, { color: "oklch(0.70 0.20 32)", x: -44, clipPath: "none", opacity: 0 });
        gsap.set(layersB, { color: "oklch(0.78 0.15 220)", x: 44, clipPath: "none", opacity: 0 });
      }, [], 0.29);
      tl.to([...layersA, ...layersB], { opacity: 1.0, duration: 0.01 }, 0.29);
      tl.to(headline, { x: 8, duration: 0.01 }, 0.29);
      tl.to(lines, { x: 22, color: "oklch(0.70 0.20 32)", duration: 0.012 }, 0.29);
      tl.to(headline, { x: -10, duration: 0.012 }, 0.30);
      tl.to(lines, { x: -28, duration: 0.014 }, 0.30);
      tl.to(headline, { x: 6, duration: 0.01 }, 0.312);
      tl.to(lines, { x: 14, duration: 0.01 }, 0.312);
      tl.to(headline, { x: 0, duration: 0.014 }, 0.322);
      tl.to(lines, { x: 0, color: "#e9e7e0", opacity: 0.04, duration: 0.012 }, 0.322); // lines nearly invisible

      // Full whiteout: layers saturate while lines are invisible (t=0.34 → 0.38s)
      tl.to([...layersA, ...layersB], { x: 0, opacity: 1.0, duration: 0.01 }, 0.34);

      // ── TEXT SWAP at peak darkness (t=0.38s)
      tl.call(() => {
        lines.forEach((ln, i) => {
          setLineText(ln, newTexts[i]);
          layersA[i].textContent = newTexts[i];
          layersB[i].textContent = newTexts[i];
        });
      }, [], 0.38);
      tl.to([...layersA, ...layersB], { opacity: 0, duration: 0.02 }, 0.38);

      // New text snaps in with settling shocks (t=0.40 → 0.52s)
      tl.to(lines, { x: -14, opacity: 1, duration: 0.012 }, 0.40);
      tl.to(lines, { x: 8, duration: 0.014 }, 0.412);
      tl.to(lines, { x: 0, duration: 0.03, ease: "power3.out" }, 0.426);

      // Three decaying chromatic echoes as system stabilises (t=0.50 → 0.76s)
      addChromatic(0.50, 16, 0.38, 0.022);
      addChromatic(0.62, 10, 0.24, 0.020);
      addChromatic(0.72, 5,  0.13, 0.018);

      // Hard cleanup
      tl.set([...layersA, ...layersB], { opacity: 0, x: 0, clipPath: "none" }, 0.80);
      tl.set(lines, { x: 0, opacity: 1, color: "#e9e7e0" }, 0.80);
      tl.set(headline, { x: 0 }, 0.80);

      return tl;
    }

    let ambientTimer: ReturnType<typeof setTimeout> | undefined;
    let hovering = false;

    const ctx = gsap.context(() => {
      function scheduleNext() {
        clearTrackedTimeout(ambientTimer);
        if (document.visibilityState === "hidden") return;
        const ms = hovering ? randomRange(180, 500) : randomRange(1000, 2200);
        ambientTimer = scheduleTimeout(() => {
          if (document.visibilityState === "hidden") return;
          fireGlitch(2.2);
          scheduleNext();
        }, ms);
      }

      function onVisibilityChange() {
        if (document.visibilityState === "hidden") {
          clearTrackedTimeout(ambientTimer);
          ambientTimer = undefined;
        } else if (hasTransitioned) {
          scheduleNext();
        }
      }

      function onEnter() {
        hovering = true;
        clearTrackedTimeout(ambientTimer);
        if (!transitioning) {
          fireGlitch(1.5);
          scheduleTimeout(() => fireGlitch(1.3), 75);
          scheduleTimeout(() => fireGlitch(2.0), 160);
          scheduleNext();
        }
      }

      function onLeave() {
        hovering = false;
        clearTrackedTimeout(ambientTimer);
        if (!transitioning) {
          gsap.set([...layersA, ...layersB], { opacity: 0, x: 0, clipPath: "none" });
          gsap.set(lines, { x: 0, opacity: 1 });
          lines.forEach((ln, i) => setLineText(ln, hasTransitioned ? HEADLINE.live[i] : HEADLINE.from[i]));
        }
        scheduleNext();
      }

      headline.addEventListener("mouseenter", onEnter);
      headline.addEventListener("mouseleave", onLeave);
      document.addEventListener("visibilitychange", onVisibilityChange);

      const fireBurst = () => {
        fireGlitch(1.5);
        scheduleTimeout(() => fireGlitch(1.3), jitter(75, 12));
        scheduleTimeout(() => fireGlitch(2.0), jitter(160, 18));
      };

      // Burst 1 — always fires right as the headline finishes its intro rise (~1.1 s)
      scheduleTimeout(() => {
        trackTl(fireBlip(1.5));
        scheduleTimeout(() => fireGlitch(1.3), jitter(75, 12));
        scheduleTimeout(() => fireGlitch(2.0), jitter(160, 18));
      }, jitter(1100, 45));

      // Mega transition — fires ~400ms after Burst 1 settles, resolves once into the live headline
      scheduleTimeout(() => {
        if (hasTransitioned || transitioning) return;
        transitioning = true;
        trackTl(
          fireTextTransition(HEADLINE.live, () => {
            hasTransitioned = true;
            transitioning = false;
            if (hovering) onEnter();
          })
        );
      }, jitter(1520, 40));

      // Burst 2 — 55% chance; fires ~2.15 s in (glitches the new text)
      if (Math.random() < 0.55) {
        scheduleTimeout(fireBurst, jitter(2150, 45));
      }

      // Start ambient glitching after the boot sequence finishes (~2.6 s)
      scheduleTimeout(scheduleNext, 2600);

      return () => {
        headline.removeEventListener("mouseenter", onEnter);
        headline.removeEventListener("mouseleave", onLeave);
        document.removeEventListener("visibilitychange", onVisibilityChange);
      };
    });

    return () => {
      activeTimers.forEach((id) => clearTimeout(id));
      activeTimers.clear();
      activeTimelines.forEach((tl) => tl.kill());
      activeTimelines.clear();
      ctx.revert();
      layersA.forEach((el) => el.remove());
      layersB.forEach((el) => el.remove());
      gsap.set([headline, ...lines], { clearProps: "transform,opacity" });
      lines.forEach((ln, i) => setLineText(ln, HEADLINE.live[i]));
    };
  }, []);
}
