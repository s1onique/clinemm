/**
 * ACT-CLINEMM-ACE-02-C4 W3 — compiled-oracle capture runner.
 * Spawns the REAL compiled Dafny child (`dafny run --target:py
 * ace02c4.correspondence-harness.dfy`), writes its actual stdout to a file and
 * records a receipt (exit, signal, timeout, measured emission count, sha256).
 * It does not fabricate or rewrite the child's output.
 *
 * Usage: bun ace02c4.oracle-runner.ts <outJsonl> <receiptJson>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [, , OUT, RECEIPT] = process.argv;
const MODEL =
	"tools/formal-verification/verification/ace02c4.correspondence-harness.dfy";
const INCLUDED =
	"tools/formal-verification/verification/ace02c2.argv-authorization.dfy";

const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

const started = Date.now();
const child = spawnSync(
	"dafny",
	["run", "--target:py", MODEL],
	{ encoding: "utf8", maxBuffer: 16 * 1024 * 1024, timeout: 600000 },
);
const elapsedMs = Date.now() - started;
const stdout = child.stdout ?? "";
const stderr = child.stderr ?? "";

// The compiled child prints one JSON row per (key, field). The verifier emits
// its own "Dafny program verifier finished..." line to stdout; row lines are
// the ones beginning with '{'.
const rowLines = stdout
	.split("\n")
	.filter((l) => l.trim().startsWith("{"));
const jsonl = `${rowLines.join("\n")}\n`;
if (OUT !== undefined && OUT !== "") writeFileSync(OUT, jsonl, "utf8");

const receipt = {
	act: "ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01",
	kind: "compiled-dafny-oracle",
	childCommand: `dafny run --target:py ${MODEL}`,
	route: "dafny run --target:py (actual compiled Python child)",
	exit: child.status,
	signal: child.signal,
	timedOut: child.error ? String(child.error) : null,
	elapsedMs,
	emissionCount: rowLines.length,
	stdoutSha256: sha(stdout),
	stderrSha256: sha(stderr),
	jsonlSha256: sha(jsonl),
	source: [
		{ path: MODEL, sha256: sha(readFileSync(MODEL)) },
		{ path: INCLUDED, sha256: sha(readFileSync(INCLUDED)) },
	],
};
if (RECEIPT !== undefined && RECEIPT !== "") {
	writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`);
}
console.log(
	JSON.stringify({ exit: child.status, signal: child.signal, emissionCount: rowLines.length }),
);
