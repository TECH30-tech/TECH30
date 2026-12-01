// Direct API calls, with the headers the app's rules look at.
import { randomInt } from "node:crypto";
import { request as playwrightRequest, type APIRequestContext } from "@playwright/test";
import { storageStateFor } from "./users";

export const BASE_URL = "http://localhost:3100";

/** A new `x-real-ip` per test: per-address rate limits then never carry over. */
export const uniqueIp = () => `10.${randomInt(1, 255)}.${randomInt(0, 255)}.${randomInt(1, 255)}`;

export interface CallOptions {
  /** Sent as JSON. */
  json?: unknown;
  /** Sent as is, with `contentType`. */
  text?: string;
  contentType?: string;
  /** Default: this site. `null` sends no Origin header. */
  origin?: string | null;
  headers?: Record<string, string>;
}

export interface ApiResult {
  status: number;
  /** Parsed JSON, or null when the body is not JSON. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tests read it freely
  body: any;
  headers: Record<string, string>;
}

export class Api {
  constructor(
    readonly context: APIRequestContext,
    readonly ip: string,
  ) {}

  async call(method: string, path: string, options: CallOptions = {}): Promise<ApiResult> {
    const { json, text, contentType, origin = BASE_URL, headers = {} } = options;
    const sent: Record<string, string> = { "x-real-ip": this.ip, ...headers };
    if (origin !== null) sent.origin = origin;
    let data: string | undefined;
    if (json !== undefined) {
      data = JSON.stringify(json);
      sent["content-type"] = "application/json";
    } else if (text !== undefined) {
      data = text;
      sent["content-type"] = contentType ?? "text/plain";
    }
    const response = await this.context.fetch(path, { method, headers: sent, data, maxRedirects: 0 });
    const body = await response.json().catch(() => null);
    return { status: response.status(), body, headers: response.headers() };
  }

  get = (path: string, options?: CallOptions) => this.call("GET", path, options);
  post = (path: string, json?: unknown, options?: CallOptions) => this.call("POST", path, { json, ...options });
  put = (path: string, json?: unknown, options?: CallOptions) => this.call("PUT", path, { json, ...options });
  patch = (path: string, json?: unknown, options?: CallOptions) => this.call("PATCH", path, { json, ...options });
  delete = (path: string, options?: CallOptions) => this.call("DELETE", path, options);

  dispose = () => this.context.dispose();
}

/** `session`: a saved user name, a storage state, or nothing for a logged-out caller. */
export async function newApi(
  session?: string | Awaited<ReturnType<import("@playwright/test").BrowserContext["storageState"]>>,
  ip = uniqueIp(),
) {
  const storageState = typeof session === "string" ? storageStateFor(session) : session;
  const context = await playwrightRequest.newContext({ baseURL: BASE_URL, storageState });
  return new Api(context, ip);
}

/**
 * `/members` and `/leaderboard` are cached for up to 60 s. Saving any profile
 * drops that cache, so call this after direct database writes.
 */
export async function refreshCache() {
  const api = await newApi("member");
  try {
    const result = await api.patch("/api/profile", {});
    if (result.status !== 200) throw new Error(`refreshCache: PATCH /api/profile answered ${result.status}`);
  } finally {
    await api.dispose();
  }
}
