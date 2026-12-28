/**
 * ACT-CLINEMM-STQ-01-C3 — QUALIFICATION-ONLY vitest config for the exact
 * production-capture STQ witness.
 *
 * Extends the BASE config (so every production module resolves identically to
 * the incumbent STQ-01 suite) and changes exactly ONE thing: the `@cline/core`
 * stub alias points at `cline-core-vitest-stub.stq01c3.ts`, which is the
 * incumbent stub plus the three MPS-04 skill-exposure names the ORGANICALLY
 * failing baseline is missing (see that file's header; the breakage is
 * reproducible on an untouched existing test,
 * `completion-authority-contract01.h03.test.ts`).
 *
 * Run via:
 *
 *   bun x vitest run --config vitest.config.stq01c3.ts
 */
import path from "node:path"
import { defineConfig } from "vitest/config"
import baseConfig from "./vitest.config"

const base = baseConfig as unknown as Record<string, unknown>
const baseTest = (base.test ?? {}) as Record<string, unknown>
const baseResolve = (base.resolve ?? {}) as Record<string, unknown>
const baseAlias = (baseResolve.alias ?? []) as Array<{ find: string; replacement: string }>

const augmentedStub = path.resolve(__dirname, "src/test/cline-core-vitest-stub.stq01c3.ts")

export default {
	...base,
	resolve: {
		...baseResolve,
		alias: baseAlias.map((entry) =>
			entry && entry.find === "@cline/core" ? { find: "@cline/core", replacement: augmentedStub } : entry,
		),
	},
	test: {
		...baseTest,
		// Broad enough that a BOUNDED selection of incumbent suites can be run
		// against the same corrected `@cline/core` alias (W3 regression gate):
		// pass the exact test files on the command line.
		include: ["src/**/*.test.ts"],
		exclude: [],
		testTimeout: 120_000,
		passWithNoTests: false,
	},
}

// Keep `defineConfig` imported for parity with the sibling qualification configs.
void defineConfig
