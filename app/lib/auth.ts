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

const CURRENT_KEY = "socializz_member";
const ALL_KEY = "socializz_members";

export function getCurrentMember(): Member | null {
  try {
    return JSON.parse(localStorage.getItem(CURRENT_KEY) || "null");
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
    return JSON.parse(localStorage.getItem(ALL_KEY) || "[]");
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
