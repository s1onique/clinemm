// ACT-CLINEMM-HAA-04-03-C7 — FORMAL NEGATIVE DISCRIMINATORS (proof mutants).
//
// Each mutant applies ONE textual mutation to a DISPOSABLE COPY of the
// verified C7 submission-lineage model — the source model is never mutated —
// and requires Dafny to REJECT the mutated model with a real proof failure
// (verifier errors > 0). The pristine model is verified before and after.
//
// Families: S1 certify-before-admission / preparation / completion; S2
// conflicting/foreign identity joins; S3 missing-representation-equal /
// unequal-digest-append / history-gap-first / preparation-advances; S4
// observer-dependent admission.
//
// Run from the repository root (pinned Dafny on PATH):
//   DAFNY_BIN=/run/current-system/sw/bin/dafny \
//   ~/.bun/bin/bun tools/formal-verification/verification/haa0403c7.mutants.ts
// Optional receipt dir: --out-dir .factory/acts/ACT-CLINEMM-HAA-04-03-C7
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const DAFNY = process.env.DAFNY_BIN ?? "dafny";
const FILE = "haa0403c7.submission-lineage-authority.dfy";
const INCLUDES = ["haa0403c6c1.scope-comparability.dfy", "haa0403.context-economics-attribution.dfy"];

interface ProofMutant {
	readonly id: string;
	readonly cls: string;
	readonly property: string;
	readonly oldText: string;
	readonly newText: string;
}

const BIND_OLD =
	"  b.pending == PendingFound && !b.scopeConflicts && !b.duplicateAttempt &&\n  !b.attemptCapacityFull && !b.alreadySubmitted";

function bindMutant(replaced: string): { oldText: string; newText: string } {
	return { oldText: BIND_OLD, newText: replaced };
}

const MUTANTS: readonly ProofMutant[] = [
	{
		id: "s1-certify-denied-before-admission",
		cls: "S1",
		property: "a DENIED physical attempt (admission denial) can never certify a submission",
		oldText: "  case AdmissionDenied => false",
		newText: "  case AdmissionDenied => true",
	},
	{
		id: "s1-certify-preparation",
		cls: "S1",
		property: "an EVALUATED PREPARATION is not a submitted request",
		oldText: "  case PreparationObserved => false",
		newText: "  case PreparationObserved => true",
	},
	{
		id: "s1-certify-unadmitted-invocation",
		cls: "S1",
		property: "only an ADMITTED invocation certifies a submission",
		oldText: "  case AdapterInvoked(admitted) => admitted",
		newText: "  case AdapterInvoked(admitted) => true",
	},
	{
		id: "s1-certify-completion",
		cls: "S1",
		property: "a COMPLETION/usage observation can never create a submission",
		oldText: "  case CompletionReported => false",
		newText: "  case CompletionReported => true",
	},
	{
		id: "s2-conflicting-scope-joins",
		cls: "S2",
		property: "a CONFLICTING submission fact can never create a join",
		...bindMutant("  b.pending == PendingFound && !b.duplicateAttempt &&\n  !b.attemptCapacityFull && !b.alreadySubmitted"),
	},
	{
		id: "s2-foreign-preparation-joins",
		cls: "S2",
		property: "a FOREIGN (non-pending) preparation identity can never create a join",
		...bindMutant("  !b.scopeConflicts && !b.duplicateAttempt &&\n  !b.attemptCapacityFull && !b.alreadySubmitted"),
	},
	{
		id: "s2-replay-advances-twice",
		cls: "S2",
		property: "a replay of an already submitted preparation does not advance the lineage twice",
		...bindMutant(
			"  b.pending == PendingFound && !b.scopeConflicts && !b.duplicateAttempt &&\n  !b.attemptCapacityFull",
		),
	},
	{
		id: "s3-missing-representation-equal",
		cls: "S3",
		property: "absent/incomplete representation evidence is UNKNOWN, never equal",
		oldText: "     case _ => RUnknown)\n  case _ => RUnknown\n}",
		newText: "     case _ => REqual)\n  case _ => RUnknown\n}",
	},
	{
		id: "s3-unequal-digest-asserted-append",
		cls: "S3",
		property: "an unequal whole fingerprint is never asserted as append/replaced",
		oldText: "  case RDiffers => SUnknown",
		newText: "  case RDiffers => SAppend",
	},
	{
		id: "s3-history-gap-claimed-first",
		cls: "S3",
		property: "a LOST predecessor (known history gap) is never reported as first observation",
		oldText: "  case HistoryLost => PredecessorUnknown",
		newText: "  case HistoryLost => PredecessorNone",
	},
	{
		id: "s3-preparation-advances-predecessor",
		cls: "S3",
		property: "ONLY a binding eligible submission advances the submitted predecessor",
		oldText: "  if BindsNewSubmission(b) then",
		newText: "  if true then",
	},
	{
		id: "s4-observer-changes-admission",
		cls: "S4",
		property: "the physical admission decision is independent of any observer state",
		oldText: "function AdmitPhysical(attemptsUsed: nat, ceiling: nat): bool {\n  attemptsUsed < ceiling\n}",
		newText: "function AdmitPhysical(attemptsUsed: nat, ceiling: nat): bool {\n  attemptsUsed <= ceiling\n}",
	},
];

function sha256(value: string | Buffer) {
	return createHash("sha256").update(value).digest("hex");
}
function run(cmd: string[], cwd: string) {
	const p = spawnSync(cmd[0] as string, cmd.slice(1), { cwd, encoding: "utf8", timeout: 900_000 });
	return { status: p.status, out: `${p.stdout ?? ""}${p.stderr ?? ""}` };
}
function parseErrors(out: string): number {
	const matches = [...out.matchAll(/finished with (\d+) verified, (\d+) errors?/g)];
	if (matches.length === 0) return -1;
	const last = matches[matches.length - 1];
	return last ? Number(last[2]) : -1;
}
function stageCopy(mutation?: ProofMutant): string {
	const dir = mkdtempSync(join(tmpdir(), "haa0403c7-mut-"));
	let content = readFileSync(join(HERE, FILE), "utf8");
	if (mutation) {
		const occurrences = content.split(mutation.oldText).length - 1;
		if (occurrences !== 1) {
			throw new Error(`mutation ${mutation.id} target matched ${occurrences} times (expected 1)`);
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
	failures.push(`BASELINE: pristine model not green (status=${verifyBefore.status}, errors=${beforeErrors})`);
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
	const rejected = errors > 0 && /Error:/.test(out);
	rows.push(`MUTANT|${m.cls}|${m.id}|status=${status}|errors=${errors}|rejected=${rejected}|${m.property}`);
	if (!rejected) failures.push(`MUTANT_NOT_REJECTED: ${m.id} status=${status} errors=${errors}`);
	receipts.push({ name: `haa0403c7-mutant-${m.id}.txt`, text: out });
}

const baseAfter = stageCopy();
const verifyAfter = verifyModel(baseAfter);
rmSync(baseAfter, { recursive: true, force: true });
const afterErrors = parseErrors(verifyAfter.out);
if (verifyAfter.status !== 0 || afterErrors !== 0) {
	failures.push(`BASELINE: pristine model not green after (status=${verifyAfter.status}, errors=${afterErrors})`);
}
rows.push(`BASELINE|after|status=${verifyAfter.status}|errors=${afterErrors}`);

const outDirIdx = process.argv.indexOf("--out-dir");
if (outDirIdx >= 0 && outDirIdx + 1 < process.argv.length) {
	const outDir = resolve(REPO, process.argv[outDirIdx + 1] as string);
	mkdirSync(outDir, { recursive: true });
	for (const r of receipts) writeFileSync(join(outDir, r.name), r.text);
	writeFileSync(
		join(outDir, "haa0403c7-mutants-receipt.json"),
		`${JSON.stringify(
			{
				act: "ACT-CLINEMM-HAA-04-03-C7",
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
console.log(`HAA0403C7_MUTANTS mutants=${MUTANTS.length} failures=${failures.length}`);
for (const f of failures) console.log(`FAIL ${f}`);
if (failures.length > 0) process.exit(1);