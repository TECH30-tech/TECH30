// A fake GitHub for E2E: the REST and OAuth endpoints the app calls, plus
// /__control endpoints with which a test chooses what they answer.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { z } from "zod";
import { parseUrl } from "./env";

export const OUTCOMES = [
  "verified",
  "fork",
  "private",
  "not_found",
  "not_contributor",
  "empty",
  "rate_limited",
  "pending",
  "server_error",
] as const;
export type Outcome = (typeof OUTCOMES)[number];

const repoControl = z.object({
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  outcome: z.enum(OUTCOMES),
  // "pending" only: how many statistics requests answer 202 before the 200.
  pending: z.number().int().min(1).default(1),
});
const accountControl = z.object({ login: z.string(), id: z.number().int().positive() });

type Repo = { outcome: Outcome; pending: number; author: string };

export interface Credentials {
  token: string;
  clientId: string;
  clientSecret: string;
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  let body = "";
  for await (const chunk of request) body += chunk;
  return JSON.parse(body);
}

function send(response: ServerResponse, status: number, data: unknown, headers: Record<string, string> = {}) {
  response.writeHead(status, { "Content-Type": "application/json", ...headers });
  response.end(JSON.stringify(data));
}

export function createFakeGitHub({ token, clientId, clientSecret }: Credentials) {
  const repos = new Map<string, Repo>();
  type Account = z.infer<typeof accountControl>;
  const codes = new Map<string, Account>();
  const tokens = new Map<string, Account>();
  let account: Account | null = null;

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? "/", "http://fake");
    const route = `${request.method} ${url.pathname}`;

    if (route === "GET /__health") return send(response, 200, { ok: true });
    if (route === "POST /__control/repo") {
      const { repo, outcome, pending } = repoControl.parse(await readBody(request));
      repos.set(repo.toLowerCase(), { outcome, pending: outcome === "pending" ? pending : 0, author: "" });
      return send(response, 200, { ok: true });
    }
    if (route === "POST /__control/account") {
      account = accountControl.parse(await readBody(request));
      return send(response, 200, { ok: true });
    }

    if (route === "GET /login/oauth/authorize") {
      const redirect = parseUrl(url.searchParams.get("redirect_uri") ?? "");
      const state = url.searchParams.get("state");
      if (url.searchParams.get("client_id") !== clientId || !redirect || !state) {
        return send(response, 400, { message: "bad authorize request" });
      }
      if (!account) return send(response, 501, { message: "no account chosen: POST /__control/account" });
      const code = crypto.randomUUID();
      codes.set(code, account);
      redirect.searchParams.set("code", code);
      redirect.searchParams.set("state", state);
      response.writeHead(302, { Location: redirect.toString() });
      return response.end();
    }
    if (route === "POST /login/oauth/access_token") {
      const body = (await readBody(request)) as Record<string, string>;
      const owner = codes.get(body.code);
      if (!owner || body.client_id !== clientId || body.client_secret !== clientSecret) {
        return send(response, 200, { error: "bad_verification_code" });
      }
      codes.delete(body.code); // a code works once
      const accessToken = crypto.randomUUID();
      tokens.set(accessToken, owner);
      return send(response, 200, { access_token: accessToken });
    }

    const bearer = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
    if (route === "GET /user") {
      const owner = tokens.get(bearer);
      return owner ? send(response, 200, { ...owner, type: "User" }) : send(response, 401, {});
    }

    const match = /^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/.exec(url.pathname);
    if (request.method !== "GET" || !match) return send(response, 501, { message: `unhandled ${route}` });
    if (bearer !== token) return send(response, 401, { message: "Bad credentials" });
    const [, owner, name, rest = ""] = match;
    const repo = repos.get(`${owner}/${name}`.toLowerCase());
    // Loud on purpose: a test that forgot to register a repository must not pass.
    if (!repo) return send(response, 501, { message: "repository not registered" });
    const { outcome } = repo;

    if (outcome === "not_found") return send(response, 404, { message: "Not Found" });
    if (outcome === "server_error") return send(response, 500, { message: "Server Error" });
    if (outcome === "rate_limited") {
      const headers = { "x-ratelimit-remaining": "0", "retry-after": "60" };
      return send(response, 403, { message: "API rate limit exceeded" }, headers);
    }

    if (rest === "") {
      const isPrivate = outcome === "private";
      return send(response, 200, {
        full_name: `${owner}/${name}`,
        private: isPrivate,
        visibility: isPrivate ? "private" : "public",
        fork: outcome === "fork",
        pushed_at: "2026-01-01T00:00:00Z",
      });
    }
    if (rest === "/commits") {
      if (outcome === "empty") return send(response, 409, { message: "Git Repository is empty." });
      const author = url.searchParams.get("author");
      if (author) repo.author = author;
      if (author && outcome === "not_contributor") return send(response, 200, []);
      // With per_page=1 the app reads the count from the last page number.
      const count = author ? 30 : 120;
      const link = `<http://fake${url.pathname}?per_page=1&page=${count}>; rel="last"`;
      return send(response, 200, [{}], { link });
    }
    if (rest === "/languages") return send(response, 200, { TypeScript: 9000, CSS: 1000 });
    if (rest === "/stats/contributors") {
      if (repo.pending > 0) {
        repo.pending -= 1;
        return send(response, 202, {});
      }
      const mine = outcome === "not_contributor" ? [] : [{ total: 30, author: { login: repo.author } }];
      return send(response, 200, [...mine, { total: 90, author: { login: "teammate" } }]);
    }
    return send(response, 501, { message: `unhandled ${route}` });
  }

  return createServer((request, response) => {
    handle(request, response).catch((error) => send(response, 400, { message: String(error) }));
  });
}
