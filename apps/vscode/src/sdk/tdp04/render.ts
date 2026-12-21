/**
 * ACT-CLINEMM-TDP-04 — deterministic human-readable report renderer.
 *
 * Short, diff-friendly, no model-authored text, no raw absolute paths, no
 * dynamic run timestamp. Every number is read from the profile; nothing is
 * recomputed here.
 */

import type { QualifiedCount, QualifiedShare } from "./core"
import type { DecompositionProfile } from "./profile"

function qc(c: QualifiedCount): string {
	const v = c.value === null ? "null" : String(c.value)
	const reasons = c.reasons.length > 0 ? ` [${c.reasons.join(",")}]` : ""
	return `${v} (${c.kind}; basis=${c.basis}; pop=${c.population}; unit=${c.unit})${reasons}`
}

function qs(s: QualifiedShare): string {
	const num = s.numerator === null ? "null" : String(s.numerator)
	const den = s.denominator === null ? "null" : String(s.denominator)
	const reasons = s.reasons.length > 0 ? ` [${s.reasons.join(",")}]` : ""
	return `${num}/${den} (${s.kind}; basis=${s.basis}; pop=${s.population})${reasons}`
}

export function renderReport(profile: DecompositionProfile): string {
	const L: string[] = []
	L.push("# TDP-04 decomposition profile")
	L.push("")
	L.push(`act=${profile.actId}`)
	L.push(`profileSchemaVersion=${profile.profileSchemaVersion}`)
	const p = profile.provenance
	L.push("")
	L.push("## Capture / coverage")
	L.push(
		`inputType=${p.inputType} member=${p.memberName} memberBytes=${p.memberBytes ?? "null"} memberSha256=${p.memberSha256 ?? "null"}`,
	)
	L.push(`recordIndex=${p.recordIndex} recordCount=${p.recordCount} recordSha256=${p.recordSha256 ?? "null"}`)
	L.push(
		`capturedAt=${p.capturedAt ?? "null"} captureOrigin=${p.captureOrigin ?? "null"} ledgerRevision=${p.ledgerRevision ?? "null"}`,
	)
	L.push(
		`scope.sessionId=${p.scope.sessionId ?? "null"} scope.taskId=${p.scope.taskId ?? "null"} scope.observationEpoch=${p.scope.observationEpoch ?? "null"}`,
	)
	const v = profile.versions
	L.push(
		`versions: outer=${v.outer.declared ?? "null"}(supported=${v.outer.supported}) graph=${v.graph.class}(${v.graph.declared ?? "null"}) timeline=${v.timeline.class}(${v.timeline.declared ?? "null"}) attemptEconomics=${v.attemptEconomics.class}(${v.attemptEconomics.declared ?? "null"})`,
	)
	// ACT-CLINEMM-TDP-04-C2 — the composed admission authority is reported from
	// the SAME qualified result the JSON profile carries.
	const adm = profile.admission
	L.push(
		`admission: envelope=${adm.envelope.supported} selectedCut=${adm.selectedCut ?? "null"} graph=${adm.graph.status} timeline=${adm.timeline.status} attemptEconomics=${adm.attemptEconomics.status}`,
	)
	L.push(
		`admissionGraphReasons=${JSON.stringify(adm.graph.reasons)} admissionTimelineReasons=${JSON.stringify(adm.timeline.reasons)} admissionEconomicsReasons=${JSON.stringify(adm.attemptEconomics.reasons)}`,
	)
	L.push("")
	L.push("## Committed shape")
	if (profile.graph === null) {
		L.push("graph=unavailable (no committedDecomposition subrecord; never an empty graph)")
	} else {
		const g = profile.graph
		L.push(
			`graphClass=${g.class} coverageGraph=${g.coverageGraph ?? "null"} coverageComplete=${g.coverageComplete} valid=${g.validation.valid}`,
		)
		L.push(`emittedNodes=${qc(g.emittedNodes)}`)
		L.push(`parentChildEdges=${qc(g.parentChildEdges)} dependencyEdges=${qc(g.dependencyEdges)}`)
		L.push(
			`rootPresent=${g.rootPresent} rootChildCount=${qc(g.rootChildCount)} maxFanout=${qc(g.maxFanout)} maxDepth=${qc(g.maxDepth)}`,
		)
		L.push(`nodesConservation=${JSON.stringify(g.nodesConservation)}`)
		L.push(`edgesConservation=${JSON.stringify(g.edgesConservation)}`)
		L.push(`states=${JSON.stringify(g.states)} assurance=${JSON.stringify(g.assurance)}`)
		L.push(`validation=${JSON.stringify(g.validation)}`)
	}
	L.push("")
	L.push("## Graph-local allocation concentration (charged rounds: scheduling accounting)")
	const wc = profile.workConcentration
	L.push(`rootCharge=${qc(wc.rootCharge)}`)
	L.push(`top1=${wc.top1.rowAlias ?? "null"} ${qc(wc.top1.charge)} tieBreak=${wc.tieBreak}`)
	L.push(`emittedSetTotal=${qc(wc.emittedSetTotal)}`)
	L.push(`rootShare=${qs(wc.denominator)}`)
	L.push(`committedTotal=${qc(wc.committedTotal)} breakdownOmittedItems=${wc.committedBreakdownOmitted ?? "null"}`)
	L.push(`ownerlessRounds=${qc(wc.ownerless.rounds)} window=${wc.ownerless.window ?? "null"}`)
	L.push("")
	L.push("## Observed evolution / settlements")
	if (profile.evolution === null) {
		L.push("evolution=unavailable (no evolutionTimeline subrecord)")
	} else {
		const e = profile.evolution
		L.push(`timelineClass=${e.class} exactHistory=${e.exactHistory}`)
		L.push(`eventClassCounts=${JSON.stringify(e.eventClassCounts)}`)
		L.push(`familyCounts=${JSON.stringify(e.familyCounts)}`)
		L.push(`counts=${JSON.stringify(e.counts)}`)
		L.push(`coverage=${JSON.stringify(e.coverage)}`)
		L.push(`snapshot=${JSON.stringify(e.snapshot)}`)
		L.push(`reasons=${JSON.stringify(e.reasons)}`)
	}
	const sr = profile.settlementRenewal
	L.push(
		`settled.hostVerified=${qc(sr.settledOutcomes.hostVerified)} settled.semanticAttested=${qc(sr.settledOutcomes.semanticAttested)}`,
	)
	L.push(
		`checkpoint.nodesWithCheckpoint=${qc(sr.checkpointUpdates.nodesWithCheckpoint)} checkpoint.events=${sr.checkpointUpdates.familyCheckpointEvents ?? "null"}`,
	)
	L.push(
		`boundaries.expiries=${qc(sr.allocationBoundaries.expiries)} renewals=${qc(sr.allocationBoundaries.renewals)} yields=${qc(sr.allocationBoundaries.yields)}`,
	)
	L.push(`firstSettlement=${sr.firstSettlement.kind} [${sr.firstSettlement.reasons.join(",")}]`)
	L.push("")
	L.push("## Attempt-owner economics (physical-attempt basis)")
	const ae = profile.attemptEconomics
	L.push(
		`attemptEconomics.class=${ae.class} attributable=${ae.attributable} comparableAsSubmittedAttemptDenominator=${ae.comparableAsSubmittedAttemptDenominator} populationSemantics=${ae.populationSemantics}`,
	)
	L.push(
		`versionReason=${ae.versionReason ?? "null"} schemaVersion=${ae.schemaVersion ?? "null"} eligibleAttempts=${ae.eligibleAttempts ?? "null"} coverage=${ae.coverage ?? "null"} replayDetection=${ae.replayDetection ?? "null"}`,
	)
	L.push(
		`emittedMetrics=${ae.emittedMetrics ?? "null"} omittedMetrics=${ae.omittedMetrics ?? "null"} costProvenance=${ae.costProvenance ?? "null"} logicalBasisIncluded=${ae.logicalBasisIncluded === null ? "null" : String(ae.logicalBasisIncluded)} logicalAggregate=${ae.logicalAggregate ?? "null"}`,
	)
	if (ae.adapterLoss !== null) L.push(`adapterLoss=${JSON.stringify(ae.adapterLoss)}`)
	for (const m of ae.metrics) {
		L.push(
			`- metric=${m.metric} known=${m.knownCount ?? "null"} unknown=${m.unknownCount ?? "null"} eligible=${m.eligibleUnique ?? "null"} conserved=${m.conserved} knownSubtotal=${qc(m.knownSubtotal)} coverage=${m.coverage ?? "null"}`,
		)
		for (const part of m.partitions) {
			L.push(
				`    partition[${part.semantics}] knownCount=${part.knownCount ?? "null"} subtotal=${qc(part.populationSubtotal)} ownerlessKnown=${qc(part.ownerlessKnown)} unattributedKnown=${qc(part.unattributedKnown)} conserved=${part.partitionConserved}`,
			)
			for (const b of part.owned) {
				L.push(`      owner[${b.ownerRef ?? "null"}] knownCount=${b.knownCount ?? "null"} subtotal=${qc(b.subtotal)}`)
			}
		}
	}
	L.push("")
	L.push("## Timing / cost")
	L.push(
		`serviceDuration=${qc(sr.timing.serviceDuration.subtotal)} clockDomain=${sr.timing.serviceDuration.clockDomain ?? "null"} overlapMeasured=${sr.timing.serviceDuration.overlapMeasured === null ? "null" : String(sr.timing.serviceDuration.overlapMeasured)} impliesLogicalWallTime=${sr.timing.serviceDuration.impliesLogicalWallTime === null ? "null" : String(sr.timing.serviceDuration.impliesLogicalWallTime)}`,
	)
	L.push(`wallTime=${sr.timing.wallTime.kind} [${sr.timing.wallTime.reasons.join(",")}]`)
	L.push(`cost=${sr.timing.cost.kind} [${sr.timing.cost.reasons.join(",")}]`)
	L.push("")
	L.push("## Joins")
	L.push(`graphEconomicsJoin=${profile.joins.graphEconomicsJoin.kind} [${profile.joins.graphEconomicsJoin.reasons.join(",")}]`)
	L.push(`graphTimelineJoin=${profile.joins.graphTimelineJoin.kind} [${profile.joins.graphTimelineJoin.reasons.join(",")}]`)
	L.push(`sameCutJuxtaposition=${profile.joins.sameCutJuxtaposition}`)
	L.push("")
	L.push("## Unknowns and limitations")
	for (const l of profile.limitations) L.push(`- ${l}`)
	L.push("")
	return L.join("\n")
}

export function renderJson(profile: DecompositionProfile): string {
	return `${JSON.stringify(profile, null, 2)}\n`
}
