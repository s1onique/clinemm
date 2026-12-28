/**
 * ACT-CLINEMM-ACE-02-C5 W1c — SELFQUALIFICATION-ONLY machinery qualification
 * for the total C5 checker.
 *
 * Spawns the three real selfqualification child processes (fresh invocation
 * ids), writes their unedited raw stdout/stderr and the documented transport
 * decode (rows), builds the selfqual receipts, runs the total checker GREEN and
 * then runs the negative control table plus the one-site totality ablation.
 *
 * This is machinery qualification ONLY. No row here is qualifying production or
 * oracle evidence.
 *
 * Usage: bun ace02c5.selfqual.runner.ts [outDir]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const ACT = "ACT-CLINEMM-ACE-02-C5-COMPARATOR-TOTALITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01";
const OUT = resolve(
	process.argv[2] ??
		`.factory/evidence/${ACT}/w1/selfqual`,
);
const CHECKER = "tools/formal-verification/verification/ace02c5.strict-comparator.ts";
const CHILD = "tools/formal-verification/verification/ace02c5.selfqual.child.ts";
const CTRL = join(OUT, "ctrl");

mkdirSync(CTRL, { recursive: true });

const MANIFEST = {
	act: ACT,
	schemaVersion: "ace02c5.manifest/1",
	mode: "selfqual",
	qualification: "selfqualification-only machinery fixture; not qualifying evidence",
	declaredEntryCount: 6,
	declaredKeyCount: 2,
	rows: [
		{
			key: "SQ_alpha",
			family: "SQ",
			fields: {
				kind: "string",
				flag: "bool",
				count: "int",
				vec: "string[]",
				nested: "string[][]",
			},
		},
		{ key: "SQ_beta", family: "SQ", fields: { num: "int" } },
	],
};
const manifestPath = join(OUT, "selfqual.manifest.json");
writeFileSync(manifestPath, `${JSON.stringify(MANIFEST, null, 2)}\n`);
const manifestSha = sha(readFileSync(manifestPath));
const checkerSha = sha(readFileSync(CHECKER));

interface ChildRun {
	receipt: Record<string, unknown>;
	rows: string;
}

const childRuns: ChildRun[] = [];
for (const role of ["runtime-core", "runtime-receiving", "oracle"]) {
	const started = Date.now();
	const invocationId = `${role}:${process.pid}:${started}:${Math.random().toString(36).slice(2, 10)}`;
	const r = spawnSync(process.execPath, [CHILD, role], {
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
			? "selfqual-core"
			: role === "runtime-receiving"
				? "selfqual-receiving"
				: "selfqual-oracle";
	childRuns.push({
		rows,
		receipt: {
			kind,
			role,
			qualification: "selfqualification",
			executable: process.execPath,
			argv: [CHILD, role],
			route: "bun <selfqual child> (selfqualification only)",
			runId: `selfqual-run:${process.pid}:${started}`,
			invocationId,
			exit: r.status,
			signal: r.signal ?? null,
			error: r.error ? String(r.error) : null,
			timedOut: r.error ? String(r.error).includes("ETIMEDOUT") : false,
			elapsedMs: Date.now() - started,
			emissionCount: kept.length,
			rowsPath: `${base}.rows.jsonl`,
			stdoutPath: `${base}.stdout.txt`,
			stderrPath: `${base}.stderr.txt`,
			transportDecode: "bun-jsonl-stdout",
			rowsSha256: sha(rows),
			stdoutSha256: sha(stdout),
			stderrSha256: sha(stderr),
			sources: [{ path: CHILD, sha256: sha(readFileSync(CHILD)) }],
		},
	});
}

const receipts = {
	act: ACT,
	schemaVersion: "ace02c5.receipts/1",
	mode: "selfqual",
	qualification: "selfqualification-only machinery receipts",
	manifest: { path: manifestPath, sha256: manifestSha },
	checker: { path: CHECKER, sha256: checkerSha },
	children: childRuns.map((c) => c.receipt),
};
const receiptsPath = join(OUT, "selfqual.receipts.json");
writeFileSync(receiptsPath, `${JSON.stringify(receipts, null, 2)}\n`);

const runtimeCorePath = join(OUT, "runtime-core.rows.jsonl");
const runtimeRecvPath = join(OUT, "runtime-receiving.rows.jsonl");
const oraclePath = join(OUT, "oracle.rows.jsonl");

function runChecker(name: string, argv: string[]): Record<string, unknown> {
	const r = spawnSync(process.execPath, [CHECKER, ...argv], {
		encoding: "utf8",
		maxBuffer: 16 * 1024 * 1024,
		timeout: 120000,
	});
	const verdictPath = join(CTRL, `${name}.verdict.json`);
	let verdict: unknown = null;
	try {
		verdict = JSON.parse(readFileSync(verdictPath, "utf8"));
	} catch {
		verdict = null;
	}
	const parsed = verdict as { admission?: { admissionErrors?: string[] }; normalPass?: boolean } | null;
	return {
		control: name,
		exit: r.status,
		stdout: (r.stdout ?? "").trim(),
		normalPass: parsed?.normalPass ?? null,
		firstAdmissionError: parsed?.admission?.admissionErrors?.[0] ?? null,
		admissionErrorCount: parsed?.admission?.admissionErrors?.length ?? null,
	};
}

// ---------------------------------------------------------------- controls

const baseOracle = readFileSync(oraclePath, "utf8");
const baseCore = readFileSync(runtimeCorePath, "utf8");
const baseRecv = readFileSync(runtimeRecvPath, "utf8");
const baseReceipts = readFileSync(receiptsPath, "utf8");
const results: Array<Record<string, unknown>> = [];

function writeCtrl(name: string, suffix: string, text: string): string {
	const p = join(CTRL, `${name}.${suffix}`);
	writeFileSync(p, text);
	return p;
}

interface Mutation {
	oracle?: string;
	core?: string;
	recv?: string;
	receipts?: string;
	manifest?: string;
	mode?: string;
}

function control(name: string, mutate: Mutation, expectExitZero = false): void {
	const oracle =
		mutate.oracle === undefined ? oraclePath : writeCtrl(name, "oracle.jsonl", mutate.oracle);
	const core = mutate.core === undefined ? runtimeCorePath : writeCtrl(name, "core.jsonl", mutate.core);
	const recv = mutate.recv === undefined ? runtimeRecvPath : writeCtrl(name, "recv.jsonl", mutate.recv);
	const receipt =
		mutate.receipts === undefined ? receiptsPath : writeCtrl(name, "receipts.json", mutate.receipts);
	const manifest =
		mutate.manifest === undefined ? manifestPath : writeCtrl(name, "manifest.json", mutate.manifest);
	const r = runChecker(name, [
		"--manifest",
		manifest,
		"--runtime",
		core,
		"--runtime",
		recv,
		"--oracle",
		oracle,
		"--receipts",
		receipt,
		"--mode",
		mutate.mode ?? "selfqual",
		"--verdict",
		join(CTRL, `${name}.verdict.json`),
	]);
	const exitZero = r.exit === 0;
	results.push({ ...r, expectExitZero, exitMatchesExpectation: exitZero === expectExitZero });
}

function dropLine(text: string, needle: string): string {
	return text
		.split("\n")
		.filter((l) => !l.includes(needle))
		.join("\n");
}

function mutateReceipts(fn: (r: Record<string, unknown>) => void): string {
	const copy = JSON.parse(baseReceipts) as Record<string, unknown>;
	fn(copy);
	return `${JSON.stringify(copy, null, 2)}\n`;
}

// GREEN: complete selfqualification fixture with real child receipts
control("green", {}, true);

// totality negatives
control("red-empty-oracle", { oracle: "" });
control("red-missing-oracle-field", { oracle: dropLine(baseOracle, '"field":"count"') });
control("red-extra-oracle-field", {
	oracle: `${baseOracle}${JSON.stringify({ key: "SQ_alpha", field: "zzz", value: "x" })}\n`,
});
control("red-duplicate-oracle-row-identical", {
	oracle: `${baseOracle}${baseOracle.split("\n")[0] ?? ""}\n`,
});
control("red-oracle-missing-value", {
	oracle: `${dropLine(baseOracle, '"field":"count"')}${JSON.stringify({ key: "SQ_alpha", field: "count" })}\n`,
});
// typed value negatives
control("red-oracle-bool-as-int", {
	oracle: baseOracle.replace(
		JSON.stringify({ key: "SQ_alpha", field: "count", value: 2 }),
		JSON.stringify({ key: "SQ_alpha", field: "count", value: true }),
	),
});
control("red-oracle-float-as-int", {
	oracle: baseOracle.replace(
		JSON.stringify({ key: "SQ_alpha", field: "count", value: 2 }),
		'{"key":"SQ_alpha","field":"count","value":2.0}',
	),
});
control("red-oracle-vector-order", {
	oracle: baseOracle.replace(JSON.stringify(["a", "b"]), JSON.stringify(["b", "a"])),
});
control("red-oracle-nested-shape", {
	oracle: baseOracle.replace(JSON.stringify([["a"], ["b", "c"]]), JSON.stringify(["a", "b", "c"])),
});
control("red-oracle-absent-null", {
	oracle: baseOracle.replace(
		JSON.stringify({ key: "SQ_alpha", field: "kind", value: "ask" }),
		'{"key":"SQ_alpha","field":"kind","value":null}',
	),
});

// strict JSON duplicate decoded property negatives (literal and escaped)
control("red-duplicate-property-literal", {
	oracle: `${dropLine(baseOracle, '"field":"count"')}${'{"key":"SQ_alpha","field":"count","value":2,"value":2}'}\n`,
});
control("red-duplicate-property-escaped", {
	oracle: `${dropLine(baseOracle, '"field":"count"')}${'{"key":"SQ_alpha","field":"count","val\\u0075e":2,"value":2}'}\n`,
});

// runtime negatives
control("red-runtime-missing-field", { core: baseCore.replace('"count":2,', "") });
control("red-runtime-extra-row", {
	recv: `${baseRecv}${JSON.stringify({ key: "SQ_gamma", family: "SQ", fields: { num: 1 } })}\n`,
});
control("red-runtime-duplicate-row", { recv: `${baseRecv}${baseRecv}` });
control("red-runtime-wrong-type", { core: baseCore.replace('"count":2', '"count":"2"') });

// receipt negatives
control("red-receipt-missing-child", {
	receipts: mutateReceipts((r) => {
		(r.children as unknown[]).pop();
	}),
});
control("red-receipt-nonzero-exit", {
	receipts: mutateReceipts((r) => {
		(r.children as Array<Record<string, unknown>>)[2]!.exit = 1;
	}),
});
control("red-receipt-duplicate-invocation", {
	receipts: mutateReceipts((r) => {
		const c = r.children as Array<Record<string, unknown>>;
		c[1]!.invocationId = c[0]!.invocationId;
	}),
});
control("red-receipt-stale-manifest-sha", {
	receipts: mutateReceipts((r) => {
		(r.manifest as Record<string, unknown>).sha256 = "0".repeat(64);
	}),
});
control("red-receipt-stale-rows-sha", {
	receipts: mutateReceipts((r) => {
		(r.children as Array<Record<string, unknown>>)[2]!.rowsSha256 = "0".repeat(64);
	}),
});
control("red-receipt-rows-not-stdout-decode", {
	receipts: mutateReceipts((r) => {
		const c = (r.children as Array<Record<string, unknown>>)[0]!;
		c.rowsPath = oraclePath;
		c.rowsSha256 = sha(baseOracle);
		c.emissionCount = 6;
	}),
});

// a selfqualification child may never satisfy qualifying mode
control("red-selfqual-receipts-in-qualifying-mode", { mode: "qualifying" });

// the original C4 real panel is rejected as incomplete by the total contract
const C4 = ".factory/evidence/ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01";
control("red-c4-real-panel-incomplete", {
	manifest: readFileSync("tools/formal-verification/verification/ace02c4.manifest.json", "utf8"),
	core: readFileSync(`${C4}/w1/core-panel-capture.jsonl`, "utf8"),
	recv: readFileSync(`${C4}/w1/receiving-panel-capture.jsonl`, "utf8"),
	oracle: readFileSync(`${C4}/w3/ace02c4-oracle.jsonl`, "utf8"),
	receipts: baseReceipts,
});

// ------------------------------------------- one-site totality ablation (W1c)
// The totality guard is the single admission push for declared entries that
// the oracle does not emit. Removing ONLY that site must reproduce the C4 Q1
// false accept (empty oracle -> normalPass true, exit 0). The ablation copy is
// then restored byte-identically and the negative must be rejected again.
const ablationDir = join(OUT, "ablation");
mkdirSync(ablationDir, { recursive: true });
const ablationPath = join(ablationDir, "ace02c5.strict-comparator.ablation.ts");
const originalChecker = readFileSync(CHECKER, "utf8");
const guardSite =
	"\tfor (const n of missingInOracle.slice(0, 20)) admissionErrors.push(`totality: oracle is missing declared entry ${n}`);";
const ablatedChecker = originalChecker.replace(
	guardSite,
	"\tfor (const n of missingInOracle.slice(0, 20)) void n;",
);
if (ablatedChecker === originalChecker) {
	throw new Error("ablation site not found in checker source");
}
writeFileSync(ablationPath, ablatedChecker);
const emptyOraclePath = writeCtrl("red-empty-oracle", "oracle.jsonl", "");

function runAblation(label: string): Record<string, unknown> {
	const verdictPath = join(ablationDir, `${label}.verdict.json`);
	const r = spawnSync(
		process.execPath,
		[
			ablationPath,
			"--manifest",
			manifestPath,
			"--runtime",
			runtimeCorePath,
			"--runtime",
			runtimeRecvPath,
			"--oracle",
			emptyOraclePath,
			"--mode",
			"selfqual",
			"--verdict",
			verdictPath,
		],
		{ encoding: "utf8", maxBuffer: 16 * 1024 * 1024, timeout: 120000 },
	);
	let normalPass: unknown = null;
	try {
		normalPass = (JSON.parse(readFileSync(verdictPath, "utf8")) as { normalPass?: unknown }).normalPass;
	} catch {
		normalPass = null;
	}
	return {
		stage: label,
		ablationSha256: sha(readFileSync(ablationPath)),
		exit: r.status,
		stdout: (r.stdout ?? "").trim(),
		normalPass,
	};
}

const ablationFindings: Array<Record<string, unknown>> = [];
ablationFindings.push(runAblation("ablated-empty-oracle"));
copyFileSync(CHECKER, ablationPath);
const restoredSha = sha(readFileSync(ablationPath));
const restoredOriginalSha = sha(readFileSync(CHECKER));
if (restoredSha !== restoredOriginalSha) throw new Error("ablation restore is not byte-identical");
ablationFindings.push(runAblation("restored-empty-oracle"));

const summary = {
	act: ACT,
	mode: "selfqualification-only",
	manifestSha256: manifestSha,
	checkerSha256: checkerSha,
	controlCount: results.length,
	allExpectationsMet: results.every((r) => r.exitMatchesExpectation === true),
	green: results.find((r) => r.control === "green") ?? null,
	controls: results,
	ablation: {
		site: guardSite,
		restoreByteIdentical: restoredSha === restoredOriginalSha,
		restoredSha256: restoredSha,
		findings: ablationFindings,
	},
};
writeFileSync(join(OUT, "selfqual-controls.json"), `${JSON.stringify(summary, null, 2)}\n`);
process.stdout.write(
	`${JSON.stringify({
		runner: "selfqual",
		out: OUT,
		controls: results.length,
		allExpectationsMet: summary.allExpectationsMet,
		greenExit: summary.green ? summary.green.exit : null,
		ablationExits: ablationFindings.map((f) => f.exit),
	})}\n`,
);
if (!summary.allExpectationsMet) process.exitCode = 1;
