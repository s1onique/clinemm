/**
 * Dedicated Vitest config for the `verify-clinemm` pilot (ACT-CLINEMM-APPLICATION-VERIFICATION-01).
 *
 * WHY A DEDICATED CONFIG
 * ----------------------
 * The pilot drives the REAL production seams:
 *
 *   AgentRuntime (@cline/agents)
 *     -> createShellTool / createDefaultShellExecutor (REAL @cline/core)
 *     -> CommandJobManager (REAL apps/vscode/src/sdk/command-job-manager.ts)
 *     -> Task Work Ledger: attach -> REAL Elm kernel -> REAL host verifier
 *     -> automatic-incident export availability probe (REAL apps/vscode/src/sdk/**)
 *
 * The base `vitest.config.ts` aliases `@cline/core` to `src/test/cline-core-vitest-stub.ts`,
 * which is NOT the real runtime. The existing bridge config
 * (`vitest.config.c2-4-c-bridge.ts`) already owns the real-source alias surface, so this config
 * REUSES it verbatim and only narrows the `include` set. No alias, no seam and no capability is
 * re-invented here.
 *
 * The two streams stay isolated: the base config does not include `src/dev/**`, and this config
 * includes ONLY the verify-clinemm witnesses.
 *
 * Run:
 *   cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts
 */
import { defineConfig } from "vitest/config"
import bridge from "./vitest.config.c2-4-c-bridge.ts"

export default defineConfig({
	...bridge,
	test: {
		...bridge.test,
		include: ["src/dev/verify-clinemm/__tests__/**/*.test.ts"],
	},
})
