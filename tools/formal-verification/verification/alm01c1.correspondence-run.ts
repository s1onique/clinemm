/**
 * ACT-CLINEMM-ALM-01-C1 (W5) — CORRESPONDENCE RUNNER.
 * Drives three separate children and binds their real outcomes: the compiled
 * oracle (`dafny run --target:py`), the real-seam capture (the W4 paired panel
 * suite as a child process), and the strict comparator, plus the guard-necessity
 * ablation. Usage: bun tools/formal-verification/verification/alm01c1.correspondence-run.ts
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = process.cwd();
const OUT = resolve(
	ROOT,
	".factory/evidence/ACT-CLINEMM-ALM-01-C1-SANDBOX-CAPABILITY-LEARNING-AND-EXECUTABLE-CLOSURE-01/w5/correspondence",
);
mkdirSync(OUT, { recursive: true });
const sha256 = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex");

const HEAD = execFileSync("git", ["rev-parse", "HEAD"]).toString().trim();
const TREE = execFileSync("git", ["rev-parse", "HEAD^{tree}"]).toString().trim();
const HARNESS = "tools/formal-verification/verification/alm01c1.correspondence-harness.dfy";
const MANIFEST = "tools/formal-verification/verification/alm01c1.correspondence.manifest.json";
const COMPARATOR = "tools/formal-verification/verification/alm01c1.correspondence.ts";
const CAPTURE_TEST = "src/sdk/__tests__/alm01c1.w4.paired-panel.test.ts";
const BUN = process.execPath;
const children: Array<Record<string, unknown>> = [];

const oracleStart = Date.now();
const oracle = spawnSync("dafny", ["run", "--target:py", HARNESS], { cwd: ROOT, maxBuffer: 32 * 1024 * 1024 });
const oracleStdout = (oracle.stdout as Buffer) ?? Buffer.from("");
writeFileSync(resolve(OUT, "oracle-rows-full.txt"), oracleStdout);
const oracleRows = oracleStdout.toString("utf8").split("\n").filter((l) => l.startsWith("ALM01C1_"));
writeFileSync(resolve(OUT, "oracle-rows.jsonl"), `${oracleRows.join("\n")}\n`);
children.push({
	kind: "oracle",
	command: `dafny run --target:py ${HARNESS}`,
	exit: oracle.status,
	elapsedMs: Date.now() - oracleStart,
	rows: oracleRows.length,
	outputSha256: sha256(oracleStdout),
	invocationId: `alm01c1-oracle-${HEAD.slice(0, 8)}`,
});

const captureStart = Date.now();
const capture = spawnSync(BUN, ["x", "vitest", "run", "--config", "vitest.config.ts", CAPTURE_TEST], {
	cwd: resolve(ROOT, "apps/vscode"),
	maxBuffer: 64 * 1024 * 1024,
});
const captureStdout = (capture.stdout as Buffer) ?? Buffer.from("");
const captureEvidence = resolve(OUT, "capture-stdout.txt");
writeFileSync(captureEvidence, captureStdout);
const capturedTags = captureStdout.toString("utf8").split("\n").filter((l) => /^\[alm01c1-w4-[a-z0-9-]+\] /.test(l));
children.push({
	kind: "capture",
	command: `${BUN} x vitest run --config vitest.config.ts ${CAPTURE_TEST} (cwd apps/vscode)`,
	exit: capture.status,
	elapsedMs: Date.now() - captureStart,
	taggedEmissions: capturedTags.length,
	outputSha256: sha256(captureStdout),
	invocationId: `alm01c1-capture-${HEAD.slice(0, 8)}`,
});

function runComparator(outName: string, extra: string[]) {
	const outPath = resolve(OUT, outName);
	const res = spawnSync(
		BUN,
		[
			COMPARATOR,
			"--oracle",
			resolve(OUT, "oracle-rows.jsonl"),
			"--capture",
			captureEvidence,
			"--manifest",
			resolve(ROOT, MANIFEST),
			"--subject-commit",
			HEAD,
			"--subject-tree",
			TREE,
			"--child-exit",
			String(capture.status ?? 1),
			"--out",
			outPath,
			...extra,
		],
		{ cwd: ROOT, maxBuffer: 32 * 1024 * 1024 },
	);
	writeFileSync(resolve(OUT, `${outName}.stdout.txt`), (res.stdout as Buffer) ?? Buffer.from(""));
	return { exit: res.status, receipt: JSON.parse(readFileSync(outPath, "utf8")) as Record<string, unknown> };
}

const full = runComparator("comparator-receipt.json", []);
children.push({
	kind: "comparator",
	command: `${BUN} ${COMPARATOR} (full)`,
	exit: full.exit,
	invocationId: `alm01c1-comparator-${HEAD.slice(0, 8)}`,
	ok: full.receipt.ok === true,
});

type Ctl = { id: string; rejected: boolean; intended: boolean; cause: string | null };
const ablated = runComparator("comparator-ablated-v1.json", ["--disable", "V1"]);
const fullControls = (full.receipt.controls as Ctl[]) ?? [];
const ablatedControls = (ablated.receipt.controls as Ctl[]) ?? [];
const droppedFull = fullControls.find((c) => c.id === "v1_learn_mandatory_dropped");
const droppedAblated = ablatedControls.find((c) => c.id === "v1_learn_mandatory_dropped");
const ablatedV2 = runComparator("comparator-ablated-v2.json", ["--disable", "V2"]);
const ablatedV2Controls = (ablatedV2.receipt.controls as Ctl[]) ?? [];
const deltaFull = fullControls.find((c) => c.id === "v2_card_delta_identity");
const deltaAblated = ablatedV2Controls.find((c) => c.id === "v2_card_delta_identity");

const receipt = {
	act: "ACT-CLINEMM-ALM-01-C1",
	workItem: "c1-correspondence",
	subject: { commit: HEAD, tree: TREE },
	source: [HARNESS, MANIFEST, COMPARATOR, "apps/vscode/src/sdk/__tests__/alm01c1.w4.paired-panel.test.ts"].map(
		(path) => ({
			path,
			worktreeSha256: sha256(readFileSync(resolve(ROOT, path))),
			committedBlobSha256: sha256(execFileSync("git", ["show", `${HEAD}:${path}`])),
		}),
	),
	children,
	comparator: {
		full: full.receipt,
		ablated: { ok: ablated.receipt.ok, disabledGuards: ablated.receipt.disabledGuards },
	},
	guardNecessityAblation: {
		predeclared: {
			disabledGuard: "V1",
			control: "v1_learn_mandatory_dropped",
			fullRunRejected: droppedFull?.rejected === true,
			fullRunCause: droppedFull?.cause ?? null,
			ablatedRunRejected: droppedAblated?.rejected === true,
			ablatedRunCause: droppedAblated?.cause ?? null,
			necessary: droppedFull?.rejected === true && droppedAblated?.rejected === false,
			note: "T3 independently requires the mandatory containment flag on the learn arm, so dropping it is still rejected without V1; V1 is therefore not the sole guard for this control.",
		},
		discriminating: {
			disabledGuard: "V2",
			control: "v2_card_delta_identity",
			fullRunRejected: deltaFull?.rejected === true,
			fullRunCause: deltaFull?.cause ?? null,
			ablatedRunRejected: deltaAblated?.rejected === true,
			ablatedRunCause: deltaAblated?.cause ?? null,
			necessary: deltaFull?.rejected === true && deltaAblated?.rejected === false,
		},
	},

	exit: full.exit,
};
writeFileSync(resolve(OUT, "correspondence-receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`);
console.log(
	JSON.stringify(
		{
			children,
			verdict: full.receipt.verdict,
			controlsAllIntended: full.receipt.controlsAllIntended,
			controls: fullControls,
			guardNecessityAblation: receipt.guardNecessityAblation,
			exit: full.exit,
		},
		null,
		2,
	),
);
