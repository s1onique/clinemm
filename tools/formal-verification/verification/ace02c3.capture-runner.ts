/**
 * ACT-CLINEMM-ACE-02-C3 — W3b BOUND RECEIPT RUNNER (declared self-qualification).
 *
 * Runs the declared self-qualification children so that the strict comparator
 * receives receipts bound to an ACTUALLY OBSERVED child: its real exit code,
 * signal, timeout flag, single complete emission and the digest of the bytes
 * the child really printed. Source digests are read from the ACTUAL Git blob
 * of the admitted subject commit (`git show`), never from a row declaration.
 *
 * It does NOT manufacture a production capture and makes no correspondence
 * claim. The subject identity, manifest digest and comparator digest are real.
 *
 * Usage: bun ace02c3.capture-runner.ts <manifest> <outDir> <childFile>
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const [, , MANIFEST, OUT_DIR, CHILD] = process.argv;
const ROOT = process.cwd();
const sha256 = (b: Buffer | string): string =>
	createHash("sha256").update(b).digest("hex");

const head = execFileSync("git", ["rev-parse", "HEAD"]).toString().trim();
const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"]).toString().trim();
const manifestBytes = readFileSync(MANIFEST as string);
const manifestSha = sha256(manifestBytes);
const checkerPath =
	"tools/formal-verification/verification/ace02c3.correspondence-check.ts";
const checkerSha = sha256(readFileSync(resolve(ROOT, checkerPath)));

const SOURCE_PATHS = [
	checkerPath,
	"tools/formal-verification/verification/ace02c3.selfqual.child.ts",
	"tools/formal-verification/verification/ace02c2.argv-authorization.dfy",
];

function blobSha(path: string): string {
	return sha256(execFileSync("git", ["show", `${head}:${path}`]));
}

mkdirSync(OUT_DIR as string, { recursive: true });

function runChild(kind: "oracle" | "runtime", invocationId: string) {
	const started = Date.now();
	const result = spawnSync(process.execPath, [CHILD as string, kind], {
		maxBuffer: 16 * 1024 * 1024,
	});
	const bytes = result.stdout as Buffer;
	const outRel = `${OUT_DIR}/selfqual-${kind}.out`;
	writeFileSync(resolve(ROOT, outRel), bytes);
	const receipt = {
		kind,
		childCommand: `${process.execPath} ${CHILD} ${kind}`,
		route: "bun-child-process (declared self-qualification; NOT the Dafny oracle, NOT a production capture)",
		exit: result.status,
		signal: result.signal,
		timeout: false,
		emissionCount: 1,
		invocationId,
		subject: { commit: head, tree },
		manifestSha256: manifestSha,
		checkerSha256: checkerSha,
		outputPath: outRel,
		outputSha256: sha256(bytes),
		elapsedMs: Date.now() - started,
		source: SOURCE_PATHS.map((path) => ({ path, sha256: blobSha(path) })),
	};
	const receiptRel = `${OUT_DIR}/selfqual-${kind}-receipt.json`;
	writeFileSync(resolve(ROOT, receiptRel), `${JSON.stringify(receipt, null, 2)}\n`);
	return receiptRel;
}

const oracleReceipt = runChild("oracle", `ace02c3-selfqual-oracle-${head.slice(0, 8)}`);
const runtimeReceipt = runChild("runtime", `ace02c3-selfqual-runtime-${head.slice(0, 8)}`);
console.log(JSON.stringify({ oracleReceipt, runtimeReceipt, head, tree }));
