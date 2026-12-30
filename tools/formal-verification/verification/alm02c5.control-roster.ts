/**
 * ACT-CLINEMM-ALM-02-C5 (W2) — full mapped control roster.
 *
 * Executes the C4 manifest 15 named controls, the 10 C2 structural cases, the 7
 * C3 structural cases and the 4 C3 X discriminators, each mapped onto the C4
 * schema and driven through the SAME qualifying admission/evaluation route with
 * a real-child-backed receipt tuple. Records declared IDs, the consolidation
 * map (identical interventions -> one physical execution) and intended causes.
 *
 * Usage: bun tools/formal-verification/verification/alm02c5.control-roster.ts [out.json]
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import {
	admitSubject,
	type EvalInput,
	evaluate,
	LOAD_BEARING,
	type OracleRow,
	runChild,
	runRelation,
	typedFrom,
} from "./alm02c4.correspondence-runner";

const V_DIR = "tools/formal-verification/verification";
const C4_ROWS =
	".factory/evidence/ACT-CLINEMM-ALM-02-C4-OBSERVED-TRACE-CORRESPONDENCE-AND-CANONICAL-HOST-QUALIFICATION-01/w1/rows-c4-w1.jsonl";

function sha256(t: string | Buffer): string {
	return createHash("sha256").update(t).digest("hex");
}
function parseOracle(stdout: string): OracleRow[] {
	const rows: OracleRow[] = [];
	for (const line of stdout.split("\n")) {
		const t = line.trim();
		if (!t.startsWith("ALM02C2_ROW|")) continue;
		const p = t.split("|");
		if (p.length !== 6) continue;
		rows.push({
			key: p[1],
			shadow: p[2],
			admitted: p[3] === "true",
			cards: Number(p[4]),
			starts: Number(p[5]),
		});
	}
	return rows;
}
function keyTok(key: string): string {
	return `"key":${JSON.stringify(key)}`;
}
function mutateRow(
	lines: string[],
	key: string,
	mutate: (r: Record<string, unknown>) => void,
): string[] {
	return lines.map((line) => {
		if (line.trim().length === 0) return line;
		const r = JSON.parse(line) as Record<string, unknown>;
		if (r.key !== key) return line;
		mutate(r);
		return JSON.stringify(r);
	});
}

const outPath =
	process.argv[2] === undefined ? undefined : path.resolve(process.argv[2]);

const manifest = JSON.parse(
	readFileSync(
		path.join(V_DIR, "alm02c4.correspondence.manifest.json"),
		"utf-8",
	),
) as { parentRoster: string[]; extraControls: Array<{ key: string }> };
const roster = {
	parents: manifest.parentRoster,
	extras: manifest.extraControls.map((c) => c.key),
};

const rowsText = readFileSync(C4_ROWS, "utf-8");
const rawLines = rowsText.split("\n").filter((l) => l.trim().length > 0);
const rowsSha = sha256(rowsText);
const policyPrefix = sha256(
	Buffer.concat([
		readFileSync(
			"sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts",
		),
		readFileSync(
			"sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts",
		),
	]),
).slice(0, 12);

const subject = admitSubject(LOAD_BEARING);

const oracleChild = runChild(
	[
		"dafny",
		"run",
		"--target:py",
		path.join(V_DIR, "alm02c2.correspondence-harness.dfy"),
	],
	null,
	"E",
);
const oracleRows = parseOracle(oracleChild.stdout);

const baseRelation = runRelation(typedFrom(rawLines), rowsSha);

const base: EvalInput = {
	rawLines,
	roster,
	policyPrefix,
	subject,
	oracleRows,
	oracleReceipt: oracleChild.receipt,
	oracleLaunch: oracleChild.launch,
	relation: baseRelation,
};

const normal = evaluate(base);
if (!normal.ok) {
	console.error("BASELINE NOT GREEN:", normal.cause);
	process.exit(2);
}

interface Row {
	id: string;
	origin: "C4-manifest" | "C2" | "C3" | "C3-X";
	mappedTo?: string;
	physicalExecution: string | null;
	expectedCause: string;
	actualOk: boolean;
	actualCause: string | null;
	intended: boolean;
}
const rows: Row[] = [];
const executed = new Map<string, ReturnType<typeof evaluate>>();

function runPhysical(
	execId: string,
	build: () => ReturnType<typeof evaluate>,
): ReturnType<typeof evaluate> {
	let r = executed.get(execId);
	if (r === undefined) {
		r = build();
		executed.set(execId, r);
	}
	return r;
}
function add(
	id: string,
	origin: Row["origin"],
	expectedCause: string,
	execId: string,
	build: () => ReturnType<typeof evaluate>,
	mappedTo?: string,
): void {
	const r = runPhysical(execId, build);
	rows.push({
		id,
		origin,
		mappedTo,
		physicalExecution: execId,
		expectedCause,
		actualOk: r.ok,
		actualCause: r.cause,
		intended: r.ok === false && r.cause === expectedCause,
	});
}

// ============ C4 manifest 15 named controls (+ split branches) ============

// X01 decline forged start (also C4 chronology/decline-start, C3-X01)
{
	const lines = mutateRow(rawLines, "C3-AP2.decline", (r) => {
		r.starts = 1;
	});
	const rel = runRelation(typedFrom(lines), sha256(lines.join("\n")));
	add(
		"X01_decline_forged_start",
		"C4-manifest",
		"V_within_bound:C3-AP2.decline",
		"decline_forged_start",
		() => evaluate({ ...base, rawLines: lines, relation: rel }),
	);
}
// X02 string count (also C2 wrong_type, C3-X02)
{
	const lines = mutateRow(rawLines, "F01.semicolon", (r) => {
		r.cards = "1";
	});
	add("X02_string_count", "C4-manifest", "T_type", "string_count", () =>
		evaluate({ ...base, rawLines: lines }),
	);
}
// X03 escaped/decoded duplicate key (also C3-X03)
{
	const lines = rawLines.map((l) =>
		l.includes(keyTok("F01.semicolon"))
			? l.replace('"cards":0', '"cards":1,"\\u0063ards":0')
			: l,
	);
	add(
		"X03_conflicting_escaped_duplicate_key",
		"C4-manifest",
		"T_duplicate_or_decode",
		"escaped_dup_key",
		() => evaluate({ ...base, rawLines: lines }),
	);
}
// X04 extra oracle row (also C3-X04)
{
	const oracleOverride = [
		...oracleRows,
		{ key: "ZZZ.extra", shadow: "ask", admitted: false, cards: 1, starts: 0 },
	];
	add(
		"X04_extra_oracle_row",
		"C4-manifest",
		"E_extra_oracle_row",
		"extra_oracle_row",
		() => evaluate({ ...base, oracleOverride }),
	);
}
// wrong projected prepare count
{
	const typedOverride = new Map<string, Record<string, unknown>>();
	typedOverride.set("C3-AP2.decline", { prepareAttempts: 1 });
	add(
		"C4_control_wrong_projected_prepare_count",
		"C4-manifest",
		"T_projection_fidelity",
		"wrong_prepare",
		() => evaluate({ ...base, typedOverride }),
	);
}
// synthetic reserve true
{
	const typedOverride = new Map<string, Record<string, unknown>>();
	typedOverride.set("C4-EX2.learn-reserve-refused", {
		reservationSucceeded: true,
	});
	add(
		"C4_control_synthetic_reserve_true",
		"C4-manifest",
		"T_projection_fidelity",
		"synthetic_reserve",
		() => evaluate({ ...base, typedOverride }),
	);
}
// input digest drift (R1)
{
	const rel = {
		...baseRelation,
		receipt: { ...baseRelation.receipt, inputSha256: "0".repeat(64) },
	};
	add(
		"C4_control_input_digest_drift",
		"C4-manifest",
		"R1_input_binding",
		"input_digest_drift",
		() => evaluate({ ...base, relation: rel }),
	);
}
// subject / blob drift
{
	const drifted = {
		...subject,
		members: subject.members.map((m, i) =>
			i === 0 ? { ...m, bound: false } : m,
		),
	};
	add(
		"C4_control_subject_or_blob_drift",
		"C4-manifest",
		"subject_blob_drift",
		"subject_blob_drift",
		() => evaluate({ ...base, subject: drifted }),
	);
}
// child substitution
{
	const rel = {
		...baseRelation,
		receipt: {
			...baseRelation.receipt,
			argv: ["python3", "substituted.py", "--target:py", "x"],
		},
	};
	add(
		"C4_control_child_substitution",
		"C4-manifest",
		"child_substitution",
		"child_substitution",
		() => evaluate({ ...base, relation: rel }),
	);
}
// partial emission (PARTIAL branch)
{
	const rel = { ...baseRelation, rows: baseRelation.rows.slice(0, -1) };
	add(
		"C4_control_partial_or_stale_child_emission.PARTIAL",
		"C4-manifest",
		"V_missing_or_extra_relation_row",
		"partial_emission",
		() => evaluate({ ...base, relation: rel }),
	);
}
// stale invocation (STALE branch, R3)
{
	const rel = {
		...baseRelation,
		receipt: {
			...baseRelation.receipt,
			invocationId: "00000000-0000-4000-8000-000000000000",
		},
	};
	add(
		"C4_control_partial_or_stale_child_emission.STALE",
		"C4-manifest",
		"R3_current_occurrence",
		"stale_invocation",
		() => evaluate({ ...base, relation: rel }),
	);
}
// output digest tamper (R2)
{
	const rel = {
		...baseRelation,
		receipt: { ...baseRelation.receipt, stdoutSha256: "1".repeat(64) },
	};
	add(
		"C4_control_output_digest_tamper",
		"C4-manifest",
		"R2_output_binding",
		"output_digest_tamper",
		() => evaluate({ ...base, relation: rel }),
	);
}
// missing relation result (same intervention as partial emission -> consolidate)
{
	add(
		"C4_control_missing_extra_relation_result.MISSING",
		"C4-manifest",
		"V_missing_or_extra_relation_row",
		"partial_emission",
		() => evaluate({ ...base }),
		"partial_emission",
	);
}
// extra relation result
{
	const rel = {
		...baseRelation,
		rows: [
			...baseRelation.rows,
			{
				key: "ZZZ.extra",
				observedStarts: 0,
				permittedStarts: 0,
				ordinary: false,
				human: false,
				learn: false,
				chronology: true,
				withinBound: true,
			},
		],
	};
	add(
		"C4_control_missing_extra_relation_result.EXTRA",
		"C4-manifest",
		"V_missing_or_extra_relation_row",
		"relation_extra_row",
		() => evaluate({ ...base, relation: rel }),
	);
}
// foreign owner approval
{
	const objectOverride = new Map<string, Record<string, unknown>>();
	const ap1 = JSON.parse(
		rawLines.find((l) => l.includes(keyTok("C3-AP1.approve"))) as string,
	) as Record<string, unknown>;
	objectOverride.set("C3-AP1.approve", {
		...ap1,
		publishedApprovalRequestId: "apv1.session-alm02c4-w1-A.0.1.tc_FOREIGN",
	});
	add(
		"C4_control_foreign_owner_approval",
		"C4-manifest",
		"T_occurrence_identity",
		"foreign_owner",
		() => evaluate({ ...base, objectOverride }),
	);
}
// chronology break (prepare after spawn)
{
	const lines = mutateRow(rawLines, "F01.semicolon", (r) => {
		(r.order as Record<string, unknown>).prepareSeq = 5;
	});
	const rel = runRelation(typedFrom(lines), sha256(lines.join("\n")));
	add(
		"C4_control_chronology_or_decline_start",
		"C4-manifest",
		"V_within_bound:F01.semicolon",
		"chronology_break",
		() => evaluate({ ...base, rawLines: lines, relation: rel }),
	);
}
// missing learn reserve
{
	const lines = mutateRow(rawLines, "C4-EX2.learn-reserve-refused", (r) => {
		r.starts = 1;
	});
	const rel = runRelation(typedFrom(lines), sha256(lines.join("\n")));
	add(
		"C4_control_missing_learn_reserve",
		"C4-manifest",
		"V_within_bound:C4-EX2.learn-reserve-refused",
		"missing_learn_reserve",
		() => evaluate({ ...base, rawLines: lines, relation: rel }),
	);
}
// executed-path child nonzero
{
	const rel = {
		...baseRelation,
		receipt: { ...baseRelation.receipt, exit: 1 },
	};
	add(
		"C4_child_nonzero",
		"C4-manifest",
		"child_receipt_invalid",
		"child_nonzero",
		() => evaluate({ ...base, relation: rel }),
	);
}

// ============ C2 10 structural cases (mapped to C4 schema) ============
{
	add(
		"child_nonzero_exit",
		"C2",
		"child_receipt_invalid",
		"child_nonzero",
		() => evaluate({ ...base }),
		"child_nonzero",
	);
}
{
	// duplicate_json_property -> duplicate an existing C4 property
	const lines = rawLines.map((l) => {
		if (!l.includes(keyTok("F03"))) return l;
		const row = JSON.parse(l) as Record<string, unknown>;
		return `${l.slice(0, -1)},"deliveredMarker":${JSON.stringify(row.deliveredMarker)}}`;
	});
	add(
		"duplicate_json_property",
		"C2",
		"T_duplicate_or_decode",
		"dup_json_property_c4",
		() => evaluate({ ...base, rawLines: lines }),
	);
}
{
	const first = rawLines[0] as string;
	add("duplicate_row", "C2", "T_duplicate_row", "duplicate_row", () =>
		evaluate({ ...base, rawLines: [...rawLines, first] }),
	);
}
{
	add("missing_row", "C2", "T_missing_row", "missing_row", () =>
		evaluate({
			...base,
			rawLines: rawLines.filter((l) => !l.includes(keyTok("F01.semicolon"))),
		}),
	);
}
{
	const first = rawLines[0] as string;
	const extra = (() => {
		const r = JSON.parse(first) as Record<string, unknown>;
		r.key = "ZZZ.extra";
		return JSON.stringify(r);
	})();
	add("extra_row", "C2", "T_extra_row", "extra_row", () =>
		evaluate({ ...base, rawLines: [...rawLines, extra] }),
	);
}
{
	const lines = mutateRow(rawLines, "F03", (r) => {
		r.cards = "0";
	});
	add("wrong_type", "C2", "T_type", "wrong_type_f03", () =>
		evaluate({ ...base, rawLines: lines }),
	);
}
{
	const lines = mutateRow(rawLines, "F03", (r) => {
		delete r.explicitApprovals;
	});
	add("missing_field", "C2", "T_type", "missing_field_f03", () =>
		evaluate({ ...base, rawLines: lines }),
	);
}
{
	const lines = mutateRow(rawLines, "F07b.root-exact", (r) => {
		r.learnDisposition = null;
	});
	add(
		"wrong_admitted",
		"C2",
		"E_admitted_mismatch:F07b.root-exact",
		"wrong_admitted",
		() => evaluate({ ...base, rawLines: lines }),
	);
}
{
	const lines = mutateRow(rawLines, "F07g.glob", (r) => {
		r.cards = 0;
	});
	add(
		"false_card_counter",
		"C2",
		"E_cards_mismatch:F07g.glob",
		"false_card_counter",
		() => evaluate({ ...base, rawLines: lines }),
	);
}
{
	const lines = mutateRow(rawLines, "F03", (r) => {
		r.starts = 1;
	});
	add(
		"false_start_counter",
		"C2",
		"E_starts_mismatch:F03",
		"false_start_counter",
		() => evaluate({ ...base, rawLines: lines }),
	);
}

// ============ C3 7 structural cases (mapped to C4 schema) ============
{
	// C_ENUM_decision_kind: invalid enum value on decisionKind
	const lines = mutateRow(rawLines, "C3-AP1.approve", (r) => {
		r.decisionKind = "maybe";
	});
	// C3 provenance spelling: bad_enum:decisionKind:C3-AP1.approve. C4 route
	// vocabulary: a projectRow rejection is reported as T_type.
	add("C_ENUM_decision_kind", "C3", "T_type", "c3_enum_decision_kind", () =>
		evaluate({ ...base, rawLines: lines }),
	);
}
{
	// C_FRACTION_cards: fractional integer counter -> C4 num() rejects T_type
	const lines = mutateRow(rawLines, "C3-AP1.approve", (r) => {
		r.cards = 0.5;
	});
	add("C_FRACTION_cards", "C3", "T_type", "c3_fraction_cards", () =>
		evaluate({ ...base, rawLines: lines }),
	);
}
{
	// C_TYPE_delivered_string: deliveredMarker wrong type (C4: deliveredMarker)
	const lines = mutateRow(rawLines, "C3-AP1.approve", (r) => {
		r.deliveredMarker = "true";
	});
	// C3 provenance spelling: wrong_type:delivered:C3-AP1.approve (C3 field
	// name "delivered" maps to C4 "deliveredMarker"; C4 route cause is T_type).
	add(
		"C_TYPE_delivered_string",
		"C3",
		"T_type",
		"c3_type_delivered_string",
		() => evaluate({ ...base, rawLines: lines }),
	);
}
{
	const first = rawLines[0] as string;
	add(
		"C_DUPLICATE_ROW",
		"C3",
		"T_duplicate_row",
		"duplicate_row",
		() => evaluate({ ...base, rawLines: [...rawLines, first] }),
		"duplicate_row",
	);
}
{
	const lines = mutateRow(rawLines, "C3-AP1.approve", (r) => {
		delete r.explicitApprovals;
	});
	add(
		"C_MISSING_FIELD_no_default_zero",
		"C3",
		"T_type",
		"c3_missing_field",
		() => evaluate({ ...base, rawLines: lines }),
	);
}
{
	const extra = (() => {
		const r = JSON.parse(rawLines[0] as string) as Record<string, unknown>;
		r.key = "ZZZ.extra";
		return JSON.stringify(r);
	})();
	add(
		"C_EXTRA_ROW",
		"C3",
		"T_extra_row",
		"extra_row",
		() => evaluate({ ...base, rawLines: [...rawLines, extra] }),
		"extra_row",
	);
}
{
	add(
		"C_MISSING_ROW",
		"C3",
		"T_missing_row",
		"missing_row",
		() =>
			evaluate({
				...base,
				rawLines: rawLines.filter((l) => !l.includes(keyTok("F01.semicolon"))),
			}),
		"missing_row",
	);
}

// ============ C3 four X discriminators (map to C4 X01-X04 physical runs) ============
{
	add(
		"X01_decline_forged_start",
		"C3-X",
		"V_within_bound:C3-AP2.decline",
		"decline_forged_start",
		() => evaluate({ ...base }),
		"decline_forged_start",
	);
	add(
		"X02_string_count",
		"C3-X",
		"T_type",
		"string_count",
		() => evaluate({ ...base }),
		"string_count",
	);
	add(
		"X03_conflicting_escaped_duplicate_key",
		"C3-X",
		"T_duplicate_or_decode",
		"escaped_dup_key",
		() => evaluate({ ...base }),
		"escaped_dup_key",
	);
	add(
		"X04_extra_oracle_row",
		"C3-X",
		"E_extra_oracle_row",
		"extra_oracle_row",
		() => evaluate({ ...base }),
		"extra_oracle_row",
	);
}

// ============ summary / output ============
const declaredIds = rows.map((r) => r.id);
const intended = rows.filter((r) => r.intended).length;
const notIntended = rows.filter((r) => !r.intended);
const summary = {
	normalPass: normal.ok,
	declaredIds,
	declaredCount: rows.length,
	physicalExecutionCount: executed.size,
	intendedCount: intended,
	notIntendedCount: notIntended.length,
	consolidations: rows
		.filter((r) => r.mappedTo !== undefined)
		.map((r) => ({ id: r.id, mappedTo: r.mappedTo })),
	rows,
};
if (outPath !== undefined) {
	writeFileSync(outPath, JSON.stringify(summary, null, 2));
}
console.log(
	JSON.stringify(
		{
			normalPass: summary.normalPass,
			declaredCount: summary.declaredCount,
			physicalExecutionCount: summary.physicalExecutionCount,
			intendedCount: summary.intendedCount,
			notIntendedCount: summary.notIntendedCount,
		},
		null,
		2,
	),
);
if (!normal.ok || notIntended.length > 0) {
	console.error("NOT-INTENDED:", JSON.stringify(notIntended, null, 2));
	process.exit(1);
}
console.log(
	"C5 CONTROL ROSTER: all declared controls rejected by intended cause",
);
