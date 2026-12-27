/**
 * ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-QUALIFICATION-CLOSURE-01
 * — QUALIFICATION-ONLY route config (no production behaviour, no witness change).
 *
 * The BASE vitest config aliases `@cline/core` to the vitest STUB
 * (`src/test/cline-core-vitest-stub.ts`), so a witness run under the base config
 * never loads the compiled artifact. This route config preserves the original
 * witness semantics/assertions byte-exact and only changes WHAT `@cline/core`
 * resolves to: the COMPILED current dist (`node_modules/@cline/core/dist/index.js`
 * → `sdk/packages/core/dist/index.js`), the same posture as the incumbent
 * `vitest.config.opd01c9c2.ts` route.
 *
 * It exists so the C14 runner can bind the ACTUAL loaded compiled @cline/core
 * executable to the real Vitest process (the incumbent AFV module-observation
 * seam in `vitest.config.ts` says DEFAULT OFF and only activates when the
 * qualification launcher sets AFV_C2_MODULE_OBSERVATION_FILE).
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

const C11_TEST = "src/sdk/__tests__/opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts"
const C9_TEST = "src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts"

export const COMPILED_CORE_ALIAS = path.resolve(__dirname, "node_modules/@cline/core/dist/index.js")

const ALL_INCLUDED = [C11_TEST, C9_TEST]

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
