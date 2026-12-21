// ACT-CLINEMM-HAA-04-03 — FORMAL NEGATIVE DISCRIMINATORS (proof mutants).
//
// Each mutant applies ONE textual mutation to a DISPOSABLE COPY of the verified
// E1-E5 model — the source model is never mutated — and requires Dafny to
// REJECT the mutated model with a real proof failure (verifier errors > 0).
// The pristine model is verified before and after the campaign.
//
// Required negative discriminator classes (W3):
//   (a) dedup by usage value / logical request instead of receipt identity
//   (b) repeated receipt counted twice
//   (c) missing component treated as zero / overlapping component counted twice
//   (d) generation inferred from request ID / counter / size only
//   (e) clipping signed edge growth / duplicating stage attribution
//   (f) exact rollup declared despite partial coverage
//
// Run from the repository root (pinned Dafny on PATH):
//   ~/.bun/bin/bun tools/formal-verification/verification/haa0403.mutants.ts
// Optional receipt dir:
//   --out-dir .factory/acts/ACT-CLINEMM-HAA-04-03
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const DAFNY = process.env.DAFNY_BIN ?? "dafny";
const FILE = "haa0403.context-economics-attribution.dfy";

interface ProofMutant {
	readonly id: string;
	readonly cls: string;
	readonly property: string;
	readonly oldText: string;
	readonly newText: string;
}
const MUTANTS: readonly ProofMutant[] = [
	{
		id: "a-dedup-by-usage-value",
		cls: "(a)",
		property: "distinct attempts are not conflated by EQUAL usage (identity is receipt/attempt)",
		oldText: "  forall i, j :: 0 <= i < j < |recs| ==> recs[i].receiptId != recs[j].receiptId",
		newText: "  forall i, j :: 0 <= i < j < |recs| ==> recs[i].inputTokens != recs[j].inputTokens",
	},
	{
		id: "b-repeated-receipt-counted-twice",
		cls: "(b)",
		property: "a repeated receipt is counted once (not doubled)",
		oldText: "  else if DistinctReceipts(recs) && complete then",
		newText: "  else if complete then",
	},
	{
		id: "c-missing-component-zero",
		cls: "(c)",
		property: "an absent cache component never becomes zero (exclusive total absent)",
		oldText: "    if read.Present? && write.Present? then\n      if Fits(input.n + read.n + write.n) then Present(input.n + read.n + write.n) else Absent\n    else\n      Absent",
		newText: "    if read.Present? && write.Present? then\n      if Fits(input.n + read.n + write.n) then Present(input.n + read.n + write.n) else Absent\n    else\n      Present(input.n + (if read.Present? then read.n else 0) + (if write.Present? then write.n else 0))",
	},
	{
		id: "c-overlapping-counted-twice",
		cls: "(c)",
		property: "inclusive total does not double-count the cached components",
		oldText: "  else if sem == SIncludes then\n    input",
		newText: "  else if sem == SIncludes then\n    (if read.Present? && write.Present? then Present(input.n + read.n + write.n) else input)",
	},
	{
		id: "d-retry-by-logical-id-only",
		cls: "(d)",
		property: "retry requires an observed equal surface (not a logical id alone)",
		oldText: "  else if sameLogical then\n    if surface == SEqual then RetrySameSurface else Conflict",
		newText: "  else if sameLogical then\n    RetrySameSurface",
	},
	{
		id: "e-clip-growth",
		cls: "(e)",
		property: "growth is preserved as a negative edge (never clipped)",
		oldText: "    StageEdge(EExact, a.n as int - b.n as int)",
		newText: "    StageEdge(EExact, if a.n >= b.n then a.n as int - b.n as int else 0)",
	},
	{
		id: "e-duplicate-stage-attribution",
		cls: "(e)",
		property: "signed telescoping counts each edge once",
		oldText: "    (vals[0] as int - vals[1] as int) + SumEdges(vals[1..])",
		newText: "    (vals[0] as int - vals[1] as int) * 2 + SumEdges(vals[1..])",
	},
	{
		id: "f-exact-despite-partial",
		cls: "(f)",
		property: "an exact rollup requires complete membership & measurements",
		oldText: "  else if DistinctReceipts(recs) && complete then",
		newText: "  else if DistinctReceipts(recs) then",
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
	const dir = mkdtempSync(join(tmpdir(), "haa0403-mut-"));
	let content = readFileSync(join(HERE, FILE), "utf8");
	if (mutation) {
		const occurrences = content.split(mutation.oldText).length - 1;
		if (occurrences !== 1) {
			throw new Error(`mutation ${mutation.id} target matched ${occurrences} times (expected 1)`);
		}
		content = content.replace(mutation.oldText, mutation.newText);
	}
	writeFileSync(join(dir, FILE), content);
	return dir;
}
function verifyModel(dir: string) {
	return run([DAFNY, "verify", FILE], dir);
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
	receipts.push({ name: `haa0403-mutant-${m.id}.txt`, text: out });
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
		join(outDir, "haa0403-mutants-receipt.json"),
		`${JSON.stringify(
			{
				act: "ACT-CLINEMM-HAA-04-03",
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
console.log(`HAA0403_MUTANTS mutants=${MUTANTS.length} failures=${failures.length}`);
for (const f of failures) console.log(`FAIL ${f}`);
if (failures.length > 0) process.exit(1);
