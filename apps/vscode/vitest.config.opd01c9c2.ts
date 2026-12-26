/**
 * ACT-CLINEMM-OPD-01-C9-C2-SAME-TASK-RESUME-ACCEPTED-OWNER-SUPERSESSION-01
 * — focused route config (versioned successor of
 * `vitest.config.opd01c9c1c18.ts`; every historical config and witness file is
 * preserved byte-exact and remains in this route's include set).
 *
 * Consumes the COMPILED `@cline/core` artifact (same posture as the incumbent
 * C18 F1 route) and composes the incumbent OPD witnesses on the SAME compiled
 * artifact instance alongside the NEW C9-C2 same-task-resume correspondence
 * successor witness.
 *
 * The real `pending_prompt_submitted` producer (`PendingPromptsController`) is
 * sourced from the SDK sources through the SAME aliases the C3/C18 routes
 * declared.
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

const C9C2_RESUME_TEST = "src/sdk/__tests__/opd01c9c2.resume-owner-correspondence.test.ts"
const C9C1C18_F1_TEST = "src/sdk/__tests__/opd01c9c1c18.f1-transport-correspondence.test.ts"

const ALL_INCLUDED = [C9C1C18_F1_TEST, C9C2_RESUME_TEST]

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
			{
				find: "@cline-internal/core/runtime/turn-queue/pending-prompt-service",
				replacement: path.resolve(sdkCoreRoot, "runtime/turn-queue/pending-prompt-service"),
			},
			{
				find: "@cline-internal/core/types/events",
				replacement: path.resolve(sdkCoreRoot, "types/events"),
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
