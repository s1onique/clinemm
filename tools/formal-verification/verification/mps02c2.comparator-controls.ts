// ACT-CLINEMM-MPS-02-C2-HUB-IDENTITY-CONSERVATION-AND-DIRECT-EXECUTABLE-CORRESPONDENCE-01
//
// NC-B — STRICT COMPARATOR NEGATIVE CONTROLS.
//
// It takes ONE real baseline (compiled model rows + one real production export)
// and then feeds the strict comparator FABRICATED mutated copies of that
// export. Every mutation must be rejected independently; where the mutation
// changes an observed OUTCOME the comparator must report a MISMATCH (not only
// a shape/parser rejection).
//
// This is NOT a verifier run and never substitutes for one.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/mps02c2.comparator-controls.ts
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type CandidateObservationRow,
	type CompareInput,
	comparePanels,
	type ExpansionObservationRow,
	type ModelCandidateRow,
	type ModelExpansionRow,
	parseModelCandidateRow,
	parseModelExpansionRow,
} from "./mps02c2.compare.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const HARNESS = join(HERE, "mps02.correspondence-harness.dfy");
const TOOLCHAIN_DIR = join(REPO, "tools/formal-verification");
const CORE_DIR = join(REPO, "sdk/packages/core");
const EXPORTER_TEST =
	"src/extensions/tools/__tests__/mps02c2.receiver-observations.produce.test.ts";
const DAFNY = process.env.DAFNY_BIN ?? "/run/current-system/sw/bin/dafny";
const BUN = process.env.BUN_BIN ?? join(process.env.HOME ?? "", ".bun/bin/bun");
const REVERSED_CASES = [
	"H1_disabled_exact_with_ordinary_suffix",
	"H2_ordinary_exact_with_user_only_suffix",
];

function run(cmd: string[], cwd: string, env: NodeJS.ProcessEnv = process.env) {
	const p = spawnSync(cmd[0]!, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		timeout: 600_000,
		env,
	});
	return { status: p.status, out: `${p.stdout ?? ""}${p.stderr ?? ""}` };
}

// ---- baseline: compiled model rows ------------------------------------------
const outDir = join(TOOLCHAIN_DIR, `.tmp-mps02c2-ncb-${process.pid}`);
mkdirSync(outDir, { recursive: true });
let harnessRows: string[] = [];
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
	if (translate.status !== 0) {
		process.stderr.write(`dafny translate failed: ${translate.out}\n`);
		process.exit(2);
	}
	const exec = run([BUN, join(outDir, "witness.js")], TOOLCHAIN_DIR);
	if (exec.status !== 0) {
		process.stderr.write(`compiled harness failed: ${exec.out}\n`);
		process.exit(2);
	}
	harnessRows = exec.out
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
} finally {
	rmSync(outDir, { recursive: true, force: true });
}

const modelCandidates = new Map<string, ModelCandidateRow>();
for (const line of harnessRows.filter((l) => l.startsWith("C1|"))) {
	const parsed = parseModelCandidateRow(line);
	modelCandidates.set(parsed.caseId, parsed);
}
const modelExpansion = new Map<string, ModelExpansionRow>();
for (const line of harnessRows.filter((l) => l.startsWith("E1|"))) {
	const parsed = parseModelExpansionRow(line);
	modelExpansion.set(
		`${parsed.mode}/${parsed.kind}/${String(parsed.expand)}`,
		parsed,
	);
}

// ---- baseline: ONE real production export -----------------------------------
const runToken = `mps02c2-ncb-${process.pid}-${randomBytes(4).toString("hex")}`;
const exportFile = join(tmpdir(), `mps02c2-ncb-export-${runToken}.json`);
if (existsSync(exportFile)) rmSync(exportFile);
const exporter = run([BUN, "run", "test:unit", EXPORTER_TEST], CORE_DIR, {
	...process.env,
	MPS02C2_EXPORT_FILE: exportFile,
	MPS02C2_RUN_TOKEN: runToken,
});
if (exporter.status !== 0 || !existsSync(exportFile)) {
	process.stderr.write(`production exporter failed: ${exporter.out}\n`);
	process.exit(2);
}
const payload = JSON.parse(readFileSync(exportFile, "utf8")) as {
	runToken: string;
	tokenId: Record<string, string>;
	requestToken: Record<string, string>;
	rows: Array<{ panel?: string }>;
};
rmSync(exportFile, { force: true });

const candidateRows = payload.rows.filter(
	(row) => row.panel === "candidate",
) as unknown as CandidateObservationRow[];
const expansionRows = payload.rows.filter(
	(row) => row.panel === "expansion",
) as unknown as ExpansionObservationRow[];

function baseInput(overrides: Partial<CompareInput> = {}): CompareInput {
	return {
		runToken,
		tokenId: payload.tokenId,
		requestToken: payload.requestToken,
		modelCandidates,
		modelExpansion,
		reversedCases: REVERSED_CASES,
		expectedRoutes: ["combined", "hub"],
		expectedExecutorRoutes: ["tool", "direct"],
		candidateRows: structuredClone(candidateRows),
		expansionRows: structuredClone(expansionRows),
		...overrides,
	};
}

interface Control {
	id: string;
	description: string;
	passed: boolean;
	failureCount: number;
	candidateMismatches: number;
	expansionMismatches: number;
	firstFailure: string | null;
}
const controls: Control[] = [];

function record(
	id: string,
	description: string,
	result: ReturnType<typeof comparePanels>,
	passed: boolean,
): void {
	controls.push({
		id,
		description,
		passed,
		failureCount: result.failures.length,
		candidateMismatches: result.candidateMismatches,
		expansionMismatches: result.expansionMismatches,
		firstFailure: result.failures[0] ?? null,
	});
}

// NC-B-00 — the untouched baseline PASSES (the comparator is not reject-all).
const baseline = comparePanels(baseInput());
record(
	"NC-B-00",
	"baseline: unmodified model+export comparison passes",
	baseline,
	baseline.failures.length === 0 &&
		baseline.candidateMismatches === 0 &&
		baseline.expansionMismatches === 0,
);

function findCandidate(
	rows: CandidateObservationRow[],
	predicate: (row: CandidateObservationRow) => boolean,
): CandidateObservationRow {
	const row = rows.find(predicate);
	if (!row) throw new Error("NC-B baseline is missing the expected row");
	return row;
}

// NC-B-01 — a MISSING candidate row.
{
	const input = baseInput();
	const dropped = input.candidateRows.pop();
	const result = comparePanels(input);
	record(
		"NC-B-01",
		"missing candidate row is rejected",
		result,
		result.failures.length > 0 && dropped !== undefined,
	);
}

// NC-B-02 — a DUPLICATE candidate row.
{
	const input = baseInput();
	input.candidateRows.push(structuredClone(input.candidateRows[0]!));
	const result = comparePanels(input);
	record(
		"NC-B-02",
		"duplicate candidate row is rejected",
		result,
		result.failures.length > 0,
	);
}

// NC-B-03 — a FOREIGN candidate row (undeclared case).
{
	const input = baseInput();
	const foreign = structuredClone(input.candidateRows[0]!);
	foreign.case = "foreign_undeclared_case";
	input.candidateRows.push(foreign);
	const result = comparePanels(input);
	record(
		"NC-B-03",
		"foreign candidate row is rejected",
		result,
		result.failures.length > 0,
	);
}

// NC-B-04 — a MALFORMED candidate row (unknown refusal kind / null offered).
{
	const input = baseInput();
	const row = findCandidate(
		input.candidateRows,
		(r) => r.case === "R1_mixed_ambiguity",
	);
	row.refusalKind = "totally-unknown-kind";
	(row as unknown as { offered: unknown }).offered = null;
	const result = comparePanels(input);
	record(
		"NC-B-04",
		"malformed candidate row is rejected",
		result,
		result.failures.length > 0,
	);
}

// NC-B-05 — a MIXED-RUN row (foreign executionId / subject).
{
	const input = baseInput();
	const row = findCandidate(
		input.candidateRows,
		(r) => r.case === "R1_mixed_ambiguity",
	);
	row.executionId = "mps02c2-foreign-run-token";
	const result = comparePanels(input);
	record(
		"NC-B-05",
		"mixed-run/subject row is rejected",
		result,
		result.failures.length > 0,
	);
}

// NC-B-06 — a CHANGED INPUT (declared enabled flipped).
{
	const input = baseInput();
	const row = findCandidate(
		input.candidateRows,
		(r) => r.case === "H2_ordinary_exact_with_user_only_suffix",
	);
	row.declared[0]!.enabled = false;
	const result = comparePanels(input);
	record(
		"NC-B-06",
		"changed declared input is rejected",
		result,
		result.failures.length > 0,
	);
}

// NC-B-07 — a CHANGED BODY IDENTITY on the hub receiving row (H2): the exact
// ordinary body is replaced by the restricted user-only body. This must be a
// real MISMATCH, not a parser rejection.
{
	const input = baseInput();
	const row = findCandidate(
		input.candidateRows,
		(r) =>
			r.case === "H2_ordinary_exact_with_user_only_suffix" &&
			r.route === "hub" &&
			r.executorRoute === "tool" &&
			r.order === "declared",
	);
	row.invokedBodyId = "review.private:shared";
	row.markerCounts = { shared: 0, "review.private:shared": 1 };
	const result = comparePanels(input);
	record(
		"NC-B-07",
		"changed body identity on the hub receiving row is a MISMATCH",
		result,
		result.candidateMismatches > 0 && result.failures.length > 0,
	);
}

// NC-B-08 — a CHANGED OFFERED CHOICE: the restricted candidate is offered.
{
	const input = baseInput();
	const row = findCandidate(
		input.candidateRows,
		(r) =>
			r.case === "R1_mixed_ambiguity" &&
			r.route === "hub" &&
			r.executorRoute === "tool",
	);
	row.offered = ["review.private:shared", "review.public:shared"];
	const result = comparePanels(input);
	record(
		"NC-B-08",
		"restricted offered choice is a MISMATCH",
		result,
		result.candidateMismatches > 0 && result.failures.length > 0,
	);
}

// NC-B-09 — duplicate offered choice.
{
	const input = baseInput();
	const row = findCandidate(
		input.candidateRows,
		(r) =>
			r.case === "R1_mixed_ambiguity" &&
			r.route === "hub" &&
			r.executorRoute === "tool",
	);
	row.offered = ["review.public:shared", "review.public:shared"];
	const result = comparePanels(input);
	record(
		"NC-B-09",
		"duplicate offered choice is rejected",
		result,
		result.failures.length > 0,
	);
}

// NC-B-10 — changed EXPANSION COUNT (user-only skill with expandSkillCommands
// false must expand once; fabricated to zero). Must be an expansion MISMATCH.
{
	const input = baseInput();
	const row = input.expansionRows.find(
		(r) => r.mode === "user-only" && r.kind === "skill" && r.expand === false,
	);
	if (!row) throw new Error("NC-B baseline is missing the expansion row");
	row.markerCount = 0;
	const result = comparePanels(input);
	record(
		"NC-B-10",
		"changed expansion count is an expansion MISMATCH",
		result,
		result.expansionMismatches > 0 && result.failures.length > 0,
	);
}

// NC-B-11 — changed EXPANSION DECISION (workflow falsely not expanded).
{
	const input = baseInput();
	const row = input.expansionRows.find(
		(r) => r.kind === "workflow" && r.expand === true && r.mode === "ordinary",
	);
	if (!row)
		throw new Error("NC-B baseline is missing the workflow expansion row");
	row.expanded = false;
	row.markerCount = 0;
	const result = comparePanels(input);
	record(
		"NC-B-11",
		"changed expansion decision is an expansion MISMATCH",
		result,
		result.expansionMismatches > 0 && result.failures.length > 0,
	);
}

// NC-B-12 — an EMPTY observed candidate panel.
{
	const input = baseInput();
	input.candidateRows = [];
	const result = comparePanels(input);
	record(
		"NC-B-12",
		"empty observed candidate panel is rejected",
		result,
		result.failures.length > 0,
	);
}

// NC-B-13 — an EMPTY observed expansion panel.
{
	const input = baseInput();
	input.expansionRows = [];
	const result = comparePanels(input);
	record(
		"NC-B-13",
		"empty observed expansion panel is rejected",
		result,
		result.failures.length > 0,
	);
}

// NC-B-14 — duplicate body markers (the invoked body emitted twice).
{
	const input = baseInput();
	const row = findCandidate(
		input.candidateRows,
		(r) =>
			r.case === "H2_ordinary_exact_with_user_only_suffix" &&
			r.route === "hub" &&
			r.executorRoute === "direct",
	);
	row.markerCounts = { shared: 2 };
	const result = comparePanels(input);
	record(
		"NC-B-14",
		"duplicate body markers are a candidate MISMATCH",
		result,
		result.candidateMismatches > 0 && result.failures.length > 0,
	);
}

const failed = controls.filter((control) => !control.passed);
const receipt = {
	act: "ACT-CLINEMM-MPS-02-C2",
	panel:
		"NC-B strict comparator negative controls (fabricated mutated exports)",
	runToken,
	controls,
	passed: controls.length - failed.length,
	failed: failed.length,
	status: failed.length === 0 ? "PASS" : "FAIL",
};
process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
process.exit(receipt.status === "PASS" ? 0 : 1);
