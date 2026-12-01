// Evidence for the dev server reload loop: what each page was told over hot
// reload, and when it loaded a document. Saved only when the test fails.
import { writeFile } from "node:fs/promises";
import type { Page, TestInfo } from "@playwright/test";

/** The message's type only: payloads are large and not needed. */
function messageType(payload: string | Buffer): string {
  if (typeof payload !== "string") return `binary:${payload[0]}`;
  try {
    const message = JSON.parse(payload);
    const type = message.type ?? message.action ?? "unknown";
    // Turbopack nests its own type, for example "restart" or "partial".
    return message.data?.type ? `${type}:${message.data.type}` : type;
  } catch {
    return "unparsed";
  }
}

export async function recordHotReload(
  page: Page,
  label: string,
  testInfo: TestInfo,
  provide: (page: Page) => Promise<void>,
) {
  const lines: string[] = [];
  const note = (line: string) => lines.push(`${new Date().toISOString()} ${line}`);
  page.on("request", (request) => {
    if (request.isNavigationRequest()) note(`document ${new URL(request.url()).pathname}`);
  });
  page.on("websocket", (socket) => {
    if (!socket.url().includes("/_next/")) return;
    note("socket open");
    socket.on("framereceived", ({ payload }) => note(messageType(payload)));
  });

  await provide(page);

  if (testInfo.status === testInfo.expectedStatus) return;
  const name = `hot-reload-${label}.log`;
  const file = testInfo.outputPath(name);
  await writeFile(file, `${lines.join("\n")}\n`);
  await testInfo.attach(name, { path: file, contentType: "text/plain" });
}
