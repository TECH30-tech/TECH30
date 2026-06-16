import { useEffect, useRef, useState } from "react";

const CHARS = "▓░▒╳╱┼╪█■▪╬";

function prefersReduced(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function useScramble(
  target: string,
  trigger: unknown,
  duration = 380
): string {
  const [text, setText] = useState(target);
  const rafRef = useRef<number | null>(null);
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    const t = targetRef.current;
    if (!t) { setText(""); return; }
    if (prefersReduced()) { setText(t); return; }

    const start = performance.now();

    const frame = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - (1 - progress) ** 2;
      const revealed = Math.floor(t.length * eased);

      let result = t.slice(0, revealed);
      for (let i = revealed; i < t.length; i++) {
        result += t[i] === " "
          ? " "
          : CHARS[Math.floor(Math.random() * CHARS.length)];
      }
      setText(result);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        setText(t);
      }
    };

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(frame);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger, duration]);

  return text;
}
