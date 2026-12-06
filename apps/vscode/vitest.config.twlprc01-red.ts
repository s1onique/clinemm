/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W1) — RED witness
 * config for R1..R5.
 *
 * Dedicated vitest config for the five RED-ONLY witnesses of the reviewed
 * correction:
 *
 *   - `task-work-ledger.persistence-recovery01.correction01.r1.twlprc01.test.ts`
 *   - `task-work-ledger.persistence-recovery01.correction01.r2.twlprc01.test.ts`
 *   - `task-work-ledger.persistence-recovery01.correction01.r3.twlprc01.test.ts`
 *   - `task-work-ledger.persistence-recovery01.correction01.r4.twlprc01.test.ts`
 *   - `task-work-ledger.persistence-recovery01.correction01.r5.twlprc01.test.ts`
 *
 * Why a dedicated config is required:
 *
 * The base `vitest.config.ts` EXCLUDES these five files, because they assert
 * the DEFECTS the correction closes (a distinct incoming operation silently
 * consumed by the interrupted one; an owed interrupted mutation silently
 * discarded or misidentified; a terminal ambiguity latch after the automatic
 * recovery budget is exhausted; a host-owned continuation that is never
 * actually re-driven; an external side effect replayed to reconstruct a
 * missing ledger receipt). Vitest applies the config `exclude` list even when
 * a positional file filter is supplied, so
 * `vitest run <that-file> --config vitest.config.ts` finds NO test files at
 * all. This config therefore includes ONLY the RED witnesses and excludes
 * nothing, which keeps them executable subjects rather than documented ones.
 *
 * This config deliberately reuses the base aliases by importing the base
 * config and overriding only `test.include` / `test.exclude`: the witnesses
 * drive the REAL coordinator over the REAL durable sidecar and the REAL
 * compiled Elm kernel, so they need exactly the base domain's module
 * resolution and nothing extra.
 *
 * EXPECTED RESULT:
 *
 * - Against the REVIEWED (uncorrected) production code the witnesses PASS (the
 *   defects are present and asserted).
 * - Against the CORRECTED production code they FAIL, because the correction
 *   closes the very defects they assert. That failure is the proof that each
 *   witness is a live, non-vacuous RED witness and not a tautology.
 *
 * The GREEN counterparts are the strengthened
 * `task-work-ledger.persistence-recovery01.w3-witnesses.twlpr01.test.ts` suite
 * plus the correction witnesses themselves, which assert the CORRECTED
 * behaviour.
 *
 * Run via:
 *
 *   bun x vitest run --config vitest.config.twlprc01-red.ts
 */

import path from "node:path"
import { defineConfig, mergeConfig } from "vitest/config"
import baseConfig from "./vitest.config"

const RED_WITNESSES = [
	"src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r1.twlprc01.test.ts",
	"src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r2.twlprc01.test.ts",
	"src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r3.twlprc01.test.ts",
	"src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r4.twlprc01.test.ts",
	"src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r5.twlprc01.test.ts",
]

export default (() => {
	// `mergeConfig` CONCATENATES arrays, so the base `include` glob and the base
	// `exclude` list would survive the merge and re-exclude the RED witnesses.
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
				cache: { dir: path.resolve(__dirname, "node_modules/.vite-twlprc01-red") },
			},
		}),
	)
	merged.test = {
		...merged.test,
		include: RED_WITNESSES,
		// Nothing is excluded: this config exists to execute the five files the
		// base config deliberately withholds from the GREEN gate.
		exclude: [],
	}
	return merged
})()
