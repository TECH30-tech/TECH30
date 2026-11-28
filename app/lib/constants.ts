export { pickWeighted } from "./utils";

// Ownership of tech30.in is unverified.
export const BRAND_DOMAIN = process.env.NEXT_PUBLIC_BRAND_DOMAIN || "tech30.in";
export const BRAND_HANDLE_PREFIX = `${BRAND_DOMAIN}/v/`;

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
