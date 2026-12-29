/**
 * ACE-02-C8 W4 seal: write and verify SHA256SUMS over the claimed C8 paths.
 *
 * Claimed paths = the whole C8 evidence directory (excluding SHA256SUMS itself)
 * plus the ACT-owned C8 source files, the ACT-owned witness and the reviewed
 * gitleaks exception. `verify` checks the digests against BOTH the worktree and
 * the committed Git blob at HEAD.
 *
 * Usage: bun c8-w4.seal.ts write|verify
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";

const ACT =
	"ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01";
const ROOT = `.factory/evidence/${ACT}`;
const SUMS = `${ROOT}/w4/SHA256SUMS`;
const MODE = process.argv[2];

const SOURCE_FILES = [
	"tools/formal-verification/verification/ace02c8.occurrence-adapter.dfy",
	"tools/formal-verification/verification/ace02c8.manifest.ts",
	"tools/formal-verification/verification/ace02c8.verify-receipt.ts",
	"tools/formal-verification/verification/ace02c8.oracle-runner.ts",
	"tools/formal-verification/verification/ace02c8.mutants.ts",
	"tools/formal-verification/verification/ace02c8.correspondence.ts",
	"tools/formal-verification/verification/ace02c8.correspondence-controls.ts",
	"apps/vscode/src/sdk/__tests__/ace02c8.typed-observation.witness.test.ts",
	".gitleaks.toml",
];

const sha256 = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");

function walk(dir: string): string[] {
	const out: string[] = [];
	for (const name of readdirSync(dir).sort()) {
		const p = `${dir}/${name}`;
		if (statSync(p).isDirectory()) out.push(...walk(p));
		else out.push(p);
	}
	return out;
}

const sealedPaths = [...walk(ROOT), ...SOURCE_FILES].filter((p) => p !== SUMS);

if (MODE === "write") {
	const lines = sealedPaths.map((p) => `${sha256(readFileSync(p))}  ${p}`);
	writeFileSync(SUMS, `${lines.join("\n")}\n`, "utf8");
	console.log(`sealed ${sealedPaths.length} paths -> ${SUMS}`);
} else if (MODE === "verify") {
	const listed = new Map<string, string>();
	for (const line of readFileSync(SUMS, "utf8").split("\n")) {
		if (line.trim() === "") continue;
		const m = /^([0-9a-f]{64}) {2}(.+)$/.exec(line);
		if (m === null) throw new Error(`malformed SHA256SUMS line: ${line}`);
		listed.set(m[2] as string, m[1] as string);
	}
	const worktreeMismatch: string[] = [];
	const blobMismatch: string[] = [];
	const missingInList = sealedPaths.filter((p) => !listed.has(p));
	for (const [p, want] of listed) {
		let got: string | null = null;
		try {
			got = sha256(readFileSync(p));
		} catch {
			got = null;
		}
		if (got !== want) worktreeMismatch.push(p);
		const blob = spawnSync("git", ["cat-file", "blob", `HEAD:${p}`], {
			maxBuffer: 64 * 1024 * 1024,
		});
		const blobDigest =
			blob.status === 0 ? sha256(blob.stdout) : `unavailable(status=${blob.status})`;
		if (blobDigest !== want) blobMismatch.push(p);
	}
	console.log(
		JSON.stringify(
			{
				sealedPaths: listed.size,
				worktreeMismatch,
				blobMismatch,
				missingInList,
				PASS:
					worktreeMismatch.length === 0 &&
					blobMismatch.length === 0 &&
					missingInList.length === 0,
			},
			null,
			1,
		),
	);
	process.exit(
		worktreeMismatch.length === 0 && blobMismatch.length === 0 && missingInList.length === 0
			? 0
			: 1,
	);
} else {
	throw new Error("usage: bun c8-w4.seal.ts write|verify");
}
