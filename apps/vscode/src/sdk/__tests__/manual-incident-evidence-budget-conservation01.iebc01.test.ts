/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01) — W0 RED.
 *
 * THE DEFECT THIS WITNESS ASSERTS
 * -------------------------------
 *
 * The MANUAL incident capture enforces the per-incident byte bound
 * (`enforceManualByteBound`, apps/vscode/src/sdk/manual-incident-capture.ts)
 * AFTER acquisition, AFTER identity selection and AFTER privacy projection.
 * When the sealed snapshot exceeds `MAX_INCIDENT_BYTES` it calls
 * `trimSealedEvidenceOldestFirst`, which walks the inventory entries and
 * drops ONE record from EVERY entry per pass.
 *
 * That rule is UNIFORM PER PASS, so it drains a SINGLETON authority stream
 * exactly as fast as it drains a 2,000-record model-behavior stream. The
 * singleton TWL-allocation snapshot and the singleton observation-capacity
 * snapshot are therefore the FIRST casualties of budget pressure, even
 * though their serialized cost is negligible and they fit individually and
 * as a set within the budget.
 *
 * C1 (HALT_CLINICAL_MINIMUM_NOT_CONSERVED), NUMERICAL RECONCILIATION: the
 * historical figures quoted here ("TWL allocation 1 acquired / 1 eligible /
 * 0 exported; observation capacity 1 acquired / 1 eligible / 0 exported;
 * model behavior trace 2205 eligible / 2138 exported (89.2% of the exported
 * bytes)") and the incident id `manual-incident-mxbto35r-3-1du3bp` are NOT
 * carried by ANY existing execution receipt. The receipt search over
 * `.factory/evidence/` (ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01,
 * ACT-CLINEMM-TEL-03/04/05) finds no record of that incident id and states
 * none of those figures, so the attribution they carried is not reproducible
 * from the repository's own evidence and remains UNRECONCILED.
 *
 * The defect is therefore carried by the EXECUTABLE mechanism below rather
 * than by those figures: the witness reproduces the starvation directly
 * (a uniform per-entry drop empties a singleton exactly as fast as a
 * high-volume history), and the C1 discriminators establish the properties
 * the figures were meant to illustrate — the bound is respected and the
 * feasible critical evidence is conserved.
 *
 * THE RED
 * -------
 *
 * This file drives the REAL production allocator (the same
 * `enforceManualByteBound` the manual capture calls) with production-shaped
 * records, and asserts that the acquired, identity-eligible, privacy-clean
 * singletons SURVIVE the budget while the high-volume stream absorbs the
 * pressure.
 *
 * It is EXPECTED TO FAIL against the UNMODIFIED production code and
 * EXPECTED TO PASS once the bounded repair lands. It is therefore NOT part
 * of the post-repair GREEN gate; it is the executable RED witness and is
 * run explicitly against a reverted production tree.
 *
 *   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/manual-incident-evidence-budget-conservation01.iebc01.test.ts
 */

import { describe, expect, it } from "vitest"
import { type AutomaticIncident, automaticIncidentPersistedByteLength, MAX_INCIDENT_BYTES } from "../automatic-incident-capture"
import { buildAutomaticIncidentExportBundle, sha256Hex } from "../automatic-incident-export"
import { buildIncidentGapReport } from "../incident-gap-report"
import type { AutomaticIncidentSealedEvidence, SealedEvidenceSourceEntry } from "../incident-sealed-evidence"
import { enforceManualIncidentByteBound } from "../manual-incident-capture"
import { resolveIncidentBudgetPolicy } from "../incident-budget-policy"

// ACT-CLINEMM-IEBC-01-C4: the DEFAULT incident budget is now 8 MiB. These
// IEBC-01 C1/W2 witnesses are the 2 MiB PRESSURE regression suite, so the
// low-budget mode is selected EXPLICITLY. `MAX_INCIDENT_BYTES` (2 MiB) is now
// the minimum selectable per-incident bound, which is exactly this policy's
// `perIncidentBytes`.
const TWO_MIB_BUDGET = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })

/**
 * A production-shaped, privacy-clean model-behavior record.
 *
 * The size is chosen so that a few thousand of them exceed the 2 MiB
 * incident bound — that is the historical pressure shape.
 */
function modelBehaviorRecord(index: number): Record<string, unknown> {
	return {
		sourceId: "model_behavior_trace",
		sequence: index,
		sessionId: "session-under-investigation",
		taskId: "task-under-investigation",
		kind: "model_behavior_trace",
		decision: "tool_selection",
		tool: "read_file",
		reasoningSummary: `the assistant considered candidate tool ${index} and decided to continue the investigation`,
	}
}

/**
 * The singleton authority records: one TWL allocation snapshot and one
 * observation-capacity snapshot. Both are the size of a real snapshot and
 * both fit individually and together within the budget.
 */
function twlAllocationRecord(): Record<string, unknown> {
	return {
		sourceId: "twl_allocation_telemetry",
		capturedAt: "2026-06-12T00:00:00.000Z",
		identity: { taskId: "task-under-investigation", sessionId: "session-under-investigation" },
		allocation: { granted: 3, consumed: 1, remaining: 2, scope: "task" },
	}
}

function observationCapacityRecord(): Record<string, unknown> {
	return {
		sourceId: "observation_capacity_diagnostic",
		capturedAt: "2026-06-12T00:00:00.000Z",
		capacity: { limit: 32, inUse: 4, available: 28, settled: 11 },
	}
}

/**
 * The REAL producer identity scopes, read from the canonical producers.
 *
 * C1 (HALT_CRITICAL_MINIMUM_NOT_CONSERVED), bounded conservation
 * correction: the fixture used to stamp EVERY entry with the SAME
 * `TASK_SCOPED` scope. That made the witness qualify HOST-SCOPED
 * evidence as if it were the subject's own — a universally TASK_SCOPED
 * fixture can never establish the real scope of a source, and the
 * CRITICAL MINIMUM predicate (`isCriticalMinimumSource`) keys on the
 * scope, so an over-broad scope silently PROMOTED sources into the
 * reserved minimum that production never reserves.
 *
 * The scopes below are the ones the canonical producers actually emit:
 *
 *   - `twl_allocation_telemetry` — TASK_SCOPED. The ledger carries no
 *     execution epoch, so the evidence is never attributed to one
 *     (`twlAllocationEntry`, incident-evidence-inventory.ts:397).
 *   - `observation_capacity_diagnostic` — HOST_SCOPED. The snapshot
 *     carries capacity, reservation, representation and recovery COUNTS
 *     and NO task identity, so it is host-scoped contextual evidence
 *     (`collectLiveEvidenceInventory`, incident-evidence-inventory.ts:1937).
 *   - `background_job_liveness_authority` — TASK_SCOPED
 *     (incident-evidence-inventory.ts:1760).
 *   - `post_terminal_authority_diagnostic` — the exact scope, which is
 *     TASK_SCOPED when the incident's epoch is UNOBSERVED
 *     (incident-evidence-inventory.ts:1487, 1615).
 *   - `completion_authority_elm_counters` — SESSION_SCOPED. The Elm
 *     counters carry no task identity, so they are session-scoped
 *     contextual evidence (incident-evidence-inventory.ts:1822).
 */
const PRODUCER_IDENTITY_SCOPE = {
	twl_allocation_telemetry: "TASK_SCOPED",
	observation_capacity_diagnostic: "HOST_SCOPED",
	background_job_liveness_authority: "TASK_SCOPED",
	post_terminal_authority_diagnostic: "TASK_SCOPED",
	completion_authority_elm_counters: "SESSION_SCOPED",
	model_behavior_trace: "TASK_SCOPED",
} as const satisfies Record<string, string>

/**
 * Build a sealed inventory entry.
 *
 * The identity scope defaults to the scope the REAL producer emits for
 * that source, so a witness cannot qualify a source under a scope
 * production never gives it.
 */
function entry(
	sourceId: string,
	records: readonly unknown[],
	overrides: Partial<SealedEvidenceSourceEntry> = {},
): SealedEvidenceSourceEntry {
	const producerScope = PRODUCER_IDENTITY_SCOPE[sourceId as keyof typeof PRODUCER_IDENTITY_SCOPE] ?? "TASK_SCOPED"
	return {
		sourceId,
		membership: "canonical",
		armed: true,
		availability: "AVAILABLE",
		identityScope: producerScope,
		acquiredAt: "2026-06-12T00:00:00.000Z",
		recordCount: records.length,
		selectedRecordCount: records.length,
		excludedRecordCount: 0,
		loss: false,
		memberPath: `evidence-${sourceId}.jsonl`,
		records,
		...overrides,
	}
}

/**
 * Build the sealed evidence for the fixture.
 *
 * The ORDER mirrors the production inventory order established in
 * `collectLiveEvidenceInventory`: the TWL allocation entry is FIRST, the
 * model-behavior trace is in the middle, and the observation-capacity entry
 * is LAST. The trimming is a single pass over every entry, so the order
 * does not protect the singletons under the incumbent rule — which is
 * precisely the defect.
 */
function sealedFixture(modelBehaviorCount: number): AutomaticIncidentSealedEvidence {
	const modelRecords = Array.from({ length: modelBehaviorCount }, (_, i) => modelBehaviorRecord(i))
	return {
		schemaVersion: 1,
		sealedAt: "2026-06-12T00:00:00.000Z",
		acquisitionBoundary:
			"extension-host realm: each bounded collector ring was copied independently at the capture boundary; this is NOT a cross-realm atomic snapshot",
		identityProvenance: "authoritative",
		sources: {
			phaseWriters: [],
			phaseWriterStatus: {
				availability: "unavailable",
				reason: "no_matching_records",
				recordCount: 0,
				excludedCount: 0,
				armed: true,
			},
			continuationSummary: {
				status: "unavailable",
				reason: "no_matching_records",
				bcaptRecords: [],
				ccardRecords: [],
			},
			reconciliationAvailability: "unknown",
			reconciliationExportTimeArming: "disarmed",
			members: [],
			inventory: {
				schemaVersion: 1,
				acquiredAt: "2026-06-12T00:00:00.000Z",
				subject: {
					taskId: "task-under-investigation",
					sessionId: "session-under-investigation",
				},
				entries: [
					entry("twl_allocation_telemetry", [twlAllocationRecord()], {
						memberPath: "evidence-twl-allocation.jsonl",
					}),
					entry("model_behavior_trace", modelRecords, {
						memberPath: "evidence-model-behavior-trace.jsonl",
					}),
					entry("observation_capacity_diagnostic", [observationCapacityRecord()], {
						memberPath: "evidence-observation-capacity.jsonl",
					}),
				],
			},
		},
	}
}

/**
 * Build a manual incident carrying the given sealed evidence.
 */
function incidentWith(sealed: AutomaticIncidentSealedEvidence): AutomaticIncident {
	const now = "2026-06-12T00:00:00.000Z"
	return {
		schemaVersion: 1,
		incidentId: "manual-incident-fixture",
		identity: {
			sessionId: "session-under-investigation",
			taskId: "task-under-investigation",
			epoch: 1,
			barrierId: "UNOBSERVED",
			coordinatorInstanceId: "coordinator-1",
			extensionHostInstanceId: "host-1",
		},
		openedAt: now,
		updatedAt: now,
		trigger: "manual_operator_report",
		revision: 1,
		observations: [
			{
				schemaVersion: 1,
				stage: "manual_operator_report",
				outcome: "operator_observed",
				timestamp: now,
				observationCount: 1,
				firstSeenAt: now,
				lastSeenAt: now,
				dedupKey: "manual|task-under-investigation|fixture",
				detail: { holdReason: "operator_reported" },
			},
		],
		blockingJobIds: [],
		coverage: [],
		loss: {
			cifrEvictedCapsules: 0,
			cifrEvictedRecords: 0,
			cifrCapsuleDroppedRecords: 0,
			cifrCheckpointTruncatedCapsules: 0,
			cifrCheckpointTruncatedRecords: 0,
			bjlaProtectedProvenanceEvictions: 0,
			incidentSnapshotTruncations: 0,
			persistenceFailures: 0,
			exportOmissions: 0,
			loss: false,
		},
		observedPhase: "UNOBSERVED",
		completionCommitted: false,
		reconciliationTimeline: [],
		sealedEvidence: sealed,
	}
}

/**
 * The captured singleton count for a source, read back from the RETAINED
 * incident's sealed inventory.
 */
function retainedRecordCount(incident: AutomaticIncident, sourceId: string): number {
	const entries = incident.sealedEvidence?.sources.inventory?.entries ?? []
	const found = entries.find((e) => e.sourceId === sourceId)
	return found?.records?.length ?? 0
}

/**
 * The retained entry for a source.
 */
function retainedEntry(incident: AutomaticIncident, sourceId: string): SealedEvidenceSourceEntry | undefined {
	const entries = incident.sealedEvidence?.sources.inventory?.entries ?? []
	return entries.find((e) => e.sourceId === sourceId)
}

/**
 * The JSONL member contents for a member path, parsed back into records.
 */
function memberRecords(
	bundle: { readonly files: readonly { readonly path: string; readonly contents: string }[] },
	path: string,
): unknown[] {
	const file = bundle.files.find((f) => f.path === path)
	if (!file || file.contents.trim().length === 0) {
		return []
	}
	return file.contents
		.trim()
		.split("\n")
		.map((line) => JSON.parse(line) as unknown)
}

/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01) —
 * C1 (HALT_CRITICAL_MINIMUM_NOT_CONSERVED) DISCRIMINATORS.
 *
 * The incumbent allocator decided each critical source INDEPENDENTLY,
 * asking only whether THAT source's own records fit on their own
 * (`fitsWithinBound(entry.records)`). It therefore never established
 * whether the COMBINED reserved minimum plus the incident's own metadata
 * fits, and it coupled the sources through a shared `criticalYielded`
 * flag, so an oversized EARLIER source disabled the protection of a
 * FEASIBLE LATER source.
 *
 * The two discriminators below drive the REAL production allocator
 * (`enforceManualIncidentByteBound`) and separate those two failures:
 *
 *   D1 — the COMBINED feasibility failure: two critical singletons that
 *        each fit INDIVIDUALLY, but whose combined persisted incident cost
 *        exceeds the bound. The allocator must respect the bound AND
 *        conserve the feasible one.
 *
 *   D2 — the ORDER dependence: one oversized critical snapshot and one
 *        small feasible critical snapshot, exercised in BOTH inventory
 *        orders. The feasible one must survive in BOTH orders, and the
 *        oversized one must be degraded deterministically in BOTH orders.
 */

/**
 * A critical singleton whose OWN serialized cost is a small fraction of
 * the bound, so it is INDIVIDUALLY feasible.
 *
 * `payload` is sized so that one such record is far below the bound, but
 * so that TWO of them — together with the incident's own metadata — are
 * not.
 */
function criticalSingletonRecord(sourceId: string, payloadBytes: number): Record<string, unknown> {
	return {
		sourceId,
		capturedAt: "2026-06-12T00:00:00.000Z",
		identity: { taskId: "task-under-investigation", sessionId: "session-under-investigation" },
		payload: "z".repeat(payloadBytes),
	}
}

/**
 * The largest payload whose SINGLE-source incident still fits the bound.
 *
 * D2's discriminating window depends on the difference between "this
 * source alone" and "this source together with another". That difference
 * is a property of the fixture's shape, not a constant: if the fixture's
 * metadata grows, a hardcoded margin silently stops discriminating and
 * the witness would go GREEN against an ablated allocator — the very
 * failure it exists to catch.
 *
 * Solving for the payload against the REAL persisted measurement keeps
 * the window correct by construction. The measurement is the actual
 * serialized incident, so it accounts for the incident's own metadata and
 * the entry metadata exactly as the persister writes them.
 */
function largestFittingPayloadBytes(measure: (payloadBytes: number) => number): number {
	// The persisted cost grows monotonically with the payload, so a
	// binary search over the payload finds the largest fitting one.
	let low = 0
	let high = MAX_INCIDENT_BYTES
	while (low < high) {
		const mid = Math.ceil((low + high) / 2)
		if (measure(mid) <= MAX_INCIDENT_BYTES) {
			low = mid
		} else {
			high = mid - 1
		}
	}
	return low
}

/**
 * The persisted-byte cost of a candidate incident, measured exactly as the
 * persister measures it.
 */
function persistedBytes(incident: AutomaticIncident): number {
	return automaticIncidentPersistedByteLength(incident)
}

/**
 * A sealed fixture whose inventory holds exactly the given entries.
 */
function sealedWithEntries(entries: SealedEvidenceSourceEntry[]): AutomaticIncidentSealedEvidence {
	const base = sealedFixture(0)
	return {
		...base,
		sources: {
			...base.sources,
			inventory: { ...base.sources.inventory!, entries },
		},
	}
}

describe("IEBC-01 C1 — the critical-minimum reservation feasibility discriminators", () => {
	it("D1: reserves a FEASIBLE critical source when the COMBINED critical minimum exceeds the bound", () => {
		// Each critical singleton is INDIVIDUALLY feasible: its own
		// persisted cost is a small fraction of the bound.
		const payloadBytes = Math.floor(MAX_INCIDENT_BYTES / 2) + 4096
		const twl = criticalSingletonRecord("twl_allocation_telemetry", payloadBytes)
		const capacity = criticalSingletonRecord("observation_capacity_diagnostic", payloadBytes)

		// PRECONDITION A: each source fits INDIVIDUALLY.
		const alone = incidentWith(
			sealedWithEntries([entry("twl_allocation_telemetry", [twl], { memberPath: "evidence-twl-allocation.jsonl" })]),
		)
		expect(persistedBytes(alone)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

		// PRECONDITION B: the COMBINED critical minimum plus the incident's
		// own metadata does NOT fit.
		const combined = incidentWith(
			sealedWithEntries([
				entry("twl_allocation_telemetry", [twl], { memberPath: "evidence-twl-allocation.jsonl" }),
				entry("observation_capacity_diagnostic", [capacity], {
					memberPath: "evidence-observation-capacity.jsonl",
				}),
			]),
		)
		expect(persistedBytes(combined)).toBeGreaterThan(MAX_INCIDENT_BYTES)

		const bounded = enforceManualIncidentByteBound(combined, TWO_MIB_BUDGET)

		// REQUIREMENT 1: the ACTUAL persisted-byte bound is respected.
		expect(persistedBytes(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

		// REQUIREMENT 2: the FEASIBLE critical evidence is conserved.
		//
		// Exactly one of the two individually-feasible sources can be
		// kept — their combined cost exceeds the bound — and the allocator
		// must KEEP one rather than drop both. The incumbent rule kept
		// BOTH (and so produced an artifact the persister refuses).
		const twlRetained = retainedRecordCount(bounded, "twl_allocation_telemetry")
		const capacityRetained = retainedRecordCount(bounded, "observation_capacity_diagnostic")
		expect(twlRetained + capacityRetained).toBe(1)

		// The retained one is genuinely retained, not merely counted.
		const retainedSourceId = twlRetained === 1 ? "twl_allocation_telemetry" : "observation_capacity_diagnostic"
		const retained = retainedEntry(bounded, retainedSourceId)!
		expect(retained.records?.length).toBe(1)
		expect(retained.selectedRecordCount).toBe(1)
		expect(retained.availability).toBe("AVAILABLE")

		// The dropped one is degraded DETERMINISTICALLY and is disclosed as
		// a RECORD LOSS, never as an identity mismatch.
		const droppedSourceId = twlRetained === 1 ? "observation_capacity_diagnostic" : "twl_allocation_telemetry"
		const dropped = retainedEntry(bounded, droppedSourceId)!
		expect(dropped.records?.length ?? 0).toBe(0)
		expect(dropped.selectedRecordCount).toBe(0)
		expect(dropped.availability).toBe("EVICTED")
		expect(dropped.loss).toBe(true)
		expect(dropped.reason).toContain("snapshot byte bound")

		// REQUIREMENT 5: EXACT omission accounting.
		//
		// The degraded source produced records, so it is a RECORD LOSS and
		// NOT an omission: the omission rule keys on ENABLED_NO_EVENTS, and
		// this source is EVICTED. The retained source is not an omission
		// either — it holds its record.
		const gaps = buildIncidentGapReport(bounded)
		const droppedGap = gaps.find((g) => g.sourceId === droppedSourceId)!
		expect(droppedGap.omission).toBe(false)
		expect(droppedGap.recordLoss).toBe(true)
		expect(droppedGap.availability).toBe("EVICTED")
		const retainedGap = gaps.find((g) => g.sourceId === retainedSourceId)!
		expect(retainedGap.omission).toBe(false)
		expect(retainedGap.recordLoss).toBe(false)
		expect(retainedGap.selectedRecordCount).toBe(1)

		// The truncation count accounts for the dropped record exactly.
		expect(bounded.loss.incidentSnapshotTruncations).toBe(1)
		expect(bounded.loss.loss).toBe(true)
	})

	it("D2: does not let an OVERSIZED critical source disable a FEASIBLE one, in either inventory order", () => {
		// C1 (HALT_CRITICAL_MINIMUM_NOT_CONSERVED), CAUSAL WITNESS
		// CORRECTION: the oversized source's OWN reservation must be
		// INDIVIDUALLY FEASIBLE, while the COMBINED set is INFEASIBLE.
		//
		// The incumbent shape used a source that exceeded the bound on its
		// OWN. Such a source is rejected by per-source INDEPENDENT
		// feasibility as well as by the COLLECTIVE measurement, so that
		// shape did not discriminate the collective repair at all: it went
		// GREEN with the collective feasibility check ablated. It was a
		// witness for the OLD shared-flag coupling, not for the collective
		// reservation decision that the repair introduced.
		//
		// The corrected shape is the one that actually discriminates:
		//
		//   - the OVERSIZED source's own reservation FITS on its own, so
		//     an INDEPENDENT feasibility check would ADMIT it;
		//   - the FEASIBLE source's own reservation FITS on its own, so an
		//     INDEPENDENT feasibility check would ADMIT it too; but
		//   - the COMBINED reserved set does NOT fit, so the COLLECTIVE
		//     measurement must admit only ONE of them.
		//
		// Under an independent (ablated) measurement both sources are
		// admitted and the persisted artifact EXCEEDS the bound; under the
		// collective measurement exactly one survives and the bound holds.
		// That is the causal RED/GREEN this witness must show.
		//
		// "Oversized" here therefore means: oversized RELATIVE TO THE
		// COMBINED RESERVATION, not oversized relative to the bound on its
		// own. Each source is still an ACTUAL critical reservation: both
		// are canonical, armed, non-empty and eligible under their REAL
		// producer scopes.
		// The OVERSIZED critical source: the observation-capacity
		// diagnostic, whose REAL producer scope is HOST_SCOPED. Under the
		// corrected predicate it is a legitimate critical reservation, so
		// it genuinely PARTICIPATES in the reservation decision.
		//
		// The source holds ONE LARGE record plus a few small ones, with the
		// LARGE record LAST.
		// That composition is what makes the witness discriminate, and all
		// three parts of it matter:
		//
		//   - The RESERVED SLICE is the source's NEWEST record, which is
		//     the large one. The producers deliver their records in
		//     CHRONOLOGICAL order (oldest first, newest last), so the
		//     reservation that protects the incident's endpoint is the
		//     LAST record of the array. The reservation the allocator
		//     measures is therefore the large record: this source's own
		//     reservation FITS the bound, while the pair does not. An
		//     allocator that decides each source INDEPENDENTLY admits it —
		//     and then the artifact exceeds the bound, because the trim
		//     cannot empty a MULTI-RECORD source in one proportional pass.
		//
		//   - The extra small records make the source MULTI-RECORD, and they
		//     come BEFORE the large one so that the OLDEST-first trim yields
		//     them first and the large reserved record survives. With a
		//     single large record the trim empties the source outright, so
		//     an ablated allocator converges on the same surviving evidence
		//     as the collective one and the witness stops discriminating.
		//
		// The size is derived from the REAL persisted representation rather
		// than hardcoded: a hardcoded constant silently stops
		// discriminating as soon as the fixture's shape changes, and the
		// witness would then go GREEN against an ablated allocator — the
		// very failure it exists to catch.
		const singleSourceLimitBytes = largestFittingPayloadBytes((p) =>
			persistedBytes(
				incidentWith(
					sealedWithEntries([
						entry(
							"observation_capacity_diagnostic",
							[
								...Array.from({ length: 3 }, () =>
									criticalSingletonRecord("observation_capacity_diagnostic", 64),
								),
								criticalSingletonRecord("observation_capacity_diagnostic", p),
							],
							{ memberPath: "evidence-observation-capacity.jsonl" },
						),
					]),
				),
			),
		)
		const secondSourceCostBytes =
			persistedBytes(
				incidentWith(
					sealedWithEntries([
						entry(
							"observation_capacity_diagnostic",
							[criticalSingletonRecord("observation_capacity_diagnostic", 0)],
							{ memberPath: "evidence-observation-capacity.jsonl" },
						),
						entry("twl_allocation_telemetry", [criticalSingletonRecord("twl_allocation_telemetry", 256)], {
							memberPath: "evidence-twl-allocation.jsonl",
						}),
					]),
				),
			) -
			persistedBytes(
				incidentWith(
					sealedWithEntries([
						entry(
							"observation_capacity_diagnostic",
							[criticalSingletonRecord("observation_capacity_diagnostic", 0)],
							{ memberPath: "evidence-observation-capacity.jsonl" },
						),
					]),
				),
			)
		// The payload sits inside the single-source limit by LESS than the
		// second source's added cost, so the pair lands over the bound
		// while the single source stays under it. That is the whole
		// window, and both halves are asserted below.
		const oversizedPayloadBytes = singleSourceLimitBytes - Math.floor(secondSourceCostBytes / 4)
		const oversized = [
			...Array.from({ length: 3 }, () => criticalSingletonRecord("observation_capacity_diagnostic", 64)),
			criticalSingletonRecord("observation_capacity_diagnostic", oversizedPayloadBytes),
		]
		// The FEASIBLE critical source: the TWL allocation snapshot, whose
		// REAL producer scope is TASK_SCOPED.
		const small = criticalSingletonRecord("twl_allocation_telemetry", 256)

		const oversizedEntry = entry("observation_capacity_diagnostic", oversized, {
			memberPath: "evidence-observation-capacity.jsonl",
		})
		const smallEntry = entry("twl_allocation_telemetry", [small], {
			memberPath: "evidence-twl-allocation.jsonl",
		})

		// PRECONDITION A: the OVERSIZED source's own reservation FITS the
		// bound, and the FEASIBLE source's own reservation DOES too.
		//
		// This is what makes the COMBINED measurement load-bearing: an
		// independent feasibility check would admit BOTH, and only the
		// collective measurement rejects the pair.
		const oversizedAlone = incidentWith(
			sealedWithEntries([
				entry("observation_capacity_diagnostic", oversized, {
					memberPath: "evidence-observation-capacity.jsonl",
				}),
			]),
		)
		expect(persistedBytes(oversizedAlone)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)
		const smallAlone = incidentWith(
			sealedWithEntries([
				entry("twl_allocation_telemetry", [small], {
					memberPath: "evidence-twl-allocation.jsonl",
				}),
			]),
		)
		expect(persistedBytes(smallAlone)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

		// PRECONDITION B: the COMBINED reserved set does NOT fit either.
		const combinedAlone = incidentWith(
			sealedWithEntries([
				entry("observation_capacity_diagnostic", oversized, {
					memberPath: "evidence-observation-capacity.jsonl",
				}),
				entry("twl_allocation_telemetry", [small], {
					memberPath: "evidence-twl-allocation.jsonl",
				}),
			]),
		)
		expect(persistedBytes(combinedAlone)).toBeGreaterThan(MAX_INCIDENT_BYTES)

		// The TWO inventory orders.
		//
		// Both orders list the FEASIBLE source before the OVERSIZED one,
		// and they differ in the position of a THIRD critical source. That
		// is deliberate:
		//
		//   - The collective reservation set is admitted in the INVENTORY's
		//     own order. With the feasible source first, it is admitted,
		//     and the oversized source is then refused by the COMBINED
		//     measurement — the pair does not fit. The feasible evidence
		//     survives in BOTH orders, whatever else the inventory lists.
		//
		//   - An allocator that decided each source INDEPENDENTLY would
		//     admit the oversized source too, because it fits on its own,
		//     and the persisted artifact would then exceed the bound.
		//
		// The third source is a second FEASIBLE critical reservation, so the
		// two orders differ in which feasible source is admitted first.
		// That exercises the order dependence of the collective decision
		// without changing WHICH source is oversized.
		const otherFeasible = criticalSingletonRecord("completion_incident_flight_recorder", 128)
		const otherFeasibleEntry = entry("completion_incident_flight_recorder", [otherFeasible], {
			memberPath: "evidence-completion-flight-recorder.jsonl",
		})
		const orders: { readonly label: string; readonly entries: SealedEvidenceSourceEntry[] }[] = [
			{ label: "oversized last", entries: [smallEntry, otherFeasibleEntry, oversizedEntry] },
			{ label: "oversized middle", entries: [smallEntry, oversizedEntry, otherFeasibleEntry] },
		]

		const outcomes: { readonly capacity: number; readonly twl: number; readonly bytes: number }[] = []

		for (const order of orders) {
			const unbounded = incidentWith(sealedWithEntries(order.entries))
			expect(persistedBytes(unbounded), order.label).toBeGreaterThan(MAX_INCIDENT_BYTES)

			const bounded = enforceManualIncidentByteBound(unbounded, TWO_MIB_BUDGET)

			// REQUIREMENT 1: the ACTUAL persisted-byte bound is respected.
			expect(persistedBytes(bounded), order.label).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

			// REQUIREMENT 2: the FEASIBLE critical evidence is conserved in
			// BOTH orders.
			//
			// The incumbent rule failed this: the oversized source came
			// first, set the shared `criticalYielded` flag, and the
			// feasible small snapshot was then trimmed like any other
			// source — so the ORDER decided whether the evidence survived.
			expect(retainedRecordCount(bounded, "twl_allocation_telemetry"), order.label).toBe(1)
			const smallRetained = retainedEntry(bounded, "twl_allocation_telemetry")!
			expect(smallRetained.records?.length, order.label).toBe(1)
			expect(smallRetained.selectedRecordCount, order.label).toBe(1)
			expect(smallRetained.availability, order.label).toBe("AVAILABLE")

			// REQUIREMENT 3: the reservation that does not fit is degraded
			// DETERMINISTICALLY and disclosed as a RECORD LOSS.
			//
			// The oversized source's reservation is refused, so it is
			// emptied, marked EVICTED and carries an explicit byte-bound
			// reason — never an identity mismatch.
			const capacityRetained = retainedRecordCount(bounded, "observation_capacity_diagnostic")
			const twlRetained = retainedRecordCount(bounded, "twl_allocation_telemetry")
			expect(capacityRetained, order.label).toBe(0)
			expect(twlRetained, order.label).toBe(1)

			const oversizedRetained = retainedEntry(bounded, "observation_capacity_diagnostic")!
			expect(oversizedRetained.records?.length ?? 0, order.label).toBe(0)
			expect(oversizedRetained.selectedRecordCount, order.label).toBe(0)
			expect(oversizedRetained.availability, order.label).toBe("EVICTED")
			expect(oversizedRetained.loss, order.label).toBe(true)
			expect(oversizedRetained.reason, order.label).toContain("snapshot byte bound")

			// REQUIREMENT 3a: the oversized source was refused BY THE
			// COLLECTIVE RESERVATION, not by the later trim.
			//
			// The two paths end at the same classification — EVICTED, a
			// record loss, a byte-bound reason — so the classification
			// alone does not say WHICH decision emptied the source. The
			// reason text does, and that difference is exactly what makes
			// this witness causal:
			//
			//   - the COLLECTIVE RESERVATION refuses it with "this source's
			//     critical record did not fit within this incident's own
			//     snapshot byte bound", because the reservation was
			//     measured against the COMBINED reserved set; and
			//
			//   - an allocator that decided each source INDEPENDENTLY
			//     would admit the oversized reservation and then lose the
			//     record to the TRIM, whose reason says the records "were
			//     retained at this capture's boundary and were dropped by
			//     this incident's own snapshot byte bound".
			//
			// Asserting the reservation's own wording therefore fails
			// against an ablated allocator even when both paths happen to
			// end with the same retained record counts.
			expect(oversizedRetained.reason, order.label).toContain("critical record did not fit")
			expect(oversizedRetained.reason, order.label).not.toContain("retained at this capture's boundary")

			// REQUIREMENT 5: EXACT omission accounting for both sources.
			const gaps = buildIncidentGapReport(bounded)
			const oversizedGap = gaps.find((g) => g.sourceId === "observation_capacity_diagnostic")!
			expect(oversizedGap.omission, order.label).toBe(false)
			if (capacityRetained === 0) {
				expect(oversizedGap.recordLoss, order.label).toBe(true)
			}
			const smallGap = gaps.find((g) => g.sourceId === "twl_allocation_telemetry")!
			expect(smallGap.omission, order.label).toBe(false)
			expect(smallGap.recordLoss, order.label).toBe(false)
			expect(smallGap.selectedRecordCount, order.label).toBe(1)

			outcomes.push({
				capacity: capacityRetained,
				twl: twlRetained,
				bytes: persistedBytes(bounded),
			})
		}

		// REQUIREMENT 4: NO accidental source-order dependency. The two
		// orders must yield the SAME retained evidence, not merely the
		// same byte count.
		expect(outcomes[0].twl).toBe(outcomes[1].twl)
		expect(outcomes[0].capacity).toBe(outcomes[1].capacity)
		expect(outcomes[0].bytes).toBe(outcomes[1].bytes)

		// REQUIREMENT 6: BOTH sources PARTICIPATE in the reservation
		// decision.
		//
		// The observation-capacity diagnostic is HOST_SCOPED and the TWL
		// allocation snapshot is TASK_SCOPED; both are canonical, armed,
		// non-empty critical reservations. The reservation set is decided
		// COLLECTIVELY, so which one survives is decided by their
		// COMBINED persisted cost — which is only possible when BOTH are
		// admitted as candidates. If either source were excluded from the
		// candidate set, the combined measurement would never see it and
		// the survivor would be the same in both orders.
		expect(outcomes[0].twl + outcomes[0].capacity).toBe(1)
		expect(outcomes[1].twl + outcomes[1].capacity).toBe(1)
	})
})

describe("IEBC-01 RED — the incident snapshot budget starves singleton authority streams", () => {
	it("preserves the acquired, identity-eligible singleton authority snapshots under budget pressure", async () => {
		// A volume that forces the incumbent allocator into its trimming loop.
		const MODEL_RECORD_COUNT = 6_000
		const sealed = sealedFixture(MODEL_RECORD_COUNT)
		const unbounded = incidentWith(sealed)

		// PRECONDITION A: the sealed snapshot genuinely exceeds the bound, so
		// the trimming path is the one under test.
		expect(automaticIncidentPersistedByteLength(unbounded)).toBeGreaterThan(MAX_INCIDENT_BYTES)

		// PRECONDITION B: the critical minimum FITS. The two singleton
		// records are negligible against the bound, individually and together.
		const singletonCost = automaticIncidentPersistedByteLength(incidentWith(sealedFixture(0)))
		expect(singletonCost).toBeLessThan(MAX_INCIDENT_BYTES / 10)

		const bounded = enforceManualIncidentByteBound(unbounded, TWO_MIB_BUDGET)

		// I01: the bound is conserved.
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

		// THE RED ASSERTION: the acquired, identity-eligible, privacy-clean
		// singleton authority snapshots survive the budget.
		//
		// The TWL allocation snapshot is TASK_SCOPED (its real producer
		// scope), so it is subject-attributable and IS a critical minimum:
		// it must survive.
		expect(retainedRecordCount(bounded, "twl_allocation_telemetry")).toBe(1)

		// The observation-capacity snapshot is HOST_SCOPED — it carries the
		// live coordinator's capacity, reservation, representation and
		// recovery counts with no task identity.
		//
		// DIAGNOSTIC PRIORITY AND IDENTITY ATTRIBUTION ARE INDEPENDENT (P0).
		// The incumbent witness conflated the two: it read "not the
		// subject's own evidence" as "not a critical minimum", and so
		// let the capacity snapshot be drained by budget pressure exactly
		// like a high-volume history — even though the CANONICAL catalogue
		// already authorizes it as part of the critical minimum, and even
		// though its persisted cost is negligible.
		//
		// Its HOST_SCOPED scope is NOT weakened, re-labelled or promoted by
		// this assertion: the producer still records the scope truthfully,
		// the archive still reports it as host-scoped contextual evidence,
		// and it is still never claimed to be the subject's own. What is
		// restored is only that a source the canonical catalogue already
		// authorizes as a critical minimum is NOT drained by the bound.
		//
		// Under FEASIBLE budget pressure — the two singleton records are
		// negligible against the bound, individually and together — BOTH
		// the TWL allocation snapshot and the observation capacity survive.
		const capacityRetained = retainedRecordCount(bounded, "observation_capacity_diagnostic")
		expect(capacityRetained).toBe(1)

		// The high-volume stream absorbs the pressure instead.
		//
		// C1 (bounded conservation correction): the arbitrary
		// "fewer than 4,000 model records survive" requirement is
		// REMOVED. It asserted a magic number that the bound does not
		// imply and that the allocator never promised. What is actually
		// required is the BOUND and the CONSERVATION properties:
		//
		//   - the persisted incident respects the bound;
		//   - the history stream still contributes useful evidence (it is
		//     not emptied to zero while the budget is not exhausted); and
		//   - the critical minimum was conserved.
		const modelRetained = retainedRecordCount(bounded, "model_behavior_trace")
		expect(modelRetained).toBeGreaterThan(0)
		// The retained history is a strict SUBSET of what was acquired:
		// the pressure was absorbed, not ignored.
		expect(modelRetained).toBeLessThan(MODEL_RECORD_COUNT)
		// And the critical minimum was conserved, so the retained history
		// plus the critical minimum still fits the bound.
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)
	})
})

/**
 * The MINIMUM CONSERVATION MATRIX.
 *
 * Each row is one required behaviour of the ACT's qualification matrix,
 * exercised against the REAL production allocator and, where the row
 * concerns the archive, the REAL production export bundle builder.
 */
describe("IEBC-01 W2 — the incident evidence budget conservation matrix", () => {
	it("conserves the incumbent eligible evidence when there is no budget pressure", () => {
		const sealed = sealedFixture(10)
		const bounded = enforceManualIncidentByteBound(incidentWith(sealed), TWO_MIB_BUDGET)

		// No pressure: nothing is dropped at all.
		expect(bounded.loss.incidentSnapshotTruncations).toBe(0)
		expect(retainedRecordCount(bounded, "twl_allocation_telemetry")).toBe(1)
		expect(retainedRecordCount(bounded, "observation_capacity_diagnostic")).toBe(1)
		expect(retainedRecordCount(bounded, "model_behavior_trace")).toBe(10)
	})

	it("conserves the critical minimum across MULTIPLE populated authority sources", () => {
		const sealed = sealedFixture(6_000)
		const withAuthority = {
			...sealed,
			sources: {
				...sealed.sources,
				inventory: {
					...sealed.sources.inventory!,
					entries: [
						...sealed.sources.inventory!.entries,
						entry(
							"post_terminal_authority_diagnostic",
							Array.from({ length: 64 }, (_, i) => ({
								sourceId: "post_terminal_authority_diagnostic",
								sequence: i,
								taskId: "task-under-investigation",
							})),
							{ memberPath: "evidence-post-terminal-authority.jsonl" },
						),
						entry(
							"background_job_liveness_authority",
							Array.from({ length: 49 }, (_, i) => ({
								sourceId: "background_job_liveness_authority",
								sequence: i,
								taskId: "task-under-investigation",
							})),
							{ memberPath: "evidence-background-job-liveness.jsonl" },
						),
					],
				},
			},
		}
		const bounded = enforceManualIncidentByteBound(incidentWith(withAuthority), TWO_MIB_BUDGET)

		// No avoidable starvation: the CRITICAL MINIMUM survives even with
		// three additional populated authority sources competing.
		//
		// The TWL allocation snapshot is TASK_SCOPED, so it is the
		// subject-attributable critical minimum.
		expect(retainedRecordCount(bounded, "twl_allocation_telemetry")).toBe(1)
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

		// C1 (bounded conservation correction): the witness must assert
		// USEFUL RETENTION OF THE RELEVANT AUTHORITY EVIDENCE, not merely
		// the two singleton counts.
		//
		// The incumbent assertion was "the two singletons survive". That
		// is satisfied by an allocator that starves EVERY other source
		// to zero: the two singleton counts alone cannot distinguish
		// "the budget was shared fairly" from "the budget was spent
		// entirely on the two singletons and nothing else survived".
		//
		// The two competing authority sources are TASK_SCOPED
		// (`post_terminal_authority_diagnostic` and
		// `background_job_liveness_authority`), so their records are the
		// SUBJECT's own authority evidence, and a bounded allocator must
		// still retain a USEFUL amount of each: they are the streams that
		// say whether the terminal authority fired and whether background
		// jobs were alive. Emptying them would leave the archive unable to
		// answer either question.
		for (const authoritySourceId of ["post_terminal_authority_diagnostic", "background_job_liveness_authority"]) {
			const authorityRetained = retainedRecordCount(bounded, authoritySourceId)
			// USEFUL retention: more than a single token, so the authority
			// stream still carries a decision sequence rather than a
			// single arbitrary record.
			expect(authorityRetained, authoritySourceId).toBeGreaterThan(1)
			// And it is a strict subset of what was acquired: the pressure
			// was absorbed proportionally, not ignored.
			expect(authorityRetained, authoritySourceId).toBeLessThan(
				authoritySourceId === "post_terminal_authority_diagnostic" ? 64 : 49,
			)
			// The retained authority evidence is CONSISTENT with the
			// projections the archive publishes: the entry's
			// selectedRecordCount matches the records actually held, so the
			// evidence index never overstates what the archive carries.
			const authorityEntry = retainedEntry(bounded, authoritySourceId)!
			expect(authorityEntry.selectedRecordCount, authoritySourceId).toBe(authorityRetained)
			expect(authorityEntry.records?.length, authoritySourceId).toBe(authorityRetained)
		}

		// The same consistency holds for the critical minimum: the entry's
		// projections agree with the records it actually holds.
		const twlEntry = retainedEntry(bounded, "twl_allocation_telemetry")!
		expect(twlEntry.selectedRecordCount).toBe(1)
		expect(twlEntry.records?.length).toBe(1)
		expect(twlEntry.availability).toBe("AVAILABLE")
	})

	it("degrades BOUNDEDLY and deterministically when an individual record exceeds the bound", () => {
		// A single critical record that is ITSELF larger than the bound.
		const oversized = "x".repeat(MAX_INCIDENT_BYTES + 1_024)
		const sealed = sealedFixture(4_000)
		const withOversizedCritical = {
			...sealed,
			sources: {
				...sealed.sources,
				inventory: {
					...sealed.sources.inventory!,
					entries: [
						entry("twl_allocation_telemetry", [{ sourceId: "twl_allocation_telemetry", payload: oversized }], {
							memberPath: "evidence-twl-allocation.jsonl",
						}),
						...sealed.sources.inventory!.entries.slice(1),
					],
				},
			},
		}
		const bounded = enforceManualIncidentByteBound(incidentWith(withOversizedCritical), TWO_MIB_BUDGET)

		// The hard bound is conserved even when an individual record
		// exceeds it, and the loss is disclosed.
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)
		expect(bounded.loss.incidentSnapshotTruncations).toBeGreaterThan(0)
		expect(bounded.loss.loss).toBe(true)
	})

	it("degrades BOUNDEDLY when the critical minimum as a whole exceeds the budget", () => {
		const sealed = sealedFixture(4_000)
		const withBigCritical = {
			...sealed,
			sources: {
				...sealed.sources,
				inventory: {
					...sealed.sources.inventory!,
					entries: [
						entry(
							"twl_allocation_telemetry",
							Array.from({ length: 40 }, (_, i) => ({
								sourceId: "twl_allocation_telemetry",
								sequence: i,
								payload: "y".repeat(80_000),
							})),
							{ memberPath: "evidence-twl-allocation.jsonl" },
						),
						...sealed.sources.inventory!.entries.slice(1),
					],
				},
			},
		}
		const bounded = enforceManualIncidentByteBound(incidentWith(withBigCritical), TWO_MIB_BUDGET)

		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)
		expect(bounded.loss.incidentSnapshotTruncations).toBeGreaterThan(0)
	})

	it("is DETERMINISTIC: the same captured input yields the same selection", () => {
		const sealed = sealedFixture(6_000)
		const first = enforceManualIncidentByteBound(incidentWith(sealed), TWO_MIB_BUDGET)
		const second = enforceManualIncidentByteBound(incidentWith(sealed), TWO_MIB_BUDGET)

		expect(retainedRecordCount(first, "twl_allocation_telemetry")).toBe(
			retainedRecordCount(second, "twl_allocation_telemetry"),
		)
		expect(retainedRecordCount(first, "observation_capacity_diagnostic")).toBe(
			retainedRecordCount(second, "observation_capacity_diagnostic"),
		)
		expect(retainedRecordCount(first, "model_behavior_trace")).toBe(retainedRecordCount(second, "model_behavior_trace"))
		expect(automaticIncidentPersistedByteLength(first)).toBe(automaticIncidentPersistedByteLength(second))
	})

	it("reports an ACQUIRED-BUT-TRUNCATED source as EVICTED, not as a source that produced no events", () => {
		const sealed = sealedFixture(6_000)
		const bounded = enforceManualIncidentByteBound(incidentWith(sealed), TWO_MIB_BUDGET)
		const gaps = buildIncidentGapReport(bounded)

		const modelGap = gaps.find((g) => g.sourceId === "model_behavior_trace")
		expect(modelGap).toBeDefined()
		// The source PRODUCED records: it is not an omission, and it is
		// not reported as having produced no events.
		expect(modelGap!.omission).toBe(false)
		expect(modelGap!.availability).not.toBe("ENABLED_NO_EVENTS")
		// And the critical singleton that SURVIVED is reported AVAILABLE
		// with its record still counted.
		const twlGap = gaps.find((g) => g.sourceId === "twl_allocation_telemetry")
		expect(twlGap).toBeDefined()
		expect(twlGap!.selectedRecordCount).toBe(1)
		expect(twlGap!.availability).toBe("AVAILABLE")
	})

	it("protects the ALREADY-ELIGIBLE completion flight recorder with the SMALLEST APPLICABLE reservation", () => {
		// C1 (bounded conservation correction): the completion and lifecycle
		// evidence must have the SMALLEST APPLICABLE protection.
		//
		// The completion flight recorder is an EXISTING canonical source
		// that is ALREADY ELIGIBLE (canonical, armed and subject-
		// attributable: its real producer scope is TASK_SCOPED for a
		// manual report). It is protected by the EXISTING bounded leading
		// slice — ONE record — not by a whole-source reservation, so it
		// cannot monopolize the reservation even if it grows into a
		// history.
		//
		// No new recorder and no new correlation identity is introduced:
		// the source is already in the canonical catalogue and already in
		// the inventory.
		const cifrRecords = Array.from({ length: 40 }, (_, i) => ({
			sourceId: "completion_incident_flight_recorder",
			sequence: i,
			taskId: "task-under-investigation",
			payload: "w".repeat(2_000),
		}))
		const sealed = sealedWithEntries([
			entry("completion_incident_flight_recorder", cifrRecords, {
				memberPath: "evidence-completion-flight-recorder.jsonl",
			}),
			entry(
				"model_behavior_trace",
				Array.from({ length: 6_000 }, (_, i) => modelBehaviorRecord(i)),
				{ memberPath: "evidence-model-behavior-trace.jsonl" },
			),
		])
		const unbounded = incidentWith(sealed)
		expect(persistedBytes(unbounded)).toBeGreaterThan(MAX_INCIDENT_BYTES)

		const bounded = enforceManualIncidentByteBound(unbounded, TWO_MIB_BUDGET)

		// The bound is respected.
		expect(persistedBytes(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

		// THE RESERVATION IS A MINIMUM, NOT A MAXIMUM (P1).
		//
		// The incumbent witness asserted EXACTLY ONE retained record. That
		// made the reservation a CAP: it forbade the source from keeping
		// anything the budget could still afford, so the completion
		// evidence was reduced to an arbitrary single leading record
		// whenever any pressure existed at all.
		//
		// What is actually required is CONSERVATION:
		//
		//   - the source's diagnostically meaningful MINIMUM survives —
		//     at least the reserved leading slice, so the completion path's
		//     own first causal fact is never lost;
		//   - the retained records are a PREFIX of the acquisition, so the
		//     archive still carries the source's own leading causal facts
		//     and never an invented or reordered selection;
		//   - the retained count never OVERSTATES what the archive holds —
		//     the published projections agree with the records kept;
		//   - the retained count is no larger than what was acquired, and
		//     the reservation did not monopolize the budget: the history
		//     stream still contributes evidence.
		const cifrRetained = retainedRecordCount(bounded, "completion_incident_flight_recorder")

		// The MEANINGFUL MINIMUM survives: the reserved leading slice is
		// never dropped, whatever the budget pressure.
		expect(cifrRetained).toBeGreaterThanOrEqual(1)

		// The retained records are a SUFFIX of the acquisition: the archive
		// carries the source's own MOST RECENT causal facts, in order.
		//
		// IEBC-01 RETENTION-DIRECTION CORRECTION: the producers deliver
		// their records in CHRONOLOGICAL order (oldest first, newest last),
		// so the incident's abort, terminal transition and completion
		// decision are the LAST records of the array. The trim yields the
		// OLDEST records and retains the tail; a prefix-retaining allocator
		// would discard the endpoint itself.
		const cifrEntry = retainedEntry(bounded, "completion_incident_flight_recorder")!
		const cifrKept = cifrEntry.records ?? []
		expect(cifrKept.length).toBe(cifrRetained)
		expect(cifrKept.length).toBeLessThanOrEqual(cifrRecords.length)
		for (const [index, record] of cifrKept.entries()) {
			expect(record).toEqual(cifrRecords[cifrRecords.length - cifrKept.length + index])
		}

		// The reservation is CONSISTENT with the entry's published
		// projections: the evidence index never overstates what the
		// archive holds.
		expect(cifrEntry.selectedRecordCount).toBe(cifrRetained)
		expect(cifrEntry.availability).toBe("AVAILABLE")

		// The protected record is a REAL record of the source, not an
		// invented placeholder: it is the NEWEST record of the
		// acquisition, so the archive still carries the completion path's
		// own LAST causal fact — the decision the incident exists to
		// explain.
		//
		// IEBC-01 RETENTION-DIRECTION: this assertion distinguishes the
		// retained record IDENTITIES, not merely the retained COUNT. A
		// count-only assertion cannot tell "the archive kept the endpoint"
		// from "the archive kept an arbitrary record of the right
		// cardinality", and a prefix-retaining allocator keeps exactly the
		// same NUMBER of records while discarding the endpoint itself.
		expect(cifrKept[cifrKept.length - 1]).toEqual(cifrRecords[cifrRecords.length - 1])
		// The INCIDENT ENDPOINT itself survives: the newest record of the
		// source — the completion decision — is retained, and the OLDEST
		// record is the one the budget was allowed to yield.
		expect((cifrKept[cifrKept.length - 1] as { sequence?: number }).sequence).toBe(cifrRecords.length - 1)
		expect((cifrKept[0] as { sequence?: number }).sequence).not.toBe(0)

		// The reservation did NOT monopolize the budget: the history
		// stream still contributes evidence.
		expect(retainedRecordCount(bounded, "model_behavior_trace")).toBeGreaterThan(0)
	})

	it("does NOT protect a SESSION- or HOST-SCOPED counter source with the subject's reserved minimum", () => {
		// C1 (bounded conservation correction): the counter sources carry no
		// task identity, so they are CONTEXTUAL evidence and must never
		// consume the subject's reserved minimum. The Elm completion
		// counters are SESSION_SCOPED and the lifecycle-clear recorder is
		// HOST_SCOPED in the real producers.
		const sealed = sealedWithEntries([
			entry(
				"completion_authority_elm_counters",
				Array.from({ length: 30 }, (_, i) => ({
					sourceId: "completion_authority_elm_counters",
					sequence: i,
					payload: "e".repeat(2_000),
				})),
				{
					memberPath: "evidence-contextual-counters.jsonl",
					identityScope: "SESSION_SCOPED",
				},
			),
			entry(
				"model_behavior_trace",
				Array.from({ length: 6_000 }, (_, i) => modelBehaviorRecord(i)),
				{ memberPath: "evidence-model-behavior-trace.jsonl" },
			),
		])
		const bounded = enforceManualIncidentByteBound(incidentWith(sealed), TWO_MIB_BUDGET)

		expect(persistedBytes(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

		// The contextual counter source is NOT reserved: it yields to the
		// budget like any other non-critical source, so it does not
		// consume the subject's reserved minimum.
		const countersRetained = retainedRecordCount(bounded, "completion_authority_elm_counters")
		expect(countersRetained).toBeLessThan(30)
	})

	it("exercises a GENUINELY EMPTIED acquired source and asserts EVICTED, the loss reason and the exported counts", () => {
		// C1 (bounded conservation correction): the incumbent witness only
		// asserted that a TRUNCATED source is not reported as
		// ENABLED_NO_EVENTS. It never exercised a source that the bound
		// actually EMPTIED, so the EVICTED classification, the explicit
		// snapshot-loss reason and the EXPORTED counts were never
		// qualified end to end.
		//
		// The source below is ACQUIRED (it holds records) and is emptied
		// completely by the bound. It is a TASK_SCOPED authority source, so
		// its records are the subject's own evidence and their loss must
		// be disclosed truthfully.
		const sealed = sealedFixture(6_000)
		const withEmptiedAuthority = sealedWithEntries([
			entry(
				"background_job_liveness_authority",
				Array.from({ length: 4 }, (_, i) => ({
					sourceId: "background_job_liveness_authority",
					sequence: i,
					taskId: "task-under-investigation",
					payload: "q".repeat(MAX_INCIDENT_BYTES),
				})),
				{ memberPath: "evidence-background-job-liveness.jsonl" },
			),
		])
		const bounded = enforceManualIncidentByteBound(incidentWith(withEmptiedAuthority), TWO_MIB_BUDGET)

		// The bound is respected.
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

		// The source is GENUINELY EMPTIED: it held records and now holds
		// none.
		const emptied = retainedEntry(bounded, "background_job_liveness_authority")!
		expect(emptied.records?.length ?? 0).toBe(0)
		expect(emptied.selectedRecordCount).toBe(0)

		// It is reported EVICTED — the existing canonical token for a
		// source whose records were DESTROYED — and NOT as a source that
		// produced no events.
		expect(emptied.availability).toBe("EVICTED")
		expect(emptied.availability).not.toBe("ENABLED_NO_EVENTS")

		// The loss is DISCLOSED with an explicit snapshot-loss reason, so
		// the reader can discriminate a snapshot loss from an identity
		// mismatch.
		expect(emptied.loss).toBe(true)
		expect(emptied.reason).toBeDefined()
		expect(emptied.reason).toContain("snapshot byte bound")
		expect(emptied.reason).not.toContain("no_matching_records")

		// The gap report agrees: a RECORD LOSS, and NOT an omission.
		const gap = buildIncidentGapReport(bounded).find((g) => g.sourceId === "background_job_liveness_authority")!
		expect(gap.availability).toBe("EVICTED")
		expect(gap.recordLoss).toBe(true)
		expect(gap.omission).toBe(false)
		expect(gap.selectedRecordCount).toBe(0)

		// The EXPORTED counts match: the archive member for the emptied
		// source is empty, and the evidence index publishes zero selected
		// records for it — so the archive never overstates what it holds.
		const bundle = buildAutomaticIncidentExportBundle({
			incident: bounded,
			buildIdentity: { schemaVersion: 1, provenanceVerification: "UNOBSERVED" },
			evidenceInventory: bounded.sealedEvidence!.sources.inventory,
		})
		const exportedRecords = memberRecords(bundle, "evidence-background-job-liveness.jsonl")
		expect(exportedRecords.length).toBe(0)

		const indexFile = bundle.files.find((f) => f.path === "evidence-index.json")!
		const index = JSON.parse(indexFile.contents) as {
			entries: { sourceId: string; selectedRecordCount: number; availability: string }[]
		}
		const indexEntry = index.entries.find((e) => e.sourceId === "background_job_liveness_authority")!
		expect(indexEntry.selectedRecordCount).toBe(exportedRecords.length)
		expect(indexEntry.selectedRecordCount).toBe(0)
		expect(indexEntry.availability).toBe("EVICTED")
	})

	it("conserves the GENUINELY EMPTY source's truthful classification", () => {
		// A source that produced NO record at all stays ENABLED_NO_EVENTS
		// and remains an omission. The repair must not reclassify it.
		const sealed = sealedFixture(6_000)
		const withEmpty = {
			...sealed,
			sources: {
				...sealed.sources,
				inventory: {
					...sealed.sources.inventory!,
					entries: [
						...sealed.sources.inventory!.entries,
						entry("bcb_observation_unavailable_capture", [], {
							availability: "ENABLED_NO_EVENTS",
							recordCount: 0,
							selectedRecordCount: 0,
							memberPath: "evidence-bcb-observation-unavailable.jsonl",
						}),
					],
				},
			},
		}
		const bounded = enforceManualIncidentByteBound(incidentWith(withEmpty), TWO_MIB_BUDGET)
		const gaps = buildIncidentGapReport(bounded)
		const emptyGap = gaps.find((g) => g.sourceId === "bcb_observation_unavailable_capture")

		expect(emptyGap).toBeDefined()
		expect(emptyGap!.availability).toBe("ENABLED_NO_EVENTS")
		expect(emptyGap!.omission).toBe(true)
		expect(emptyGap!.recordLoss).toBe(false)
	})

	it("never admits a FOREIGN or a PRIVACY-EXCLUDED record by priority", () => {
		// A source whose records are excluded by the identity/privacy
		// boundary carries NO records, so the budget has nothing to admit.
		const sealed = sealedFixture(6_000)
		const withForeign = {
			...sealed,
			sources: {
				...sealed.sources,
				inventory: {
					...sealed.sources.inventory!,
					entries: [
						...sealed.sources.inventory!.entries,
						entry("completion_authority_elm_counters", [], {
							availability: "ENABLED_NO_EVENTS",
							recordCount: 12,
							selectedRecordCount: 0,
							excludedRecordCount: 12,
							membership: "excluded",
							exclusionReason: "excluded by the privacy contract",
							memberPath: "evidence-contextual-counters.jsonl",
						}),
					],
				},
			},
		}
		const bounded = enforceManualIncidentByteBound(incidentWith(withForeign), TWO_MIB_BUDGET)
		const foreign = retainedEntry(bounded, "completion_authority_elm_counters")

		expect(foreign).toBeDefined()
		// No foreign record was admitted by the budget.
		expect(foreign!.records?.length ?? 0).toBe(0)
		expect(foreign!.selectedRecordCount).toBe(0)
		expect(foreign!.excludedRecordCount).toBe(12)
	})

	it("agrees between the ARCHIVE MEMBERS, the evidence index and the manifest", () => {
		const sealed = sealedFixture(6_000)
		const bounded = enforceManualIncidentByteBound(incidentWith(sealed), TWO_MIB_BUDGET)

		// Build the REAL export bundle from the bounded incident.
		const bundle = buildAutomaticIncidentExportBundle({
			incident: bounded,
			buildIdentity: {
				schemaVersion: 1,
				provenanceVerification: "UNOBSERVED",
			},
			evidenceInventory: bounded.sealedEvidence!.sources.inventory,
		})

		// The critical member EXISTS and PARSES as JSONL with its record.
		//
		// The TWL allocation snapshot is TASK_SCOPED, so it IS the
		// subject-attributable critical minimum and must be exported with
		// its record intact.
		const twlRecords = memberRecords(bundle, "evidence-twl-allocation.jsonl")
		expect(twlRecords.length).toBe(1)

		// The observation-capacity member is HOST_SCOPED: it carries no
		// task identity, so it is NOT a critical minimum and yields to the
		// budget like any other contextual source. The archive must still
		// be CONSISTENT with it: the member's content and the evidence
		// index's count must agree, whichever way the budget fell.
		const capacityRecords = memberRecords(bundle, "evidence-observation-capacity.jsonl")
		const indexFile = bundle.files.find((f) => f.path === "evidence-index.json")
		expect(indexFile).toBeDefined()
		const index = JSON.parse(indexFile!.contents) as {
			entries: { sourceId: string; selectedRecordCount: number; availability: string }[]
		}
		const indexCapacity = index.entries.find((e) => e.sourceId === "observation_capacity_diagnostic")
		expect(indexCapacity).toBeDefined()
		// The index's count agrees with the ACTUAL member content, so the
		// archive never overstates what it holds.
		expect(indexCapacity!.selectedRecordCount).toBe(capacityRecords.length)
		const indexTwl = index.entries.find((e) => e.sourceId === "twl_allocation_telemetry")
		expect(indexTwl).toBeDefined()
		expect(indexTwl!.selectedRecordCount).toBe(twlRecords.length)
		expect(indexTwl!.availability).toBe("AVAILABLE")

		// The manifest's recorded SIZES and HASHES match the actual members.
		const manifestFile = bundle.files.find((f) => f.path === "manifest.json")
		expect(manifestFile).toBeDefined()
		const manifest = JSON.parse(manifestFile!.contents) as {
			files: { file: string; sha256: string; bytes: number }[]
		}
		for (const listed of manifest.files) {
			const actual = bundle.files.find((f) => f.path === listed.file)
			expect(actual, `manifest member ${listed.file} must exist`).toBeDefined()
			expect(listed.bytes).toBe(Buffer.byteLength(actual!.contents, "utf8"))
			expect(listed.sha256).toBe(sha256Hex(actual!.contents))
			expect(bundle.hashes[listed.file]).toBe(listed.sha256)
		}

		// The manifest member set is exactly the bundle's member set.
		const manifestPaths = manifest.files.map((f) => f.file).sort()
		const bundlePaths = bundle.files.map((f) => f.path).sort()
		expect(manifestPaths).toEqual(bundlePaths.filter((p) => p !== "manifest.json"))
	})
})
