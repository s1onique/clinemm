/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1) — the
 * OBSERVATION AUTHORITY regression witness.
 *
 * It drives the REAL `HepCompactionShadowRuntime` (the production shadow
 * runtime) and the REAL consolidated Flight Recorder (the existing
 * completion-incident recorder) — no new recorder and no new dump family
 * is introduced.
 *
 * The property under test is the ATTRIBUTION property: the task, session,
 * epoch and decision identity are captured AT OBSERVATION TIME and
 * carried UNCHANGED through the evaluation, the queued receipt, the
 * dropped receipt and the completed receipt.
 *
 *   R1  An observation captured in epoch A, whose evaluation is RELEASED
 *       only after the authoritative execution epoch advanced to B, is
 *       attributed to epoch A — NOT to B.
 *   R2  The task identity is conserved across the hold.
 *   R3  A MISSING authoritative task identity produces an EXPLICIT
 *       unattributable disposition, never a fabricated task identifier.
 *   R4  The Flight Recorder's epoch-scoped selection/export boundary: the
 *       late receipt belongs to epoch A and does NOT contaminate epoch B.
 *
 * The host is a CONTROLLED double: the evaluation is HELD on a gate the
 * test releases explicitly, so the epoch advance is deterministic rather
 * than a race. The runtime and the recorder under test are production.
 */

import type { TrustedPolicyHost } from "@cline/policy-host"
import { beforeEach, describe, expect, it } from "vitest"
import {
	getCompletionIncidentRecords,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "../../shared/completion-incident-flight-recorder"
import {
	getHepCompactionShadowAttributionCounts,
	type HepCompactionShadowReceipt,
	HepCompactionShadowRuntime,
	publishHepCompactionShadowReceiptToFlightRecorder,
} from "../hep-compaction-shadow"
import { collectEvidenceInventory } from "../incident-evidence-inventory"

/** The identities every receipt carries. */
const IDENTITIES = {
	policySourceSha256: "a".repeat(64),
	evaluatorClosureDigest: "b".repeat(64),
	contractDigest: "c".repeat(64),
	verificationDomain: "compaction_production",
	invariantContract: "mandatory_compaction_invariant",
} as const

/** A real observation, in the shape the production seam publishes. */
const observation = (overrides: Record<string, unknown> = {}) => ({
	sessionId: "session-A",
	iteration: 3,
	decisionId: "session-A#3#7",
	decisionOrdinal: 7,
	effectiveMode: "auto" as const,
	requestInputTokens: 870,
	requestTriggerTokens: 900,
	maxInputTokens: 1000,
	underestimateFactor: 1,
	shouldCompact: false,
	compactionInitiated: false,
	...overrides,
})

/** A gate the test releases explicitly. */
const createGate = () => {
	let release: () => void = () => {}
	const promise = new Promise<void>((resolve) => {
		release = resolve
	})
	return { promise, release }
}

/**
 * A controlled host double.
 *
 * It records the invocation the runtime passed, and holds the evaluation
 * on a gate so the test can advance the authoritative epoch BETWEEN the
 * observation and the release.
 */
const createControlledHost = (gate: Promise<void>) => {
	const invocations: unknown[] = []
	const host = {
		observe: async (options: { invocation: unknown }) => {
			invocations.push(options.invocation)
			await gate
			return {
				disposition: "CANDIDATE_OBSERVED",
				decision: "NO_COMPACT",
				applied: false,
				candidate: "NO_COMPACT",
				invocation: options.invocation,
				elapsedMs: 1,
				evaluatorMs: 1,
			}
		},
		dispose: async () => {},
	}
	return { host: host as unknown as TrustedPolicyHost, invocations }
}

describe("HEP compaction shadow — observation authority (W1)", () => {
	beforeEach(() => {
		resetCompletionIncidentRecorderForTests()
		setCompletionIncidentFlightRecorderEnabled(true)
	})

	it("R1/R2/R4 — a receipt released after the epoch advanced keeps the OBSERVED epoch and task", async () => {
		const gate = createGate()
		const { host, invocations } = createControlledHost(gate.promise)

		// The AUTHORITATIVE execution epoch. It is A at observation time.
		let epoch = 1
		const receipts: HepCompactionShadowReceipt[] = []

		const runtime = new HepCompactionShadowRuntime({
			host,
			policySource: "// packaged policy",
			identities: IDENTITIES,
			taskIdProvider: () => "task-A",
			epochProvider: () => epoch,
			publisher: (receipt) => {
				receipts.push(receipt)
				// The REAL Flight Recorder publication boundary. The epoch
				// travels WITH the receipt, so the record is scoped to the
				// epoch the observation was captured in.
				publishHepCompactionShadowReceiptToFlightRecorder(receipt)
			},
		})

		// 1. Observe a compaction decision in epoch A.
		runtime.observeCompactionDecision(observation() as never)

		// 2. Hold the shadow evaluation (the gate is not released).
		//
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): the
		// evaluation is DEFERRED beyond the synchronous observation callback,
		// so the host is not invoked until the current turn yields.
		await new Promise((resolve) => setTimeout(resolve, 5))
		expect(invocations.length).toBe(1)

		// 3. Advance the AUTHORITATIVE execution epoch to B.
		epoch = 2

		// 4. Release the evaluation.
		gate.release()
		await gate.promise
		await new Promise((resolve) => setTimeout(resolve, 10))

		expect(receipts.length).toBe(1)
		const receipt = receipts[0]

		// The receipt belongs to epoch A — the epoch it was OBSERVED in —
		// and NOT to epoch B, which was current only at release time.
		expect(receipt.epoch).toBe(1)

		// The task identity is the one resolved AT OBSERVATION TIME.
		expect(receipt.taskId).toBe("task-A")
		expect(receipt.sessionId).toBe("session-A")
		expect(receipt.decisionId).toBe("session-A#3#7")
		expect(receipt.invocationRevision).toBe(7)

		// The host was invoked with the SAME captured identity.
		expect(invocations[0]).toMatchObject({
			taskId: "task-A",
			sessionId: "session-A",
			revision: 7,
		})

		// R4 — the Flight Recorder's epoch-scoped boundary: the late
		// receipt belongs to epoch A and does NOT contaminate epoch B.
		const records = getCompletionIncidentRecords().filter((r) => r.stage === "compaction_shadow")
		expect(records.length).toBe(1)
		expect(records[0].epoch).toBe(1)
		expect(records[0].taskId).toBe("task-A")
		expect(records[0].sessionId).toBe("session-A")
		expect(getCompletionIncidentRecords().filter((r) => r.epoch === 2)).toHaveLength(0)
	})

	it("R4b — the EXPORT boundary selects the late receipt for epoch A and NOT for epoch B", async () => {
		const gate = createGate()
		const { host } = createControlledHost(gate.promise)

		let epoch = 1
		const runtime = new HepCompactionShadowRuntime({
			host,
			policySource: "// packaged policy",
			identities: IDENTITIES,
			taskIdProvider: () => "task-A",
			epochProvider: () => epoch,
			publisher: (receipt) => {
				publishHepCompactionShadowReceiptToFlightRecorder(receipt)
			},
		})

		runtime.observeCompactionDecision(observation() as never)
		epoch = 2
		gate.release()
		await gate.promise
		await new Promise((resolve) => setTimeout(resolve, 10))

		// The export scoped to epoch A (the epoch the decision was
		// OBSERVED in) SELECTS the late receipt.
		const epochA = collectEvidenceInventory({ taskId: "task-A", sessionId: "session-A", epoch: 1 })
		const selectedA = epochA.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		expect(selectedA?.selectedRecordCount).toBe(1)
		expect(selectedA?.identityScope).toBe("EXACT_SUBJECT")

		// The export scoped to epoch B (the epoch that was current only at
		// release time) does NOT contain it: the late receipt does not
		// contaminate epoch B.
		const epochB = collectEvidenceInventory({ taskId: "task-A", sessionId: "session-A", epoch: 2 })
		const selectedB = epochB.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		expect(selectedB?.selectedRecordCount).toBe(0)
	})

	it("R3 — a MISSING authoritative task identity is EXPLICITLY unattributable, never fabricated", async () => {
		const gate = createGate()
		const { host, invocations } = createControlledHost(gate.promise)

		const receipts: HepCompactionShadowReceipt[] = []
		const runtime = new HepCompactionShadowRuntime({
			host,
			policySource: "// packaged policy",
			identities: IDENTITIES,
			// The extension resolved NO authoritative task identity.
			taskIdProvider: () => undefined,
			epochProvider: () => 1,
			publisher: (receipt) => {
				receipts.push(receipt)
			},
		})

		runtime.observeCompactionDecision(observation() as never)
		gate.release()
		await gate.promise
		await new Promise((resolve) => setTimeout(resolve, 10))

		expect(receipts.length).toBe(1)
		const receipt = receipts[0]

		// The task identity is NOT fabricated: it stays absent, and the
		// receipt says so EXPLICITLY rather than implying attribution.
		expect(receipt.taskId).toBeUndefined()
		expect(receipt.disposition).toBe("SHADOW_UNATTRIBUTABLE")
		expect(receipt.reason).toBeTruthy()

		// The session identity IS authoritative, so it is conserved.
		expect(receipt.sessionId).toBe("session-A")

		// NO evaluation was performed: the host's scoped invocation is
		// keyed by the task, so an observation without an authoritative
		// task cannot be evaluated against a fabricated scope.
		expect(invocations.length).toBe(0)
	})

	it("R5 — a task/session-attributable observation with NO epoch is EPOCH_UNRESOLVED, never exact-subject", async () => {
		const gate = createGate()
		const { host, invocations } = createControlledHost(gate.promise)

		const receipts: HepCompactionShadowReceipt[] = []
		const runtime = new HepCompactionShadowRuntime({
			host,
			policySource: "// packaged policy",
			identities: IDENTITIES,
			// The task and the session ARE authoritative...
			taskIdProvider: () => "task-A",
			// ...but the authoritative execution epoch was NOT resolved.
			epochProvider: () => undefined,
			publisher: (receipt) => {
				receipts.push(receipt)
				publishHepCompactionShadowReceiptToFlightRecorder(receipt)
			},
		})

		runtime.observeCompactionDecision(observation() as never)
		gate.release()
		await gate.promise
		await new Promise((resolve) => setTimeout(resolve, 10))

		expect(receipts.length).toBe(1)
		const receipt = receipts[0]

		// The observation is task-attributable, so it IS evaluated...
		expect(invocations.length).toBe(1)
		// ...and it is classified as epoch-unresolved, NOT as fully
		// attributable. The predecessor collapsed this case into the
		// fully-attributable one, which made the missing epoch invisible.
		expect(receipt.attribution).toBe("EPOCH_UNRESOLVED")
		expect(receipt.taskId).toBe("task-A")
		expect(receipt.sessionId).toBe("session-A")

		// The epoch is NEVER fabricated: it stays absent, and the receipt
		// does not claim an epoch-scoped attribution.
		expect(receipt.epoch).toBeUndefined()

		// The epoch-scoped Flight Recorder therefore does NOT receive it,
		// and no record with a stand-in epoch exists.
		const records = getCompletionIncidentRecords().filter((r) => r.stage === "compaction_shadow")
		expect(records).toHaveLength(0)

		// The gap is COUNTABLE, so "nothing happened" and "it happened but
		// could not be attributed to an epoch" are distinguishable.
		const counts = getHepCompactionShadowAttributionCounts()
		expect(counts.EPOCH_UNRESOLVED).toBeGreaterThanOrEqual(1)
		expect(counts.FULLY_ATTRIBUTABLE).toBeGreaterThanOrEqual(0)
	})
})
