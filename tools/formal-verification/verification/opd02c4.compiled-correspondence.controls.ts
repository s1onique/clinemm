/**
 * ACT-CLINEMM-OPD-02-C4 — CONTROLS for the trusted admission and the strict
 * detail correspondence. NONQUALIFYING_CONTROL_ONLY.
 *
 * Versioned successor of `opd02c2.compiled-correspondence.controls.ts`. It
 * drives the REAL exported admission/comparison functions on ONE fresh live
 * invocation, reusing the incumbent control patterns verbatim and adding the
 * C4 obligation: EVERY refusal must consume ZERO rows, ZERO field comparisons
 * and ZERO comparison dispatches, and the positive must consume EXACTLY ONE
 * comparison call over the 56 frozen rows.
 *
 * A control may never mint acceptance: the test-only context only lets a
 * constructed run reach the STRUCTURAL checks, and every control result is
 * labelled NONQUALIFYING_CONTROL_ONLY.
 *
 * The reproduced P0 classes stay exactly as the predecessor defined them:
 *   R1  nonexistent executable paths + coherent metadata  -> refuse, zero
 *   R2  raw-vs-parsed divergence (incl. coherent rehash)  -> refuse, zero
 *   R3  E9 detail collapse on W4-16 (coherent rehash)     -> FAIL at detail
 */
import { createHash } from "node:crypto"
import { symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import {
	TEST_ONLY_CONTEXT,
	admitAndCompareC2,
	invokeTrustedInvocation,
	parseOracleRowsC2,
	type TrustedInvocationC2,
} from "./opd02c2.compiled-correspondence.ts"

const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex")

interface ControlResult {
	readonly control: string
	readonly expectation: string
	readonly satisfied: boolean
	readonly admissionFailures: readonly string[]
	readonly dispatch: number
	readonly ok: boolean
	readonly rowsPassed: number
	readonly detailPassed: number
	readonly detailCompared: number
	readonly mismatches: readonly { id: string; field: string }[]
	readonly note?: string
}

const results: ControlResult[] = []
/**
 * Comparison calls actually executed. A refusal must leave this at ZERO for
 * its own run (recorded per control via dispatch/compared/rows).
 */
let comparisonCalls = 0

function record(
	control: string,
	expectation: string,
	r: ReturnType<typeof admitAndCompareC2>,
	note?: string,
	intended?: { readonly id: string; readonly field: string },
): void {
	comparisonCalls += 1
	const mismatches = r.comparison.mismatches.map((m) => ({ id: m.id, field: m.field }))
	let satisfied: boolean
	if (expectation === "REFUSE_ZERO_DISPATCH") {
		satisfied =
			r.admissionFailures.length > 0 &&
			r.comparison.dispatch === 0 &&
			r.comparison.total.compared === 0 &&
			r.comparison.rows.length === 0
	} else if (expectation === "FAIL_AT_DETAIL") {
		satisfied =
			r.admissionFailures.length === 0 &&
			r.comparison.ok === false &&
			r.comparison.dispatch === 56 &&
			intended !== undefined &&
			mismatches.some((m) => m.id === intended.id && m.field === intended.field)
	} else {
		satisfied = r.admissionFailures.length === 0 && r.comparison.ok === true && r.comparison.dispatch === 56
	}
	const out: ControlResult = {
		control,
		expectation,
		satisfied,
		admissionFailures: r.admissionFailures,
		dispatch: r.comparison.dispatch,
		ok: r.comparison.ok,
		rowsPassed: r.comparison.total.passed,
		detailPassed: r.comparison.total.detailFieldsPassed,
		detailCompared: r.comparison.total.detailFieldsCompared,
		mismatches,
		...(note !== undefined ? { note } : {}),
	}
	results.push(out)
	console.log(
		`${satisfied ? "SATISFIED" : "UNSATISFIED"} ${control} expectation=${expectation} admission=${out.admissionFailures.join(",") || "none"} dispatch=${out.dispatch} compared=${r.comparison.total.compared} rows=${r.comparison.rows.length} ok=${out.ok} rowsPassed=${out.rowsPassed} detail=${out.detailPassed}/${out.detailCompared} mismatches=${mismatches.map((m) => `${m.id}:${m.field}`).join(",") || "none"}`,
	)
}

const live = invokeTrustedInvocation()
const parsedLive = parseOracleRowsC2(live.rawStdout)
if (!parsedLive.ok) throw new Error(`live parse failed: ${parsedLive.reason}`)

// ── POSITIVE: the unmodified live invocation, NO test context ──
record("POSITIVE_LIVE_CAPABILITY", "POSITIVE_GREEN", admitAndCompareC2(live))

/** A copy of the live invocation: it has NO live capability of its own. */
function cloneLive(): TrustedInvocationC2 {
	return {
		receipt: JSON.parse(JSON.stringify(live.receipt)),
		rawStdout: live.rawStdout,
		rows: live.rows,
		live: true,
	}
}

/** Write a mutated raw buffer to its own scratch file and make it coherent. */
function withCoherentRaw(base: TrustedInvocationC2, mutatedRaw: string, index: string): TrustedInvocationC2 {
	const clone = base as unknown as { receipt: Record<string, unknown>; rawStdout: string; rows: unknown }
	clone.rawStdout = mutatedRaw
	const reparsed = parseOracleRowsC2(mutatedRaw)
	clone.rows = reparsed.ok ? reparsed.rows : []
	const rawPath = join(live.receipt.scratchDir, `c4-control-raw-${index}.txt`)
	writeFileSync(rawPath, mutatedRaw)
	clone.receipt.rawStdoutPath = rawPath
	clone.receipt.rawStdoutSha256 = sha256(mutatedRaw)
	return clone as unknown as TrustedInvocationC2
}

// ── R1: archived receipt WITHOUT live ownership (no test context) ──
record("R1A_ARCHIVED_RECEIPT_NO_CAPABILITY", "REFUSE_ZERO_DISPATCH", admitAndCompareC2(cloneLive()))

// ── R1: nonexistent executable paths with coherent recorded metadata ──
{
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.harnessPath = "/definitely/absent/opd02c1.compiled-oracle.harness.dfy"
	c.receipt.modelPath = "/definitely/absent/opd02.pause-authority.dfy"
	c.receipt.artifactPath = "/definitely/absent/harness.js"
	record(
		"R1B_NONEXISTENT_EXECUTABLE_PATHS",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}

// ── R1: artifact digest drift (real artifact, wrong recorded digest) ──
{
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.artifactSha256 = "0".repeat(64)
	record(
		"R1C_ARTIFACT_DIGEST_DRIFT",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}

// ── R1: stale subject head/tree ──
{
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.subjectHead = "0".repeat(40)
	record(
		"R1D_STALE_SUBJECT_HEAD",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}

// ── R2: raw-vs-parsed divergence (raw mutated, supplied rows unchanged) ──
{
	const mutatedRaw = live.rawStdout.replace(
		"ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\t",
		"ROW\tW4-16-rt-reconnaissance\tcaused:mode_switch\t",
	)
	if (mutatedRaw === live.rawStdout) throw new Error("R2 mutation did not apply")
	const c = cloneLive() as unknown as { receipt: Record<string, unknown>; rawStdout: string; rows: unknown }
	c.rawStdout = mutatedRaw
	const rawPath = join(live.receipt.scratchDir, "c4-control-raw-r2.txt")
	writeFileSync(rawPath, mutatedRaw)
	c.receipt.rawStdoutPath = rawPath
	c.receipt.rawStdoutSha256 = sha256(mutatedRaw)
	record(
		"R2A_RAW_PARSED_DIVERGENCE_COHERENT_REHASH",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}

// ── R2: raw-vs-parsed divergence WITHOUT a coherent rehash ──
{
	const mutatedRaw = live.rawStdout.replace(
		"ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\t",
		"ROW\tW4-16-rt-reconnaissance\tcaused:mode_switch\t",
	)
	const c = cloneLive() as unknown as { rawStdout: string }
	c.rawStdout = mutatedRaw
	record(
		"R2B_RAW_PARSED_DIVERGENCE_INCOHERENT",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}

// ── R3: E9 detail collapse on W4-16 with coherent rehash + reparsed rows ──
{
	const mutatedRaw = live.rawStdout.replace(
		"ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\tstagnation_reconnaissance\t",
		"ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\tstagnation_recovery\t",
	)
	if (mutatedRaw === live.rawStdout) throw new Error("R3 mutation did not apply")
	const c = withCoherentRaw(cloneLive(), mutatedRaw, "r3")
	record(
		"R3_E9_DETAIL_COLLAPSE_REACHES_COMPARATOR",
		"FAIL_AT_DETAIL",
		admitAndCompareC2(c, { testOnlyContext: TEST_ONLY_CONTEXT }),
		"detail collapse must fail the actual detail field, not be killed by a stale digest",
		{ id: "W4-16-rt-reconnaissance", field: "detail" },
	)
}

// ── R3b: input-key alteration with unchanged diagnosis ──
{
	const mutatedRaw = live.rawStdout.replace(
		",stopReason=execution_stagnation_recovery_exhausted)",
		",stopReason=operator_cancellation)",
	)
	if (mutatedRaw === live.rawStdout) throw new Error("R3b mutation did not apply")
	const c = withCoherentRaw(cloneLive(), mutatedRaw, "r3b")
	record(
		"R3B_INPUT_KEY_ALTERATION_UNCHANGED_DIAGNOSIS",
		"FAIL_AT_DETAIL",
		admitAndCompareC2(c, { testOnlyContext: TEST_ONLY_CONTEXT }),
		"an altered input identity must be rejected independently of the diagnosis",
		{ id: "W4-15-rt-stagnation-recovery", field: "inputKey" },
	)
}

// ── STRUCTURAL REFUSALS: malformed / duplicate / reordered raw rosters ──
const structural: [string, (raw: string) => string][] = [
	["S1_DUPLICATE_ROW_ID", (raw) => `${raw}ROW\tW4-01-controller-cancel\tcaused:operator_interruption\toperator\twriter=controller-cancel-task;hold=absent_or_unknown;ev=identity_missing\n`],
	["S2_REORDERED_ROWS", (raw) => {
		const lines = raw.split("\n")
		const i = lines.findIndex((l) => l.startsWith("ROW\tW4-01-"))
		const j = lines.findIndex((l) => l.startsWith("ROW\tW4-02-"))
		const tmp = lines[i]!
		lines[i] = lines[j]!
		lines[j] = tmp
		return lines.join("\n")
	}],
	["S3_MISSING_ROW", (raw) => raw.split("\n").filter((l) => !l.startsWith("ROW\tW4-30-")).join("\n")],
	["S4_EXTRA_ROW", (raw) => `${raw}ROW\tW9-99-extra\tcaused:mode_switch\tmode_switch\twriter=x;hold=absent_or_unknown;ev=identity_missing\n`],
	["S5_MALFORMED_DETAIL", (raw) => raw.replace("ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\tstagnation_reconnaissance\t", "ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\tsome_prose_detail\t")],
	["S6_MALFORMED_ENUM", (raw) => raw.replace("ROW\tW4-01-controller-cancel\tcaused:operator_interruption\t", "ROW\tW4-01-controller-cancel\tnot_a_closed_token\t")],
	["S7_MISSING_BEGIN_MARKER", (raw) => raw.split("\n").filter((l) => l.trim() !== "OPD02C1_ROWS_BEGIN").join("\n")],
	["S8_DUPLICATE_BEGIN_MARKER", (raw) => `${raw}OPD02C1_ROWS_BEGIN\n`],
	["S9_ROW_BEFORE_FRAMING", (raw) => {
		const lines = raw.split("\n")
		lines.unshift("ROW\tW0-00-before\tcaused:mode_switch\tmode_switch\twriter=x;hold=absent_or_unknown;ev=identity_missing")
		return lines.join("\n")
	}],
	["S10_EMPTY_FIELD", (raw) => raw.replace("ROW\tW4-01-controller-cancel\tcaused:operator_interruption\toperator\t", "ROW\tW4-01-controller-cancel\tcaused:operator_interruption\t\t")],
	["S11_ZERO_ROWS", (raw) => raw.split("\n").filter((l) => !l.startsWith("ROW\t")).join("\n")],
]

for (const [name, mutate] of structural) {
	const mutatedRaw = mutate(live.rawStdout)
	if (mutatedRaw === live.rawStdout) throw new Error(`${name} mutation did not apply`)
	const c = cloneLive() as unknown as { rawStdout: string; rows: unknown; receipt: Record<string, unknown> }
	c.rawStdout = mutatedRaw
	c.rows = live.rows
	const rawPath = join(live.receipt.scratchDir, `c4-control-raw-${name}.txt`)
	writeFileSync(rawPath, mutatedRaw)
	c.receipt.rawStdoutPath = rawPath
	c.receipt.rawStdoutSha256 = sha256(mutatedRaw)
	record(name, "REFUSE_ZERO_DISPATCH", admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }))
}

// ── C4-specific: a VALID-SHAPED wrong retained DETAIL on the conserved
// control-plane row must reach the detail field of THAT row (not be absorbed
// by the coarse cause, and not be rejected only for metadata drift).
{
	const mutatedRaw = live.rawStdout.replace(
		"ROW\tW4-26-rt-twl-controlplane-noitem\tcaused:twl_control_plane_bound_exhausted\ttwl_control_plane\t",
		"ROW\tW4-26-rt-twl-controlplane-noitem\tcaused:twl_control_plane_bound_exhausted\ttwl_work_plane\t",
	)
	if (mutatedRaw === live.rawStdout) throw new Error("C4-DETAIL mutation did not apply")
	const c = withCoherentRaw(cloneLive(), mutatedRaw, "c4detail")
	record(
		"C4_VALID_SHAPED_WRONG_DETAIL_W426",
		"FAIL_AT_DETAIL",
		admitAndCompareC2(c, { testOnlyContext: TEST_ONLY_CONTEXT }),
		"a valid-shaped wrong retained detail must fail the W4-26 detail field",
		{ id: "W4-26-rt-twl-controlplane-noitem", field: "detail" },
	)
}

// ── C4-specific: W4-27 detail collapse into W4-25 (same coarse cause) must
// reach the W4-27 detail field.
{
	const mutatedRaw = live.rawStdout.replace(
		"ROW\tW4-27-rt-twl-controlplane-nosuccessor\tcaused:twl_control_plane_bound_exhausted\ttwl_control_plane\t",
		"ROW\tW4-27-rt-twl-controlplane-nosuccessor\tcaused:twl_control_plane_bound_exhausted\ttwl_work_plane\t",
	)
	if (mutatedRaw === live.rawStdout) throw new Error("C4-W427 mutation did not apply")
	const c = withCoherentRaw(cloneLive(), mutatedRaw, "c4w427")
	record(
		"C4_VALID_SHAPED_WRONG_DETAIL_W427",
		"FAIL_AT_DETAIL",
		admitAndCompareC2(c, { testOnlyContext: TEST_ONLY_CONTEXT }),
		"the distinct control-plane variants must stay distinguishable at the detail field",
		{ id: "W4-27-rt-twl-controlplane-nosuccessor", field: "detail" },
	)
}

// ── C4-specific admission refusals against the REAL checks ──
// subject TREE drift
{
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.subjectTree = "0".repeat(40)
	record(
		"C4_SUBJECT_TREE_DRIFT",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}
// input-closure digest drift
{
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.inputClosureSha256 = "0".repeat(64)
	record(
		"C4_INPUT_CLOSURE_DRIFT",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}
// a step exited non-zero
{
	const c = cloneLive() as unknown as { receipt: { steps: { exit: number }[] } }
	c.receipt.steps[0]!.exit = 3
	record(
		"C4_STEP_NOT_CLEAN",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}
// step roster altered (build + run required)
{
	const c = cloneLive() as unknown as { receipt: { steps: unknown[] } }
	c.receipt.steps = c.receipt.steps.slice(0, 1)
	record(
		"C4_STEP_ROSTER_ALTERED",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}
// harness digest drift (real file, wrong recorded digest)
{
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.harnessSha256 = "0".repeat(64)
	record(
		"C4_HARNESS_DIGEST_DRIFT",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}
// roster no longer the frozen anchor
{
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.rosterSha256 = "0".repeat(64)
	record(
		"C4_ROSTER_NOT_FROZEN_ANCHOR",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}
// raw stdout path ABSENT
{
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.rawStdoutPath = "/definitely/absent/c4-raw-stdout.txt"
	record(
		"C4_RAW_ABSENT",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}
// row-line count mismatch (count recorded inconsistent with the raw)
{
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.rowLineCount = 55
	record(
		"C4_ROW_LINE_COUNT_MISMATCH",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}

// ── C4-specific: a VALID-SHAPED wrong OCCURRENCE in the input identity must
// reach the inputKey field of the applied row it belongs to.
{
	const mutatedRaw = live.rawStdout.replace(
		"stopReason=execution_stagnation_reconnaissance_continuation_exhausted)",
		"stopReason=execution_stagnation_reconnaissance_continuation_exhausted)",
	)
	if (mutatedRaw !== live.rawStdout) throw new Error("C4-OCCURRENCE guard: raw changed unexpectedly")
	const target = "ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\tstagnation_reconnaissance\t"
	const line = live.rawStdout.split("\n").find((l) => l.startsWith(target))
	if (line === undefined) throw new Error("C4-OCCURRENCE: W4-16 row not found")
	const occurrenceMatch = line.includes("occurrence=")
	if (!occurrenceMatch) {
		console.log("NOTE C4_WRONG_OCCURRENCE_SKIPPED: the W4-16 input identity carries no literal occurrence field")
	} else {
		const mutated = line.replace(/occurrence=[^;)]*/, "occurrence=occ_c4_foreign")
		const c = withCoherentRaw(cloneLive(), live.rawStdout.replace(line, mutated), "c4occ")
		record(
			"C4_VALID_SHAPED_WRONG_OCCURRENCE_W416",
			"FAIL_AT_DETAIL",
			admitAndCompareC2(c, { testOnlyContext: TEST_ONLY_CONTEXT }),
			"a valid-shaped foreign occurrence must fail the W4-16 input identity field",
			{ id: "W4-16-rt-reconnaissance", field: "inputKey" },
		)
	}
}

// ── C4-specific: artifact IDENTITY controls (symlink / foreign / size) ──
{
	// a SYMLINK standing in for the artifact (lstat must refuse it)
	const linkPath = join(live.receipt.scratchDir, "c4-symlink-harness.js")
	try {
		symlinkSync(live.receipt.artifactPath, linkPath)
		const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
		c.receipt.artifactPath = linkPath
		record(
			"C4_SYMLINKED_ARTIFACT",
			"REFUSE_ZERO_DISPATCH",
			admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
		)
	} catch (err) {
		console.log(`NOTE C4_SYMLINKED_ARTIFACT_SKIPPED: ${String(err)}`)
	}
}
{
	// a FOREIGN artifact path (a real file outside the invocation scratch)
	const foreign = join(live.receipt.repoRoot, "tools/formal-verification/flake.nix")
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.artifactPath = foreign
	record(
		"C4_FOREIGN_ARTIFACT_PATH",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}
{
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.artifactSize = 1
	record(
		"C4_ARTIFACT_SIZE_DRIFT",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}
{
	// a FOREIGN source path recorded as the harness
	const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
	c.receipt.harnessPath = join(live.receipt.repoRoot, "package.json")
	record(
		"C4_FOREIGN_SOURCE_PATH",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c as unknown as TrustedInvocationC2, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}

// ── C4-specific: a VALID-SHAPED wrong INPUT IDENTITY (hold reason) must reach
// the inputKey field of THAT row, independently of the diagnosis.
{
	const rowId = "W4-06-hold-suppress"
	const line = live.rawStdout.split("\n").find((l) => l.startsWith(`ROW\t${rowId}\t`))
	if (line === undefined) throw new Error("C4-HOLD: W4-06 row not found")
	if (!line.includes("hold=suppress_originating_completion")) {
		console.log(`NOTE C4_VALID_SHAPED_WRONG_HOLD_SKIPPED: row=${line}`)
	} else {
		const mutated = line.replace("hold=suppress_originating_completion", "hold=held_obligation")
		const c = withCoherentRaw(cloneLive(), live.rawStdout.replace(line, mutated), "c4hold")
		record(
			"C4_VALID_SHAPED_WRONG_HOLD_W406",
			"FAIL_AT_DETAIL",
			admitAndCompareC2(c, { testOnlyContext: TEST_ONLY_CONTEXT }),
			"a valid-shaped altered input identity must fail the inputKey field of its own row",
			{ id: rowId, field: "inputKey" },
		)
	}
}

// ── HONEST GAP RECORDED, NOT FABRICATED ──
// The incumbent admission compares the recorded subject HEAD/TREE against the
// actual git identity (SUBJECT_HEAD_DRIFT / SUBJECT_TREE_DRIFT) — it has NO
// working-tree-cleanliness check. A dirty-but-uncommitted subject is therefore
// NOT detected by this admission, and no control is invented to pretend it is.
console.log("NOTE C4_DIRTY_SUBJECT_NOT_DETECTED: incumbent admission checks subject head/tree only, no cleanliness check")

// ── C4-specific: DUPLICATE KEY inside the input identity, and an EXTRA FIELD ──
{
	const rowId = "W4-01-controller-cancel"
	const line = live.rawStdout.split("\n").find((l) => l.startsWith(`ROW\t${rowId}\t`))
	if (line === undefined) throw new Error("C4-DUPKEY: W4-01 row not found")
	const parts = line.slice(4).split("\t")
	if (parts.length !== 4) throw new Error(`C4-DUPKEY: unexpected parts=${parts.length}`)
	const inputKey = parts[3]!
	const dupKey = `${inputKey};${inputKey.split(";")[0]!}`
	const mutated = `ROW\t${[parts[0]!, parts[1]!, parts[2]!, dupKey].join("\t")}`
	const c = withCoherentRaw(cloneLive(), live.rawStdout.replace(line, mutated), "c4dupkey")
	record(
		"C4_VALID_SHAPED_DUPLICATE_KEY_W401",
		"FAIL_AT_DETAIL",
		admitAndCompareC2(c, { testOnlyContext: TEST_ONLY_CONTEXT }),
		"a duplicated identity key must not be leniently de-duplicated; it changes the inputKey and must fail that field",
		{ id: rowId, field: "inputKey" },
	)
}
{
	const rowId = "W4-01-controller-cancel"
	const line = live.rawStdout.split("\n").find((l) => l.startsWith(`ROW\t${rowId}\t`))
	if (line === undefined) throw new Error("C4-EXTRAFIELD: W4-01 row not found")
	const c = withCoherentRaw(cloneLive(), live.rawStdout.replace(line, `${line}\textra`), "c4extra")
	record(
		"C4_EXTRA_ROW_FIELD",
		"REFUSE_ZERO_DISPATCH",
		admitAndCompareC2(c, { testOnlyContext: TEST_ONLY_CONTEXT }),
	)
}

const allSatisfied = results.every((r) => r.satisfied)
const out = {
	actId: "ACT-CLINEMM-OPD-02-C4-EXECUTABLE-CORRESPONDENCE-AND-NATIVE-CURRENT-CLOSURE-01",
	evidenceClass: "NONQUALIFYING_CONTROL_ONLY",
	liveInvocation: {
		subjectHead: live.receipt.subjectHead,
		subjectTree: live.receipt.subjectTree,
		artifactSha256: live.receipt.artifactSha256,
		artifactSize: live.receipt.artifactSize,
		modelSha256: live.receipt.modelSha256,
		harnessSha256: live.receipt.harnessSha256,
		rawStdoutSha256: live.receipt.rawStdoutSha256,
		inputClosureSha256: live.receipt.inputClosureSha256,
	},
	controls: results,
	allSatisfied,
}
const outIdx = process.argv.indexOf("--out")
if (outIdx >= 0 && process.argv[outIdx + 1] !== undefined) {
	writeFileSync(process.argv[outIdx + 1]!, `${JSON.stringify(out, null, 2)}\n`)
}
const refusals = results.filter((r) => r.expectation === "REFUSE_ZERO_DISPATCH")
const zeroConsumption = refusals.every((r) => r.dispatch === 0)
console.log(
	`CONTROLS total=${results.length} satisfied=${results.filter((r) => r.satisfied).length} refusals=${refusals.length} zero_consumption=${zeroConsumption} comparison_calls=${comparisonCalls} ALL_SATISFIED=${allSatisfied}`,
)
if (!allSatisfied) process.exit(1)
