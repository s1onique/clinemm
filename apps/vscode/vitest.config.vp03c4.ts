/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-04 (Q5) — fresh-process restoration phase
 * config.
 *
 * The Q5 witness needs ONE production phase file to be executed TWICE, in TWO
 * genuinely independent operating-system processes, so that the second run is a
 * real restoration of state the first run durably produced. The driver
 * (`scripts/vp03c4-restoration-journey.ts`) starts this config once per phase.
 *
 * This config DELIBERATELY derives from the incumbent `vitest.config.ts` and
 * overrides only what the phase needs. A hand-written minimal config does not
 * inherit the base module handling (`zod` reachability) or the `@/…` alias
 * surface, and the phase suite then fails to load at all — which would be a
 * capture failure, not a product observation.
 *
 * The phase file is skipped unless `VP03C4_PHASE` is present, so the base config
 * may still pick it up harmlessly in an ordinary run.
 *
 * Run via:
 *
 *   bun x vitest run --config vitest.config.vp03c4.ts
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
		include: ["src/sdk/__tests__/task-work-ledger.vp03c4.restoration-phase.test.ts"],
		environment: "node",
		// The phase executes the REAL canonical gate through the REAL
		// `CommandJobManager`, i.e. real `bun test` child processes, twice over.
		testTimeout: 300_000,
		hookTimeout: 120_000,
		// One phase per process: the driver owns process separation, and two
		// concurrent writers on the same durable sidecar would contend on the
		// single-writer lock.
		fileParallelism: false,
	},
})
