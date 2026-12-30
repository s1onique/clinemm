// ACT-CLINEMM-RCT-01-C2-C1-C5 — D3 COMPILED DECISION-LEVEL CORRESPONDENCE RUNNER.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE. Does NOT alter the R05-A
// contract/runner, the RCT model, the incumbent D1/D2 runner or production.
//
// The predecessor D3 rows were RELATION checks fed by caller-supplied next
// ordinals (five predicates), so a WRONG selection could satisfy all of them.
// This runner replaces them with an EXACT DECISION comparison:
//
//   * the expected decision comes from the COMPILED, VERIFIED model
//     (rct01c2c1.d3-decision-harness.dfy -> RebudgetNext -> R05A.RebudgetSelection);
//   * the admissibility relation fed to it is INDEPENDENTLY derived from this
//     file's own envelope oracle (no production selection / candidate /
//     anchor-plan helper is used to determine the expected decision);
//   * the fixture, priority, candidate bytes and separating caps are FROZEN
//     before any production output is observed — no production scanning;
//   * the ACTUAL decision is the ascending ordinal set of the real
//     `applyEvolutionTimelineBudget` result, never normalized.
//
// This is CONDITIONAL executable correspondence over independently supplied
// finite byte-admissibility facts, not a byte-level theorem about the deployed
// TypeScript and not a claim of universal correspondence.
//
// Usage: bun rct01c2c1.d3-decision.ts [--receipt <out.json>]
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import {
	applyEvolutionTimelineBudget,
	createTwlEvolutionTimelineRecorder,
	exactUtf8ByteLength,
	type TwlEvolutionTimelineResult,
	type TwlEvolutionTimelineWindow,
} from "../../../apps/vscode/src/sdk/task-work-ledger/evolution-timeline"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "..", "..", "..")
const MODEL = join(HERE, "rct01c2c1.affected-references.dfy")
const HARNESS = join(HERE, "rct01c2c1.d3-decision-harness.dfy")
const WITNESS = join(HERE, "rct01c2c1.d3-decision-witness.dfy")
const INCUMBENT = join(HERE, "rct01c2c1.formal-verify.ts")
const NODE_MODULES = join(REPO, "tools", "formal-verification", "node_modules")
const DAFNY =
	process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")
const HARNESS_ENV = {
	...process.env,
	NODE_PATH: NODE_MODULES,
	PATH: `/opt/homebrew/bin:/usr/bin:/bin:${process.env.PATH ?? ""}`,
}

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}
function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}
function gitBlobHash(text: string): string {
	return createHash("sha1").update(`blob ${Buffer.byteLength(text, "utf8")}\0`, "utf8").update(text, "utf8").digest("hex")
}
function asWindow(r: TwlEvolutionTimelineResult): TwlEvolutionTimelineWindow {
	if (r.available !== true) throw new Error("expected an available window")
	return r
}
function csv(xs: readonly number[]): string {
	return xs.length === 0 ? "-" : xs.join(",")
}
function subsetsOf(xs: readonly number[]): number[][] {
	const out: number[][] = []
	for (let mask = 0; mask < 1 << xs.length; mask += 1) {
		const s: number[] = []
		for (let i = 0; i < xs.length; i += 1) if ((mask >> i) & 1) s.push(xs[i]!)
		out.push(s)
	}
	return out
}

type TwlEvent = TwlEvolutionTimelineWindow["events"][number]
type TwlOriginStatus = TwlEvolutionTimelineWindow["coverage"]["reasons"][number]

const ORIGIN_STATUSES: readonly string[] = [
	"origin_known_original",
	"origin_earliest_retained",
	"origin_omitted_for_export",
	"origin_no_decomposition_observed",
	"origin_unknown_prior_history",
]
const SUBSTANTIVE_DECOMPOSITION_FAMILIES: ReadonlySet<string> = new Set([
	"propose_breakdown",
	"decompose_item",
	"admit_relative_obligation",
])
const CRITICAL_REFUSAL_RECOVERY_CLASSES: ReadonlySet<string> = new Set([
	"refused",
	"commit_unresolved",
	"reconciliation_not_applied",
	"reconciliation_unresolved",
	"not_persisted",
])
const TERMINAL_INTENT_FAMILIES: ReadonlySet<string> = new Set(["evaluate_completion", "cancel"])
const PRIORITY_TOKENS = ["priority_retention_applied", "priority_anchors_not_retained"] as const
// Metadata tokens the envelope oracle RE-DERIVES for the emission under test.
const METADATA_TOKENS: ReadonlySet<string> = new Set([
	...ORIGIN_STATUSES,
	...PRIORITY_TOKENS,
	"export_byte_budget_omitted",
	"emitted_history_truncated",
])

// ------------------------------------------------------ independent D3 oracle
// Re-derived from the documented frozen policy ONLY. Deliberately does NOT
// call production `retentionAnchorPlan`, `buildRetentionCandidate`,
// `withEmission`, `firstCommittedSubstantiveIndex` or the selector.
function isCommittedClass(c: string): boolean {
	return c === "committed_acknowledged" || c === "committed_reconciled"
}
function independentFirstSubstantiveIndex(events: readonly TwlEvent[]): number {
	for (let i = 0; i < events.length; i += 1) {
		const e = events[i]!
		if (isCommittedClass(e.eventClass) && SUBSTANTIVE_DECOMPOSITION_FAMILIES.has(e.family)) return i
	}
	return -1
}
function independentAnchorPlan(events: readonly TwlEvent[], prefixEstablished: boolean): number[] {
	const ordered: number[] = []
	const take = (idx: number): void => {
		if (idx >= 0 && !ordered.includes(idx)) ordered.push(idx)
	}
	take(independentFirstSubstantiveIndex(events))
	let latestRefusal = -1
	for (let i = events.length - 1; i >= 0; i -= 1) {
		if (CRITICAL_REFUSAL_RECOVERY_CLASSES.has(events[i]!.eventClass)) {
			latestRefusal = i
			break
		}
	}
	take(latestRefusal)
	let latestTerminal = -1
	for (let i = events.length - 1; i >= 0; i -= 1) {
		const e = events[i]!
		if (
			isCommittedClass(e.eventClass) &&
			TERMINAL_INTENT_FAMILIES.has(e.family) &&
			e.beforeRevision !== null &&
			e.afterRevision !== null &&
			e.afterRevision === e.beforeRevision + 1
		) {
			latestTerminal = i
			break
		}
	}
	take(latestTerminal)
	for (let i = 0; i < events.length; i += 1) {
		const e = events[i]!
		if (isCommittedClass(e.eventClass) && SUBSTANTIVE_DECOMPOSITION_FAMILIES.has(e.family) && !ordered.includes(i)) {
			take(i)
		}
	}
	return ordered
}
function independentOriginToken(window: TwlEvolutionTimelineWindow): string {
	return ORIGIN_STATUSES.find((t) => window.coverage.reasons.includes(t)) ?? "origin_unknown_prior_history"
}
// Priority identities as EVENT ORDINALS (never array indices) in walk order.
function independentPriorityOrdinals(window: TwlEvolutionTimelineWindow): number[] {
	const incoming = independentOriginToken(window)
	const prefixEstablished = incoming === "origin_known_original" || incoming === "origin_no_decomposition_observed"
	const priority = independentAnchorPlan(window.events, prefixEstablished)
	for (let i = window.events.length - 1; i >= 0; i -= 1) {
		if (!priority.includes(i)) priority.push(i)
	}
	return priority.map((i) => window.events[i]!.ordinal)
}

interface OracleEnvelope {
	readonly envelope: TwlEvolutionTimelineWindow
	readonly bytes: number
	readonly omitted: number
	readonly originToken: string
	readonly priorityToken: string | null
	readonly anchorKept: boolean
	readonly truncated: boolean
	readonly reasons: readonly string[]
	readonly keptOrdinals: readonly number[]
}
/**
 * The COMPLETE TRUTHFUL candidate envelope for one candidate ordinal set,
 * serialized as UTF-8 and measured exactly. Covers BOTH the omitted case and
 * the untruncated / full-fit case (the incumbent byte helper assumed omissions).
 */
function independentEnvelope(window: TwlEvolutionTimelineWindow, keptOrdinals: readonly number[]): OracleEnvelope {
	const keptSet = new Set(keptOrdinals)
	const keptIdx: number[] = []
	for (let i = 0; i < window.events.length; i += 1) {
		if (keptSet.has(window.events[i]!.ordinal)) keptIdx.push(i)
	}
	const kept = keptIdx.map((i) => window.events[i]!)
	const total = window.events.length
	const preExportRetained = window.counts.retained
	const alreadyOmitted = Math.max(0, preExportRetained - total)
	const omitted = alreadyOmitted + (total - kept.length)
	const truncated = omitted > 0
	const incoming = independentOriginToken(window)
	const originIdx = independentFirstSubstantiveIndex(window.events)
	const originalKept = originIdx >= 0 && keptIdx.includes(originIdx)
	let originToken: string
	switch (incoming) {
		case "origin_known_original":
			originToken = originalKept ? "origin_known_original" : "origin_omitted_for_export"
			break
		case "origin_earliest_retained":
			originToken = originalKept ? "origin_earliest_retained" : "origin_omitted_for_export"
			break
		case "origin_no_decomposition_observed":
			originToken = "origin_no_decomposition_observed"
			break
		case "origin_omitted_for_export":
			originToken = "origin_omitted_for_export"
			break
		default:
			originToken = "origin_unknown_prior_history"
	}
	const prefixEstablished = incoming === "origin_known_original" || incoming === "origin_no_decomposition_observed"
	const plan = independentAnchorPlan(window.events, prefixEstablished)
	const anchorKept = keptIdx.some((i) => plan.includes(i))
	const priorityToken = omitted > 0 ? (anchorKept ? "priority_retention_applied" : "priority_anchors_not_retained") : null
	const carried = window.coverage.reasons.filter((r) => !METADATA_TOKENS.has(r))
	const reasons = [
		...new Set<string>([
			...carried,
			...(truncated ? ["export_byte_budget_omitted", "emitted_history_truncated"] : []),
			...(priorityToken === null ? [] : [priorityToken]),
			originToken,
		]),
	]
	const downgrade = (h: string): string => (truncated && h === "complete" ? "partial" : h)
	const envelope: TwlEvolutionTimelineWindow = {
		...window,
		events: kept,
		lowerOrdinal: kept.length > 0 ? kept[0]!.ordinal : null,
		upperOrdinal: kept.length > 0 ? kept[kept.length - 1]!.ordinal : null,
		counts: { ...window.counts, retained: preExportRetained, emittedEvents: kept.length, omittedForExport: omitted },
		coverage: {
			...window.coverage,
			taskHistory: downgrade(window.coverage.taskHistory) as TwlEvolutionTimelineWindow["coverage"]["taskHistory"],
			emittedHistory: downgrade(window.coverage.emittedHistory) as TwlEvolutionTimelineWindow["coverage"]["emittedHistory"],
			reasons,
		},
		truncatedForExport: truncated,
	}
	return {
		envelope,
		bytes: exactUtf8ByteLength(envelope),
		omitted,
		originToken,
		priorityToken,
		anchorKept,
		truncated,
		reasons,
		keptOrdinals: kept.map((e) => e.ordinal),
	}
}

// --------------------------------------------------------- frozen D3 fixture
// The SAME recorder call sequence as the incumbent r05aThreeEventWindow.
function d3BaseWindow(): TwlEvolutionTimelineWindow {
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

// --------------------------- FROZEN D3-ONLY ROSTER (caps fixed a priori) ------
// The caps come ONLY from the independent candidate byte table of the frozen
// fixture, never from an observed production result:
//   D3-FIRST          cap 1200: bytes([1])=1216 > 1200 >= bytes([2])=1168
//                               infeasible higher-priority ordinal 1, feasible
//                               lower-priority ordinal 2.
//   D3-TIGHTER        cap 1000: over F1=[2]; bytes([2])=1168 > 1000 >= 893
//                               strictly fewer emitted, omission 2 -> 3.
//   D3-RELAXED        cap 1500: over F1=[2]; a relaxed cap under which the
//                               ORIGINAL population would admit the omitted
//                               ordinals 1 and 3 (bytes([1,3])=1499 <= 1500).
//   D3-BOUNDARY:min-1 cap  892: min truthful envelope 893 > 892 -> unavailable.
//   D3-BOUNDARY:min   cap  893: the empty emission is admissible -> available.
//   D3-BOUNDARY:fit   cap 1701: exactly the full-fit byte length -> unchanged.
const FROZEN_ROSTER: readonly { readonly key: string; readonly stage: 1 | 2; readonly cap: number }[] = [
	{ key: "D3-FIRST", stage: 1, cap: 1200 },
	{ key: "D3-TIGHTER", stage: 2, cap: 1000 },
	{ key: "D3-RELAXED", stage: 2, cap: 1500 },
	{ key: "D3-BOUNDARY:min-1", stage: 1, cap: 892 },
	{ key: "D3-BOUNDARY:min", stage: 1, cap: 893 },
	{ key: "D3-BOUNDARY:fit", stage: 1, cap: 1701 },
]

interface CandidateByteFact {
	readonly kept: readonly number[]
	readonly bytes: number
	readonly admissible: boolean
}
interface RowPlan {
	readonly key: string
	readonly stage: 1 | 2
	readonly cap: number
	readonly inputWindow: TwlEvolutionTimelineWindow
	readonly inputSha: string
	readonly priority: readonly number[]
	readonly prev: readonly number[]
	readonly minEnvelopeBytes: number
	readonly emptyAdmissible: boolean
	readonly byteTable: readonly CandidateByteFact[]
	readonly tableToken: string
}
function buildRowPlan(
	spec: { readonly key: string; readonly stage: 1 | 2; readonly cap: number },
	inputWindow: TwlEvolutionTimelineWindow,
): RowPlan {
	const inputSha = sha256(JSON.stringify(inputWindow))
	const priority = independentPriorityOrdinals(inputWindow)
	const prev = inputWindow.events.map((e) => e.ordinal)
	const byteTable: CandidateByteFact[] = subsetsOf(prev).map((kept) => {
		const bytes = independentEnvelope(inputWindow, kept).bytes
		return { kept, bytes, admissible: bytes <= spec.cap }
	})
	const emptyFact = byteTable.find((f) => f.kept.length === 0)!
	const admissible = byteTable.filter((f) => f.admissible)
	const tableToken =
		admissible.length === 0 ? "NONE" : admissible.map((f) => (f.kept.length === 0 ? "-" : f.kept.join(","))).join(";")
	return {
		key: spec.key,
		stage: spec.stage,
		cap: spec.cap,
		inputWindow,
		inputSha,
		priority,
		prev,
		minEnvelopeBytes: emptyFact.bytes,
		emptyAdmissible: emptyFact.admissible,
		byteTable,
		tableToken,
	}
}

// ----------------------------------------------------- compiled model harness
interface HarnessRow {
	readonly key: string
	readonly raw: string
	readonly canonical: string
	readonly rawDistinct: string
	readonly rawAscending: string
	readonly subsetOfPrev: string
}
interface HarnessParse {
	readonly rows: HarnessRow[]
	readonly beginCount: number
	readonly endCount: number
	readonly total: number | null
	readonly declared: number | null
	readonly error?: string
}
// A duplicate FIELD inside one row is REJECTED (the incumbent parser overwrote it).
function parseHarness(stdout: string): HarnessParse {
	const rows: HarnessRow[] = []
	let beginCount = 0
	let endCount = 0
	let total: number | null = null
	let declared: number | null = null
	for (const rawLine of stdout.split("\n")) {
		const line = rawLine.trim()
		if (line.length === 0) continue
		if (line === "RCT01C2C1D3_ROWS_BEGIN") {
			beginCount += 1
			continue
		}
		if (line === "RCT01C2C1D3_ROWS_END") {
			endCount += 1
			continue
		}
		if (line.startsWith("RCT01C2C1D3_TOTAL=")) {
			total = Number(line.slice("RCT01C2C1D3_TOTAL=".length))
			continue
		}
		if (line.startsWith("RCT01C2C1D3_DECLARED=")) {
			declared = Number(line.slice("RCT01C2C1D3_DECLARED=".length))
			continue
		}
		if (!line.startsWith("RCT01C2C1D3;")) continue
		const parts = line.split(";")
		const seen = new Set<string>()
		const fields: Record<string, string> = {}
		for (const seg of parts.slice(1)) {
			const eq = seg.indexOf("=")
			if (eq <= 0) return { rows, beginCount, endCount, total, declared, error: `malformed field '${seg}'` }
			const name = seg.slice(0, eq)
			if (seen.has(name)) {
				return { rows, beginCount, endCount, total, declared, error: `duplicate field '${name}' in row` }
			}
			seen.add(name)
			fields[name] = seg.slice(eq + 1)
		}
		if (fields.row === undefined) return { rows, beginCount, endCount, total, declared, error: "row without key" }
		rows.push({
			key: fields.row,
			raw: fields.raw ?? "",
			canonical: fields.canonical ?? "",
			rawDistinct: fields.rawDistinct ?? "",
			rawAscending: fields.rawAscending ?? "",
			subsetOfPrev: fields.subsetOfPrev ?? "",
		})
	}
	return { rows, beginCount, endCount, total, declared }
}
function harnessArgs(plans: readonly RowPlan[]): string[] {
	const args = ["run", "--target:js", HARNESS, "--", "D3BATCH", String(plans.length)]
	for (const p of plans) args.push(p.key, csv(p.priority), csv(p.prev), p.tableToken)
	return args
}

// ------------------------------------------------------------- field surfaces
// Unavailable output is compared on its TYPED reason/scope ONLY — never on
// manufactured empty events or counts.
const UNAVAILABLE_FIELDS = ["available", "reason", "scope"] as const
const AVAILABLE_FIELDS = [
	"available",
	"reason",
	"emitted",
	"emittedCount",
	"retained",
	"omitted",
	"originToken",
	"originTokenCount",
	"priorityToken",
	"priorityTokenCount",
	"truncated",
	"bytes",
	"bytesWithinCap",
	"reasons",
	"timelineObservation",
	"taskHistory",
	"emittedHistory",
	"eventFamilies",
	"dedup",
	"uniqueCommits",
	"graphJoin",
	"lowerOrdinal",
	"upperOrdinal",
] as const

function expectedFields(
	plan: RowPlan,
	decision: readonly number[],
): { readonly available: boolean; readonly fields: Record<string, string>; readonly oracle: OracleEnvelope | null } {
	if (!plan.emptyAdmissible) {
		// Minimum truthful envelope exceeds the cap: NO admissible emission.
		return {
			available: false,
			fields: {
				available: "false",
				reason: "export_budget_exceeds_minimum_envelope",
				scope: JSON.stringify(plan.inputWindow.scope),
			},
			oracle: null,
		}
	}
	const oracle = independentEnvelope(plan.inputWindow, decision)
	return {
		available: true,
		fields: {
			available: "true",
			reason: "-",
			emitted: csv(oracle.keptOrdinals),
			emittedCount: String(oracle.keptOrdinals.length),
			retained: String(plan.inputWindow.counts.retained),
			omitted: String(oracle.omitted),
			originToken: oracle.originToken,
			originTokenCount: String(oracle.reasons.filter((r) => ORIGIN_STATUSES.includes(r)).length),
			priorityToken: oracle.priorityToken ?? "-",
			priorityTokenCount: String(oracle.reasons.filter((r) => (PRIORITY_TOKENS as readonly string[]).includes(r)).length),
			truncated: oracle.truncated ? "true" : "false",
			bytes: String(oracle.bytes),
			bytesWithinCap: oracle.bytes <= plan.cap ? "true" : "false",
			reasons: oracle.reasons.join(","),
			timelineObservation: oracle.envelope.coverage.timelineObservation,
			taskHistory: oracle.envelope.coverage.taskHistory,
			emittedHistory: oracle.envelope.coverage.emittedHistory,
			eventFamilies: oracle.envelope.coverage.eventFamilies,
			dedup: oracle.envelope.coverage.dedup,
			uniqueCommits: oracle.envelope.coverage.uniqueCommits,
			graphJoin: oracle.envelope.coverage.graphJoin,
			lowerOrdinal: oracle.envelope.lowerOrdinal === null ? "-" : String(oracle.envelope.lowerOrdinal),
			upperOrdinal: oracle.envelope.upperOrdinal === null ? "-" : String(oracle.envelope.upperOrdinal),
		},
		oracle,
	}
}
function actualFields(result: TwlEvolutionTimelineResult, cap: number): Record<string, string> {
	if (result.available !== true) {
		return { available: "false", reason: result.reason, scope: JSON.stringify(result.scope) }
	}
	// The ACTUAL emitted ordinals are taken as produced: never sorted or deduped.
	const ords = result.events.map((e) => e.ordinal)
	const bytes = exactUtf8ByteLength(result)
	const reasons = result.coverage.reasons
	return {
		available: "true",
		reason: "-",
		emitted: csv(ords),
		emittedCount: String(result.counts.emittedEvents),
		retained: String(result.counts.retained),
		omitted: String(result.counts.omittedForExport),
		originToken: ORIGIN_STATUSES.find((t) => reasons.includes(t)) ?? "-",
		originTokenCount: String(reasons.filter((r) => ORIGIN_STATUSES.includes(r)).length),
		priorityToken: reasons.includes("priority_retention_applied")
			? "priority_retention_applied"
			: reasons.includes("priority_anchors_not_retained")
				? "priority_anchors_not_retained"
				: "-",
		priorityTokenCount: String(reasons.filter((r) => (PRIORITY_TOKENS as readonly string[]).includes(r)).length),
		truncated: result.truncatedForExport ? "true" : "false",
		bytes: String(bytes),
		bytesWithinCap: bytes <= cap ? "true" : "false",
		reasons: reasons.join(","),
		timelineObservation: result.coverage.timelineObservation,
		taskHistory: result.coverage.taskHistory,
		emittedHistory: result.coverage.emittedHistory,
		eventFamilies: result.coverage.eventFamilies,
		dedup: result.coverage.dedup,
		uniqueCommits: result.coverage.uniqueCommits,
		graphJoin: result.coverage.graphJoin,
		lowerOrdinal: result.lowerOrdinal === null ? "-" : String(result.lowerOrdinal),
		upperOrdinal: result.upperOrdinal === null ? "-" : String(result.upperOrdinal),
	}
}

/** EXACT comparison: identical field NAMES and identical VALUES, no tolerance. */
function exactCompare(
	expected: Record<string, string>,
	actual: Record<string, string>,
): { readonly ok: boolean; readonly diffs: readonly string[] } {
	const eKeys = Object.keys(expected).sort()
	const aKeys = Object.keys(actual).sort()
	const diffs: string[] = []
	const missing = eKeys.filter((k) => !aKeys.includes(k))
	const extra = aKeys.filter((k) => !eKeys.includes(k))
	for (const k of missing) diffs.push(`missingField:${k}`)
	for (const k of extra) diffs.push(`extraField:${k}`)
	for (const k of eKeys) {
		if (!aKeys.includes(k)) continue
		if (expected[k] !== actual[k]) diffs.push(`${k}:${expected[k]}!==${actual[k]}`)
	}
	return { ok: diffs.length === 0, diffs }
}

// ---------------------------------------- INCUMBENT five-predicate comparator
// The predecessor D3 relation check, reproduced verbatim from
// rct01c2c1.formal-verify.ts. It is REJECTED as decision evidence: see W1a.
function incumbentRelationFields(
	universe: readonly number[],
	prev: readonly number[],
	next: readonly number[],
): Record<string, string> {
	const U = new Set(universe)
	const P = new Set(prev)
	const N = new Set(next)
	const subset = next.every((x) => P.has(x))
	const notRestored = universe.every((x) => P.has(x) || !N.has(x))
	const omittedOf = (emitted: Set<number>): number => [...U].filter((x) => !emitted.has(x)).length
	const countNonIncreasing = N.size <= P.size
	const omittedNonDecreasing = omittedOf(P) <= omittedOf(N)
	const conservation = N.size + omittedOf(N) === U.size
	return {
		subset: subset ? "true" : "false",
		priorOmittedNotRestored: notRestored ? "true" : "false",
		countNonIncreasing: countNonIncreasing ? "true" : "false",
		omittedNonDecreasing: omittedNonDecreasing ? "true" : "false",
		conservation: conservation ? "true" : "false",
	}
}
function incumbentAccepts(relation: Record<string, string>): boolean {
	return Object.values(relation).every((v) => v === "true")
}

// ------------------------------------------------------ keyed roster compare
interface RosterRow {
	readonly key: string
	readonly fields: Record<string, string>
}
interface RosterCompare {
	readonly ok: boolean
	readonly mismatches: number
	readonly missingKeys: readonly string[]
	readonly extraKeys: readonly string[]
	readonly duplicateKeys: readonly string[]
	readonly error?: string
}
function compareRoster(model: readonly RosterRow[], expected: Record<string, Record<string, string>>): RosterCompare {
	const byKey = new Map<string, RosterRow>()
	const duplicateKeys: string[] = []
	const extraKeys: string[] = []
	const expectedKeys = new Set(Object.keys(expected))
	for (const row of model) {
		if (byKey.has(row.key)) duplicateKeys.push(row.key)
		else byKey.set(row.key, row)
		if (!expectedKeys.has(row.key)) extraKeys.push(row.key)
	}
	const missingKeys = [...expectedKeys].filter((k) => !byKey.has(k))
	let mismatches = 0
	for (const key of expectedKeys) {
		const row = byKey.get(key)
		const want = expected[key]!
		const got = row?.fields ?? {}
		const cmp = exactCompare(want, got)
		if (!cmp.ok) mismatches += 1
	}
	const ok = mismatches === 0 && missingKeys.length === 0 && extraKeys.length === 0 && duplicateKeys.length === 0
	const error = ok
		? undefined
		: `mismatches=${mismatches} missing=${missingKeys.join(",") || "-"} extra=${extraKeys.join(",") || "-"} duplicate=${duplicateKeys.join(",") || "-"}`
	return { ok, mismatches, missingKeys, extraKeys, duplicateKeys, error }
}

function verifyFile(path: string): { verifiedCount: number; errorCount: number; pass: boolean; tail: string } {
	const run = spawnSync(DAFNY, ["verify", "--verification-time-limit", "180", path], { encoding: "utf8" })
	const text = `${run.stdout ?? ""}${run.stderr ?? ""}`
	const m = /Dafny program verifier finished with (\d+) verified, (\d+) error/.exec(text)
	const verifiedCount = m ? Number(m[1]) : 0
	const errorCount = m ? Number(m[2]) : -1
	return {
		verifiedCount,
		errorCount,
		pass: run.status === 0 && m !== null && errorCount === 0 && verifiedCount > 0,
		tail: text.trim().split("\n").pop() ?? "",
	}
}
function auditFile(path: string): { findings: number; pass: boolean; tail: string } {
	// A REAL Dafny invocation, never a text scan.
	const run = spawnSync(DAFNY, ["audit", path], { encoding: "utf8" })
	const text = `${run.stdout ?? ""}${run.stderr ?? ""}`
	const m = /Dafny auditor completed with (\d+) findings/.exec(text)
	const findings = m ? Number(m[1]) : -1
	return {
		findings,
		pass: run.status === 0 && m !== null && findings === 0,
		tail: text.trim().split("\n").slice(-3).join(" | "),
	}
}

function parseDecision(canonical: string): number[] {
	if (canonical === "-" || canonical === "") return []
	return canonical.split(",").map((s) => Number(s))
}

const FROZEN_BLOBS: ReadonlyArray<{ readonly path: string; readonly blob: string }> = [
	{
		path: "apps/vscode/src/sdk/task-work-ledger/evolution-timeline.ts",
		blob: "8d2a113d5ea18437ce44df7d2ca3e89628f7e953",
	},
	{
		path: "apps/vscode/src/sdk/task-work-ledger/affected-references.ts",
		blob: "eeb23d840d47ae0fabfa24f714705de87be932ec",
	},
	{
		path: "tools/formal-verification/verification/tdp02c1.evolution-timeline-contract.dfy",
		blob: "9aa7325a9b12c72b8b35b705a26b3beaa9305219",
	},
	{
		path: "tools/formal-verification/verification/tdp02c1.formal-verify.ts",
		blob: "9de0550d954acbe9ff9659cab8e6b3a60006e83f",
	},
	{
		path: "tools/formal-verification/verification/rct01c2c1.affected-references.dfy",
		blob: "7010f8b21e7b6d61e0729ac8888a5b10da6e9095",
	},
	{
		path: "tools/formal-verification/verification/rct01c2c1.oracle-harness.dfy",
		blob: "020b43afa100524a83e589b5bc59f6725e4e6581",
	},
	{
		path: "tools/formal-verification/verification/rct01c2c1.formal-verify.ts",
		blob: "a5e9fcd300d6965c6246b67f26ac92858caceb2e",
	},
	{
		path: "tools/formal-verification/verification/rct01c2c1.mutants.ts",
		blob: "79feb44106d4d7b829e5b8df6d74927210b4386a",
	},
]

interface RowOutcome {
	readonly key: string
	readonly stage: 1 | 2
	readonly cap: number
	readonly inputSha: string
	readonly priority: readonly number[]
	readonly prev: readonly number[]
	readonly tableToken: string
	readonly candidateBytes: ReadonlyArray<{ readonly kept: string; readonly bytes: number; readonly admissible: boolean }>
	readonly modelDecision: readonly number[]
	readonly modelRaw: string
	readonly modelValid: boolean
	readonly actualDecision: readonly number[]
	readonly actualAvailability: "available" | "unavailable"
	readonly fieldsMatch: boolean
	readonly diffs: readonly string[]
	readonly supplementalRelation: Record<string, string>
	readonly supplementalAccepted: boolean
	readonly verdict: "GREEN" | "RED"
}

function main(): void {
	const receiptPath = optArg("receipt")
	const modelText = readFileSync(MODEL, "utf8")
	const harnessText = readFileSync(HARNESS, "utf8")
	const witnessText = readFileSync(WITNESS, "utf8")
	const runnerText = readFileSync(fileURLToPath(import.meta.url), "utf8")
	const dafnyVersion = (spawnSync(DAFNY, ["--version"], { encoding: "utf8" }).stdout ?? "").trim()

	// ---- W2: REAL dafny verify + REAL dafny audit on the D3 subjects --------
	const verify = { model: verifyFile(MODEL), harness: verifyFile(HARNESS), witness: verifyFile(WITNESS) }
	const audit = { model: auditFile(MODEL), harness: auditFile(HARNESS), witness: auditFile(WITNESS) }
	const proofPass =
		verify.model.pass &&
		verify.harness.pass &&
		verify.witness.pass &&
		audit.model.pass &&
		audit.harness.pass &&
		audit.witness.pass

	// ---- frozen fixture: W0 + the stage-1 rows -----------------------------
	const W0 = d3BaseWindow()
	const stage1Plans = FROZEN_ROSTER.filter((s) => s.stage === 1).map((s) => buildRowPlan(s, W0))
	const harnessRun1 = spawnSync(DAFNY, harnessArgs(stage1Plans), { encoding: "utf8", env: HARNESS_ENV })
	const parse1 = parseHarness(harnessRun1.stdout ?? "")
	const byKey1 = new Map<string, HarnessRow>()
	for (const r of parse1.rows) if (!byKey1.has(r.key)) byKey1.set(r.key, r)

	// The D3-FIRST model decision independently defines the NEXT input window.
	const firstPlan = stage1Plans.find((p) => p.key === "D3-FIRST")!
	const firstRow = byKey1.get("D3-FIRST")
	const firstDecision = firstRow ? parseDecision(firstRow.canonical) : []
	const expectedF1Text = JSON.stringify(independentEnvelope(W0, firstDecision).envelope)
	const productionF1 = applyEvolutionTimelineBudget(W0, firstPlan.cap)
	const productionF1Text = JSON.stringify(productionF1)
	const stage2InputMatches = productionF1Text === expectedF1Text

	// ---- stage-2 rows operate on the ACTUAL previous emission --------------
	const stage2Plans = FROZEN_ROSTER.filter((s) => s.stage === 2).map((s) => buildRowPlan(s, asWindow(productionF1)))
	const harnessRun2 = spawnSync(DAFNY, harnessArgs(stage2Plans), { encoding: "utf8", env: HARNESS_ENV })
	const parse2 = parseHarness(harnessRun2.stdout ?? "")
	const byKey2 = new Map<string, HarnessRow>()
	for (const r of parse2.rows) if (!byKey2.has(r.key)) byKey2.set(r.key, r)

	const allPlans = [...stage1Plans, ...stage2Plans]
	const rowFor = (key: string): HarnessRow | undefined => byKey1.get(key) ?? byKey2.get(key)
	const structurePass =
		harnessRun1.status === 0 &&
		parse1.error === undefined &&
		parse1.beginCount === 1 &&
		parse1.endCount === 1 &&
		parse1.total !== null &&
		parse1.declared !== null &&
		parse1.total === parse1.declared &&
		harnessRun2.status === 0 &&
		parse2.error === undefined &&
		parse2.beginCount === 1 &&
		parse2.endCount === 1 &&
		parse2.total !== null &&
		parse2.declared !== null &&
		parse2.total === parse2.declared

	const outcomes: RowOutcome[] = []
	for (const plan of allPlans) {
		const row = rowFor(plan.key)
		const modelDecision = row ? parseDecision(row.canonical) : []
		const modelValid =
			row !== undefined && row.rawDistinct === "true" && row.rawAscending === "true" && row.subsetOfPrev === "true"
		const production = applyEvolutionTimelineBudget(plan.inputWindow, plan.cap)
		// ACTUAL ordinals are never sorted or deduped.
		const actualDecision = production.available === true ? production.events.map((e) => e.ordinal) : []
		const actualAvailability: "available" | "unavailable" = production.available === true ? "available" : "unavailable"
		const exp = expectedFields(plan, modelDecision)
		const act = actualFields(production, plan.cap)
		const cmp = exactCompare(exp.fields, act)
		const relation = incumbentRelationFields(plan.prev, plan.prev, actualDecision)
		const availabilityOk = exp.available ? actualAvailability === "available" : actualAvailability === "unavailable"
		outcomes.push({
			key: plan.key,
			stage: plan.stage,
			cap: plan.cap,
			inputSha: plan.inputSha,
			priority: plan.priority,
			prev: plan.prev,
			tableToken: plan.tableToken,
			candidateBytes: plan.byteTable.map((f) => ({
				kept: f.kept.length === 0 ? "-" : f.kept.join(","),
				bytes: f.bytes,
				admissible: f.admissible,
			})),
			modelDecision,
			modelRaw: row?.raw ?? "",
			modelValid,
			actualDecision,
			actualAvailability,
			fieldsMatch: cmp.ok,
			diffs: cmp.diffs,
			supplementalRelation: relation,
			supplementalAccepted: incumbentAccepts(relation),
			verdict: modelValid && cmp.ok && availabilityOk ? "GREEN" : "RED",
		})
	}
	// ---- frozen expected roster == compiled model roster == production -----
	// The FROZEN roster keys must be exactly the keys the compiled model
	// emitted and exactly the keys the production rows produced (no duplicate,
	// missing or extra key), and every production FIELD must equal the
	// independently derived expectation for the model's decision.
	const frozenKeys = FROZEN_ROSTER.map((r) => r.key)
	const modelKeys = [...byKey1.keys(), ...byKey2.keys()]
	const keyRoster = (keys: readonly string[]): RosterRow[] => keys.map((k) => ({ key: k, fields: {} }))
	const modelRosterCmp = compareRoster(keyRoster(modelKeys), Object.fromEntries(frozenKeys.map((k) => [k, {}])))
	const productionRoster: RosterRow[] = outcomes.map((o) => {
		const plan = allPlans.find((p) => p.key === o.key)!
		const production = applyEvolutionTimelineBudget(plan.inputWindow, plan.cap)
		return { key: o.key, fields: actualFields(production, plan.cap) }
	})
	const expectedRoster: Record<string, Record<string, string>> = {}
	for (const o of outcomes) {
		const plan = allPlans.find((p) => p.key === o.key)!
		expectedRoster[o.key] = expectedFields(plan, o.modelDecision).fields
	}
	const productionCompare = compareRoster(productionRoster, expectedRoster)
	// Each batch preserves the FROZEN roster order of the keys it carries.
	const frozenStage1 = FROZEN_ROSTER.filter((r) => r.stage === 1).map((r) => r.key)
	const frozenStage2 = FROZEN_ROSTER.filter((r) => r.stage === 2).map((r) => r.key)
	const rosterOrderExact =
		frozenStage1.length === parse1.rows.length &&
		frozenStage2.length === parse2.rows.length &&
		frozenStage1.every((k, i) => parse1.rows[i]!.key === k) &&
		frozenStage2.every((k, i) => parse2.rows[i]!.key === k)
	const rosterPass =
		modelRosterCmp.ok &&
		productionCompare.ok &&
		rosterOrderExact &&
		parse1.rows.length + parse2.rows.length === frozenKeys.length &&
		parse1.rows.length === stage1Plans.length &&
		parse2.rows.length === stage2Plans.length

	// ---- NEGATIVE CONTROLS: the comparator MUST reject a wrong claim -------
	const cloneProd = (): RosterRow[] => productionRoster.map((r) => ({ key: r.key, fields: { ...r.fields } }))
	const altered = cloneProd()
	const alteredTarget = altered.find((r) => r.key === "D3-FIRST")
	if (alteredTarget) alteredTarget.fields.emitted = "3"
	const alteredCmp = compareRoster(altered, expectedRoster)
	const missingCmp = compareRoster(
		cloneProd().filter((r) => r.key !== "D3-FIRST"),
		expectedRoster,
	)
	const extraCmp = compareRoster([...cloneProd(), { key: "D3-SPURIOUS", fields: { available: "true" } }], expectedRoster)
	const dupCmp = compareRoster(
		[...cloneProd(), { key: "D3-FIRST", fields: { ...cloneProd()[0]!.fields } }],
		expectedRoster,
	)


	// W1a RED: a deliberate WRONG-NEXT-BUT-SUBSET control. The incumbent
	// five-predicate relation comparator ACCEPTS it; the exact decision
	// comparator REJECTS it. This is a QUALIFICATION DEFECT, not a production bug.
	const firstOutcome = outcomes.find((o) => o.key === "D3-FIRST")!
	const correctFirst = firstOutcome.modelDecision
	const universe = firstOutcome.prev
	const wrongButSubset: readonly (readonly number[])[] = [[], [3]]
	const w1aControls = wrongButSubset.map((wrong) => {
		const relation = incumbentRelationFields(universe, universe, wrong)
		const acceptsOld = incumbentAccepts(relation)
		const exp = expectedFields(allPlans.find((p) => p.key === "D3-FIRST")!, correctFirst)
		const wrongExpected = expectedFields(allPlans.find((p) => p.key === "D3-FIRST")!, wrong)
		const exactReject = exactCompare(exp.fields, wrongExpected.fields)
		return {
			wrongNext: wrong.length === 0 ? "-" : wrong.join(","),
			differsFromCorrect: wrong.join(",") !== correctFirst.join(","),
			oldRelation: relation,
			oldComparatorAccept: acceptsOld,
			newComparatorReject: exactReject.ok === false,
			newDiffs: exactReject.diffs,
		}
	})
	const w1aRedPass = w1aControls.every((c) => c.differsFromCorrect && c.oldComparatorAccept && c.newComparatorReject)

	const negativeControls = {
		alteredFieldDetected: alteredCmp.ok === false && alteredCmp.mismatches >= 1,
		missingKeyDetected: missingCmp.ok === false && missingCmp.missingKeys.length >= 1,
		extraKeyDetected: extraCmp.ok === false && extraCmp.extraKeys.length >= 1,
		duplicateKeyDetected: dupCmp.ok === false && dupCmp.duplicateKeys.length >= 1,
		wrongButSubsetDetected: w1aRedPass,
	}
	const negativeControlsPass = Object.values(negativeControls).every((v) => v === true)

	// ---- frozen subject closure: production + R05-A + incumbent runner ------
	const frozenHashes = FROZEN_BLOBS.map((f) => {
		const text = readFileSync(join(REPO, f.path), "utf8")
		const blob = gitBlobHash(text)
		return { path: f.path, expectedBlob: f.blob, blob, matches: blob === f.blob, sha256: sha256(text) }
	})
	const frozenPass = frozenHashes.every((f) => f.matches)

	// ---- inherited D1/D2 regression on the SAME runner ---------------------
	const inheritedRun = spawnSync(process.execPath, [INCUMBENT], { encoding: "utf8", env: HARNESS_ENV })
	let inherited: Record<string, unknown> = { ran: false }
	try {
		inherited = JSON.parse((inheritedRun.stdout ?? "").trim().split("\n").pop() ?? "{}") as Record<string, unknown>
	} catch {
		inherited = { ran: false, parseError: "incumbent stdout unparsable" }
	}
	const inheritedPass = inheritedRun.status === 0 && inherited.ok === true

	// ---- verdict -----------------------------------------------------------
	const rowsPass = outcomes.every((o) => o.verdict === "GREEN")
	const ok =
		proofPass &&
		structurePass &&
		rowsPass &&
		rosterPass &&
		negativeControlsPass &&
		frozenPass &&
		inheritedPass &&
		stage2InputMatches

	const summary = {
		act: "ACT-CLINEMM-RCT-01-C2-C1-C5-D3-COMPILED-DECISION-CORRESPONDENCE-01",
		runner: "rct01c2c1.d3-decision.ts",
		productionDelta: "NONE",
		dafnyVersion,
		dafnyBin: DAFNY,
		frozenHashes,
		proof: { verify, audit, pass: proofPass },
		modelPath: MODEL,
		modelSha256: sha256(modelText),
		harnessPath: HARNESS,
		harnessSha256: sha256(harnessText),
		witnessPath: WITNESS,
		witnessSha256: sha256(witnessText),
		runnerSha256: sha256(runnerText),
		fixture: {
			baseWindowSha256: sha256(JSON.stringify(W0)),
			baseOrdinals: W0.events.map((e) => e.ordinal),
			baseBytes: exactUtf8ByteLength(W0),
			minEnvelopeBytes: independentEnvelope(W0, []).bytes,
		},
		harness: {
			run1: {
				argv: harnessArgs(stage1Plans),
				exitStatus: harnessRun1.status,
				stdoutSha256: sha256(harnessRun1.stdout ?? ""),
				rowCount: parse1.rows.length,
				parseError: parse1.error ?? null,
			},
			run2: {
				argv: harnessArgs(stage2Plans),
				exitStatus: harnessRun2.status,
				stdoutSha256: sha256(harnessRun2.stdout ?? ""),
				rowCount: parse2.rows.length,
				parseError: parse2.error ?? null,
			},
			structurePass,
		},
		stage2Input: {
			expectedFromModelDecision: sha256(expectedF1Text),
			actualProduction: sha256(productionF1Text),
			exactEqual: stage2InputMatches,
		},
		roster: { frozenKeys, modelKeys, orderExact: rosterOrderExact, pass: rosterPass, error: productionCompare.error ?? null },
		rows: outcomes,
		negativeControls,
		negativeControlsPass,
		w1aRed: { controls: w1aControls, pass: w1aRedPass },
		inheritedD1D2: { exitStatus: inheritedRun.status, ok: inherited.ok ?? false, summary: inherited },
		inheritedPass,
		frozenPass,
		rowsPass,
		ok,
	}
	if (receiptPath) {
		writeFileSync(receiptPath, `${JSON.stringify(summary, null, 2)}\n`)
	}
	console.log(JSON.stringify(summary))
	if (!ok) process.exit(1)
}

void main()


