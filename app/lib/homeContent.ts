// All home page copy. Edit wording here; no component changes needed.
// These are placeholders: make no product claim that is not true yet.

const EASTER_EGG =
  "This line is an easter egg and has a 0.0001% chance of being here you're very lucky my frind";

// The first entry of each line list is what the server renders; one is picked at random after mount.
// Headlines need exactly two lines.
export const HOME_COPY = {
  lost: {
    headline: ["LOST IN", "TRANSMISSION"],
    kicker: ["TRANSMISSION 00", "ENCRYPTED FEED", "▮▮▮ KHZ"],
    statusLines: [
      { text: "PRIMARY VECTOR INTERRUPTED [ RE-ROUTING THROUGH PROXY FREQUENCIES ]", weight: 333333 },
      { text: "TRANSMISSION LINE COMPROMISED // ATTEMPTING HANDSHAKE ON ALTERNATE BANDWIDTHS", weight: 333333 },
      { text: "SIGNAL DEGRADATION DETECTED // RECALIBRATING SECURE FREQUENCIES // STAND BY", weight: 333333 },
      { text: EASTER_EGG, weight: 1 },
    ],
    bottomLines: [
      { text: "DO NOT ATTEMPT TO RESPOND", weight: 1 },
      { text: "ANY RETURN PING WILL COMPROMISE YOUR LOCATION", weight: 1 },
      { text: "UNAUTHORIZED OUTBOUND SIGNALS WILL BE TRACED", weight: 1 },
      { text: "TWO-WAY HANDSHAKE PROTOCOL SUSPENDED", weight: 1 },
    ],
  },
  live: {
    headline: ["TECH30", "IS NOW LIVE"],
    kicker: ["TRANSMISSION 01", "SIGNAL RESTORED"],
    statusLines: [
      { text: "PRIMARY VECTOR RESTORED [ SIGN IN TO ENTER ]", weight: 999999 },
      { text: EASTER_EGG, weight: 1 },
    ],
    bottomLines: [
      { text: "TWO-WAY HANDSHAKE PROTOCOL RESTORED", weight: 1 },
      { text: "SIGNAL STRENGTH NOMINAL", weight: 1 },
    ],
  },
  // Read once by screen readers when the page switches to the live state
  liveAnnouncement: "TECH30 is now live",
};

export type HomePhase = "lost" | "live";
