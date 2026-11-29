import { useEffect, RefObject } from "react";
import gsap from "gsap";
import { prefersReducedMotion } from "../lib/utils";

interface BootRevealRefs {
  scanRef: RefObject<HTMLDivElement | null>;
  coverRef: RefObject<HTMLDivElement | null>;
  headlineRef: RefObject<HTMLHeadingElement | null>;
  labelRef: RefObject<HTMLDivElement | null>;
  gateRef: RefObject<HTMLDivElement | null>;
}

export function useBootReveal({
  scanRef,
  coverRef,
  headlineRef,
  labelRef,
  gateRef,
}: BootRevealRefs) {
  useEffect(() => {
    const scan = scanRef.current;
    const cover = coverRef.current;
    const headline = headlineRef.current;
    const label = labelRef.current;
    const gate = gateRef.current;
    if (!scan || !cover || !headline || !label || !gate) return;

    // context + revert: Strict Mode re-runs effects, and a second from() on a hidden h1 would stick at 0
    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) {
        gsap.set(cover, { display: "none" });
        return;
      }

      const tl = gsap.timeline({ delay: 0.05 });

      /* scan line wipes down + cover follows */
      tl.to(scan, { opacity: 0.95, duration: 0.09 }, 0);
      tl.to(scan, { top: "100%", duration: 1.25, ease: "power2.inOut" }, 0);
      tl.to(scan, { opacity: 0, duration: 0.09 }, 1.21);
      tl.to(cover, { top: "100%", duration: 1.25, ease: "power2.inOut" }, 0);

      /* headline rise */
      tl.from(headline, { autoAlpha: 0, y: 10, duration: 0.6, ease: "power2.out" }, 0.46);

      /* top label wipe */
      tl.fromTo(
        label,
        { clipPath: "inset(0 100% 0 0)" },
        // cleared afterwards so nothing stays clipped
        { clipPath: "inset(0 0% 0 0)", duration: 0.85, ease: "power2.inOut", clearProps: "clipPath" },
        0.62
      );

      /* call to action opens; cleared so the focus ring is not affected */
      tl.fromTo(
        gate,
        { scaleY: 0.04, opacity: 0, transformOrigin: "center" },
        { scaleY: 1, opacity: 1, duration: 0.6, ease: "power2.out", clearProps: "transform,opacity" },
        1.42
      );
    });

    return () => ctx.revert();
  }, [scanRef, coverRef, headlineRef, labelRef, gateRef]);
}
