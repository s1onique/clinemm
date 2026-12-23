// ACT-CLINEMM-HAA-04-03-C7-C2 — FORMAL NEGATIVE DISCRIMINATORS (proof mutants).
//
// Each mutant applies ONE textual mutation to a DISPOSABLE COPY of the verified
// C7-C2 archive scope model (or of ONE of its included predecessor models) —
// the source models are never mutated — and requires Dafny to REJECT the
// mutated closure with a real proof failure (verifier errors > 0, no parser
// error). The pristine model is verified before and after.
//
// Families: M1 omit the task equality (X1); M2 accept an absent identity (X1);
// M3 count ALL candidates rather than eligible ones (X2); M4 attach attempts to
// a non-joined outcome (X3); M5 coerce UNKNOWN usage to known zero (X3);
// M6 treat a missing epoch as agreement (X5).
//
// Run from the repository root:
//   bun tools/formal-verification/verification/haa0403c7c2.mutants.ts
// Optional receipt dir: --out-dir .factory/acts/ACT-CLINEMM-HAA-04-03-C7-C2
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	copyFileSync,
	existsSync,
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
const FILE = "haa0403c7c2.archive-scope-qualification.dfy";
const INCLUDES = [
	"haa0403c7c1.exact-submission-scope.dfy",
	"haa0403c7.submission-lineage-authority.dfy",
	"haa0403c6c1.scope-comparability.dfy",
	"haa0403.context-economics-attribution.dfy",
];

interface ProofMutant {
	readonly id: string;
	readonly cls: string;
	readonly property: string;
	/** The file the mutation targets (defaults to the C7-C2 model). */
	readonly file?: string;
	readonly oldText: string;
	readonly newText: string;
}

const MUTANTS: readonly ProofMutant[] = [
	{
		id: "x1-omit-task-equality",
		cls: "X1",
		property: "the certified TASK equality is load-bearing for eligibility",
		oldText:
			"  IdentityEqual(incident.session, c.key.session) &&\n  IdentityEqual(incident.task, c.key.task) &&\n  IdentityEqual(row.preparationRequestId, c.key.preparationRequestId)\n}",
		newText:
			"  IdentityEqual(incident.session, c.key.session) &&\n  true &&\n  IdentityEqual(row.preparationRequestId, c.key.preparationRequestId)\n}",
	},
	{
		id: "x1-accept-absent-identity",
		cls: "X1",
		property: "an ABSENT required identity never yields a positive association",
		oldText:
			"function IdentityEqual(a: IdentityFact, b: IdentityFact): bool {\n  match a\n  case IdentityAbsent => false",
		newText:
			"function IdentityEqual(a: IdentityFact, b: IdentityFact): bool {\n  match a\n  case IdentityAbsent => true",
	},
	{
		id: "x2-count-all-candidates",
		cls: "X2",
		property: "the eligible population excludes ineligible candidates",
		oldText: "    if Eligible(incident, row, last) then rest + [last] else rest",
		newText: "    rest + [last]",
	},
	{
		id: "x3-ambiguous-attaches-attempts",
		cls: "X3",
		property: "a NON-JOINED outcome carries no attempt attribution",
		oldText:
			"  else if |eligible| == 1 then Joined(AttemptBindings(eligible[0].attempts))\n  else Ambiguous\n}",
		newText:
			"  else if |eligible| == 1 then Joined(AttemptBindings(eligible[0].attempts))\n  else Joined(AttemptBindings(eligible[0].attempts))\n}",
	},
	{
		id: "x3-unknown-usage-coerced-to-zero",
		cls: "X3",
		property: "UNKNOWN usage is never converted to a known zero",
		oldText:
			"  else [AttemptBinding(attempts[0].attemptId, attempts[0].usage)] + AttemptBindings(attempts[1..])",
		newText:
			"  else [AttemptBinding(attempts[0].attemptId, if attempts[0].usage.UsageUnknown? then UsageKnown(0) else attempts[0].usage)] + AttemptBindings(attempts[1..])",
	},
	{
		id: "x5-missing-epoch-is-agreement",
		cls: "X5",
		property: "a missing epoch fact never establishes epoch agreement",
		file: "haa0403c7c1.exact-submission-scope.dfy",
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
		timeout: 1_800_000,
	});
	return { status: p.status, out: `${p.stdout ?? ""}${p.stderr ?? ""}` };
}
function parseErrors(out: string): number {
	const matches = [...out.matchAll(/finished with (\d+) verified, (\d+) errors?/g)];
	if (matches.length === 0) return -1;
	const last = matches[matches.length - 1];
	return last ? Number(last[2]) : -1;
}
function stageCopy(mutation?: ProofMutant): string {
	if (!existsSync(tmpdir())) mkdirSync(tmpdir(), { recursive: true });
	const dir = mkdtempSync(join(tmpdir(), "haa0403c7c2-mut-"));
	const target = mutation?.file ?? FILE;
	let content = readFileSync(join(HERE, target), "utf8");
	if (mutation) {
		const occurrences = content.split(mutation.oldText).length - 1;
		if (occurrences !== 1) {
			throw new Error(
				`mutation ${mutation.id} target matched ${occurrences} times (expected 1)`,
			);
		}
		content = content.replace(mutation.oldText, mutation.newText);
	}
	copyFileSync(join(HERE, FILE), join(dir, FILE));
	writeFileSync(join(dir, target), content);
	for (const inc of INCLUDES) {
		if (inc === target) continue;
		copyFileSync(join(HERE, inc), join(dir, inc));
	}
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
rows.push(`BASELINE|before|status=${verifyBefore.status}|errors=${beforeErrors}`);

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
	receipts.push({ name: `haa0403c7c2-mutant-${m.id}.txt`, text: out });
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
		join(outDir, "haa0403c7c2-mutants-receipt.json"),
		`${JSON.stringify(
			{
				act: "ACT-CLINEMM-HAA-04-03-C7-C2",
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
	`HAA0403C7C2_MUTANTS mutants=${MUTANTS.length} failures=${failures.length}`,
);
for (const f of failures) console.log(`FAIL ${f}`);
if (failures.length > 0) process.exit(1);
