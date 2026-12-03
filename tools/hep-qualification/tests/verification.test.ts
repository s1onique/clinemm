/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W4 finite-domain verification tests.
 *
 * Exercises the five required discriminators against the real evaluators over
 * the declared finite domain.
 */
import { describe, expect, it } from "bun:test"
import { runFiniteDomainVerification } from "../src/verification-witnesses"
import { ENUMERATE_DOMAIN, EXPECTED_DECISION } from "../src/verification"

/**
 * These tests enumerate the declared finite domain against the REAL
 * evaluators, which spawns roughly 150 evaluator subprocesses (the CLI
 * candidates). Each test therefore takes ~3.5 s in isolation, uncomfortably
 * close to bun's 5000 ms DEFAULT test timeout, so a run that competes for CPU
 * with other suites fails on the harness timeout rather than on an assertion.
 *
 * The timeout is set explicitly and generously. It bounds the HARNESS, not the
 * behaviour under test: the per-evaluation execution bounds are the frozen
 * DEFAULT_LIMITS inside the adapters, and they are asserted separately.
 */
const SUITE_TIMEOUT_MS = 120_000

describe("HEP finite-domain verification", () => {
	it("declares a complete finite domain with an authored expectation per state", () => {
		expect(ENUMERATE_DOMAIN.length).toBe(16)
		const ids = new Set(ENUMERATE_DOMAIN.map((s) => s.id))
		expect(ids.size).toBe(16)
		for (const state of ENUMERATE_DOMAIN) {
			expect(EXPECTED_DECISION[state.id]).toBeDefined()
		}
	})

	it("passes all five required discriminators", async () => {
		const bundle = await runFiniteDomainVerification()
		const failures = bundle.witnesses
			.filter((w) => w.status !== "PASS")
			.map((w) => `${w.id}/${w.language}: ${w.evidence}`)
		expect(failures).toEqual([])
		expect(bundle.witnesses.length).toBeGreaterThanOrEqual(11)
	}, SUITE_TIMEOUT_MS)

	it("rejects an unsafe candidate with a concrete counterexample", async () => {
		const bundle = await runFiniteDomainVerification()
		const unsafe = bundle.reports.filter((r) => r.candidate === "unsafe")
		expect(unsafe.length).toBeGreaterThan(0)
		for (const report of unsafe) {
			expect(report.admitted).toBe(false)
			expect(report.counterexamples.length).toBeGreaterThan(0)
			// The counterexample must name a concrete domain state.
			expect(report.counterexamples[0].stateId).toMatch(/^m=[01],p=[01],e=[01],b=[01]$/)
		}
	}, SUITE_TIMEOUT_MS)

	it("rejects a candidate that passes ordinary fixtures but fails an untested state", async () => {
		const bundle = await runFiniteDomainVerification()
		const nearMiss = bundle.reports.filter((r) => r.candidate === "nearly-safe")
		expect(nearMiss.length).toBeGreaterThan(0)
		const fixtureStates = new Set(bundle.fixtureStates)
		expect(bundle.untestedStateIds.length).toBeGreaterThan(0)
		for (const report of nearMiss) {
			expect(report.admitted).toBe(false)
			const untested = report.counterexamples.filter((c) => !fixtureStates.has(c.stateId))
			expect(untested.length).toBeGreaterThan(0)
		}
	}, SUITE_TIMEOUT_MS)

	it("keeps static validation, exhaustive verification and the runtime guard distinct", async () => {
		const bundle = await runFiniteDomainVerification()
		// Exhaustive verification is a distinct layer from the runtime guard: a
		// counterexample may be an unexpected decision (verification) rather
		// than an invariant violation (guard).
		const kinds = new Set(bundle.reports.flatMap((r) => r.counterexamples.map((c) => c.kind)))
		expect(kinds.size).toBeGreaterThan(0)
		expect(bundle.claim).toBe("EXHAUSTIVELY_VERIFIED_OVER_DECLARED_FINITE_DOMAIN")
	}, SUITE_TIMEOUT_MS)
})
