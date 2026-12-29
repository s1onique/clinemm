/**
 * ACT-CLINEMM-ACE-02-C6 W2c — compiled-oracle capture runner.
 *
 * Spawns the REAL compiled Dafny child
 * (`dafny run --target:py ace02c5.correspondence-harness.dfy`), writes its
 * actual stdout to a rows file and records a receipt (exit, signal, timeout,
 * measured emission count, sha256 of rows/stdout/stderr, source digests).
 * It does not fabricate or rewrite the child's output.
 *
 * Usage: bun ace02c6.oracle-runner.ts <outRowsJsonl> <receiptJson>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [, , OUT, RECEIPT] = process.argv;
const MODEL =
	"tools/formal-verification/verification/ace02c5.correspondence-harness.dfy";
const INCLUDED =
	"tools/formal-verification/verification/ace02c2.argv-authorization.dfy";

const sha = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");

const started = Date.now();
const child = spawnSync("dafny", ["run", "--target:py", MODEL], {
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

const receipt = {
	act: "ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01",
	kind: "compiled-dafny-oracle-c6",
	childCommand: `dafny run --target:py ${MODEL}`,
	route: "dafny run --target:py (actual compiled Python child)",
	executable: "dafny",
	argv: ["run", "--target:py", MODEL],
	exit: child.status,
	signal: child.signal,
	error: child.error ? String(child.error) : null,
	timedOut: child.error ? String(child.error).includes("ETIMEDOUT") : false,
	elapsedMs,
	emissionCount: rowLines.length,
	transportDecode: "dafny-run-py-brace-lines",
	rowsPath: OUT ?? null,
	rowsSha256: sha(jsonl),
	stdoutSha256: sha(stdout),
	stderrSha256: sha(stderr),
	sources: [
		{ path: MODEL, sha256: sha(readFileSync(MODEL)) },
		{ path: INCLUDED, sha256: sha(readFileSync(INCLUDED)) },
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
		rowsSha256: receipt.rowsSha256,
	}),
);
