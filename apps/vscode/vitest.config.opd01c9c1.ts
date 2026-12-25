/**
 * ACT-CLINEMM-OPD-01-C9-C1-OWNER-LIFECYCLE-FORMAL-AND-CORRESPONDENCE-CLOSURE-01 —
 * ACT-OWNED qualification route config (versioned successor of
 * `vitest.config.opd01c9.ts`; every historical config is preserved byte-exact).
 *
 * Same posture as the C9 route: consumes the COMPILED `@cline/core` artifact the
 * C8/C9 witnesses bind to, and composes the incumbent OPD regression witnesses on
 * the SAME compiled artifact instance alongside the new C9-C1 reinit / transport
 * activation-ordering witnesses.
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
const C9_TEST = "src/sdk/__tests__/opd01c9.accepted-owner-lifecycle.test.ts"
const C9C1_R1_TEST = "src/sdk/__tests__/opd01c9c1.reinit-activation-lifecycle.test.ts"

const ALL_INCLUDED = [C3C5_TEST, C3C7_TEST, C3C8_TEST, C3C9_TEST, C9_TEST, C9C1_R1_TEST]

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
		include: ALL_INCLUDED,
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter(
			(entry) => !ALL_INCLUDED.includes(entry),
		),
	},
}
