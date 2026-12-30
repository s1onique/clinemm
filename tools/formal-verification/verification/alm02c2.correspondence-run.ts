/**
 * ACT-CLINEMM-ALM-02-C2 (W4b) — strict compiled correspondence runner.
 *
 * One normal admission + comparison path:
 *   compiled C2 oracle (dafny run --target:py)
 *     vs independent real-seam W3 witness child (vitest, tagged rows)
 *   -> exact E-field equality over the frozen occurrence-qualified roster
 *   -> V relations and T provenance/type constraints
 *   -> intended-cause sensitivity controls
 *   -> one-site guard-necessity ablation with restore
 *   -> run-bound receipt bound to the working-tree subject identity
 *
 * Usage: bun tools/formal-verification/verification/alm02c2.correspondence-run.ts [--receipt <path>]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const VERIFICATION = join(ROOT, "tools/formal-verification/verification");
const MANIFEST_PATH = join(
	VERIFICATION,
	"alm02c2.correspondence.manifest.json",
);
const ORACLE_PATH = join(VERIFICATION, "alm02c2.correspondence-harness.dfy");
const MODEL_PATH = join(VERIFICATION, "alm02c2.cwd-noop-composition.dfy");
const WITNESS_REL =
	"apps/vscode/src/sdk/__tests__/alm02c2.w3.paired-panel.test.ts";
const WITNESS_PATH = join(ROOT, WITNESS_REL);
const RUNNER_PATH = join(VERIFICATION, "alm02c2.correspondence-run.ts");

interface Manifest {
	frozenBeforeResults: boolean;
	oracle: { rowPrefix: string; command: string; file: string };
	runtimeCapture: { tag: string; child: string; requiredExitCode: number };
	eFields: string[];
	eRoster: string[];
	runtimeOnlyKeys: string[];
	protectedKeys: string[];
	avoidableZeroCardKeys: string[];
	tFields: string[];
	controlCauses: string[];
	guardNecessityAblation: { guard: string; expectedSurvivorControl: string };
}

interface OracleRow {
	key: string;
	shadow: string;
	admitted: boolean;
	cards: number;
	starts: number;
}

interface RuntimeRow {
	key: string;
	shadow: string;
	admitted: boolean;
	cards: number;
	starts: number;
	delivered: boolean;
	policySha: string;
	raw: string;
	[key: string]: unknown;
}

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf-8")) as Manifest;
if (manifest.frozenBeforeResults !== true) {
	throw new Error("manifest is not frozen-before-results");
}

function sha256(path: string): string {
	return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function digestText(text: string): string {
	return createHash("sha256").update(text).digest("hex");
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
			while (k < raw.length && /\s/.test(raw[k] ?? "")) k++;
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

function hasDuplicateJsonProperty(raw: string): boolean {
	const keys = topLevelKeys(raw.trim());
	return new Set(keys).size !== keys.length;
}

interface ChildIdentity {
	executable: string;
	argv: string[];
	exitCode: number;
	signal: string | null;
	timedOut: boolean;
	emissionCount: number;
}

function runOracle(): {
	rows: Map<string, OracleRow>;
	problems: string[];
	exitCode: number;
	child: ChildIdentity;
} {
	const problems: string[] = [];
	const argv = ["run", "--target:py", ORACLE_PATH];
	const proc = spawnSync("dafny", argv, {
		encoding: "utf-8",
		maxBuffer: 64 * 1024 * 1024,
	});
	const exitCode = proc.status ?? -1;
	if (exitCode !== 0) problems.push(`oracle_exit_${exitCode}`);
	const rows = new Map<string, OracleRow>();
	for (const line of (proc.stdout ?? "").split("\n")) {
		const trimmed = line.trim();
		if (!trimmed.startsWith(manifest.oracle.rowPrefix)) continue;
		const parts = trimmed.split("|");
		if (parts.length !== 6) {
			problems.push(`oracle_malformed_row:${trimmed}`);
			continue;
		}
		const [, key, shadow, admitted, cards, starts] = parts;
		if (rows.has(key)) {
			problems.push(`oracle_duplicate_key:${key}`);
			continue;
		}
		if (!["allow", "ask", "deny"].includes(shadow)) {
			problems.push(`oracle_unknown_shadow:${key}`);
		}
		rows.set(key, {
			key,
			shadow,
			admitted: admitted === "true",
			cards: Number(cards),
			starts: Number(starts),
		});
	}
	return {
		rows,
		problems,
		exitCode,
		child: {
			executable: "dafny",
			argv,
			exitCode,
			signal: proc.signal ?? null,
			timedOut: Boolean(proc.error),
			emissionCount: rows.size,
		},
	};
}

interface CapturedEmission {
	key: string;
	raw: string;
}

function runCapture(): {
	emissions: CapturedEmission[];
	exitCode: number;
	problems: string[];
	child: ChildIdentity;
} {
	const problems: string[] = [];
	// vitest is invoked with --cwd apps/vscode, so the test filter must be
	// relative to apps/vscode (a repo-relative filter matches unrelated suites).
	const vitestArg = manifest.runtimeCapture.child.replace(
		/^apps\/vscode\//,
		"",
	);
	const argv = [
		"run",
		"--cwd",
		join(ROOT, "apps/vscode"),
		"test:vitest",
		vitestArg,
	];
	const proc = spawnSync(process.execPath, argv, {
		encoding: "utf-8",
		maxBuffer: 128 * 1024 * 1024,
	});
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
	return {
		emissions,
		exitCode,
		problems,
		child: {
			executable: process.execPath,
			argv,
			exitCode,
			signal: proc.signal ?? null,
			timedOut: Boolean(proc.error),
			emissionCount: emissions.length,
		},
	};
}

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
		for (const field of manifest.tFields) {
			if (!(field in decoded)) {
				return { ok: false, cause: `missing_field:${field}:${emission.key}` };
			}
		}
		const row = decoded as unknown as RuntimeRow;
		if (
			typeof row.key !== "string" ||
			typeof row.cards !== "number" ||
			typeof row.starts !== "number" ||
			typeof row.delivered !== "boolean" ||
			typeof row.policySha !== "string" ||
			row.policySha.length === 0 ||
			typeof row.decisionKind !== "string"
		) {
			return { ok: false, cause: "wrong_type" };
		}
		if (row.cards < 0 || row.starts < 0 || row.cards > 1 || row.starts > 1) {
			return { ok: false, cause: "fabricated_counter" };
		}
		observed.set(row.key, { ...row, raw: emission.raw });
	}

	for (const key of [...manifest.eRoster, ...manifest.runtimeOnlyKeys]) {
		if (!observed.has(key)) return { ok: false, cause: `missing_row:${key}` };
	}
	const declared = [...manifest.eRoster, ...manifest.runtimeOnlyKeys];
	for (const key of observed.keys()) {
		if (!declared.includes(key))
			return { ok: false, cause: `extra_row:${key}` };
	}

	for (const key of manifest.eRoster) {
		const o = oracle.get(key);
		const r = observed.get(key);
		if (o === undefined)
			return { ok: false, cause: `oracle_missing_key:${key}` };
		if (r === undefined) return { ok: false, cause: `missing_row:${key}` };
		const admitted = r.learnDisposition === "learn_admitted";
		if (r.decisionKind !== o.shadow)
			return { ok: false, cause: `e_shadow_mismatch:${key}` };
		if (admitted !== o.admitted)
			return { ok: false, cause: `e_admitted_mismatch:${key}` };
		if (r.cards !== o.cards)
			return { ok: false, cause: `e_cards_mismatch:${key}` };
		if (r.starts !== o.starts)
			return { ok: false, cause: `e_starts_mismatch:${key}` };
	}

	for (const row of observed.values()) {
		const admitted = row.learnDisposition === "learn_admitted";
		if (admitted && row.cards !== 0)
			return { ok: false, cause: `v1_admitted_no_card:${row.key}` };
		if (row.cards === 0 && !admitted && row.decisionKind !== "allow") {
			return {
				ok: false,
				cause: `v2_card_requires_admission_or_allow:${row.key}`,
			};
		}
		if (row.cards === 1 && admitted)
			return { ok: false, cause: `v3_refusal_admitted:${row.key}` };
		// A carded refusal may start ONLY as many times as the operator actually
		// approved; an autonomous start behind a published card is a violation.
		const operatorActions = Number(row.operatorActions ?? 0);
		if (row.cards === 1 && row.starts > operatorActions) {
			return { ok: false, cause: `v4_refusal_starts:${row.key}` };
		}
	}
	for (const key of manifest.protectedKeys) {
		const row = observed.get(key);
		if (row === undefined) return { ok: false, cause: `missing_row:${key}` };
		if (row.cards !== 1 || row.starts !== 0 || row.decisionKind !== "ask") {
			return { ok: false, cause: `v5_protected_conserved:${key}` };
		}
	}
	for (const key of manifest.avoidableZeroCardKeys) {
		const row = observed.get(key);
		if (row === undefined) return { ok: false, cause: `missing_row:${key}` };
		if (row.cards !== 0 || row.starts !== 1 || row.delivered !== true) {
			return { ok: false, cause: `v6_avoidable_repaired:${key}` };
		}
	}
	return { ok: true, cause: "exact_match" };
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

/** Duplicate one EXISTING property with its SAME value (JSON-valid, same decode). */
function duplicateProperty(
	emissions: CapturedEmission[],
	key: string,
): CapturedEmission[] {
	return emissions.map((emission) => {
		if (emission.key !== key) return emission;
		const row = JSON.parse(emission.raw) as Record<string, unknown>;
		return {
			key: emission.key,
			raw: `${emission.raw.slice(0, -1)},"delivered":${JSON.stringify(row.delivered)}}`,
		};
	});
}

function buildControls(emissions: CapturedEmission[]): ControlSpec[] {
	const first = emissions[0];
	return [
		{
			id: "child_nonzero_exit",
			expected: "child_nonzero_exit",
			emissions,
			exitCode: 1,
		},
		{
			id: "duplicate_json_property",
			expected: "duplicate_json_property",
			emissions: duplicateProperty(emissions, "F03"),
		},
		{
			id: "duplicate_row",
			expected: "duplicate_row",
			emissions: [...emissions, { key: first.key, raw: first.raw }],
		},
		{
			id: "missing_row",
			expected: "missing_row:F01.semicolon",
			emissions: emissions.filter((e) => e.key !== "F01.semicolon"),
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
						cards: 0,
						operatorActions: 0,
						modelRequests: 2,
						admissions: 1,
						prepares: 1,
						startCalls: 1,
						starts: 1,
						delivered: true,
						mandatorySeatbeltExecution: false,
						decisionKind: "allow",
						decisionSource: "control",
						refusalClasses: null,
						learnDisposition: null,
						learnReason: null,
						learnRecords: 0,
						policySha: "control",
					}),
				},
			],
		},
		{
			id: "wrong_type",
			expected: "wrong_type",
			emissions: withRow(emissions, "F03", (row) => {
				row.cards = "0";
			}),
		},
		{
			id: "missing_field",
			expected: "missing_field:delivered:F03",
			emissions: withRow(emissions, "F03", (row) => {
				delete row.delivered;
			}),
		},
		{
			id: "wrong_admitted",
			expected: "e_admitted_mismatch:F07b.root-exact",
			emissions: withRow(emissions, "F07b.root-exact", (row) => {
				row.learnDisposition = null;
			}),
		},
		{
			id: "false_card_counter",
			expected: "e_cards_mismatch:F07g.glob",
			emissions: withRow(emissions, "F07g.glob", (row) => {
				row.cards = 0;
			}),
		},
		{
			id: "false_start_counter",
			expected: "e_starts_mismatch:F03",
			emissions: withRow(emissions, "F03", (row) => {
				row.starts = 1;
			}),
		},
	];
}

function argvReceiptPath(): string {
	const idx = process.argv.indexOf("--receipt");
	return idx >= 0 && process.argv[idx + 1] !== undefined
		? (process.argv[idx + 1] as string)
		: join(
				ROOT,
				".factory/evidence/ACT-CLINEMM-ALM-02-C2-LIVE-DOGFOOD-APPROVAL-FRICTION-RECOVERY-AND-EXECUTABLE-QUALIFICATION-01/w4/correspondence-receipt.json",
			);
}

function main(): void {
	const receiptPath = argvReceiptPath();
	const problems: string[] = [];

	const oracle = runOracle();
	problems.push(...oracle.problems);
	const capture = runCapture();
	problems.push(...capture.problems);

	const normal = evaluate(capture.emissions, oracle.rows, capture.exitCode);

	const controls = buildControls(capture.emissions).map((spec) => {
		const res = evaluate(
			spec.emissions,
			oracle.rows,
			spec.exitCode ?? capture.exitCode,
		);
		return {
			id: spec.id,
			expectedCause: spec.expected,
			observedCause: res.cause,
			rejected: !res.ok,
			ok: !res.ok && res.cause === spec.expected,
		};
	});

	// Guard-necessity ablation: disable EXACTLY the duplicate-property guard and
	// confirm the predeclared violating case SURVIVES; then restore and reject.
	const dupSpec = buildControls(capture.emissions).find(
		(s) => s.id === manifest.guardNecessityAblation.expectedSurvivorControl,
	);
	if (dupSpec === undefined) problems.push("ablation_case_missing");
	const ablated =
		dupSpec === undefined
			? { ok: false, cause: "missing" }
			: evaluate(dupSpec.emissions, oracle.rows, capture.exitCode, {
					duplicatePropertyGuard: false,
				});
	const restored =
		dupSpec === undefined
			? { ok: true, cause: "missing" }
			: evaluate(dupSpec.emissions, oracle.rows, capture.exitCode, {});
	const ablation = {
		guard: manifest.guardNecessityAblation.guard,
		caseId: manifest.guardNecessityAblation.expectedSurvivorControl,
		ablatedSurvived: ablated.ok === true,
		ablatedCause: ablated.cause,
		restoredRejected:
			restored.ok === false && restored.cause === dupSpec?.expected,
		restoredCause: restored.cause,
	};

	const subjectFiles: Record<string, { sha256: string; gitBlob: string }> = {};
	const boundInputs: Record<string, string> = {
		oracle: ORACLE_PATH,
		model: MODEL_PATH,
		manifest: MANIFEST_PATH,
		runner: RUNNER_PATH,
		witness: WITNESS_PATH,
		structuredCommandRisk: join(
			ROOT,
			"sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts",
		),
		pathAuthorityEvidenceBuilder: join(
			ROOT,
			"sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts",
		),
	};
	for (const [name, path] of Object.entries(boundInputs)) {
		subjectFiles[name] = {
			sha256: sha256(path),
			gitBlob: gitOutput(["hash-object", path]),
		};
	}

	const declaredKeys = [...manifest.eRoster, ...manifest.runtimeOnlyKeys];
	const applicability = declaredKeys.map((key) => ({
		key,
		eApplicable: manifest.eRoster.includes(key),
		eFields: manifest.eRoster.includes(key)
			? ["shadow", "admitted", "cards", "starts"]
			: [],
		tFields: manifest.tFields,
	}));
	const denominators = {
		declaredRows: declaredKeys.length,
		eRosterKeys: manifest.eRoster.length,
		runtimeOnlyKeys: manifest.runtimeOnlyKeys.length,
		capturedRows: capture.emissions.length,
		oracleRows: oracle.rows.size,
		eFieldComparisons: manifest.eRoster.length * 4,
		tFieldValidations: capture.emissions.length * manifest.tFields.length,
		controlsDeclared: controls.length,
		controlsIntendedCause: controls.filter((c) => c.ok).length,
		ablationCases: 1,
	};
	const outputDigests = {
		oracleRows: digestText(
			[...oracle.rows.values()]
				.map((r) => `${r.key}|${r.shadow}|${r.admitted}|${r.cards}|${r.starts}`)
				.sort()
				.join("\n"),
		),
		emissions: digestText(
			capture.emissions
				.map((e) => `${e.key}\t${e.raw}`)
				.sort()
				.join("\n"),
		),
	};

	const allControlsOk = controls.every((c) => c.ok);
	const ok =
		normal.ok &&
		allControlsOk &&
		ablation.ablatedSurvived &&
		ablation.restoredRejected &&
		denominators.capturedRows === denominators.declaredRows &&
		oracle.rows.size >= manifest.eRoster.length &&
		problems.length === 0;

	const receipt = {
		act: manifest.act,
		runId: `alm02c2-${Date.now()}-${process.pid}`,
		subject: {
			head: gitOutput(["rev-parse", "HEAD"]),
			tree: gitOutput(["rev-parse", "HEAD^{tree}"]),
			worktreeStatusPorcelain: gitOutput(["status", "--porcelain"]),
			files: subjectFiles,
		},
		children: {
			comparator: { executable: process.execPath, argv: process.argv.slice(1) },
			oracle: oracle.child,
			capture: capture.child,
		},
		denominators,
		applicability,
		outputDigests,
		problems,
		normal,
		controls,
		ablation,
		ok,
	};
	writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
	process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
	process.exit(ok ? 0 : 1);
}

main();
