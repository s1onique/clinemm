// ACT-CLINEMM-TDP-02-C1 — source-bound executable correspondence for the
// abstract Dafny evolution-timeline contract
// (tdp02c1.evolution-timeline-contract.dfy).
//
// Verification-only tooling. It does not prove anything itself: it runs the
// pinned Dafny verifier against the small abstract contract AND exercises the
// ACTUAL production evolution-timeline module on synthetic harmless fixtures,
// emitting a deterministic Q01-Q10 correspondence table. Oracle values are
// frozen expectations independent of the output fields they assert. Each row
// records the predecessor-defect discriminator.

import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	applyEvolutionTimelineBudget,
	classifyTwlOperationFamily,
	createTwlEvolutionTimelineRecorder,
	exactUtf8ByteLength,
	serializeTwlEvolutionTimelineWindow,
	type TwlEvolutionTimelineResult,
	type TwlEvolutionTimelineWindow,
} from "../../../apps/vscode/src/sdk/task-work-ledger/evolution-timeline.ts"
import {
	buildTwlAllocationEvidence,
	TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_BUDGET,
	TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_SNAPSHOT,
} from "../../../apps/vscode/src/sdk/task-work-ledger/allocation-evidence.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const MODEL = join(HERE, "tdp02c1.evolution-timeline-contract.dfy")
const DAFNY = process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")

type CheckValue = boolean | number | string
interface Check {
	readonly name: string
	readonly expected: CheckValue
	readonly observed: CheckValue
	readonly pass: boolean
}
interface Row {
	readonly id: string
	readonly contract: string
	readonly checks: readonly Check[]
	readonly negativeControl: string
	readonly pass: boolean
}

function check(name: string, expected: CheckValue, observed: CheckValue): Check {
	return { name, expected, observed, pass: Object.is(expected, observed) }
}
function asWindow(r: TwlEvolutionTimelineResult): TwlEvolutionTimelineWindow {
	if (r.available !== true) throw new Error(`expected window, got unavailable: ${r.reason}`)
	return r
}
const row = (id: string, contract: string, checks: Check[], negativeControl: string): Row => ({
	id,
	contract,
	checks,
	negativeControl,
	pass: checks.every((c) => c.pass),
})

// ---- Rows exercise the ACTUAL production module ----
const rows: Row[] = []

// 1. CommitCertificationSound
{
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	rec.recordCommitted({ reconciled: false, transitionId: "ack-1", beforeRevision: 0, afterRevision: 1, family: "decompose_item" })
	rec.recordNonCommitted({ eventClass: "refused", family: "select_item", beforeRevision: 1, afterRevision: 1 })
	rec.recordNonCommitted({ eventClass: "commit_unresolved", family: "decompose_item", beforeRevision: 1, afterRevision: 1, candidateRevision: 2 })
	const w = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
	const certified = w.events.filter((e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled").length
	rows.push(
		row(
			"CommitCertificationSound",
			"only an acknowledged publication / exact adoption certifies a commit",
			[
				check("certified_count", 1, certified),
				check("ack_class", "committed_acknowledged", w.events[0]?.eventClass ?? ""),
				check("refusal_class", "refused", w.events[1]?.eventClass ?? ""),
				check("unresolved_class", "commit_unresolved", w.events[2]?.eventClass ?? ""),
			],
			"predecessor counted unresolved/refusal as commit; expected certified_count=1",
		),
	)
}

// 2. CommitChainAndCutSound
{
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	rec.recordCommitted({ reconciled: false, transitionId: "tr-1", beforeRevision: 1, afterRevision: 2, family: "select_item" })
	rec.recordNonCommitted({ eventClass: "commit_unresolved", family: "decompose_item", beforeRevision: 2, afterRevision: 2, candidateRevision: 9 })
	const mismatch = rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
	const ok = asWindow(rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
	rows.push(
		row(
			"CommitChainAndCutSound",
			"certified evidence stays within the cut; candidate never advances the committed end",
			[
				check("cut_mismatch_unavailable", false, mismatch.available),
				check("cut_mismatch_reason", "snapshot_cut_mismatch", mismatch.available === false ? mismatch.reason : ""),
				check("committed_end", 2, ok.endRevision ?? -1),
				check("candidate_kept_separate", 9, ok.events[1]?.candidateRevision ?? -1),
			],
			"predecessor accepted future event (endRevision 3>snapshotRevision 1) as complete_window",
		),
	)
}

// 3. NoInventedTimelineEvents / partition conservation
{
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 3 })
	for (let i = 0; i < 5; i += 1) {
		rec.recordCommitted({ reconciled: false, transitionId: `tr-${i}`, beforeRevision: i, afterRevision: i + 1, family: "record_round" })
	}
	const w = asWindow(rec.freeze({ snapshotRevision: 5, snapshotOrigin: "live" }))
	rows.push(
		row(
			"WindowPartitionConservation",
			"accepted = retained + evicted; retained = emitted + omitted",
			[
				check("accepted_equals_retained_plus_evicted", w.counts.retained + w.counts.evicted, w.counts.uniqueEvents),
				check("retained_equals_emitted_plus_omitted", w.counts.emittedEvents + w.counts.omittedForExport, w.counts.retained),
				check("deliveries_5", 5, w.counts.deliveries),
			],
			"predecessor minimal fallback produced retained=0 with omitted=N (contradictory)",
		),
	)
}

// 4. UniqueCommitConservation
{
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	rec.recordCommitted({ reconciled: false, transitionId: "same", beforeRevision: 0, afterRevision: 1, family: "select_item" })
	rec.recordCommitted({ reconciled: false, transitionId: "same", beforeRevision: 0, afterRevision: 1, family: "select_item" })
	rec.recordCommitted({ reconciled: false, transitionId: "other", beforeRevision: 1, afterRevision: 2, family: "checkpoint_item" })
	rec.recordCommitted({ reconciled: false, transitionId: null, beforeRevision: 2, afterRevision: 3, family: "select_item" })
	rec.recordCommitted({ reconciled: false, transitionId: null, beforeRevision: 2, afterRevision: 3, family: "select_item" })
	const w = asWindow(rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
	rows.push(
		row(
			"UniqueCommitConservation",
			"distinct proven identities counted once; absent identity not counted as unique",
			[
				check("unique_commits", 2, w.counts.uniqueCommits),
				check("duplicates", 1, w.counts.duplicates),
				check("commits_without_identity", 2, w.counts.commitsWithoutIdentity),
				check("uniqueness_quality", "lower_bound", w.coverage.uniqueCommits),
			],
			"predecessor fabricated anon ordinals -> uniqueCommits inflated to 3 for absent ids",
		),
	)
}

// 5. ScopeAndIdentityPresentation
{
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	rec.recordCommitted({ reconciled: false, transitionId: "RAW-INTERNAL-ID", beforeRevision: 0, afterRevision: 1, family: "propose_breakdown", affectedRefs: ["RAW-MODEL-REF-CANARY"] })
	const w = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
	const serialized = serializeTwlEvolutionTimelineWindow(w)
	rows.push(
		row(
			"ScopeAndIdentityPresentation",
			"capture-local aliases are injective; no raw model-authored identifier is emitted",
			[
				check("no_raw_ref", false, serialized.includes("RAW-MODEL-REF-CANARY")),
				check("no_raw_identity", false, serialized.includes("RAW-INTERNAL-ID")),
				check("ref_alias_shape", true, /^rf-\d+$/.test(w.events[0]?.affectedRefs[0] ?? "")),
				check("graph_join", "unavailable", w.coverage.graphJoin),
			],
			"predecessor emitted the raw affected reference verbatim",
		),
	)
}

// 6. CoverageSound
{
	const recEmpty = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	// An established empty window at revision 0 IS complete; a nonzero cut with
	// no observed events has an unknown prefix.
	const liveZero = asWindow(recEmpty.freeze({ snapshotRevision: 0, snapshotOrigin: "live" }))
	const liveNonZero = asWindow(recEmpty.freeze({ snapshotRevision: 17, snapshotOrigin: "live" }))
	const unavail = recEmpty.freeze({ snapshotRevision: null, snapshotOrigin: "unavailable" })
	const recRestore = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	recRestore.recordBaselineLoaded({ revision: 17 })
	const restored = asWindow(recRestore.freeze({ snapshotRevision: 17, snapshotOrigin: "live" }))
	rows.push(
		row(
			"CoverageSound",
			"missing snapshot is an outer unavailable (not known-empty); empty at 0 is complete; unknown prefix is partial; restore is not complete task history",
			[
				check("live_empty_at_zero", "known_empty", liveZero.coverage.timelineObservation),
				check("live_empty_task_history", "complete", liveZero.coverage.taskHistory),
				check("nonzero_empty_window", "partial_history", liveNonZero.coverage.timelineObservation),
				check("nonzero_empty_task_history", "partial", liveNonZero.coverage.taskHistory),
				check("unavailable_is_outer", false, unavail.available),
				check(
					"unavailable_reason",
					"snapshot_unavailable",
					unavail.available === false ? unavail.reason : "",
				),
				check("restored_window", "partial_history", restored.coverage.timelineObservation),
				check("restored_task_history", "partial", restored.coverage.taskHistory),
			],
			"predecessor represented an unavailable snapshot as a known_empty available window",
		),
	)
}

// 7. BudgetDecisionSound
{
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 50, exportByteBudget: 2048 })
	for (let i = 0; i < 20; i += 1) {
		rec.recordCommitted({ reconciled: false, transitionId: `tr-${i}`, beforeRevision: i, afterRevision: i + 1, family: "propose_breakdown" })
	}
	const w = asWindow(rec.freeze({ snapshotRevision: 20, snapshotOrigin: "live" }))
	const w2 = asWindow(rec.freeze({ snapshotRevision: 20, snapshotOrigin: "live" }))
	const tiny = applyEvolutionTimelineBudget(w, 1)
	rows.push(
		row(
			"BudgetDecisionSound",
			"whole record within the exact UTF-8 cap; too-small envelope yields typed unavailable (no oversized object)",
			[
				check("bytes_within_budget", true, exactUtf8ByteLength(w) <= 2048),
				check("tiny_unavailable", false, tiny.available),
				check("tiny_reason", "export_budget_exceeds_minimum_envelope", tiny.available === false ? tiny.reason : ""),
				check("tiny_has_no_events", false, "events" in tiny),
				check("deterministic", true, exactUtf8ByteLength(w) === exactUtf8ByteLength(w2)),
			],
			"predecessor returned a 644-byte record for a 64-byte budget",
		),
	)
}

// 8. CommittedCoverageAndCutSound (C2)
{
	const good = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	good.recordCommitted({ reconciled: false, transitionId: "t1", beforeRevision: 0, afterRevision: 1, family: "initialize" })
	good.recordCommitted({ reconciled: false, transitionId: "t2", beforeRevision: 1, afterRevision: 2, family: "select_item" })
	const goodW = asWindow(good.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
	const gap = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	gap.recordCommitted({ reconciled: false, transitionId: "g1", beforeRevision: 0, afterRevision: 1, family: "select_item" })
	gap.recordCommitted({ reconciled: false, transitionId: "g2", beforeRevision: 4, afterRevision: 5, family: "select_item" })
	const gapW = asWindow(gap.freeze({ snapshotRevision: 5, snapshotOrigin: "live" }))
	const suffix = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	suffix.recordCommitted({ reconciled: false, transitionId: "s1", beforeRevision: 0, afterRevision: 1, family: "select_item" })
	const suffixW = asWindow(suffix.freeze({ snapshotRevision: 9, snapshotOrigin: "live" }))
	rows.push(
		row(
			"CommittedCoverageAndCutSound",
			"complete history requires a contiguous +1 chain from origin 0 to the captured cut",
			[
				check("good_observation", "complete_window", goodW.coverage.timelineObservation),
				check("good_task_history", "complete", goodW.coverage.taskHistory),
				check("good_start", 0, goodW.startRevision ?? -1),
				check("good_end", 2, goodW.endRevision ?? -1),
				check("gap_observation", "partial_history", gapW.coverage.timelineObservation),
				check("gap_has_gap_reason", true, gapW.coverage.reasons.includes("commit_chain_gap")),
				check("suffix_observation", "partial_history", suffixW.coverage.timelineObservation),
				check("suffix_has_reason", true, suffixW.coverage.reasons.includes("unobserved_suffix")),
			],
			"predecessor accepted 0->1 and 4->5 at cut 5 as complete_window because max(endpoint) <= cut",
		),
	)
}

// 9. EmittedCoverageSound (C2)
{
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 50, exportByteBudget: 2048 })
	for (let i = 0; i < 20; i += 1) {
		rec.recordCommitted({ reconciled: false, transitionId: `e-${i}`, beforeRevision: i, afterRevision: i + 1, family: "propose_breakdown" })
	}
	const w = asWindow(rec.freeze({ snapshotRevision: 20, snapshotOrigin: "live" }))
	rows.push(
		row(
			"EmittedCoverageSound",
			"observation completeness and emitted-evidence completeness are separate; truncation downgrades the emitted claim",
			[
				check("observation_complete", "complete_window", w.coverage.timelineObservation),
				check("emitted_task_history", "partial", w.coverage.taskHistory),
				check("emitted_history", "partial", w.coverage.emittedHistory),
				check("partition_conserved", w.counts.emittedEvents + w.counts.omittedForExport, w.counts.retained),
				check("truncated_flag", true, w.truncatedForExport),
			],
			"predecessor reported taskHistory complete for a truncated emitted window (retained 20, emitted 4, omitted 16)",
		),
	)
}

// 10. BudgetCompositionSound + actual allocation-evidence builder composition
{
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	rec.recordCommitted({ reconciled: false, transitionId: "b1", beforeRevision: 0, afterRevision: 1, family: "select_item" })
	const w = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
	const tiny = applyEvolutionTimelineBudget(w, 1)
	const unavailSnap = rec.freeze({ snapshotRevision: null, snapshotOrigin: "unavailable" })
	const base = {
		capturedAt: "2026-12-20T00:00:00.000Z",
		sessionId: "S",
		taskId: "T",
		projection: null,
		terminalTelemetry: { markdown: "", runtimeOutcome: "completed", availability: "unavailable" as const },
		runtimeObservations: null,
	}
	const budgetEvidence = buildTwlAllocationEvidence({ ...base, evolutionTimeline: tiny })
	const snapEvidence = buildTwlAllocationEvidence({ ...base, evolutionTimeline: unavailSnap })
	const okEvidence = buildTwlAllocationEvidence({ ...base, evolutionTimeline: w })
	rows.push(
		row(
			"BudgetCompositionSound",
			"only an in-cap window is emitted as the timeline subrecord; an unavailable result becomes an outer absence reason",
			[
				check("tiny_unavailable_outer", false, tiny.available),
				check("budget_evidence_timeline_null", true, budgetEvidence.evolutionTimeline === null),
				check(
					"budget_evidence_reason",
					TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_BUDGET,
					budgetEvidence.evolutionTimelineUnavailableReason ?? "",
				),
				check("snapshot_evidence_timeline_null", true, snapEvidence.evolutionTimeline === null),
				check(
					"snapshot_evidence_reason",
					TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_SNAPSHOT,
					snapEvidence.evolutionTimelineUnavailableReason ?? "",
				),
				check("ok_evidence_emitted", true, okEvidence.evolutionTimeline !== null && okEvidence.evolutionTimeline !== undefined),
				check(
					"ok_evidence_in_budget",
					true,
					okEvidence.evolutionTimeline != null &&
						exactUtf8ByteLength(okEvidence.evolutionTimeline) <= okEvidence.evolutionTimeline.limits.exportByteBudget,
				),
			],
			"predecessor carried the 184-byte typed unavailable object verbatim into evolutionTimeline",
		),
	)
}

// 11. ScopeAndProvenancePreservation
{
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T-original" })
	rec.recordCommitted({
		reconciled: false,
		transitionId: "RAW-ID",
		beforeRevision: 0,
		afterRevision: 1,
		family: "propose_breakdown",
		affectedRefs: ["RAW-REF"],
	})
	const w = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
	;(w.scope as { taskId: string }).taskId = "T-MUTATED"
	const again = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
	const serialized = serializeTwlEvolutionTimelineWindow(again)
	rows.push(
		row(
			"ScopeAndProvenancePreservation",
			"emitted events only come from the declared scope/cut; raw identifiers never appear; returned scope is detached",
			[
				check("scope_detached", "T-original", again.scope.taskId),
				check("no_raw_ref", false, serialized.includes("RAW-REF")),
				check("no_raw_identity", false, serialized.includes("RAW-ID")),
				check("ref_alias_shape", true, /^rf-\d+$/.test(again.events[0]?.affectedRefs[0] ?? "")),
			],
			"predecessor shared the scope object with the recorder, so consumer mutation altered later captures",
		),
	)
}

// =======================================================================
// 12-15. ACT-CLINEMM-RCT-01-C1-C1-C1 — R05-A SUCCESSOR CORRESPONDENCE.
// Binds the SUCCESSOR section 14 contract to the ACTUAL production selector +
// WHOLE-RECORD serializer on the four reproduced cases (R1-R4) and the exact
// UTF-8 minimum-envelope boundary. The inherited tail-only
// TailSum/SelectK/BudgetDecisionSound model is superseded for R05-A and is NOT
// claimed as the successor correspondent.
// =======================================================================
const R05A_ORIGINS = [
	"origin_known_original",
	"origin_earliest_retained",
	"origin_omitted_for_export",
	"origin_no_decomposition_observed",
	"origin_unknown_prior_history",
] as const
function originTokenOf(w: TwlEvolutionTimelineWindow): string {
	return R05A_ORIGINS.find((t) => w.coverage.reasons.includes(t)) ?? "NONE"
}
function r05aThreeEventWindow(): TwlEvolutionTimelineWindow {
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
	rec.recordCommitted({
		reconciled: false,
		transitionId: "wbd",
		beforeRevision: 0,
		afterRevision: 1,
		family: "propose_breakdown",
		affectedRefs: ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"],
	})
	rec.recordCommitted({ reconciled: false, transitionId: "wdec", beforeRevision: 1, afterRevision: 2, family: "decompose_item" })
	rec.recordCommitted({ reconciled: false, transitionId: "wrr", beforeRevision: 2, afterRevision: 3, family: "record_round" })
	return asWindow(rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
}

/**
 * ACT-CLINEMM-RCT-01-C2-C1-C1 (R6) — INDEPENDENT exact-serialization candidate
 * oracle for the R05-A separating caps.
 *
 * It never calls the selector and never reads selector output: it BUILDS the
 * exact whole-record envelope the contract requires for an emitted subset
 * (kept events + conserved counts + the REQUIRED metadata for that emission)
 * and measures its exact UTF-8 byte size. Reused verbatim from the incumbent
 * retention unit fixture's independent `oracleBytes` construction.
 */
const R05A_METADATA_TOKENS = new Set<string>([
	...R05A_ORIGINS,
	"priority_retention_applied",
	"priority_anchors_not_retained",
	"export_byte_budget_omitted",
	"emitted_history_truncated",
])
function r05aOracleBytes(
	base: TwlEvolutionTimelineWindow,
	keepIndices: readonly number[],
	required: { readonly origin: string; readonly priority: string | null },
): number {
	const events = keepIndices.map((i) => base.events[i]!).map((e) => ({ ...e, affectedRefs: [...e.affectedRefs] }))
	const omitted = base.counts.retained - events.length
	const carried = base.coverage.reasons.filter((r) => !R05A_METADATA_TOKENS.has(r))
	const reasons = [
		...new Set([
			...carried,
			"export_byte_budget_omitted",
			"emitted_history_truncated",
			...(required.priority === null ? [] : [required.priority]),
			required.origin,
		]),
	]
	const envelope: TwlEvolutionTimelineWindow = {
		...base,
		events,
		lowerOrdinal: events.length > 0 ? events[0]!.ordinal : null,
		upperOrdinal: events.length > 0 ? events[events.length - 1]!.ordinal : null,
		counts: { ...base.counts, emittedEvents: events.length, omittedForExport: omitted },
		coverage: {
			...base.coverage,
			taskHistory: omitted > 0 && base.coverage.taskHistory === "complete" ? "partial" : base.coverage.taskHistory,
			emittedHistory: omitted > 0 && base.coverage.emittedHistory === "complete" ? "partial" : base.coverage.emittedHistory,
			reasons,
		},
		truncatedForExport: omitted > 0,
	}
	return exactUtf8ByteLength(envelope)
}

// 12. Origin soundness R1/R2
{
	const gapRec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
	gapRec.recordCommitted({ reconciled: false, transitionId: "g-init", beforeRevision: 0, afterRevision: 1, family: "initialize" })
	gapRec.recordCommitted({ reconciled: false, transitionId: "g-dec", beforeRevision: 2, afterRevision: 3, family: "decompose_item" })
	const gapW = asWindow(gapRec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
	const suffixRec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
	suffixRec.recordCommitted({ reconciled: false, transitionId: "s-init", beforeRevision: 0, afterRevision: 1, family: "initialize" })
	const suffixW = asWindow(suffixRec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
	rows.push(
		row(
			"R05AOriginSound",
			"a revision gap / missing suffix does not certify the historical original or a positive whole-cut absence (R1/R2)",
			[
				check("r1_origin", "origin_earliest_retained", originTokenOf(gapW)),
				check("r1_not_known_original", false, gapW.coverage.reasons.includes("origin_known_original")),
				check("r2_origin", "origin_unknown_prior_history", originTokenOf(suffixW)),
				check("r2_not_absent", false, suffixW.coverage.reasons.includes("origin_no_decomposition_observed")),
			],
			"predecessor certified origin_known_original across a gap and origin_no_decomposition_observed on a missing suffix",
		),
	)
}

// 13. Origin identity conservation R3
{
	const base = r05aThreeEventWindow()
	let sepCap = -1
	for (let cap = 900; cap <= 1700; cap += 1) {
		const out = applyEvolutionTimelineBudget(base, cap)
		if (out.available === true) {
			const ords = out.events.map((e) => e.ordinal)
			if (!ords.includes(1) && ords.includes(2)) {
				sepCap = cap
				break
			}
		}
	}
	const sep = sepCap >= 0 ? applyEvolutionTimelineBudget(base, sepCap) : null
	const sepOk = sep !== null && sep.available === true
	const sepOrds = sep !== null && sep.available === true ? sep.events.map((e) => e.ordinal).join(",") : ""
	const sepOrigin = sep !== null && sep.available === true ? originTokenOf(sep) : "NONE"
	const sepKnown = sep !== null && sep.available === true ? sep.coverage.reasons.includes("origin_known_original") : true
	rows.push(
		row(
			"R05AOriginIdentityConservation",
			"when the actual original is omitted and only a later decomposition survives, the origin is NOT certified (R3)",
			[
				check("base_origin", "origin_known_original", originTokenOf(base)),
				check("separating_cap_found", true, sepCap > 0),
				check("emitted_after_omission", "2", sepOrds),
				check("origin_after_omission", "origin_omitted_for_export", sepOrigin),
				check("no_known_original_after_omission", false, sepKnown),
			],
			"predecessor relabelled a later decomposition as origin_known_original after the original was omitted",
		),
	)
	// suppress unused warnings for the shared booleans on older toolchains
	void sepOk
}

// 14. Unambiguous current priority outcome on tighter rebudget R4
{
	const base = r05aThreeEventWindow()
	// ACT-CLINEMM-RCT-01-C2-C1-C1 (R6) — the additive affected-evidence status
	// ENLARGED the event envelope, so the separating caps are DERIVED from the
	// INDEPENDENT exact-serialization candidate oracle (never hunted by matching
	// selector output, never read back from the selector):
	//   first cap    = the exact complete candidate emitting [ordinal 1, 2] with
	//                  the historical original still KNOWN and the current
	//                  priority outcome APPLIED
	//                  (origin_known_original + priority_retention_applied);
	//   rebudget cap = the exact truthful EMPTY minimum envelope: origin
	//                  OMITTED, current anchor NOT retained
	//                  (origin_omitted_for_export + priority_anchors_not_retained).
	// The asserted ordinals/reason/conservation expectations are UNCHANGED.
	const firstCap = r05aOracleBytes(base, [0, 1], {
		origin: "origin_known_original",
		priority: "priority_retention_applied",
	})
	const first = asWindow(applyEvolutionTimelineBudget(base, firstCap))
	const ordsOf = (r: TwlEvolutionTimelineResult): string =>
		r.available === true ? r.events.map((e) => e.ordinal).join(",") : `unavailable:${r.reason}`
	const belowFirst = applyEvolutionTimelineBudget(base, firstCap - 1)
	const aboveFirst = applyEvolutionTimelineBudget(base, firstCap + 1)
	const rebudgetCap = r05aOracleBytes(first, [], {
		origin: "origin_omitted_for_export",
		priority: "priority_anchors_not_retained",
	})
	const rebudget = applyEvolutionTimelineBudget(first, rebudgetCap)
	const rebAvail = rebudget.available === true
	const applied = rebAvail ? rebudget.coverage.reasons.filter((r) => r === "priority_retention_applied").length : -1
	const notRet = rebAvail ? rebudget.coverage.reasons.filter((r) => r === "priority_anchors_not_retained").length : -1
	const belowRebudget = applyEvolutionTimelineBudget(first, rebudgetCap - 1)
	const aboveRebudget = applyEvolutionTimelineBudget(first, rebudgetCap + 1)
	rows.push(
		row(
			"R05ACurrentPriorityOutcome",
			"the current priority outcome is unambiguous on a tighter rebudget (exactly one appropriate token) (R4)",
			[
				check(
					"separating_cap_derived_from_two_event_candidate",
					true,
					firstCap > 0 && exactUtf8ByteLength(first) <= firstCap,
				),
				check("separating_cap_ordinals", "1,2", ordsOf(first)),
				// the separating cap disallows a full fit of the whole observation
				check("separating_cap_disallows_full_fit", true, exactUtf8ByteLength(base) > firstCap),
				// cap-1 cannot admit the asserted population (exact threshold, no
				// monotonicity assumption about non-additive selection)
				check("separating_cap_minus_1_not_asserted_population", true, ordsOf(belowFirst) !== "1,2"),
				check("separating_cap_plus_1_ordinals", "1,2", ordsOf(aboveFirst)),
				check("rebudget_cap_derived_from_empty_minimum_envelope", true, rebudgetCap > 0),
				check("rebudget_empty", 0, rebAvail ? rebudget.events.length : -1),
				check("rebudget_stale_applied", 0, applied),
				check("rebudget_current_not_retained", 1, notRet),
				check("rebudget_within_cap", true, rebAvail ? exactUtf8ByteLength(rebudget) <= rebudgetCap : false),
				check("rebudget_minus_1_unavailable", false, belowRebudget.available),
				check(
					"rebudget_plus_1_within_cap",
					true,
					aboveRebudget.available === true ? exactUtf8ByteLength(aboveRebudget) <= rebudgetCap + 1 : false,
				),
			],
			"predecessor carried stale priority_retention_applied alongside priority_anchors_not_retained",
		),
	)
}

// 15. Exact whole-record UTF-8 minimum-envelope boundary cap-1/cap/cap+1
{
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
	rec.recordCommitted({ reconciled: false, transitionId: "b-bd", beforeRevision: 0, afterRevision: 1, family: "propose_breakdown" })
	const base = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
	let minCap = -1
	for (let cap = 0; cap <= 3000; cap += 1) {
		if (applyEvolutionTimelineBudget(base, cap).available === true) {
			minCap = cap
			break
		}
	}
	const below = applyEvolutionTimelineBudget(base, minCap - 1)
	const at = applyEvolutionTimelineBudget(base, minCap)
	const above = applyEvolutionTimelineBudget(base, minCap + 1)
	rows.push(
		row(
			"R05AExactEnvelopeBoundary",
			"exact whole-record UTF-8 minimum envelope: cap-1 unavailable, cap and cap+1 admissible within cap",
			[
				check("min_cap_found", true, minCap > 0),
				check("below_unavailable", false, below.available),
				check("at_available", true, at.available),
				check("at_within_cap", true, at.available === true ? exactUtf8ByteLength(at) <= minCap : false),
				check("above_within_cap", true, above.available === true ? exactUtf8ByteLength(above) <= minCap + 1 : false),
			],
			"predecessor emitted an oversized record below the minimum truthful envelope",
		),
	)
}

// =======================================================================
// 16. ACT-CLINEMM-RCT-01-C1-C1-C1-C1 — STRICT EXECUTABLE MODEL↔PRODUCTION
//     KEYED CORRESPONDENCE.
//
// The VERIFIED section-14 model functions are ported verbatim into finite
// executable form here and executed on the SAME inputs as the ACTUAL
// production recorder/selector/serializer. Every compared field is KEYED and
// EXACT (origin token, priority tokens, emitted ordinals, unavailability).
// No expectation constant replaces the model: the MODEL computes the value.
// =======================================================================

type MOrigin =
	| "KnownOriginal"
	| "EarliestRetained"
	| "OmittedForExport"
	| "NoDecompositionObserved"
	| "UnknownPriorHistory"
const ORIGIN_TOKEN: Record<MOrigin, string> = {
	KnownOriginal: "origin_known_original",
	EarliestRetained: "origin_earliest_retained",
	OmittedForExport: "origin_omitted_for_export",
	NoDecompositionObserved: "origin_no_decomposition_observed",
	UnknownPriorHistory: "origin_unknown_prior_history",
}
const M_ORIGIN_TOKENS: readonly string[] = Object.values(ORIGIN_TOKEN)
const M_SUBSTANTIVE = new Set(["propose_breakdown", "decompose_item", "admit_relative_obligation"])
const M_REFUSAL = new Set(["refused", "unresolved", "not_persisted", "recon_not_applied", "recon_unresolved"])
const M_TERMINAL = new Set(["evaluate_completion", "cancel"])

interface MEvent {
	readonly cls: string
	readonly fam: string
	readonly before: number
	readonly after: number
	readonly identityKnown: boolean
}
interface MObs {
	readonly chain: readonly MEvent[]
	readonly cut: number
	readonly evicted: number
	readonly restored: boolean
	readonly conflict: boolean
	readonly observerFailed: boolean
}

const mCommitted = (e: MEvent): boolean => e.cls === "committed"
const mAdv = (e: MEvent): boolean => e.after === e.before + 1
const mSubstantive = (e: MEvent): boolean => M_SUBSTANTIVE.has(e.fam)
const mCommittedSubstantive = (e: MEvent): boolean => mCommitted(e) && mSubstantive(e)

function mFirstSubstantive(chain: readonly MEvent[]): number {
	for (let i = 0; i < chain.length; i += 1) if (mCommittedSubstantive(chain[i]!)) return i
	return chain.length
}
function mChainPrefixValid(chain: readonly MEvent[], k: number): boolean {
	for (let i = 1; i <= k; i += 1) {
		const e = chain[i - 1]!
		if (!e.identityKnown || !mAdv(e)) return false
		if (i === 1 ? e.before !== 0 : e.before !== chain[i - 2]!.after) return false
	}
	return true
}
function mChainCoversCut(chain: readonly MEvent[], cut: number): boolean {
	if (!mChainPrefixValid(chain, chain.length)) return false
	return chain.length === 0 ? cut === 0 : chain[chain.length - 1]!.after === cut
}
const mObservationComplete = (o: MObs): boolean =>
	!o.conflict && !o.observerFailed && o.evicted === 0 && !o.restored && mChainCoversCut(o.chain, o.cut)
function mPrefixThroughOriginal(o: MObs): boolean {
	const f = mFirstSubstantive(o.chain)
	return (
		!o.conflict &&
		!o.observerFailed &&
		o.evicted === 0 &&
		!o.restored &&
		f < o.chain.length &&
		mChainPrefixValid(o.chain, f + 1)
	)
}
function mClassifyOrigin(o: MObs): MOrigin {
	const f = mFirstSubstantive(o.chain)
	if (f < o.chain.length) return mPrefixThroughOriginal(o) ? "KnownOriginal" : "EarliestRetained"
	return mObservationComplete(o) ? "NoDecompositionObserved" : "UnknownPriorHistory"
}
type MIncoming = "InKnownOriginal" | "InEarliestRetained" | "InOmitted" | "InNoDecomposed" | "InUnknown"
const M_INCOMING: Record<string, MIncoming> = {
	origin_known_original: "InKnownOriginal",
	origin_earliest_retained: "InEarliestRetained",
	origin_omitted_for_export: "InOmitted",
	origin_no_decomposition_observed: "InNoDecomposed",
	origin_unknown_prior_history: "InUnknown",
}
function mCandidateOrigin(incoming: MIncoming, originalKept: boolean): MOrigin {
	switch (incoming) {
		case "InKnownOriginal":
			return originalKept ? "KnownOriginal" : "OmittedForExport"
		case "InEarliestRetained":
			return originalKept ? "EarliestRetained" : "OmittedForExport"
		case "InNoDecomposed":
			return "NoDecompositionObserved"
		case "InOmitted":
			return "OmittedForExport"
		default:
			return "UnknownPriorHistory"
	}
}
function mCurrentPriorityTokens(omitted: number, anchorKept: boolean): string[] {
	return omitted > 0 ? [anchorKept ? "priority_retention_applied" : "priority_anchors_not_retained"] : []
}
const mTerminalAuthority = (e: MEvent): boolean => mCommitted(e) && M_TERMINAL.has(e.fam) && mAdv(e)
const mRefusalRecoveryCls = (e: MEvent): boolean => M_REFUSAL.has(e.cls)

function mWalkByAdmissible(
	admissible: (chosen: readonly number[]) => boolean,
	priority: readonly number[],
	chosen: readonly number[] = [],
): number[] {
	if (priority.length === 0) return [...chosen]
	const next = priority[0]!
	const rest = priority.slice(1)
	return admissible([...chosen, next])
		? mWalkByAdmissible(admissible, rest, [...chosen, next])
		: mWalkByAdmissible(admissible, rest, chosen)
}

const M_CLS: Record<string, string> = {
	committed_acknowledged: "committed",
	committed_reconciled: "committed",
	refused: "refused",
	not_persisted: "not_persisted",
	commit_unresolved: "unresolved",
	reconciliation_not_applied: "recon_not_applied",
	reconciliation_unresolved: "recon_unresolved",
	baseline_loaded: "baseline_loaded",
}
function mEventOf(e: TwlEvolutionTimelineWindow["events"][number]): MEvent {
	return {
		cls: M_CLS[e.eventClass] ?? "unknown",
		fam: e.family,
		before: e.beforeRevision ?? 0,
		after: e.afterRevision ?? 0,
		identityKnown: e.identityStatus === "present",
	}
}
function mObsOf(w: TwlEvolutionTimelineWindow): MObs {
	const chain = w.events
		.filter((e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled")
		.map(mEventOf)
	return {
		chain,
		cut: w.snapshotRevision ?? 0,
		evicted: w.counts.evicted,
		restored: w.coverage.reasons.includes("restored_baseline_prior_history_unknown"),
		conflict: w.coverage.reasons.includes("conflicting_committed_identity"),
		observerFailed: w.coverage.reasons.includes("observer_failed"),
	}
}
function mOriginTokenOfWindow(w: TwlEvolutionTimelineWindow): string {
	return M_ORIGIN_TOKENS.find((t) => w.coverage.reasons.includes(t)) ?? "origin_unknown_prior_history"
}

/** The model's frozen anchor plan, computed from the MODEL predicates only. */
function mAnchorPlan(events: readonly MEvent[]): number[] {
	const order: number[] = []
	const take = (idx: number): void => {
		if (idx < 0 || order.includes(idx)) return
		order.push(idx)
	}
	take(events.findIndex((e) => mCommittedSubstantive(e)))
	let latestRefusal = -1
	for (let i = events.length - 1; i >= 0; i -= 1) {
		if (mRefusalRecoveryCls(events[i]!)) {
			latestRefusal = i
			break
		}
	}
	take(latestRefusal)
	let latestTerminal = -1
	for (let i = events.length - 1; i >= 0; i -= 1) {
		if (mTerminalAuthority(events[i]!)) {
			latestTerminal = i
			break
		}
	}
	take(latestTerminal)
	for (let i = 0; i < events.length; i += 1) {
		if (mCommittedSubstantive(events[i]!) && !order.includes(i)) take(i)
	}
	return order
}

// INDEPENDENT complete-envelope byte model (contract requirement): events +
// conserved counts + REQUIRED metadata, serialized as exact UTF-8 JSON.
const CARRIED_DROP = new Set<string>([
	...M_ORIGIN_TOKENS,
	"priority_retention_applied",
	"priority_anchors_not_retained",
])
function mCandidateBytes(
	base: TwlEvolutionTimelineWindow,
	keepIndices: readonly number[],
	originToken: string,
	priorityTokens: readonly string[],
	preExportRetained: number,
	alreadyOmitted: number,
): number {
	const sorted = [...keepIndices].sort((a, b) => a - b)
	const total = base.events.length
	const omitted = alreadyOmitted + (total - sorted.length)
	const truncated = omitted > 0
	const events = sorted.map((i) => base.events[i]!).map((e) => ({ ...e, affectedRefs: [...e.affectedRefs] }))
	const carried = base.coverage.reasons.filter((r) => !CARRIED_DROP.has(r))
	const reasons = [
		...new Set([
			...carried,
			...(truncated ? ["export_byte_budget_omitted", "emitted_history_truncated"] : []),
			...priorityTokens,
			originToken,
		]),
	]
	const downgrade = (h: string): string => (truncated && h === "complete" ? "partial" : h)
	const envelope: TwlEvolutionTimelineWindow = {
		...base,
		scope: { ...base.scope },
		events,
		lowerOrdinal: events.length > 0 ? events[0]!.ordinal : null,
		upperOrdinal: events.length > 0 ? events[events.length - 1]!.ordinal : null,
		counts: {
			...base.counts,
			retained: preExportRetained,
			emittedEvents: events.length,
			omittedForExport: omitted,
		},
		coverage: {
			...base.coverage,
			taskHistory: downgrade(base.coverage.taskHistory) as TwlEvolutionTimelineWindow["coverage"]["taskHistory"],
			emittedHistory: downgrade(base.coverage.emittedHistory) as TwlEvolutionTimelineWindow["coverage"]["emittedHistory"],
			reasons,
		},
		truncatedForExport: truncated,
	}
	return exactUtf8ByteLength(envelope)
}

interface ModelDecision {
	readonly available: boolean
	readonly ordinals: readonly number[]
	readonly originToken: string
	readonly priorityTokens: readonly string[]
}

/** The MODEL decides the emission for (window, cap) — no production call. */
function mDecide(base: TwlEvolutionTimelineWindow, cap: number): ModelDecision {
	const preExportRetained = base.counts.retained
	const total = base.events.length
	const alreadyOmitted = Math.max(0, preExportRetained - total)
	const incoming = M_INCOMING[mOriginTokenOfWindow(base)] ?? "InUnknown"
	const events = base.events.map(mEventOf)
	const plan = mAnchorPlan(events)
	const priority: number[] = [...plan]
	for (let i = total - 1; i >= 0; i -= 1) if (!priority.includes(i)) priority.push(i)
	const originIdx = events.findIndex((e) => mCommittedSubstantive(e))
	const tokensFor = (chosen: readonly number[]): { originToken: string; priorityTokens: string[] } => {
		const sorted = [...chosen].sort((a, b) => a - b)
		const omitted = alreadyOmitted + (total - sorted.length)
		const originalKept = originIdx >= 0 && sorted.includes(originIdx)
		const originToken = ORIGIN_TOKEN[mCandidateOrigin(incoming, originalKept)]
		const anchorKept = sorted.some((i) => plan.includes(i))
		return { originToken, priorityTokens: mCurrentPriorityTokens(omitted, anchorKept) }
	}
	const admissible = (chosen: readonly number[]): boolean => {
		const t = tokensFor(chosen)
		return mCandidateBytes(base, chosen, t.originToken, t.priorityTokens, preExportRetained, alreadyOmitted) <= cap
	}
	if (!admissible([])) return { available: false, ordinals: [], originToken: "", priorityTokens: [] }
	const chosen = mWalkByAdmissible(admissible, priority)
	const t = tokensFor(chosen)
	const sorted = [...chosen].sort((a, b) => a - b)
	return {
		available: true,
		ordinals: sorted.map((i) => base.events[i]!.ordinal),
		originToken: t.originToken,
		priorityTokens: t.priorityTokens,
	}
}

// ---- Keyed fixtures: the SAME inputs for the model and for production ----
const R05A_KEYED_ROSTER = [
	"complete_known_original",
	"R1_gap",
	"R2_missing_suffix",
	"R3_original_omitted",
	"no_decomposition_complete",
	"restored_baseline",
	"evicted_prefix",
	"history_conflict",
	"malformed_noncommitted_terminal",
	"candidate_classes_recency",
	"feasible_fallback",
] as const

function kWin(): TwlEvolutionTimelineRecorder {
	return createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
}
function kCommit(r: TwlEvolutionTimelineRecorder, tr: string, before: number, after: number, family: string, refs?: string[]): void {
	r.recordCommitted({
		reconciled: false,
		transitionId: tr,
		beforeRevision: before,
		afterRevision: after,
		family: family as never,
		...(refs ? { affectedRefs: refs } : {}),
	})
}

function keyedFixtures(): Array<{ key: string; window: TwlEvolutionTimelineWindow }> {
	const out: Array<{ key: string; window: TwlEvolutionTimelineWindow }> = []
	{
		const r = kWin()
		kCommit(r, "k1", 0, 1, "initialize")
		kCommit(r, "k2", 1, 2, "propose_breakdown")
		kCommit(r, "k3", 2, 3, "record_round")
		out.push({ key: "complete_known_original", window: asWindow(r.freeze({ snapshotRevision: 3, snapshotOrigin: "live" })) })
	}
	{
		const r = kWin()
		kCommit(r, "g1", 0, 1, "initialize")
		kCommit(r, "g2", 2, 3, "decompose_item")
		out.push({ key: "R1_gap", window: asWindow(r.freeze({ snapshotRevision: 3, snapshotOrigin: "live" })) })
	}
	{
		const r = kWin()
		kCommit(r, "s1", 0, 1, "initialize")
		out.push({ key: "R2_missing_suffix", window: asWindow(r.freeze({ snapshotRevision: 3, snapshotOrigin: "live" })) })
	}
	out.push({ key: "R3_original_omitted", window: r05aThreeEventWindow() })
	{
		const r = kWin()
		kCommit(r, "n1", 0, 1, "initialize")
		kCommit(r, "n2", 1, 2, "record_round")
		out.push({ key: "no_decomposition_complete", window: asWindow(r.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })) })
	}
	{
		const r = kWin()
		r.recordBaselineLoaded({ revision: 17 })
		out.push({ key: "restored_baseline", window: asWindow(r.freeze({ snapshotRevision: 17, snapshotOrigin: "live" })) })
	}
	{
		const r = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 3, exportByteBudget: 128 * 1024 })
		kCommit(r, "e1", 0, 1, "initialize")
		kCommit(r, "e2", 1, 2, "propose_breakdown")
		kCommit(r, "e3", 2, 3, "record_round")
		kCommit(r, "e4", 3, 4, "record_round")
		kCommit(r, "e5", 4, 5, "decompose_item")
		out.push({ key: "evicted_prefix", window: asWindow(r.freeze({ snapshotRevision: 5, snapshotOrigin: "live" })) })
	}
	{
		const r = kWin()
		kCommit(r, "h1", 0, 1, "propose_breakdown")
		kCommit(r, "h1", 0, 9, "propose_breakdown")
		out.push({ key: "history_conflict", window: asWindow(r.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })) })
	}
	{
		const r = kWin()
		kCommit(r, "t1", 0, 1, "initialize")
		r.recordNonCommitted({ eventClass: "refused", family: "evaluate_completion", beforeRevision: 1, afterRevision: 1 })
		kCommit(r, "t2", 1, 1, "evaluate_completion")
		out.push({
			key: "malformed_noncommitted_terminal",
			window: asWindow(r.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })),
		})
	}
	{
		const r = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 50, exportByteBudget: 128 * 1024 })
		kCommit(r, "tr-init", 0, 1, "initialize")
		kCommit(r, "tr-bd", 1, 2, "propose_breakdown")
		r.recordNonCommitted({ eventClass: "refused", family: "attest_semantic_completion", beforeRevision: 2, afterRevision: 2, candidateRevision: 3 })
		for (let i = 0; i < 24; i += 1) kCommit(r, `tr-round-${i}`, i + 2, i + 3, "record_round")
		kCommit(r, "tr-term", 26, 27, "evaluate_completion")
		out.push({ key: "candidate_classes_recency", window: asWindow(r.freeze({ snapshotRevision: 27, snapshotOrigin: "live" })) })
	}
	{
		const r = kWin()
		kCommit(r, "f1", 0, 1, "propose_breakdown", ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"])
		kCommit(r, "f2", 1, 2, "record_round")
		out.push({ key: "feasible_fallback", window: asWindow(r.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })) })
	}
	return out
}

// ---- 16. Keyed MODEL↔PRODUCTION comparison rows ----
{
	const fixtures = keyedFixtures()
	const declared = [...R05A_KEYED_ROSTER].sort()
	const observedKeys = fixtures.map((f) => f.key).sort()
	const rosterExact = declared.length === observedKeys.length && declared.every((k, i) => k === observedKeys[i])
	const PRIO_TOKENS = ["priority_retention_applied", "priority_anchors_not_retained"]
	let capsCompared = 0
	let availabilityMatches = 0
	let availableCount = 0
	let emissionMatches = 0
	let originMatches = 0
	let priorityMatches = 0
	let baseOriginMatches = 0
	let conservationOk = true
	const mismatches: string[] = []
	for (const fixture of fixtures) {
		const full = exactUtf8ByteLength(fixture.window)
		let minCap = -1
		for (let c = 0; c <= full; c += 1) {
			if (applyEvolutionTimelineBudget(fixture.window, c).available === true) {
				minCap = c
				break
			}
		}
		const caps = [
			...new Set([
				minCap - 1,
				minCap,
				minCap + 1,
				minCap + 2,
				...Array.from({ length: 24 }, (_, i) => Math.floor(minCap + (i * (full - minCap)) / 24)),
				full - 2,
				full - 1,
				full,
				full + 1,
			]),
		]
			.filter((c) => c >= 0)
			.sort((a, b) => a - b)
		if (ORIGIN_TOKEN[mClassifyOrigin(mObsOf(fixture.window))] === originTokenOf(fixture.window)) baseOriginMatches += 1
		else mismatches.push(`${fixture.key}:base_origin model=${mClassifyOrigin(mObsOf(fixture.window))} prod=${originTokenOf(fixture.window)}`)
		for (const cap of caps) {
			const prod = applyEvolutionTimelineBudget(fixture.window, cap)
			const model = mDecide(fixture.window, cap)
			capsCompared += 1
			if (prod.available !== model.available) {
				mismatches.push(`${fixture.key}:cap=${cap} availability prod=${prod.available} model=${model.available}`)
				continue
			}
			availabilityMatches += 1
			if (prod.available !== true) continue
			availableCount += 1
			const pOrd = prod.events.map((e) => e.ordinal).join(",")
			const pOrigin = originTokenOf(prod)
			const pPriority = PRIO_TOKENS.filter((t) => prod.coverage.reasons.includes(t)).join(",")
			if (pOrd === model.ordinals.join(",")) emissionMatches += 1
			else mismatches.push(`${fixture.key}:cap=${cap} emission prod=${pOrd} model=${model.ordinals.join(",")}`)
			if (pOrigin === model.originToken) originMatches += 1
			else mismatches.push(`${fixture.key}:cap=${cap} origin prod=${pOrigin} model=${model.originToken}`)
			if (pPriority === model.priorityTokens.join(",")) priorityMatches += 1
			else mismatches.push(`${fixture.key}:cap=${cap} priority prod=${pPriority} model=${model.priorityTokens.join(",")}`)
			if (
				prod.counts.emittedEvents !== prod.events.length ||
				prod.counts.retained !== prod.counts.emittedEvents + prod.counts.omittedForExport
			)
				conservationOk = false
		}
	}
	// Deliberate-mismatch discriminator: a start-zero origin shortcut must be
	// DETECTED as disagreeing with the model on the reproduced cases.
	const startZero = (w: TwlEvolutionTimelineWindow): MOrigin => {
		const o = mObsOf(w)
		const hasSub = mFirstSubstantive(o.chain) < o.chain.length
		const atZero = o.chain.length > 0 && o.chain[0]!.before === 0
		if (hasSub) return atZero ? "KnownOriginal" : "EarliestRetained"
		return atZero ? "NoDecompositionObserved" : "UnknownPriorHistory"
	}
	const shortcutDisagreements = fixtures.filter(
		(f) => ORIGIN_TOKEN[startZero(f.window)] !== ORIGIN_TOKEN[mClassifyOrigin(mObsOf(f.window))],
	).length
	rows.push(
		row(
			"R05AKeyedModelProductionCorrespondence",
			"the VERIFIED model functions decide the SAME keyed outcome as the ACTUAL production selector/recorder/serializer over the exercised finite domain",
			[
				check("roster_exact", true, rosterExact),
				check("keys_compared", R05A_KEYED_ROSTER.length, fixtures.length),
				check("caps_compared_positive", true, capsCompared > 0),
				check("availability_matches", capsCompared, availabilityMatches),
				check("available_outcomes", availableCount, originMatches),
				check("emission_matches", availableCount, emissionMatches),
				check("priority_matches", availableCount, priorityMatches),
				check("base_origin_matches", fixtures.length, baseOriginMatches),
				check("conservation_ok", true, conservationOk),
				check("mismatches", "", mismatches.slice(0, 3).join(" | ")),
				check("shortcut_discriminator", true, shortcutDisagreements > 0),
			],
			"predecessor compared production output against frozen literals only; a model/production disagreement was undetectable",
		),
	)
}

// ---- Run the pinned Dafny verifier ----
const verify = spawnSync(DAFNY, ["verify", "--function-syntax:3", "--quantifier-syntax:3", MODEL], { encoding: "utf8" })
const combined = `${verify.stdout ?? ""}\n${verify.stderr ?? ""}`
const summary = (combined.match(/Dafny program verifier finished with (\d+) verified, (\d+) errors/) ?? [])[0] ?? "unparsed"
const verifiedCount = Number((summary.match(/(\d+) verified/) ?? [])[1] ?? 0)
const errorCount = Number((summary.match(/(\d+) errors/) ?? [])[1] ?? -1)
const dafnyVersion = (spawnSync(DAFNY, ["--version"], { encoding: "utf8" }).stdout ?? "").trim()

const result = {
	act: "ACT-CLINEMM-TDP-02-C1",
	contract: "tools/formal-verification/verification/tdp02c1.evolution-timeline-contract.dfy",
	dafnyVersion,
	dafny: { summary, verifiedCount, errorCount, pass: errorCount === 0 && verifiedCount > 0 },
	rows,
	allRowsPass: rows.every((r) => r.pass),
}

console.log(JSON.stringify(result, null, 2))
process.exit(result.allRowsPass && result.dafny.pass ? 0 : 1)
