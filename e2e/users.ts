import path from "node:path";

export const USERS = {
  member: { status: "member", isAdmin: false },
  probationary: { status: "probationary", isAdmin: false },
  pending: { status: "pending", isAdmin: false },
  admin: { status: "member", isAdmin: true },
} as const;

export type UserName = keyof typeof USERS;

export const emailFor = (name: UserName) => `${name}@e2e.test`;
export const storageStateFor = (name: UserName) => path.resolve(__dirname, ".auth", `${name}.json`);
