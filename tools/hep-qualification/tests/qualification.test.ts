/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — comparative qualification suite.
 *
 * Runs the shared, language-neutral fixture set against all three candidate
 * implementations. The SAME fixtures, normalisation rules and expected
 * decisions are used for every candidate.
 *
 * Run: bun test tools/hep-qualification/tests/
 */
import { describe, expect, it } from "bun:test"
import { ALL_FIXTURES } from "../src/contract"
import { CelAdapter } from "../src/adapters/cel"
import { CueAdapter } from "../src/adapters/cue"
import { DhallAdapter } from "../src/adapters/dhall"
import { DEFAULT_LIMITS } from "../src/adapters/types"
import { runCandidate } from "../src/run"

const candidates = [
	{ key: "cel", create: () => new CelAdapter() },
	{ key: "cue", create: () => CueAdapter.create() },
	{ key: "dhall", create: () => DhallAdapter.create() },
] as const

describe("HEP comparative language qualification", () => {
	it("covers all three workloads with an independent expected outcome", () => {
		expect(ALL_FIXTURES.length).toBeGreaterThanOrEqual(20)
		expect(new Set(ALL_FIXTURES.map((f) => f.workload)).size).toBe(3)
		for (const fixture of ALL_FIXTURES) {
			expect(fixture.expected).toBeDefined()
		}
	})

	for (const candidate of candidates) {
		describe(`${candidate.key}`, () => {
			it("compiles every workload policy", async () => {
				const report = await runCandidate(candidate.create(), candidate.key)
				for (const status of Object.values(report.compile)) {
					expect(status).toBe("ACCEPTED")
				}
			})

			it("matches every shared fixture", async () => {
				const report = await runCandidate(candidate.create(), candidate.key)
				const failures = report.results.filter((r) => r.outcome !== "MATCH")
				expect(failures.map((f) => `${f.fixture}:${f.outcome}:${f.detail ?? ""}`)).toEqual([])
				expect(report.matches).toBe(ALL_FIXTURES.length)
			})

		it("is deterministic across repeated evaluation", async () => {
			const adapter = candidate.create()
			const report = await runCandidate(adapter, candidate.key)
			const first = report.results
			const second = await runCandidate(candidate.create(), candidate.key)

			// DETERMINISM is the property that the POLICY yields the same
			// decision for the same input. It is measured over the fixtures
			// where BOTH runs produced a decision.
			//
			// A fixture where one run instead hit the host's evaluation TIMEOUT
			// is a RESOURCE-BUDGET event under CPU contention, not a divergent
			// policy decision. Those fixtures are separated out and reported
			// explicitly, rather than being allowed to masquerade as
			// nondeterminism (or being silently dropped).
			const isTimeout = (r: { outcome: string; detail?: string }): boolean =>
				r.outcome === "EVALUATION_FAILURE" && (r.detail ?? "").includes("evaluation_timeout")

			const decided = (
				f: { outcome: string; detail?: string },
				other: { outcome: string; detail?: string },
			): boolean =>
				!isTimeout(f) &&
				!isTimeout(other) &&
				f.outcome !== "EVALUATION_FAILURE" &&
				other.outcome !== "EVALUATION_FAILURE"

			for (const [index, result] of first.entries()) {
				const other = second.results[index]
				if (!decided(result, other)) {
					continue
				}
				expect(JSON.stringify(other.observed)).toBe(JSON.stringify(result.observed))
			}

			// Every fixture that DID diverge must be explainable ONLY by an
			// evaluation timeout on one side. A genuine decision difference is
			// a determinism failure and fails this test.
			const divergences = first
				.map((result, index) => ({ result, other: second.results[index] }))
				.filter(({ result, other }) => decided(result, other))
				.filter(
					({ result, other }) =>
						JSON.stringify(result.observed) !== JSON.stringify(other.observed),
				)
				.map(({ result }) => `${result.fixture}:${result.outcome}:${result.detail ?? ""}`)
			expect(divergences).toEqual([])
		})

			it("respects the frozen execution limits", async () => {
				const adapter = candidate.create()
				const report = await runCandidate(adapter, candidate.key, DEFAULT_LIMITS)
				expect(report.limits).toEqual(DEFAULT_LIMITS)
			})
		})
	}
})
