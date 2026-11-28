export interface Member {
  name: string;
  email: string;
  branch: string;
  year: string;
  role: string;
  issued: number;
  memberId: string;
  handle: string;
  cohort: number;
  customSigil?: boolean[];
}

const CURRENT_KEY = "tech30_member";
const ALL_KEY = "tech30_members";
const LEGACY_CURRENT_KEY = "socializz_member";
const LEGACY_ALL_KEY = "socializz_members";

function migrateStorageKey(newKey: string, oldKey: string): void {
  try {
    if (!localStorage.getItem(newKey)) {
      const legacy = localStorage.getItem(oldKey);
      if (legacy !== null) {
        localStorage.setItem(newKey, legacy);
        localStorage.removeItem(oldKey);
      }
    }
  } catch {}
}

function isMember(v: unknown): v is Member {
  if (typeof v !== "object" || v === null) return false;
  const m = v as Record<string, unknown>;
  return (
    typeof m.name === "string" &&
    typeof m.email === "string" &&
    typeof m.branch === "string" &&
    typeof m.year === "string" &&
    typeof m.role === "string" &&
    typeof m.issued === "number" &&
    typeof m.memberId === "string" &&
    typeof m.handle === "string" &&
    typeof m.cohort === "number"
  );
}

export function getCurrentMember(): Member | null {
  try {
    migrateStorageKey(CURRENT_KEY, LEGACY_CURRENT_KEY);
    const parsed = JSON.parse(localStorage.getItem(CURRENT_KEY) || "null");
    return isMember(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function setCurrentMember(m: Member): void {
  try {
    localStorage.setItem(CURRENT_KEY, JSON.stringify(m));
  } catch {}
}

export function logout(): void {
  try {
    localStorage.removeItem(CURRENT_KEY);
  } catch {}
}

export function getAllMembers(): Member[] {
  try {
    migrateStorageKey(ALL_KEY, LEGACY_ALL_KEY);
    const parsed = JSON.parse(localStorage.getItem(ALL_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter(isMember) : [];
  } catch {
    return [];
  }
}

export function registerMember(m: Member): void {
  const all = getAllMembers().filter(
    (x) => x.email.toLowerCase() !== m.email.toLowerCase()
  );
  all.push(m);
  try {
    localStorage.setItem(ALL_KEY, JSON.stringify(all));
  } catch {}
  setCurrentMember(m);
}

export function updateMemberSigil(sigil: boolean[] | null): void {
  const m = getCurrentMember();
  if (!m) return;
  const updated = sigil ? { ...m, customSigil: sigil } : { ...m, customSigil: undefined };
  setCurrentMember(updated);
  const all = getAllMembers().map((x) =>
    x.email.toLowerCase() === m.email.toLowerCase() ? updated : x
  );
  try {
    localStorage.setItem(ALL_KEY, JSON.stringify(all));
  } catch {}
}

export function findMemberByEmail(email: string): Member | null {
  const all = getAllMembers();
  return (
    all.find((m) => m.email.toLowerCase() === email.toLowerCase().trim()) ||
    null
  );
}
