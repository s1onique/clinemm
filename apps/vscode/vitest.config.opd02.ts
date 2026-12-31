/**
 * ACT-CLINEMM-OPD-02 — ACT-OWNED qualification route config.
 *
 * Identical to `vitest.config.ts` EXCEPT:
 *   - the `@cline/core` alias resolves to the COMPILED workspace artifact
 *     (`node_modules/@cline/core/dist/index.js`), the same real path the host
 *     import graph consumes — the producer / retention / resolver must share
 *     ONE module instance (the base route aliases `@cline/core` to the vitest
 *     source stub, a DIFFERENT instance);
 *   - `setupFiles` is empty (the base setup imports a stub-only `@cline/core`
 *     export that the compiled artifact does not have);
 *   - `include` is the ACT-OWNED witness set only. The BASE exclude list
 *     (inherited verbatim) excludes these files so the base suite never runs
 *     them; THIS route is their owner.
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

const OPD02_WITNESSES = [
	"src/sdk/__tests__/opd02.w1-red-seam.witness.test.ts",
	"src/sdk/__tests__/opd02.w3-conservation-matrix.test.ts",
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
		],
	},
	test: {
		...baseConfig.test,
		setupFiles: [],
		include: OPD02_WITNESSES,
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter((entry) => !OPD02_WITNESSES.includes(entry)),
	},
}
