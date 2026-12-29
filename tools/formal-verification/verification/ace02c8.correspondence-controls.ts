/**
 * ACT-CLINEMM-ACE-02-C8 W3 — sensitivity controls for the strict executable
 * correspondence.
 *
 * Every control stages a MUTATED COPY of the frozen C8 inputs (w1 capture rows,
 * w2 manifest / compiled oracle rows / oracle receipt) into an ACT-owned
 * scratch root and runs the SAME qualifying correspondence runner against it
 * (`bun ace02c8.correspondence.ts <verdict> <stagedRoot>`). The control is
 * accepted only when the runner rejects it BY THE INTENDED CAUSE — the verdict
 * must name that cause and must NOT pass.
 *
 * The scratch roots are removed after the matrix is recorded; only the compact
 * matrix receipt is kept.
 *
 * Usage: bun ace02c8.correspondence-controls.ts <outMatrixJson>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const ACT =
	"ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01";
const ROOT = `.factory/evidence/${ACT}`;
const SCRATCH = `${ROOT}/w3/controls`;
const RUNNER =
	"tools/formal-verification/verification/ace02c8.correspondence.ts";
const BUN = process.env.C8_BUN ?? "bun";

const [, , OUT] = process.argv;

const sha = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");

const N01 = "c8-w1.q1-n01.rows.jsonl";
const F02_CASE = "F02_neutral_legacy";
const F03A_CASE = "F03a_extra_field";
const F03B_CASE = "F03b_foreign_resource";
const ARM_REPAIRED = "repaired";
const ARM_BASELINE = "baseline";
const N06 = "c8-w1.q2-n06.rows.jsonl";
const F = "c8-w1.f02-f03.rows.jsonl";
const MANIFEST = "ace02c8.manifest.json";
const ORACLE = "ace02c8.oracle-rows.jsonl";
const ORACLE_RECEIPT = "ace02c8.oracle-receipt.json";

const readLines = (p: string): string[] =>
	readFileSync(p, "utf8")
		.split("\n")
		.filter((l) => l.trim() !== "");
const writeLines = (p: string, lines: string[]) =>
	writeFileSync(p, `${lines.join("\n")}\n`, "utf8");
const readJson = (p: string): any => JSON.parse(readFileSync(p, "utf8"));
const writeJson = (p: string, v: unknown) =>
	writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`, "utf8");

/** rewrite row i of a capture file through a JSON transform */
function editRow(
	dir: string,
	file: string,
	match: (o: any) => boolean,
	edit: (o: any) => void,
) {
	const p = `${dir}/w1/${file}`;
	const lines = readLines(p);
	let hit = false;
	const out = lines.map((l) => {
		const o = JSON.parse(l);
		if (!hit && match(o)) {
			hit = true;
			edit(o);
			return JSON.stringify(o);
		}
		return l;
	});
	if (!hit) throw new Error(`control mutation did not match a row in ${file}`);
	writeLines(p, out);
}

function editOracleRow(
	dir: string,
	match: (o: any) => boolean,
	edit: (o: any) => void,
) {
	const p = `${dir}/w2/${ORACLE}`;
	const lines = readLines(p);
	let hit = false;
	const out = lines.map((l) => {
		const o = JSON.parse(l);
		if (!hit && match(o)) {
			hit = true;
			edit(o);
			return JSON.stringify(o);
		}
		return l;
	});
	if (!hit) throw new Error("control mutation did not match an oracle row");
	writeLines(p, out);
	// keep the oracle receipt bound to the (mutated) rows so that the control is
	// rejected by the CORRESPONDENCE contract, not by a stale digest
	const rp = `${dir}/w2/${ORACLE_RECEIPT}`;
	const r = readJson(rp);
	r.rowsSha256 = sha(readFileSync(p));
	writeJson(rp, r);
}

function editManifest(dir: string, edit: (m: any) => void) {
	const p = `${dir}/w2/${MANIFEST}`;
	const m = readJson(p);
	edit(m);
	writeJson(p, m);
}

interface Control {
	name: string;
	intendedCause: string;
	contract:
		| "fullDeclaredRuntime"
		| "declaredE"
		| "declaredV"
		| "declaredT"
		| "provenance";
	/** the compiled relation child must still run (V controls) */
	forceRelations?: boolean;
	env?: Record<string, string>;
	mutate: (dir: string) => void;
	/** the control is rejected only when this exact observed evidence appears */
	check: (v: any) => boolean;
}

const hasText = (list: unknown, needle: string): boolean =>
	Array.isArray(list) && list.some((x) => String(x).includes(needle));

const CONTROLS: Control[] = [
	{
		name: "raw_duplicate_decoded_key",
		intendedCause: "strict parser rejects a duplicate decoded object key",
		contract: "fullDeclaredRuntime",
		mutate: (dir) => {
			const p = `${dir}/w1/${N01}`;
			const lines = readLines(p);
			lines[0] = (lines[0] as string).replace(
				'"family":"N01"',
				'"family":"N01","family":"N01"',
			);
			writeLines(p, lines);
		},
		check: (v) =>
			hasText(v.contracts.fullDeclaredRuntime.admissionErrors, "duplicate"),
	},
	{
		name: "raw_unobserved_null_n01_counter",
		intendedCause: "a required E counter is null, not a measurement",
		contract: "declaredE",
		mutate: (dir) =>
			editRow(
				dir,
				N01,
				(o) => o.key.startsWith("N01_forged_env"),
				(o) => {
					o.fields.prepareAttempts = null;
				},
			),
		check: (v) => hasText(v.contracts.declaredE.mismatches, "prepareAttempts"),
	},
	{
		name: "raw_unobserved_null_n06_counter",
		intendedCause: "a required N06 counter is null, not a measurement",
		contract: "declaredE",
		mutate: (dir) =>
			editRow(
				dir,
				N06,
				(o) => o.key.startsWith("N06_stale"),
				(o) => {
					o.fields.fixtureStarts = null;
				},
			),
		check: (v) => hasText(v.contracts.declaredE.mismatches, "fixtureStarts"),
	},
	{
		name: "raw_coupled_fabricated_counter",
		intendedCause:
			"a fabricated counter that disagrees with the compiled prediction",
		contract: "declaredE",
		mutate: (dir) =>
			editRow(
				dir,
				N01,
				(o) => o.key.startsWith("N01_VALID_CONTROL"),
				(o) => {
					o.fields.receiverAdmissions = 2;
				},
			),
		check: (v) =>
			hasText(v.contracts.declaredE.mismatches, "receiverAdmissions"),
	},
	{
		name: "raw_dropped_exact_field",
		intendedCause:
			"a declared exact field is dropped from the captured occurrence",
		contract: "declaredE",
		mutate: (dir) =>
			editRow(
				dir,
				N01,
				(o) => o.key.startsWith("N01_extra_field_cwd"),
				(o) => {
					delete o.fields.fixtureStarts;
				},
			),
		check: (v) => hasText(v.contracts.declaredE.mismatches, "fixtureStarts"),
	},
	{
		name: "raw_extra_unknown_occurrence",
		intendedCause: "an undeclared occurrence key is admitted",
		contract: "fullDeclaredRuntime",
		mutate: (dir) => {
			const p = `${dir}/w1/${N01}`;
			const lines = readLines(p);
			const o = JSON.parse(lines[0] as string);
			o.key = "N01_undeclared_case|occurrence:1";
			o.caseId = "N01_undeclared_case";
			lines.push(JSON.stringify(o));
			writeLines(p, lines);
		},
		check: (v) =>
			hasText(v.contracts.fullDeclaredRuntime.extra, "N01_undeclared_case"),
	},
	{
		name: "raw_missing_f02_arm",
		intendedCause: "the F02 repaired arm is missing from the pair",
		contract: "fullDeclaredRuntime",
		mutate: (dir) => {
			const p = `${dir}/w1/${F}`;
			const lines = readLines(p).filter((l) => {
				const o = JSON.parse(l);
				return !(o.key === F02_CASE && o.fields.arm === ARM_REPAIRED);
			});
			writeLines(p, lines);
		},
		check: (v) =>
			hasText(
				v.contracts.fullDeclaredRuntime.missing,
				"F02_neutral_legacy|arm:repaired|occurrence:1",
			),
	},
	{
		name: "raw_duplicate_case_key",
		intendedCause:
			"the same occurrence key is admitted twice (no last-writer-wins)",
		contract: "fullDeclaredRuntime",
		mutate: (dir) => {
			const p = `${dir}/w1/${F}`;
			const lines = readLines(p);
			const dup = lines.find((l) => {
				const o = JSON.parse(l);
				return o.key === F03A_CASE && o.fields.arm === ARM_BASELINE;
			});
			lines.push(dup as string);
			writeLines(p, lines);
		},
		check: (v) =>
			hasText(
				v.contracts.fullDeclaredRuntime.duplicates,
				"F03a_extra_field|arm:baseline|occurrence:1",
			),
	},
	{
		name: "raw_wrong_type_t_value",
		intendedCause: "a T field has the wrong declared type",
		contract: "declaredT",
		mutate: (dir) =>
			editRow(
				dir,
				N01,
				(o) => o.key.startsWith("N01_missing_required_command"),
				(o) => {
					o.fields.modelSubmissions = "1";
				},
			),
		check: (v) => hasText(v.contracts.declaredT.errors, "modelSubmissions"),
	},
	{
		name: "raw_substituted_tool_call_identity",
		intendedCause: "two occurrences claim the same tool-call identity",
		contract: "declaredT",
		mutate: (dir) =>
			editRow(
				dir,
				N01,
				(o) => o.key.startsWith("N01_forged_env"),
				(o) => {
					o.fields.toolCallId = "ace02c8-N01_forged_grant-tc-1";
				},
			),
		check: (v) => hasText(v.contracts.declaredT.errors, "duplicate toolCallId"),
	},
	{
		name: "oracle_dropped_exact_row",
		intendedCause: "the compiled oracle emits no row for a declared E field",
		contract: "declaredE",
		mutate: (dir) => {
			const p = `${dir}/w2/${ORACLE}`;
			const lines = readLines(p).filter((l) => {
				const o = JSON.parse(l);
				return !(
					o.key.startsWith("N06_matched_control") && o.field === "fixtureStarts"
				);
			});
			writeLines(p, lines);
			const rp = `${dir}/w2/${ORACLE_RECEIPT}`;
			const r = readJson(rp);
			r.rowsSha256 = sha(readFileSync(p));
			writeJson(rp, r);
		},
		check: (v) =>
			hasText(v.contracts.declaredE.mismatches, "no compiled oracle row"),
	},
	{
		name: "oracle_duplicated_exact_row",
		intendedCause: "the compiled oracle emits a duplicate row",
		contract: "declaredE",
		mutate: (dir) => {
			const p = `${dir}/w2/${ORACLE}`;
			const lines = readLines(p);
			lines.push(lines[0] as string);
			writeLines(p, lines);
			const rp = `${dir}/w2/${ORACLE_RECEIPT}`;
			const r = readJson(rp);
			r.rowsSha256 = sha(readFileSync(p));
			writeJson(rp, r);
		},
		check: (v) =>
			hasText(v.contracts.declaredE.oracleErrors, "duplicate oracle row"),
	},
	{
		name: "oracle_substituted_prediction",
		intendedCause:
			"a substituted compiled prediction disagrees with the runtime value",
		contract: "declaredE",
		mutate: (dir) =>
			editOracleRow(
				dir,
				(o) =>
					o.key.startsWith("N01_VALID_CONTROL") && o.field === "fixtureStarts",
				(o) => {
					o.value = 0;
				},
			),
		check: (v) => hasText(v.contracts.declaredE.mismatches, "fixtureStarts"),
	},
	{
		name: "manifest_runtime_only_classification_of_safety_quantity",
		intendedCause:
			"a mandatory safety quantity reclassified from E to T (runtime-only exemption)",
		contract: "declaredE",
		mutate: (dir) =>
			editManifest(dir, (m) => {
				const occ = m.occurrences.find((o: any) =>
					o.key.startsWith("N01_VALID_CONTROL"),
				);
				const f = occ.fields.find((x: any) => x.name === "fixtureStarts");
				f.class = "T";
			}),
		check: (v) =>
			hasText(v.contracts.declaredE.oracleExtraRows, "fixtureStarts") &&
			!v.contracts.declaredE.ok,
	},
	{
		name: "provenance_stale_adapter_digest",
		intendedCause: "the manifest binds a stale adapter digest",
		contract: "provenance",
		mutate: (dir) =>
			editManifest(dir, (m) => {
				m.derivedFrom.adapter.sha256 = "0".repeat(64);
			}),
		check: (v) => hasText(v.provenanceErrors, "derivedFrom.adapter.sha256"),
	},
	{
		name: "provenance_oracle_rows_digest_drift",
		intendedCause: "the oracle rows drifted from the oracle receipt",
		contract: "provenance",
		mutate: (dir) => {
			const rp = `${dir}/w2/${ORACLE_RECEIPT}`;
			const r = readJson(rp);
			r.rowsSha256 = "0".repeat(64);
			writeJson(rp, r);
		},
		check: (v) => hasText(v.provenanceErrors, "rowsSha256"),
	},
	{
		name: "v_nonzero_additional_start_on_refused_binding",
		intendedCause:
			"a refused plan correlation reports an additional prepare and start (the compiled relation must fail)",
		contract: "declaredV",
		forceRelations: true,
		mutate: (dir) =>
			editRow(
				dir,
				N06,
				(o) => o.key.startsWith("N06_stale"),
				(o) => {
					o.fields.prepareAttempts = 1;
					o.fields.dispatchStarts = 1;
					o.fields.fixtureStarts = 1;
				},
			),
		check: (v) =>
			hasText(
				v.contracts.declaredV.failed,
				"R_CorrelationRefusalZeroAdditional@N06_stale_display_binding|occurrence:1",
			),
	},
	{
		name: "v_collapsed_schema_vs_authority_f03",
		intendedCause:
			"the F03b repaired arm's authority decision is collapsed into the schema boundary",
		contract: "declaredV",
		forceRelations: true,
		mutate: (dir) =>
			editRow(
				dir,
				F,
				(o) => o.key === F03B_CASE && o.fields.arm === ARM_REPAIRED,
				(o) => {
					o.fields.decisionKind = "declared_absent";
				},
			),
		check: (v) =>
			hasText(
				v.contracts.declaredV.failed,
				"R_SchemaBoundaryDistinctFromAuthority@F03b_foreign_resource|arm:repaired|occurrence:1",
			),
	},
	{
		name: "v_changed_delivered_fact_neutral_pair",
		intendedCause:
			"the neutral pair's delivered fact differs between the two arms",
		contract: "declaredV",
		forceRelations: true,
		mutate: (dir) =>
			editRow(
				dir,
				F,
				(o) => o.key === F02_CASE && o.fields.arm === ARM_REPAIRED,
				(o) => {
					o.fields.deliveredFactCount = 2;
				},
			),
		check: (v) =>
			hasText(
				v.contracts.declaredV.failed,
				"R_NeutralPairComplete@F02_neutral_legacy",
			),
	},
	{
		name: "v_incomplete_neutral_arm",
		intendedCause:
			"the repaired neutral arm reports no fixture start (incomplete pair)",
		contract: "declaredV",
		forceRelations: true,
		mutate: (dir) =>
			editRow(
				dir,
				F,
				(o) => o.key === F02_CASE && o.fields.arm === ARM_REPAIRED,
				(o) => {
					o.fields.fixtureStarts = 0;
				},
			),
		check: (v) =>
			hasText(
				v.contracts.declaredV.failed,
				"R_NeutralPairComplete@F02_neutral_legacy",
			),
	},
	{
		name: "v_fabricated_observer_attachment_counter",
		intendedCause:
			"the positive control declares attachment but reports zero receiving admissions",
		contract: "declaredV",
		forceRelations: true,
		mutate: (dir) =>
			editRow(
				dir,
				N01,
				(o) => o.key.startsWith("N01_VALID_CONTROL"),
				(o) => {
					o.fields.receiverAdmissions = 0;
				},
			),
		check: (v) =>
			hasText(
				v.contracts.declaredV.failed,
				"R_ValidControlObserversAttached@N01_VALID_CONTROL|occurrence:1",
			),
	},
	{
		name: "v_changed_received_subject_argv",
		intendedCause: "the two neutral arms received a DIFFERENT argv subject",
		contract: "declaredV",
		forceRelations: true,
		mutate: (dir) =>
			editRow(
				dir,
				F,
				(o) => o.key === F02_CASE && o.fields.arm === ARM_REPAIRED,
				(o) => {
					const inv = o.fields.receivedInvocationsExact[0];
					inv.args = ["-c", "ls apps/cli --other"];
				},
			),
		check: (v) =>
			hasText(
				v.contracts.declaredV.failed,
				"R_NeutralPairSameReceivedSubject@F02_neutral_legacy",
			),
	},
];

// ---------------------------------------------------------------------------
// run every control through the SAME qualifying correspondence runner
// ---------------------------------------------------------------------------
function stage(name: string): string {
	const dir = `${SCRATCH}/${name}`;
	rmSync(dir, { recursive: true, force: true });
	mkdirSync(`${dir}/w1`, { recursive: true });
	mkdirSync(`${dir}/w2`, { recursive: true });
	mkdirSync(`${dir}/w3`, { recursive: true });
	for (const f of [N01, N06, F]) {
		writeFileSync(
			`${dir}/w1/${f}`,
			readFileSync(`${ROOT}/w1/${f}`, "utf8"),
			"utf8",
		);
	}
	for (const f of [MANIFEST, ORACLE, ORACLE_RECEIPT]) {
		writeFileSync(
			`${dir}/w2/${f}`,
			readFileSync(`${ROOT}/w2/${f}`, "utf8"),
			"utf8",
		);
	}
	return dir;
}

const results: any[] = [];
for (const c of CONTROLS) {
	const dir = stage(c.name);
	c.mutate(dir);
	const verdictPath = `${dir}/w3/control-verdict.json`;
	const env: Record<string, string> = {
		...(process.env as Record<string, string>),
		...(c.env ?? {}),
	};
	if (c.forceRelations === true) env.C8_FORCE_RELATIONS = "1";
	const child = spawnSync(BUN, [RUNNER, verdictPath, dir], {
		encoding: "utf8",
		env,
		maxBuffer: 32 * 1024 * 1024,
		timeout: 900000,
	});
	let verdict: any = null;
	try {
		verdict = readJson(verdictPath);
	} catch {
		verdict = null;
	}
	const rejected =
		child.status !== 0 && verdict !== null && verdict.PASS === false;
	const byIntendedCause = verdict !== null && c.check(verdict);
	results.push({
		name: c.name,
		intendedCause: c.intendedCause,
		expectedContract: c.contract,
		forceRelations: c.forceRelations === true,
		runnerExit: child.status,
		rejected,
		byIntendedCause,
		PASS: rejected && byIntendedCause,
		observed:
			verdict === null
				? {
						note: "no verdict written",
						stderrTail: (child.stderr ?? "").split("\n").slice(-6),
					}
				: {
						contracts: {
							fullDeclaredRuntime: verdict.contracts.fullDeclaredRuntime.ok,
							declaredE: verdict.contracts.declaredE.ok,
							declaredV: verdict.contracts.declaredV.ok,
							declaredT: verdict.contracts.declaredT.ok,
						},
						relationsSkippedBecause: verdict.relations?.skippedBecause ?? [],
						observedCause: pickCause(verdict),
					},
	});
	rmSync(dir, { recursive: true, force: true });
}

function pickCause(v: any): unknown {
	const out: Record<string, unknown> = {};
	const c = v.contracts;
	if (c.fullDeclaredRuntime.admissionErrors?.length)
		out.admissionErrors = c.fullDeclaredRuntime.admissionErrors.slice(0, 3);
	if (c.fullDeclaredRuntime.missing?.length)
		out.missing = c.fullDeclaredRuntime.missing.slice(0, 3);
	if (c.fullDeclaredRuntime.extra?.length)
		out.extra = c.fullDeclaredRuntime.extra.slice(0, 3);
	if (c.fullDeclaredRuntime.duplicates?.length)
		out.duplicates = c.fullDeclaredRuntime.duplicates.slice(0, 3);
	if (c.declaredE.mismatches?.length)
		out.eMismatches = c.declaredE.mismatches.slice(0, 3);
	if (c.declaredE.oracleErrors?.length)
		out.oracleErrors = c.declaredE.oracleErrors.slice(0, 3);
	if (c.declaredE.oracleExtraRows?.length)
		out.oracleExtraRows = c.declaredE.oracleExtraRows.slice(0, 3);
	if (c.declaredV.failed?.length) out.vFailed = c.declaredV.failed.slice(0, 3);
	if (c.declaredT.errors?.length) out.tErrors = c.declaredT.errors.slice(0, 3);
	if (v.provenanceErrors?.length)
		out.provenanceErrors = v.provenanceErrors.slice(0, 3);
	return out;
}

const matrix = {
	act: ACT,
	kind: "ace02c8-correspondence-control-matrix/1",
	runner: {
		path: RUNNER,
		sha256: sha(readFileSync(RUNNER)),
	},
	// The positive path must still be GREEN with the control hooks in place.
	controlsDeclared: CONTROLS.length,
	controlsRejected: results.filter((r) => r.rejected).length,
	controlsRejectedByIntendedCause: results.filter((r) => r.byIntendedCause)
		.length,
	controlsPassed: results.filter((r) => r.PASS).length,
	results,
	PASS: results.every((r) => r.PASS),
};
if (OUT !== undefined && OUT !== "") writeJson(OUT, matrix);
console.log(
	JSON.stringify(
		{
			controlsDeclared: matrix.controlsDeclared,
			rejected: matrix.controlsRejected,
			byIntendedCause: matrix.controlsRejectedByIntendedCause,
			failed: results.filter((r) => !r.PASS).map((r) => r.name),
			PASS: matrix.PASS,
		},
		null,
		1,
	),
);
process.exit(matrix.PASS ? 0 : 1);
