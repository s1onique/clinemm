/**
 * ACT-CLINEMM-OPD-01-C3-C5 — ACT-OWNED qualification route config.
 *
 * Identical in posture to `vitest.config.opd01c3c4.ts` EXCEPT that this route
 * carries the C3-C4 real producer/owner/detail fixture TOO (the C3-C4 route is
 * preserved untouched; this route composes both C3-C4 and the new C3-C5
 * controller witnesses on the SAME compiled `@cline/core` artifact instance).
 *
 * WHY the compiled artifact: the producer (`@cline/agents` AgentRuntime), the
 * retention (`@cline/core` observeSdkAbortCauseRecord/captureSdkAbortCauseSnapshot)
 * and the resolver (`resolvePauseCauseForWriter` -> `@cline/core`) MUST share ONE
 * module instance. The base route aliases `@cline/core` to a source stub
 * (`src/test/cline-core-vitest-stub.ts`), which is a DIFFERENT module instance.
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
		// `@cline/core`; this ACT route consumes the COMPILED artifact.
		setupFiles: [],
		// Only the ACT-C3-C5 qualification witnesses. The BASE exclude list
		// excludes these files so the BASE route never runs them; THIS dedicated
		// route is their owner, so the entries are removed here.
		include: ["src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts"],
		exclude: ((baseConfig.test?.exclude as string[] | undefined) ?? []).filter(
			(entry) => entry !== "src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts",
		),
	},
}
