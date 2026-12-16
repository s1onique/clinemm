/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-04-C5 (W1) — historical read phase config.
 *
 * The W1 witness executes the SAME production phase file FOUR times, in FOUR
 * genuinely independent operating-system processes: one producer that is driven
 * to a settled root and an authorized completion, two readers that reopen the
 * completed task through the incumbent production history entry, and one
 * executable resume that must be refused. The driver
 * (`scripts/vp03c5-historical-read-journey.ts`) starts this config once per
 * phase.
 *
 * This config DELIBERATELY derives from the incumbent `vitest.config.ts` and
 * overrides only what the phase needs, because a hand-written minimal config does
 * not inherit the base module handling or the `@/…` alias surface and the phase
 * suite then fails to load — a capture failure, not a product observation.
 *
 * Run via:
 *
 *   bun x vitest run --config vitest.config.vp03c5.ts
 */
import { defineConfig } from "vitest/config"
import baseConfig from "./vitest.config"

const base = baseConfig as unknown as {
	test?: Record<string, unknown>
	resolve?: Record<string, unknown>
	optimizeDeps?: Record<string, unknown>
	ssr?: Record<string, unknown>
	server?: Record<string, unknown>
}

export default defineConfig({
	...(base as object),
	test: {
		...(base.test ?? {}),
		include: ["src/sdk/__tests__/task-work-ledger.vp03c5.history-read-phase.test.ts"],
		environment: "node",
		// The phases execute the REAL canonical gate through the REAL
		// `CommandJobManager`, i.e. real `bun test` child processes.
		testTimeout: 300_000,
		hookTimeout: 120_000,
		// One phase per process: the driver owns process separation, and two
		// concurrent writers on the same durable sidecar would contend on the
		// single-writer lock.
		fileParallelism: false,
	},
})
