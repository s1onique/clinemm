/**
 * ACT-CLINEMM-HAA-04-03-C7-C1 — EXACT SUBMISSION SCOPE.
 *
 * EVIDENCE CLASS: REVIEW_EXECUTED / SYNTHETIC_REAL consumer ingress.
 *
 * THE DEFECT THIS WITNESSES
 * --------------------------
 * The TDP consumer ingress (`observeDispatchFromProviderSubmission`) certifies a
 * physical attempt under the binding resolver's CURRENT scope (task-B), but the
 * HAA submitted-lineage binder (`observeSubmittedRequestLineage`) was handed
 * only sessionId + preparationRequestId + attemptId. The certified TASK scope
 * never crossed the boundary, so a task-B certified submission could mutate the
 * pending task-A preparation row and advance task-A's submitted lineage.
 *
 * No provider invocation, no network, no credential, no paid inference: the
 * ACTUAL TDP adapter consumer, the ACTUAL HAA retention module and the EXISTING
 * injectable binding resolver are driven directly with synthetic facts.
 */
import {
	clearPreparationAttribution,
	getPreparationAttributionRecords,
	observePreparationAttribution,
	setPreparationAttributionCaptureArmed,
} from "@cline/core"
import { afterEach, describe, expect, it } from "vitest"
import {
	dispatchAttributionProjectionForSession,
	observeDispatchFromProviderSubmission,
	releaseDispatchAttributionForSession,
	setDispatchAttributionBindingResolver,
	setDispatchAttributionMonotonicClock,
} from "../task-work-ledger/dispatch-attribution-runtime"

const SESSION = "s"
const TASK_A = "task-A"
const TASK_B = "task-B"
const PREP = "p"
const ATTEMPT = "att"
const FINGERPRINT = "a".repeat(64)

let now = 0

function bind(taskId: string, epoch = 1): void {
	setDispatchAttributionBindingResolver((sessionId) =>
		sessionId === SESSION
			? {
					taskId,
					observationEpoch: epoch,
					committedLedgerRevision: 1,
					activeItemId: null,
					bindingReadable: true,
				}
			: null,
	)
	setDispatchAttributionMonotonicClock(() => now)
}

afterEach(() => {
	releaseDispatchAttributionForSession(SESSION)
	setDispatchAttributionBindingResolver(undefined)
	setDispatchAttributionMonotonicClock(undefined)
	clearPreparationAttribution()
})

/** ONE pending HAA preparation for task-A (E2 5 → 5). */
function pendingPreparation(taskId: string = TASK_A): void {
	observePreparationAttribution({
		context: {
			sessionId: SESSION,
			taskId,
			preparationRequestId: PREP,
			modelId: "claude-3-5-sonnet",
			providerId: "anthropic",
		},
		originalBytes: 5,
		projectedBytes: 5,
		compositeEdge: false,
		observedAt: 1,
	} as never)
}

/** The ACTUAL TDP submission ingress for ONE certified physical attempt. */
function submission(over: Record<string, unknown> = {}): void {
	observeDispatchFromProviderSubmission({
		sessionId: SESSION,
		runId: "r",
		iteration: 1,
		preparationRequestId: PREP,
		modelRequestId: ATTEMPT,
		providerId: "anthropic",
		payload: {
			modelId: "claude-3-5-sonnet",
			finalProjectionFingerprint: FINGERPRINT,
			finalProjectionRepresentation: "final",
			finalProjectionRepresentationVersion: 1,
			finalProjectionFingerprintProducer: "computeFinalProjectionFingerprint",
		},
		...over,
	} as never)
}

function rowFor(taskId: string) {
	return getPreparationAttributionRecords().find((r) => r.taskId === taskId)
}

function certifiedKeys() {
	const projection = dispatchAttributionProjectionForSession(SESSION)
	if (!projection) return []
	return projection.invocations.map((view) => view.record.key)
}

describe("ACT-CLINEMM-HAA-04-03-C7-C1 — exact submission scope (consumer ingress)", () => {
	it("C7C1-RED: a task-B certified submission cannot mutate the pending task-A preparation or its lineage", () => {
		clearPreparationAttribution()
		setPreparationAttributionCaptureArmed(true)
		pendingPreparation(TASK_A)
		// The binding resolver at submission time is task-B.
		bind(TASK_B, 1)
		now = 100
		submission()

		// The TDP certified key genuinely carries task-B (the foreign scope).
		const keys = certifiedKeys()
		expect(keys).toHaveLength(1)
		expect(keys[0]?.taskId).toBe(TASK_B)
		expect(keys[0]?.sessionId).toBe(SESSION)
		expect(keys[0]?.preparationRequestId).toBe(PREP)

		// The retained task-A row MUST stay E2-only: unsubmitted, no lineage.
		const rowA = rowFor(TASK_A)
		expect(rowA).toBeDefined()
		expect(rowA?.stageExact).toBe(true)
		expect(rowA?.stageNet).toBe(0)
		expect(rowA?.submitted).toBe(false)
		expect(rowA?.predecessor).toBe("unknown")
		expect(rowA?.classification).toBe("unknown")
		expect(rowA?.finalRepresentationRelation).toBe("unknown")
		// One E2 row only — the foreign submission added none.
		expect(getPreparationAttributionRecords()).toHaveLength(1)
	})

	it("C7C1-POSITIVE: the SAME task + matching preparation + certified attempt binds once", () => {
		clearPreparationAttribution()
		setPreparationAttributionCaptureArmed(true)
		pendingPreparation(TASK_A)
		bind(TASK_A, 1)
		now = 100
		submission()

		const rowA = rowFor(TASK_A)
		expect(rowA?.submitted).toBe(true)
		expect(rowA?.predecessor).toBe("none")
		expect(rowA?.classification).toBe("first-observation")
		expect(certifiedKeys()[0]?.taskId).toBe(TASK_A)
		expect(getPreparationAttributionRecords()).toHaveLength(1)

		// Duplicate attempt observation is idempotent — one row, still one.
		submission()
		expect(getPreparationAttributionRecords()).toHaveLength(1)
		expect(getPreparationAttributionRecords().filter((r) => r.submitted === true)).toHaveLength(1)
	})

	it("C7C1-MISSING: an unestablished task binding refuses (no bind, no mutation)", () => {
		clearPreparationAttribution()
		setPreparationAttributionCaptureArmed(true)
		pendingPreparation(TASK_A)
		bind("", 1)
		now = 100
		submission()

		const rowA = rowFor(TASK_A)
		expect(rowA?.submitted).toBe(false)
		expect(rowA?.classification).toBe("unknown")
		expect(getPreparationAttributionRecords()).toHaveLength(1)
	})

	it("C7C1-MISMATCH: a known mismatched task refuses even with equal session/preparation/model and an identical fingerprint", () => {
		clearPreparationAttribution()
		setPreparationAttributionCaptureArmed(true)
		pendingPreparation(TASK_A)
		bind(TASK_B, 1)
		now = 100
		// Identical fingerprint evidence: only the task differs.
		submission()
		submission({ modelRequestId: "att-2" })

		const rowA = rowFor(TASK_A)
		expect(rowA?.submitted).toBe(false)
		expect(rowA?.predecessor).toBe("unknown")
		expect(rowA?.finalRepresentationRelation).toBe("unknown")
		expect(getPreparationAttributionRecords()).toHaveLength(1)
	})
})
