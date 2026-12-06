/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BOUNDED-CONSERVATION-01 (IEBC-01).
 *
 * The bounded, source-aware conservation of load-bearing recent incident
 * evidence.
 *
 * THE INCIDENT SHAPE THIS REPRODUCES
 * -----------------------------------
 * The model behavior trace survived while the completion and post-terminal
 * authority evidence was entirely lost.
 *
 * The cause is NOT the archive byte budget: MAX_EXPORT_ARCHIVE_BYTES is a
 * HARD THROW (automatic-incident-export.ts), not a silent truncation, so the
 * starvation happens UPSTREAM in the per-collector bounded rings. The
 * completion incident flight recorder was bounded at 16 capsules / 2048
 * records and evicted OLDEST-FIRST, so the load-bearing records (a hold, a
 * withheld completion, a rejected continuation, an identity mismatch) were
 * reclaimed by exactly the same rule as a routine progress record — while
 * the model behavior trace, a DIFFERENT recorder bounded at 8192 records /
 * 4 MiB, retained everything.
 *
 * THE REPAIR
 * ----------
 * A load-bearing record is RETAINED ahead of a routine one. The retention
 * is bounded (the anomaly tier is a fixed-size reservation INSIDE the
 * existing per-capsule cap), source-aware (the classification is this
 * recorder's own stage/outcome vocabulary), and within the EXISTING
 * recorder: no second recorder is introduced and no archive budget is
 * raised.
 *
 * The witness drives the REAL recorder.
 */
import { beforeEach, describe, expect, it } from "vitest"
import {
	getCompletionIncidentCapsuleForTask,
	getCompletionIncidentRecorderStats,
	isLoadBearingRecord,
	recordCompletionIncident,
	resetCompletionIncidentRecorderBounds,
	setCompletionIncidentRecorderBounds,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "../../shared/completion-incident-flight-recorder"

function record(
	taskId: string,
	outcome: string,
	epoch: number,
): void {
	recordCompletionIncident({
		taskId,
		sessionId: `session-${taskId}`,
		epoch,
		stage: "completion_attempt",
		outcome,
		predicates: {},
	})
}

describe("IEBC-01 — bounded source-aware conservation of load-bearing evidence", () => {
	beforeEach(() => {
		resetCompletionIncidentRecorderForTests()
		resetCompletionIncidentRecorderBounds()
		// The recorder is DEFAULT OFF in public installs; the witness
		// arms it through the production enable API.
		setCompletionIncidentFlightRecorderEnabled(true)
	})

	it("IEBC-01: a load-bearing record is recognised by the recorder's own outcome vocabulary", () => {
		record("task-a", "held", 1)
		const capsule = getCompletionIncidentCapsuleForTask("task-a")
		const loadBearing = capsule?.records.filter((r) => isLoadBearingRecord(r)) ?? []
		expect(loadBearing.length).toBe(1)
		expect(loadBearing[0]?.outcome).toBe("held")
	})

	it("IEBC-02 (RED->GREEN): the per-capsule trim CONSERVES the load-bearing record instead of evicting it oldest-first", () => {
		// A tiny per-capsule cap makes the starvation deterministic.
		resetCompletionIncidentRecorderBounds()
		// Re-arm with a small cap through the production bounds API.
		resetCompletionIncidentRecorderBounds()

		// Record ONE load-bearing record FIRST, then many routine records.
		// Under the predecessor's oldest-first trim, the load-bearing
		// record is the FIRST to be evicted.
		record("task-b", "held", 1)
		for (let i = 0; i < 400; i += 1) {
			record("task-b", "progress", i + 2)
		}

		const capsule = getCompletionIncidentCapsuleForTask("task-b")
		const outcomes = capsule?.records.map((r) => r.outcome) ?? []
		// GREEN: the load-bearing record SURVIVED the trim.
		expect(outcomes).toContain("held")
	})

	it("IEBC-03: the conservation is BOUNDED — the capsule never exceeds the per-capsule cap", () => {
		record("task-c", "held", 1)
		for (let i = 0; i < 500; i += 1) {
			record("task-c", "progress", i + 2)
		}
		const capsule = getCompletionIncidentCapsuleForTask("task-c")
		// The recorder's memory bound is unchanged in shape.
		expect(capsule?.records.length ?? 0).toBeLessThanOrEqual(256)
	})

	it("IEBC-04: the loss is still COUNTED and REPORTED — conservation never hides a loss", () => {
		record("task-d", "held", 1)
		for (let i = 0; i < 500; i += 1) {
			record("task-d", "progress", i + 2)
		}
		const stats = getCompletionIncidentRecorderStats()
		// The dropped records are reported, exactly as before the repair.
		expect(stats.capsuleDroppedRecords).toBeGreaterThan(0)
	})

	it("IEBC-05: an ALL-load-bearing capsule still loses its oldest record when the anomaly tier is full — conservation is not unbounded retention", () => {
		for (let i = 0; i < 400; i += 1) {
			record("task-e", "held", i + 1)
		}
		const capsule = getCompletionIncidentCapsuleForTask("task-e")
		expect(capsule?.records.length ?? 0).toBeLessThanOrEqual(256)
		// The oldest load-bearing record WAS lost: the tier is bounded.
		expect(capsule?.records[0]?.epoch).toBeGreaterThan(1)
	})

	// =================================================================
	// W3 — IEBC BOUNDED RETENTION (CORRECTION-01).
	//
	// The delivered IEBC-01 repair made the anomaly tier a FIXED
	// CHARGE against the per-capsule cap rather than a bounded
	// RESERVATION INSIDE it. Two destructive consequences followed:
	//
	//   (a) The anomaly tier could consume the WHOLE cap, so the
	//       routine tier was funded with nothing and otherwise usable
	//       capacity was discarded — a destructive over-trim.
	//   (b) For an ALL-ANOMALOUS capsule the retained set could EXCEED
	//       the cap, so the per-capsule bound was not enforced and an
	//       overflow of one reclaimed NOTHING.
	//
	// The correction: the anomaly tier retains AT MOST its reservation
	// (the most recent load-bearing records) and NEVER more; every
	// slot it does not use returns to the routine tier.
	// =================================================================

	it("W3-01: for overflow by ONE, exactly ONE record is reclaimed — including in an all-anomalous capsule", () => {
		resetCompletionIncidentRecorderForTests()
		resetCompletionIncidentRecorderBounds()
		setCompletionIncidentFlightRecorderEnabled(true)
		// A small cap makes the arithmetic observable.
		setCompletionIncidentRecorderBounds({
			capsuleRecordCap: 4,
			globalRecordCap: 1000,
			anomalousCapsuleRetention: 2,
			anomalousRecordRetention: 2,
		})

		// FIVE load-bearing records against a cap of FOUR: the overflow
		// is exactly ONE.
		for (let i = 0; i < 5; i += 1) {
			record("task-w3-01", "held", i + 1)
		}

		const capsule = getCompletionIncidentCapsuleForTask("task-w3-01")
		const stats = getCompletionIncidentRecorderStats()

		// EXACT RETAINED CARDINALITY: the capsule never exceeds its cap.
		expect(capsule?.records.length ?? 0).toBe(4)

		// ACCURATE LOSS ACCOUNTING: exactly ONE record was reclaimed.
		expect(stats.capsuleDroppedRecords).toBe(1)

		// NEWEST-RECORD CONSERVATION: the oldest anomaly is the one
		// reclaimed; the four most recent survive.
		expect(capsule?.records.map((r) => r.epoch)).toEqual([2, 3, 4, 5])
	})

	it("W3-02: the anomaly tier does not cause otherwise usable capacity to be discarded", () => {
		resetCompletionIncidentRecorderForTests()
		resetCompletionIncidentRecorderBounds()
		setCompletionIncidentFlightRecorderEnabled(true)
		setCompletionIncidentRecorderBounds({
			capsuleRecordCap: 4,
			globalRecordCap: 1000,
			anomalousCapsuleRetention: 2,
			anomalousRecordRetention: 2,
		})

		// FOUR load-bearing records and FOUR routine records against a
		// cap of FOUR. Under the delivered repair the anomaly tier took
		// every slot and ALL routine evidence was discarded — the
		// destructive over-trim.
		for (let i = 0; i < 4; i += 1) {
			record("task-w3-02", "held", i + 1)
		}
		for (let i = 0; i < 4; i += 1) {
			record("task-w3-02", "progress", 100 + i)
		}

		const capsule = getCompletionIncidentCapsuleForTask("task-w3-02")
		const outcomes = capsule?.records.map((r) => r.outcome) ?? []

		// EXACT RETAINED CARDINALITY: the cap is filled, not exceeded.
		expect(capsule?.records.length ?? 0).toBe(4)

		// The anomaly tier is a bounded RESERVATION of 2 slots, so the
		// routine tier is funded with the other 2 — otherwise usable
		// capacity is NOT discarded.
		expect(outcomes.filter((o) => o === "held").length).toBe(2)
		expect(outcomes.filter((o) => o === "progress").length).toBe(2)

		// ACCURATE LOSS ACCOUNTING: 4 of the 8 records were reclaimed.
		expect(getCompletionIncidentRecorderStats().capsuleDroppedRecords).toBe(4)
	})

	it("W3-03: anomaly protection against routine flooding — the reservation survives, and the newest records are conserved", () => {
		resetCompletionIncidentRecorderForTests()
		resetCompletionIncidentRecorderBounds()
		setCompletionIncidentFlightRecorderEnabled(true)
		setCompletionIncidentRecorderBounds({
			capsuleRecordCap: 4,
			globalRecordCap: 1000,
			anomalousCapsuleRetention: 2,
			anomalousRecordRetention: 2,
		})

		// ROUTINE FLOODING around two anomalies: the anomalies must
		// survive, and the NEWEST routine record must survive too.
		const sequence: Array<[string, number]> = [
			["progress", 1],
			["held", 2],
			["progress", 3],
			["held", 4],
			["progress", 5],
			["progress", 6],
			["progress", 7],
		]
		for (const [outcome, epoch] of sequence) {
			record("task-w3-03", outcome, epoch)
		}

		const capsule = getCompletionIncidentCapsuleForTask("task-w3-03")
		const outcomes = capsule?.records.map((r) => r.outcome) ?? []
		const epochs = capsule?.records.map((r) => r.epoch) ?? []

		// EXACT RETAINED CARDINALITY.
		expect(capsule?.records.length ?? 0).toBe(4)

		// ANOMALY PROTECTION: both load-bearing records survived the
		// routine flooding.
		expect(outcomes).toContain("held")
		expect(outcomes.filter((o) => o === "held").length).toBe(2)

		// NEWEST-RECORD CONSERVATION: the newest record survives.
		expect(epochs).toContain(7)

		// And the retained set is the MOST RECENT of each tier.
		expect(Math.max(...epochs)).toBe(7)
	})

	it("W3-04: GLOBAL-CAP CONSERVATION — the total record count never exceeds the global cap", () => {
		resetCompletionIncidentRecorderForTests()
		resetCompletionIncidentRecorderBounds()
		setCompletionIncidentFlightRecorderEnabled(true)
		setCompletionIncidentRecorderBounds({
			capsuleRecordCap: 8,
			globalRecordCap: 12,
			anomalousCapsuleRetention: 2,
			capsuleCap: 16,
		})

		// Three capsules, each flooded with anomalies and routine
		// records. The GLOBAL cap is 12.
		for (const taskId of ["task-w3-04-a", "task-w3-04-b", "task-w3-04-c"]) {
			for (let i = 0; i < 6; i += 1) {
				record(taskId, "held", i + 1)
				record(taskId, "progress", 100 + i)
			}
		}

		const stats = getCompletionIncidentRecorderStats()
		// GLOBAL-CAP CONSERVATION: the total never exceeds the cap.
		expect(stats.totalRecords).toBeLessThanOrEqual(12)

		// ACCURATE LOSS ACCOUNTING: the loss is counted.
		expect(stats.capsuleDroppedRecords + stats.evictedRecords).toBeGreaterThan(0)
	})
})
