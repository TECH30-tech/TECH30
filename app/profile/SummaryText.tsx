"use client";
import { useEffect, useRef, useState } from "react";

const MAX_LINES = 6;
const MIN_LINES = 3;
const TOGGLE_HEIGHT = 36; // .profile-more

// The summary, capped at 6 lines. From 1280px the cap drops to what fits above
// the end of the card column, never below 3; the panel grows if even 3 do not.
// Narrower desktops show 3. The widths match profile.css.
export function SummaryText({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [fit, setFit] = useState({ lines: MAX_LINES, clipped: false });

  useEffect(() => {
    const p = ref.current;
    const box = p?.parentElement;
    const panel = box?.parentElement;
    // The end of the card column. Unlike the panel's height, it does not depend
    // on how many lines are shown.
    const button = document.querySelector(".profile-download");
    const card = document.querySelector(".profile-card");
    if (!p || !box || !panel || !button || !card || expanded) return;

    const observer = new ResizeObserver(() => {
      const lineHeight = parseFloat(getComputedStyle(p).lineHeight);
      const total = Math.round(p.scrollHeight / lineHeight);
      let lines = MAX_LINES;
      if (window.matchMedia("(min-width: 1280px)").matches) {
        const style = getComputedStyle(panel);
        const siblings = [...panel.children].filter((el) => el !== box) as HTMLElement[];
        const room =
          button.getBoundingClientRect().bottom -
          panel.getBoundingClientRect().top -
          parseFloat(style.borderTopWidth) -
          parseFloat(style.borderBottomWidth) -
          parseFloat(style.paddingTop) -
          parseFloat(style.paddingBottom) -
          parseFloat(style.rowGap) * siblings.length -
          siblings.reduce((sum, el) => sum + el.offsetHeight, 0);
        if (total > Math.min(MAX_LINES, Math.floor(room / lineHeight))) {
          lines = Math.floor((room - TOGGLE_HEIGHT) / lineHeight);
        }
      } else if (window.matchMedia("(min-width: 1120px)").matches) {
        lines = MIN_LINES;
      }
      lines = Math.max(MIN_LINES, Math.min(MAX_LINES, lines));
      setFit({ lines, clipped: total > lines });
    });
    [panel, ...panel.children, p, card, button].forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [expanded]);

  return (
    <div className="profile-summary">
      <p
        ref={ref}
        id="profile-summary-text"
        className={expanded ? undefined : "profile-clamped"}
        style={{ WebkitLineClamp: expanded ? undefined : fit.lines }}
      >
        {text}
      </p>
      {(fit.clipped || expanded) && (
        <button
          type="button"
          className="profile-more"
          aria-expanded={expanded}
          aria-controls="profile-summary-text"
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}
