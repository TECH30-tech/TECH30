export function hashStr(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function genIdentity(name: string, email: string) {
  const h = hashStr((name + '|' + email).toLowerCase());
  const hex = h.toString(16).toUpperCase().padStart(8, '0');
  const memberId = 'SZ-' + hex.slice(0, 4) + '-' + (1000 + (h % 9000));
  const first =
    ((name || '').trim().split(/\s+/)[0] || 'node')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '') || 'node';
  const handle = 'socializz.in/v/' + first + '-' + (100 + (h % 900));
  const cohort = new Date().getFullYear();
  return { memberId, handle, cohort, hash: h };
}
