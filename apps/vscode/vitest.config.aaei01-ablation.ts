/**
 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W6) — ablation config.
 *
 * Dedicated vitest config for the RELEASE-ONLY ABLATION WITNESS
 * (`task-work-ledger.assurance-admission-intent01.ablation.red-only.test.ts`).
 *
 * Why a dedicated config is required:
 *
 * The base `vitest.config.ts` EXCLUDES the red-only witness, because it asserts
 * the DEFECT and must not run in the post-correction GREEN gate. Vitest applies
 * the config `exclude` list even when a positional file filter is supplied, so
 * `vitest run <that-file> --config vitest.config.ts` finds no test files at all.
 * This config therefore includes ONLY the ablation file and excludes nothing,
 * which makes the ablation an executable subject rather than a documented one.
 *
 * This config deliberately reuses the base aliases by importing the base config
 * and overriding only `test.include` / `test.exclude`: the ablation drives the
 * REAL tool → REAL coordinator → REAL compiled Elm kernel → REAL durable
 * sidecar store through the ordinary production seam, so it needs exactly the
 * base domain's module resolution and nothing extra.
 *
 * Run via:
 *
 *   bun x vitest run --config vitest.config.aaei01-ablation.ts
 */

import path from "node:path"
import { defineConfig, mergeConfig } from "vitest/config"
import baseConfig from "./vitest.config"

const ABLATION_TEST = "src/sdk/__tests__/task-work-ledger.assurance-admission-intent01.ablation.red-only.test.ts"

export default (() => {
	// `mergeConfig` CONCATENATES arrays, so the base `include` glob and the base
	// `exclude` list would survive the merge and re-exclude the ablation file.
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
				cache: { dir: path.resolve(__dirname, "node_modules/.vite-aaei01-ablation") },
			},
		}),
	)
	merged.test = {
		...merged.test,
		include: [ABLATION_TEST],
		// Nothing is excluded: this config exists to execute the one file the base
		// config deliberately withholds from the GREEN gate.
		exclude: [],
	}
	return merged
})()
