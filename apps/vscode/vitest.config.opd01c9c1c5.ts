/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-03-F2-AND-EXACT-EXECUTABLE-QUALIFICATION-CLOSURE
 * — W1-F2 transport discriminator route config (versioned successor of
 * `vitest.config.opd01c9c1c2.ts`; every historical config is preserved byte-exact
 * and remains in this route's include set).
 *
 * Same posture as the predecessor route: consumes the COMPILED `@cline/core`
 * artifact the C8/C9/C9-C1 witnesses bind to, and composes the incumbent OPD
 * witnesses on the SAME compiled artifact instance alongside the NEW corrected
 * real-transport C9-C1 witnesses.
 *
 * DIFFERENCE from the predecessor config: the corrected witness drives the REAL
 * production `pending_prompt_submitted` producer (`PendingPromptsController`,
 * `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts`), so this
 * route ALSO declares the incumbent `@cline-internal/core/...` source aliases
 * (the b2po01 / twqc01 / aa01c3c3c4c1 pattern). The producer module imports only
 * `@cline/shared` + `nanoid` at runtime (its core imports are type-only), so
 * mixing the source producer with the compiled `@cline/core` controller is
 * identity-safe.
 */
import path from "node:path"
import base from "./vitest.config"

interface AliasEntry {
	find: string | RegExp
	replacement: string
}

const baseConfig = base as unknown as {
	resolve?: { alias?: AliasEntry[] }
	test?: Record<string, unknown>
}

const repoRoot = path.resolve(__dirname, "../..")
const sdkCoreRoot = path.resolve(repoRoot, "sdk/packages/core/src")

const baseAliases = baseConfig.resolve?.alias ?? []

const C3C5_TEST = "src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts"
const C3C7_TEST = "src/sdk/__tests__/opd01c3c7.owner-adoption-terminal-admission.test.ts"
const C3C8_TEST = "src/sdk/__tests__/opd01c3c8.terminal-admission-atomicity.test.ts"
const C3C9_TEST = "src/sdk/__tests__/opd01c3c9.frozen-subject-correspondence.test.ts"
const C9_TEST = "src/sdk/__tests__/opd01c9.accepted-owner-lifecycle.test.ts"
const C9C1_R1_TEST = "src/sdk/__tests__/opd01c9c1.reinit-activation-lifecycle.test.ts"
const C9C1C2_TRANSPORT_TEST = "src/sdk/__tests__/opd01c9c1c2.real-transport-activation.test.ts"
const C9C1C3_F2_TEST = "src/sdk/__tests__/opd01c9c1c3.f2-transport-discriminator.test.ts"
const C9C1C5_W3A_TEST = "src/sdk/__tests__/opd01c9c1c5.w3a-production-correspondence.test.ts"

const ALL_INCLUDED = [C3C5_TEST, C3C7_TEST, C3C8_TEST, C3C9_TEST, C9_TEST, C9C1_R1_TEST, C9C1C2_TRANSPORT_TEST, C9C1C3_F2_TEST, C9C1C5_W3A_TEST]

export default {
	...baseConfig,
	resolve: {
		...baseConfig.resolve,
		alias: [
			...baseAliases.filter((entry) => entry.find !== "@cline/core"),
			{
				find: "@cline/core",
				replacement: path.resolve(__dirname, "node_modules/@cline/core/dist/index.js"),
			},
			// Real production producer classes (source), matching the incumbent
			// `@cline-internal/core/...` bridge-config pattern.
			{
				find: "@cline-internal/core/runtime/turn-queue/pending-prompt-service",
				replacement: path.resolve(sdkCoreRoot, "runtime/turn-queue/pending-prompt-service"),
			},
			{
				find: "@cline-internal/core/types/events",
				replacement: path.resolve(sdkCoreRoot, "types/events"),
			},
		],
	},
	test: {
		...baseConfig.test,
		// The base setup file imports the stub-only `resetModelsFileState` from
		// `@cline/core`; this ACT route consumes the COMPILED artifact.
		setupFiles: [],
		include: ALL_INCLUDED,
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter((entry) => !ALL_INCLUDED.includes(entry)),
	},
	server: {
		fs: {
			allow: [path.resolve(__dirname), repoRoot, sdkCoreRoot],
		},
	},
}
