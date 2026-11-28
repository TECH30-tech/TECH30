import { useEffect, RefObject } from "react";

export function useWatchCounter(watchCountRef: RefObject<HTMLSpanElement | null>) {
  useEffect(() => {
    const el = watchCountRef.current;
    if (!el) return;
    let n = 2 + Math.floor(Math.random() * 4);
    const fmt = (v: number) => v.toLocaleString("en-US");
    el.textContent = fmt(n);

    function tick() {
      const r = Math.random();
      if (r < 0.6) n = Math.max(1, n - 1);
      else if (r < 0.8) n += 2;
      else n += 1;
      if (el) el.textContent = fmt(n);
      setTimeout(tick, 2600 + Math.random() * 4200);
    }
    const t = setTimeout(tick, 3000);
    return () => clearTimeout(t);
  }, []);
}
