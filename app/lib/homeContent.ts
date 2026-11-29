// All home page copy. Edit wording here; no component changes needed.
// These are placeholders: make no product claim that is not true yet.

// Both states need exactly three headline lines: the glitch animates the same elements across the swap.
export const HOME_COPY = {
  lost: {
    headline: ["LOST IN", "TRANSMISSION", ""],
    label: "TRANSMISSION 00 // ENCRYPTED FEED",
  },
  live: {
    headline: ["TECH30", "IS NOW", "LIVE"],
    label: "TRANSMISSION 01 // SIGNAL LOCKED",
  },
  // Read once by screen readers when the page switches to the live state
  liveAnnouncement: "TECH30 is now live",
};

export type HomePhase = "lost" | "live";
