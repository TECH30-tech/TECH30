export interface SigilPattern {
  name: string;
  cells: boolean[];
}

// Deterministic 5x5 mirrored sigil from an identity hash.
// Matches the default sigil derivation in ProfileClient.tsx.
export function hashSigil(hash: number): boolean[] {
  const cells: boolean[] = [];
  const H = hash >>> 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const src = c < 3 ? c : 4 - c;
      cells.push(((H >> (r * 3 + src)) & 1) === 1);
    }
  }
  return cells;
}

const T = true, F = false;

export const PREMADE_SIGILS: SigilPattern[] = [
  {
    name: "FINCH",
    cells: [
      T,F,T,F,T,
      F,T,T,T,F,
      F,F,F,F,F,
      T,F,T,F,T,
      T,F,T,F,T,
    ],
  },
  {
    name: "VENOM",
    cells: [
      F,F,F,F,F,
      T,F,F,F,T,
      T,T,F,T,T,
      F,T,F,T,F,
      F,F,T,F,F,
    ],
  },
  {
    name: "GOAT",
    cells: [
      F,F,F,F,F,
      T,F,T,F,T,
      T,T,T,T,T,
      T,F,T,F,T,
      T,T,F,T,T,
    ],
  },
  {
    name: "CREEPER",
    cells: [
      F,T,F,T,F,
      F,T,F,T,F,
      F,F,T,F,F,
      F,T,T,T,F,
      F,T,F,T,F,
    ],
  },
  {
    name: "DIAMOND",
    cells: [
      F,F,T,F,F,
      F,T,F,T,F,
      T,F,F,F,T,
      F,T,F,T,F,
      F,F,T,F,F,
    ],
  },
  {
    name: "MASON",
    cells: [
      F,F,T,F,F,
      T,F,F,F,T,
      F,T,F,T,F,
      T,F,T,F,T,
      F,T,F,T,F,
    ],
  },
  {
    name: "EHE",
    cells: [
      F,F,F,F,F,
      T,F,F,F,T,
      F,F,T,F,F,
      F,T,T,T,F,
      F,T,F,T,F,
    ],
  },
  {
    name: "STEVE",
    cells: [
      T,T,T,T,T,
      T,F,T,F,T,
      F,T,F,T,F,
      F,F,F,F,F,
      F,F,F,F,F,
    ],
  },
  {
    name: "RUAA",
    cells: [
      T,T,F,T,T,
      F,T,F,T,F,
      T,T,T,T,T,
      T,F,T,F,T,
      T,T,T,T,T,
    ],
  },
  {
    name: "GIITY",
    cells: [
      T,T,T,T,T,
      T,F,T,F,T,
      T,F,F,F,T,
      F,T,T,T,F,
      T,T,F,T,T,
    ],
  },
  {
    name: "DOT",
    cells: [
      F,F,F,F,F,
      F,T,T,T,F,
      F,T,T,T,F,
      F,T,T,T,F,
      F,F,F,F,F,
    ],
  },
  {
    name: "HARRY",
    cells: [
      T,F,T,F,T,
      F,T,F,T,F,
      T,F,T,F,T,
      T,T,T,T,T,
      T,T,F,T,T,
    ],
  },
];
