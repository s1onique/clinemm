/**
 * ACT-CLINEMM-OPD-02-C7 W2 — ACT-OWNED qualification route config (VERSIONED
 * SUCCESSOR of `vitest.config.opd02c1.ts`; the frozen predecessor config is
 * preserved byte-exact and still owns its own two-file route).
 *
 * Identical to the predecessor EXCEPT `include`: this route pairs the FROZEN
 * 5-test BCB/ART witness (conserved unchanged) with the C7 versioned successor
 * of the C1 identified-discriminator witness, which drives the INCUMBENT
 * accepted runtime-start callback route before reading back the receipt
 * accounting. Target roster: 8 actual IDs (3 C7-C1-CTX + 5 frozen BCB/ART),
 * from the observed historical 3-failed / 5-passed of the frozen route.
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

const OPD02C7C1_WITNESSES = [
	"src/sdk/__tests__/opd02c1.bcb-hold-reason-forwarding.integrated.witness.test.ts",
	"src/sdk/__tests__/opd02c7.ctx-c1-identified-discriminator.integrated.witness.test.ts",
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
		include: OPD02C7C1_WITNESSES,
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter(
			(entry) => !OPD02C7C1_WITNESSES.includes(entry),
		),
	},
}
