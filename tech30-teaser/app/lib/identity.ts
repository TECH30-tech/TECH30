import { hashStr } from "./utils";
import { BRAND_HANDLE_PREFIX } from "./constants";

export function genIdentity(name: string, email: string) {
  const h = hashStr((name + '|' + email).toLowerCase());
  const hex = h.toString(16).toUpperCase().padStart(8, '0');
  const memberId = 'T30-' + hex.slice(0, 4) + '-' + (1000 + (h % 9000));
  const first =
    ((name || '').trim().split(/\s+/)[0] || 'node')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '') || 'node';
  const handle = BRAND_HANDLE_PREFIX + first + '-' + (100 + (h % 900));
  const cohort = new Date().getFullYear();
  return { memberId, handle, cohort, hash: h };
}
