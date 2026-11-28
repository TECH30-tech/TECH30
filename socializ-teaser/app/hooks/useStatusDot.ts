import { useEffect } from "react";
import gsap from "gsap";

export function useStatusDot() {
  useEffect(() => {
    const dot = document.getElementById("pulse-dot");
    if (!dot) return;
    gsap.to(dot, {
      opacity: 0.25,
      scale: 0.7,
      duration: 0.9,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut",
    });
  }, []);
}
