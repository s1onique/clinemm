/**
 * ACT-CLINEMM-ASYNC-TERMINAL-WAKE-RECONCILIATION-01 / ATWR-01 — bridge config.
 *
 * Mirrors `vitest.config.twqc01.ts` (the incumbent real-queue-consumer probe
 * config). The ATWR-01 discriminator must exercise the REAL production
 * boundaries — `LocalRuntimeHost.runTurn` (the queue enqueue), the REAL
 * `PendingPromptsController` (drain/admission), and the REAL
 * `discardQueuedWakeForJobIdOnHost` production adapter — so it needs the
 * `@cline-internal/core/...` aliases rather than the `@cline/core` stub from
 * the base config.
 *
 * Run via:
 *
 *   cd apps/vscode && bun x vitest run --config vitest.config.atwr01.ts
 */
import path from "node:path"
import { defineConfig } from "vitest/config"

const repoRoot = path.resolve(__dirname, "../..")
const sdkCoreRoot = path.resolve(repoRoot, "sdk/packages/core/src")
const sdkCoreHost = path.resolve(sdkCoreRoot, "runtime/host/local-runtime-host")
const sdkCoreTurnQueue = path.resolve(sdkCoreRoot, "runtime/turn-queue/pending-prompt-service")
const sdkCoreTypesEvents = path.resolve(sdkCoreRoot, "types/events")
const sdkCoreAgentMessageCodec = path.resolve(sdkCoreRoot, "runtime/config/agent-message-codec")
const appsVscodeRoot = path.resolve(__dirname)

export default defineConfig({
	test: {
		environment: "node",
		include: ["src/sdk/__tests__/async-terminal-wake-reconciliation01.atwr01.test.ts"],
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
			"@cline-internal/core/runtime/host/local-runtime-host": sdkCoreHost,
			"@cline-internal/core/runtime/turn-queue/pending-prompt-service": sdkCoreTurnQueue,
			"@cline-internal/core/types/events": sdkCoreTypesEvents,
			"@cline-internal/core/runtime/config/agent-message-codec": sdkCoreAgentMessageCodec,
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
