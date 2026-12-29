/**
 * ACT-CLINEMM-ACE-02-C8 W2b — actual `dafny verify` + separate `dafny audit`
 * receipts for the C2/C5 include closure and the additive C8 adapter.
 *
 * Captures executable, argv, exit status, stdout/stderr digests and the source
 * digests. The wrapper containment diagnostic is recorded separately from the
 * verifier outcome.
 *
 * Usage: bun ace02c8.verify-receipt.ts <outReceiptJson>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [, , RECEIPT] = process.argv;
const ADAPTER =
	"tools/formal-verification/verification/ace02c8.occurrence-adapter.dfy";
const C5 =
	"tools/formal-verification/verification/ace02c5.correspondence-harness.dfy";
const C2 =
	"tools/formal-verification/verification/ace02c2.argv-authorization.dfy";

const sha = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");

const run = (argv: string[]) => {
	const started = Date.now();
	const child = spawnSync("dafny", argv, {
		encoding: "utf8",
		maxBuffer: 32 * 1024 * 1024,
		timeout: 900000,
	});
	return {
		executable: "dafny",
		argv,
		exit: child.status,
		signal: child.signal,
		error: child.error ? String(child.error) : null,
		elapsedMs: Date.now() - started,
		stdout: child.stdout ?? "",
		stderr: child.stderr ?? "",
	};
};

const verify = run(["verify", ADAPTER]);
const audit = run(["audit", ADAPTER]);
const version = run(["--version"]);

const verifiedMatch = /(\d+) verified, (\d+) errors/.exec(verify.stdout);
const errorsMatch = /(\d+) errors/.exec(verify.stdout);

const receipt = {
	act: "ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01",
	kind: "dafny-verify-and-audit-receipt-c8",
	dafnyVersionObserved: `${version.stdout}${version.stderr}`.trim(),
	sources: [ADAPTER, C5, C2].map((p) => ({
		path: p,
		sha256: sha(readFileSync(p)),
	})),
	verify: {
		executable: verify.executable,
		argv: verify.argv,
		exit: verify.exit,
		signal: verify.signal,
		error: verify.error,
		elapsedMs: verify.elapsedMs,
		verifiedCount: verifiedMatch === null ? null : Number(verifiedMatch[1]),
		errorCount: errorsMatch === null ? null : Number(errorsMatch[1]),
		stdout: verify.stdout,
		stdoutSha256: sha(verify.stdout),
		stderr: verify.stderr,
		stderrSha256: sha(verify.stderr),
	},
	audit: {
		executable: audit.executable,
		argv: audit.argv,
		exit: audit.exit,
		signal: audit.signal,
		error: audit.error,
		elapsedMs: audit.elapsedMs,
		stdout: audit.stdout,
		stdoutSha256: sha(audit.stdout),
		stderr: audit.stderr,
		stderrSha256: sha(audit.stderr),
	},
	note: "the wrapper containment diagnostic is a host diagnostic distinct from the verifier outcome; the verifier outcome is the exit status and the parsed verified/error counts above",
};

if (RECEIPT !== undefined && RECEIPT !== "") {
	writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`);
}
console.log(
	JSON.stringify({
		verifyExit: verify.exit,
		verified: receipt.verify.verifiedCount,
		errors: receipt.verify.errorCount,
		auditExit: audit.exit,
		auditStdout: audit.stdout.slice(0, 400),
	}),
);
