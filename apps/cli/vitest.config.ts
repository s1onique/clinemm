import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	// ACT-CLINEMM-MPS-02: test-only dependency resolution treatment, reusing the
	// incumbent fix that `sdk/packages/core/vitest.config.ts` and
	// `apps/vscode/vitest.config.ts` already carry for the same cause.
	//
	// `sdk/packages/shared/src/agents/types.ts` calls `z.object(...)` at module
	// scope and its barrel is re-exported through `@cline/core`. Without an
	// explicit zod pre-bundle, Vite resolves zod's CJS entry and the namespace
	// import (`import { z } from "zod"`) yields `undefined` under ESM-style
	// import, so the CLI suite dies at import time with
	// `TypeError: undefined is not an object (evaluating 'z.enum')`.
	// `optimizeDeps` pre-bundles zod and `ssr.noExternal` forces the named-export
	// ESM shape so the destructured `z` resolves.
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
		include: ["src/**/*.test.ts"],
		exclude: ["src/**/*.e2e.test.ts", "src/tests/**"],
		// Default 5s is tight on CI: each test uses `resetModules()` + dynamic `import("./main")`
		// (large graph). Cold transforms occasionally exceed 5s on shared runners.
		testTimeout: 15_000,
		pool: "forks",
		maxWorkers: 1,
		fileParallelism: false,
	},
});
