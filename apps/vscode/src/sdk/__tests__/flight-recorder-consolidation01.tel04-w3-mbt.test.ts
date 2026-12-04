/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 (W3).
 *
 * The MODEL BEHAVIOR TRACE SELECTION witnesses.
 *
 * THE DEFECT UNDER TEST
 * ---------------------
 * The canonical collector selects the model-behavior trace with
 * `matchesSubject(record, subject, false)`, which REQUIRES
 * `record.taskId === subject.taskId`.
 *
 * The PRODUCER of those records is the SDK agent runtime
 * (`sdk/packages/agents/src/agent-runtime.ts`). Its
 * `modelBehaviorTraceIdentity()` stamps `sessionId`, `runId`,
 * `iteration`, `modelRequestId`, `preparationRequestId`, `providerId`
 * and `modelId` — and NEVER `taskId`. The string `taskId` does not
 * occur in that file at all.
 *
 * So the selector asks for an identity field the producer never
 * writes: EVERY production model-behavior record is EXCLUDED, for
 * EVERY task. The incident observed exactly this shape:
 * `recordCount: 2077, selectedRecordCount: 0, excludedRecordCount: 2077`.
 *
 * These witnesses drive the REAL production seam
 * (`collectEvidenceInventory`) with records injected through the REAL
 * producer API (`recordModelBehaviorTrace`), so a test can never
 * again pass by stamping a `taskId` the production producer does not
 * stamp.
 *
 * This is NOT a live dogfood UI qualification.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import {
	_resetModelBehaviorTrace,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel04-w3-a"
const SESSION_A = "session-tel04-w3-a"
const TASK_B = "task-tel04-w3-b"
const SESSION_B = "session-tel04-w3-b"

/**
 * Seed a model-behavior record EXACTLY as the SDK producer does.
 *
 * The SDK stamps the SESSION identity and never a TASK identity, so
 * the fixture MUST NOT invent a `taskId`. This is the whole point of
 * the witness: a fixture that invents the missing field hides the
 * defect.
 */
const seedProductionShapedRecord = (sessionId: string, toolCount = 1): void => {
	recordModelBehaviorTrace("model_request_start", {
		sessionId,
		payload: { toolCount },
	})
}

const mbtEntry = (subject: { taskId?: string; sessionId?: string; epoch?: number }) =>
	collectEvidenceInventory(subject).entries.find((e) => e.sourceId === "model_behavior_trace")

describe("ACT-CLINEMM-TEL-04 W3 — model behavior trace selection", () => {
	beforeEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})

	afterEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(false)
	})

	it("RED — a PRODUCTION-SHAPED record of the subject's session is selected", () => {
		seedProductionShapedRecord(SESSION_A)

		const entry = mbtEntry({ taskId: TASK_A, sessionId: SESSION_A })

		// The subject's own session-scoped observation must be found.
		expect(entry?.selectedRecordCount).toBe(1)
		expect(entry?.availability).toBe("AVAILABLE")
	})

	it("RED — a record of ANOTHER session is never attributed to the subject", () => {
		seedProductionShapedRecord(SESSION_B)

		const entry = mbtEntry({ taskId: TASK_A, sessionId: SESSION_A })

		expect(entry?.selectedRecordCount).toBe(0)
		expect(entry?.recordCount).toBe(1)
		expect(entry?.excludedRecordCount).toBe(1)
	})

	it("RED — the subject's records are selected and the foreign ones are excluded", () => {
		seedProductionShapedRecord(SESSION_A)
		seedProductionShapedRecord(SESSION_A)
		seedProductionShapedRecord(SESSION_B)

		const entry = mbtEntry({ taskId: TASK_A, sessionId: SESSION_A })

		expect(entry?.recordCount).toBe(3)
		expect(entry?.selectedRecordCount).toBe(2)
		expect(entry?.excludedRecordCount).toBe(1)
	})

	it("CHARACTERIZED — the collector is DISARMED and holds nothing", () => {
		setModelBehaviorTraceEnabled(false)

		const entry = mbtEntry({ taskId: TASK_A, sessionId: SESSION_A })

		expect(entry?.armed).toBe(false)
		expect(entry?.availability).toBe("DISABLED")
		expect(entry?.selectedRecordCount).toBe(0)
		expect(entry?.loss).toBe(false)
	})

	it("CHARACTERIZED — an ARMED but EMPTY collector is not a loss", () => {
		const entry = mbtEntry({ taskId: TASK_A, sessionId: SESSION_A })

		expect(entry?.armed).toBe(true)
		expect(entry?.recordCount).toBe(0)
		expect(entry?.selectedRecordCount).toBe(0)
		expect(entry?.availability).toBe("ENABLED_NO_EVENTS")
		expect(entry?.loss).toBe(false)
	})

	it("CHARACTERIZED — the model-behavior trace is NEVER incident-exact", () => {
		seedProductionShapedRecord(SESSION_A)

		const entry = mbtEntry({ taskId: TASK_A, sessionId: SESSION_A, epoch: 2 })

		// The trace carries no epoch, so it can never be incident-exact.
		expect(entry?.identityScope).not.toBe("EXACT_SUBJECT")
	})

	it("CHARACTERIZED — an UNRESOLVED subject selects nothing", () => {
		seedProductionShapedRecord(SESSION_A)

		const entry = mbtEntry({})

		expect(entry?.selectedRecordCount).toBe(0)
	})
})
