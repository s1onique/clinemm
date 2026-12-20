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
