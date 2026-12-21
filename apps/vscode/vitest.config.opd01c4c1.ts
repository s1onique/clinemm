/**
 * ACT-CLINEMM-OPD-01-C4-C1 — ACT-OWNED qualification route config for the
 * composed pause-diagnosis HOST half (versioned successor of
 * `vitest.config.opd01c3c9.ts`; every historical config is preserved
 * byte-exact).
 *
 * Posture is identical to the C9 route: it consumes the COMPILED `@cline/core`
 * artifact the C8/C9 witnesses bind to. It composes the incumbent C9 witnesses
 * so the C9 33-row regression is measured on the SAME compiled artifact
 * instance, plus the new C4-C1 composed host producer/receiver.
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
const C4C1_TEST = "src/sdk/__tests__/opd01c4c1.composed-pause-diagnosis.host.test.ts"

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
		include: [C3C5_TEST, C3C7_TEST, C3C8_TEST, C3C9_TEST, C4C1_TEST],
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter(
			(entry) =>
				entry !== C3C5_TEST && entry !== C3C7_TEST && entry !== C3C8_TEST && entry !== C3C9_TEST && entry !== C4C1_TEST,
		),
	},
}
