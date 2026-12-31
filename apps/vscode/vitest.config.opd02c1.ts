/**
 * ACT-CLINEMM-OPD-02-C1 — ACT-OWNED qualification route config (versioned
 * successor of `vitest.config.opd02.ts`; the frozen predecessor is preserved
 * byte-exact and still owns the 24/24 witness pair).
 *
 * Identical to `vitest.config.opd02.ts` EXCEPT:
 *   - `include` is THIS ACT's additive integrated witness only (the frozen
 *     24/24 route keeps its own two files, unchanged);
 *   - the `@cline/core` alias resolves to the COMPILED workspace artifact, for
 *     the same module-instance reason as the predecessor route;
 *   - `setupFiles` is empty (the base setup imports a stub-only `@cline/core`
 *     export the compiled artifact does not have);
 *   - the BASE exclude list is inherited verbatim.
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

const OPD02C1_WITNESSES = [
	"src/sdk/__tests__/opd02c1.bcb-hold-reason-forwarding.integrated.witness.test.ts",
	"src/sdk/__tests__/opd02c1.ctx-c1-identified-discriminator.integrated.witness.test.ts",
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
		include: OPD02C1_WITNESSES,
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter((entry) => !OPD02C1_WITNESSES.includes(entry)),
	},
}
