import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * ACT-CLINEMM-IHA-01-B06-ACP-MCP-AUTHORITY-CONSERVATION-01 — bounded witness
 * config.
 *
 * Mirrors the base apps/cli config and adds the same `zod` pre-bundle that
 * `sdk/packages/core/vitest.config.ts` and `apps/vscode/vitest.config.ts`
 * already carry. Without it, Vite resolves zod's CJS entry and the namespace
 * import (`import { z } from "zod"`) yields `undefined` under ESM whenever a
 * test imports the `@cline/shared` barrel (this is a pre-existing apps/cli
 * harness gap: `src/acp/reasoning.test.ts` fails identically on the base
 * config). This file does NOT change the base config; it is the exact-subject
 * witness harness for the B06 qualification only.
 */
const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	optimizeDeps: {
		include: ["zod"],
		force: true,
	},
	ssr: {
		noExternal: ["zod"],
	},
	resolve: {
		alias: [
			{
				find: /^@cline\/core\/telemetry$/,
				replacement: resolve(
					rootDir,
					"../../sdk/packages/core/src/services/telemetry/index.ts",
				),
			},
			{
				find: /^@cline\/core$/,
				replacement: resolve(rootDir, "../../sdk/packages/core/src/index.ts"),
			},
			{
				find: /^@cline\/core\/internal\/command-risk-internal$/,
				replacement: resolve(
					rootDir,
					"../../sdk/packages/core/src/runtime/command-policy/command-risk-internal.ts",
				),
			},
			{
				find: /^@cline\/core\/(.+)$/,
				replacement: resolve(rootDir, "../../sdk/packages/core/src/$1"),
			},
			{
				find: /^@cline\/llms$/,
				replacement: resolve(rootDir, "../../sdk/packages/llms/src/index.ts"),
			},
			{
				find: /^@cline\/llms\/(.+)$/,
				replacement: resolve(rootDir, "../../sdk/packages/llms/src/$1"),
			},
			{
				find: /^@cline\/shared\/(.+)$/,
				replacement: resolve(rootDir, "../../sdk/packages/shared/src/$1"),
			},
			{
				find: /^@cline\/agents$/,
				replacement: resolve(rootDir, "../../sdk/packages/agents/src/index.ts"),
			},
			{
				find: /^@cline\/shared$/,
				replacement: resolve(rootDir, "../../sdk/packages/shared/src/index.ts"),
			},
		],
	},
	test: {
		environment: "node",
		setupFiles: ["./vitest.setup.ts"],
		include: ["src/acp/iha01b06.*.test.ts"],
		testTimeout: 15_000,
		pool: "forks",
		maxWorkers: 1,
		fileParallelism: false,
	},
});
