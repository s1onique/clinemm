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
 * The historical incident `manual-incident-mxbto35r-3-1du3bp` shows exactly
 * this: TWL allocation 1 acquired / 1 eligible / 0 exported; observation
 * capacity 1 acquired / 1 eligible / 0 exported; model behavior trace 2205
 * eligible / 2138 exported (89.2% of the exported bytes).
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
 *     src/sdk/__tests__/incident-evidence-budget-conservation01.iebc01.test.ts
 */

import { describe, expect, it } from "vitest"
import { type AutomaticIncident, automaticIncidentPersistedByteLength, MAX_INCIDENT_BYTES } from "../automatic-incident-capture"
import { buildAutomaticIncidentExportBundle, sha256Hex } from "../automatic-incident-export"
import { buildIncidentGapReport } from "../incident-gap-report"
import type { AutomaticIncidentSealedEvidence, SealedEvidenceSourceEntry } from "../incident-sealed-evidence"
import { enforceManualIncidentByteBound } from "../manual-incident-capture"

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
 * Build a sealed inventory entry.
 */
function entry(
	sourceId: string,
	records: readonly unknown[],
	overrides: Partial<SealedEvidenceSourceEntry> = {},
): SealedEvidenceSourceEntry {
	return {
		sourceId,
		membership: "canonical",
		armed: true,
		availability: "AVAILABLE",
		identityScope: "TASK_SCOPED",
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

		const bounded = enforceManualIncidentByteBound(unbounded)

		// I01: the bound is conserved.
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

		// THE RED ASSERTION: the acquired, identity-eligible, privacy-clean
		// singleton authority snapshots survive the budget.
		expect(retainedRecordCount(bounded, "twl_allocation_telemetry")).toBe(1)
		expect(retainedRecordCount(bounded, "observation_capacity_diagnostic")).toBe(1)

		// The high-volume stream absorbs the pressure instead.
		const modelRetained = retainedRecordCount(bounded, "model_behavior_trace")
		expect(modelRetained).toBeGreaterThan(0)
		expect(modelRetained).toBeLessThan(4_000)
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
		const bounded = enforceManualIncidentByteBound(incidentWith(sealed))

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
		const bounded = enforceManualIncidentByteBound(incidentWith(withAuthority))

		// No avoidable starvation: the two singletons survive even with
		// three additional populated authority sources competing.
		expect(retainedRecordCount(bounded, "twl_allocation_telemetry")).toBe(1)
		expect(retainedRecordCount(bounded, "observation_capacity_diagnostic")).toBe(1)
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)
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
		const bounded = enforceManualIncidentByteBound(incidentWith(withOversizedCritical))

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
		const bounded = enforceManualIncidentByteBound(incidentWith(withBigCritical))

		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)
		expect(bounded.loss.incidentSnapshotTruncations).toBeGreaterThan(0)
	})

	it("is DETERMINISTIC: the same captured input yields the same selection", () => {
		const sealed = sealedFixture(6_000)
		const first = enforceManualIncidentByteBound(incidentWith(sealed))
		const second = enforceManualIncidentByteBound(incidentWith(sealed))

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
		const bounded = enforceManualIncidentByteBound(incidentWith(sealed))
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
		const bounded = enforceManualIncidentByteBound(incidentWith(withEmpty))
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
		const bounded = enforceManualIncidentByteBound(incidentWith(withForeign))
		const foreign = retainedEntry(bounded, "completion_authority_elm_counters")

		expect(foreign).toBeDefined()
		// No foreign record was admitted by the budget.
		expect(foreign!.records?.length ?? 0).toBe(0)
		expect(foreign!.selectedRecordCount).toBe(0)
		expect(foreign!.excludedRecordCount).toBe(12)
	})

	it("agrees between the ARCHIVE MEMBERS, the evidence index and the manifest", () => {
		const sealed = sealedFixture(6_000)
		const bounded = enforceManualIncidentByteBound(incidentWith(sealed))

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
		const twlRecords = memberRecords(bundle, "evidence-twl-allocation.jsonl")
		expect(twlRecords.length).toBe(1)

		const capacityRecords = memberRecords(bundle, "evidence-observation-capacity.jsonl")
		expect(capacityRecords.length).toBe(1)

		// The evidence index's counts agree with the ACTUAL member content.
		const indexFile = bundle.files.find((f) => f.path === "evidence-index.json")
		expect(indexFile).toBeDefined()
		const index = JSON.parse(indexFile!.contents) as {
			entries: { sourceId: string; selectedRecordCount: number; availability: string }[]
		}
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
