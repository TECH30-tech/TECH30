import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".next-e2e/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "_archive/**",
    "test-results/**",
    "playwright-report/**",
    "graphify-out/**",
    // Untracked copies of other projects kept in this folder.
    "backend_api/**",
    "tech30-teaser/**",
  ]),
  // TODO(phase3/card): pre-existing lint debt. These files are either
  // protected (card/SigilEditor) or being rewritten in Phase 3.
  // Remove from this list as they are refactored.
  globalIgnores([
    "app/hooks/useBootReveal.ts",
    "app/hooks/useHeroGlitch.ts",
    "app/hooks/useScramble.ts",
    "app/hooks/useWatchCounter.ts",
    "app/profile/ProfileClient.tsx",
    "app/profile/SigilEditor.tsx",
  ]),
]);

export default eslintConfig;
