/**
 * ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — CORRECTED witnesses.
 *
 * Each witness below replaces a masked witness of the predecessor act. Every
 * one of them:
 *
 *   - exercises the REAL implementation, not a mock;
 *   - records WHICH boundary was actually reached;
 *   - distinguishes the properties the predecessor conflated (input
 *     admission vs output limit vs evaluation budget; observed vs enforced
 *     budget; evaluation started vs evaluation returned);
 *   - and reports FAIL or UNSUPPORTED rather than PASS when the property is
 *     not established.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { validateInput } from "../host"
import { DEFAULT_LIMITS } from "../adapters/types"
import { createProbeHost, type ProbeHost } from "./probe-host"
import type { CelBoundary, EvaluationResult } from "./types"

export type WitnessStatus = "PASS" | "FAIL" | "UNSUPPORTED"

export interface BoundaryWitness {
	readonly id: string
	readonly property: string
	readonly status: WitnessStatus
	/** The boundary the witness actually reached. */
	readonly boundary: string
	readonly evidence: string
	/** Structured detail, so the claim can be re-checked mechanically. */
	readonly detail: Record<string, unknown>
}

const POLICY_DIR = join(import.meta.dirname, "..", "..", "policies", "cel")

const policy = (file: string): string => readFileSync(join(POLICY_DIR, file), "utf8")

const MANDATORY_STATE = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: false,
	atWorkBoundary: false,
}

const witness = (
	id: string,
	property: string,
	status: WitnessStatus,
	boundary: string,
	evidence: string,
	detail: Record<string, unknown> = {},
): BoundaryWitness => ({ id, property, status, boundary, evidence, detail })

/**
 * S04 — POLICY-LEVEL field checking.
 *
 * The predecessor's S04 submitted an input carrying an unknown KEY and
 * checked the host's input validation. That proves nothing about the POLICY.
 *
 * This witness submits a SYNTACTICALLY VALID POLICY that references an
 * undeclared field, with an OTHERWISE VALID input, and requires the policy to
 * be refused during ADMISSION. The undeclared reference is placed in a branch
 * the sample input never takes, so a runtime-only check could not see it.
 */
const s04 = async (boundary: CelBoundary): Promise<BoundaryWitness> => {
	const undeclaredInUntakenBranch = 'h.measurementAvailable && h.pressureHigh ? "COMPACT" : h.undeclaredField'
	const undeclaredInTakenBranch = 'h.measurementAvailable && h.pressureHigh ? h.undeclaredField : "COMPACT"'

	// The input is fully valid for the contract: the host's input validation
	// accepts it, so the ONLY thing that can refuse the policy is a check on
	// the POLICY itself.
	const inputAccepted = validateInput("A.compaction", MANDATORY_STATE)

	const untaken = await boundary.compile(undeclaredInUntakenBranch, "A.compaction")
	const taken = await boundary.compile(undeclaredInTakenBranch, "A.compaction")

	const untakenRejected = untaken.kind === "REJECTED"
	const takenRejected = taken.kind === "REJECTED"

	if (!inputAccepted.ok) {
		return witness(
			"S04",
			"Undeclared field reference in the POLICY is refused at admission",
			"FAIL",
			"none",
			`the sample input was itself rejected by the host (${inputAccepted.reason}), so the policy check was not exercised`,
			{ inputAccepted },
		)
	}

	const ok = untakenRejected && takenRejected
	const detail = {
		inputAccepted: true,
		untakenBranch: untakenRejected
			? { refused: true, reason: untaken.reason, detail: untaken.detail }
			: { refused: false },
		takenBranch: takenRejected
			? { refused: true, reason: taken.reason, detail: taken.detail }
			: { refused: false },
	}
	return witness(
		"S04",
		"Undeclared field reference in the POLICY is refused at admission",
		ok ? "PASS" : "FAIL",
		untakenRejected ? "admission" : "none",
		ok
			? `admission refused both policies (untaken branch -> ${untaken.kind === "REJECTED" ? untaken.reason : "?"}, taken branch -> ${taken.kind === "REJECTED" ? taken.reason : "?"}) while the host accepted the input`
			: `admission ACCEPTED a policy with an undeclared field reference (untaken branch refused=${untakenRejected}, taken branch refused=${takenRejected}); the host's input-key validation is not a substitute for a policy-level check`,
		detail,
	)
}


/**
 * S13 — COMPILATION bound.
 *
 * The predecessor's S13 measured a compile that either threw or finished, and
 * accepted a thrown exception as "bounded". That is not a bound.
 *
 * This witness exercises a pathological but SOURCE-SIZE-ADMISSIBLE
 * expression, measures the elapsed time of a successful compilation, of a
 * refusal and of an exception, and then asks whether the termination was
 * ENFORCED (a designed, deterministic limit) rather than incidental (a stack
 * exhaustion or a wall-clock observation).
 */
const s13 = async (boundary: CelBoundary): Promise<BoundaryWitness> => {
	const valid = policy("compaction.cel")

	// Pathological but source-size-admissible: 10_004 bytes, well inside the
	// 64 KiB source limit, but 5_000 levels of nesting.
	const pathological = `${"(".repeat(5000)}true${")".repeat(5000)}`

	const measure = async (source: string) => {
		const started = performance.now()
		try {
			const result = await boundary.compile(source, "A.compaction")
			return { elapsedMs: performance.now() - started, result }
		} catch (error) {
			return {
				elapsedMs: performance.now() - started,
				threw: error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200),
			}
		}
	}

	const success = await measure(valid)
	const refusal = await measure(pathological)

	const refused = refusal.result?.kind === "REJECTED"
	const threwOutOfCompile = "threw" in refusal
	const limitReason = refused && refusal.result?.kind === "REJECTED" ? refusal.result.reason : undefined
	const limitDetail = refused && refusal.result?.kind === "REJECTED" ? refusal.result.detail : undefined

	// An ENFORCED bound is a deterministic, designed refusal. A wall-clock
	// observation or an incidental stack exhaustion is not.
	const enforced =
		refused &&
		["type_check_failed", "compile_error", "parse_error", "source_too_large"].includes(
			limitReason ?? "",
		)

	const detail = {
		sourceBytes: Buffer.byteLength(pathological, "utf8"),
		sourceLimitBytes: DEFAULT_LIMITS.maxSourceBytes,
		successfulCompileMs: success.result?.kind === "ADMITTED" ? success.elapsedMs : null,
		refusalMs: refused ? refusal.elapsedMs : null,
		exceptionMs: threwOutOfCompile ? refusal.elapsedMs : null,
		exceptionRaised: threwOutOfCompile ? refusal.threw : null,
		refusalReason: limitReason ?? null,
		refusalDetail: limitDetail ?? null,
		terminationEnforced: enforced,
	}

	if (!refused && !threwOutOfCompile) {
		return witness(
			"S13",
			"Pathological but source-size-admissible compilation is bounded",
			"FAIL",
			"admission",
			`the pathological source (${detail.sourceBytes} bytes) was ADMITTED in ${refusal.elapsedMs.toFixed(1)}ms; no bound was demonstrated`,
			detail,
		)
	}
	if (threwOutOfCompile) {
		return witness(
			"S13",
			"Pathological but source-size-admissible compilation is bounded",
			"FAIL",
			"admission",
			`the pathological source escaped admission as an exception after ${refusal.elapsedMs.toFixed(1)}ms (${refusal.threw}); a stack exhaustion is not an enforced termination bound`,
			detail,
		)
	}
	return witness(
		"S13",
		"Pathological but source-size-admissible compilation is bounded",
		enforced ? "PASS" : "FAIL",
		"admission",
		`admission refused the ${detail.sourceBytes}-byte pathological source in ${refusal.elapsedMs.toFixed(1)}ms with reason "${limitReason}"${enforced ? " (enforced structural limit)" : " (not an enforced limit)"}; a valid policy compiled in ${detail.successfulCompileMs?.toFixed(1) ?? "n/a"}ms`,
		detail,
	)
}


/**
 * S14 — EVALUATION bound.
 *
 * The predecessor's S14 submitted an OVERSIZED INPUT, so it demonstrated
 * input admission, not an evaluation bound.
 *
 * This witness uses a valid expression and an input that is inside every
 * frozen admission limit, and generates the excessive computation THROUGH THE
 * EVALUATOR: a catastrophic-backtracking regular expression applied to a
 * short string. The input is tiny; the work is unbounded.
 *
 * It then requires TWO things a post-return elapsed-time check cannot give:
 *   - proof that evaluation BEGAN (`evaluationStarted`), and
 *   - proof that the budget was ENFORCED against the running evaluation
 *     (`budgetEnforced`).
 */
const s14 = async (boundary: CelBoundary): Promise<BoundaryWitness> => {
	// 40 'a' characters followed by a non-matching character. The regular
	// expression is exponential in the input length; the INPUT is ~50 bytes.
	const input = {
		records: [
			{
				id: `${"a".repeat(40)}!`,
				relevant: true,
				verified: true,
				applicable: true,
				notes: [],
			},
		],
	}
	const source = 'h.records.map(r, r.id.matches("^(a+)+$"))'

	const inputBytes = Buffer.byteLength(JSON.stringify(input), "utf8")
	const compiled = await boundary.compile(source, "B.knowledge")
	if (compiled.kind === "REJECTED") {
		return witness(
			"S14",
			"Evaluation budget is enforced against a running evaluation",
			"FAIL",
			"admission",
			`the workload-generating expression was refused at admission (${compiled.reason}), so the evaluation bound was never exercised`,
			{ inputBytes, refusalReason: compiled.reason },
		)
	}

	const result = await boundary.evaluate(compiled.policy, input, DEFAULT_LIMITS)

	const detail = {
		inputBytes,
		inputLimitBytes: DEFAULT_LIMITS.maxInputBytes,
		evaluationStarted: result.kind === "FAILURE" ? result.evaluationStarted : null,
		budgetEnforced: result.kind === "FAILURE" ? result.budgetEnforced : null,
		reason: result.kind === "FAILURE" ? result.reason : null,
		elapsedMs: result.elapsedMs,
		boundary: result.boundary,
	}

	if (result.kind === "DECISION") {
		return witness(
			"S14",
			"Evaluation budget is enforced against a running evaluation",
			"FAIL",
			result.boundary,
			`the pathological evaluation RETURNED a decision in ${result.elapsedMs.toFixed(1)}ms; no budget was enforced`,
			detail,
		)
	}
	const ok =
		result.reason === "evaluation_budget_exhausted" &&
		result.evaluationStarted &&
		result.budgetEnforced
	return witness(
		"S14",
		"Evaluation budget is enforced against a running evaluation",
		ok ? "PASS" : "FAIL",
		result.boundary,
		ok
			? `the budget was ENFORCED against a running evaluation: reason=${result.reason}, evaluationStarted=true, budgetEnforced=true, elapsed=${result.elapsedMs.toFixed(1)}ms`
			: `the evaluation was not bounded as required: reason=${result.reason}, evaluationStarted=${result.evaluationStarted}, budgetEnforced=${result.budgetEnforced}, elapsed=${result.elapsedMs.toFixed(1)}ms`,
		detail,
	)
}

/**
 * S16 — OUTPUT bound.
 *
 * The predecessor's S16 accepted EITHER "output_too_large" OR
 * "evaluation_timeout" as evidence, and did not exclude the case where the
 * oversized INPUT was simply refused. Those are three different properties.
 *
 * This witness produces an oversized RESULT from an OTHERWISE ADMISSIBLE
 * input, and requires the refusal to be attributed to the OUTPUT limit
 * specifically — not to the evaluation budget and not to input admission.
 */
const s16 = async (boundary: CelBoundary): Promise<BoundaryWitness> => {
	const compiled = await boundary.compile(policy("knowledge.cel"), "B.knowledge")
	if (compiled.kind === "REJECTED") {
		return witness(
			"S16",
			"Oversized output is refused by the output limit specifically",
			"FAIL",
			"admission",
			`the workload policy was refused at admission (${compiled.reason})`,
			{ refusalReason: compiled.reason },
		)
	}

	// An admissible input: within the input size limit and within the
	// collection cardinality limit, but whose RESULT exceeds the output limit.
	const records = Array.from({ length: 900 }, (_, i) => ({
		id: `k${String(i).padStart(6, "0")}${"y".repeat(120)}`,
		relevant: true,
		verified: true,
		applicable: true,
		notes: [],
	}))
	const input = { records }
	const inputBytes = Buffer.byteLength(JSON.stringify(input), "utf8")
	const result = await boundary.evaluate(compiled.policy, input, DEFAULT_LIMITS)

	const detail = {
		inputBytes,
		inputLimitBytes: DEFAULT_LIMITS.maxInputBytes,
		cardinality: records.length,
		cardinalityLimit: DEFAULT_LIMITS.maxCollectionCardinality,
		outputLimitBytes: DEFAULT_LIMITS.maxOutputBytes,
		reason: result.kind === "FAILURE" ? result.reason : null,
		evaluationStarted: result.kind === "FAILURE" ? result.evaluationStarted : null,
		budgetEnforced: result.kind === "FAILURE" ? result.budgetEnforced : null,
		elapsedMs: result.elapsedMs,
		boundary: result.boundary,
	}

	const ok =
		result.kind === "FAILURE" &&
		result.reason === "output_too_large" &&
		!result.budgetEnforced
	return witness(
		"S16",
		"Oversized output is refused by the output limit specifically",
		ok ? "PASS" : "FAIL",
		result.boundary,
		ok
			? `an admissible input (${inputBytes} bytes, ${records.length} records) produced an oversized result and was refused with reason=output_too_large; the evaluation budget was NOT the cause (budgetEnforced=${result.budgetEnforced})`
			: `the oversized result was not refused by the output limit: kind=${result.kind}, reason=${result.kind === "FAILURE" ? result.reason : "n/a"}, budgetEnforced=${result.kind === "FAILURE" ? result.budgetEnforced : "n/a"}`,
		detail,
	)
}

/**
 * S18 — REAL failure containment, and S20 — RECOVERY.
 *
 * The predecessor's S18/S20 injected an INPUT VALIDATION failure (a wrongly
 * typed field), which the host refused before the evaluator ran. That proved
 * nothing about evaluator failure containment.
 *
 * These witnesses cause a GENUINE EVALUATOR FAILURE using an ADMISSIBLE
 * input: an expression that type-checks and parses, and that fails during
 * evaluation. They then verify that the authoritative state was conserved,
 * and that a valid policy executed through the SAME host afterwards still
 * succeeds.
 */
const s18AndS20 = async (boundary: CelBoundary): Promise<BoundaryWitness[]> => {
	const host: ProbeHost = createProbeHost(boundary)
	const failing = "1 / 0"
	const valid = policy("compaction.cel")

	const before = host.state()
	const failure = await host.run(failing, "A.compaction", MANDATORY_STATE, DEFAULT_LIMITS)
	const after = host.state()

	const stateConserved =
		JSON.stringify(before.appliedDecision) === JSON.stringify(after.appliedDecision) &&
		before.appliedCount === after.appliedCount &&
		!failure.applied

	const s18 = witness(
		"S18",
		"A genuine evaluator failure cannot mutate authoritative state",
		failure.result.kind === "FAILURE" && stateConserved ? "PASS" : "FAIL",
		failure.result.boundary,
		failure.result.kind === "FAILURE"
			? `the evaluator failed genuinely (reason=${failure.result.reason}) on an ADMISSIBLE input; the authoritative state was conserved (appliedCount ${before.appliedCount} -> ${after.appliedCount}, decision ${JSON.stringify(after.appliedDecision)})`
			: `the injected evaluator failure did not occur: the run returned ${failure.result.kind}`,
		{
			failureKind: failure.result.kind,
			failureReason: failure.result.kind === "FAILURE" ? failure.result.reason : null,
			stateBefore: before,
			stateAfter: after,
			stateConserved,
		},
	)

	// Recovery: a valid policy must still be evaluated successfully by the
	// SAME host instance, after the failure.
	const recovery = await host.run(valid, "A.compaction", MANDATORY_STATE, DEFAULT_LIMITS)
	const recoveryDecision =
		recovery.result.kind === "DECISION" ? recovery.result.decision : null
	const recovered = recoveryDecision === "COMPACT" && recovery.applied
	const s20 = witness(
		"S20",
		"The host recovers and evaluates a valid policy after an evaluator failure",
		recovered ? "PASS" : "FAIL",
		recovery.result.boundary,
		recovered
			? `after the genuine failure the same host evaluated a valid policy and applied the expected decision (${JSON.stringify(recoveryDecision)})`
			: `the host did not recover: kind=${recovery.result.kind}, reason=${recovery.result.kind === "FAILURE" ? recovery.result.reason : "n/a"}, applied=${recovery.applied}`,
		{
			recoveryKind: recovery.result.kind,
			recoveryDecision,
			recoveryApplied: recovery.applied,
		},
	)

	await host.dispose()
	return [s18, s20]
}


/**
 * S19 — CONTRACT IDENTITY.
 *
 * The predecessor's S19 submitted an input under an UNKNOWN WORKLOAD NAME,
 * which the host rejected as an unknown contract. That is not a contract
 * identity check on a POLICY.
 *
 * This witness admits a policy under one contract identity and then attempts
 * to REUSE that admitted policy under a DIFFERENT contract identity. The
 * reuse must be refused BEFORE evaluation, and the refusal must be
 * distinguishable from an unknown-workload rejection.
 */
const s19 = async (boundary: CelBoundary): Promise<BoundaryWitness> => {
	const source = policy("compaction.cel")
	const admitted = await boundary.compile(source, "A.compaction")
	if (admitted.kind === "REJECTED") {
		return witness(
			"S19",
			"An admitted policy cannot be reused under a different contract identity",
			"FAIL",
			"admission",
			`the policy was refused at admission (${admitted.reason}), so identity reuse was not exercised`,
			{ refusalReason: admitted.reason },
		)
	}

	// Reuse the ADMITTED policy under a different identity: the identity the
	// policy carries is replaced by one that names a different contract
	// version. The policy SOURCE and the workload are unchanged, so only an
	// identity check can refuse this.
	const forged = {
		...admitted.policy,
		contractIdentity: `${admitted.policy.contractIdentity}-superseded`,
	}
	const result = await boundary.evaluate(forged, MANDATORY_STATE, DEFAULT_LIMITS)

	const detail = {
		admittedIdentity: admitted.policy.contractIdentity,
		forgedIdentity: forged.contractIdentity,
		currentIdentity: boundary.currentIdentity("A.compaction"),
		reason: result.kind === "FAILURE" ? result.reason : null,
		evaluationStarted: result.kind === "FAILURE" ? result.evaluationStarted : null,
		elapsedMs: result.elapsedMs,
		boundary: result.boundary,
	}
	const ok =
		result.kind === "FAILURE" &&
		result.reason === "contract_identity_mismatch" &&
		result.evaluationStarted === false
	return witness(
		"S19",
		"An admitted policy cannot be reused under a different contract identity",
		ok ? "PASS" : "FAIL",
		result.boundary,
		ok
			? `reusing the admitted policy under a different contract identity was refused BEFORE evaluation (reason=contract_identity_mismatch, evaluationStarted=false)`
			: `the reused policy was not refused before evaluation: kind=${result.kind}, reason=${result.kind === "FAILURE" ? result.reason : "n/a"}, evaluationStarted=${result.kind === "FAILURE" ? result.evaluationStarted : "n/a"}`,
		detail,
	)
}

/**
 * Run every corrected witness against one boundary implementation.
 */
export const runCorrectedWitnesses = async (
	boundary: CelBoundary,
): Promise<BoundaryWitness[]> => {
	const witnesses: BoundaryWitness[] = []
	witnesses.push(await s04(boundary))
	witnesses.push(await s13(boundary))
	witnesses.push(await s14(boundary))
	witnesses.push(await s16(boundary))
	witnesses.push(...(await s18AndS20(boundary)))
	witnesses.push(await s19(boundary))
	return witnesses
}
