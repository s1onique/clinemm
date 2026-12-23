// ACT-CLINEMM-HAA-04-04-COMPACTION-ECONOMICS-COMPOSITION-AND-SUBSUMPTION-01
// FORMAL NEGATIVE DISCRIMINATORS (proof mutants) — M1..M5.
//
// Each mutant applies ONE textual mutation to a DISPOSABLE COPY of the
// verified composition model — the source model is never mutated — and
// requires Dafny to REJECT the mutated model with a real proof failure
// (verifier errors > 0). The pristine model is verified before and after.
//
// Required negative discriminator classes (W2):
//   (M1) accept absent/foreign/ambiguous identity
//   (M2) clip growth or compare incompatible/missing estimates
//   (M3) treat eligibility/initiation as installed/submitted
//   (M4) duplicate attempt/replay double-count
//   (M5) equate estimated composite delta with provider-reported usage
//
// Run from the repository root (pinned Dafny on PATH):
//   ~/.bun/bin/bun tools/formal-verification/verification/haa0404.mutants.ts
// Optional receipt dir:
//   --out-dir .factory/acts/ACT-CLINEMM-HAA-04-04
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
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
const FILE = "haa0404.compaction-economics-composition.dfy";
const VERIFY_ARGS = ["verify", "--verify-included-files", FILE];

interface ProofMutant {
	readonly id: string;
	readonly cls: string;
	readonly property: string;
	readonly oldText: string;
	readonly newText: string;
}

const MUTANTS: readonly ProofMutant[] = [
	{
		id: "m1-accept-absent-identity",
		cls: "(M1)",
		property:
			"an ABSENT preparation identity can never contribute a positive association",
		oldText:
			"function DecisionEligible(target: IdentityFact, r: CompactionDecisionRecord): bool {\n  IdentityEqual(target, r.preparation)\n}",
		newText:
			"function DecisionEligible(target: IdentityFact, r: CompactionDecisionRecord): bool {\n  target.IdentityAbsent? || IdentityEqual(target, r.preparation)\n}",
	},
	{
		id: "m2-clip-growth",
		cls: "(M2)",
		property:
			"growth is preserved as a NEGATIVE composite delta (never clipped to zero)",
		oldText: "    StageEdge(EExact, a.value as int - b.value as int)",
		newText:
			"    StageEdge(EExact, if a.value >= b.value then a.value as int - b.value as int else 0)",
	},
	{
		id: "m2-compare-incompatible-estimates",
		cls: "(M2)",
		property:
			"incompatible/missing estimates yield NO delta (never a comparable number)",
		oldText:
			"  else if !ProvenanceCompatible(a.provenance, b.provenance) then\n    StageEdge(EIncompatible, 0)",
		newText: "  else if false then\n    StageEdge(EIncompatible, 0)",
	},
	{
		id: "m3-eligibility-is-installation",
		cls: "(M3)",
		property:
			"an eligibility CHECK is not an installation (a positive check installs nothing)",
		oldText:
			"  case EligibilityChecked(sc) =>\n    LifecycleState(sc, s.initiated, s.installed, s.failed)",
		newText:
			"  case EligibilityChecked(sc) =>\n    LifecycleState(sc, s.initiated, sc, s.failed)",
	},
	{
		id: "m4-duplicate-double-counted",
		cls: "(M4)",
		property:
			"a repeated receipt is counted once (a duplicate adds no charge)",
		oldText:
			"function ObservedCharge(recs: seq<AttemptRec>, complete: bool): RollupOutcome {\n  Rollup(recs, complete)\n}",
		newText:
			"function ObservedCharge(recs: seq<AttemptRec>, complete: bool): RollupOutcome {\n  Rollup(recs + recs, complete)\n}",
	},
	{
		id: "m5-delta-confers-usage",
		cls: "(M5)",
		property:
			"an estimated composite delta never confers provider-reported usage",
		oldText:
			"  + (if comparableEstimates then {ClaimClientEstimateDelta} else {})\n  + (if providerUsageObserved then {ClaimProviderReportedUsage} else {})",
		newText:
			"  + (if comparableEstimates then {ClaimClientEstimateDelta, ClaimProviderReportedUsage} else {})\n  + (if providerUsageObserved then {ClaimProviderReportedUsage} else {})",
	},
];

const INCLUDED = [
	"haa0403c7c2.archive-scope-qualification.dfy",
	"haa0403c7c1.exact-submission-scope.dfy",
	"haa0403c7.submission-lineage-authority.dfy",
	"haa0403c6c1.scope-comparability.dfy",
	"haa0403.context-economics-attribution.dfy",
];

function sha256(v: string | Buffer) {
	return createHash("sha256").update(v).digest("hex");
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
	const m = /finished with (\d+) verified, (\d+) errors?/.exec(out);
	return m ? Number(m[2]) : -1;
}
function stageCopy(mutation?: ProofMutant): string {
	const dir = mkdtempSync(join(tmpdir(), "haa0404-mut-"));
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
	// The included chain must be reachable from the disposable copy.
	for (const included of INCLUDED) {
		writeFileSync(
			join(dir, included),
			readFileSync(join(HERE, included), "utf8"),
		);
	}
	return dir;
}
function verifyModel(dir: string) {
	return run([DAFNY, ...VERIFY_ARGS], dir);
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
	const rejected = errors > 0 && /Error:/.test(out);
	rows.push(
		`MUTANT|${m.cls}|${m.id}|status=${status}|errors=${errors}|rejected=${rejected}|${m.property}`,
	);
	if (!rejected) {
		failures.push(
			`MUTANT_NOT_REJECTED: ${m.id} status=${status} errors=${errors}`,
		);
	}
	receipts.push({ name: `haa0404-mutant-${m.id}.txt`, text: out });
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
	writeFileSync(join(outDir, "haa0404-mutants.log"), rows.join("\n") + "\n");
	writeFileSync(
		join(outDir, "haa0404-mutants-receipt.json"),
		JSON.stringify(
			{
				model: FILE,
				modelSha256: sha256(readFileSync(join(HERE, FILE), "utf8")),
				mutants: MUTANTS.map((m) => ({
					id: m.id,
					cls: m.cls,
					property: m.property,
				})),
				rows,
				failures,
			},
			null,
			2,
		) + "\n",
	);
}

for (const row of rows) console.log(row);
if (failures.length > 0) {
	for (const f of failures) console.error(`FAIL: ${f}`);
	process.exit(1);
}
console.log(
	`PASS: ${MUTANTS.length}/${MUTANTS.length} mutants rejected, pristine model green before and after`,
);
