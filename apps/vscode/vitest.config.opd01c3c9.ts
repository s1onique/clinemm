/**
 * ACT-CLINEMM-OPD-01-C3-C9 — ACT-OWNED qualification route config (versioned
 * successor of `vitest.config.opd01c3c8.ts`; the C3-C5/C3-C7/C3-C8 configs are
 * preserved byte-exact).
 *
 * Identical in posture to `vitest.config.opd01c3c8.ts` EXCEPT that this route
 * composes the incumbent C3-C5/C6/C7/C8 witnesses AND the new C9 frozen-subject
 * correspondence / transport-ordering witnesses on the SAME compiled
 * `@cline/core` artifact instance.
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

const baseAliases = baseConfig.resolve?.alias ?? []

const C3C5_TEST = "src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts"
const C3C7_TEST = "src/sdk/__tests__/opd01c3c7.owner-adoption-terminal-admission.test.ts"
const C3C8_TEST = "src/sdk/__tests__/opd01c3c8.terminal-admission-atomicity.test.ts"
const C3C9_TEST = "src/sdk/__tests__/opd01c3c9.frozen-subject-correspondence.test.ts"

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
		],
	},
	test: {
		...baseConfig.test,
		// The base setup file imports the stub-only `resetModelsFileState` from
		// `@cline/core`; this ACT route consumes the COMPILED artifact.
		setupFiles: [],
		// The ACT-C3-C5/C6/C7/C8/C9 qualification witnesses. The BASE exclude list
		// excludes these files so the BASE route never runs them; THIS dedicated
		// route is their owner, so the entries are removed here.
		include: [C3C5_TEST, C3C7_TEST, C3C8_TEST, C3C9_TEST],
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter(
			(entry) => entry !== C3C5_TEST && entry !== C3C7_TEST && entry !== C3C8_TEST && entry !== C3C9_TEST,
		),
	},
}
