export function hashStr(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function extractInitials(name: string, limit = 2): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, limit)
    .join("")
    .toUpperCase();
}

export function formatIssuedDate(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10).replace(/-/g, ".");
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function jitter(base: number, spread: number): number {
  return base + (Math.random() - 0.5) * 2 * spread;
}

export function pickWeighted<T extends { weight: number }>(lines: T[]): T {
  const total = lines.reduce((s, l) => s + l.weight, 0);
  let r = Math.random() * total;
  for (const line of lines) {
    r -= line.weight;
    if (r <= 0) return line;
  }
  return lines[lines.length - 1];
}
