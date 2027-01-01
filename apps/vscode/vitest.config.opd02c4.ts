/**
 * ACT-CLINEMM-OPD-02-C4 — ACT-OWNED qualification route config (versioned
 * successor of `vitest.config.opd02c3.ts`; the C3 config stays byte-exact and
 * keeps its own route).
 *
 * Identical to `vitest.config.opd02c3.ts` EXCEPT that `include` owns the
 * BOUNDED C4 witness set. The `@cline/core` alias still resolves to the
 * COMPILED workspace artifact
 * (`node_modules/@cline/core/dist/index.js`), i.e. the same real path the host
 * import graph consumes: the producer / retention / resolver / compiled-Elm
 * bridge must share ONE module instance. The base route aliases `@cline/core`
 * to the vitest source stub, a DIFFERENT instance, and is therefore NOT an
 * admissible route for this witness.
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

const OPD02C4_WITNESSES = ["src/sdk/__tests__/opd02c4.executable-correspondence.witness.test.ts"]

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
		setupFiles: [],
		include: OPD02C4_WITNESSES,
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter((entry) => !OPD02C4_WITNESSES.includes(entry)),
	},
}
