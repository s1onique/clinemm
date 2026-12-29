/**
 * ACT-CLINEMM-ACE-02-C8 W2b — compiled-oracle capture runner.
 *
 * Spawns the REAL compiled Dafny child
 * (`dafny run --target:py --main-method C8Oracle ace02c8.occurrence-adapter.dfy`),
 * writes its actual stdout to a rows file and records a receipt (exit, signal,
 * timeout, measured emission count, sha256 of rows/stdout/stderr, source
 * digests). It never fabricates or rewrites the child's output.
 *
 * Usage: bun ace02c8.oracle-runner.ts <outRowsJsonl> <receiptJson>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [, , OUT, RECEIPT] = process.argv;
const MODEL =
	"tools/formal-verification/verification/ace02c8.occurrence-adapter.dfy";
const INCLUDED_C5 =
	"tools/formal-verification/verification/ace02c5.correspondence-harness.dfy";
const INCLUDED_C2 =
	"tools/formal-verification/verification/ace02c2.argv-authorization.dfy";

const sha = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");

const argv = ["run", "--target:py", "--main-method", "C8Oracle", MODEL];

const started = Date.now();
const child = spawnSync("dafny", argv, {
	encoding: "utf8",
	maxBuffer: 32 * 1024 * 1024,
	timeout: 900000,
});
const elapsedMs = Date.now() - started;
const stdout = child.stdout ?? "";
const stderr = child.stderr ?? "";

// The compiled child prints one JSON row per (key, field). The verifier emits
// its own "Dafny program verifier finished..." line; row lines begin with '{'.
const rowLines = stdout.split("\n").filter((l) => l.trim().startsWith("{"));
const jsonl = rowLines.length === 0 ? "" : `${rowLines.join("\n")}\n`;
if (OUT !== undefined && OUT !== "") writeFileSync(OUT, jsonl, "utf8");

const keys = new Set<string>();
let malformed = 0;
for (const line of rowLines) {
	try {
		const r = JSON.parse(line) as { key?: unknown; field?: unknown };
		if (typeof r.key !== "string" || typeof r.field !== "string")
			malformed += 1;
		else keys.add(r.key);
	} catch {
		malformed += 1;
	}
}

const receipt = {
	act: "ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01",
	kind: "compiled-dafny-oracle-c8",
	childCommand: `dafny ${argv.join(" ")}`,
	route:
		"dafny run --target:py (actual compiled Python child, --main-method C8Oracle)",
	executable: "dafny",
	argv,
	exit: child.status,
	signal: child.signal,
	error: child.error ? String(child.error) : null,
	timedOut: child.error ? String(child.error).includes("ETIMEDOUT") : false,
	elapsedMs,
	emissionCount: rowLines.length,
	distinctEmittedKeys: keys.size,
	malformedRows: malformed,
	transportDecode: "dafny-run-py-brace-lines",
	rowsPath: OUT ?? null,
	rowsSha256: sha(jsonl),
	stdoutSha256: sha(stdout),
	stderrSha256: sha(stderr),
	sources: [
		{ path: MODEL, sha256: sha(readFileSync(MODEL)) },
		{ path: INCLUDED_C5, sha256: sha(readFileSync(INCLUDED_C5)) },
		{ path: INCLUDED_C2, sha256: sha(readFileSync(INCLUDED_C2)) },
	],
};
if (RECEIPT !== undefined && RECEIPT !== "") {
	writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`);
}
console.log(
	JSON.stringify({
		exit: child.status,
		signal: child.signal,
		emissionCount: rowLines.length,
		distinctEmittedKeys: keys.size,
		rowsSha256: receipt.rowsSha256,
	}),
);
