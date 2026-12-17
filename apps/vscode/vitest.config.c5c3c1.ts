/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C1-COMMITTED-HANDOFF-FORMAL-QUALIFICATION-01 / W1
 * — bridge config for the COMPOSED production witness.
 *
 * Mirrors `vitest.config.tanc01c1-w2.ts` (real `LocalRuntimeHost` +
 * real `PendingPromptsController` via the `@cline-internal/core/...` aliases,
 * which bypass the `@cline/core` stub alias in the base config) and adds the
 * two additional REAL production modules the composed witness composes:
 *
 *   - `@cline-internal/core/runtime/host/runtime-host` (`splitCoreSessionConfig`)
 *   - `@cline-internal/core/runtime/config/agent-runtime-config-builder`
 *     (`createAgentRuntimeConfig`)
 *
 * Run via:
 *
 *   bun x vitest run --config vitest.config.c5c3c1.ts
 */
import path from "node:path"
import { defineConfig } from "vitest/config"

const repoRoot = path.resolve(__dirname, "../..")
const sdkCoreRoot = path.resolve(repoRoot, "sdk/packages/core/src")
const appsVscodeRoot = path.resolve(__dirname)

export default defineConfig({
	test: {
		environment: "node",
		include: ["src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts"],
		testTimeout: 60_000,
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
			"@cline-internal/core/runtime/host/runtime-host": path.resolve(sdkCoreRoot, "runtime/host/runtime-host"),
			"@cline-internal/core/runtime/config/agent-runtime-config-builder": path.resolve(
				sdkCoreRoot,
				"runtime/config/agent-runtime-config-builder",
			),
			"@cline-internal/core/runtime/turn-queue/pending-prompt-service": path.resolve(
				sdkCoreRoot,
				"runtime/turn-queue/pending-prompt-service",
			),
			"@cline-internal/core/types/events": path.resolve(sdkCoreRoot, "types/events"),
			"@cline-internal/core/types/config": path.resolve(sdkCoreRoot, "types/config"),
			"@cline-internal/core/runtime/config/agent-message-codec": path.resolve(
				sdkCoreRoot,
				"runtime/config/agent-message-codec",
			),
			// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01: the REAL production
			// `SessionRuntime` orchestrator (`ActiveSession.agent`), so the
			// lifecycle witness drives the production activeRuntime
			// set/clear boundary instead of the retained-runtime adapter.
			"@cline-internal/core/runtime/orchestration/session-runtime-orchestrator": path.resolve(
				sdkCoreRoot,
				"runtime/orchestration/session-runtime-orchestrator",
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
