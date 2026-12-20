#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-04-B-C1 W0 RED probe — publication failure conservation.
 *
 * Uses the REAL maintenance CLI against a disposable fixture repository. A
 * PATH `git` shim injects a deterministic failure into `git reset --hard`
 * (the worktree-synchronisation step of commitCandidate) while every other git
 * command is forwarded to the real git. No host filesystem permission change,
 * no real checkout touched.
 */
import { chmodSync, mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	gitOut,
	makeFixture,
	reviewedDriftReceipt,
	runCli,
	sha256,
	stageArgs,
	writeJson,
} from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/factory/scripts/harness-parity/maintain-comparison.fixture";

const realGit = "/run/current-system/sw/bin/git";

function makeShim(dir: string): string {
	mkdirSync(dir, { recursive: true });
	const shim = join(dir, "git");
	writeFileSync(
		shim,
		`#!/bin/sh\nfor a in "$@"; do\n  if [ "$a" = "--hard" ]; then\n    echo "INJECTED_WORKTREE_SYNC_FAILURE: reset --hard refused by test shim" >&2\n    exit 1\n  fi\ndone\nexec ${realGit} "$@"\n`,
		"utf8",
	);
	chmodSync(shim, 0o755);
	return dir;
}

function indexDigest(repo: string): string {
	return sha256(gitOut(repo, ["ls-files", "-s"]));
}

function trackedDigest(repo: string): string {
	const files = gitOut(repo, ["ls-files"]).split("\n").filter(Boolean).sort();
	const out: Record<string, string> = {};
	for (const f of files) out[f] = sha256(readFileSync(join(repo, f)));
	return sha256(JSON.stringify(out));
}

function stateOf(repo: string, sentinel: string) {
	return {
		head: gitOut(repo, ["rev-parse", "HEAD"]).trim(),
		branch: gitOut(repo, ["rev-parse", "--abbrev-ref", "HEAD"]).trim(),
		ref_main: gitOut(repo, ["rev-parse", "refs/heads/main"]).trim(),
		index_sha256: indexDigest(repo),
		tracked_worktree_sha256: trackedDigest(repo),
		status_porcelain: gitOut(repo, ["status", "--porcelain"]).trim(),
		sentinel_exists: existsSync(sentinel),
		sentinel_sha256: existsSync(sentinel) ? sha256(readFileSync(sentinel)) : null,
	};
}

const f = makeFixture();
const stageRoot = join(f.base, "stage-red-conservation");
const receiptPath = writeJson(join(f.base, "receipt.json"), reviewedDriftReceipt(f));
const st = stageArgs(f, stageRoot, ["--candidate-commit", f.candDrift, "--review", receiptPath]);
if (st.json.publication_state !== "CANDIDATE_VALIDATED") {
	console.log(JSON.stringify({ abort: "stage did not validate", state: st.json.publication_state, blocked: st.json.blocked_reasons }, null, 1));
	process.exit(1);
}

const sentinel = join(f.ws, "sentinel-untracked-by-operator.txt");
writeFileSync(sentinel, "operator sentinel content\n", "utf8");

const before = stateOf(f.ws, sentinel);
const shimDir = makeShim(join(f.base, "shim"));
const env = { PATH: `${shimDir}:${process.env.PATH ?? ""}` };

const pub = runCli(
	[
		"--mode",
		"publish",
		"--root",
		f.ws,
		"--clinemm-repo",
		f.src,
		"--opencode-repo",
		f.opencode,
		"--stage-root",
		stageRoot,
		"--review",
		receiptPath,
		"--authorize-publish",
	],
	env,
);
const after = stateOf(f.ws, sentinel);

console.log(
	JSON.stringify(
		{
			act: "ACT-CLINEMM-CHP-04-B-C1",
			witness: "W0-A publication failure conservation",
			cli_exit: pub.status,
			cli_publication_state: pub.json.publication_state,
			cli_blocked_reasons: pub.json.blocked_reasons,
			cli_publication: pub.json.publication,
			candidate_commit: f.candDrift,
			accepted_epoch_before: { key: f.key1, commit: f.c1, tree: f.t1 },
			before,
			after,
			head_advanced: before.head !== after.head,
			ref_advanced: before.ref_main !== after.ref_main,
			index_unchanged: before.index_sha256 === after.index_sha256,
			worktree_unchanged: before.tracked_worktree_sha256 === after.tracked_worktree_sha256,
			sentinel_preserved: after.sentinel_exists,
			mismatch:
				pub.json.publication_state === "BLOCKED" && before.head !== after.head
					? "BLOCKED reported while refs/heads/main + HEAD already advanced; index/worktree not synchronized"
					: "NOT_REPRODUCED",
		},
		null,
		1,
	),
);
