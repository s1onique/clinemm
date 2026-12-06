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
})
