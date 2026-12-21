// ACT-CLINEMM-HAA-04-03-C7-C1 — FORMAL NEGATIVE DISCRIMINATORS (proof mutants).
//
// Each mutant applies ONE textual mutation to a DISPOSABLE COPY of the
// verified C7-C1 exact-submission-scope model — the source model is never
// mutated — and requires Dafny to REJECT the mutated model with a real proof
// failure (verifier errors > 0, and no setup/parser error counted). The
// pristine model is verified before and after.
//
// Families: C1-S2a drop the task comparison / accept an ABSENT task;
// C1-S2b compare session+preparation only / let a mismatched task advance the
// predecessor; C1-S2d treat a missing epoch as established agreement.
//
// Run from the repository root (pinned Dafny on PATH):
//   DAFNY_BIN=/run/current-system/sw/bin/dafny \
//   ~/.bun/bin/bun tools/formal-verification/verification/haa0403c7c1.mutants.ts
// Optional receipt dir: --out-dir .factory/acts/ACT-CLINEMM-HAA-04-03-C7-C1
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const DAFNY = process.env.DAFNY_BIN ?? "dafny";
const FILE = "haa0403c7c1.exact-submission-scope.dfy";
const INCLUDES = [
	"haa0403c7.submission-lineage-authority.dfy",
	"haa0403c6c1.scope-comparability.dfy",
	"haa0403.context-economics-attribution.dfy",
];

interface ProofMutant {
	readonly id: string;
	readonly cls: string;
	readonly property: string;
	readonly oldText: string;
	readonly newText: string;
}

const MUTANTS: readonly ProofMutant[] = [
	{
		id: "c1s2a-drop-task-comparison",
		cls: "C1-S2a",
		property: "a KNOWN different task can never be an eligible exact join",
		oldText:
			"  case TaskEstablished(s) =>\n    (match f.pendingTask\n     case TaskAbsent => false\n     case TaskEstablished(p) => s == p)\n}",
		newText:
			"  case TaskEstablished(s) =>\n    (match f.pendingTask\n     case TaskAbsent => false\n     case TaskEstablished(p) => true)\n}",
	},
	{
		id: "c1s2a-accept-absent-task",
		cls: "C1-S2a",
		property: "an ABSENT submission task can never become a match",
		oldText:
			"function TaskEligible(f: BindingFactsEx): bool {\n  match f.submissionTask\n  case TaskAbsent => false",
		newText:
			"function TaskEligible(f: BindingFactsEx): bool {\n  match f.submissionTask\n  case TaskAbsent => true",
	},
	{
		id: "c1s2b-compare-session-prep-only",
		cls: "C1-S2b",
		property:
			"the composed conflict fact must include the DERIVED task scope, not only the incumbent fact conflict",
		oldText:
			"function ComposedScopeConflicts(f: BindingFactsEx): bool {\n  !TaskEligible(f) || f.factConflict\n}",
		newText:
			"function ComposedScopeConflicts(f: BindingFactsEx): bool {\n  f.factConflict\n}",
	},
	{
		id: "c1s2b-mismatched-task-advances-predecessor",
		cls: "C1-S2b",
		property: "a mismatched task must not advance the submitted predecessor",
		oldText:
			"  StepSubmission(\n    ComposeBinding(f), history, identity, scope, currentRepresentation, preparationIdentity\n  )",
		newText:
			"  StepSubmission(\n    BindingFacts(f.sessionEstablished, f.preparationEstablished, f.attemptEstablished, f.pending, f.factConflict, f.duplicateAttempt, f.attemptCapacityFull, f.alreadySubmitted), history, identity, scope, currentRepresentation, preparationIdentity\n  )",
	},
	{
		id: "c1s2d-missing-epoch-is-agreement",
		cls: "C1-S2d",
		property: "a missing epoch fact never establishes epoch agreement",
		oldText:
			"function EpochEstablishedEqual(sub: EpochFact, pend: EpochFact): bool {\n  match sub\n  case EpochAbsent => false\n  case EpochObserved(x) =>\n    (match pend\n     case EpochAbsent => false\n     case EpochObserved(y) => x == y)\n}",
		newText:
			"function EpochEstablishedEqual(sub: EpochFact, pend: EpochFact): bool {\n  match sub\n  case EpochAbsent => true\n  case EpochObserved(x) =>\n    (match pend\n     case EpochAbsent => true\n     case EpochObserved(y) => x == y)\n}",
	},
];

function sha256(value: string | Buffer) {
	return createHash("sha256").update(value).digest("hex");
}
function run(cmd: string[], cwd: string) {
	const p = spawnSync(cmd[0] as string, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		timeout: 900_000,
	});
	return { status: p.status, out: `${p.stdout ?? ""}${p.stderr ?? ""}` };
}
function parseErrors(out: string): number {
	const matches = [
		...out.matchAll(/finished with (\d+) verified, (\d+) errors?/g),
	];
	if (matches.length === 0) return -1;
	const last = matches[matches.length - 1];
	return last ? Number(last[2]) : -1;
}
function stageCopy(mutation?: ProofMutant): string {
	const dir = mkdtempSync(join(tmpdir(), "haa0403c7c1-mut-"));
	let content = readFileSync(join(HERE, FILE), "utf8");
	if (mutation) {
		const occurrences = content.split(mutation.oldText).length - 1;
		if (occurrences !== 1) {
			throw new Error(
				`mutation ${mutation.id} target matched ${occurrences} times (expected 1)`,
			);
		}
		content = content.replace(mutation.oldText, mutation.newText);
	}
	writeFileSync(join(dir, FILE), content);
	for (const inc of INCLUDES) copyFileSync(join(HERE, inc), join(dir, inc));
	return dir;
}
function verifyModel(dir: string) {
	return run([DAFNY, "verify", "--verify-included-files", FILE], dir);
}

const failures: string[] = [];
const rows: string[] = [];
const receipts: Array<{ name: string; text: string }> = [];

const baseBefore = stageCopy();
const verifyBefore = verifyModel(baseBefore);
rmSync(baseBefore, { recursive: true, force: true });
const beforeErrors = parseErrors(verifyBefore.out);
if (verifyBefore.status !== 0 || beforeErrors !== 0) {
	failures.push(
		`BASELINE: pristine model not green (status=${verifyBefore.status}, errors=${beforeErrors})`,
	);
}
rows.push(
	`BASELINE|before|status=${verifyBefore.status}|errors=${beforeErrors}`,
);

for (const m of MUTANTS) {
	const dir = stageCopy(m);
	let out = "";
	let status = -1;
	try {
		const r = verifyModel(dir);
		out = r.out;
		status = r.status ?? -1;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
	const errors = parseErrors(out);
	const isParserError = /parse error|resolution error/i.test(out);
	const rejected = errors > 0 && /Error:/.test(out) && !isParserError;
	rows.push(
		`MUTANT|${m.cls}|${m.id}|status=${status}|errors=${errors}|rejected=${rejected}|${m.property}`,
	);
	if (!rejected)
		failures.push(
			`MUTANT_NOT_REJECTED: ${m.id} status=${status} errors=${errors}`,
		);
	receipts.push({ name: `haa0403c7c1-mutant-${m.id}.txt`, text: out });
}

const baseAfter = stageCopy();
const verifyAfter = verifyModel(baseAfter);
rmSync(baseAfter, { recursive: true, force: true });
const afterErrors = parseErrors(verifyAfter.out);
if (verifyAfter.status !== 0 || afterErrors !== 0) {
	failures.push(
		`BASELINE: pristine model not green after (status=${verifyAfter.status}, errors=${afterErrors})`,
	);
}
rows.push(`BASELINE|after|status=${verifyAfter.status}|errors=${afterErrors}`);

const outDirIdx = process.argv.indexOf("--out-dir");
if (outDirIdx >= 0 && outDirIdx + 1 < process.argv.length) {
	const outDir = resolve(REPO, process.argv[outDirIdx + 1] as string);
	mkdirSync(outDir, { recursive: true });
	for (const r of receipts) writeFileSync(join(outDir, r.name), r.text);
	writeFileSync(
		join(outDir, "haa0403c7c1-mutants-receipt.json"),
		`${JSON.stringify(
			{
				act: "ACT-CLINEMM-HAA-04-03-C7-C1",
				model_sha256: sha256(readFileSync(join(HERE, FILE))),
				failures,
				rows,
			},
			null,
			2,
		)}\n`,
	);
}
for (const r of rows) console.log(r);
console.log(
	`HAA0403C7C1_MUTANTS mutants=${MUTANTS.length} failures=${failures.length}`,
);
for (const f of failures) console.log(`FAIL ${f}`);
if (failures.length > 0) process.exit(1);
