/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W1) — RED witness config.
 *
 * Dedicated vitest config for the RED-ONLY COUNTEREXAMPLE witness
 * (`flight-recorder-consolidation01.w1-red.tel02.red-only.test.ts`).
 *
 * Why a dedicated config is required:
 *
 * The base `vitest.config.ts` EXCLUDES the red-only witness, because it asserts
 * the DEFECTS (an empty incident store yields `no_incident`; a persisted incident is
 * not resolvable through the operator path; the diagnostic request carries no
 * operator-observed subject; the export joins the LIVE ring) and must not run in
 * the post-repair GREEN gate. Vitest applies the config `exclude` list even when a
 * positional file filter is supplied, so
 * `vitest run <that-file> --config vitest.config.ts` finds no test files at all.
 * This config therefore includes ONLY the RED witness and excludes nothing, which
 * makes the counterexample an executable subject rather than a documented one.
 *
 * This config deliberately reuses the base aliases by importing the base config
 * and overriding only `test.include` / `test.exclude`: the witness drives the REAL
 * capture, persistence, selection and export seams, so it needs exactly the base
 * domain's module resolution and nothing extra.
 *
 * EXPECTED RESULT:
 *
 * - Against the UNMODIFIED ENTRY_HEAD production code the witness PASSES (the
 *   defects are present and asserted).
 * - Against the REPAIRED production code (this branch) the witness FAILS, because
 *   the repair closes the very defects it asserts. That failure is the proof that
 *   the witness is a live, non-vacuous RED witness and not a tautology.
 *
 * The GREEN counterparts are `flight-recorder-consolidation01.w2-capture.test.ts`
 * and `flight-recorder-consolidation01.w3-export.test.ts`.
 *
 * Run via:
 *
 *   bun x vitest run --config vitest.config.tel02-red.ts
 */

import path from "node:path"
import { defineConfig, mergeConfig } from "vitest/config"
import baseConfig from "./vitest.config"

const RED_WITNESS = "src/sdk/__tests__/flight-recorder-consolidation01.w1-red.tel02.red-only.test.ts"

export default (() => {
	// `mergeConfig` CONCATENATES arrays, so the base `include` glob and the base
	// `exclude` list would survive the merge and re-exclude the RED witness.
	// The include/exclude pair is therefore overridden AFTER the merge, which is
	// the whole point of this config.
	const merged = mergeConfig(
		baseConfig,
		defineConfig({
			test: {
				environment: "node",
				testTimeout: 20000,
				// The base config pins the Vite cache project-locally for the same reason
				// documented there (sandboxed shells cannot write to os.tmpdir()).
				cache: { dir: path.resolve(__dirname, "node_modules/.vite-tel02-red") },
			},
		}),
	)
	merged.test = {
		...merged.test,
		include: [RED_WITNESS],
		// Nothing is excluded: this config exists to execute the one file the base
		// config deliberately withholds from the GREEN gate.
		exclude: [],
	}
	return merged
})()
