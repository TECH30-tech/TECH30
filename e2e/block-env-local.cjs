/* eslint-disable @typescript-eslint/no-require-imports */
// Preloaded into `next dev` for E2E: Next would otherwise read .env.local and
// fill in every variable that .env.test does not set.
const fs = require("node:fs");
const path = require("node:path");

const statSync = fs.statSync;
fs.statSync = function (file, ...rest) {
  if (/^\.env(\..+)?\.local$/.test(path.basename(String(file)))) {
    throw Object.assign(new Error("ENOENT: blocked for E2E"), { code: "ENOENT" });
  }
  return statSync.call(this, file, ...rest);
};
