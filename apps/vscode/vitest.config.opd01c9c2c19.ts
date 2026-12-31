/**
 * ACT-CLINEMM-OPD-01-C9-C2-C19-PQ-IMPLEMENTATION-FIRST-AND-FORMAL-EXECUTABLE-CLOSURE-01
 * — QUALIFICATION-ONLY route config (no production behaviour, no witness change).
 *
 * Versioned successor of the FROZEN C16 route config
 * (`vitest.config.opd01c9c2c16.ts`, preserved byte-exact, NOT edited). The base
 * vitest config aliases `@cline/core` to the vitest STUB, so a witness run under
 * the base config never loads the compiled artifact. This route config keeps the
 * C14/C16 compiled-core posture and adds the C19 Pq witness to the included
 * roster.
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

const C19_TEST = "src/sdk/__tests__/opd01c9c2c19.pq-question-answer-correspondence.test.ts"
const C16_TEST = "src/sdk/__tests__/opd01c9c2c16.p-minus-decision-terminal-correspondence.test.ts"
const C11_TEST = "src/sdk/__tests__/opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts"
const C9_TEST = "src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts"

export const COMPILED_CORE_ALIAS = path.resolve(__dirname, "node_modules/@cline/core/dist/index.js")

const ALL_INCLUDED = [C19_TEST, C16_TEST, C11_TEST, C9_TEST]

export default {
	...baseConfig,
	resolve: {
		...baseConfig.resolve,
		alias: [
			...baseAliases.filter((entry) => entry.find !== "@cline/core"),
			{ find: "@cline/core", replacement: COMPILED_CORE_ALIAS },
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
