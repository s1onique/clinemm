/**
 * ACT-CLINEMM-OPD-01-C5-C4-AA05-09-SUBJECT-DRIFT-RECOVERY-01 — ACT-OWNED
 * qualification route config for the semantic-conservation witness of the
 * AA-05-09 `SdkController` source drift.
 *
 * Identical in posture to `vitest.config.opd01c3c9.ts` (the incumbent OPD
 * route configs are preserved byte-exact): the `@cline/core` alias resolves to
 * the COMPILED dist artifact so the producer / sink / retention / resolver
 * share ONE module instance, and the route owns exactly the new witness file.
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

const C5C4_TEST = "src/sdk/__tests__/opd01c5c4.aa0509-non-interference.test.ts"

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
		// This route owns exactly the C5-C4 non-interference witness. The BASE
		// exclude list excludes the file so the base route never runs it.
		include: [C5C4_TEST],
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter((entry) => entry !== C5C4_TEST),
	},
}
