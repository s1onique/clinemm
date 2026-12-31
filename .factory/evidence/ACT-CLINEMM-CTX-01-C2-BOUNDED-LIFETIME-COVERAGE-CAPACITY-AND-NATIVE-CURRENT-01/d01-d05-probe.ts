/**
 * ACT-CLINEMM-CTX-01-C2 — D01..D05 PREIMAGE / REPAIRED PROBE.
 *
 * REAL_PRODUCTION_SEAM reducer/API probe with SYNTHETIC input (NOT a live
 * provider/UI measurement): it drives the ACTUAL production context-accounting
 * module exports over the frozen reviewer traces, so the difference between the
 * C1 preimage module and the repaired module is produced by real production code.
 *
 * Usage:
 *   bun d01-d05-probe.ts <absolute-path-to-context-accounting-report.ts> <label>
 */

import { pathToFileURL } from "node:url"

const modulePath = process.argv[2]
const label = process.argv[3] ?? "unlabelled"
if (!modulePath) {
	console.error("usage: d01-d05-probe.ts <module-path> [label]")
	process.exit(2)
}

const mod: any = await import(pathToFileURL(modulePath).href)

/** C2 admission authority exists only in the repaired module. */
const hasAuthority = typeof mod.authorizeContextAccountingScope === "function"
const authorize = (sessionId: string, incarnationId?: string): boolean =>
	hasAuthority ? mod.authorizeContextAccountingScope(sessionId, incarnationId) : true
const retire = (sessionId: string, incarnationId?: string): void => {
	if (typeof mod.retireContextAccountingScope === "function") {
		mod.retireContextAccountingScope(sessionId, incarnationId)
	}
}

/** Frozen reviewer occupancy authority: known served occupancy of 90 tokens. */
const K = { state: "single", attemptCount: 1, value: 90 }

/** The frozen reviewer observation shape. */
const obs = (occurrenceKey: string, reportedInputTotal?: number, extra: Record<string, unknown> = {}) => ({
	occurrenceKey,
	...(reportedInputTotal !== undefined ? { reportedInputTotal } : {}),
	requestOccupancy: K,
	effectiveCapacity: 500,
	...extra,
})

const record = (sessionId: string, observation: unknown, incarnationId?: string): void =>
	mod.recordContextAccountingObservation(sessionId, observation, incarnationId)
const cut = (sessionId: string, incarnationId?: string): any =>
	mod.cutHostContextAccountingReportForSession(sessionId, incarnationId)

/** Compact projection of the observed accounting result. */
function project(report: any) {
	if (!report) return { report: null }
	const snapshot = report.snapshot ?? report
	return {
		coverage: snapshot.coverage,
		logicalRequests: snapshot.logicalRequests,
		logicalRequestsCoverage: snapshot.logicalRequestsCoverage,
		inputCoverage: snapshot.reportedInput?.coverage,
		inclusiveTotal: snapshot.reportedInput?.inclusiveTotal,
		occupancyCoverage: snapshot.occupancy?.coverage,
		capacityCoverage: snapshot.capacity?.coverage,
	}
}

console.log(`# ACT-CLINEMM-CTX-01-C2 d01-d05 probe`)
console.log(`module=${modulePath}`)
console.log(`label=${label}`)
console.log(`hasAdmissionAuthority=${hasAuthority}`)

// ---------------------------------------------------------------- D01
{
	const session = "d01-session"
	authorize(session)
	record(session, obs("d01-req-old", 100))
	const before = project(cut(session))
	// 1,025 other observed + cut subjects: BOTH bounded caches (retired markers
	// 1,024 and retained terminal snapshots 256) are actually exceeded.
	for (let index = 0; index < 1025; index += 1) {
		const other = `d01-other-${index}`
		authorize(other)
		record(other, obs(`d01-other-req-${index}`, 100))
		cut(other)
	}
	// A LATE delivery for the closed incarnation — no new authorisation.
	record(session, obs("d01-req-late", 999))
	const after = project(cut(session))
	console.log(`D01 into=${JSON.stringify(before)}`)
	console.log(`D01 out=${JSON.stringify(after)}`)
	// D01 RED discriminator: the CLOSED incarnation republished a NEW exact
	// accounting value (100 -> 999) instead of staying closed.
	console.log(`D01 reopenedToLateValue=${after.inclusiveTotal === 999}`)
	console.log(`D01 closedAccountingConserved=${after.inclusiveTotal === 100 || after.inclusiveTotal === null}`)
}

// ---------------------------------------------------------------- D02
{
	const session = "d02-session"
	authorize(session)
	record(session, obs("d02-req-first", 100))
	// 1,100 other LIVE scopes, none cut: the live-scope registry bound (64) is
	// exceeded many times over and any bounded lost-history memory (1,024) is
	// exhausted, while the original subject stays LIVE.
	for (let index = 0; index < 1100; index += 1) {
		const other = `d02-other-${index}`
		authorize(other)
		record(other, obs(`d02-other-req-${index}`, 100))
	}
	record(session, obs("d02-req-late", 999))
	const after = project(cut(session))
	console.log(`D02 out=${JSON.stringify(after)}`)
	// D02 RED discriminator: lost evidence from the evicted live scope is
	// forgotten and the late sample yields an apparently COMPLETE reset scope.
	console.log(`D02 resetComplete=${after.coverage === "complete"}`)
	console.log(`D02 lossRemembered=${after.coverage !== "complete" || after.inputCoverage !== "available"}`)
}

// ---------------------------------------------------------------- D03
{
	const session = "d03-session"
	authorize(session)
	record(session, obs("d03-req-unidentified", 100, { identified: false }))
	const after = project(cut(session))
	console.log(`D03 out=${JSON.stringify(after)}`)
}

// ---------------------------------------------------------------- D04
{
	const session = "d04-session"
	authorize(session)
	record(session, obs("d04-req-1", 100))
	record(session, obs("d04-req-2", undefined))
	const after = project(cut(session))
	console.log(`D04 out=${JSON.stringify(after)}`)
}

// ---------------------------------------------------------------- D05
{
	const session = "d05-session"
	authorize(session)
	record(session, obs("d05-req-1", 5000))
	record(session, obs("d05-req-2", 10))
	const after = project(cut(session))
	console.log(`D05 out=${JSON.stringify(after)}`)
	console.log(`D05 exactMax=${after.coverage === "complete" && after.inputCoverage === "available"}`)
}

retire("d05-session")
