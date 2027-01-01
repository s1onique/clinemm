/**
 * ACT-CLINEMM-OPD-02-C9 W1 — THE RECEIPT BINDING (RB1 / RB2 / RB3 corrections).
 *
 * THE DEFECTS THIS SUCCESSOR CLOSES (reproduced, not inferred)
 * ------------------------------------------------------------
 * RB1  The frozen C8 receipt serialized only 49 observed rows
 *      (`observed_rows=49 observed_acquisitions=1`) while its claimed family
 *      roster was 56 policy rows / 137 policy fields + 19 strict readbacks +
 *      12 semantic + 9 wrapper + 28 additive/length = 261 counted comparisons.
 *      The policy and strict observed raw were therefore NOT part of the one
 *      trusted receipt: an omitted policy or strict family could coexist with
 *      `c8_qualifying=true`.
 *
 * RB2  C8 serialized `observedRaw` BEFORE its post-collection admission and
 *      then called `compareRowsC2`, which itself acquires
 *      `observeBridge`/`observeCommitted`/`observeDetail`/`observeAdditiveRow`
 *      INSIDE the comparison dispatch. Those observations were therefore
 *      hidden behind the admission boundary AND never entered the receipt. Its
 *      `observedAcquisitions` was the literal constant `+= 1`.
 *
 * RB3  C8 imported the frozen 23-entry `captureClosure()` list, which does NOT
 *      contain the C8 dispatcher itself. `postCompareReverify` was imported and
 *      never invoked; transport driver and policy artifact identity were kept
 *      as strings without any re-observation of the bytes.
 *
 * THIS MODULE
 * -----------
 * Provides the receipt-binding primitives the C9 runner uses:
 *   - the C9 INVOKED closure (the frozen 23 entries PLUS the C8 and C9
 *     modules that actually execute), hashed from disk on every observation;
 *   - the COMPLETE observed raw pair: a duplicate-aware, order-sensitive,
 *     tab-separated record stream covering ALL SIX mandatory families;
 *   - the fixed family/field roster derived from the FROZEN rosters
 *     (`ROSTER_C6` / `ADDITIVE_ROSTER_C6`), never from observed rows;
 *   - a PURE per-field comparison over the frozen raw pair. It performs NO
 *     production observation: it is the one admitted dispatch.
 *
 * Nothing frozen is edited; every frozen module is IMPORTED.
 * Honest classification: SYNTHETIC_REAL, not LIVE. No production change.
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { EXPECTED_ROW_COUNT, parseOracleRowsC2 } from "./opd02c2.compiled-correspondence.ts"
import { ADDITIVE_ROSTER_C6, ROSTER_C6 } from "./opd02c6.frozen-roster.ts"
import { INPUT_CLOSURE } from "./opd02c7.trusted-invocation.ts"
import { RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"

const REPO_ROOT = join(import.meta.dir, "..", "..", "..")
const sha256Of = (b: string | Buffer): string => createHash("sha256").update(b).digest("hex")

// ─────────────────────────────────────────────────────────────────────────────
// RB3 — THE C9 INVOKED CLOSURE.
//
// The frozen C7 list has 23 entries and omits the dispatcher that drives it.
// C9 recomputes the ACTUAL closure it executes: the frozen 23 entries plus the
// C8 predecessor runner plus BOTH C9 modules. Every entry is hashed from disk
// at observation time, before AND after the comparison dispatch.
// ─────────────────────────────────────────────────────────────────────────────
export const C9_ADDED_CLOSURE: readonly string[] = [
	"tools/formal-verification/verification/opd02c8.trusted-invocation.ts",
	"tools/formal-verification/verification/opd02c9.receipt-binding.ts",
	"tools/formal-verification/verification/opd02c9.trusted-invocation.ts",
]

export const C9_INVOKED_CLOSURE: readonly string[] = [...INPUT_CLOSURE, ...C9_ADDED_CLOSURE]

export interface C9FileIdentity {
	readonly path: string
	readonly sha256: string
	readonly bytes: number
}

/** Capture the closure exactly as the bytes are on disk RIGHT NOW. */
export function captureC9Closure(): readonly C9FileIdentity[] {
	const out: C9FileIdentity[] = []
	for (const rel of C9_INVOKED_CLOSURE) {
		const abs = join(REPO_ROOT, rel)
		if (!existsSync(abs)) {
			out.push({ path: rel, sha256: "ABSENT", bytes: -1 })
			continue
		}
		const bytes = readFileSync(abs)
		out.push({ path: rel, sha256: sha256Of(bytes), bytes: bytes.length })
	}
	return out
}

/** Any real byte difference from the retained snapshot is DRIFT. */
export function c9ClosureDrift(
	snapshot: readonly C9FileIdentity[],
	live: readonly C9FileIdentity[],
): readonly string[] {
	const failures: string[] = []
	if (snapshot.length !== live.length) failures.push(`C9_CLOSURE_LENGTH:${snapshot.length}!=${live.length}`)
	for (let i = 0; i < snapshot.length; i += 1) {
		const a = snapshot[i]
		const b = live[i]
		if (a === undefined || b === undefined) continue
		if (a.path !== b.path) failures.push(`C9_CLOSURE_ORDER:${a.path}!=${b.path}`)
		if (a.sha256 === "ABSENT") failures.push(`C9_CLOSURE_FILE_ABSENT:${a.path}`)
		else if (a.sha256 !== b.sha256) failures.push(`C9_CLOSURE_DRIFT:${a.path}:${a.sha256}!=${b.sha256}`)
		else if (a.bytes !== b.bytes) failures.push(`C9_CLOSURE_SIZE_DRIFT:${a.path}:${a.bytes}!=${b.bytes}`)
	}
	return failures
}

/** Re-hash ONE concrete file and compare it to a retained identity. */
export function c9ReverifyFile(path: string, expectedSha256: string, expectedBytes: number, label: string): string[] {
	const failures: string[] = []
	if (!existsSync(path)) {
		failures.push(`${label}_DISAPPEARED:${path}`)
		return failures
	}
	const bytes = readFileSync(path)
	const actual = sha256Of(bytes)
	if (actual !== expectedSha256) failures.push(`${label}_CHANGED:${actual}!=${expectedSha256}`)
	else if (bytes.length !== expectedBytes) failures.push(`${label}_SIZE_CHANGED:${bytes.length}!=${expectedBytes}`)
	return failures
}

// ─────────────────────────────────────────────────────────────────────────────
// RB1 — THE COMPLETE OBSERVED RAW PAIR.
//
// A record stream, NOT a JSON object: duplicate-aware, order-sensitive and
// immune to JSON last-key-wins. Four TAB-separated fields per line:
//
//     family <TAB> id <TAB> slot <TAB> value
//
// A TAB, LF or backslash inside any field is escaped, so two different
// observations can never serialize identically.
// ─────────────────────────────────────────────────────────────────────────────
export interface C9Record {
	readonly family: string
	readonly id: string
	readonly slot: string
	readonly value: string
}

const escapeField = (s: string): string => s.replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n")
const unescapeField = (s: string): string => s.replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/\\\\/g, "\\")

export function recordKey(r: C9Record): string {
	return `${r.family}\u0000${r.id}\u0000${r.slot}`
}

/** Canonical ordered serialization. Order is the record order, preserved. */
export function serializeC9Observed(records: readonly C9Record[]): string {
	return records.map((r) => [r.family, r.id, r.slot, r.value].map(escapeField).join("\t")).join("\n")
}

export interface C9ObservedParse {
	readonly ok: boolean
	readonly records: readonly C9Record[]
	readonly failures: readonly string[]
}

/**
 * Structural, duplicate-aware, order-preserving validation of an observed raw.
 * A malformed line, an empty value, an empty field or a duplicate
 * (family,id,slot) key is a NAMED failure — never a silent last-wins.
 */
export function parseC9Observed(raw: string): C9ObservedParse {
	const failures: string[] = []
	const records: C9Record[] = []
	if (raw.length === 0) {
		return { ok: false, records, failures: ["C9_OBSERVED_RAW_EMPTY"] }
	}
	const lines = raw.split("\n")
	if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop()
	const seen = new Set<string>()
	for (let i = 0; i < lines.length; i += 1) {
		const parts = (lines[i] as string).split("\t")
		if (parts.length !== 4) {
			failures.push(`C9_OBSERVED_RAW_MALFORMED:${i}`)
			continue
		}
		const [family, id, slot, value] = parts.map(unescapeField) as [string, string, string, string]
		if (family.length === 0) failures.push(`C9_OBSERVED_RAW_FAMILY:${i}`)
		if (id.length === 0) failures.push(`C9_OBSERVED_RAW_ID:${i}`)
		if (slot.length === 0) failures.push(`C9_OBSERVED_RAW_SLOT:${i}`)
		if (value.length === 0) failures.push(`C9_OBSERVED_RAW_EMPTY_VALUE:${i}`)
		const r: C9Record = { family, id, slot, value }
		const k = recordKey(r)
		if (seen.has(k)) failures.push(`C9_OBSERVED_RAW_DUPLICATE:${family}:${id}:${slot}`)
		seen.add(k)
		records.push(r)
	}
	return { ok: failures.length === 0, records, failures }
}

// ─────────────────────────────────────────────────────────────────────────────
// THE FIXED FAMILY / FIELD ROSTER — derived from the FROZEN rosters.
//
// Never from observed rows and never from a runtime summary. `ROSTER_C6` and
// `ADDITIVE_ROSTER_C6` are the frozen, digest-pinned rosters the compiled C2
// policy oracle is generated from; the required observed record set is exactly
// what they imply.
// ─────────────────────────────────────────────────────────────────────────────
export const C9_FAMILY_ROSTER: readonly { readonly family: string; readonly requiredRows: number }[] = [
	{ family: "C1C2-baseline-policy", requiredRows: EXPECTED_ROW_COUNT },
	{ family: "C1C2-baseline-fields", requiredRows: 137 },
	{ family: "C4-strict-readback", requiredRows: 19 },
	{ family: "C7-semantic", requiredRows: 12 },
	{ family: "C7-wrapper-publication", requiredRows: 9 },
	{ family: "C4-additive+C6-length", requiredRows: 28 },
]

/** The ordered 56 policy row ids: the 42 frozen roster rows then the 14 frozen
 * additive rows — exactly the compiled oracle's emitted order. */
export const C9_POLICY_IDS: readonly string[] = [
	...ROSTER_C6.map((r) => r.id),
	...ADDITIVE_ROSTER_C6.map((a) => a.id),
]

type RosterRowShape = {
	readonly writerId?: string
	readonly evidence?: { readonly state?: string }
}

/** Host-owned rows are additionally asserted at the committed snapshot. The
 * predicate is the incumbent's EXACT roster-shape predicate. */
export function c9IsHostOwned(row: unknown): boolean {
	const r = row as RosterRowShape
	return r.evidence?.state === "identity_missing" && r.writerId !== RUNTIME_INTERRUPTION_WRITER
}

/** The incumbent's EXACT detail-observable roster predicate. */
export function c9IsDetailObservable(row: unknown): boolean {
	const r = row as RosterRowShape
	return r.writerId === RUNTIME_INTERRUPTION_WRITER && r.evidence?.state === "unique"
}

/** The incumbent's EXACT "detail read-back is REQUIRED" predicate (C4). */
export function c9IsDetailRequired(row: unknown): boolean {
	const r = row as {
		readonly writerId?: string
		readonly evidence?: {
			readonly state?: string
			readonly terminalStatus?: string
			readonly terminalOutcome?: string
			readonly abortOrigin?: string
			readonly stopAuthority?: string
			readonly stopReason?: string
		}
	}
	if (r.writerId !== RUNTIME_INTERRUPTION_WRITER || r.evidence?.state !== "unique") return false
	const ev = r.evidence
	return (
		ev.terminalStatus === "aborted" &&
		ev.terminalOutcome === "applied" &&
		ev.abortOrigin === "runtime_controlled_stop" &&
		typeof ev.stopAuthority === "string" &&
		typeof ev.stopReason === "string"
	)
}

/** The 19 strict read-back obligation ids, in frozen roster order. */
export const C9_STRICT_REQUIRED_IDS: readonly string[] = ROSTER_C6.filter((r) => c9IsDetailRequired(r)).map(
	(r) => r.id,
)

/** The exact required observed record roster for the policy baseline. */
export function c9RequiredPolicyRecordKeys(): readonly string[] {
	const keys: string[] = []
	for (const row of ROSTER_C6) {
		keys.push(recordKey({ family: "C1C2-baseline", id: row.id, slot: "bridge", value: "" }))
		if (c9IsHostOwned(row)) {
			keys.push(recordKey({ family: "C1C2-baseline", id: row.id, slot: "committed", value: "" }))
		}
		if (c9IsDetailObservable(row)) {
			keys.push(recordKey({ family: "C1C2-baseline", id: row.id, slot: "detail", value: "" }))
		}
		keys.push(recordKey({ family: "C1C2-baseline", id: row.id, slot: "inputKey", value: "" }))
	}
	for (const additive of ADDITIVE_ROSTER_C6) {
		keys.push(recordKey({ family: "C1C2-baseline", id: additive.id, slot: "bridge", value: "" }))
	}
	return keys
}

export const C9_REQUIRED_POLICY_RECORD_COUNT = 137

// ─────────────────────────────────────────────────────────────────────────────
// RB2 — THE PURE COMPARISON DISPATCH.
//
// Consumes ONLY the frozen expected raw and the frozen observed raw. It makes
// NO production observation: every value it reads was produced before the
// post-collection admission and is preserved in the receipt.
// ─────────────────────────────────────────────────────────────────────────────
export interface C9FieldOutcome {
	readonly family: string
	readonly id: string
	readonly slot: string
	readonly expected: string
	readonly observed: string
	readonly pass: boolean
}

export interface C9PolicyComparison {
	readonly failures: readonly string[]
	readonly outcomes: readonly C9FieldOutcome[]
	readonly rowCount: number
	readonly fieldCount: number
	readonly passedFields: number
	readonly mismatches: readonly C9FieldOutcome[]
}

const ABSENT_VALUE = "C9_OBSERVED_ABSENT"

/**
 * PURE policy-baseline comparison over the frozen raw pair.
 *
 * expected  <- `parseOracleRowsC2(expectedPolicyRaw)`  (the compiled model)
 * observed  <- the C1C2-baseline records of the observed raw (the real seam)
 *
 * The overlap is explicit: the 56 ROW family and the 137 FIELD family are the
 * SAME 56 policy rows seen at two granularities. They are never summed as
 * distinct observations.
 */
export function comparePolicyBaselineC9(
	expectedPolicyRaw: string,
	observedRecords: readonly C9Record[],
): C9PolicyComparison {
	const failures: string[] = []
	const outcomes: C9FieldOutcome[] = []

	const parsed = parseOracleRowsC2(expectedPolicyRaw)
	if (!parsed.ok) {
		return {
			failures: [`C9_POLICY_EXPECTED_PARSE:${parsed.reason}`],
			outcomes,
			rowCount: 0,
			fieldCount: 0,
			passedFields: 0,
			mismatches: [],
		}
	}
	if (parsed.rows.length !== EXPECTED_ROW_COUNT) {
		failures.push(`C9_POLICY_EXPECTED_ROWS:${parsed.rows.length}!=${EXPECTED_ROW_COUNT}`)
	}
	if (parsed.rows.map((r) => r.id).join("|") !== C9_POLICY_IDS.join("|")) {
		failures.push("C9_POLICY_EXPECTED_IDS_NOT_EXACT_ORDER")
	}

	const byKey = new Map<string, C9Record>()
	for (const r of observedRecords) {
		if (r.family !== "C1C2-baseline") continue
		byKey.set(recordKey(r), r)
	}
	const required = c9RequiredPolicyRecordKeys()
	if (required.length !== C9_REQUIRED_POLICY_RECORD_COUNT) {
		failures.push(`C9_POLICY_REQUIRED_ROSTER:${required.length}!=${C9_REQUIRED_POLICY_RECORD_COUNT}`)
	}
	const requiredSet = new Set(required)
	for (const k of required) {
		if (!byKey.has(k)) {
			const [, id, slot] = k.split("\u0000")
			failures.push(`C9_POLICY_OBSERVED_MISSING:${id}:${slot}`)
		}
	}
	for (const k of byKey.keys()) {
		if (!requiredSet.has(k)) {
			const [, id, slot] = k.split("\u0000")
			failures.push(`C9_POLICY_OBSERVED_UNEXPECTED:${id}:${slot}`)
		}
	}

	const oracleById = new Map(parsed.rows.map((r) => [r.id, r]))
	const push = (id: string, slot: string, expected: string): void => {
		const rec = byKey.get(recordKey({ family: "C1C2-baseline", id, slot, value: "" }))
		const observed = rec?.value ?? ABSENT_VALUE
		outcomes.push({
			family: "C1C2-baseline-fields",
			id,
			slot,
			expected,
			observed,
			pass: rec !== undefined && expected === observed,
		})
	}

	for (const row of ROSTER_C6) {
		const oracle = oracleById.get(row.id)
		if (oracle === undefined) {
			failures.push(`C9_POLICY_EXPECTED_ROW_ABSENT:${row.id}`)
			continue
		}
		push(row.id, "bridge", oracle.diagnosis)
		if (c9IsHostOwned(row)) push(row.id, "committed", oracle.diagnosis)
		if (c9IsDetailObservable(row)) push(row.id, "detail", oracle.detail)
		push(row.id, "inputKey", oracle.inputKey)
	}
	for (const additive of ADDITIVE_ROSTER_C6) {
		const oracle = oracleById.get(additive.id)
		if (oracle === undefined) {
			failures.push(`C9_POLICY_EXPECTED_ROW_ABSENT:${additive.id}`)
			continue
		}
		push(additive.id, "bridge", oracle.diagnosis)
	}

	const mismatches = outcomes.filter((o) => !o.pass)
	return {
		failures,
		outcomes,
		rowCount: new Set(outcomes.map((o) => o.id)).size,
		fieldCount: outcomes.length,
		passedFields: outcomes.length - mismatches.length,
		mismatches,
	}
}

/** PURE comparison of the 19 strict retained read-backs over frozen records. */
export function compareStrictC9(observedRecords: readonly C9Record[]): {
	readonly failures: readonly string[]
	readonly outcomes: readonly C9FieldOutcome[]
	readonly required: number
	readonly observed: number
	readonly refused: number
	readonly substituted: number
} {
	const failures: string[] = []
	const outcomes: C9FieldOutcome[] = []
	const byKey = new Map<string, C9Record>()
	for (const r of observedRecords) {
		if (r.family !== "C4-strict-readback") continue
		byKey.set(recordKey(r), r)
	}
	let observed = 0
	let refused = 0
	let substituted = 0
	if (C9_STRICT_REQUIRED_IDS.length !== 19) {
		failures.push(`C9_STRICT_REQUIRED_ROSTER:${C9_STRICT_REQUIRED_IDS.length}!=19`)
	}
	const expectedKeys: string[] = []
	for (const id of C9_STRICT_REQUIRED_IDS) {
		for (const slot of ["status", "source", "value", "verdict"]) {
			expectedKeys.push(recordKey({ family: "C4-strict-readback", id, slot, value: "" }))
		}
	}
	for (const k of expectedKeys) {
		if (!byKey.has(k)) {
			failures.push(`C9_STRICT_OBSERVED_MISSING:${k.split("\u0000").slice(1, 3).join(":")}`)
		}
	}
	const expectedSet = new Set(expectedKeys)
	for (const k of byKey.keys()) {
		if (!expectedSet.has(k)) {
			failures.push(`C9_STRICT_OBSERVED_UNEXPECTED:${k.split("\u0000").slice(1, 3).join(":")}`)
		}
	}

	for (const id of C9_STRICT_REQUIRED_IDS) {
		const get = (slot: string): string =>
			byKey.get(recordKey({ family: "C4-strict-readback", id, slot, value: "" }))?.value ?? ABSENT_VALUE
		const verdict = get("verdict")
		const source = get("source")
		const status = get("status")
		const value = get("value")
		const qualifies = verdict === "QUALIFYING_BOUNDED_READBACK"
		if (status !== "OBSERVED") refused += 1
		if (source !== "BOUNDED_READBACK") substituted += 1
		else if (qualifies) observed += 1
		outcomes.push({
			family: "C4-strict-readback",
			id,
			slot: "verdict",
			expected: "QUALIFYING_BOUNDED_READBACK",
			observed: verdict,
			pass: qualifies,
		})
		outcomes.push({
			family: "C4-strict-readback",
			id,
			slot: "source",
			expected: "BOUNDED_READBACK",
			observed: source,
			pass: source === "BOUNDED_READBACK",
		})
		outcomes.push({
			family: "C4-strict-readback",
			id,
			slot: "status",
			expected: "OBSERVED",
			observed: status,
			pass: status === "OBSERVED",
		})
		const present = value.length > 0 && value !== ABSENT_VALUE
		outcomes.push({
			family: "C4-strict-readback",
			id,
			slot: "value_present",
			expected: "NONEMPTY",
			observed: present ? "NONEMPTY" : "EMPTY",
			pass: present,
		})
	}
	return { failures, outcomes, required: C9_STRICT_REQUIRED_IDS.length, observed, refused, substituted }
}
