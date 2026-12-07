/**
 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C4).
 *
 * THE ACTUAL RECORDER AND EXPORT WITNESS.
 *
 * WHAT THIS FILE QUALIFIES
 * -------------------------
 * That an EXPORTED decision actually carries:
 *
 *   1. the REAL refusal classification — the authoritative, source-derived
 *      reason the host predicate reached; and
 *   2. SUFFICIENT IDENTITY CORRELATION to connect that decision to the
 *      responsible INVOCATION and to the escalation it produced.
 *
 * THE INCUMBENT PATHS ARE USED — NOTHING NEW IS INVENTED
 * -------------------------------------------------------
 *   - the RECORDER: `model-behavior-trace-runtime.ts` — the existing
 *     `recordModelBehaviorTrace` producer, the existing `loop_verdict`
 *     event kind and the existing enable bit;
 *   - the EXPORT: `incident-evidence-inventory.ts` — the existing
 *     `collectEvidenceInventory` acquisition boundary, whose
 *     `model_behavior_trace` entry is the archive member
 *     `evidence-model-behavior-trace.jsonl`;
 *   - the PROJECTION: `incident-evidence-mbt-facts.ts` — the existing
 *     privacy-safe projection (`projectMbtRecord`) that every exported
 *     model-behavior-trace record passes through.
 *
 * There is NO new recorder, NO new protocol, NO new persistence mechanism
 * and NO operator switch in this file. It drives the incumbent seams and
 * asserts what the incumbent export actually produces.
 *
 * WHY THE IDENTITY MATTERS
 * -----------------------
 * A record that carries only session/task/run identity and the tool NAME
 * is CHRONOLOGY: it says which task the record belongs to, but not WHICH
 * invocation was adjudicated. Two observations of the same tool in the
 * same run are then indistinguishable, and an exported decision cannot be
 * connected to the invocation that caused it nor to the escalation it
 * produced. The witness therefore asserts the presence of the EXISTING
 * invocation identity (`toolCallId`) on the exported decision, and that it
 * is the SAME identity the responsible tool call carries.
 *
 * WHAT THIS FILE DOES NOT CLAIM
 * -----------------------------
 *   - live operator reproduction (no VSIX, no GUI);
 *   - a repair of any execution behaviour;
 *   - that an incident's ORIGINAL refusal reason is known — the capture
 *     makes it OBSERVABLE, and only an operator run supplies it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import {
	_resetModelBehaviorTrace,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"
import { createAuthorizedBoundedObservationEligibility } from "@/sdk/observation-eligibility"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

/** The session identity the records are stamped with, as the SDK stamps them. */
const SESSION_ID = "session-ldc01-correction01"

/**
 * The session identity that owns the jobs the C2 witnesses consult.
 *
 * It is the caller identity the production predicate is bound to; an
 * absent identity is a distinct source-supported condition and is NOT
 * what these witnesses exercise.
 */
const OWNER_SESSION_ID = "sess-ldc01-correction01-owner"

/**
 * The invocation identity of the responsible call.
 *
 * The SDK's own tool-call identity shape: bounded, no free-form text.
 */
const INVOCATION_ID = "toolcall-ldc01-correction01-1"

/** A second invocation, so the witness can prove the identity DISCRIMINATES. */
const OTHER_INVOCATION_ID = "toolcall-ldc01-correction01-2"

/** The job identity the host recognized. */
const RECOGNIZED_JOB_ID = "cmd_ldc01_correction01"

/**
 * Record ONE loop-adjudication decision through the INCUMBENT recorder.
 *
 * The producer API is the real one, so the record is shaped exactly as
 * production shapes it — including the fact that the SDK stamps the
 * SESSION identity and never a TASK identity.
 */
function recordDecision(options: {
	reason: string
	eligible: boolean
	toolCallId?: string
	jobId?: string
	requestMode?: string
	operationClass?: string
	jobState?: string
	verdict?: string
}): void {
	recordModelBehaviorTrace("loop_verdict", {
		sessionId: SESSION_ID,
		payload: {
			verdict: options.verdict ?? "hard",
			toolName: "command_status",
			hasMessage: false,
			observationEligible: options.eligible,
			observationReason: options.reason,
			...(options.toolCallId ? { toolCallId: options.toolCallId } : {}),
			...(options.jobId ? { observationJobId: options.jobId } : {}),
			...(options.requestMode ? { observationRequestMode: options.requestMode } : {}),
			...(options.operationClass ? { observationOperationClass: options.operationClass } : {}),
			...(options.jobState ? { observationJobState: options.jobState } : {}),
		},
	})
}

/**
 * Read the EXPORTED member's selected records for the subject.
 *
 * This is the incumbent acquisition boundary: the entry it returns is the
 * archive member `evidence-model-behavior-trace.jsonl`, after the shared
 * privacy-safe projection.
 */
function exportedRecords(): Array<Record<string, unknown>> {
	const inventory = collectEvidenceInventory({ taskId: "task-ldc01-correction01", sessionId: SESSION_ID })
	const entry = inventory.entries.find((e) => e.sourceId === "model_behavior_trace")
	// The exported member's records live on the entry's `records` slot: this
	// is the archive member `evidence-model-behavior-trace.jsonl`, already
	// through the shared privacy-safe projection.
	return (entry?.records ?? []) as Array<Record<string, unknown>>
}

/** The exported payload of the Nth exported record. */
function exportedPayload(index: number): Record<string, unknown> {
	const record = exportedRecords()[index]
	return (record?.payload ?? {}) as Record<string, unknown>
}

describe("LDC-01 CORRECTION01-C4-1 — the exported decision carries the refusal classification", () => {
	beforeEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})

	afterEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(false)
	})

	it("exports the AUTHORITATIVE refusal reason of a refused adjudication", () => {
		recordDecision({
			reason: "owner_mismatch",
			eligible: false,
			toolCallId: INVOCATION_ID,
			jobId: RECOGNIZED_JOB_ID,
			requestMode: "single_wait",
			operationClass: "observation",
			jobState: "running",
			verdict: "hard",
		})

		const payload = exportedPayload(0)

		// The ACTUAL refusal classification survives the export boundary.
		expect(payload.observationReason).toBe("owner_mismatch")
		// The boolean half of the decision survives, and keeps its type.
		expect(payload.observationEligible).toBe(false)
		// The request mode and the operation class survive.
		expect(payload.observationRequestMode).toBe("single_wait")
		expect(payload.observationOperationClass).toBe("observation")
		// The lifecycle state survives.
		expect(payload.observationJobState).toBe("running")
	})

	it("exports EVERY distinct refusal reason the host can report", () => {
		const REASONS = [
			"non_observation_operation",
			"invalid_observation_arguments",
			"unknown_or_stale_target",
			"terminal_target",
			"absent_caller_identity",
			"owner_mismatch",
			"deadline_expired",
			"authorized_bounded_observation",
			"authority_predicate_absent",
			"authority_predicate_threw",
			"refusal_reason_unavailable",
		]
		for (const reason of REASONS) {
			recordDecision({ reason, eligible: reason === "authorized_bounded_observation" })
		}

		const exportedReasons = exportedRecords().map((r) => (r.payload as Record<string, unknown>).observationReason)
		// Every reason survives the export: none is dropped or coerced.
		expect(exportedReasons).toEqual(REASONS)
	})

	it("exports a refusal whose cause the authority did not state, without inventing one", () => {
		// A boolean-only authority refuses without saying why. The exported
		// record must report the HONEST reason, never a manufactured
		// specific diagnosis.
		recordDecision({ reason: "refusal_reason_unavailable", eligible: false })
		expect(exportedPayload(0).observationReason).toBe("refusal_reason_unavailable")
	})

	it("preserves the existing verdict vocabulary and the canonical verdict accounting", () => {
		// The incumbent verdict vocabulary is `ok` / `soft` / `hard`. The
		// diagnostic decision rides on the SAME channel and MUST NOT
		// introduce a new verdict token, and MUST NOT change the canonical
		// accounting of the tracker's own verdicts.
		recordDecision({ reason: "unknown_or_stale_target", eligible: false, verdict: "soft" })
		recordDecision({ reason: "unknown_or_stale_target", eligible: false, verdict: "hard" })
		recordDecision({ reason: "unknown_or_stale_target", eligible: false, verdict: "ok" })

		const verdicts = exportedRecords().map((r) => (r.payload as Record<string, unknown>).verdict)
		// Exactly the incumbent vocabulary, unchanged.
		expect(verdicts).toEqual(["soft", "hard", "ok"])
		// The diagnostic decision is carried ALONGSIDE the verdict, never
		// as a replacement for it.
		for (const record of exportedRecords()) {
			const payload = record.payload as Record<string, unknown>
			expect(payload.observationReason).toBe("unknown_or_stale_target")
			expect(payload.verdict).toBeDefined()
		}
	})
})

describe("LDC-01 CORRECTION01-C4-2 — the exported decision correlates to the responsible invocation", () => {
	beforeEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})

	afterEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(false)
	})

	it("exports the INVOCATION identity of the responsible call, not just chronology", () => {
		recordDecision({
			reason: "owner_mismatch",
			eligible: false,
			toolCallId: INVOCATION_ID,
			jobId: RECOGNIZED_JOB_ID,
			verdict: "hard",
		})

		const record = exportedRecords()[0]
		// The INVOCATION identity is present on the exported record.
		expect((record.payload as Record<string, unknown>).toolCallId).toBe(INVOCATION_ID)
	})

	it("DISCRIMINATES two invocations of the SAME tool in the SAME run", () => {
		// Chronology alone cannot separate these two: same session, same
		// tool, same run. The invocation identity can, and must.
		recordDecision({ reason: "owner_mismatch", eligible: false, toolCallId: INVOCATION_ID })
		recordDecision({ reason: "terminal_target", eligible: false, toolCallId: OTHER_INVOCATION_ID })

		const records = exportedRecords()
		expect(records.length).toBe(2)
		const first = records[0].payload as Record<string, unknown>
		const second = records[1].payload as Record<string, unknown>
		// Each decision carries ITS OWN invocation identity.
		expect(first.toolCallId).toBe(INVOCATION_ID)
		expect(second.toolCallId).toBe(OTHER_INVOCATION_ID)
		// And therefore its own refusal classification.
		expect(first.observationReason).toBe("owner_mismatch")
		expect(second.observationReason).toBe("terminal_target")
	})

	it("connects the exported decision to the escalation it produced", () => {
		// The escalation is the HARD verdict on the SAME invocation. The
		// exported decision must be able to name the invocation whose
		// escalation it was.
		recordDecision({
			reason: "unknown_or_stale_target",
			eligible: false,
			toolCallId: INVOCATION_ID,
			verdict: "hard",
		})

		const payload = exportedPayload(0)
		expect(payload.verdict).toBe("hard")
		expect(payload.toolCallId).toBe(INVOCATION_ID)
		expect(payload.observationReason).toBe("unknown_or_stale_target")
	})
})

describe("LDC-01 CORRECTION01-C4-3 — recorder-disabled behaviour, privacy and observer-failure isolation", () => {
	beforeEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})

	afterEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(false)
	})

	it("produces NO exported decision when the recorder is DISABLED", () => {
		setModelBehaviorTraceEnabled(false)
		recordDecision({ reason: "owner_mismatch", eligible: false, toolCallId: INVOCATION_ID })

		// The member is present (the member set is FIXED) but it holds
		// nothing, and the collector reports itself DISABLED rather than
		// presenting an empty capture as a complete one.
		const inventory = collectEvidenceInventory({ taskId: "task-ldc01-correction01", sessionId: SESSION_ID })
		const entry = inventory.entries.find((e) => e.sourceId === "model_behavior_trace")
		expect(entry?.armed).toBe(false)
		expect(entry?.selectedRecordCount).toBe(0)
		// The member is present but holds nothing: the entry's record slot
		// is empty for a DISARMED collector, and the collector reports
		// itself DISABLED rather than presenting an empty capture as a
		// complete one.
		expect(entry?.records ?? []).toEqual([])
	})

	it("exports NO raw command body, arguments, output or credentials", () => {
		recordDecision({
			reason: "owner_mismatch",
			eligible: false,
			toolCallId: INVOCATION_ID,
			jobId: RECOGNIZED_JOB_ID,
			verdict: "hard",
		})

		const record = exportedRecords()[0]
		const payload = record.payload as Record<string, unknown>

		// The exported payload carries ONLY the closed-vocabulary decision
		// facts and the opaque identities.
		const ALLOWED = new Set([
			"verdict",
			"observationEligible",
			"observationReason",
			"observationJobId",
			"observationOperationClass",
			"observationRequestMode",
			"observationJobState",
			"toolCallId",
			"toolCategory",
			"hasMessage",
		])
		for (const key of Object.keys(payload)) {
			expect(ALLOWED.has(key)).toBe(true)
		}

		// No value carries command content, output or credentials.
		const FORBIDDEN = ["sleep", "stdout", "stderr", "echo", "/bin/sh", "password", "token", "apiKey"]
		for (const value of Object.values(payload)) {
			if (typeof value !== "string") {
				continue
			}
			for (const forbidden of FORBIDDEN) {
				expect(value.toLowerCase()).not.toContain(forbidden.toLowerCase())
			}
			// Every exported string is a bounded opaque label/identifier.
			expect(value.length).toBeLessThanOrEqual(64)
		}
	})

	it("DROPS a job id that does not match the host's job-identity shape", () => {
		// A recognized job id has the host's shape and is exported. A value
		// that could carry model content is DROPPED by the projection's
		// structural shape rather than exported.
		recordDecision({
			reason: "unknown_or_stale_target",
			eligible: false,
			toolCallId: INVOCATION_ID,
			jobId: "x".repeat(4096),
		})
		expect(exportedPayload(0).observationJobId).toBeUndefined()
	})

	it("exports a RECOGNIZED job id, because that one IS a host identifier", () => {
		recordDecision({
			reason: "owner_mismatch",
			eligible: false,
			toolCallId: INVOCATION_ID,
			jobId: RECOGNIZED_JOB_ID,
		})
		expect(exportedPayload(0).observationJobId).toBe(RECOGNIZED_JOB_ID)
	})
})

/**
 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C2).
 *
 * THE SINGLE AUTHORITATIVE EVALUATION.
 *
 * The host predicate must consult the job lifecycle authority EXACTLY ONCE
 * per adjudication. The predecessor's boolean-only fallback consulted
 * `isAuthorizedBoundedObservationTarget` TWICE — once for the boolean and
 * again for the reason — which is a second evaluation inside one
 * adjudication: the two calls could observe DIFFERENT lifecycle states,
 * so the reported reason and the reported boolean need not describe the
 * same decision.
 *
 * These witnesses drive the REAL production predicate
 * (`createAuthorizedBoundedObservationEligibility`) and COUNT the authority
 * evaluations. The counting authority is a test-owned SPY that delegates to
 * the REAL `CommandJobManager` — the predicate under investigation is NOT
 * substituted; only the observation of how many times it asks is
 * test-owned.
 */
describe("LDC-01 CORRECTION01-C2-1 — exactly one authority evaluation per adjudication", () => {
	/**
	 * A COUNTING SPY over the REAL job lifecycle authority.
	 *
	 * It delegates every call to the REAL `CommandJobManager`, so the
	 * authority's own answers are the production ones. It only COUNTS how
	 * many times the predicate asked.
	 */
	function countingAuthority(manager: CommandJobManager) {
		const calls: Array<{ jobId: string; ownerSessionId: string | undefined }> = []
		return {
			calls,
			authority: {
				isAuthorizedBoundedObservationTarget: (jobId: string, ownerSessionId: string | undefined) => {
					calls.push({ jobId, ownerSessionId })
					return manager.isAuthorizedBoundedObservationTarget(jobId, ownerSessionId)
				},
			},
		}
	}

	it("consults the authority EXACTLY ONCE for a boolean-only authority", () => {
		const manager = new CommandJobManager()
		const { calls, authority } = countingAuthority(manager)

		const eligibility = createAuthorizedBoundedObservationEligibility({
			commandJobManager: authority,
			sessionId: OWNER_SESSION_ID,
		})

		const decision = eligibility.describeObservationDecision?.({
			name: "command_status",
			input: { jobId: "cmd_ldc01_never_launched" },
		})

		// ONE adjudication, ONE authority evaluation.
		expect(calls.length).toBe(1)
		// The refusal is real and fail-closed.
		expect(decision?.eligible).toBe(false)
		// And it carries NO manufactured reason.
		expect(decision?.reason).toBe("refusal_reason_unavailable")
	})

	it("consults the authority EXACTLY ONCE when the incumbent boolean predicate is used", () => {
		const manager = new CommandJobManager()
		const { calls, authority } = countingAuthority(manager)

		const eligibility = createAuthorizedBoundedObservationEligibility({
			commandJobManager: authority,
			sessionId: OWNER_SESSION_ID,
		})

		const eligible = eligibility.isAuthorizedBoundedObservation({
			name: "command_status",
			input: { jobId: "cmd_ldc01_never_launched" },
		})

		expect(calls.length).toBe(1)
		expect(eligible).toBe(false)
	})

	it("does NOT consult the authority at all for a NON-observation operation", () => {
		const manager = new CommandJobManager()
		const { calls, authority } = countingAuthority(manager)

		const eligibility = createAuthorizedBoundedObservationEligibility({
			commandJobManager: authority,
			sessionId: OWNER_SESSION_ID,
		})

		const decision = eligibility.describeObservationDecision?.({
			name: "write_file",
			input: { path: "/tmp/x", content: "y" },
		})

		// The operation is not the observation operation: the authority is
		// never consulted, because it could not change the answer.
		expect(calls.length).toBe(0)
		expect(decision?.reason).toBe("non_observation_operation")
		expect(decision?.eligible).toBe(false)
	})

	it("does NOT consult the authority for MALFORMED observation arguments", () => {
		const manager = new CommandJobManager()
		const { calls, authority } = countingAuthority(manager)

		const eligibility = createAuthorizedBoundedObservationEligibility({
			commandJobManager: authority,
			sessionId: OWNER_SESSION_ID,
		})

		const decision = eligibility.describeObservationDecision?.({
			name: "command_status",
			input: { allOutstanding: true },
		})

		// The production input-validation authority rejects the arguments
		// BEFORE the job authority is consulted.
		expect(calls.length).toBe(0)
		expect(decision?.reason).toBe("invalid_observation_arguments")
		expect(decision?.requestMode).toBe("all_outstanding")
		expect(decision?.eligible).toBe(false)
	})

	it("consults the authority EXACTLY ONCE for a REASON-reporting authority", () => {
		const manager = new CommandJobManager()
		const calls: Array<{ jobId: string; ownerSessionId: string | undefined }> = []
		const eligibility = createAuthorizedBoundedObservationEligibility({
			commandJobManager: {
				isAuthorizedBoundedObservationTarget: (jobId: string, ownerSessionId: string | undefined) => {
					calls.push({ jobId, ownerSessionId })
					return manager.isAuthorizedBoundedObservationTarget(jobId, ownerSessionId)
				},
				// The REAL manager's reason-reporting variant, wrapped in a
				// counter so the counting is test-owned while the ANSWER is
				// the production one.
				describeAuthorizedBoundedObservationTarget: (
					jobId: string,
					ownerSessionId: string | undefined,
					requestMode?: "single_read" | "single_wait" | "all_outstanding" | "not_applicable",
				) => {
					calls.push({ jobId, ownerSessionId })
					return manager.describeAuthorizedBoundedObservationTarget(jobId, ownerSessionId, requestMode)
				},
			},
			sessionId: OWNER_SESSION_ID,
		})

		const decision = eligibility.describeObservationDecision?.({
			name: "command_status",
			input: { jobId: "cmd_ldc01_never_launched" },
		})

		// ONE adjudication, ONE authority evaluation — the reason variant
		// is consulted INSTEAD of the boolean one, never in addition to it.
		expect(calls.length).toBe(1)
		expect(decision?.eligible).toBe(false)
		expect(decision?.reason).toBe("unknown_or_stale_target")
	})

	it("keeps the incumbent PUBLIC boolean contract: a bare boolean, never a decision object", () => {
		const manager = new CommandJobManager()
		const { authority } = countingAuthority(manager)

		const eligibility = createAuthorizedBoundedObservationEligibility({
			commandJobManager: authority,
			sessionId: OWNER_SESSION_ID,
		})

		const result = eligibility.isAuthorizedBoundedObservation({
			name: "command_status",
			input: { jobId: "cmd_ldc01_never_launched" },
		})

		// The incumbent contract is preserved byte-for-byte: the result is
		// a bare boolean, so every existing caller that compares it to
		// `true`/`false` keeps working.
		expect(typeof result).toBe("boolean")
		expect(result).toBe(false)
	})
})
