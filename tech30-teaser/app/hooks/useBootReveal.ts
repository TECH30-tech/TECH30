import { useEffect, RefObject } from "react";
import gsap from "gsap";
import { redactedBars } from "../lib/constants";

interface BootRevealRefs {
  scanRef: RefObject<HTMLDivElement | null>;
  coverRef: RefObject<HTMLDivElement | null>;
  headlineRef: RefObject<HTMLHeadingElement | null>;
  statusRef: RefObject<HTMLDivElement | null>;
  redactedRef: RefObject<HTMLDivElement | null>;
  gateRef: RefObject<HTMLDivElement | null>;
}

export function useBootReveal({
  scanRef,
  coverRef,
  headlineRef,
  statusRef,
  redactedRef,
  gateRef,
}: BootRevealRefs) {
  useEffect(() => {
    const scan = scanRef.current;
    const cover = coverRef.current;
    const headline = headlineRef.current;
    const status = statusRef.current;
    const redacted = redactedRef.current;
    const gate = gateRef.current;
    if (!scan || !cover || !headline || !status || !redacted || !gate) return;

    const tl = gsap.timeline({ delay: 0.05 });

    /* scan line wipes down + cover follows */
    tl.to(scan, { opacity: 0.95, duration: 0.09 }, 0);
    tl.to(scan, { top: "100%", duration: 1.25, ease: "power2.inOut" }, 0);
    tl.to(scan, { opacity: 0, duration: 0.09 }, 1.21);
    tl.to(cover, { top: "100%", duration: 1.25, ease: "power2.inOut" }, 0);

    /* headline rise */
    tl.from(headline, { autoAlpha: 0, y: 10, duration: 0.6, ease: "power2.out" }, 0.46);

    /* status wipe */
    tl.fromTo(
      status,
      { clipPath: "inset(0 100% 0 0)" },
      { clipPath: "inset(0 0% 0 0)", duration: 0.85, ease: "power2.inOut" },
      0.62
    );

    /* redacted bars wipe + ambient ripple */
    const bars = redacted.querySelectorAll<HTMLElement>("span");
    bars.forEach((bar, i) => {
      const wipeDelay = 0.86 + i * 0.06;
      tl.fromTo(
        bar,
        { clipPath: "inset(0 100% 0 0)" },
        { clipPath: "inset(0 0% 0 0)", duration: 0.5, ease: "power2.inOut" },
        wipeDelay
      );
      const baseOpacity = redactedBars[i].thin ? 0.22 : 0.14;
      const rippleDelay = 2.2 + i * 0.13;
      gsap.to(bar, {
        keyframes: {
          "0%": { opacity: baseOpacity },
          "7%": { opacity: 0.52 },
          "16%": { opacity: baseOpacity },
          "100%": { opacity: baseOpacity },
        },
        duration: 7,
        repeat: -1,
        delay: rippleDelay,
        ease: "none",
      });
    });

    /* gate kicker wipe */
    const kicker = gate.querySelector<HTMLElement>(".gate-kicker");
    const form = gate.querySelector<HTMLElement>("form");
    if (kicker) {
      tl.fromTo(
        kicker,
        { clipPath: "inset(0 100% 0 0)" },
        { clipPath: "inset(0 0% 0 0)", duration: 0.7, ease: "power2.inOut" },
        1.18
      );
    }
    if (form) {
      tl.fromTo(
        form,
        { scaleY: 0.04, opacity: 0, transformOrigin: "center" },
        { scaleY: 1, opacity: 1, duration: 0.6, ease: "power2.out" },
        1.42
      );
    }
  }, []);
}
