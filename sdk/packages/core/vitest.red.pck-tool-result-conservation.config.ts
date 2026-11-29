import { defineConfig } from "vitest/config";

/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 — the dedicated RED config.
 *
 * The RED witness drives the REAL production compaction-to-PCK dispatch seam
 * and the REAL AI SDK prompt-conversion seam through an injected HTTP
 * boundary. It asserts the tool-result CONSERVATION contract of the B'
 * (prefix-preserving) PCK route.
 *
 * It is excluded from the default suite (`vitest.config.ts`) so it never
 * blocks the normal gate, and it is runnable ON DEMAND:
 *
 *   bun run test:red:pck-tool-result-conservation
 *
 * The PASSING companion for the same mechanism, and for the conservation
 * controls, is
 * `src/extensions/context/precompaction-knowledge-checkpoint/pck-tool-result-conservation.test.ts`.
 *
 * The RED witness's assertions must NOT be flipped to GREEN by weakening
 * them: the receipt records what the boundary did WITHOUT the repair.
 */
export default defineConfig({
	optimizeDeps: {
		include: ["zod"],
		force: true,
	},
	ssr: {
		noExternal: ["zod"],
	},
	test: {
		environment: "node",
		include: [
			"src/extensions/context/precompaction-knowledge-checkpoint/pck-tool-result-conservation.red01.test.ts",
		],
		testTimeout: 60_000,
		hookTimeout: 60_000,
		pool: "forks",
	},
});
