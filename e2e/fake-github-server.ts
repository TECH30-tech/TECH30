// Started by Playwright's webServer.
import { loadTestEnv } from "./env";
import { createFakeGitHub } from "./fake-github";

const env = loadTestEnv();
const { hostname, port } = new URL(env.GITHUB_API_URL);

createFakeGitHub({
  token: env.GITHUB_TOKEN,
  clientId: env.GITHUB_CLIENT_ID,
  clientSecret: env.GITHUB_CLIENT_SECRET,
}).listen(Number(port), hostname);
