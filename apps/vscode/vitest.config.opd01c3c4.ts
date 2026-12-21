/**
 * ACT-CLINEMM-OPD-01-C3-C4 — ACT-OWNED qualification route config.
 *
 * Identical to `vitest.config.ts` EXCEPT the `@cline/core` alias resolves to
 * the COMPILED workspace artifact (`node_modules/@cline/core/dist/index.js`,
 * the same real path the real host/production import graph consumes), NOT the
 * vitest source stub.
 *
 * WHY: the selected-route freshness qualification (W1) must bind the EXACT
 * module instance the producer/retention/resolver actually consume. The base
 * route aliases `@cline/core` to `src/test/cline-core-vitest-stub.ts` (a
 * source-direct re-export) while the compiled dist artifact is a DIFFERENT
 * module instance. This ACT-owned route consumes the compiled artifact so the
 * freshness receipt's `@cline/core` artifact hash is the ONE singleton the
 * witness uses.
 *
 * The base aliases are reused verbatim (minus the `@cline/core` stub entry).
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
		// `@cline/core`; this ACT route consumes the COMPILED `@cline/core`
		// artifact (no stub-only export), and the ACT witness needs no model
		// registry reset. Same posture as the c2-4-c-bridge config.
		setupFiles: [],
		// Only the ACT-C3-C4 qualification witnesses. The BASE exclude list
		// (inherited verbatim above) excludes this file so the BASE route never
		// runs it; THIS dedicated route is its owner, so the entry is removed
		// here.
		include: ["src/sdk/__tests__/opd01c3c4.terminal-ingress-owner-authority.test.ts"],
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter(
			(entry) => entry !== "src/sdk/__tests__/opd01c3c4.terminal-ingress-owner-authority.test.ts",
		),
	},
}
