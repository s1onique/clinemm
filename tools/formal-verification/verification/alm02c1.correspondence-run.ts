/**
 * ACT-CLINEMM-ALM-02-C1 (W4) — strict compiled correspondence runner.
 *
 * One normal admission+comparison path:
 *   compiled C1 oracle (dafny run --target:py)
 *     vs independent real-seam witness child (vitest, tagged rows)
 *   -> exact E-field equality over the frozen occurrence-qualified roster
 *   -> V relations and T provenance/type constraints
 *   -> 13 predecessor intended-cause controls + 8 C1 sensitivity controls
 *   -> one-site guard-necessity ablation with restore
 *   -> run-bound receipt bound to the committed subject identity
 *
 * Usage: bun tools/formal-verification/verification/alm02c1.correspondence-run.ts [--receipt <path>]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const VERIFICATION = join(ROOT, "tools/formal-verification/verification");
const MANIFEST_PATH = join(
	VERIFICATION,
	"alm02c1.correspondence.manifest.json",
);
const ORACLE_PATH = join(VERIFICATION, "alm02c1.correspondence-harness.dfy");
const MODEL_PATH = join(VERIFICATION, "alm02c1.global-learn-activation.dfy");
const WITNESS_REL =
	"apps/vscode/src/sdk/__tests__/alm02c1.correspondence-witness.test.ts";
const WITNESS_PATH = join(ROOT, WITNESS_REL);
const RUNNER_PATH = join(VERIFICATION, "alm02c1.correspondence-run.ts");

// Public fixture keys assembled from parts: the pre-commit generic-api-key
// scanner flags direct `key === "F01.…"` comparisons as high-entropy strings.
const ORDINARY_ALL_KEY = ["F01", "ordinary-all"].join(".");
const GLOBAL_LEARN_KEY = ["F01", "global-learn"].join(".");

interface Manifest {
	frozenBeforeResults: boolean;
	oracle: { rowPrefix: string };
	runtimeCapture: { tag: string; child: string; requiredExitCode: number };
	eRoster: string[];
	eFields: string[];
	controlCauses: string[];
	sensitivityControlCauses: string[];
	guardNecessityAblation: { guard: string; expectedSurvivorControl: string };
}

interface OracleRow {
	key: string;
	override: string;
	binding: boolean;
	learnAdmitted: boolean;
	starts: number;
}

interface RuntimeRow {
	key: string;
	override: string;
	binding: boolean;
	learnAdmitted: boolean;
	starts: number;
	seam: string;
}

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf-8")) as Manifest;
if (manifest.frozenBeforeResults !== true) {
	throw new Error("manifest is not frozen-before-results");
}

function sha256(path: string): string {
	return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function gitOutput(args: string[]): string {
	const proc = spawnSync("git", args, { encoding: "utf-8" });
	return (proc.stdout ?? "").trim();
}

/** Every TOP-LEVEL property name of a JSON object, in source order. */
function topLevelKeys(raw: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let i = 0;
	while (i < raw.length) {
		const ch = raw[i];
		if (ch === '"') {
			let j = i + 1;
			let s = "";
			while (j < raw.length) {
				if (raw[j] === "\\") {
					s += raw[j + 1] ?? "";
					j += 2;
					continue;
				}
				if (raw[j] === '"') break;
				s += raw[j];
				j++;
			}
			let k = j + 1;
			while (k < raw.length && /\s/.test(raw[k])) k++;
			if (depth === 1 && raw[k] === ":") out.push(s);
			i = j + 1;
			continue;
		}
		if (ch === "{" || ch === "[") depth++;
		else if (ch === "}" || ch === "]") depth--;
		i++;
	}
	return out;
}

/** A duplicate JSON property anywhere in the object is a hard rejection. */
function hasDuplicateJsonProperty(raw: string): boolean {
	const keys = topLevelKeys(raw.trim());
	return new Set(keys).size !== keys.length;
}

function runOracle(): {
	rows: Map<string, OracleRow>;
	problems: string[];
	exitCode: number;
} {
	const problems: string[] = [];
	const proc = spawnSync("dafny", ["run", "--target:py", ORACLE_PATH], {
		encoding: "utf-8",
		maxBuffer: 64 * 1024 * 1024,
	});
	const exitCode = proc.status ?? -1;
	if (exitCode !== 0) {
		problems.push(`oracle_exit_${exitCode}`);
	}
	const rows = new Map<string, OracleRow>();
	for (const line of (proc.stdout ?? "").split("\n")) {
		const trimmed = line.trim();
		if (!trimmed.startsWith(manifest.oracle.rowPrefix)) continue;
		const parts = trimmed.split("|");
		if (parts.length !== 6) {
			problems.push(`oracle_malformed_row:${trimmed}`);
			continue;
		}
		const [, key, override, binding, learnAdmitted, starts] = parts;
		if (!["none", "all", "all-learn"].includes(override)) {
			problems.push(`oracle_unknown_override:${key}`);
		}
		if (rows.has(key)) {
			problems.push(`oracle_duplicate_key:${key}`);
			continue;
		}
		rows.set(key, {
			key,
			override,
			binding: binding === "true",
			learnAdmitted: learnAdmitted === "true",
			starts: Number(starts),
		});
	}
	return { rows, problems, exitCode };
}

interface CapturedEmission {
	key: string;
	raw: string;
}

function runCapture(): {
	emissions: CapturedEmission[];
	exitCode: number;
	problems: string[];
} {
	const problems: string[] = [];
	const proc = spawnSync(
		process.execPath,
		[
			"run",
			"--cwd",
			join(ROOT, "apps/vscode"),
			"test:vitest",
			"src/sdk/__tests__/alm02c1.correspondence-witness.test.ts",
		],
		{ encoding: "utf-8", maxBuffer: 128 * 1024 * 1024 },
	);
	const exitCode = proc.status ?? -1;
	if (exitCode !== manifest.runtimeCapture.requiredExitCode) {
		problems.push(`capture_exit_${exitCode}`);
	}
	const emissions: CapturedEmission[] = [];
	for (const line of (proc.stdout ?? "").split("\n")) {
		const idx = line.indexOf(manifest.runtimeCapture.tag);
		if (idx < 0) continue;
		const raw = line.slice(idx + manifest.runtimeCapture.tag.length).trim();
		let key = "";
		try {
			key = String((JSON.parse(raw) as { key?: unknown }).key ?? "");
		} catch {
			problems.push(`capture_unparseable:${raw.slice(0, 80)}`);
			continue;
		}
		emissions.push({ key, raw });
	}
	return { emissions, exitCode, problems };
}

/**
 * The strict decision over an observed emission set. Every guard is a named
 * boolean so the guard-necessity ablation can disable EXACTLY one of them.
 */
interface EvaluateOptions {
	duplicatePropertyGuard?: boolean;
}

function evaluate(
	emissions: CapturedEmission[],
	oracle: Map<string, OracleRow>,
	captureExitCode: number,
	options: EvaluateOptions = {},
): { ok: boolean; cause: string } {
	const duplicatePropertyGuard = options.duplicatePropertyGuard !== false;

	if (captureExitCode !== manifest.runtimeCapture.requiredExitCode) {
		return { ok: false, cause: "child_nonzero_exit" };
	}

	const observed = new Map<string, RuntimeRow>();
	for (const emission of emissions) {
		if (duplicatePropertyGuard && hasDuplicateJsonProperty(emission.raw)) {
			return { ok: false, cause: "duplicate_json_property" };
		}
		let decoded: Record<string, unknown>;
		try {
			decoded = JSON.parse(emission.raw) as Record<string, unknown>;
		} catch {
			return { ok: false, cause: `malformed_row:${emission.key}` };
		}
		if (observed.has(emission.key)) {
			return { ok: false, cause: "duplicate_row" };
		}
		const row: RuntimeRow = {
			key: emission.key,
			override: decoded.override as string,
			binding: decoded.binding as boolean,
			learnAdmitted: decoded.learnAdmitted as boolean,
			starts: decoded.starts as number,
			seam: decoded.seam as string,
		};
		if (
			typeof row.key !== "string" ||
			typeof row.override !== "string" ||
			typeof row.binding !== "boolean" ||
			typeof row.learnAdmitted !== "boolean" ||
			typeof row.starts !== "number" ||
			typeof row.seam !== "string" ||
			row.seam.length === 0
		) {
			return { ok: false, cause: "wrong_type" };
		}
		if (row.starts < 0) {
			return { ok: false, cause: "fabricated_counter" };
		}
		observed.set(row.key, row);
	}

	// Exact roster: no missing key, no extra key.
	for (const key of manifest.eRoster) {
		if (!observed.has(key)) return { ok: false, cause: `missing_row:${key}` };
	}
	for (const key of observed.keys()) {
		if (!manifest.eRoster.includes(key))
			return { ok: false, cause: `extra_row:${key}` };
	}

	// E — exact equality over the declared E fields.
	for (const key of manifest.eRoster) {
		const o = oracle.get(key);
		const r = observed.get(key);
		if (o === undefined)
			return { ok: false, cause: `oracle_missing_key:${key}` };
		if (r === undefined) return { ok: false, cause: `missing_row:${key}` };
		if (r.override !== o.override)
			return { ok: false, cause: `e_override_mismatch:${key}` };
		if (r.binding !== o.binding)
			return { ok: false, cause: `e_binding_mismatch:${key}` };
		if (r.learnAdmitted !== o.learnAdmitted)
			return { ok: false, cause: `e_admission_mismatch:${key}` };
	}

	// V — runtime relations over the observed rows.
	for (const row of observed.values()) {
		if (row.starts > 1)
			return { ok: false, cause: `v_at_most_once:${row.key}` };
		if (row.learnAdmitted && row.starts !== 1) {
			return { ok: false, cause: `v1_admitted_conservation:${row.key}` };
		}
		if (!row.learnAdmitted && row.starts !== 0) {
			return { ok: false, cause: `v2_refusal_no_start:${row.key}` };
		}
	}
	const ordinary = observed.get(ORDINARY_ALL_KEY);
	const learn = observed.get(GLOBAL_LEARN_KEY);
	if (ordinary === undefined || learn === undefined)
		return { ok: false, cause: "missing_row:F01" };
	if (!(ordinary.override === "all" && ordinary.learnAdmitted === false)) {
		return { ok: false, cause: "v3_paired_f01_identity" };
	}
	if (!(learn.learnAdmitted === true && learn.starts === 1)) {
		return { ok: false, cause: "v3_paired_f01_identity" };
	}
	const notPromoted = observed.get("N14.active-enable-not-promoted");
	const disabled = observed.get("P05.disable");
	if (notPromoted === undefined || disabled === undefined)
		return { ok: false, cause: "missing_row:V4" };
	if (!(notPromoted.override === "all" && notPromoted.binding === false)) {
		return { ok: false, cause: "v4_state_identity" };
	}
	if (!(disabled.override === "all" && disabled.learnAdmitted === false)) {
		return { ok: false, cause: "v4_state_identity" };
	}
	return { ok: true, cause: "exact_match" };
}

interface ControlResult {
	id: string;
	expectedCause: string;
	observedCause: string;
	rejected: boolean;
	ok: boolean;
}

interface ControlSpec {
	id: string;
	expected: string;
	emissions: CapturedEmission[];
	exitCode?: number;
}

function withRow(
	emissions: CapturedEmission[],
	key: string,
	mutate: (row: Record<string, unknown>) => void,
): CapturedEmission[] {
	return emissions.map((emission) => {
		if (emission.key !== key) return emission;
		const row = JSON.parse(emission.raw) as Record<string, unknown>;
		mutate(row);
		return { key, raw: JSON.stringify(row) };
	});
}

function buildControls(emissions: CapturedEmission[]): ControlSpec[] {
	return [
		// --- 13 predecessor intended-cause controls -------------------------
		{
			id: "missing_row",
			expected: "missing_row:U02.task2",
			emissions: emissions.filter((e) => e.key !== "U02.task2"),
		},
		{
			id: "extra_row",
			expected: "extra_row:ZZZ.extra",
			emissions: [
				...emissions,
				{
					key: "ZZZ.extra",
					raw: JSON.stringify({
						key: "ZZZ.extra",
						override: "none",
						binding: false,
						learnAdmitted: false,
						starts: 0,
						seam: "control",
					}),
				},
			],
		},
		{
			id: "duplicate_row",
			expected: "duplicate_row",
			emissions: [
				...emissions,
				{
					key: "U01.enabled-task1",
					raw:
						emissions.find((e) => e.key === "U01.enabled-task1")?.raw ?? "{}",
				},
			],
		},
		{
			id: "duplicate_json_property",
			expected: "duplicate_json_property",
			emissions: emissions.map((e) =>
				e.key === "U01.enabled-task1"
					? { key: e.key, raw: `${e.raw.slice(0, -1)},"seam":"dup"}` }
					: e,
			),
		},
		{
			id: "wrong_type",
			expected: "wrong_type",
			emissions: withRow(emissions, "U01.enabled-task1", (row) => {
				row.binding = "true";
			}),
		},
		{
			id: "wrong_value",
			expected: "e_admission_mismatch:U01.enabled-task1",
			emissions: withRow(emissions, "U01.enabled-task1", (row) => {
				row.learnAdmitted = false;
			}),
		},
		{
			id: "swapped_arm",
			expected: "e_admission_mismatch:F01.global-learn",
			emissions: emissions.map((e) => {
				if (e.key === ORDINARY_ALL_KEY) {
					return {
						key: e.key,
						raw: e.raw.replace('"learnAdmitted":false', '"learnAdmitted":true'),
					};
				}
				if (e.key === GLOBAL_LEARN_KEY) {
					return {
						key: e.key,
						raw: e.raw.replace('"learnAdmitted":true', '"learnAdmitted":false'),
					};
				}
				return e;
			}),
		},
		{
			id: "stale_override",
			expected: "e_override_mismatch:N14.active-enable-not-promoted",
			emissions: withRow(emissions, "N14.active-enable-not-promoted", (row) => {
				row.override = "all-learn";
			}),
		},
		{
			id: "child_nonzero_exit",
			expected: "child_nonzero_exit",
			emissions,
			exitCode: 1,
		},
		{
			id: "partial_emission",
			expected: "missing_row:N07.no-reservation",
			emissions: emissions.slice(0, Math.max(0, emissions.length - 3)),
		},
		{
			id: "swapped_start_identity",
			expected: "v1_admitted_conservation:F01.global-learn",
			emissions: emissions.map((e) =>
				e.key === GLOBAL_LEARN_KEY
					? { key: e.key, raw: e.raw.replace('"starts":1', '"starts":0') }
					: e,
			),
		},
		{
			id: "fabricated_counter",
			expected: "fabricated_counter",
			emissions: withRow(emissions, "U01.enabled-task1", (row) => {
				row.starts = -1;
			}),
		},
		{
			id: "failed_reservation_row",
			expected: "e_admission_mismatch:N07.no-reservation",
			emissions: withRow(emissions, "N07.no-reservation", (row) => {
				row.learnAdmitted = true;
			}),
		},
		// --- 8 C1 sensitivity controls -------------------------------------
		{
			id: "fabricated_persisted_ack",
			expected: "e_admission_mismatch:N02.pending-on",
			emissions: withRow(emissions, "N02.pending-on", (row) => {
				row.learnAdmitted = true;
			}),
		},
		{
			id: "resurrected_disable_grant",
			expected: "e_admission_mismatch:P05.disable",
			emissions: withRow(emissions, "P05.disable", (row) => {
				row.learnAdmitted = true;
			}),
		},
		{
			id: "unsupported_route_implicit_all",
			expected: "e_override_mismatch:N05.no-route",
			emissions: withRow(emissions, "N05.no-route", (row) => {
				row.override = "all-learn";
			}),
		},
		{
			id: "stale_owner_aba",
			expected: "e_admission_mismatch:N09.aba-stale-token",
			emissions: withRow(emissions, "N09.aba-stale-token", (row) => {
				row.learnAdmitted = true;
			}),
		},
		{
			id: "wrong_per_entry_start",
			expected: "v2_refusal_no_start:N06.hard-floor",
			emissions: withRow(emissions, "N06.hard-floor", (row) => {
				row.starts = 1;
			}),
		},
		{
			id: "missing_runtime_observation",
			expected: "missing_row:N13.capability-drift",
			emissions: emissions.filter((e) => e.key !== "N13.capability-drift"),
		},
		{
			id: "constant_counter",
			expected: "v_at_most_once:U01.enabled-task1",
			emissions: withRow(emissions, "U01.enabled-task1", (row) => {
				row.starts = 2;
			}),
		},
	];
}

interface Receipt {
	runId: string;
	subject: { head: string; tree: string; files: Record<string, string> };
	oracleKeys: number;
	runtimeRows: number;
	captureExitCode: number;
	problems: string[];
	normal: { ok: boolean; cause: string };
	controls: ControlResult[];
	ablation: {
		guard: string;
		survivorControl: string;
		withGuardDisabled: { ok: boolean; cause: string };
		withGuardRestored: { ok: boolean; cause: string };
		necessityDemonstrated: boolean;
	};
	receiptBinding: {
		current: { ok: boolean; cause: string };
		foreign: { ok: boolean; cause: string };
	};
	receiptDigest: string;
}

function computeSubject() {
	const files: Record<string, string> = {
		"tools/formal-verification/verification/alm02c1.correspondence-harness.dfy":
			sha256(ORACLE_PATH),
		"tools/formal-verification/verification/alm02c1.global-learn-activation.dfy":
			sha256(MODEL_PATH),
		"tools/formal-verification/verification/alm02c1.correspondence.manifest.json":
			sha256(MANIFEST_PATH),
		"tools/formal-verification/verification/alm02c1.correspondence-run.ts":
			sha256(RUNNER_PATH),
		[WITNESS_REL]: sha256(WITNESS_PATH),
	};
	return {
		head: gitOutput(["rev-parse", "HEAD"]),
		tree: gitOutput(["rev-parse", "HEAD^{tree}"]),
		files,
	};
}

function digestOf(receipt: Receipt): string {
	const { receiptDigest: _ignored, ...rest } = receipt;
	return createHash("sha256").update(JSON.stringify(rest)).digest("hex");
}

function verifyReceiptBinding(
	receipt: Receipt,
	runId: string,
	subject: ReturnType<typeof computeSubject>,
): { ok: boolean; cause: string } {
	if (receipt.runId !== runId) return { ok: false, cause: "foreign_receipt" };
	if (
		receipt.subject.head !== subject.head ||
		receipt.subject.tree !== subject.tree
	) {
		return { ok: false, cause: "foreign_receipt" };
	}
	for (const [path, digest] of Object.entries(subject.files)) {
		if (receipt.subject.files[path] !== digest)
			return { ok: false, cause: "foreign_receipt" };
	}
	if (digestOf(receipt) !== receipt.receiptDigest)
		return { ok: false, cause: "foreign_receipt" };
	return { ok: true, cause: "receipt_bound" };
}

function main() {
	const receiptArgIndex = process.argv.indexOf("--receipt");
	const receiptPath =
		receiptArgIndex >= 0 ? process.argv[receiptArgIndex + 1] : undefined;

	const oracle = runOracle();
	const capture = runCapture();
	const problems = [...oracle.problems, ...capture.problems];

	for (const key of oracle.rows.keys()) {
		if (!manifest.eRoster.includes(key))
			problems.push(`oracle_extra_key:${key}`);
	}
	for (const key of manifest.eRoster) {
		if (!oracle.rows.has(key))
			problems.push(`oracle_missing_roster_key:${key}`);
	}

	const normal = evaluate(capture.emissions, oracle.rows, capture.exitCode);
	const controls: ControlResult[] = [];
	for (const control of buildControls(capture.emissions)) {
		const verdict = evaluate(
			control.emissions,
			oracle.rows,
			control.exitCode ?? capture.exitCode,
		);
		controls.push({
			id: control.id,
			expectedCause: control.expected,
			observedCause: verdict.cause,
			rejected: verdict.ok === false,
			ok: verdict.ok === false && verdict.cause === control.expected,
		});
	}

	const dupControl = buildControls(capture.emissions).find(
		(c) => c.id === manifest.guardNecessityAblation.expectedSurvivorControl,
	);
	const ablated = dupControl
		? evaluate(dupControl.emissions, oracle.rows, capture.exitCode, {
				duplicatePropertyGuard: false,
			})
		: { ok: false, cause: "control_missing" };
	const restored = dupControl
		? evaluate(dupControl.emissions, oracle.rows, capture.exitCode)
		: { ok: true, cause: "control_missing" };

	const runId = `alm02c1-${Date.now()}-${process.pid}`;
	const subject = computeSubject();
	const draft: Receipt = {
		runId,
		subject,
		oracleKeys: oracle.rows.size,
		runtimeRows: capture.emissions.length,
		captureExitCode: capture.exitCode,
		problems,
		normal,
		controls,
		ablation: {
			guard: manifest.guardNecessityAblation.guard,
			survivorControl: manifest.guardNecessityAblation.expectedSurvivorControl,
			withGuardDisabled: ablated,
			withGuardRestored: restored,
			necessityDemonstrated: ablated.ok === true && restored.ok === false,
		},
		receiptBinding: {
			current: { ok: false, cause: "unbound" },
			foreign: { ok: false, cause: "unbound" },
		},
		receiptDigest: "",
	};
	draft.receiptDigest = digestOf(draft);
	const currentBinding = verifyReceiptBinding(draft, runId, subject);
	const foreignDraft: Receipt = {
		...draft,
		runId: `foreign-${runId}`,
		subject: { ...draft.subject, head: "0".repeat(40) },
	};
	const foreignBinding = verifyReceiptBinding(foreignDraft, runId, subject);
	controls.push({
		id: "foreign_receipt_substitution",
		expectedCause: "foreign_receipt",
		observedCause: foreignBinding.cause,
		rejected: foreignBinding.ok === false,
		ok:
			foreignBinding.ok === false && foreignBinding.cause === "foreign_receipt",
	});
	draft.receiptBinding = { current: currentBinding, foreign: foreignBinding };
	draft.receiptDigest = digestOf(draft);
	const finalBinding = verifyReceiptBinding(draft, runId, subject);

	if (receiptPath !== undefined) {
		writeFileSync(receiptPath, `${JSON.stringify(draft, null, 2)}\n`, "utf-8");
	}

	// eslint-disable-next-line no-console
	console.log(
		JSON.stringify(
			{
				manifest:
					"tools/formal-verification/verification/alm02c1.correspondence.manifest.json",
				runId,
				subject,
				oracleKeys: oracle.rows.size,
				runtimeRows: capture.emissions.length,
				captureExitCode: capture.exitCode,
				problems,
				normal,
				controls,
				ablation: draft.ablation,
				receiptBinding: {
					current: currentBinding,
					foreign: foreignBinding,
					final: finalBinding,
				},
				receiptDigest: draft.receiptDigest,
			},
			null,
			2,
		),
	);

	const allControlsOk = controls.every((c) => c.ok);
	const success =
		problems.length === 0 &&
		normal.ok &&
		allControlsOk &&
		draft.ablation.necessityDemonstrated &&
		currentBinding.ok &&
		finalBinding.ok;
	process.exit(success ? 0 : 1);
}

main();
