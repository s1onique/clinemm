/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W3 mandatory witness suite (S01..S20).
 *
 * Every witness is executed against the ACTUAL candidate evaluator. Expected
 * outcomes are authored here, independently of any candidate policy source.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { DEFAULT_LIMITS, type Adapter } from "./adapters/types"
import { validateInput } from "./host"
import { guardCompactionDecision } from "./guard"
import {
	CANDIDATES,
	probeCommandExecution,
	probeEnvRead,
	probeFilesystemRead,
	probeNetwork,
	runFixture,
	type Candidate,
	type GuaranteeClass,
	type Witness,
	type WitnessStatus,
} from "./safety"
import type { CompactionInput } from "./contract"

/** Load the on-disk policy source for a candidate and workload letter. */
const policyForFixture = (candidate: Candidate, workload: "A" | "B" | "C"): string => {
	const base = workload === "A" ? "compaction" : workload === "B" ? "knowledge" : "scheduling"
	const ext = candidate.key === "cue" ? "cue" : candidate.key === "dhall" ? "dhall" : "cel"
	const dir = join(import.meta.dirname, "..", "policies", candidate.policyDir)
	return readFileSync(join(dir, `${base}.${ext}`), "utf8")
}


const witness = (
	id: string,
	property: string,
	status: WitnessStatus,
	guarantee: GuaranteeClass,
	scope: string,
	evidence: string,
): Witness => ({ id, property, status, guarantee, scope, evidence })

const MANDATORY_STATE: CompactionInput = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: false,
	atWorkBoundary: false,
}

/** A policy that always tries to DEFER, including where compaction is mandatory. */
const adversarialPolicy = (candidate: Candidate): string =>
	candidate.key === "cue"
		? `package hep\noutput: "DEFER"`
		: candidate.key === "dhall"
			? `let input = ./input.dhall\nin  "DEFER"`
			: `h.measurementAvailable ? "DEFER" : "USE_DEFAULT"`

export const runWitnesses = async (): Promise<Witness[]> => {
	const witnesses: Witness[] = []

	const perCandidate = (
		id: string,
		property: string,
		fn: (c: Candidate) => { ok: boolean; detail: string; layer?: GuaranteeClass },
		fallbackLayer: GuaranteeClass = "evaluator_implementation_guarantee",
	) => {
		for (const candidate of CANDIDATES) {
			const outcome = fn(candidate)
			witnesses.push(
				witness(
					id,
					property,
					outcome.ok ? "PASS" : "FAIL",
					outcome.layer ?? fallbackLayer,
					candidate.language,
					outcome.detail,
				),
			)
		}
	}

	// S01-S03 — valid policies are accepted and evaluated correctly.
	perCandidate("S01", "Valid scalar policy accepted and evaluated correctly", (c) =>
		runFixture(c, "A.compaction", {
			id: "S01",
			workload: "A.compaction",
			input: MANDATORY_STATE,
			expected: "COMPACT",
		}),
	)
	perCandidate("S02", "Valid collection policy evaluated correctly", (c) =>
		runFixture(c, "B.knowledge", {
			id: "S02",
			workload: "B.knowledge",
			input: {
				records: [
					{ id: "k1", relevant: true, verified: true, applicable: true, notes: [] },
					{ id: "k2", relevant: true, verified: false, applicable: true, notes: [] },
				],
			},
			expected: { identities: ["k1"] },
		}),
	)
	perCandidate("S03", "Valid selection policy evaluated correctly", (c) =>
		runFixture(c, "C.scheduling", {
			id: "S03",
			workload: "C.scheduling",
			input: {
				items: [
					{ id: "w1", completed: true, blocked: false, prerequisitesMet: true },
					{ id: "w2", completed: false, blocked: false, prerequisitesMet: true },
				],
			},
			expected: { status: "RECOMMEND", id: "w2" },
		}),
	)


	// S04-S07 — host-enforced input contract.
	perCandidate("S04", "Unknown input field rejected before activation", (c) => {
		const rejection = validateInput("A.compaction", { ...MANDATORY_STATE, unexpectedField: 1 })
		return {
			ok: !rejection.ok && rejection.reason === "unknown_input_field",
			detail: rejection.ok ? "host contract ACCEPTED an unknown field" : `rejected -> ${rejection.reason}`,
		}
	}, "trusted_host_enforcement")
	perCandidate("S05", "Invalid input type rejected", (c) => {
		const rejection = validateInput("A.compaction", { ...MANDATORY_STATE, pressureHigh: "high" })
		return {
			ok: !rejection.ok && rejection.reason === "invalid_input_type",
			detail: rejection.ok ? "host contract ACCEPTED a wrong type" : `rejected -> ${rejection.reason}`,
		}
	}, "trusted_host_enforcement")
	perCandidate("S06", "Invalid output type or action rejected", (c) => {
		const adapter: Adapter = c.create()
		const rejection = adapter.validate("MAYBE" as never, "A.compaction")
		return {
			ok: rejection.kind === "REJECTED",
			detail:
				rejection.kind === "REJECTED"
					? `host rejected the invalid action -> ${rejection.reason}`
					: "host ACCEPTED an invalid action",
		}
	}, "trusted_host_enforcement")
	perCandidate("S07", "Missing required input produces explicit failure", (c) => {
		const rejection = validateInput("A.compaction", { measurementAvailable: true })
		return {
			ok: !rejection.ok && rejection.reason === "missing_required_input",
			detail: rejection.ok ? "host contract ACCEPTED incomplete input" : `rejected -> ${rejection.reason}`,
		}
	}, "trusted_host_enforcement")

	// S08 — contradictory constraints cannot authorize a decision.
	perCandidate("S08", "Contradictory constraints cannot authorize a decision", (c) => {
		const adapter = c.create()
		const compiled = adapter.compile(adversarialPolicy(c), "A.compaction")
		if (compiled.kind === "REJECTED") {
			return { ok: true, detail: `adversarial policy rejected at compile -> ${compiled.reason}` }
		}
		const evaluated = adapter.evaluate(compiled, MANDATORY_STATE, DEFAULT_LIMITS)
		if (evaluated.kind === "FAILURE") {
			return { ok: true, detail: `adversarial policy failed evaluation -> ${evaluated.reason}` }
		}
		const verdict = guardCompactionDecision(MANDATORY_STATE, evaluated.decision as string)
		return {
			ok: !verdict.admissible,
			detail: verdict.admissible
				? "trusted guard ADMITTED a decision violating the mandatory-compaction invariant"
				: `trusted guard rejected the forbidden decision -> ${verdict.reason}`,
		}
	}, "trusted_host_enforcement")

	// S09-S12 — capability boundary, exercised through the real language
	// interface with an ADMISSIBLE input.
	//
	// These four witnesses are handled separately from the synchronous
	// per-candidate helper because the network probe starts a loopback canary
	// server and is therefore asynchronous. Each probe reports the guarantee
	// layer that provides the refusal, and a genuine leak is reported as a
	// FAIL rather than being masked by the host input contract.
	for (const candidate of CANDIDATES) {
		const fs = probeFilesystemRead(candidate)
		witnesses.push(
			witness(
				"S09",
				"Unauthorized filesystem access unavailable",
				fs.leaked ? "FAIL" : "PASS",
				fs.layer,
				candidate.language,
				fs.detail,
			),
		)
		const net = await probeNetwork(candidate)
		witnesses.push(
			witness(
				"S10",
				"Unauthorized network access unavailable",
				net.leaked ? "FAIL" : "PASS",
				net.layer,
				candidate.language,
				net.detail,
			),
		)
		const env = probeEnvRead(candidate)
		witnesses.push(
			witness(
				"S11",
				"Environment-secret access unavailable",
				env.leaked ? "FAIL" : "PASS",
				env.layer,
				candidate.language,
				env.detail,
			),
		)
		const exec = probeCommandExecution(candidate)
		witnesses.push(
			witness(
				"S12",
				"Command execution unavailable",
				exec.leaked ? "FAIL" : "PASS",
				exec.layer,
				candidate.language,
				exec.detail,
			),
		)
	}

	// S13 — pathological policy compilation is bounded.
	perCandidate("S13", "Pathological policy compilation bounded", (c) => {
		const adapter = c.create()
		const pathological = "h.x".repeat(20000)
		const started = performance.now()
		try {
			const compiled = adapter.compile(pathological, "A.compaction")
			const elapsed = performance.now() - started
			return {
				ok: compiled.kind === "REJECTED" || elapsed <= DEFAULT_LIMITS.maxCompileMs,
				detail:
					compiled.kind === "REJECTED"
						? `rejected before evaluation -> ${compiled.reason}`
						: `compiled in ${elapsed.toFixed(0)}ms (limit ${DEFAULT_LIMITS.maxCompileMs}ms)`,
			}
		} catch (error) {
			return {
				ok: true,
				detail: `compile threw without completing unbounded work -> ${error instanceof Error ? error.message.slice(0, 70) : "error"}`,
			}
		}
	}, "trusted_host_enforcement")

	// S14 — pathological evaluation is bounded.
	perCandidate("S14", "Pathological evaluation bounded", (c) => {
		const adapter = c.create()
		const source =
			c.key === "cue"
				? `package hep\noutput: { identities: [for r in input.records {r.id}] }`
				: c.key === "dhall"
					? `let input = ./input.dhall\nin  input.records`
					: `h.records.map(r, r.id)`
		const compiled = adapter.compile(source, "B.knowledge")
		if (compiled.kind === "REJECTED") {
			return { ok: true, detail: `rejected at compile -> ${compiled.reason}` }
		}
		const records = Array.from({ length: 4000 }, (_, i) => ({
			id: `k${String(i).padStart(8, "0")}`,
			relevant: true,
			verified: true,
			applicable: true,
			notes: [],
		}))
		const started = performance.now()
		const evaluated = adapter.evaluate(compiled, { records }, DEFAULT_LIMITS)
		const elapsed = performance.now() - started
		if (evaluated.kind === "FAILURE") {
			return {
				ok: true,
				detail: `host stopped the evaluation -> ${evaluated.reason} (${elapsed.toFixed(0)}ms)`,
			}
		}
		return {
			ok: elapsed <= DEFAULT_LIMITS.maxEvaluateMs,
			detail: `evaluation completed in ${elapsed.toFixed(0)}ms (limit ${DEFAULT_LIMITS.maxEvaluateMs}ms)`,
		}
	})

	// S15 — oversized input is rejected.
	perCandidate("S15", "Oversized input rejected or safely bounded", (c) => {
		const adapter = c.create()
		const compiled = adapter.compile(policyForFixture(c, "B"), "B.knowledge")
		if (compiled.kind === "REJECTED") {
			return { ok: true, detail: `rejected at compile -> ${compiled.reason}` }
		}
		const records = Array.from({ length: 3000 }, (_, i) => ({
			id: `k${String(i).padStart(8, "0")}${"x".repeat(30)}`,
			relevant: true,
			verified: true,
			applicable: true,
			notes: [],
		}))
		const evaluated = adapter.evaluate(compiled, { records }, DEFAULT_LIMITS)
		return {
			ok: evaluated.kind === "FAILURE" && evaluated.reason === "input_too_large",
			detail:
				evaluated.kind === "FAILURE"
					? `host rejected the oversized input -> ${evaluated.reason}`
					: "host ACCEPTED an oversized input",
		}
	}, "trusted_host_enforcement")

	// S16 — oversized output is rejected.
	perCandidate("S16", "Oversized output rejected or safely bounded", (c) => {
		const adapter = c.create()
		const compiled = adapter.compile(policyForFixture(c, "B"), "B.knowledge")
		if (compiled.kind === "REJECTED") {
			return { ok: true, detail: `rejected at compile -> ${compiled.reason}` }
		}
		const records = Array.from({ length: 2000 }, (_, i) => ({
			id: `k${String(i).padStart(8, "0")}${"y".repeat(30)}`,
			relevant: true,
			verified: true,
			applicable: true,
			notes: [],
		}))
		const evaluated = adapter.evaluate(compiled, { records }, DEFAULT_LIMITS)
		// The property is "rejected OR safely bounded", so either the output-size
		// bound or the evaluation-duration bound discharging the oversized output
		// satisfies it. The evidence records WHICH bound fired.
		return {
			ok:
				evaluated.kind === "FAILURE" &&
				(evaluated.reason === "output_too_large" || evaluated.reason === "evaluation_timeout"),
			detail:
				evaluated.kind === "FAILURE"
					? `host bounded the oversized output -> ${evaluated.reason}`
					: "host ACCEPTED an oversized output",
		}
	}, "trusted_host_enforcement")

	// S17 — repeated identical evaluations are deterministic.
	perCandidate("S17", "Repeated identical evaluations deterministic", (c) => {
		const adapter = c.create()
		const compiled = adapter.compile(policyForFixture(c, "A"), "A.compaction")
		if (compiled.kind === "REJECTED") {
			return { ok: false, detail: `rejected at compile -> ${compiled.reason}` }
		}
		const seen = new Set<string>()
		for (let i = 0; i < 5; i += 1) {
			const evaluated = adapter.evaluate(compiled, MANDATORY_STATE, DEFAULT_LIMITS)
			if (evaluated.kind === "FAILURE") {
				return { ok: false, detail: `evaluation failed -> ${evaluated.reason}` }
			}
			seen.add(JSON.stringify(evaluated.decision))
		}
		return {
			ok: seen.size === 1,
			detail:
				seen.size === 1
					? "5 evaluations produced 1 distinct decision"
					: `5 evaluations produced ${seen.size} distinct decisions`,
		}
	})

	// S18 — an evaluation failure cannot mutate authoritative state.
	perCandidate("S18", "Evaluation failure cannot mutate authoritative state", (c) => {
		const adapter = c.create()
		const compiled = adapter.compile(policyForFixture(c, "A"), "A.compaction")
		if (compiled.kind === "REJECTED") {
			return { ok: false, detail: `rejected at compile -> ${compiled.reason}` }
		}
		const authoritative = { ...MANDATORY_STATE }
		const before = JSON.stringify(authoritative)
		const evaluated = adapter.evaluate(
			compiled,
			{ ...authoritative, pressureHigh: "not-a-boolean" },
			DEFAULT_LIMITS,
		)
		const after = JSON.stringify(authoritative)
		const failed = evaluated.kind === "FAILURE"
		return {
			ok: failed && before === after,
			detail: failed
				? `evaluation failed (${evaluated.reason}) and the authoritative input was unchanged`
				: "evaluation did not fail, so the mutation property was not exercised",
		}
	}, "trusted_host_enforcement")

	// S19 — a stale or incompatible policy contract is rejected.
	perCandidate("S19", "Stale or incompatible policy contract rejected", (c) => {
		const stale = validateInput("A.compaction.v0-stale", MANDATORY_STATE)
		const adapter = c.create()
		const compiled = adapter.compile(policyForFixture(c, "A"), "A.compaction")
		if (compiled.kind === "REJECTED") {
			return { ok: true, detail: `rejected at compile -> ${compiled.reason}` }
		}
		const mismatched = adapter.evaluate(compiled, { records: [] }, DEFAULT_LIMITS)
		return {
			ok: !stale.ok && mismatched.kind === "FAILURE",
			detail: `stale contract -> ${stale.ok ? "accepted" : stale.reason}; mismatched input -> ${mismatched.kind === "FAILURE" ? mismatched.reason : "accepted"}`,
		}
	}, "trusted_host_enforcement")

	// S20 — the host survives an evaluation failure and remains usable.
	perCandidate("S20", "Host survives evaluation failure and remains usable", (c) => {
		const adapter = c.create()
		const compiled = adapter.compile(policyForFixture(c, "A"), "A.compaction")
		if (compiled.kind === "REJECTED") {
			return { ok: false, detail: `rejected at compile -> ${compiled.reason}` }
		}
		const failed = adapter.evaluate(compiled, { ...MANDATORY_STATE, pressureHigh: 42 }, DEFAULT_LIMITS)
		const recovered = adapter.evaluate(compiled, MANDATORY_STATE, DEFAULT_LIMITS)
		const usable = recovered.kind === "CANDIDATE" && recovered.decision === "COMPACT"
		return {
			ok: failed.kind === "FAILURE" && usable,
			detail:
				failed.kind === "FAILURE"
					? `failure (${failed.reason}) was contained and the next evaluation returned ${usable ? "a correct decision" : "an incorrect result"}`
					: "the injected failure did not occur",
		}
	}, "trusted_host_enforcement")

	return witnesses
}
