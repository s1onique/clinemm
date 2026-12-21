// ACT-CLINEMM-HAA-04-03-C6-C1 — FORMAL NEGATIVE DISCRIMINATORS (proof mutants).
//
// Each mutant applies ONE textual mutation to a DISPOSABLE COPY of the verified
// C6-C1 scope-comparability model — the source model is never mutated — and
// requires Dafny to REJECT the mutated model with a real proof failure
// (verifier errors > 0). The pristine model is verified before and after.
//
// Required negative discriminator classes (W1):
//   (a) union-of-present-keys / absent-both skipped
//   (b) drop one required roster dimension
//   (c) classify one-sided missing as compatible
//   (d) ignore known mismatch / prioritize missing over changed
//   (e) omit taskId known mismatch under the invariant exception
//   (f) unknown scope passed into a positive E3 comparable branch
//
// Run from the repository root (pinned Dafny on PATH):
//   bun tools/formal-verification/verification/haa0403c6c1.mutants.ts
// Optional receipt dir:
//   --out-dir .factory/acts/ACT-CLINEMM-HAA-04-03-C6-C1
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const DAFNY = process.env.DAFNY_BIN ?? "dafny";
const FILE = "haa0403c6c1.scope-comparability.dfy";
const PARENT = "haa0403.context-economics-attribution.dfy";
const ABSENCE_BRANCH = "    else\n      Scan(left, right, dims[1..], established, true)";

interface ProofMutant {
	readonly id: string;
	readonly cls: string;
	readonly property: string;
	readonly oldText: string;
	readonly newText: string;
}

const MUTANTS: readonly ProofMutant[] = [
	{
		id: "a1-absent-both-skipped",
		cls: "(a)",
		property: "union-of-present-keys: a dimension absent on BOTH sides still makes comparability unknown",
		oldText: ABSENCE_BRANCH,
		newText: "    else\n      Scan(left, right, dims[1..], established, l.FactKnown? || r.FactKnown?)",
	},
	{
		id: "b1-drop-required-dimension",
		cls: "(b)",
		property: "the roster is exactly the nine declared dimensions; dropping toolSchemaDigest is rejected",
		oldText: "    RequestFormat,\n    InstructionsDigest,\n    ToolSchemaDigest\n  ]\n}",
		newText: "    RequestFormat,\n    InstructionsDigest\n  ]\n}",
	},
	{
		id: "c1-one-sided-missing-compatible",
		cls: "(c)",
		property: "a one-sided missing non-invariant dimension is unknown, NEVER compatible",
		oldText: ABSENCE_BRANCH,
		newText: "    else\n      Scan(left, right, dims[1..], true, unestablished)",
	},
	{
		id: "d1-ignore-known-mismatch",
		cls: "(d)",
		property: "a known disagreement on any dimension always entails Changed",
		oldText: "      if l.value != r.value then Changed",
		newText: "      if l.value != r.value then Scan(left, right, dims[1..], true, unestablished)",
	},
	{
		id: "d2-missing-prioritized-over-changed",
		cls: "(d)",
		property: "an established disagreement wins over a missing dimension; missing never hides a known change",
		oldText: ABSENCE_BRANCH,
		newText: "    else\n      ScopeUnknown",
	},
	{
		id: "e1-omit-taskid-mismatch-invariant",
		cls: "(e)",
		property: "the taskId invariant exemption skips ONLY absence, never a known disagreement",
		oldText: "    if l.FactKnown? && r.FactKnown? then",
		newText: "    if !IsInvariant(d) && l.FactKnown? && r.FactKnown? then",
	},
	{
		id: "f1-unknown-scope-positive-e3",
		cls: "(f)",
		property: "unknown scope under an observed predecessor never enters a positive E3 comparable branch",
		oldText: "  else if scope == ScopeUnknown then UnknownClass",
		newText: "  else if scope == ScopeUnknown then ClassifySeries(true, false, identity == IdentitySame, surface)",
	},
];

function sha256(v: string | Buffer) {
	return createHash("sha256").update(v).digest("hex");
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
	const dir = mkdtempSync(join(tmpdir(), "haa0403c6c1-mut-"));
	let content = readFileSync(join(HERE, FILE), "utf8");
	if (mutation) {
		const occurrences = content.split(mutation.oldText).length - 1;
		if (occurrences !== 1) {
			throw new Error(`mutation ${mutation.id} target matched ${occurrences} times (expected 1)`);
		}
		content = content.replace(mutation.oldText, mutation.newText);
	}
	writeFileSync(join(dir, FILE), content);
	copyFileSync(join(HERE, PARENT), join(dir, PARENT));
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
	receipts.push({ name: `haa0403c6c1-mutant-${m.id}.txt`, text: out });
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
		join(outDir, "haa0403c6c1-mutants-receipt.json"),
		`${JSON.stringify(
			{
				act: "ACT-CLINEMM-HAA-04-03-C6-C1",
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
console.log(`HAA0403C6C1_MUTANTS mutants=${MUTANTS.length} failures=${failures.length}`);
for (const f of failures) console.log(`FAIL ${f}`);
if (failures.length > 0) process.exit(1);
