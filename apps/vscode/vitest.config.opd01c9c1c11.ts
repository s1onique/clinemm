/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 -- W3b A ordinary Q5 correspondence
 * route (versioned successor of `vitest.config.opd01c9c1c10.ts`; every
 * historical config is preserved byte-exact and remains in this route's
 * include set).
 *
 * Same posture as the predecessor route: consumes the COMPILED `@cline/core`
 * artifact the C3-C8/C9/C10 witnesses bind to, and composes the incumbent OPD
 * witnesses on the SAME compiled artifact instance alongside the NEW C11
 * ordinary-Q5 real-marker correspondence comparator.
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
const C9C1C9_F6_TEST = "src/sdk/__tests__/opd01c9c1c9.f6-marker-correspondence.test.ts"
const C9C1C10_SCOPE_DISCARD_TEST = "src/sdk/__tests__/opd01c9c1c10.scope-discard-correspondence.test.ts"
const C9C1C11_ORDINARY_TEST = "src/sdk/__tests__/opd01c9c1c11.ordinary-q5-correspondence.test.ts"
const C9C1C11_W3BC_TEST = "src/sdk/__tests__/opd01c9c1c11.w3b-c-completion-barrier.test.ts"

const ALL_INCLUDED = [
	C3C5_TEST,
	C3C7_TEST,
	C3C8_TEST,
	C9C1C9_F6_TEST,
	C9C1C10_SCOPE_DISCARD_TEST,
	C9C1C11_ORDINARY_TEST,
	C9C1C11_W3BC_TEST,
]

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
