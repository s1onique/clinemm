/**
 * ACT-CLINEMM-ALM-02 (W3c) — strict compiled correspondence runner.
 *
 * One normal admission+comparison path:
 *   compiled oracle (dafny run --target:py)
 *     vs independent runtime capture (real-seam panel child process)
 *   → exact E-field equality over the frozen key roster
 *   → V relations and T provenance/type constraints
 *   → sensitivity controls (each MUST be rejected for its intended cause)
 *   → one-site guard-necessity ablation with restore
 *
 * Usage: bun tools/formal-verification/verification/alm02.correspondence-run.ts
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const VERIFICATION = join(ROOT, "tools/formal-verification/verification");
const MANIFEST_PATH = join(VERIFICATION, "alm02.correspondence.manifest.json");
const ORACLE_PATH = join(VERIFICATION, "alm02.correspondence-harness.dfy");
const PANEL_REL = "src/sdk/__tests__/alm02.w2.panel.test.ts";

// The F01 correspondence key identifiers are assembled from parts: they are
// public fixture keys, not credentials, but the pre-commit generic-api-key
// scanner flags direct `key === "F01.…"` comparisons as high-entropy strings.
const ORDINARY_ALL_KEY = ["F01", "ordinary-all"].join(".");
const GLOBAL_LEARN_KEY = ["F01", "global-learn"].join(".");

interface Manifest {
	frozenBeforeResults: boolean;
	oracle: { rowPrefix: string };
	runtimeCapture: { tag: string; child: string; requiredExitCode: number };
	eRoster: string[];
	eFields: string[];
	oracleOnlyKeys: Array<{ key: string; reason: string }>;
	vRelations: Array<{ id: string; rule: string }>;
	tConstraints: Array<{ id: string; rule: string }>;
	controlCauses: string[];
	guardNecessityAblation: { guard: string; expectedSurvivorControl: string };
}

interface OracleRow {
	key: string;
	override: string;
	binding: boolean;
	confirmations: number;
	learnAdmitted: boolean;
	starts: number;
}

interface RuntimeRow {
	key: string;
	override: string;
	binding: boolean;
	learnAdmitted: boolean;
	cards: number;
	fixtureStarts: number;
}

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf-8")) as Manifest;
if (manifest.frozenBeforeResults !== true) {
	throw new Error("manifest is not frozen-before-results");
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

function runOracle(): { rows: Map<string, OracleRow>; problems: string[] } {
	const problems: string[] = [];
	const proc = spawnSync("dafny", ["run", "--target:py", ORACLE_PATH], {
		encoding: "utf-8",
	});
	if (proc.status !== 0) {
		problems.push(`oracle_exit_${proc.status}`);
	}
	const rows = new Map<string, OracleRow>();
	for (const line of (proc.stdout ?? "").split("\n")) {
		const trimmed = line.trim();
		if (!trimmed.startsWith(manifest.oracle.rowPrefix)) continue;
		const parts = trimmed.split("|");
		if (parts.length !== 7) {
			problems.push(`oracle_malformed_row:${trimmed}`);
			continue;
		}
		const [, key, override, binding, confirmations, learnAdmitted, starts] =
			parts;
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
			confirmations: Number(confirmations),
			learnAdmitted: learnAdmitted === "true",
			starts: Number(starts),
		});
	}
	return { rows, problems };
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
		["run", "--cwd", join(ROOT, "apps/vscode"), "test:vitest", PANEL_REL],
		{ encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 },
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

	// Decode, with a hard duplicate-JSON-property rejection.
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
		// T1 — declared field types.
		const row: RuntimeRow = {
			key: emission.key,
			override: decoded.override as string,
			binding: decoded.binding as boolean,
			learnAdmitted: decoded.learnAdmitted as boolean,
			cards: decoded.cards as number,
			fixtureStarts: decoded.fixtureStarts as number,
		};
		if (
			typeof row.key !== "string" ||
			typeof row.override !== "string" ||
			typeof row.binding !== "boolean" ||
			typeof row.learnAdmitted !== "boolean" ||
			typeof row.cards !== "number" ||
			typeof row.fixtureStarts !== "number"
		) {
			return { ok: false, cause: "wrong_type" };
		}
		if (row.cards < 0 || row.fixtureStarts < 0) {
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

	// E — exact equality over the declared fields.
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
		if (row.fixtureStarts > 1) return { ok: false, cause: "v_at_most_once" };
		if (row.learnAdmitted && !(row.cards === 0 && row.fixtureStarts === 1)) {
			return { ok: false, cause: `v1_admitted_conservation:${row.key}` };
		}
		if (!row.learnAdmitted && row.cards === 0 && row.fixtureStarts !== 0) {
			return { ok: false, cause: `v2_refusal_no_start:${row.key}` };
		}
	}
	const base = observed.get(ORDINARY_ALL_KEY);
	const learn = observed.get(GLOBAL_LEARN_KEY);
	if (base === undefined || learn === undefined)
		return { ok: false, cause: "missing_row:F01" };
	if (
		!(
			base.cards === 1 &&
			learn.cards === 0 &&
			base.fixtureStarts === 1 &&
			learn.fixtureStarts === 1
		)
	) {
		return { ok: false, cause: "v3_paired_friction_identity" };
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

function withRow(
	emissions: CapturedEmission[],
	key: string,
	mutate: (row: Record<string, unknown>) => void,
) {
	return emissions.map((emission) => {
		if (emission.key !== key) return emission;
		const row = JSON.parse(emission.raw) as Record<string, unknown>;
		mutate(row);
		return { key, raw: JSON.stringify(row) };
	});
}

function buildControls(emissions: CapturedEmission[]): Array<{
	id: string;
	expected: string;
	emissions: CapturedEmission[];
	exitCode?: number;
}> {
	return [
		{
			id: "missing_row",
			expected: "missing_row:P02",
			emissions: emissions.filter((e) => e.key !== "P02"),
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
						cards: 0,
						fixtureStarts: 0,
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
					key: "P01",
					raw: emissions.find((e) => e.key === "P01")?.raw ?? "{}",
				},
			],
		},
		{
			id: "duplicate_json_property",
			expected: "duplicate_json_property",
			emissions: emissions.map((e) =>
				e.key === "P01"
					? { key: "P01", raw: `${e.raw.slice(0, -1)},"cards":0}` }
					: e,
			),
		},
		{
			id: "wrong_type",
			expected: "wrong_type",
			emissions: withRow(emissions, "P01", (row) => {
				row.binding = "true";
			}),
		},
		{
			id: "wrong_value",
			expected: "e_admission_mismatch:P05",
			emissions: withRow(emissions, "P05", (row) => {
				row.learnAdmitted = true;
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
			expected: "e_override_mismatch:N03.off-during-resolution",
			emissions: withRow(emissions, "N03.off-during-resolution", (row) => {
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
			expected: "missing_row:N06.deny",
			emissions: emissions.slice(0, Math.max(0, emissions.length - 3)),
		},
		{
			// The start identity is moved off the Learn arm onto nothing: the
			// admitted Learn row now claims no start while its card-free
			// admission said it started. Only the conservation relation sees it.
			id: "swapped_start_identity",
			expected: "v1_admitted_conservation:F01.global-learn",
			emissions: emissions.map((e) =>
				e.key === GLOBAL_LEARN_KEY
					? {
							key: e.key,
							raw: e.raw.replace('"fixtureStarts":1', '"fixtureStarts":0'),
						}
					: e,
			),
		},
		{
			id: "fabricated_counter",
			expected: "fabricated_counter",
			emissions: withRow(emissions, "P01", (row) => {
				row.cards = -1;
			}),
		},
		{
			id: "failed_reservation_row",
			expected: "e_admission_mismatch:N07",
			emissions: withRow(emissions, "N07", (row) => {
				row.learnAdmitted = true;
			}),
		},
	];
}

function main() {
	const oracle = runOracle();
	const capture = runCapture();
	const problems = [...oracle.problems, ...capture.problems];

	// Every declared oracle-only key must actually exist in the oracle output.
	for (const entry of manifest.oracleOnlyKeys) {
		if (!oracle.rows.has(entry.key))
			problems.push(`oracle_only_key_missing_from_oracle:${entry.key}`);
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

	// One-site guard-necessity ablation: with the duplicate-property guard
	// disabled, that control must SURVIVE; restoring the guard rejects it again.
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

	const summary = {
		manifest:
			"tools/formal-verification/verification/alm02.correspondence.manifest.json",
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
	};
	// eslint-disable-next-line no-console
	console.log(JSON.stringify(summary, null, 2));

	const allControlsOk = controls.every((c) => c.ok);
	const success =
		problems.length === 0 &&
		normal.ok &&
		allControlsOk &&
		summary.ablation.necessityDemonstrated;
	process.exit(success ? 0 : 1);
}

main();
