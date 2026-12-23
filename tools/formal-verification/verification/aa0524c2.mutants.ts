// ACT-CLINEMM-AA-05-24-C2 — FORMAL NEGATIVE DISCRIMINATORS (proof mutants).
//
// Each mutant applies ONE textual mutation to a DISPOSABLE COPY of the verified
// C1/C2 closures (or of an included predecessor of them) — the source models
// are never mutated — and requires Dafny to REJECT the mutated closure at the
// INTENDED proof obligation (the named lemma), with a real proof failure
// (verifier errors > 0, no parser/resolution error, no timeout). The pristine
// models are verified before and after, and their SHA-256 digests are frozen.
//
// Coverage: one mutant per C1..C7 provider property and one per V1..V8 producer
// property (15 mutants, 15 distinct intended obligations).
//
// Run from the repository root:
//   bun tools/formal-verification/verification/aa0524c2.mutants.ts
// Optional receipt dir: --out-dir .factory/evidence/<dir>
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

const C2_FILE = "aa0524c2.actual-verification-producer.dfy";
const C1_FILE = "aa0524c1.dogfood-readiness-provider.dfy";
const INCLUDES = [
	C1_FILE,
	"aa0524.context-bound-toolchain-readiness.dfy",
	"aa0523.sdt-dogfood-workload.dfy",
	"aa0522.editor-recon-workload.dfy",
	"aa0521c1.repository-inspection-qualification.dfy",
] as const;

const EXPECTED_C2_SHA256 =
	process.env.AA0524C2_MODEL_SHA ??
	"9b7f5c2ea6ae6365dd27dcf46a85c16b2bc45cf7c3ac96a90f6583c7935bbfca";
const EXPECTED_C1_SHA256 =
	process.env.AA0524C1_MODEL_SHA ??
	"ac73f1a59ccb456e5890123cb4cdb86e2bafc52b95519a020a8ad774041f3400";

interface ProofMutant {
	readonly id: string;
	readonly property: string;
	readonly description: string;
	readonly file: typeof C2_FILE | typeof C1_FILE;
	readonly oldText: string;
	readonly newText: string;
	readonly expectedLemma: string;
}

const MUTANTS: readonly ProofMutant[] = [
	{
		id: "M01",
		property: "C1 provenance",
		description:
			"C1Presentable drops the host-minted binding (an unminted look-alike presents as evidence)",
		file: C1_FILE,
		oldText: "  r.minted &&\n  !s.disposed &&",
		newText: "  !s.disposed &&",
		expectedLemma: "C1_ProvenanceUnmintedNeverPresentable",
	},
	{
		id: "M02",
		property: "C2 context/freshness",
		description:
			"C1Presentable drops the configuration-revision binding (an obsolete-revision record stays presentable)",
		file: C1_FILE,
		oldText: "  r.obs.context.configurationRevision == s.currentRevision &&\n",
		newText: "",
		expectedLemma: "C2_ObsoleteRevisionNotPresentable",
	},
	{
		id: "M03",
		property: "C3 lifecycle (revocation)",
		description:
			"C1RevokeOwner keeps the revoked owner and its records (a revoked owner still presents its evidence)",
		file: C1_FILE,
		oldText:
			'  C1ProviderState(if s.currentOwner == target then "" else s.currentOwner, s.currentRevision, s.disposed, [])',
		newText: "  C1ProviderState(s.currentOwner, s.currentRevision, s.disposed, s.records)",
		expectedLemma: "C3_RevokedOwnerPresentsNothing",
	},
	{
		id: "M04",
		property: "C4 ordinary delivery",
		description:
			"C1Presentable drops the trusted-source binding (a non-trusted source supports VERIFIED-READY)",
		file: C1_FILE,
		oldText: "  r.obs.source == CbTrustedHost &&\n",
		newText: "",
		expectedLemma: "C4_PresentableAvailableYieldsReady",
	},
	{
		id: "M05",
		property: "C5 authorization independence",
		description: "C1AuthorityGranted confers an execution grant for a verdict",
		file: C1_FILE,
		oldText: "function C1AuthorityGranted(v: CbVerdict): set<string> { {} }",
		newText: 'function C1AuthorityGranted(v: CbVerdict): set<string> { {"execute"} }',
		expectedLemma: "C5_OutcomeGrantsNoAuthority",
	},
	{
		id: "M06",
		property: "C6 result and disclosure",
		description:
			"C1ReportedLabel returns the raw label instead of the sanitized label (a path is disclosed)",
		file: C1_FILE,
		oldText: "function C1ReportedLabel(s: string): string { CbSanitize(s) }",
		newText: "function C1ReportedLabel(s: string): string { s }",
		expectedLemma: "C6_ReportedLabelNeverDisclosesPath",
	},
	{
		id: "M07",
		property: "C7 evidence integrity",
		description:
			"C1Keep keeps the superseded record (two presentable records for one tool and context are offered)",
		file: C1_FILE,
		oldText:
			"  else if records[0].obs.tool == r.obs.tool && records[0].obs.context == r.obs.context then\n    C1Keep(records[1..], r)",
		newText:
			"  else if records[0].obs.tool == r.obs.tool && records[0].obs.context == r.obs.context then\n    [records[0]] + C1Keep(records[1..], r)",
		expectedLemma: "C1KeepMembers",
	},
	{
		id: "M08",
		property: "V1 authorization",
		description: "C1Authorizes treats a model request as the authorized operator action",
		file: C2_FILE,
		oldText: "function C1Authorizes(a: C2Authorizer): bool { a == C2OperatorMinted }",
		newText: "function C1Authorizes(a: C2Authorizer): bool { a == C2ModelRequest }",
		expectedLemma: "V1_ModelRequestCannotAuthorize",
	},
	{
		id: "M09",
		property: "V2 bounded procedure",
		description: "C2Catalog admits an arbitrary shell identity (the closed catalog is widened)",
		file: C2_FILE,
		oldText: 'function C2Catalog(): set<string> { {"bun", "bunx", "node", "npx"} }',
		newText: 'function C2Catalog(): set<string> { {"bun", "bunx", "node", "npx", "sh"} }',
		expectedLemma: "V2_NotInvocableWithoutCatalog",
	},
	{
		id: "M10",
		property: "V3 observation soundness",
		description: "C2ClassifyInvocation accepts exit-0 without the identity evidence as a positive",
		file: C2_FILE,
		oldText: "  else if inv.exitZero && inv.identityMatched then C2VerifiedAvailable",
		newText: "  else if inv.exitZero then C2VerifiedAvailable",
		expectedLemma: "V3_OutputOnlyCannotManufactureReadiness",
	},
	{
		id: "M11",
		property: "V4 effective context",
		description:
			"C2ClassifyInvocation drops the context-change refusal (a mismatched context yields a positive)",
		file: C2_FILE,
		oldText: '  else if context != targetContext then C2Refused("context_changed")',
		newText: '  else if false then C2Refused("context_changed")',
		expectedLemma: "V4_ContextMustMatchForPositive",
	},
	{
		id: "M12",
		property: "V5 lifecycle (disposal)",
		description:
			"C1Presentable drops the disposal binding (a disposed provider still presents its evidence)",
		file: C1_FILE,
		oldText: "  r.minted &&\n  !s.disposed &&\n",
		newText: "  r.minted &&\n",
		expectedLemma: "V5_DisposedProviderRefusesAnObservation",
	},
	{
		id: "M13",
		property: "V6 positive composition",
		description:
			"C2ClassifyInvocation reports an authorized matching positive as OBSERVED-UNAVAILABLE (composition broken)",
		file: C2_FILE,
		oldText: "  else if inv.exitZero && inv.identityMatched then C2VerifiedAvailable",
		newText: "  else if inv.exitZero && inv.identityMatched then C2ObservedUnavailable",
		expectedLemma: "V6_AuthorizedPositiveFlowsEndToEnd",
	},
	{
		id: "M14",
		property: "V7 conservation",
		description: "C2GrantedAuthority confers an execution grant for a readiness outcome",
		file: C2_FILE,
		oldText: "function C2GrantedAuthority(o: C2Outcome): set<string> { {} }",
		newText: 'function C2GrantedAuthority(o: C2Outcome): set<string> { {"execute"} }',
		expectedLemma: "V7_OutcomeConfersNoAuthority",
	},
	{
		id: "M15",
		property: "V8 result and provenance",
		description: "C2ClaimsTestCompletion claims a test completion for a readiness outcome",
		file: C2_FILE,
		oldText: "function C2ClaimsTestCompletion(o: C2Outcome): bool { false }",
		newText: "function C2ClaimsTestCompletion(o: C2Outcome): bool { true }",
		expectedLemma: "V8_OutcomeClaimsNoTestCompletion",
	},
]


function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex");
}

interface RunResult {
	readonly status: number | null;
	readonly out: string;
}

function run(args: readonly string[], cwd: string): RunResult {
	const res = spawnSync(DAFNY, [...args], { cwd, encoding: "utf8", timeout: 600_000 });
	return { status: res.status, out: `${res.stdout ?? ""}\n${res.stderr ?? ""}` };
}

function parseErrors(out: string): number {
	const matches = [...out.matchAll(/finished with (\d+) verified, (\d+) errors?/g)];
	if (matches.length === 0) return -1;
	const last = matches[matches.length - 1];
	return last ? Number(last[2]) : -1;
}

function stageCopy(mutation?: ProofMutant): string {
	if (!existsSync(tmpdir())) mkdirSync(tmpdir(), { recursive: true });
	const dir = mkdtempSync(join(tmpdir(), "aa0524c2-mut-"));
	copyFileSync(join(HERE, C2_FILE), join(dir, C2_FILE));
	for (const inc of INCLUDES) copyFileSync(join(HERE, inc), join(dir, inc));
	if (mutation) {
		const target = join(dir, mutation.file);
		const content = readFileSync(target, "utf8");
		const occurrences = content.split(mutation.oldText).length - 1;
		if (occurrences !== 1) {
			throw new Error(`mutation ${mutation.id} target matched ${occurrences} times (expected 1)`);
		}
		writeFileSync(target, content.replace(mutation.oldText, mutation.newText), "utf8");
	}
	return dir;
}

const failures: string[] = [];
const rows: string[] = [];
const receipts: Array<{ name: string; text: string }> = [];

const c2Sha = sha256(readFileSync(join(HERE, C2_FILE), "utf8"));
const c1Sha = sha256(readFileSync(join(HERE, C1_FILE), "utf8"));
if (c2Sha !== EXPECTED_C2_SHA256) {
	console.error(`C2_MODEL_SHA_MISMATCH expected=${EXPECTED_C2_SHA256} actual=${c2Sha}`);
	process.exit(1);
}
if (c1Sha !== EXPECTED_C1_SHA256) {
	console.error(`C1_MODEL_SHA_MISMATCH expected=${EXPECTED_C1_SHA256} actual=${c1Sha}`);
	process.exit(1);
}
rows.push(`MODEL|c1|sha256=${c1Sha}|file=${C1_FILE}`);
rows.push(`MODEL|c2|sha256=${c2Sha}|file=${C2_FILE}`);

const baseBefore = stageCopy();
const verifyBefore = run(["verify", "--verify-included-files", C2_FILE], baseBefore);
rmSync(baseBefore, { recursive: true, force: true });
const beforeErrors = parseErrors(verifyBefore.out);
if (verifyBefore.status !== 0 || beforeErrors !== 0) {
	failures.push(
		`BASELINE: pristine closure not green (status=${verifyBefore.status}, errors=${beforeErrors})`,
	);
}
rows.push(`BASELINE|before|status=${verifyBefore.status}|errors=${beforeErrors}`);

for (const m of MUTANTS) {
	let dir = "";
	let out = "";
	let status = -1;
	try {
		dir = stageCopy(m);
		const r = run(
			["verify", "--verify-included-files", `--filter-symbol=${m.expectedLemma}.`, C2_FILE],
			dir,
		);
		out = r.out;
		status = r.status ?? -1;
	} catch (err) {
		out = `STAGE_ERROR ${String(err)}`;
	} finally {
		if (dir) rmSync(dir, { recursive: true, force: true });
	}
	const errors = parseErrors(out);
	const isParseOrResolution =
		/parse error|resolution error|syntax error|unexpected token/i.test(out);
	const isTimeout = /timed out|timeout/i.test(out);
	const proofFailure = /could not be proved|might not hold/i.test(out);
	const rejected = errors > 0 && proofFailure && !isParseOrResolution && !isTimeout;
	rows.push(
		`MUTANT|${m.id}|${m.property}|${m.expectedLemma}|status=${status}|errors=${errors}|rejected=${rejected}`,
	);
	if (!rejected) {
		failures.push(
			`MUTANT_NOT_REJECTED: ${m.id} ${m.property} (${m.expectedLemma}) status=${status} errors=${errors} parseOrResolution=${isParseOrResolution} timeout=${isTimeout}`,
		);
	}
	receipts.push({ name: `aa0524c2-mutant-${m.id}.txt`, text: out });
}

const baseAfter = stageCopy();
const verifyAfter = run(["verify", "--verify-included-files", C2_FILE], baseAfter);
rmSync(baseAfter, { recursive: true, force: true });
const afterErrors = parseErrors(verifyAfter.out);
if (verifyAfter.status !== 0 || afterErrors !== 0) {
	failures.push(
		`BASELINE: pristine closure not green after (status=${verifyAfter.status}, errors=${afterErrors})`,
	);
}
rows.push(`BASELINE|after|status=${verifyAfter.status}|errors=${afterErrors}`);

const version = spawnSync(DAFNY, ["--version"], { encoding: "utf8" }).stdout?.trim() ?? "unknown";

const outDirIdx = process.argv.indexOf("--out-dir");
if (outDirIdx >= 0 && outDirIdx + 1 < process.argv.length) {
	const outDir = resolve(REPO, process.argv[outDirIdx + 1] as string);
	mkdirSync(outDir, { recursive: true });
	for (const r of receipts) writeFileSync(join(outDir, r.name), r.text);
	writeFileSync(
		join(outDir, "aa0524c2-mutants-receipt.json"),
		`${JSON.stringify(
			{
				act: "ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01",
				dafny_version: version,
				models: { c1_sha256: c1Sha, c2_sha256: c2Sha },
				harness_sha256: sha256(readFileSync(fileURLToPath(import.meta.url), "utf8")),
				mutants: MUTANTS.length,
				failures,
				rows,
			},
			null,
			2,
		)}\n`,
	);
}

for (const r of rows) console.log(r);
console.log(`AA0524C2_MUTANTS mutants=${MUTANTS.length} failures=${failures.length}`);
for (const f of failures) console.log(`FAIL ${f}`);
if (failures.length > 0) process.exit(1);

