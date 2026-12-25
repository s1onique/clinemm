/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19 -- F4 terminal-phase authority
 * route config (versioned successor of `vitest.config.opd01c9c1c18.ts`; every
 * historical config and witness file is preserved byte-exact).
 *
 * Minimal successor: it includes ONLY the two F4 observation witnesses of this
 * bounded ACT. It consumes the COMPILED `@cline/core` artifact, exactly as the
 * incumbent OPD route does.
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

const repoRoot = path.resolve(__dirname, "../..")
const sdkCoreRoot = path.resolve(repoRoot, "sdk/packages/core/src")
const baseAliases = baseConfig.resolve?.alias ?? []

const C19_F4_CONTROLLER = "src/sdk/__tests__/opd01c9c1c19.f4-terminal-authority.test.ts"
const C19_F4_COMPLETED = "src/sdk/__tests__/opd01c9c1c19.f4-completed-authority.test.ts"

const ALL_INCLUDED = [C19_F4_CONTROLLER, C19_F4_COMPLETED]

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
		include: ALL_INCLUDED,
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter((entry) => !ALL_INCLUDED.includes(entry)),
	},
	server: {
		fs: {
			allow: [path.resolve(__dirname), repoRoot, sdkCoreRoot],
		},
	},
}
