/**
 * ACT-CLINEMM-TERMINAL-WAKE-SETTLEMENT-RACE-01 AMENDMENT A1 (TWSR-01/A1) —
 * bridge config for the W1-B real-queue witness.
 *
 * The W1-B discriminator MUST exercise the REAL production host queue and
 * dequeue seam (do NOT substitute a test-owned queue). This config mirrors
 * the `vitest.config.twqc01.ts` bridge pattern: it imports the REAL
 * `PendingPromptService` / `PendingPromptsController` from
 * `sdk/packages/core/src/...` via the `@cline-internal/core/...` alias
 * (NOT the `@cline/core` stub alias from the base config).
 *
 * It includes ONLY the W1-B witness; the base `vitest.config.ts` excludes
 * it (the base config aliases `@cline/core` to the vitest stub and does not
 * provide the `@cline-internal/core/...` alias).
 *
 * Run via:
 *
 *   bun x vitest run --config vitest.config.twsr01-a1.ts
 */
import path from "node:path"
import { defineConfig } from "vitest/config"

const repoRoot = path.resolve(__dirname, "../..")
const sdkCoreRoot = path.resolve(repoRoot, "sdk/packages/core/src")
const sdkCoreTurnQueue = path.resolve(sdkCoreRoot, "runtime/turn-queue/pending-prompt-service")
const sdkCoreTypesEvents = path.resolve(sdkCoreRoot, "types/events")
const appsVscodeRoot = path.resolve(__dirname)

export default defineConfig({
	test: {
		environment: "node",
		include: ["src/sdk/__tests__/terminal-wake-settlement-race01-a1-hostqueue.twsr01a1h.test.ts"],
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
			// Real production queue classes (bypass the @cline/core stub).
			"@cline-internal/core/runtime/turn-queue/pending-prompt-service": sdkCoreTurnQueue,
			"@cline-internal/core/types/events": sdkCoreTypesEvents,
			// Apps/vscode alias surface.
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
