export const redactedBars = [
  { width: 64, thin: false },
  { width: 120, thin: true },
  { width: 32, thin: false },
  { width: 88, thin: false },
  { width: 56, thin: true },
  { width: 140, thin: false },
  { width: 24, thin: false },
  { width: 96, thin: true },
  { width: 48, thin: false },
];

export const STATUS_LINES = [
  { text: "PRIMARY VECTOR INTERRUPTED [ RE-ROUTING THROUGH PROXY FREQUENCIES ]", weight: 333333 },
  { text: "TRANSMISSION LINE COMPROMISED // ATTEMPTING HANDSHAKE ON ALTERNATE BANDWIDTHS", weight: 333333 },
  { text: "SIGNAL DEGRADATION DETECTED // RECALIBRATING SECURE FREQUENCIES // STAND BY", weight: 333333 },
  { text: "This line is an easter egg and has a 0.0001% chance of being here you're very lucky my frind", weight: 1 },
];

export const BOTTOM_LINES = [
  { text: "DO NOT ATTEMPT TO RESPOND", weight: 1 },
  { text: "ANY RETURN PING WILL COMPROMISE YOUR LOCATION", weight: 1 },
  { text: "UNAUTHORIZED OUTBOUND SIGNALS WILL BE TRACED", weight: 1 },
  { text: "TWO-WAY HANDSHAKE PROTOCOL SUSPENDED", weight: 1 },
];

export function pickWeighted<T extends { weight: number }>(lines: T[]): T {
  const total = lines.reduce((s, l) => s + l.weight, 0);
  let r = Math.random() * total;
  for (const line of lines) {
    r -= line.weight;
    if (r <= 0) return line;
  }
  return lines[lines.length - 1];
}
