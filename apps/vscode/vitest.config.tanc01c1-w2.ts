/**
 * ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1 / W2 — bridge config.
 *
 * Mirrors `vitest.config.twqc01.ts` EXACTLY (real `LocalRuntimeHost` +
 * real `PendingPromptsController` via the `@cline-internal/core/...` aliases,
 * which bypass the `@cline/core` stub alias in the base config) and differs
 * only in the included test file.
 *
 * The incumbent TWQC01 config is deliberately left untouched: it owns its own
 * probe, and this ACT must not alter another ACT's qualification surface.
 *
 * Run via:
 *
 *   bun x vitest run --config vitest.config.tanc01c1-w2.ts
 */
import path from "node:path"
import { defineConfig } from "vitest/config"

const repoRoot = path.resolve(__dirname, "../..")
const sdkCoreRoot = path.resolve(repoRoot, "sdk/packages/core/src")
const appsVscodeRoot = path.resolve(__dirname)

export default defineConfig({
	test: {
		environment: "node",
		include: ["src/sdk/__tests__/terminal-await-notification-coalescence01-c1.w2-host-continuation.test.ts"],
		testTimeout: 30_000,
	},
	optimizeDeps: {
		include: ["zod"],
		force: true,
	},
	ssr: {
		noExternal: ["zod"],
	},
	resolve: {
		alias: {
			"@cline-internal/core/runtime/host/local-runtime-host": path.resolve(sdkCoreRoot, "runtime/host/local-runtime-host"),
			"@cline-internal/core/runtime/turn-queue/pending-prompt-service": path.resolve(
				sdkCoreRoot,
				"runtime/turn-queue/pending-prompt-service",
			),
			"@cline-internal/core/types/events": path.resolve(sdkCoreRoot, "types/events"),
			"@cline-internal/core/runtime/config/agent-message-codec": path.resolve(
				sdkCoreRoot,
				"runtime/config/agent-message-codec",
			),
			vscode: path.resolve(appsVscodeRoot, "src/test/vscode-vitest-stub.ts"),
			"@": path.resolve(appsVscodeRoot, "src"),
			"@api": path.resolve(appsVscodeRoot, "src/core/api"),
			"@core": path.resolve(appsVscodeRoot, "src/core"),
			"@generated": path.resolve(appsVscodeRoot, "src/generated"),
			"@hosts": path.resolve(appsVscodeRoot, "src/hosts"),
			"@integrations": path.resolve(appsVscodeRoot, "src/integrations"),
			"@services": path.resolve(appsVscodeRoot, "src/services"),
			"@shared/proto/cline/common": path.resolve(appsVscodeRoot, "src/shared/proto/cline/common.ts"),
			"@shared/proto/cline/models": path.resolve(appsVscodeRoot, "src/shared/proto/cline/models.ts"),
			"@shared/proto": path.resolve(appsVscodeRoot, "src/shared/proto"),
			"@shared": path.resolve(appsVscodeRoot, "src/shared"),
			"@utils": path.resolve(appsVscodeRoot, "src/utils"),
			"@packages": path.resolve(appsVscodeRoot, "src/packages"),
		},
	},
	server: {
		fs: {
			allow: [path.resolve(__dirname), repoRoot, sdkCoreRoot],
		},
	},
})
