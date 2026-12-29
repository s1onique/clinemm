/**
 * ACT-CLINEMM-ACE-02-C6 — REAL-PANEL QUALIFICATION CHILD.
 *
 * Emits the declared panel rows on STDOUT as JSONL for ONE role. It drives ONLY
 * the incumbent real-seam witnesses / the compiled Dafny oracle — no new
 * testbed, no production instrumentation:
 *
 *   runtime-core      -> sdk/packages/core/src/extensions/tools/ace02c4.panel-capture.witness.test.ts
 *   runtime-receiving -> apps/vscode/src/sdk/__tests__/ace02c4.panel-receiving.witness.test.ts
 *   oracle            -> dafny run --target:py tools/formal-verification/verification/ace02c5.correspondence-harness.dfy
 *
 * The two runtime witnesses write their JSONL rows to an env-var-named file and
 * print a test report on stdout, so this child reads that file and relays the
 * rows on its own stdout. The C6 admission layer requires a child's rows file to
 * be the documented decode of that child's RAW STDOUT, which is why the relay
 * exists; the rows themselves are produced by the incumbent witnesses.
 *
 * `dafny run` already prints the oracle rows on stdout, so the oracle role relays
 * that stdout unchanged.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROLE = process.argv[2];

function fail(msg: string): never {
	process.stderr.write(`ace02c6.panel-child: ${msg}\n`);
	process.exit(1);
}

// The apps/vscode test preload spawns `bun` from PATH; make sure the running
// bun's own bin directory is on it.
const BUN_BIN = process.execPath.replace(/\/bun$/, "");
const PATH = `${BUN_BIN}:${process.env.PATH ?? ""}`;

if (ROLE === "runtime-core" || ROLE === "runtime-receiving") {
	const core = ROLE === "runtime-core";
	const witness = core
		? "sdk/packages/core/src/extensions/tools/ace02c4.panel-capture.witness.test.ts"
		: "apps/vscode/src/sdk/__tests__/ace02c4.panel-receiving.witness.test.ts";
	const dir = mkdtempSync(join(tmpdir(), "ace02c6-panel-"));
	const out = join(dir, "rows.jsonl");
	const env = {
		...process.env,
		PATH,
		[core ? "ACE02C4_CORE_OUT" : "ACE02C4_RECEIVING_OUT"]: out,
	};
	const args = core
		? ["test", witness]
		: [
				"test",
				"--preload",
				"./apps/vscode/src/test/bun-test-preload.ts",
				witness,
			];
	const r = spawnSync(process.execPath, args, {
		encoding: "utf8",
		env,
		timeout: 300000,
		maxBuffer: 64 * 1024 * 1024,
	});
	if (r.status !== 0) {
		fail(
			`${ROLE} witness exit ${String(r.status)}: ${(r.stderr ?? "").slice(0, 1200)}`,
		);
	}
	if (!existsSync(out)) fail(`${ROLE} witness produced no rows file`);
	process.stdout.write(readFileSync(out, "utf8"));
	process.exit(0);
}

if (ROLE === "oracle") {
	const r = spawnSync(
		"dafny",
		[
			"run",
			"--target:py",
			"tools/formal-verification/verification/ace02c5.correspondence-harness.dfy",
		],
		{
			encoding: "utf8",
			env: { ...process.env, PATH },
			timeout: 600000,
			maxBuffer: 64 * 1024 * 1024,
		},
	);
	if (r.error) fail(`oracle spawn failed: ${String(r.error)}`);
	if (r.status !== 0) {
		fail(`oracle exit ${String(r.status)}: ${(r.stderr ?? "").slice(0, 1200)}`);
	}
	// `dafny run` also prints verifier/status lines; the oracle's ROWS are the
	// emitted JSON objects, one per line. Relay only those.
	const emitted = (r.stdout ?? "")
		.split("\n")
		.filter((l) => l.trimStart().startsWith("{"));
	if (emitted.length === 0) fail("oracle emitted no JSON rows");
	process.stdout.write(`${emitted.join("\n")}\n`);
	process.exit(0);
}

fail(`unknown role "${String(ROLE)}"`);
