import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // TODO(phase3/card): pre-existing lint debt. These files are either
  // protected (card/SigilEditor) or being rewritten in Phase 3.
  // Remove from this list as they are refactored.
  globalIgnores([
    "app/components/EnrollModal.tsx",
    "app/components/GateForm.tsx",
    "app/components/LoginModal.tsx",
    "app/components/Navbar.tsx",
    "app/hooks/useBootReveal.ts",
    "app/hooks/useHeroGlitch.ts",
    "app/hooks/useScramble.ts",
    "app/hooks/useWatchCounter.ts",
    "app/page.tsx",
    "app/profile/ProfileClient.tsx",
    "app/profile/SigilEditor.tsx",
  ]),
]);

export default eslintConfig;
