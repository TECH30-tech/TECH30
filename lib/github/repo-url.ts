export interface RepoRef {
  owner: string;
  name: string;
}

// "github.com/{owner}/{repo}", with or without https://. ASCII only. No "u" flag:
// with it, the "i" flag would let look-alikes such as U+017F match "s".
const REPO_URL = /^(?:https:\/\/)?github\.com\/([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9._-]{1,104})$/i;
const MAX_LENGTH = 200;

export function parseRepoUrl(input: string): RepoRef | null {
  if (input.length > MAX_LENGTH) return null;
  const match = REPO_URL.exec(input.replace(/\/+$/, ''));
  if (!match) return null;
  const [, owner, rawName] = match;
  const name = rawName.replace(/\.git$/i, '');
  // "." and ".." would change the GitHub API path.
  if (!name || name === '.' || name === '..' || name.length > 100 || /\.git$/i.test(name)) return null;
  return { owner, name };
}
