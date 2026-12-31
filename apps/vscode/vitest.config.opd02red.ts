/**
 * ACT-CLINEMM-OPD-02 — W1 PRE-REPAIR RED route config.
 *
 * Owns ONLY the retained pre-repair RED witness
 * (`src/sdk/__tests__/opd02.w1.prerepair-red.witness.test.ts`), which ASSERTS
 * THE DEFECT and is EXPECTED TO PASS against the UNMODIFIED (HEAD) production
 * tree and EXPECTED TO FAIL once the repair lands. It is therefore NOT part of
 * the post-repair GREEN gate.
 *
 * Identical to `vitest.config.ts` EXCEPT:
 *   - the `@cline/core` alias resolves to the COMPILED workspace artifact
 *     (`node_modules/@cline/core/dist/index.js`), the same real path the host
 *     import graph consumes (the base route aliases `@cline/core` to the vitest
 *     source stub, a DIFFERENT module instance, so the retained evidence would
 *     never be visible to the resolver);
 *   - `setupFiles` is empty (the base setup imports a stub-only `@cline/core`
 *     export the compiled artifact does not have);
 *   - `include` is the RED witness only; the base exclude list (inherited) also
 *     excludes it so the base suite never runs it.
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

const OPD02_RED_WITNESSES = ["src/sdk/__tests__/opd02.w1.prerepair-red.witness.test.ts"]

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
		include: OPD02_RED_WITNESSES,
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter(
			(entry) => !OPD02_RED_WITNESSES.includes(entry),
		),
	},
}
