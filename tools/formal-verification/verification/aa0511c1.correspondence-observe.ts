// ACT-CLINEMM-AA-05-11-C1-AUTHORIZATION-CONTEXT-CORRESPONDENCE-AND-WORKFLOW-CLOSURE-01
//
// OBSERVED-ROW PRODUCER for the executed correspondence comparator.
//
// Three independent observation sources, all REAL seams over held/inert data:
//   (1) the 25 frozen incident occurrence keys -> observed from the FROZEN
//       CUSTODY ROSTER (w0/occurrence-roster-25.json, derived from the parent
//       evidence commit): per-occurrence decision record is
//       UNAVAILABLE_FROM_TRACE, so the historical context is NOT bound;
//   (2) the bounded-domain rows -> the REAL production structured-data
//       inspection kernel (apps/vscode/src/sdk/structured-data-inspection.ts)
//       executed on INERT fixture text;
//   (3) the witness / interaction rows -> an INDEPENDENT implementation of the
//       declared contract facts (never copied from the Dafny model).
//
// Nothing is executed as a shell payload; no filesystem path, network or
// subprocess is touched by the observed operations.
//
// Usage:
//   bun tools/formal-verification/verification/aa0511c1.correspondence-observe.ts \
//     <occurrence-roster.json> [out.json]
import { readFileSync, writeFileSync } from "node:fs"
import { runStructuredDataInspection } from "../../../apps/vscode/src/sdk/structured-data-inspection"

interface RosterOccurrence {
	occurrenceKey: string
	evidenceLabel: string
	reconciliation: string
	historicalContextFields: { perOccurrenceDecision: string }
}

const [rosterPath, outPath] = process.argv.slice(2)
if (!rosterPath) {
	console.error("usage: aa0511c1.correspondence-observe.ts <occurrence-roster.json> [out.json]")
	process.exit(2)
}

const roster = JSON.parse(readFileSync(rosterPath, "utf8")) as { occurrences: RosterOccurrence[] }

const BUDGET = 4096

const SIDECAR = JSON.stringify({
	schema_version: 1,
	act_id: "ACT-INERT-FIXTURE",
	rows: [
		{ id: "row.alpha", state: "PENDING", note: "a".repeat(80) },
		{ id: "row.beta", state: "STATIC_REVIEWED", note: "b".repeat(80) },
		{ id: "row.gamma", state: "PENDING", note: "c".repeat(80) },
	],
	epoch: { cohorts: { A: 3, B: 4 }, selectableProfiles: ["stable", "dogfood"] },
})

interface ObservedRow {
	key: string
	kind: "ROW" | "DATA" | "PAIR"
	fields: Record<string, string>
}

const rows: ObservedRow[] = []

/** (1) the 25 frozen incident occurrence keys, observed from custody. */
const EVIDENCE_NAME: Record<string, string> = {
	HISTORICAL_OBSERVED: "historical_observed",
	LIVE_UI_OBSERVED: "live_ui_observed",
	COUNTERFACTUAL_SAFE_ONLY: "counterfactual_safe_only",
	SYNTHETIC_REAL: "synthetic_real",
	UNOBSERVABLE: "unobservable",
}

const MISSING = new Set(["UNAVAILABLE_FROM_TRACE", "UNAVAILABLE", "", "UNKNOWN", "UNOBSERVABLE"])

for (const o of roster.occurrences) {
	const decisionPresent = !MISSING.has(o.historicalContextFields.perOccurrenceDecision)
	rows.push({
		key: o.occurrenceKey,
		kind: "ROW",
		fields: {
			label: o.reconciliation === "CONTEXT_UNAVAILABLE" ? "context_unavailable" : o.reconciliation.toLowerCase(),
			historicalEquivalent: "false",
			evidence: EVIDENCE_NAME[o.evidenceLabel] ?? "unknown",
			decisionRecordPresent: decisionPresent ? "true" : "false",
		},
	})
}

/**
 * (3a) INDEPENDENT implementation of the declared contract facts for the
 * synthetic witness rows. Deliberately written from the contract text, not
 * translated from the Dafny model.
 */
interface Facts {
	keyBound: boolean
	subjectBound: boolean
	buildBound: boolean
	contextBound: boolean
	contextStale: boolean
	evidenceComplete: boolean
	decisionObserved: boolean
	decisionAgrees: boolean
	evidence: string
}

function independentLabel(f: Facts): { label: string; historicalEquivalent: boolean } {
	const established =
		f.keyBound &&
		f.subjectBound &&
		f.buildBound &&
		f.contextBound &&
		!f.contextStale &&
		f.evidenceComplete &&
		f.decisionObserved &&
		f.evidence === "historical_observed"
	let label: string
	if (!(f.keyBound && f.subjectBound && f.buildBound)) label = "context_unavailable"
	else if (!f.contextBound) label = "context_unavailable"
	else if (f.contextStale) label = "counterfactual_only"
	else if (!(f.evidenceComplete && f.decisionObserved)) label = "context_unavailable"
	else if (f.evidence !== "historical_observed") label = "counterfactual_only"
	else label = "correlated"
	return { label, historicalEquivalent: established }
}

const witnessFacts: Array<{ key: string; facts: Facts }> = [
	{
		key: "W-MATCH",
		facts: {
			keyBound: true,
			subjectBound: true,
			buildBound: true,
			contextBound: true,
			contextStale: false,
			evidenceComplete: true,
			decisionObserved: true,
			decisionAgrees: true,
			evidence: "historical_observed",
		},
	},
	{
		key: "W-MISMATCH",
		facts: {
			keyBound: true,
			subjectBound: true,
			buildBound: true,
			contextBound: true,
			contextStale: true,
			evidenceComplete: true,
			decisionObserved: true,
			decisionAgrees: true,
			evidence: "historical_observed",
		},
	},
	{
		key: "W-UNAVAILABLE",
		facts: {
			keyBound: true,
			subjectBound: true,
			buildBound: true,
			contextBound: false,
			contextStale: false,
			evidenceComplete: false,
			decisionObserved: false,
			decisionAgrees: true,
			evidence: "counterfactual_safe_only",
		},
	},
	{
		key: "W-COUNTERFACTUAL",
		facts: {
			keyBound: true,
			subjectBound: true,
			buildBound: true,
			contextBound: true,
			contextStale: false,
			evidenceComplete: true,
			decisionObserved: true,
			decisionAgrees: true,
			evidence: "counterfactual_safe_only",
		},
	},
	{
		key: "W-SUBJECT-UNBOUND",
		facts: {
			keyBound: true,
			subjectBound: false,
			buildBound: true,
			contextBound: true,
			contextStale: false,
			evidenceComplete: true,
			decisionObserved: true,
			decisionAgrees: true,
			evidence: "historical_observed",
		},
	},
]

for (const w of witnessFacts) {
	const { label, historicalEquivalent } = independentLabel(w.facts)
	rows.push({
		key: w.key,
		kind: "ROW",
		fields: {
			label,
			historicalEquivalent: String(historicalEquivalent),
			evidence: w.facts.evidence,
		},
	})
}

/** (2) bounded-domain rows, observed from the REAL production kernel. */
function dataRow(key: string, result: ReturnType<typeof runStructuredDataInspection>): ObservedRow {
	return {
		key,
		kind: "DATA",
		fields: {
			status: result.status,
			truncated: String(result.truncated),
			bounded: String(result.emittedChars <= BUDGET),
		},
	}
}

rows.push(
	dataRow("D-COMPLETE", runStructuredDataInspection({ operationId: "obs-d-complete", content: SIDECAR, mode: "shape" })),
)
rows.push(
	dataRow(
		"D-MALFORMED",
		runStructuredDataInspection({ operationId: "obs-d-malformed", content: '{"act_id": "trunc', mode: "excerpt" }),
	),
)
rows.push(
	dataRow(
		"D-MISSING",
		runStructuredDataInspection({ operationId: "obs-d-missing", content: SIDECAR, mode: "count", location: ["rows", 99] }),
	),
)
rows.push(
	dataRow(
		"D-AMBIGUOUS",
		runStructuredDataInspection({
			operationId: "obs-d-ambiguous",
			content: SIDECAR,
			mode: "record",
			location: ["rows"],
			match: { field: "state", value: "PENDING" },
		}),
	),
)
rows.push(
	dataRow(
		"D-TRUNCATED",
		runStructuredDataInspection(
			{ operationId: "obs-d-truncated", content: SIDECAR, mode: "excerpt", location: ["rows", 0, "note"] },
			{
				maxInputChars: 262_144,
				maxOutputChars: 24,
				maxSelectedFields: 32,
				maxLocationDepth: 12,
				maxRecordScan: 4_096,
			},
		),
	),
)
rows.push(
	dataRow(
		"D-REFUSED",
		runStructuredDataInspection(
			{ operationId: "obs-d-refused", content: SIDECAR, mode: "count" },
			{ maxInputChars: 16, maxOutputChars: 4_096, maxSelectedFields: 32, maxLocationDepth: 12, maxRecordScan: 4_096 },
		),
	),
)
rows.push(
	dataRow(
		"D-UNSUPPORTED",
		runStructuredDataInspection({
			operationId: "obs-d-unsupported",
			content: SIDECAR,
			mode: "record",
			location: ["epoch"],
			match: { field: "id", value: "x" },
		}),
	),
)

/** (3b) INDEPENDENT implementation of the declared interaction accounting. */
interface PairFacts {
	setupInteractions: number
	consentInteractions: number
	completed: boolean
	equivalentCompleteOutput: boolean
	sameAuthority: boolean
	sameProtection: boolean
	comparable: boolean
}

function independentPair(key: string, before: PairFacts, after: PairFacts): ObservedRow {
	const total = (p: PairFacts) => p.setupInteractions + p.consentInteractions
	const improvement =
		before.comparable &&
		after.comparable &&
		before.completed &&
		after.completed &&
		before.equivalentCompleteOutput &&
		after.equivalentCompleteOutput &&
		before.sameAuthority &&
		after.sameAuthority &&
		before.sameProtection &&
		after.sameProtection &&
		total(after) < total(before)
	return {
		key,
		kind: "PAIR",
		fields: { beforeTotal: String(total(before)), afterTotal: String(total(after)), improvement: String(improvement) },
	}
}

const base: PairFacts = {
	setupInteractions: 1,
	consentInteractions: 1,
	completed: true,
	equivalentCompleteOutput: true,
	sameAuthority: true,
	sameProtection: true,
	comparable: true,
}
rows.push(independentPair("P-EQUIV", base, { ...base, consentInteractions: 0 }))
rows.push(
	independentPair(
		"P-INCOMPARABLE",
		{ ...base, comparable: false },
		{ ...base, setupInteractions: 0, consentInteractions: 0 },
	),
)
rows.push(independentPair("P-RETAINED", base, { ...base }))

const out = outPath ?? "/tmp/aa0511c1-observed-rows.json"
writeFileSync(out, JSON.stringify({ budget: BUDGET, rows }, null, 2), "utf8")
console.log(`wrote ${rows.length} observed rows to ${out}`)
