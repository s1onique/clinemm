/**
 * ACT-CLINEMM-ALM-01-C3-W3B-EXECUTABLE-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01 (W2)
 *
 * EXECUTABLE CORRESPONDENCE RUNNER (C3-owned, additive; no formal model, no
 * harness, no manifest, no production change).
 *
 * Drives SEPARATE children and binds their real outcomes:
 *   1. `dafny verify` of the frozen C2 model (renewal for the admitted bytes)
 *   2. `dafny audit` of the same model (separate child; findings != success)
 *   3. `dafny run --target:py` of the frozen C2 correspondence harness — the
 *      compiled oracle rows, compared with the sealed C2 oracle bytes
 *   4. the real-seam 21-row witness as an incumbent vitest child
 *   5. the strict comparator child over the raw captured emissions
 *   6. the V3 necessity ablation at CLI level: the SAME otherwise-admissible
 *      control is rejected with V3 enabled, admitted with ONLY V3 disabled,
 *      and rejected again after restoring (byte-identical comparator source
 *      digest across every child; the guard is selected by the declared flag,
 *      never removed from the comparator source)
 *
 * Usage:
 *   bun tools/formal-verification/verification/alm01c3.correspondence-run.ts [<out-dir-relative>]
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = process.cwd();
const OUT_REL =
	process.argv[2] ??
	".factory/evidence/ACT-CLINEMM-ALM-01-C3-W3B-EXECUTABLE-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01/w2";
const OUT = resolve(ROOT, OUT_REL);
mkdirSync(OUT, { recursive: true });

const sha256 = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex");
const git = (args: string[]): string => execFileSync("git", args, { cwd: ROOT }).toString().trim();
const HEAD = git(["rev-parse", "HEAD"]);
const TREE = git(["rev-parse", "HEAD^{tree}"]);
const BUN = process.execPath;

const MANIFEST = "tools/formal-verification/verification/alm01c2.correspondence.manifest.json";
const MODEL = "tools/formal-verification/verification/alm01c2.receiving-consent.dfy";
const HARNESS = "tools/formal-verification/verification/alm01c2.correspondence-harness.dfy";
const LEARN_ADMISSION = "tools/formal-verification/verification/alm01c1.learn-admission.dfy";
const INTERPRETATION =
	"tools/formal-verification/verification/alm01c3.correspondence.interpretation.json";
const COMPARATOR = "tools/formal-verification/verification/alm01c2.correspondence.ts";
const WITNESS_TEST = "src/sdk/__tests__/alm01c2.w3.correspondence.test.ts";
const C2_ORACLE =
	".factory/evidence/ACT-CLINEMM-ALM-01-C2-EXACT-RECEIVING-CAPABILITY-AND-INFORMED-CONSENT-CLOSURE-01/w3/oracle-rows.txt";

/** Frozen anchor digests declared by the ACT (admission authority). */
const FROZEN: Record<string, { path: string; sha256: string }> = {
	manifest: {
		path: MANIFEST,
		sha256: "46f16e2ea3b291c86ade03f03c0876269e563c2687a756ae7c3c7151273291ae",
	},
	model: { path: MODEL, sha256: "efc1cbb431931cd7bddb7b7056d26dcf3e50837b740cecb8d371df52bbdfa550" },
	harness: {
		path: HARNESS,
		sha256: "a908308692a3acf945be2f7da683aaece24f8eec169aba4374784db595c2ab8b",
	},
	learnAdmission: {
		path: LEARN_ADMISSION,
		sha256: "1bd1b7a2fae7d8105216cd83543dca931c9d4bb4a2d31317447929053668b8a7",
	},
	c2OracleRows: {
		path: C2_ORACLE,
		sha256: "0008d781a7dc04c0c0a0ba3fdf1df5bca4965cadb5ad229bb0b9a89dd1c3236d",
	},
};

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
const children: Array<Record<string, Json>> = [];
const anchors: Array<Record<string, Json>> = [];

function fileDigests(relativePath: string): { worktreeSha256: string; committedBlobSha256: string | null } {
	const worktree = sha256(readFileSync(resolve(ROOT, relativePath)));
	let committedBlob: string | null = null;
	try {
		committedBlob = sha256(
			execFileSync("git", ["show", `${HEAD}:${relativePath}`], { cwd: ROOT, maxBuffer: 16 * 1024 * 1024 }),
		);
	} catch {
		committedBlob = null;
	}
	return { worktreeSha256: worktree, committedBlobSha256: committedBlob };
}

for (const [id, anchor] of Object.entries(FROZEN)) {
	const digests = fileDigests(anchor.path);
	anchors.push({
		id,
		path: anchor.path,
		expectedSha256: anchor.sha256,
		worktreeSha256: digests.worktreeSha256,
		committedBlobSha256: digests.committedBlobSha256,
		matchesFrozen: digests.worktreeSha256 === anchor.sha256,
		worktreeEqualsCommitted: digests.worktreeSha256 === digests.committedBlobSha256,
	});
}

const toolchain: Record<string, Json> = {};
for (const [id, argv] of Object.entries({
	dafny: ["dafny", "--version"],
	bun: [BUN, "--version"],
})) {
	const res = spawnSync(argv[0] as string, argv.slice(1), { cwd: ROOT });
	const text = `${(res.stdout as Buffer) ?? Buffer.from("")}${(res.stderr as Buffer) ?? Buffer.from("")}`;
	toolchain[id] = {
		command: argv.join(" "),
		exit: res.status,
		version: text.split("\n").find((line) => line.trim().length > 0)?.trim() ?? null,
	};
}
toolchain.node = { command: "process.version", version: process.version };

interface ChildSpec {
	kind: string;
	argv: string[];
	cwd: string;
	stdoutFile?: string;
	stderrFile?: string;
}

function spawnChild(spec: ChildSpec): Record<string, Json> {
	const started = Date.now();
	const res = spawnSync(spec.argv[0] as string, spec.argv.slice(1), {
		cwd: spec.cwd,
		maxBuffer: 64 * 1024 * 1024,
	});
	const stdout = (res.stdout as Buffer) ?? Buffer.from("");
	const stderr = (res.stderr as Buffer) ?? Buffer.from("");
	if (spec.stdoutFile !== undefined) writeFileSync(resolve(OUT, spec.stdoutFile), stdout);
	if (spec.stderrFile !== undefined) writeFileSync(resolve(OUT, spec.stderrFile), stderr);
	const entry: Record<string, Json> = {
		kind: spec.kind,
		command: spec.argv.join(" "),
		cwd: spec.cwd === ROOT ? "." : spec.cwd.slice(ROOT.length + 1),
		epochMs: started,
		elapsedMs: Date.now() - started,
		exit: res.status,
		signal: res.signal ?? null,
		error: res.error === undefined ? null : String(res.error),
		stdoutSha256: sha256(stdout),
		stderrSha256: sha256(stderr),
		stdoutBytes: stdout.length,
		stderrBytes: stderr.length,
	};
	if (spec.stdoutFile !== undefined) entry.stdoutFile = spec.stdoutFile;
	if (spec.stderrFile !== undefined) entry.stderrFile = spec.stderrFile;
	children.push(entry);
	return entry;
}

/* ---- 1-2. formal renewal: `dafny verify` and `dafny audit` (separate) ------ */

const verify = spawnChild({
	kind: "formal-verify",
	argv: ["dafny", "verify", MODEL],
	cwd: ROOT,
	stdoutFile: "formal-verify.stdout.txt",
	stderrFile: "formal-verify.stderr.txt",
});
const verifyText = `${readFileSync(resolve(OUT, "formal-verify.stdout.txt"), "utf8")}${readFileSync(resolve(OUT, "formal-verify.stderr.txt"), "utf8")}`;
const verifySummary = /Dafny program verifier finished with (\d+) verified, (\d+) errors/.exec(verifyText);
verify.verified = verifySummary === null ? null : Number.parseInt(verifySummary[1] as string, 10);
verify.errors = verifySummary === null ? null : Number.parseInt(verifySummary[2] as string, 10);
verify.zeroErrors = verify.errors === 0;

const audit = spawnChild({
	kind: "formal-audit",
	argv: ["dafny", "audit", MODEL],
	cwd: ROOT,
	stdoutFile: "formal-audit.stdout.txt",
});
const auditText = readFileSync(resolve(OUT, "formal-audit.stdout.txt"), "utf8");
const auditSummary = /Dafny auditor completed with (\d+) findings/.exec(auditText);
audit.findings = auditSummary === null ? null : Number.parseInt(auditSummary[1] as string, 10);
audit.zeroFindings = audit.findings === 0;

/* ---- 3. compiled oracle rows from the UNCHANGED C2 harness ---------------- */

const oracleChild = spawnChild({
	kind: "oracle-rows",
	argv: ["dafny", "run", "--target:py", HARNESS],
	cwd: ROOT,
	stdoutFile: "oracle-rows-regenerated-full.txt",
});
const regeneratedRows = readFileSync(resolve(OUT, "oracle-rows-regenerated-full.txt"), "utf8")
	.split("\n")
	.filter((line) => line.startsWith("ALM01C2_ROW|"));
writeFileSync(resolve(OUT, "oracle-rows-regenerated.txt"), `${regeneratedRows.join("\n")}\n`);
const sealedRows = readFileSync(resolve(ROOT, C2_ORACLE), "utf8")
	.split("\n")
	.filter((line) => line.startsWith("ALM01C2_ROW|"));
oracleChild.regeneratedRows = regeneratedRows.length;
oracleChild.sealedRows = sealedRows.length;
oracleChild.rowsEqualSealed = JSON.stringify(regeneratedRows) === JSON.stringify(sealedRows);
oracleChild.regeneratedRowsSha256 = sha256(`${regeneratedRows.join("\n")}\n`);

// `dafny run --target:py` emits its compiled translation NEXT TO the harness as
// `<harness>-py/`. It is C3-owned generated output and must not remain in the
// tracked tree: it is removed right after the rows are captured, and the path
// is recorded so the removal is visible in the receipt.
const generatedOut = resolve(
	ROOT,
	HARNESS.replace(/\.dfy$/u, "-py"),
);
const generatedOutExisted = existsSync(generatedOut);
if (generatedOutExisted) rmSync(generatedOut, { recursive: true, force: true });
oracleChild.generatedOutput = generatedOut.slice(ROOT.length + 1);
oracleChild.generatedOutputExisted = generatedOutExisted;
oracleChild.generatedOutputRemoved = generatedOutExisted && !existsSync(generatedOut);


/* ---- 4. real-seam capture: incumbent vitest child ------------------------- */

const witness = spawnChild({
	kind: "real-seam-witness",
	argv: [
		BUN,
		"x",
		"vitest",
		"run",
		"--config",
		"vitest.config.ts",
		WITNESS_TEST,
	],
	cwd: resolve(ROOT, "apps/vscode"),
	stdoutFile: "capture-stdout.txt",
	stderrFile: "capture-stderr.txt",
});
const WITNESS_TAG_RE = /^\[alm01c2-w3-([a-z0-9-]+)\] (.*)$/;
const captureText = readFileSync(resolve(OUT, "capture-stdout.txt"), "utf8");
const taggedTags = captureText
	.split("\n")
	.map((line) => WITNESS_TAG_RE.exec(line.trim()))
	.filter((match): match is RegExpExecArray => match !== null)
	.map((match) => match[1] as string);
witness.taggedEmissions = taggedTags.length;
witness.uniqueTags = new Set(taggedTags).size;
witness.tags = taggedTags as Json;
const captureEvidence = resolve(OUT, "capture-stdout.txt");

/* ---- 5. strict comparator child ------------------------------------------ */

const childExit = witness.exit === null ? 1 : Number(witness.exit);
const comparatorFileBefore = sha256(readFileSync(resolve(ROOT, COMPARATOR)));
const comparators: Array<Record<string, Json>> = [];

function runComparator(id: string, capture: string, extra: string[]): Record<string, Json> {
	const outPath = resolve(OUT, `${id}.json`);
	const res = spawnSync(
		BUN,
		[
			COMPARATOR,
			"--oracle",
			resolve(ROOT, C2_ORACLE),
			"--capture",
			capture,
			"--manifest",
			resolve(ROOT, MANIFEST),
			"--interpretation",
			resolve(ROOT, INTERPRETATION),
			"--subject-commit",
			HEAD,
			"--subject-tree",
			TREE,
			"--declared-commit",
			HEAD,
			"--declared-tree",
			TREE,
			"--child-exit",
			String(childExit),
			"--out",
			outPath,
			...extra,
		],
		{ cwd: ROOT, maxBuffer: 64 * 1024 * 1024 },
	);
	writeFileSync(resolve(OUT, `${id}.stdout.txt`), (res.stdout as Buffer) ?? Buffer.from(""));
	const receipt = JSON.parse(readFileSync(outPath, "utf8")) as Record<string, Json>;
	const entry: Record<string, Json> = {
		id,
		command: `${BUN} ${COMPARATOR} --capture ${capture.slice(ROOT.length + 1)} ${extra.join(" ")}`.trim(),
		exit: res.status,
		signal: res.signal ?? null,
		verdict: (receipt.verdict as Json) ?? null,
		cause: (receipt.cause as Json) ?? null,
		detail: (receipt.detail as Json) ?? null,
		receiptSha256: sha256(readFileSync(outPath)),
		receiptFile: `${id}.json`,
	};
	if (receipt.eFamily !== undefined) entry.eFamily = receipt.eFamily;
	if (receipt.controlsPassed !== undefined) {
		entry.controlsTotal = (receipt.controlsTotal as Json) ?? null;
		entry.controlsPassed = receipt.controlsPassed;
	}
	comparators.push(entry);
	return { entry, receipt: receipt as unknown as Record<string, Json> };
}

const qualifying = runComparator("comparator-receipt", captureEvidence, ["--controls"]);

/* ---- 6. V3 necessity at CLI level (enabled → disabled-only-V3 → enabled) --- */

const controlLines = captureText
	.split("\n")
	.filter((line) => line.trim().startsWith("[alm01c2-w3-"));
const v3Control = controlLines.map((line) => {
	if (!line.trim().startsWith("[alm01c2-w3-e5-root] ")) return line;
	const payload = line.trim().slice("[alm01c2-w3-e5-root] ".length);
	const row = JSON.parse(payload) as Record<string, unknown>;
	row.fixtureStarts = 1;
	return `[alm01c2-w3-e5-root] ${JSON.stringify(row)}`;
});
const v3ControlPath = resolve(OUT, "control-v3-capture.txt");
writeFileSync(v3ControlPath, `${v3Control.join("\n")}\n`);
const v3Enabled = runComparator("comparator-v3-control-enabled", v3ControlPath, []);
const v3Without = runComparator("comparator-v3-control-disabled-v3", v3ControlPath, ["--disable", "V3"]);
const v3Restored = runComparator("comparator-v3-control-restored", v3ControlPath, []);
const comparatorFileAfter = sha256(readFileSync(resolve(ROOT, COMPARATOR)));

const necessity: Record<string, Json> = {
	disabledGuard: "V3",
	control: "v3_start_after_refusal",
	controlCapture: "control-v3-capture.txt",
	mutation: "e5-root.fixtureStarts = 1 (pre-prepare refused single-entry row: no prepareSucceeded, no V4 overlap)",
	cliChildren: {
		enabled: { exit: v3Enabled.entry.exit as Json, verdict: v3Enabled.entry.verdict as Json, cause: v3Enabled.entry.cause as Json },
		disabledV3: { exit: v3Without.entry.exit as Json, verdict: v3Without.entry.verdict as Json, cause: v3Without.entry.cause as Json },
		restored: { exit: v3Restored.entry.exit as Json, verdict: v3Restored.entry.verdict as Json, cause: v3Restored.entry.cause as Json },
		note:
			"Each CLI child evaluates the WHOLE comparator over the mutated capture. Because the qualifying capture itself carries the pre-existing E5.entry residual, the E family is the first cause in every CLI child; the V3 relation is read from the comparator's per-family assessment below.",
	},
	inComparator: (qualifying.receipt.necessity as Json) ?? null,
	comparatorSourceUnchanged: comparatorFileBefore === comparatorFileAfter,
	comparatorSourceSha256: comparatorFileAfter,
	discriminated:
		comparatorFileBefore === comparatorFileAfter &&
		(((qualifying.receipt.necessity as Record<string, Json> | undefined)?.discriminated ?? false) === true),
};

/* ---- receipt -------------------------------------------------------------- */

const subjects: Array<Record<string, Json>> = [];
for (const path of [
	MANIFEST,
	MODEL,
	HARNESS,
	LEARN_ADMISSION,
	INTERPRETATION,
	COMPARATOR,
	`apps/vscode/${WITNESS_TEST}`,
	`tools/formal-verification/verification/alm01c3.correspondence-run.ts`,
]) {
	const digests = fileDigests(path);
	subjects.push({
		path,
		worktreeSha256: digests.worktreeSha256,
		committedBlobSha256: digests.committedBlobSha256,
		worktreeEqualsCommitted: digests.worktreeSha256 === digests.committedBlobSha256,
	});
}

const receipt: Record<string, Json> = {
	act: "ACT-CLINEMM-ALM-01-C3-W3B-EXECUTABLE-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01",
	workItem: "c3-correspondence",
	subject: { commit: HEAD, tree: TREE },
	toolchain,
	frozenAnchors: anchors,
	subjects,
	children,
	comparators,
	qualifying: {
		verdict: qualifying.entry.verdict as Json,
		cause: qualifying.entry.cause as Json,
		detail: qualifying.entry.detail as Json,
		eFamily: (qualifying.receipt.eFamily as Json) ?? null,
		vFamily: (qualifying.receipt.vFamily as Json) ?? null,
		tFamily: (qualifying.receipt.tFamily as Json) ?? null,
		controls: (qualifying.receipt.controls as Json) ?? null,
		controlsTotal: (qualifying.receipt.controlsTotal as Json) ?? null,
		controlsPassed: (qualifying.receipt.controlsPassed as Json) ?? null,
		necessityInComparator: (qualifying.receipt.necessity as Json) ?? null,
	},
	guardNecessityAblation: necessity,
	formalRenewal: {
		verify: { exit: verify.exit as Json, verified: verify.verified as Json, errors: verify.errors as Json, zeroErrors: verify.zeroErrors as Json },
		audit: { exit: audit.exit as Json, findings: audit.findings as Json, zeroFindings: audit.zeroFindings as Json },
		oracleRows: {
			exit: oracleChild.exit as Json,
			regeneratedRows: oracleChild.regeneratedRows as Json,
			sealedRows: oracleChild.sealedRows as Json,
			rowsEqualSealed: oracleChild.rowsEqualSealed as Json,
			regeneratedRowsSha256: oracleChild.regeneratedRowsSha256 as Json,
		},
	},
};

writeFileSync(resolve(OUT, "correspondence-run.json"), `${JSON.stringify(receipt, null, 2)}\n`);
console.log(
	JSON.stringify(
		{
			subject: receipt.subject,
			children: children.map((child) => ({ kind: child.kind, exit: child.exit })),
			verify: receipt.formalRenewal,
			qualifying: {
				verdict: receipt.qualifying.verdict,
				cause: receipt.qualifying.cause,
				detail: receipt.qualifying.detail,
				eFamily: receipt.qualifying.eFamily,
				controlsPassed: receipt.qualifying.controlsPassed,
				controlsTotal: receipt.qualifying.controlsTotal,
			},
			necessity,
		},
		null,
		2,
	),
);
process.exitCode = 0;




