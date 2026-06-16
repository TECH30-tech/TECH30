export interface SigilPattern {
  name: string;
  cells: boolean[];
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
    name: "CHECKERMAN",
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
    name: "SIGNAL",
    cells: [
      T,T,T,T,T,
      T,F,F,F,T,
      T,F,T,F,T,
      T,F,F,F,T,
      T,T,T,T,T,
    ],
  },
  {
    name: "GITTY.",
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
