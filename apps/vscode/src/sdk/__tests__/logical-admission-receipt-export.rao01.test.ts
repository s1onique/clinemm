/**
 * ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01) — the EXPORT
 * BOUNDARY witness for the logical-admission receipt.
 *
 * WHAT THIS ESTABLISHES
 * ---------------------
 * LCAQ-01's gap was an OBSERVATION gap, not a producer gap: the decision was
 * taken, but nothing carried it into the incident archive. This witness proves
 * the receipt reaches the archive END TO END through the INCUMBENT machinery:
 *
 *   the REAL `modelBehaviorTraceSink`      <-- the production sink
 *     -> the REAL recorder                   <-- retention
 *       -> the REAL export projection        <-- `projectMbtRecord`
 *
 * It also proves the activation contract the ACT requires:
 *   - DEFAULT OFF: with the opt-in unset, nothing is retained at all;
 *   - OPT-IN: an admitted decision and an exhaustion refusal are BOTH carried,
 *     with the authoritative counters, the allocation, the authorization and
 *     the identity;
 *   - a token outside the closed vocabulary is DROPPED, never exported.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (no provider, no network).
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { projectMbtRecord } from "@/sdk/incident-evidence-mbt-facts"
import {
	_resetModelBehaviorTrace,
	getModelBehaviorTraceRecords,
	isLogicalAdmissionReceiptEnabled,
	LOGICAL_ADMISSION_RECEIPT_ENV_VAR,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

function receiptPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		admissionSite: "iteration",
		admissionOutcome: "admitted",
		consumedBefore: 4,
		consumedAfter: 5,
		allocationBefore: 6,
		allocationAfter: 6,
		logicalAuthorization: 6,
		logicalTrancheSize: 2,
		agentId: "agent-parent",
		...overrides,
	}
}

/** Drive the REAL production sink exactly as the runtime does. */
function emit(payload: Record<string, unknown>): void {
	modelBehaviorTraceSink.onLogicalAdmission?.({
		sessionId: "task-rao01-live",
		runId: "run-rao01",
		iteration: 5,
		payload,
	})
}

function receipts(): ReturnType<typeof getModelBehaviorTraceRecords> {
	return getModelBehaviorTraceRecords().filter((record) => record.event === "logical_admission")
}

function projectedPayload(record: unknown): Record<string, unknown> {
	return projectMbtRecord(record).payload as Record<string, unknown>
}

describe("RAO-01 — the logical-admission receipt reaches the incident archive", () => {
	beforeEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})

	afterEach(() => {
		delete process.env[LOGICAL_ADMISSION_RECEIPT_ENV_VAR]
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(false)
	})

	it("DEFAULT OFF: an unset opt-in retains nothing, even while the recorder is armed", () => {
		delete process.env[LOGICAL_ADMISSION_RECEIPT_ENV_VAR]
		expect(isLogicalAdmissionReceiptEnabled({} as NodeJS.ProcessEnv)).toBe(false)
		expect(isLogicalAdmissionReceiptEnabled({ [LOGICAL_ADMISSION_RECEIPT_ENV_VAR]: "0" } as NodeJS.ProcessEnv)).toBe(false)
		emit(receiptPayload())
		expect(receipts()).toHaveLength(0)
	})

	it("OPT-IN: the recorder being disarmed retains nothing", () => {
		process.env[LOGICAL_ADMISSION_RECEIPT_ENV_VAR] = "1"
		setModelBehaviorTraceEnabled(false)
		emit(receiptPayload())
		expect(receipts()).toHaveLength(0)
	})

	it("OPT-IN: an ADMITTED decision is exported with its authoritative facts", () => {
		process.env[LOGICAL_ADMISSION_RECEIPT_ENV_VAR] = "1"
		emit(receiptPayload())

		expect(receipts()).toHaveLength(1)
		const record = receipts()[0]
		expect(record).toBeDefined()

		const projected = projectMbtRecord(record)
		expect(projected.event).toBe("logical_admission")
		expect(projected.sessionId).toBe("task-rao01-live")
		expect(projected.runId).toBe("run-rao01")

		const payload = projectedPayload(record)
		expect(Object.keys(payload).length).toBeGreaterThan(0)
		expect(payload).toMatchObject({
			admissionSite: "iteration",
			admissionOutcome: "admitted",
			consumedBefore: 4,
			consumedAfter: 5,
			allocationBefore: 6,
			allocationAfter: 6,
			logicalAuthorization: 6,
			logicalTrancheSize: 2,
			agentId: "agent-parent",
		})
	})

	it("OPT-IN: an EXHAUSTION REFUSAL is exported with NO counter advancement", () => {
		process.env[LOGICAL_ADMISSION_RECEIPT_ENV_VAR] = "1"
		emit(
			receiptPayload({
				admissionOutcome: "denied",
				admissionRefusalReason: "LOGICAL_REQUEST_LIMIT_EXHAUSTED",
				consumedBefore: 4,
				consumedAfter: 4,
			}),
		)

		const record = receipts()[0]
		expect(record).toBeDefined()
		expect(projectedPayload(record)).toMatchObject({
			admissionOutcome: "denied",
			admissionRefusalReason: "LOGICAL_REQUEST_LIMIT_EXHAUSTED",
			consumedBefore: 4,
			consumedAfter: 4,
		})
	})

	it("OPT-IN: a token outside the closed vocabulary is DROPPED, never exported", () => {
		process.env[LOGICAL_ADMISSION_RECEIPT_ENV_VAR] = "1"
		emit(
			receiptPayload({
				admissionOutcome: "denied",
				admissionRefusalReason: "an operator note that must never be exported",
			}),
		)

		const payload = projectedPayload(receipts()[0])
		expect(payload.admissionRefusalReason).toBeUndefined()
		// The legitimate half of the record is still carried.
		expect(payload.admissionOutcome).toBe("denied")
	})

	it("OPT-IN: a record for ANOTHER event kind is never read as a receipt", () => {
		process.env[LOGICAL_ADMISSION_RECEIPT_ENV_VAR] = "1"
		modelBehaviorTraceSink.onModelRequestStart?.({
			sessionId: "task-rao01-live",
			payload: { messageCount: 3 },
		})
		expect(receipts()).toHaveLength(0)
	})
})
