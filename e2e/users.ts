import path from "node:path";

export const USERS = {
  member: { status: "member", isAdmin: false, isOwner: false },
  probationary: { status: "probationary", isAdmin: false, isOwner: false },
  pending: { status: "pending", isAdmin: false, isOwner: false },
  admin: { status: "member", isAdmin: true, isOwner: false },
  owner: { status: "member", isAdmin: true, isOwner: true },
} as const;

export type UserName = keyof typeof USERS;

// Any name: throwaway users have their own.
export const emailFor = (name: string) => `${name}@e2e.test`;
export const storageStateFor = (name: string) => path.resolve(__dirname, ".auth", `${name}.json`);
