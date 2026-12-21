// ACT-CLINEMM-HAA-04-02-C2 — FORMAL NEGATIVE DISCRIMINATORS (proof mutants).
//
// Each mutant applies ONE textual mutation to a DISPOSABLE COPY of the verified
// C2 (or included C1) model — the source model is never mutated — and requires
// Dafny to REJECT the model with a real proof failure (verifier errors > 0).
// The pristine include set is verified before and after the campaign.
//
// Required negative discriminator classes (C2 contract W3):
//   (i)   infeasible target -> empty unmarked admitted output
//   (ii)  marker counted as original units / incorrect omission count
//   (iii) supporting slot changed yet revision kept
//   (iv)  refused -> admitted
//
// Run from the repository root (pinned Dafny on PATH):
//   bun tools/formal-verification/verification/haa0402c2.mutants.ts
// Optional receipt dir:
//   --out-dir .factory/acts/ACT-CLINEMM-HAA-04-02-C2
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const DAFNY = process.env.DAFNY_BIN ?? "dafny";
const FILES = {
	parent: "haa0401.shape-invariant-tool-result-projection.dfy",
	c1: "haa0402c1.composed-structured-projection.dfy",
	c2: "haa0402c2.composed-omission-conservation.dfy",
} as const;

interface ProofMutant {
	readonly id: string;
	readonly cls: string;
	readonly property: string;
	readonly target: keyof typeof FILES;
	readonly oldText: string;
	readonly newText: string;
}
const MUTANTS: readonly ProofMutant[] = [
	{
		id: "i-infeasible-empty",
		cls: "(i)",
		property: "infeasible soft target never erases (LateInfeasible retains current)",
		target: "c2",
		oldText: "  case LateInfeasible => current",
		newText: "  case LateInfeasible => []",
	},
	{
		id: "ii-marker-counted-as-origin",
		cls: "(ii)",
		property: "omitted original units exclude the generated marker",
		target: "c2",
		oldText: "    omitted == |origin| - prefixLen - (|origin| - suffixStart) &&",
		newText: "    omitted == |t| - prefixLen - (|origin| - suffixStart) &&",
	},
	{
		id: "ii-off-by-one-omitted",
		cls: "(ii)",
		property: "exact omission count (partition retained+omitted=origin)",
		target: "c2",
		oldText: "  var omitted := |origin| - prefixLen - suffixLen;",
		newText: "  var omitted := |origin| - prefixLen - suffixLen + 1;",
	},
	{
		id: "iii-changed-keeps-revision",
		cls: "(iii)",
		property: "any invalidating slot change drops sourceRevision",
		target: "c2",
		oldText: "  var rev := if changed then NoRevision else current.revision;",
		newText: "  var rev := current.revision;",
	},
	{
		id: "iv-refused-admitted",
		cls: "(iv)",
		property: "refused eligible occurrence is never admitted for dispatch",
		target: "c1",
		oldText: "  case SRefused => SRefuse(rs, cap)",
		newText: "  case SRefused => SAdmit(rs)",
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
	const m = /finished with (\d+) verified, (\d+) errors?/.exec(out);
	return m ? Number(m[2]) : -1;
}
function stageCopy(mutation?: ProofMutant): string {
	const dir = mkdtempSync(join(tmpdir(), "haa0402c2-mut-"));
	for (const key of Object.keys(FILES) as Array<keyof typeof FILES>) {
		let content = readFileSync(join(HERE, FILES[key]), "utf8");
		if (mutation && mutation.target === key) {
			const occurrences = content.split(mutation.oldText).length - 1;
			if (occurrences !== 1) {
				throw new Error(`mutation ${mutation.id} target matched ${occurrences} times (expected 1)`);
			}
			content = content.replace(mutation.oldText, mutation.newText);
		}
		writeFileSync(join(dir, FILES[key]), content);
	}
	return dir;
}
function verifyC2(dir: string) {
	return run([DAFNY, "verify", "--verify-included-files", FILES.c2], dir);
}

const failures: string[] = [];
const rows: string[] = [];
const receipts: Array<{ name: string; text: string }> = [];

// Pristine baseline (before).
const baseBefore = stageCopy();
const verifyBefore = verifyC2(baseBefore);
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
		const r = verifyC2(dir);
		out = r.out;
		status = r.status ?? -1;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
	const errors = parseErrors(out);
	const rejected = errors > 0 && /Error:/.test(out);
	rows.push(`MUTANT|${m.cls}|${m.id}|status=${status}|errors=${errors}|rejected=${rejected}|${m.property}`);
	if (!rejected) failures.push(`MUTANT_NOT_REJECTED: ${m.id} status=${status} errors=${errors}`);
	receipts.push({ name: `haa0402c2-mutant-${m.id}.txt`, text: out });
}

// Pristine baseline (after) — subject untouched.
const baseAfter = stageCopy();
const verifyAfter = verifyC2(baseAfter);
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
		join(outDir, "haa0402c2-mutants-receipt.json"),
		`${JSON.stringify(
			{
				act: "ACT-CLINEMM-HAA-04-02-C2",
				model_sha256: sha256(readFileSync(join(HERE, FILES.c2))),
				c1_sha256: sha256(readFileSync(join(HERE, FILES.c1))),
				parent_sha256: sha256(readFileSync(join(HERE, FILES.parent))),
				failures,
				rows,
			},
			null,
			2,
		)}\n`,
	);
}
for (const r of rows) console.log(r);
console.log(`HAA0402C2_MUTANTS mutants=${MUTANTS.length} failures=${failures.length}`);
for (const f of failures) console.log(`FAIL ${f}`);
if (failures.length > 0) process.exit(1);

