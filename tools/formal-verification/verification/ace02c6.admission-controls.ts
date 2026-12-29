/**
 * ACT-CLINEMM-ACE-02-C6 W1b — C6 RECEIPT-ADMISSION CONTROLS.
 *
 * Reproduces the C5 false accept on ISOLATED, EXPLICITLY INVALID fixture copies
 * and then shows the C6 admission layer rejects every one of them by intended
 * cause, while accepting the legitimate fixture.
 *
 * Fixtures only. Nothing here is qualifying production or oracle evidence; the
 * C5 selfqualification fixtures are historical machinery fixtures and are used
 * only as a RELABELED negative control.
 *
 * Controls:
 *   green                       legitimate fixture                      -> exit 0
 *   red-wrong-executable        child executable substituted            -> exit 1
 *   red-wrong-argv              child argv substituted (order + value)  -> exit 1
 *   red-empty-source-roster     sources: []                             -> exit 1
 *   red-relabeled-selfqual      historical selfqual fixture relabeled   -> exit 1
 *   red-extra-source            one extra substituted source            -> exit 1
 *   red-duplicate-source        same source twice                        -> exit 1
 *   red-wrong-source-digest     declared digest not the worktree bytes   -> exit 1
 *   red-wrong-kind              child kind substituted                   -> exit 1
 *   red-uncommitted-source      source is not committed at HEAD          -> exit 1
 *   red-stale-subject           subject head != actual HEAD              -> exit 1
 *   red-wrong-occurrence        child emits a key it does not own        -> exit 1
 *
 * Plus NECESSITY ABLATIONS: each C6 guard site is ablated in an isolated copy
 * and the corresponding invalid control must then be ACCEPTED (proving the site
 * is load-bearing); the copy is restored byte-identically and the control is
 * rejected again.
 *
 * Usage: bun ace02c6.admission-controls.ts [outDir]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const sha = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");
const ACT =
	"ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01";
const C6 =
	"tools/formal-verification/verification/ace02c6.qualifying-admission.ts";
const C5 =
	"tools/formal-verification/verification/ace02c5.strict-comparator.ts";
const FIX =
	"tools/formal-verification/verification/ace02c6.admission-fixture.child.ts";
const C5SELF =
	".factory/evidence/ACT-CLINEMM-ACE-02-C5-COMPARATOR-TOTALITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01/w1/selfqual";

const OUT = resolve(process.argv[2] ?? `.factory/evidence/${ACT}/w1/admission`);
const CTRL = join(OUT, "ctrl");
mkdirSync(CTRL, { recursive: true });

const gitOut = (args: string[]): string => {
	const r = spawnSync("git", args, {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	});
	return (r.stdout ?? "").trim();
};
const HEAD = gitOut(["rev-parse", "HEAD"]);
const TREE = gitOut(["rev-parse", "HEAD^{tree}"]);

// ------------------------------------------------------------------- manifest

const MANIFEST = {
	act: ACT,
	schemaVersion: "ace02c6.manifest/1",
	mode: "qualifying",
	qualification:
		"ADMISSION-LAYER CONTROL FIXTURE — not qualifying production or oracle evidence",
	declaredEntryCount: 6,
	declaredKeyCount: 2,
	rows: [
		{
			key: "AC_alpha",
			family: "AC",
			fields: {
				kind: "string",
				flag: "bool",
				count: "int",
				vec: "string[]",
				nested: "string[][]",
			},
		},
		{ key: "AC_beta", family: "AC", fields: { num: "int" } },
	],
};
const manifestPath = join(OUT, "admission.manifest.json");
writeFileSync(manifestPath, `${JSON.stringify(MANIFEST, null, 2)}\n`);
const manifestSha = sha(readFileSync(manifestPath));

// ------------------------------------------------------------------ children

const FIX_SHA = sha(readFileSync(FIX));
interface ChildRun {
	role: string;
	rowsPath: string;
	stdoutPath: string;
	stderrPath: string;
	rows: string;
	receipt: Record<string, unknown>;
}

const childRuns: ChildRun[] = [];
for (const role of ["runtime-core", "runtime-receiving", "oracle"]) {
	const started = Date.now();
	const r = spawnSync(process.execPath, [FIX, role], {
		encoding: "utf8",
		maxBuffer: 16 * 1024 * 1024,
		timeout: 120000,
	});
	const stdout = r.stdout ?? "";
	const stderr = r.stderr ?? "";
	const kept = stdout.split("\n").filter((l) => l.trim() !== "");
	const rows = kept.length === 0 ? "" : `${kept.join("\n")}\n`;
	const base = join(OUT, role);
	writeFileSync(`${base}.stdout.txt`, stdout);
	writeFileSync(`${base}.stderr.txt`, stderr);
	writeFileSync(`${base}.rows.jsonl`, rows);
	const kind =
		role === "runtime-core"
			? "c6-admission-fixture-core"
			: role === "runtime-receiving"
				? "c6-admission-fixture-receiving"
				: "c6-admission-fixture-oracle";
	childRuns.push({
		role,
		rowsPath: `${base}.rows.jsonl`,
		stdoutPath: `${base}.stdout.txt`,
		stderrPath: `${base}.stderr.txt`,
		rows,
		receipt: {
			kind,
			role,
			qualification: "qualifying",
			executable: process.execPath,
			argv: [FIX, role],
			route: "bun <C6 admission-layer control fixture child>",
			runId: `c6-admission-fixture-run:${process.pid}:${started}`,
			invocationId: `${role}:${process.pid}:${started}:${Math.random().toString(36).slice(2, 10)}`,
			exit: r.status,
			signal: r.signal ?? null,
			error: r.error ? String(r.error) : null,
			timedOut: false,
			elapsedMs: Date.now() - started,
			emissionCount: kept.length,
			rowsPath: `${base}.rows.jsonl`,
			stdoutPath: `${base}.stdout.txt`,
			stderrPath: `${base}.stderr.txt`,
			transportDecode: "bun-jsonl-stdout",
			rowsSha256: sha(rows),
			stdoutSha256: sha(stdout),
			stderrSha256: sha(stderr),
			sources: [{ path: FIX, sha256: FIX_SHA }],
		},
	});
}

const EXPECTATION = {
	act: ACT,
	schemaVersion: "ace02c6.expectation/1",
	mode: "qualifying",
	qualification:
		"ADMISSION-LAYER CONTROL FIXTURE expectation — not qualifying production evidence",
	subject: { head: HEAD, tree: TREE },
	manifest: { path: manifestPath, sha256: manifestSha },
	checker: { path: C5, sha256: sha(readFileSync(C5)) },
	c6Admission: { path: C6, sha256: sha(readFileSync(C6)) },
	runner: {
		path: "tools/formal-verification/verification/ace02c6.admission-controls.ts",
		sha256: sha(
			readFileSync(
				"tools/formal-verification/verification/ace02c6.admission-controls.ts",
			),
		),
	},
	roles: {
		"runtime-core": {
			kind: "c6-admission-fixture-core",
			executable: process.execPath,
			argv: [FIX, "runtime-core"],
			route: "bun <C6 admission-layer control fixture child>",
			sources: [{ path: FIX, sha256: FIX_SHA }],
			ownsKeys: ["AC_alpha"],
			rowsFile: resolve(join(OUT, "runtime-core.rows.jsonl")),
		},
		"runtime-receiving": {
			kind: "c6-admission-fixture-receiving",
			executable: process.execPath,
			argv: [FIX, "runtime-receiving"],
			route: "bun <C6 admission-layer control fixture child>",
			sources: [{ path: FIX, sha256: FIX_SHA }],
			ownsKeys: ["AC_beta"],
			rowsFile: resolve(join(OUT, "runtime-receiving.rows.jsonl")),
		},
		oracle: {
			kind: "c6-admission-fixture-oracle",
			executable: process.execPath,
			argv: [FIX, "oracle"],
			route: "bun <C6 admission-layer control fixture child>",
			sources: [{ path: FIX, sha256: FIX_SHA }],
			ownsKeys: ["AC_alpha", "AC_beta"],
			rowsFile: resolve(join(OUT, "oracle.rows.jsonl")),
		},
	},
};
const expectationPath = join(OUT, "admission.expectation.json");
writeFileSync(expectationPath, `${JSON.stringify(EXPECTATION, null, 2)}\n`);

const receiptsBase = {
	act: ACT,
	schemaVersion: "ace02c6.receipts/1",
	mode: "qualifying",
	qualification: "ADMISSION-LAYER CONTROL FIXTURE receipts",
	subject: { head: HEAD, tree: TREE },
	manifest: { path: manifestPath, sha256: manifestSha },
	checker: { path: C5, sha256: sha(readFileSync(C5)) },
	children: childRuns.map((c) => c.receipt),
};
const receiptsPath = join(OUT, "admission.receipts.json");
writeFileSync(receiptsPath, `${JSON.stringify(receiptsBase, null, 2)}\n`);

// ------------------------------------------------------- C6 entrypoint runner

interface ControlResult {
	control: string;
	expectExitZero: boolean;
	exit: number | null;
	normalPass: boolean | null;
	admissionErrorCount: number | null;
	firstAdmissionError: string | null;
	exitMatchesExpectation: boolean;
}

const results: ControlResult[] = [];

function c6Run(
	name: string,
	expectationFile: string,
	receiptsFile: string,
	manifestFile: string,
	coreFile: string,
	recvFile: string,
	oracleFile: string,
	c6File: string,
	expectExitZero: boolean,
): void {
	const verdictPath = join(CTRL, `${name}.verdict.json`);
	const r = spawnSync(
		process.execPath,
		[
			c6File,
			"--expectation",
			expectationFile,
			"--receipts",
			receiptsFile,
			"--manifest",
			manifestFile,
			"--runtime",
			coreFile,
			"--runtime",
			recvFile,
			"--oracle",
			oracleFile,
			"--mode",
			"qualifying",
			"--verdict",
			verdictPath,
		],
		{ encoding: "utf8", maxBuffer: 32 * 1024 * 1024, timeout: 300000 },
	);
	let normalPass: boolean | null = null;
	let admissionErrorCount: number | null = null;
	let firstAdmissionError: string | null = null;
	if (existsSync(verdictPath)) {
		try {
			const v = JSON.parse(readFileSync(verdictPath, "utf8")) as {
				normalPass?: boolean;
				admission?: {
					admissionErrorCount?: number;
					admissionErrors?: string[];
				};
			};
			normalPass = v.normalPass ?? null;
			admissionErrorCount = v.admission?.admissionErrorCount ?? null;
			firstAdmissionError = v.admission?.admissionErrors?.[0] ?? null;
		} catch {
			normalPass = null;
		}
	}
	results.push({
		control: name,
		expectExitZero,
		exit: r.status,
		normalPass,
		admissionErrorCount,
		firstAdmissionError,
		exitMatchesExpectation: (r.status === 0) === expectExitZero,
	});
}

const corePath = join(OUT, "runtime-core.rows.jsonl");
const recvPath = join(OUT, "runtime-receiving.rows.jsonl");
const oraclePath = join(OUT, "oracle.rows.jsonl");

function writeCtrl(name: string, suffix: string, text: string): string {
	const p = join(CTRL, `${name}.${suffix}`);
	writeFileSync(p, text);
	return p;
}

const baseReceiptsText = readFileSync(receiptsPath, "utf8");
const baseExpectationText = readFileSync(expectationPath, "utf8");

function mutateReceipts(fn: (r: Record<string, unknown>) => void): string {
	const copy = JSON.parse(baseReceiptsText) as Record<string, unknown>;
	fn(copy);
	return `${JSON.stringify(copy, null, 2)}\n`;
}
function mutateExpectation(fn: (r: Record<string, unknown>) => void): string {
	const copy = JSON.parse(baseExpectationText) as Record<string, unknown>;
	fn(copy);
	return `${JSON.stringify(copy, null, 2)}\n`;
}
const childrenOf = (r: Record<string, unknown>) =>
	r.children as Array<Record<string, unknown>>;

// ---- GREEN: the legitimate fixture must be accepted --------------------
c6Run(
	"green",
	expectationPath,
	receiptsPath,
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	true,
);

// ---- further C6 admission negatives ------------------------------------
c6Run(
	"red-extra-source",
	expectationPath,
	writeCtrl(
		"red-extra-source",
		"receipts.json",
		mutateReceipts((r) => {
			const c = childrenOf(r)[0]!;
			c.sources = [
				...(c.sources as Array<Record<string, unknown>>),
				{ path: C5, sha256: sha(readFileSync(C5)) },
			];
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-duplicate-source",
	expectationPath,
	writeCtrl(
		"red-duplicate-source",
		"receipts.json",
		mutateReceipts((r) => {
			const c = childrenOf(r)[0]!;
			const s = (c.sources as Array<Record<string, unknown>>)[0]!;
			c.sources = [s, s];
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-wrong-source-digest",
	expectationPath,
	writeCtrl(
		"red-wrong-source-digest",
		"receipts.json",
		mutateReceipts((r) => {
			const c = childrenOf(r)[0]!;
			(c.sources as Array<Record<string, unknown>>)[0]!.sha256 = "0".repeat(64);
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-wrong-kind",
	expectationPath,
	writeCtrl(
		"red-wrong-kind",
		"receipts.json",
		mutateReceipts((r) => {
			childrenOf(r)[1]!.kind = "c6-admission-fixture-core";
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-uncommitted-source",
	expectationPath,
	writeCtrl(
		"red-uncommitted-source",
		"receipts.json",
		mutateReceipts((r) => {
			const c = childrenOf(r)[0]!;
			c.sources = [{ path: manifestPath, sha256: manifestSha }];
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-stale-subject",
	expectationPath,
	writeCtrl(
		"red-stale-subject",
		"receipts.json",
		mutateReceipts((r) => {
			r.subject = { head: "0".repeat(40), tree: TREE };
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-wrong-occurrence",
	expectationPath,
	writeCtrl(
		"red-wrong-occurrence",
		"receipts.json",
		mutateReceipts((r) => {
			// the receiving child claims the CORE rows file (foreign occurrence)
			const c = childrenOf(r)[1]!;
			c.rowsPath = corePath;
			c.stdoutPath = childRuns[0]!.stdoutPath;
			c.stderrPath = childRuns[0]!.stderrPath;
			c.rowsSha256 = sha(readFileSync(corePath));
			c.stdoutSha256 = sha(readFileSync(childRuns[0]!.stdoutPath));
			c.stderrSha256 = sha(readFileSync(childRuns[0]!.stderrPath));
			c.emissionCount = 1;
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-child-nonzero-exit",
	expectationPath,
	writeCtrl(
		"red-child-nonzero-exit",
		"receipts.json",
		mutateReceipts((r) => {
			childrenOf(r)[2]!.exit = 1;
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-partial-emission",
	expectationPath,
	writeCtrl(
		"red-partial-emission",
		"receipts.json",
		mutateReceipts((r) => {
			childrenOf(r)[2]!.emissionCount = 5;
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-duplicate-invocation",
	expectationPath,
	writeCtrl(
		"red-duplicate-invocation",
		"receipts.json",
		mutateReceipts((r) => {
			const cs = childrenOf(r);
			cs[1]!.invocationId = cs[0]!.invocationId;
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-stale-manifest-sha",
	expectationPath,
	writeCtrl(
		"red-stale-manifest-sha",
		"receipts.json",
		mutateReceipts((r) => {
			(r.manifest as Record<string, unknown>).sha256 = "0".repeat(64);
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);

// ---- W1b: the three C5 false accepts, reproduced on isolated fixtures --
// (a) incorrect declared child executable + argv
c6Run(
	"red-wrong-executable",
	expectationPath,
	writeCtrl(
		"red-wrong-executable",
		"receipts.json",
		mutateReceipts((r) => {
			childrenOf(r)[0]!.executable = "/bin/sh";
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-wrong-argv",
	expectationPath,
	writeCtrl(
		"red-wrong-argv",
		"receipts.json",
		mutateReceipts((r) => {
			const c = childrenOf(r)[0]!;
			c.argv = [FIX, "runtime-receiving"]; // substituted role (order/value)
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
// (b) empty source roster
c6Run(
	"red-empty-source-roster",
	expectationPath,
	writeCtrl(
		"red-empty-source-roster",
		"receipts.json",
		mutateReceipts((r) => {
			childrenOf(r)[0]!.sources = [];
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
c6Run(
	"red-empty-source-roster-oracle",
	expectationPath,
	writeCtrl(
		"red-empty-source-roster-oracle",
		"receipts.json",
		mutateReceipts((r) => {
			childrenOf(r)[2]!.sources = [];
		}),
	),
	manifestPath,
	corePath,
	recvPath,
	oraclePath,
	C6,
	false,
);
// (c) relabeled historical C5 selfqualification fixture
const selfqualManifest = JSON.parse(
	readFileSync(join(C5SELF, "selfqual.manifest.json"), "utf8"),
) as Record<string, unknown>;
const selfqualRelabeledManifest = {
	...selfqualManifest,
	mode: "qualifying",
	declaredEntryCount: 6,
	declaredKeyCount: 2,
};
const selfqualRelabeledManifestPath = writeCtrl(
	"red-relabeled-selfqual",
	"manifest.json",
	`${JSON.stringify(selfqualRelabeledManifest, null, 2)}\n`,
);
const selfqualReceipts = JSON.parse(
	readFileSync(join(C5SELF, "selfqual.receipts.json"), "utf8"),
) as Record<string, unknown>;
const relabeledSelfqual = JSON.parse(
	JSON.stringify(selfqualReceipts),
) as Record<string, unknown>;
relabeledSelfqual.mode = "qualifying";
relabeledSelfqual.qualification =
	"relabeled historical selfqualification fixture";
relabeledSelfqual.subject = { head: HEAD, tree: TREE };
(relabeledSelfqual.manifest as Record<string, unknown>).sha256 = sha(
	readFileSync(selfqualRelabeledManifestPath),
);
for (const c of relabeledSelfqual.children as Array<Record<string, unknown>>) {
	c.qualification = "qualifying";
	c.kind = String(c.kind).replace("selfqual-", "relabeled-");
	const argv = (c.argv as string[]).map((a) =>
		a.replace("selfqual", "relabeled"),
	);
	c.argv = argv;
	c.route = "bun <relabeled historical selfqualification fixture>";
}
c6Run(
	"red-relabeled-selfqual",
	expectationPath,
	writeCtrl(
		"red-relabeled-selfqual",
		"receipts.json",
		`${JSON.stringify(relabeledSelfqual, null, 2)}\n`,
	),
	selfqualRelabeledManifestPath,
	join(C5SELF, "runtime-core.rows.jsonl"),
	join(C5SELF, "runtime-receiving.rows.jsonl"),
	join(C5SELF, "oracle.rows.jsonl"),
	C6,
	false,
);

// ------------------------------------------------------- necessity ablations
// Each guard site is ablated in an isolated COPY of the C6 entrypoint and the
// corresponding invalid control must then be ACCEPTED (exit 0), proving the
// site is load-bearing for that rejection. The copy is restored byte-identically
// and the control must be rejected again.

interface AblationEdit {
	site: string;
	replacement: string;
}

interface AblationSpec {
	label: string;
	/** One site = a single-site necessity ablation; several = a guard cluster. */
	edits: AblationEdit[];
	necessityClass: string;
	control: () => {
		expectationFile: string;
		receiptsFile: string;
		manifestFile: string;
		coreFile: string;
		recvFile: string;
		oracleFile: string;
	};
}

const ablationDir = join(OUT, "ablation");
mkdirSync(ablationDir, { recursive: true });
const originalC6 = readFileSync(C6, "utf8");
const ablationPath = join(
	ablationDir,
	"ace02c6.qualifying-admission.ablation.ts",
);

const ablations: AblationSpec[] = [
	{
		label: "ablate-executable-identity",
		necessityClass: "single-site necessary",
		edits: [
			{
				site: `\tif (executable !== exp.executable) {\n\t\terrors.push(\`\${tag} executable "\${executable}" != expected "\${exp.executable}"\`);\n\t}`,
				replacement: "\tif (executable !== exp.executable) void executable;",
			},
		],
		control: () => ({
			expectationFile: expectationPath,
			receiptsFile: join(CTRL, "red-wrong-executable.receipts.json"),
			manifestFile: manifestPath,
			coreFile: corePath,
			recvFile: recvPath,
			oracleFile: oraclePath,
		}),
	},
	{
		// The empty-roster rejection is doubly guarded: the explicit
		// `sourcesNode.length === 0` check AND the exact-roster-length check
		// both reject an empty roster, so NEITHER single site is independently
		// necessary. The cluster ablation removes both and reports the honest
		// class rather than a single-site necessity claim.
		label: "ablate-empty-source-roster-cluster",
		necessityClass:
			"guard-cluster necessary (redundant guards: neither single site suffices)",
		edits: [
			{
				site: `\t} else if (sourcesNode.length === 0) {`,
				replacement: "\t} else if (false) {",
			},
			{
				site: `\t\tif (sourcesNode.length !== exp.sources.length) {`,
				replacement: "\t\tif (false) {",
			},
		],
		control: () => ({
			expectationFile: expectationPath,
			receiptsFile: join(CTRL, "red-empty-source-roster-oracle.receipts.json"),
			manifestFile: manifestPath,
			coreFile: corePath,
			recvFile: recvPath,
			oracleFile: oraclePath,
		}),
	},
	{
		label: "ablate-argv-identity",
		necessityClass: "single-site necessary",
		edits: [
			{
				site: `\t\tif ((argv[a] ?? null) !== (exp.argv[a] ?? null)) {`,
				replacement:
					"\t\tif (false && (argv[a] ?? null) !== (exp.argv[a] ?? null)) {",
			},
		],
		control: () => ({
			expectationFile: expectationPath,
			receiptsFile: join(CTRL, "red-wrong-argv.receipts.json"),
			manifestFile: manifestPath,
			coreFile: corePath,
			recvFile: recvPath,
			oracleFile: oraclePath,
		}),
	},
];

interface AblationFinding {
	label: string;
	necessityClass: string;
	editCount: number;
	ablationSha256: string;
	ablatedExit: number | null;
	restoredExit: number | null;
	restoreByteIdentical: boolean;
	necessaryIf: string;
}

const ablationFindings: AblationFinding[] = [];

function runAblationAt(label: string, spec: AblationSpec): AblationFinding {
	let ablated = originalC6;
	for (const e of spec.edits) {
		const next = ablated.replace(e.site, e.replacement);
		if (next === ablated)
			throw new Error(`ablation site not found for ${label}`);
		ablated = next;
	}
	if (ablated === originalC6)
		throw new Error(`ablation made no change for ${label}`);
	writeFileSync(ablationPath, ablated);
	const ctl = spec.control();
	const runAt = (file: string, tag: string): number | null => {
		const r = spawnSync(
			process.execPath,
			[
				file,
				"--expectation",
				ctl.expectationFile,
				"--receipts",
				ctl.receiptsFile,
				"--manifest",
				ctl.manifestFile,
				"--runtime",
				ctl.coreFile,
				"--runtime",
				ctl.recvFile,
				"--oracle",
				ctl.oracleFile,
				"--mode",
				"qualifying",
				"--verdict",
				join(ablationDir, `${label}.${tag}.verdict.json`),
			],
			{ encoding: "utf8", maxBuffer: 32 * 1024 * 1024, timeout: 300000 },
		);
		return r.status;
	};
	const ablatedExit = runAt(ablationPath, "ablated");
	// restore byte-identically
	writeFileSync(ablationPath, readFileSync(C6));
	const restoreByteIdentical =
		sha(readFileSync(ablationPath)) === sha(readFileSync(C6));
	if (!restoreByteIdentical)
		throw new Error(`ablation restore not byte-identical for ${label}`);
	const restoredExit = runAt(ablationPath, "restored");
	return {
		label,
		necessityClass: spec.necessityClass,
		editCount: spec.edits.length,
		ablationSha256: sha(readFileSync(ablationPath)),
		ablatedExit,
		restoredExit,
		restoreByteIdentical,
		necessaryIf: "ablated exit 0 and restored exit nonzero",
	};
}

for (const spec of ablations) {
	ablationFindings.push(runAblationAt(spec.label, spec));
}

// ------------------------------------------------------------------- summary

const summary = {
	act: ACT,
	kind: "ace02c6.admission-controls/1",
	qualification:
		"ADMISSION-LAYER CONTROL FIXTURES ONLY — no qualifying production or oracle evidence",
	subject: { head: HEAD, tree: TREE },
	manifestSha256: manifestSha,
	c6EntrypointSha256: sha(readFileSync(C6)),
	c5CheckerSha256: sha(readFileSync(C5)),
	controlCount: results.length,
	allExpectationsMet: results.every((r) => r.exitMatchesExpectation),
	controls: results,
	ablations: ablationFindings,
	allAblationsNecessary: ablationFindings.every(
		(a) =>
			a.ablatedExit === 0 && a.restoredExit !== 0 && a.restoreByteIdentical,
	),
};
writeFileSync(
	join(OUT, "admission-controls.json"),
	`${JSON.stringify(summary, null, 2)}\n`,
);
process.stdout.write(
	`${JSON.stringify({
		runner: "admission-controls",
		out: OUT,
		controls: results.length,
		allExpectationsMet: summary.allExpectationsMet,
		greenExit: results.find((r) => r.control === "green")?.exit ?? null,
		allAblationsNecessary: summary.allAblationsNecessary,
		ablationExits: ablationFindings.map((a) => [
			a.label,
			a.ablatedExit,
			a.restoredExit,
		]),
	})}\n`,
);
if (!summary.allExpectationsMet || !summary.allAblationsNecessary)
	process.exitCode = 1;
