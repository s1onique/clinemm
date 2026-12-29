/**
 * ACE-02-C7 W0a/W0b durability readback (replayable).
 *
 * Independently re-reads the frozen ACE-02-C6 seal (222 entries) and proves,
 * for EVERY entry, that:
 *   - the file is tracked at the current HEAD,
 *   - the sha256 of the COMMITTED GIT BLOB (`git cat-file blob HEAD:<path>`)
 *     equals the frozen seal value, and
 *   - the sha256 of the worktree file equals the frozen seal value.
 *
 * The seal itself is re-hashed so the receipt binds the seal identity too.
 * Output is written beside this script.
 */
import { createHash } from "node:crypto";

const REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth";
const C6 = ".factory/evidence/ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01";
const W0 = `${REPO}/.factory/evidence/ACT-CLINEMM-ACE-02-C7-CAPTURE-FIRST-EVIDENCE-DURABILITY-AND-EXECUTABLE-CLOSURE-01/w0`;
const SEAL = `${C6}/SHA256SUMS`;

const sha256 = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");

function git(args: string[]): { code: number; out: Uint8Array } {
	const p = Bun.spawnSync(["git", "-C", REPO, ...args]);
	return { code: p.exitCode ?? -1, out: p.stdout as Uint8Array };
}

const head = new TextDecoder().decode(git(["rev-parse", "HEAD"]).out).trim();
const tree = new TextDecoder().decode(git(["rev-parse", "HEAD^{tree}"]).out).trim();

const sealBytes = await Bun.file(`${REPO}/${SEAL}`).bytes();
const sealSha = sha256(sealBytes);
const entries = new TextDecoder()
	.decode(sealBytes)
	.split("\n")
	.filter((l) => l.trim().length > 0)
	.map((l) => {
		const m = l.match(/^([0-9a-f]{64})\s+(.+)$/);
		if (!m) throw new Error(`unparseable seal line: ${l.slice(0, 80)}`);
		return { path: m[2].trim(), sha256: m[1] };
	});

const rows = [];
let trackedCount = 0;
let blobOk = 0;
let worktreeOk = 0;
const mismatches = [];

for (const e of entries) {
	const ls = git(["ls-files", "--error-unmatch", "--", e.path]);
	const tracked = ls.code === 0;
	if (tracked) trackedCount++;

	const blob = git(["cat-file", "blob", `HEAD:${e.path}`]);
	const blobSha = blob.code === 0 ? sha256(blob.out) : "MISSING_BLOB";

	const f = Bun.file(`${REPO}/${e.path}`);
	const worktreeSha = (await f.exists()) ? sha256(await f.bytes()) : "MISSING_FILE";

	const blobMatch = blobSha === e.sha256;
	const worktreeMatch = worktreeSha === e.sha256;
	if (blobMatch) blobOk++;
	if (worktreeMatch) worktreeOk++;
	if (!blobMatch || !worktreeMatch || !tracked) {
		mismatches.push({ path: e.path, expected: e.sha256, blobSha, worktreeSha, tracked });
	}
	rows.push({ path: e.path, expected: e.sha256, blobSha, worktreeSha, tracked, blobMatch, worktreeMatch });
}

const receipt = {
	act: "ACT-CLINEMM-ACE-02-C7-CAPTURE-FIRST-EVIDENCE-DURABILITY-AND-EXECUTABLE-CLOSURE-01",
	stage: "W0a/W0b",
	generatedAt: new Date().toISOString(),
	subject: { head, tree },
	seal: { path: SEAL, sha256: sealSha, entryCount: entries.length },
	readback: {
		entryCount: entries.length,
		trackedCount,
		blobMatchCount: blobOk,
		worktreeMatchCount: worktreeOk,
		allTracked: trackedCount === entries.length,
		allBlobsMatch: blobOk === entries.length,
		allWorktreeMatch: worktreeOk === entries.length,
		mismatchCount: mismatches.length,
		mismatches,
	},
	rows,
};

await Bun.write(`${W0}/c6-admission.durability-readback.json`, JSON.stringify(receipt, null, 2));

const verdict = {
	sealSha256: sealSha,
	entryCount: entries.length,
	trackedCount,
	blobMatchCount: blobOk,
	worktreeMatchCount: worktreeOk,
	allTracked: receipt.readback.allTracked,
	allBlobsMatch: receipt.readback.allBlobsMatch,
	allWorktreeMatch: receipt.readback.allWorktreeMatch,
	mismatchCount: mismatches.length,
	head,
	tree,
};
console.log(JSON.stringify(verdict, null, 2));
if (mismatches.length > 0 || !receipt.readback.allBlobsMatch || !receipt.readback.allWorktreeMatch || !receipt.readback.allTracked) {
	process.exit(1);
}
