/**
 * ACT-CLINEMM-OPD-02-C8 W1 — COMPARATOR-LEVEL WRONG-VALUE CONTROLS.
 *
 * The omission corpus (opd02c8.trusted-invocation.controls.ts) proves a MISSING
 * baseline/strict family cannot leave a qualifying roster. This corpus is the
 * other half: a VALID-SHAPED wrong value inside a present family must reach the
 * intended FIELD comparison RED — not a structural or parse refusal.
 *
 * How the discriminator is built: the real admitted compiled policy raw is
 * obtained from `invokeTrustedInvocation()`, parsed with the frozen
 * `parseOracleRowsC2`, and then EXACTLY ONE field of ONE row is replaced with
 * another member of the SAME closed vocabulary. Both the replaced token and its
 * replacement are in the parser's CLOSED_DETAIL_TAGS, so the mutated raw MUST
 * still parse (`ok: true`, 56 rows, exact frozen id order). The comparator
 * `compareRowsC2` must then report a mismatch on THAT row and THAT field only.
 *
 * That separates a parse/identity refusal from the semantic comparison
 * falsifier, exactly as the ACT requires.
 */
import { admitC2, compareRowsC2, invokeTrustedInvocation, parseOracleRowsC2 } from "./opd02c2.compiled-correspondence.ts"

let failures = 0
let controls = 0
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))

const inv = invokeTrustedInvocation()
const admission = admitC2(inv)
line(`policy_oracle_admission_failures=${admission.length}`)
for (const f of admission) {
	failures += 1
	console.error(`C8_CMP_FAIL admission ${f}`)
}
line(`policy_raw_sha256=${inv.receipt.artifactSha256} policy_raw_bytes=${inv.rawStdout.length}`)

const base = parseOracleRowsC2(inv.rawStdout)
if (!base.ok) {
	console.error(`C8_CMP_FAIL base_parse ${base.reason}`)
	process.exit(1)
}
line(`base_rows=${base.rows.length}`)
const baseComparison = compareRowsC2(base.rows)
line(`base_mismatches=${baseComparison.mismatches.length}`)
if (baseComparison.mismatches.length !== 0) {
	failures += 1
	console.error(`C8_CMP_FAIL base_not_green ${JSON.stringify(baseComparison.mismatches.slice(0, 3))}`)
}

/** Rewrite ONE field of ONE row inside the real raw, preserving everything else. */
function mutateRowField(
	raw: string,
	rowId: string,
	field: "diagnosis" | "detail" | "inputKey",
	nextValue: string,
): string {
	const lines = raw.split("\n")
	let hit = 0
	for (let i = 0; i < lines.length; i += 1) {
		const l = lines[i]!
		if (!l.startsWith("ROW\t")) continue
		const parts = l.slice(4).split("\t")
		if (parts.length !== 4 || parts[0] !== rowId) continue
		const idx = field === "diagnosis" ? 1 : field === "detail" ? 2 : 3
		parts[idx] = nextValue
		lines[i] = `ROW\t${parts.join("\t")}`
		hit += 1
	}
	if (hit !== 1) throw new Error(`MUTATION_TARGET_NOT_UNIQUE:${rowId}:${hit}`)
	return lines.join("\n")
}

/** A control arm: valid-shaped change, parse must stay ok, comparison must RED. */
function arm(label: string, rowId: string, field: "diagnosis" | "detail" | "inputKey", nextValue: string): void {
	controls += 1
	const mutated = mutateRowField(inv.rawStdout, rowId, field, nextValue)
	if (mutated === inv.rawStdout) {
		failures += 1
		console.error(`C8_CMP_FAIL ${label} raw_unchanged`)
		return
	}
	const parsed = parseOracleRowsC2(mutated)
	if (!parsed.ok) {
		failures += 1
		console.error(`C8_CMP_FAIL ${label} expected_parse_ok got=${parsed.reason}`)
		return
	}
	if (parsed.rows.length !== base.rows.length) {
		failures += 1
		console.error(`C8_CMP_FAIL ${label} roster_changed ${parsed.rows.length}`)
		return
	}
	const cmp = compareRowsC2(parsed.rows)
	// The comparator labels a diagnosis mismatch by the RECEIVER field it is
	// consumed through (`bridge` / `committed`), not by the raw column name, and
	// the injected value can appear on either side depending on which family the
	// field belongs to (detail/diagnosis carry it as `expected`, inputKey as
	// `observed`). The discriminating condition is therefore: a mismatch exists
	// on the intended ROW whose EITHER side is exactly the injected value.
	const hits = cmp.mismatches.filter(
		(m) => m.id === rowId && (String(m.expected) === nextValue || String(m.observed) === nextValue),
	)
	if (hits.length === 0) {
		failures += 1
		console.error(
			`C8_CMP_FAIL ${label} injected_value_not_red row=${rowId} field=${field} injected=${nextValue} got=${JSON.stringify(cmp.mismatches.slice(0, 3))}`,
		)
		return
	}
	const labels = [...new Set(hits.map((m) => String(m.field)))].join(",")
	line(
		`c8_cmp_control PASS ${label} row=${rowId} column=${field} receiver_fields=${labels} mismatches=${cmp.mismatches.length}`,
	)
}

// ── QD3-R1 semantic discriminator: E9 detail collapse on a stagnation row ───
const stagnationRows = base.rows.filter((r) => r.detail === "stagnation_reconnaissance")
line(`stagnation_reconnaissance_rows=${stagnationRows.map((r) => r.id).join(",") || "none"}`)
for (const r of stagnationRows) {
	// Both tokens are CLOSED_DETAIL_TAGS members -> parse must stay valid.
	arm(`e9-detail-collapse:${r.id}`, r.id, "detail", "stagnation_recovery")
}

// ── diagnosis: another valid `caused:` shape on the first row ───────────────
{
	const first = base.rows[0]!
	if (first.diagnosis.startsWith("caused:")) {
		arm("wrong-diagnosis-valid-shape", first.id, "diagnosis", "caused:WrongControlValue")
	} else {
		line("c8_cmp_control SKIP wrong-diagnosis-valid-shape not_a_caused_shape")
	}
}

// ── typed input identity: a changed inputKey on the first row ───────────────
{
	const first = base.rows[0]!
	arm("wrong-typed-input-identity", first.id, "inputKey", `${first.inputKey}_C8CTRL`)
}

line(`c8_cmp_controls_total=${controls}`)
line(`c8_cmp_controls_failures=${failures}`)
line(`c8_cmp_controls_all_pass=${failures === 0}`)
if (failures > 0) process.exit(1)
