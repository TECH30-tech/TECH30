// Saves the web servers' output, with arrival times, to test-results/web-server.log.
// Playwright empties test-results/ when the next run starts.
import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import type { Reporter, TestCase } from "@playwright/test/reporter";

const FILE = path.resolve(__dirname, "..", "test-results", "web-server.log");

export default class ServerLogReporter implements Reporter {
  printsToStdio() {
    return false;
  }

  onStdOut(chunk: string | Buffer, test?: TestCase) {
    // Output that belongs to no test comes from the servers and global setup.
    if (test) return;
    mkdirSync(path.dirname(FILE), { recursive: true });
    appendFileSync(FILE, `${new Date().toISOString()} ${chunk.toString().trimEnd()}\n`);
  }

  onStdErr(chunk: string | Buffer, test?: TestCase) {
    this.onStdOut(chunk, test);
  }
}
