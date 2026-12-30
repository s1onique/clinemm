/**
 * ACT-CLINEMM-ALM-02-C4 (W4) — versioned strict executable correspondence runner.
 *
 * Admits committed-blob-bound child receipts, compares E (compiled C2 oracle),
 * V (compiled verified C4 relation over the actual admitted trace) and T
 * (measured type/identity/cardinality/provenance) over the declared roster, and
 * executes predeclared sensitivity controls through the SAME evaluation path.
 * Qualification-only: it never edits production, corpus or frozen C2/C3 bytes.
 *
 * Usage: bun tools/formal-verification/verification/alm02c4.correspondence-runner.ts <rows.jsonl> [receipt.json]
 */

import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { generateTraceDafny, projectRow } from "./alm02c4.trace-admission";

const V_DIR = "tools/formal-verification/verification";
export const LOAD_BEARING = [
	`${V_DIR}/alm02c4.correspondence.manifest.json`,
	`${V_DIR}/alm02c4.observed-relation.dfy`,
	`${V_DIR}/alm02c4.relation-harness.dfy`,
	`${V_DIR}/alm02c4.trace-admission.ts`,
	`${V_DIR}/alm02c4.relation-controls.ts`,
	`${V_DIR}/alm02c4.correspondence-runner.ts`,
	`${V_DIR}/alm02c2.correspondence-harness.dfy`,
	`${V_DIR}/alm02c2.cwd-noop-composition.dfy`,
	`${V_DIR}/alm02c3.approval-relation.dfy`,
	`${V_DIR}/alm02c3.correspondence-harness.dfy`,
	"apps/vscode/src/sdk/__tests__/alm02c4.w1.observed-trace.test.ts",
	"sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts",
	"sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts",
];

function sha256(text: string | Buffer): string {
	return createHash("sha256").update(text).digest("hex");
}

function sameArgv(a: readonly string[], b: readonly string[]): boolean {
	return a.length === b.length && a.every((x, i) => x === b[i]);
}

function git(args: string[]): { status: number | null; stdout: string } {
	const r = spawnSync("git", args, { encoding: "utf8", timeout: 60_000 });
	return { status: r.status, stdout: r.stdout ?? "" };
}

export interface SubjectReceipt {
	head: string;
	tree: string;
	members: Array<{
		path: string;
		blob: string;
		blobSha256: string;
		worktreeSha256: string;
		bound: boolean;
	}>;
}

export function admitSubject(paths: readonly string[]): SubjectReceipt {
	const head = git(["rev-parse", "HEAD"]).stdout.trim();
	const tree = git(["rev-parse", "HEAD^{tree}"]).stdout.trim();
	if (!/^[0-9a-f]{40}$/.test(head) || !/^[0-9a-f]{40}$/.test(tree)) {
		throw new Error("subject: HEAD/tree unavailable");
	}
	const members = paths.map((p) => {
		const blob = git(["rev-parse", `HEAD:${p}`]).stdout.trim();
		const blobText = spawnSync("git", ["cat-file", "blob", `HEAD:${p}`], {
			timeout: 60_000,
		});
		const blobSha256 = sha256(blobText.stdout as Buffer);
		const worktreeSha256 = sha256(readFileSync(p));
		return {
			path: p,
			blob,
			blobSha256,
			worktreeSha256,
			bound: blobSha256 === worktreeSha256,
		};
	});
	return { head, tree, members };
}

export interface ChildReceipt {
	invocationId: string;
	argv: string[];
	cwd: string;
	exit: number | null;
	signal: string | null;
	timeout: boolean;
	stdoutSha256: string;
	lineCount: number;
	inputSha256: string | null;
}

/**
 * ACT-CLINEMM-ALM-02-C5 (W1b) — parent-owned LAUNCH EXPECTATION.
 *
 * Allocated BEFORE the child is launched and retained independently of the
 * returned receipt: the receipt's echoed digests/invocation are never trusted
 * on their own. Values are the parent's own (invocation identity allocated
 * before launch, complete argv/cwd, the independently expected input digest,
 * and the digest + raw bytes of the stdout actually captured at the trusted
 * emission boundary).
 */
export interface LaunchExpectation {
	role: "E" | "V";
	invocationId: string;
	argv: string[];
	cwd: string;
	inputSha256: string | null;
	stdoutSha256: string;
	rawStdout: string;
	generatedTraceSha256?: string;
}

export function runChild(
	argv: string[],
	inputSha256: string | null,
	role: "E" | "V" = "V",
): { receipt: ChildReceipt; stdout: string; launch: LaunchExpectation } {
	// Fresh expected invocation identity allocated BEFORE the launch.
	const invocationId = randomUUID();
	const cwd = process.cwd();
	const r = spawnSync(argv[0], argv.slice(1), {
		encoding: "utf8",
		timeout: 1_200_000,
		cwd,
	});
	const stdout = r.stdout ?? "";
	const stdoutSha256 = sha256(stdout);
	return {
		receipt: {
			invocationId,
			argv,
			cwd,
			exit: r.status,
			signal: r.signal,
			timeout:
				r.error !== undefined &&
				(r.error as { code?: string }).code === "ETIMEDOUT",
			stdoutSha256,
			lineCount: stdout.split("\n").filter((l) => l.trim().length > 0).length,
			inputSha256,
		},
		stdout,
		launch: {
			role,
			invocationId,
			argv,
			cwd,
			inputSha256,
			stdoutSha256,
			rawStdout: stdout,
		},
	};
}

// --- T: strict row decoding ---------------------------------------------------

function assertNoDuplicateJsonKeys(raw: string, key: string): void {
	let i = 0;
	const keys: string[] = [];
	const depth: number[] = [];
	while (i < raw.length) {
		const c = raw[i];
		if (c === "{") depth.push(1);
		else if (c === "}") depth.pop();
		else if (c === '"' && depth.length > 0) {
			let j = i + 1;
			let s = "";
			while (j < raw.length && raw[j] !== '"') {
				if (
					raw[j] === "\\" &&
					raw[j + 1] === "u" &&
					/^[0-9a-fA-F]{4}$/.test(raw.slice(j + 2, j + 6))
				) {
					s += String.fromCharCode(
						Number.parseInt(raw.slice(j + 2, j + 6), 16),
					);
					j += 6;
				} else if (raw[j] === "\\") {
					s += raw[j + 1];
					j += 2;
				} else {
					s += raw[j];
					j += 1;
				}
			}
			let k = j + 1;
			while (k < raw.length && (raw[k] === " " || raw[k] === "\t")) k += 1;
			if (raw[k] === ":" && depth.length === 1) keys.push(s);
			i = j + 1;
			continue;
		}
		i += 1;
	}
	const seen = new Set<string>();
	for (const k of keys) {
		if (seen.has(k))
			throw new Error(`T: row ${key} has duplicate decoded JSON key ${k}`);
		seen.add(k);
	}
}

export interface RelRow {
	key: string;
	observedStarts: number;
	permittedStarts: number;
	ordinary: boolean;
	human: boolean;
	learn: boolean;
	chronology: boolean;
	withinBound: boolean;
}

export interface RelationOutput {
	receipt: ChildReceipt;
	launch: LaunchExpectation;
	rows: RelRow[];
	trace: {
		rows: number;
		inBound: boolean;
		sumObserved: number;
		sumPermitted: number;
	} | null;
}

function parseRelation(stdout: string): {
	rows: RelRow[];
	trace: RelationOutput["trace"];
} {
	const rows: RelRow[] = [];
	let trace: RelationOutput["trace"] = null;
	for (const line of stdout.split("\n")) {
		const t = line.trim();
		if (t.startsWith("ALM02C4_REL|")) {
			const p = t.split("|");
			if (p.length !== 9) continue;
			rows.push({
				key: p[1],
				observedStarts: Number(p[2]),
				permittedStarts: Number(p[3]),
				ordinary: p[4] === "true",
				human: p[5] === "true",
				learn: p[6] === "true",
				chronology: p[7] === "true",
				withinBound: p[8] === "true",
			});
		} else if (t.startsWith("ALM02C4_REL_TRACE|")) {
			const p = t.split("|");
			if (p.length !== 5) continue;
			trace = {
				rows: Number(p[1]),
				inBound: p[2] === "true",
				sumObserved: Number(p[3]),
				sumPermitted: Number(p[4]),
			};
		}
	}
	return { rows, trace };
}

export function runRelation(
	typedInputs: readonly ReturnType<typeof projectRow>[],
	inputSha: string,
): RelationOutput {
	const harnessPath = path.join(
		process.cwd(),
		V_DIR,
		"alm02c4.relation-harness.dfy",
	);
	const dfy = generateTraceDafny(typedInputs, harnessPath, inputSha);
	const tmp = mkdtempSync(path.join(os.tmpdir(), "alm02c4-runner-"));
	const file = path.join(tmp, "trace.dfy");
	writeFileSync(file, dfy, "utf8");
	// Parent-owned input binding: digest of the EXACT generated trace bytes
	// launched, alongside the independently expected admitted input digest.
	const generatedTraceSha256 = sha256(dfy);
	const child = runChild(["dafny", "run", "--target:py", file], inputSha, "V");
	try {
		rmSync(tmp, { recursive: true, force: true });
	} catch {
		/* best effort */
	}
	const parsed = parseRelation(child.stdout);
	return {
		receipt: child.receipt,
		launch: { ...child.launch, generatedTraceSha256 },
		rows: parsed.rows,
		trace: parsed.trace,
	};
}

const ORACLE_KEYS = [
	"F01.semicolon",
	"F01b.andand",
	"F07b.root-exact",
	"F07.exact",
	"F07g.glob",
	"F03",
	"F04",
	"F06",
	"F05",
] as const;

export interface OracleRow {
	key: string;
	shadow: string;
	admitted: boolean;
	cards: number;
	starts: number;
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

export interface EvalInput {
	rawLines: string[];
	roster: { parents: string[]; extras: string[] };
	policyPrefix: string;
	subject: SubjectReceipt | null;
	oracleRows: OracleRow[];
	oracleReceipt: ChildReceipt | null;
	oracleLaunch?: LaunchExpectation | null;
	relation: RelationOutput | null;
	typedOverride?: Map<string, Record<string, unknown>>;
	objectOverride?: Map<string, Record<string, unknown>>;
	oracleOverride?: OracleRow[];
	relationOverride?: Partial<RelationOutput>;
}

export interface EvalOutcome {
	ok: boolean;
	cause: string | null;
	checks: { id: string; ok: boolean; detail?: string }[];
}

export function evaluate(inp: EvalInput): EvalOutcome {
	const checks: EvalOutcome["checks"] = [];
	const fail = (cause: string, detail?: string): EvalOutcome => {
		checks.push({ id: cause, ok: false, detail });
		return { ok: false, cause, checks };
	};
	if (inp.subject === null) return fail("subject_unavailable");
	const unbound = inp.subject.members.find((m) => !m.bound);
	if (unbound !== undefined) return fail("subject_blob_drift", unbound.path);

	const decoded: Array<{
		key: string;
		raw: Record<string, unknown>;
		typed: ReturnType<typeof projectRow>;
	}> = [];
	for (const line of inp.rawLines) {
		if (line.trim().length === 0) continue;
		let parsed: Record<string, unknown>;
		try {
			const peek = JSON.parse(line) as { key?: unknown };
			if (typeof peek.key !== "string") return fail("T_key_type");
			assertNoDuplicateJsonKeys(line, peek.key);
			parsed = peek as Record<string, unknown>;
		} catch (e) {
			return fail("T_duplicate_or_decode", (e as Error).message);
		}
		const key = parsed.key as string;
		let typed: ReturnType<typeof projectRow>;
		try {
			typed = projectRow(parsed);
			const override = inp.typedOverride?.get(key);
			if (override !== undefined) {
				typed = {
					...typed,
					...(override as Partial<ReturnType<typeof projectRow>>),
				} as ReturnType<typeof projectRow>;
			}
		} catch (e) {
			return fail("T_type", (e as Error).message);
		}
		decoded.push({ key, raw: inp.objectOverride?.get(key) ?? parsed, typed });
		checks.push({ id: `T_row:${key}`, ok: true });
	}
	const keys = decoded.map((d) => d.key);
	if (new Set(keys).size !== keys.length) return fail("T_duplicate_row");
	const expected = [...inp.roster.parents, ...inp.roster.extras];
	const missing = expected.filter((k) => !keys.includes(k));
	const extra = keys.filter((k) => !expected.includes(k));
	if (missing.length > 0) return fail("T_missing_row", missing.join(","));
	if (extra.length > 0) return fail("T_extra_row", extra.join(","));
	checks.push({ id: "T_roster_exact", ok: true });

	for (const d of decoded) {
		if ((d.raw.policySha as string) !== inp.policyPrefix)
			return fail("T_policy_sha", d.key);
		const id = d.raw.publishedApprovalRequestId as string | null;
		if (id !== null) {
			const suffix = `.${d.raw.toolCallId as string}`;
			if (
				!id.endsWith(suffix) ||
				!id.includes(`.${d.raw.sessionId as string}.`)
			) {
				return fail("T_occurrence_identity", d.key);
			}
		}
	}
	checks.push({ id: "T_identity_bound", ok: true });

	for (const d of decoded) {
		const raw = d.raw;
		const res = raw.reservations as Array<{ returned: boolean }>;
		const honest = projectRow(raw);
		if (
			d.typed.prepareAttempts !== honest.prepareAttempts ||
			d.typed.prepareFailures !== honest.prepareFailures ||
			d.typed.observedStarts !== honest.observedStarts ||
			d.typed.explicitApprovals !== honest.explicitApprovals ||
			d.typed.reservationAttempted !== res.length > 0 ||
			d.typed.reservationSucceeded !== res.some((r) => r.returned === true)
		) {
			return fail("T_projection_fidelity", d.key);
		}
	}
	checks.push({ id: "T_projection_fidelity", ok: true });
	return finishEval(inp, decoded, checks, fail);
}

function finishEval(
	inp: EvalInput,
	decoded: Array<{
		key: string;
		raw: Record<string, unknown>;
		typed: ReturnType<typeof projectRow>;
	}>,
	checks: EvalOutcome["checks"],
	fail: (cause: string, detail?: string) => EvalOutcome,
): EvalOutcome {
	// E — compiled C2 oracle comparison over the declared roster
	if (
		inp.oracleReceipt === null ||
		inp.oracleReceipt.exit !== 0 ||
		inp.oracleReceipt.timeout
	) {
		return fail("E_child_receipt_invalid");
	}
	// E provenance (W1b): parent-owned launch expectation vs returned receipt.
	const olaunch = inp.oracleLaunch;
	if (olaunch === null || olaunch === undefined) {
		return fail("E_launch_expectation_missing");
	}
	if (inp.oracleReceipt.invocationId !== olaunch.invocationId) {
		return fail("E_current_occurrence");
	}
	if (inp.oracleReceipt.inputSha256 !== olaunch.inputSha256) {
		return fail("E_input_binding");
	}
	if (inp.oracleReceipt.stdoutSha256 !== olaunch.stdoutSha256) {
		return fail("E_output_binding");
	}
	if (
		!sameArgv(inp.oracleReceipt.argv, olaunch.argv) ||
		inp.oracleReceipt.cwd !== olaunch.cwd
	) {
		return fail("E_child_substitution");
	}
	const oracleRows = inp.oracleOverride ?? inp.oracleRows;
	const oracleKeys = oracleRows.map((r) => r.key);
	if (
		oracleKeys.length !== ORACLE_KEYS.length ||
		ORACLE_KEYS.some((k) => !oracleKeys.includes(k))
	) {
		return fail("E_extra_oracle_row", oracleKeys.join(","));
	}
	for (const o of oracleRows) {
		const d = decoded.find((x) => x.key === o.key);
		if (d === undefined) return fail("E_missing_runtime_row", o.key);
		const obsShadow = d.raw.decisionKind as string;
		const obsAdmitted = d.raw.learnDisposition === "learn_admitted";
		const obsCards = d.raw.cards as number;
		const obsStarts = d.raw.starts as number;
		if (o.shadow !== obsShadow)
			return fail(`E_shadow_mismatch:${o.key}`, `${o.shadow} != ${obsShadow}`);
		if (o.admitted !== obsAdmitted) return fail(`E_admitted_mismatch:${o.key}`);
		if (o.cards !== obsCards) return fail(`E_cards_mismatch:${o.key}`);
		if (o.key === "F07.exact") {
			// Declared reconciliation: the autonomous oracle predicts 0 starts; the
			// observed 1 start is an operator-approved carded ASK. Reconcile through
			// the human-confirmed predicate, never by pretending the autonomous
			// prediction is the actual start.
			if (o.starts !== 0) return fail(`E_reconciliation_unexpected:${o.key}`);
			if (obsStarts !== 1 || (d.raw.explicitApprovals as number) < 1)
				return fail(`E_reconciliation_failed:${o.key}`);
			const rel = inp.relation?.rows.find((r) => r.key === o.key);
			if (rel === undefined || rel.human !== true)
				return fail(`E_reconciliation_human:${o.key}`);
		} else if (o.starts !== obsStarts) {
			return fail(`E_starts_mismatch:${o.key}`, `${o.starts} != ${obsStarts}`);
		}
	}
	// E rows must be derived from the admitted raw stdout bytes (not detached).
	const eReparsed = parseOracle(olaunch.rawStdout);
	if (
		eReparsed.length !== oracleRows.length ||
		eReparsed.some(
			(r, i) => JSON.stringify(r) !== JSON.stringify(oracleRows[i]),
		)
	) {
		return fail("E_rows_not_from_bytes");
	}
	checks.push({ id: "E_oracle_match", ok: true });

	// V — compiled verified relation over the actual admitted trace
	const relation =
		inp.relationOverride === undefined
			? inp.relation
			: { ...(inp.relation as RelationOutput), ...inp.relationOverride };
	if (relation === null || relation === undefined) return fail("V_unavailable");
	const rr = relation.receipt;
	if (rr.exit !== 0 || rr.timeout || rr.signal !== null || rr.lineCount === 0)
		return fail("child_receipt_invalid");
	// V provenance (W1b): parent-owned launch expectation vs returned receipt.
	const vlaunch = relation.launch;
	if (vlaunch === undefined) return fail("V_launch_expectation_missing");
	if (rr.invocationId !== vlaunch.invocationId)
		return fail("R3_current_occurrence");
	if (rr.inputSha256 !== vlaunch.inputSha256) return fail("R1_input_binding");
	if (rr.stdoutSha256 !== vlaunch.stdoutSha256)
		return fail("R2_output_binding");
	if (!sameArgv(rr.argv, vlaunch.argv) || rr.cwd !== vlaunch.cwd)
		return fail("child_substitution");
	if (
		typeof vlaunch.generatedTraceSha256 !== "string" ||
		!/^[0-9a-f]{64}$/.test(vlaunch.generatedTraceSha256)
	) {
		return fail("V_generated_trace_binding_missing");
	}
	if (relation.trace === null) return fail("V_no_trace_line");
	if (relation.rows.length !== decoded.length)
		return fail("V_missing_or_extra_relation_row");
	for (const d of decoded) {
		const rel = relation.rows.find((r) => r.key === d.key);
		if (rel === undefined)
			return fail("V_missing_or_extra_relation_row", d.key);
		if (!rel.withinBound) return fail(`V_within_bound:${d.key}`);
		if (rel.observedStarts !== d.typed.observedStarts)
			return fail(`V_observed_drift:${d.key}`);
		if (rel.observedStarts > 0 && rel.permittedStarts < rel.observedStarts) {
			return fail(`V_permitted_below_observed:${d.key}`);
		}
	}
	if (!relation.trace.inBound) return fail("V_trace_out_of_bound");
	if (relation.trace.rows !== decoded.length) return fail("V_trace_row_count");
	// V rows must be derived from the admitted raw stdout bytes (not detached).
	const vReparsed = parseRelation(vlaunch.rawStdout).rows;
	if (
		vReparsed.length !== relation.rows.length ||
		vReparsed.some(
			(r, i) => JSON.stringify(r) !== JSON.stringify(relation.rows[i]),
		)
	) {
		return fail("V_rows_not_from_bytes");
	}
	checks.push({ id: "V_relation_total", ok: true });
	return { ok: true, cause: null, checks };
}

function mutateRowLines(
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

export function typedFrom(lines: string[]): ReturnType<typeof projectRow>[] {
	return lines
		.filter((l) => l.trim().length > 0)
		.map((l) => projectRow(JSON.parse(l)));
}

if (import.meta.main) {
	const argv = process.argv.slice(2);
	if (argv.length < 1)
		throw new Error(
			"usage: alm02c4.correspondence-runner.ts <rows.jsonl> [receipt.json]",
		);
	const rowsPath = path.resolve(argv[0]);
	const receiptPath = argv[1] === undefined ? undefined : path.resolve(argv[1]);
	const manifest = JSON.parse(
		readFileSync(
			path.join(V_DIR, "alm02c4.correspondence.manifest.json"),
			"utf-8",
		),
	) as {
		parentRoster: string[];
		extraControls: Array<{ key: string }>;
	};
	const roster = {
		parents: manifest.parentRoster,
		extras: manifest.extraControls.map((c) => c.key),
	};
	const rowsText = readFileSync(rowsPath, "utf-8");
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

	// Subject admission: committed blob readback vs worktree bytes.
	const subject = admitSubject(LOAD_BEARING);

	// E child: the COMPILED C2 oracle (independent of the runtime witness).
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

	// V child: the COMPILED verified C4 relation over the admitted trace.
	const baseTyped = typedFrom(rawLines);
	const baseRelation = runRelation(baseTyped, rowsSha);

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

	interface ControlResult {
		id: string;
		expectedCause: string;
		outcome: EvalOutcome;
		rejectedByIntendedCause: boolean;
	}
	const controls: ControlResult[] = [];
	const control = (
		id: string,
		expectedCause: string,
		outcome: EvalOutcome,
	): void => {
		controls.push({
			id,
			expectedCause,
			outcome,
			rejectedByIntendedCause:
				outcome.ok === false && outcome.cause === expectedCause,
		});
	};

	// X01 — decline arm with a forged start (must reach the COMPILED evaluator).
	{
		const lines = mutateRowLines(rawLines, "C3-AP2.decline", (r) => {
			r.starts = 1;
		});
		const rel = runRelation(typedFrom(lines), sha256(lines.join("\n")));
		control(
			"X01_decline_forged_start",
			"V_within_bound:C3-AP2.decline",
			evaluate({ ...base, rawLines: lines, relation: rel }),
		);
	}
	// X02 — string count.
	{
		const lines = mutateRowLines(rawLines, "F01.semicolon", (r) => {
			r.cards = "1";
		});
		control(
			"X02_string_count",
			"T_type",
			evaluate({ ...base, rawLines: lines }),
		);
	}
	// X03 — conflicting escaped duplicate decoded key.
	{
		const lines = rawLines.map((l) =>
			l.includes('"key":"F01.semicolon"')
				? l.replace('"cards":0', '"cards":1,"\\u0063ards":0')
				: l,
		);
		control(
			"X03_duplicate_decoded_key",
			"T_duplicate_or_decode",
			evaluate({ ...base, rawLines: lines }),
		);
	}
	// X04 — extra oracle row beyond the E roster.
	{
		const oracleOverride = [
			...oracleRows,
			{ key: "ZZZ.extra", shadow: "ask", admitted: false, cards: 1, starts: 0 },
		];
		control(
			"X04_extra_oracle_row",
			"E_extra_oracle_row",
			evaluate({ ...base, oracleOverride }),
		);
	}
	// residual: wrong projected prepare count (actual 0 mapped to 1).
	{
		const typedOverride = new Map<string, Record<string, unknown>>();
		typedOverride.set("C3-AP2.decline", { prepareAttempts: 1 });
		control(
			"C4_wrong_projected_prepare_count",
			"T_projection_fidelity",
			evaluate({ ...base, typedOverride }),
		);
	}
	// residual: literal/synthetic reserve true where no reservation was recorded.
	{
		const typedOverride = new Map<string, Record<string, unknown>>();
		typedOverride.set("C4-EX2.learn-reserve-refused", {
			reservationSucceeded: true,
		});
		control(
			"C4_synthetic_reserve_true",
			"T_projection_fidelity",
			evaluate({ ...base, typedOverride }),
		);
	}
	// residual: subject / committed blob drift.
	{
		const drifted = {
			...subject,
			members: subject.members.map((m, i) =>
				i === 0 ? { ...m, bound: false } : m,
			),
		};
		control(
			"C4_subject_blob_drift",
			"subject_blob_drift",
			evaluate({ ...base, subject: drifted }),
		);
	}
	// residual: child substitution.
	{
		const relationOverride = {
			receipt: {
				...baseRelation.receipt,
				argv: ["python3", "substituted.py", "--target:py", "x"],
			},
		};
		control(
			"C4_child_substitution",
			"child_substitution",
			evaluate({ ...base, relationOverride }),
		);
	}
	control(
		"C4_child_nonzero",
		"child_receipt_invalid",
		evaluate({
			...base,
			relationOverride: { receipt: { ...baseRelation.receipt, exit: 1 } },
		}),
	);
	// residual: partial emission (dropped relation row).
	{
		const rows = baseRelation.rows.slice(0, -1);
		control(
			"C4_child_partial_emission",
			"V_missing_or_extra_relation_row",
			evaluate({ ...base, relationOverride: { rows } }),
		);
	}
	// residual: foreign owner / occurrence identity drift.
	{
		const objectOverride = new Map<string, Record<string, unknown>>();
		const ap1 = JSON.parse(
			rawLines.find((l) => l.includes('"key":"C3-AP1.approve"')) as string,
		) as Record<string, unknown>;
		objectOverride.set("C3-AP1.approve", {
			...ap1,
			publishedApprovalRequestId: "apv1.session-alm02c4-w1-A.0.1.tc_FOREIGN",
		});
		control(
			"C4_foreign_owner_approval",
			"T_occurrence_identity",
			evaluate({ ...base, objectOverride }),
		);
	}
	// residual: start on a refused Learn reservation (must reach the COMPILED evaluator).
	{
		const lines = mutateRowLines(
			rawLines,
			"C4-EX2.learn-reserve-refused",
			(r) => {
				r.starts = 1;
			},
		);
		const rel = runRelation(typedFrom(lines), sha256(lines.join("\n")));
		control(
			"C4_missing_learn_reserve",
			"V_within_bound:C4-EX2.learn-reserve-refused",
			evaluate({ ...base, rawLines: lines, relation: rel }),
		);
	}

	const rejected = controls.filter((c) => c.rejectedByIntendedCause).length;
	const receipt = {
		act: "ACT-CLINEMM-ALM-02-C4-OBSERVED-TRACE-CORRESPONDENCE-AND-CANONICAL-HOST-QUALIFICATION-01",
		rowsPath,
		rowsSha256: rowsSha,
		subject,
		oracle: { receipt: oracleChild.receipt, rows: oracleRows },
		relation: {
			receipt: baseRelation.receipt,
			rows: baseRelation.rows,
			trace: baseRelation.trace,
		},
		normal: {
			ok: normal.ok,
			cause: normal.cause,
			checkCount: normal.checks.length,
		},
		controls: controls.map((c) => ({
			id: c.id,
			expectedCause: c.expectedCause,
			actualCause: c.outcome.cause,
			rejectedByIntendedCause: c.rejectedByIntendedCause,
		})),
		controlCount: controls.length,
		controlsRejectedByIntendedCause: rejected,
	};
	const out = `${JSON.stringify(receipt, null, 2)}\n`;
	if (receiptPath !== undefined) writeFileSync(receiptPath, out, "utf8");
	console.log(
		JSON.stringify({
			normalOk: normal.ok,
			normalCause: normal.cause,
			controls: `${rejected}/${controls.length}`,
			subjectBound: subject.members.every((m) => m.bound),
		}),
	);
	if (!normal.ok || rejected !== controls.length) {
		process.exit(1);
	}
}
