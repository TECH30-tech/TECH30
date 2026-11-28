import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "node_modules/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // TODO(phase2/3): pre-existing lint debt in backend UI/hooks.
  // Remove from this list as components are restyled/rewritten.
  globalIgnores([
    "components/dashboard/TicketsPanel.tsx",
    "components/ui/input.tsx",
    "hooks/useCommunities.ts",
    "hooks/useMembership.ts",
  ]),
]);
