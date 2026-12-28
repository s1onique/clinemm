// ACT-CLINEMM-MPS-02-C2-HUB-IDENTITY-CONSERVATION-AND-DIRECT-EXECUTABLE-CORRESPONDENCE-01
//
// DIRECT EXECUTABLE FORMAL <-> PRODUCTION CORRESPONDENCE RUNNER.
//
// It proves NOTHING itself. It:
//   1. runs `dafny verify` on the frozen model AND on the dependent harness;
//   2. runs `dafny audit` on both and requires exit 0 AND ZERO findings
//      (mps02c2.gate.ts: a clean summary with a non-zero exit — or a zero exit
//      with findings — both FAIL);
//   3. compiles the harness (`dafny translate js --include-runtime`, never
//      --no-verify) and EXECUTES it under bun;
//   4. drives ONE fresh invocation-scoped PRODUCTION EXPORT through the real
//      receiving routes (combined child-service composition AND the hub
//      contribution snapshot proxy);
//   5. joins the compiled model rows to the ACTUAL receiving observations by
//      STRICT KEYS through mps02c2.compare.ts and compares the observed
//      outcome, bodies, offered choices and expansion cardinalities;
//   6. binds the budget rows to the ACTUAL production renderer.
//
// SCOPE: the original 64-row population is NORMALIZER/MODEL-ADMISSIBILITY, not
// full receiving dispatch; receiving behaviour is qualified by the joined
// observation panels. There is NO handwritten matching/admission re-derivation
// serving as the production comparator.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/mps02.formal-correspondence.ts
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type CandidateObservationRow,
	comparePanels,
	type ExpansionObservationRow,
	type ModelCandidateRow,
	type ModelExpansionRow,
	parseModelCandidateRow,
	parseModelExpansionRow,
} from "./mps02c2.compare.ts";
import { auditGate, exitGate, verifyGate } from "./mps02c2.gate.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const MODEL = join(HERE, "mps02.skill-invocation-mode.dfy");
const HARNESS = join(HERE, "mps02.correspondence-harness.dfy");
const GATE_MODULE = join(HERE, "mps02c2.gate.ts");
const COMPARE_MODULE = join(HERE, "mps02c2.compare.ts");
const DAFNY = process.env.DAFNY_BIN ?? "/run/current-system/sw/bin/dafny";
const BUN = process.env.BUN_BIN ?? join(process.env.HOME ?? "", ".bun/bin/bun");
const PRODUCTION = join(
	REPO,
	"sdk/packages/core/src/extensions/config/skill-invocation-mode.ts",
);
const TOOLCHAIN_DIR = join(REPO, "tools/formal-verification");
// The ACTUAL production catalogue renderer.
const TOOLS_DEFINITIONS = join(
	REPO,
	"sdk/packages/core/src/extensions/tools/definitions.ts",
);
const CORE_DIR = join(REPO, "sdk/packages/core");
const EXPORTER_TEST =
	"src/extensions/tools/__tests__/mps02c2.receiver-observations.produce.test.ts";
const WITNESS_TEST =
	"src/extensions/tools/__tests__/mps02c2-hub-identity-conservation.test.ts";

/** Declared BEFORE the exporter runs: the reversed production-only controls. */
const REVERSED_CASES = [
	"H1_disabled_exact_with_ordinary_suffix",
	"H2_ordinary_exact_with_user_only_suffix",
];
const EXPECTED_ROUTES = ["combined", "hub"];
const EXPECTED_EXECUTOR_ROUTES = ["tool", "direct"];

const sha256 = (v: string | Buffer): string =>
	createHash("sha256").update(v).digest("hex");

function run(
	cmd: string[],
	cwd: string,
	timeout = 600_000,
	env: NodeJS.ProcessEnv = process.env,
) {
	const p = spawnSync(cmd[0]!, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		timeout,
		env,
	});
	return { status: p.status, out: `${p.stdout ?? ""}${p.stderr ?? ""}` };
}

const failures: string[] = [];
const check = (ok: boolean, msg: string) => {
	if (!ok) failures.push(msg);
};

// ---- 1. verify (model AND dependent harness) -------------------------------
const verifyModel = run([DAFNY, "verify", "--cores", "1", MODEL], REPO);
const verifyModelGate = verifyGate(verifyModel);
check(verifyModelGate.ok, verifyModelGate.reasons.join("; "));
const verifiedCount = /finished with (\d+) verified, 0 errors/.exec(
	verifyModel.out,
);

const verifyHarness = run([DAFNY, "verify", "--cores", "1", HARNESS], REPO);
const verifyHarnessGate = verifyGate(verifyHarness);
check(verifyHarnessGate.ok, verifyHarnessGate.reasons.join("; "));
const harnessVerifiedCount = /finished with (\d+) verified, 0 errors/.exec(
	verifyHarness.out,
);

// ---- 2. audit (model AND dependent harness): exit 0 AND zero findings -------
const auditModel = run([DAFNY, "audit", MODEL], REPO);
const auditModelGate = auditGate(auditModel);
check(auditModelGate.ok, `model audit: ${auditModelGate.reasons.join("; ")}`);

const auditHarness = run([DAFNY, "audit", HARNESS], REPO);
const auditHarnessGate = auditGate(auditHarness);
check(
	auditHarnessGate.ok,
	`harness audit: ${auditHarnessGate.reasons.join("; ")}`,
);

// ---- 3. compile + execute the verified harness ------------------------------
const work = mkdtempSync(join(tmpdir(), "mps02corr-"));
let rows: string[] = [];
let translateExit: number | null = -99;
let executeExit: number | null = -99;
try {
	// The Dafny JS runtime imports `bignumber.js`, a dependency of the isolated
	// formal-verification toolchain. Translating inside that toolchain tree lets
	// bun resolve it without touching the repo workspace dependency graph.
	const outDir = join(TOOLCHAIN_DIR, `.tmp-mps02-corr-${process.pid}`);
	mkdirSync(outDir, { recursive: true });
	try {
		const translate = run(
			[
				DAFNY,
				"translate",
				"js",
				"--include-runtime",
				HARNESS,
				"-o",
				join(outDir, "witness"),
			],
			REPO,
		);
		translateExit = translate.status;
		const translateGate = exitGate("dafny translate", translate);
		check(translateGate.ok, translateGate.reasons.join("; "));
		const built = join(outDir, "witness.js");
		check(existsSync(built), "translated harness missing");
		if (existsSync(built)) {
			const exec = run([BUN, built], TOOLCHAIN_DIR);
			executeExit = exec.status;
			const execGate = exitGate("compiled harness execution", exec);
			check(execGate.ok, execGate.reasons.join("; "));
			rows = exec.out
				.split("\n")
				.map((l) => l.trim())
				.filter((l) => l.length > 0);
		}
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
} finally {
	rmSync(work, { recursive: true, force: true });
}

// ---- 4. split the emitted population ----------------------------------------
const c1Rows = rows.filter((l) => l.startsWith("C1|"));
const e1Rows = rows.filter((l) => l.startsWith("E1|"));
const b1Rows = rows.filter((l) => l.startsWith("B1|"));
rows = rows.filter(
	(l) => !l.startsWith("C1|") && !l.startsWith("E1|") && !l.startsWith("B1|"),
);
check(rows.length === 64, `expected 64 model rows, observed ${rows.length}`);

// ---- 5. production normalizer/model-admissibility comparison -----------------
const prod = await import(PRODUCTION);
const parseSkillInvocationMode = prod.parseSkillInvocationMode as (
	v: unknown,
) => string;
const isSkillModelAdmissible = prod.isSkillModelAdmissible as (r: {
	disabled?: boolean;
	invocationMode?: string;
}) => boolean;

type Raw = "absent" | "false" | "true" | "malformed";
const RAW_VALUE: Record<Raw, unknown> = {
	absent: undefined,
	false: false,
	true: true,
	// Any present non-boolean is malformed: production must THROW, never coerce.
	malformed: "true",
};

let compared = 0;
let mismatches = 0;
let refuseCount = 0;
let invokeCount = 0;
for (const line of rows) {
	const [
		rawName,
		enabledName,
		admittedName,
		channelName,
		originName,
		catName,
		decName,
	] = line.split("|");
	const raw = rawName as Raw;
	const enabled = enabledName === "true";
	const admitted = admittedName === "true";
	compared += 1;

	let malformed = false;
	let mode: string | undefined;
	try {
		mode = parseSkillInvocationMode(RAW_VALUE[raw]);
	} catch {
		malformed = true;
	}
	check(
		malformed === (raw === "malformed"),
		`normalization disagreement on ${line}`,
	);

	const record = { disabled: !enabled, invocationMode: mode };
	const admissible = isSkillModelAdmissible(record);

	let prodDecision: "invoke" | "refuse";
	if (malformed || !enabled) prodDecision = "refuse";
	else if (channelName === "model")
		prodDecision = admissible && admitted ? "invoke" : "refuse";
	else prodDecision = originName === "host" ? "invoke" : "refuse";

	const prodCatalog = !malformed && admissible && admitted;

	if (prodDecision !== decName || String(prodCatalog) !== catName) {
		mismatches += 1;
	}
	if (decName === "invoke") invokeCount += 1;
	else refuseCount += 1;
}

const userOnlyModelRows = rows.filter(
	(l) => l.startsWith("true|") && l.split("|")[3] === "model",
);
check(
	userOnlyModelRows.length === 8,
	`user-only model-channel population unexpected: ${userOnlyModelRows.length}`,
);
check(
	userOnlyModelRows.every(
		(l) => l.endsWith("|refuse") && l.includes("|false|"),
	),
	"a user-only record was model-invoked or catalogued",
);
const userOnlyUserHostRows = rows.filter(
	(l) => l.startsWith("true|true|") && l.includes("|user|host|"),
);
check(
	userOnlyUserHostRows.length === 2 &&
		userOnlyUserHostRows.every((l) => l.endsWith("|invoke")),
	"an enabled user-only record is not user-reachable",
);

// ---- 6. parse the compiled model rows ---------------------------------------
const modelCandidates = new Map<string, ModelCandidateRow>();
for (const line of c1Rows) {
	const parsed = parseModelCandidateRow(line);
	check(
		!modelCandidates.has(parsed.caseId),
		`duplicate model case id: ${parsed.caseId}`,
	);
	modelCandidates.set(parsed.caseId, parsed);
}
check(
	modelCandidates.size === 11,
	`expected 11 model candidate rows, observed ${modelCandidates.size}`,
);

const modelExpansion = new Map<string, ModelExpansionRow>();
for (const line of e1Rows) {
	const parsed = parseModelExpansionRow(line);
	const key = `${parsed.mode}/${parsed.kind}/${String(parsed.expand)}`;
	check(!modelExpansion.has(key), `duplicate model expansion key: ${key}`);
	modelExpansion.set(key, parsed);
}
check(
	modelExpansion.size === 8,
	`expected 8 model expansion rows, observed ${modelExpansion.size}`,
);

// ---- 7. ONE fresh invocation-scoped production export ------------------------
const runToken = `mps02c2-${process.pid}-${Date.now()}-${randomBytes(6).toString("hex")}`;
const exportFile = join(tmpdir(), `mps02c2-export-${runToken}.json`);
if (existsSync(exportFile)) rmSync(exportFile);

const exporter = run(
	[BUN, "run", "test:unit", EXPORTER_TEST],
	CORE_DIR,
	600_000,
	{
		...process.env,
		MPS02C2_EXPORT_FILE: exportFile,
		MPS02C2_RUN_TOKEN: runToken,
	},
);
const exporterGate = exitGate("production exporter (vitest)", exporter);
check(exporterGate.ok, exporterGate.reasons.join("; "));
check(
	/1 passed/.test(exporter.out) && !/\bskipped\b/.test(exporter.out),
	"production exporter did not report one passing test (fail closed)",
);

const candidateRows: CandidateObservationRow[] = [];
const expansionRows: ExpansionObservationRow[] = [];
const controlRows: Array<{
	panel: "expansion-control";
	executionId: string;
	control: string;
	input: string;
	rawText: string;
	unchanged: boolean;
}> = [];
let exportSha = "";
let tokenId: Record<string, string> = {};
const requestTokenMap: Record<string, string> = {};

check(
	existsSync(exportFile),
	"production exporter exported nothing (fail closed)",
);
if (existsSync(exportFile)) {
	const raw = readFileSync(exportFile);
	exportSha = sha256(raw);
	const payload = JSON.parse(raw.toString("utf8")) as {
		act?: string;
		runToken?: string;
		tokenId?: Record<string, string>;
		requestToken?: Record<string, string>;
		rows?: Array<{ panel?: string }>;
	};
	check(payload.act === "ACT-CLINEMM-MPS-02-C2", "export act mismatch");
	check(payload.runToken === runToken, "stale or foreign export run token");
	check(Array.isArray(payload.rows), "export rows missing");
	tokenId = payload.tokenId ?? {};
	Object.assign(requestTokenMap, payload.requestToken ?? {});
	// The declared identity mapping must be INJECTIVE and numeric-keyed.
	const tokenKeys = Object.keys(tokenId);
	const tokenValues = Object.values(tokenId);
	check(
		tokenKeys.every((key) => /^\d+$/.test(key)) &&
			new Set(tokenValues).size === tokenValues.length &&
			tokenValues.length > 0,
		"declared token->id mapping is not a valid injective mapping",
	);
	for (const row of payload.rows ?? []) {
		if (row.panel === "candidate") {
			candidateRows.push(row as unknown as CandidateObservationRow);
		} else if (row.panel === "expansion") {
			expansionRows.push(row as unknown as ExpansionObservationRow);
		} else if (row.panel === "expansion-control") {
			controlRows.push(row as unknown as (typeof controlRows)[number]);
		} else {
			check(false, `foreign export row panel: ${String(row.panel)}`);
		}
	}
}
rmSync(exportFile, { force: true });

// ---- 8. strict key-joined model <-> receiver comparison ---------------------
const comparison = comparePanels({
	runToken,
	tokenId,
	requestToken: requestTokenMap,
	modelCandidates,
	modelExpansion,
	reversedCases: REVERSED_CASES,
	expectedRoutes: EXPECTED_ROUTES,
	expectedExecutorRoutes: EXPECTED_EXECUTOR_ROUTES,
	candidateRows,
	expansionRows,
});
for (const failure of comparison.failures) failures.push(failure);

// ---- 9. expansion controls (conserved incumbent behaviour) -----------------
const controlByName = new Map(controlRows.map((row) => [row.control, row]));
check(
	controlRows.length === 2,
	`expected 2 expansion controls, observed ${controlRows.length}`,
);
for (const name of [
	"disabled_skill_command_unavailable",
	"unknown_command_unchanged",
]) {
	const row = controlByName.get(name);
	check(row !== undefined, `expansion control missing: ${name}`);
	if (row) {
		check(
			row.executionId === runToken,
			`expansion control ${name}: foreign executionId`,
		);
		check(
			row.unchanged === true,
			`expansion control ${name}: input was modified`,
		);
	}
}

// ---- 10. abstract budget rows BOUND to the ACTUAL production renderer -------
const budgetByLabel = new Map<
	string,
	{ floor: number; spend: number; rendered: number; n: number }
>();
for (const line of b1Rows) {
	const parts = line.split("|");
	const label = parts[1] ?? "";
	const read = (prefix: string): number =>
		Number(
			(parts.find((p) => p.startsWith(prefix)) ?? `${prefix}-1`).slice(
				prefix.length,
			),
		);
	budgetByLabel.set(label, {
		n: read("n="),
		floor: read("floor="),
		spend: read("spend="),
		rendered: read("rendered="),
	});
}
check(
	budgetByLabel.size === 5,
	`expected 5 budget rows, observed ${budgetByLabel.size}`,
);

const toolsModule = (await import(TOOLS_DEFINITIONS)) as {
	formatSkillsCatalogue: (
		entries: ReadonlyArray<{
			id: string;
			name: string;
			description?: string;
			disabled: boolean;
		}>,
	) => string | undefined;
};

// 20 ordinary entries: address length 38, compact description length 100.
const rosterNames = Array.from(
	{ length: 20 },
	(_, index) => `name-${String(index).padStart(2, "0")}-${"x".repeat(30)}`,
);
const rosterDescription = `${"a ".repeat(49)}b.`;
const rosterFloorRender = toolsModule.formatSkillsCatalogue(
	rosterNames.map((name) => ({
		id: name,
		name,
		description: undefined,
		disabled: false,
	})),
	1200,
);
// ACT-CLINEMM-MPS-06: the fair contract. At an explicit 1200 budget the 20-entry
// roster (floor 798, reserve 20*(3+32)=700 > 402) is SYMMETRICALLY names-only —
// no alphabetical description starvation, and the model row agrees.
const rosterRender = toolsModule.formatSkillsCatalogue(
	rosterNames.map((name) => ({
		id: name,
		name,
		description: rosterDescription,
		disabled: false,
	})),
	1200,
);
const rosterModel = budgetByLabel.get("roster20");
check(
	rosterModel?.floor === 798,
	`model roster20 floor unexpected: ${rosterModel?.floor}`,
);
check(
	rosterFloorRender?.length === rosterModel?.floor,
	`production name-only floor disagrees: ${rosterFloorRender?.length} vs model ${rosterModel?.floor}`,
);
check(
	rosterRender?.length === rosterModel?.rendered,
	`production described render disagrees: ${rosterRender?.length} vs model ${rosterModel?.rendered}`,
);
check(
	(rosterRender?.length ?? Infinity) <= 1200,
	"production catalogue exceeded 1200 chars",
);
const renderedAddresses = (rosterRender ?? "")
	.split(", ")
	.map((segment) => segment.split(" — ")[0] ?? "");
check(
	renderedAddresses.slice().sort().join("|") ===
		rosterNames.slice().sort().join("|"),
	"production catalogue lost or duplicated an addressable name",
);

// 40 entries of 40-char addresses: the name floor alone exceeds the budget.
const floodNames = Array.from(
	{ length: 40 },
	(_, index) => `floor-${String(index).padStart(2, "0")}-${"x".repeat(31)}`,
);
const floodRender = toolsModule.formatSkillsCatalogue(
	floodNames.map((name) => ({
		id: name,
		name,
		description: rosterDescription,
		disabled: false,
	})),
	1200,
);
const floodModel = budgetByLabel.get("flood40");
check(
	floodRender?.length === floodModel?.rendered,
	`production flood render disagrees: ${floodRender?.length} vs model ${floodModel?.rendered}`,
);
check(
	(floodRender?.length ?? 0) > 1200 && !(floodRender ?? "").includes(" — "),
	"the over-budget name floor did not stay names-only",
);
check(
	floodModel?.floor === 1678,
	`model flood40 floor unexpected: ${floodModel?.floor}`,
);
check(
	floodModel?.spend === 0,
	`model flood40 spend unexpected: ${floodModel?.spend}`,
);

// ---- 11. receipt -------------------------------------------------------------
const subjectHashes: Record<string, string> = {};
for (const path of [
	MODEL,
	HARNESS,
	GATE_MODULE,
	COMPARE_MODULE,
	PRODUCTION,
	TOOLS_DEFINITIONS,
	join(REPO, "sdk/packages/core/src/hub/server/hub-client-contributions.ts"),
	join(
		REPO,
		"sdk/packages/core/src/extensions/config/user-instruction-service.ts",
	),
	join(
		REPO,
		"sdk/packages/core/src/extensions/config/user-instruction-plugin.ts",
	),
	join(REPO, "sdk/packages/core/src/extensions/tools/types.ts"),
	join(CORE_DIR, EXPORTER_TEST),
	join(CORE_DIR, WITNESS_TEST),
	join(HERE, "mps02.formal-correspondence.ts"),
]) {
	if (existsSync(path)) {
		subjectHashes[path.slice(REPO.length + 1)] = sha256(readFileSync(path));
	}
}

const gitHead = run(["git", "rev-parse", "HEAD"], REPO).out.trim();
const gitStatus = run(["git", "status", "--short"], REPO)
	.out.split("\n")
	.filter((line) => line.trim().length > 0);

// The witness suite (C2 RED->GREEN) is also executed as part of the runner's
// exact-current evidence so the two panels never drift apart.
const witness = run([BUN, "run", "test:unit", WITNESS_TEST], CORE_DIR, 300_000);
const witnessGate = exitGate("C2 witness suite", witness);
for (const reason of witnessGate.reasons) failures.push(reason);
check(
	/7 passed/.test(witness.out),
	"C2 witness suite did not report 7 passing tests",
);

const receipt = {
	act: "ACT-CLINEMM-MPS-02-C2",
	role: "SUBJECT (working tree, post-repair)",
	dafnyVersion: run([DAFNY, "--version"], REPO).out.trim(),
	subject: { gitHead, gitStatus, hashes: subjectHashes },
	verify: {
		model: {
			exit: verifyModel.status,
			verifiedDeclarations: Number(verifiedCount?.[1] ?? -1),
		},
		harness: {
			exit: verifyHarness.status,
			verifiedDeclarations: Number(harnessVerifiedCount?.[1] ?? -1),
		},
	},
	audit: {
		model: {
			exit: auditModel.status,
			findings: auditModelGate.findings,
			ok: auditModelGate.ok,
		},
		harness: {
			exit: auditHarness.status,
			findings: auditHarnessGate.findings,
			ok: auditHarnessGate.ok,
		},
	},
	harnessCompile: {
		translateExit,
		executeExit,
		rows: rows.length + c1Rows.length + e1Rows.length + b1Rows.length,
	},
	normalizerPopulation: {
		scope: "NORMALIZER/MODEL-ADMISSIBILITY (not full receiving dispatch)",
		rows: rows.length,
		compared,
		invoke: invokeCount,
		refuse: refuseCount,
	},
	exporter: {
		exit: exporter.status,
		exported: exportSha.length > 0,
		runToken,
		exportSha256: exportSha,
		rows: candidateRows.length + expansionRows.length + controlRows.length,
	},
	panels: {
		candidate: {
			modelRows: modelCandidates.size,
			observedRows: candidateRows.length,
			compared: comparison.candidateCompared,
			mismatches: comparison.candidateMismatches,
			byRoute: comparison.candidateByRoute,
			byExecutorRoute: comparison.candidateByExecutorRoute,
		},
		expansion: {
			modelRows: modelExpansion.size,
			observedRows: expansionRows.length,
			compared: comparison.expansionCompared,
			mismatches: comparison.expansionMismatches,
		},
		expansionControl: { rows: controlRows.length },
		budget: { modelRows: budgetByLabel.size },
		witness: { exit: witness.status },
	},
	mismatches,
	failures,
	status: failures.length === 0 && mismatches === 0 ? "PASS" : "FAIL",
};
process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
process.exit(receipt.status === "PASS" ? 0 : 1);
