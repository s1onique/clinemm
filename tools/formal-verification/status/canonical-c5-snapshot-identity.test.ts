/**
 * ACT-CLINEMM-VTK-CQ-05-C5 — FOCUSED SNAPSHOT-IDENTITY CONTROLS.
 *
 * P0 snapshot identity: the immutable EXECUTION snapshot (descriptor/index
 * commit+tree, resolved through actual Git objects) is SEPARATE from the
 * EVALUATED snapshot (current required source membership/digests) and from the
 * PUBLICATION evaluation snapshot (committed raw evidence bytes). After an
 * evidence-only publication commit the current HEAD MUST NOT be required to
 * equal the execution HEAD.
 *
 * These controls use a REAL disposable Git history (no repository mutation):
 * an execution commit E, an evidence-only publication commit P, an unrelated
 * commit, a relevant-input-change commit, and an added-Elm-membership commit.
 */
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
	buildCanonicalObservation,
	deriveElmSourceMembership,
	VTK10_ELM_PROJECT_ROOT,
} from "./canonical-artifact-binding.ts";
import { GitSnapshot, sha256Hex } from "./freshness-status.ts";
import { ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH } from "./external-dependency-commitment.ts";

function git(repo: string, args: readonly string[]): string {
	const r = spawnSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", ...args], {
		cwd: repo,
		encoding: "utf8",
		env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
	});
	if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
	return (r.stdout ?? "").trim();
}

function commit(repo: string, message: string): { commit: string; tree: string } {
	git(repo, ["add", "-A"]);
	git(repo, ["commit", "-q", "-m", message]);
	return { commit: git(repo, ["rev-parse", "HEAD"]), tree: git(repo, ["rev-parse", "HEAD^{tree}"]) };
}

function writeIn(repo: string, path: string, text: string): void {
	mkdirSync(dirname(join(repo, path)), { recursive: true });
	writeFileSync(join(repo, path), text, "utf8");
}

const ELM_JSON = `${JSON.stringify({ "source-directories": ["src"] }, null, 2)}\n`;

function makeRepo(): string {
	const repo = mkdtempSync(join(tmpdir(), "cq05c5-snapshot-"));
	git(repo, ["init", "-q"]);
	git(repo, ["config", "user.email", "c5@example.invalid"]);
	git(repo, ["config", "user.name", "C5 Control"]);
	return repo;
}

test("C5-S1 execution/publication snapshot separation on a real disposable Git history", () => {
	const repo = makeRepo();
	try {
		writeIn(repo, `${VTK10_ELM_PROJECT_ROOT}/elm.json`, ELM_JSON);
		writeIn(repo, `${VTK10_ELM_PROJECT_ROOT}/src/Main.elm`, "module Main exposing (x)\nx = 1\n");
		writeIn(repo, ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH, "{}\n");
		writeIn(repo, "required-input.txt", "v1\n");
		const E = commit(repo, "execution");
		const execInputSha = sha256Hex("v1\n");

		// Evidence-only publication commit P (new evidence + unrelated file only).
		const evidencePath = ".factory/evidence/ACT-C5-TEST/raw.log";
		writeIn(repo, evidencePath, "evidence bytes\n");
		writeIn(repo, "unrelated.txt", "unrelated\n");
		const P = commit(repo, "evidence-only publication");
		expect(P.commit).not.toBe(E.commit);
		expect(P.tree).not.toBe(E.tree);

		// Snapshots resolved through actual Git objects.
		const pub = new GitSnapshot(repo, P.commit);
		const exec = pub.subSnapshot(E.commit);
		expect(exec).not.toBeNull();
		expect(exec?.commit).toBe(E.commit);
		expect(exec?.tree).toBe(E.tree);
		expect(pub.commit).toBe(P.commit);

		// Execution binding reads come from E; publication evidence reads come from P.
		const observation = buildCanonicalObservation(exec!, {
			selectedIndexEntry: { qualifiedSubjectCommit: E.commit, qualifiedSubjectTree: E.tree },
			evidenceSnapshot: pub,
		});
		expect(observation.subjectCommit).toBe(E.commit);
		expect(observation.subjectTree).toBe(E.tree);
		expect(observation.readCommittedSha256("required-input.txt")).toBe(execInputSha);
		// Evidence is NOT in the execution snapshot but IS in the publication snapshot.
		expect(exec!.read(evidencePath).objectType).toBe("absent");
		expect(observation.readEvidenceSha256(evidencePath)).toBe(sha256Hex("evidence bytes\n"));
		expect(observation.elmSourceMembership).toEqual([`${VTK10_ELM_PROJECT_ROOT}/src/Main.elm`]);

		// The current HEAD (publication commit) is NOT required to equal execution HEAD:
		// the unrelated commit is reused without disturbing the execution binding.
		expect(pub.read("unrelated.txt").objectType).toBe("blob");
		expect(observation.readCommittedSha256("required-input.txt")).toBe(execInputSha);

		// Relevant-input-change refusal: a later commit changes a required input.
		writeIn(repo, "required-input.txt", "v2\n");
		const P2 = commit(repo, "relevant input change");
		const pub2 = new GitSnapshot(repo, P2.commit);
		const observation2 = buildCanonicalObservation(pub2.subSnapshot(E.commit)!, {
			evidenceSnapshot: pub2,
		});
		expect(pub2.read("required-input.txt").sha256).toBe(sha256Hex("v2\n"));
		expect(pub2.read("required-input.txt").sha256).not.toBe(observation2.readCommittedSha256("required-input.txt"));

		// Added Elm source membership: a new .elm file changes the evaluated membership.
		const execMembership = deriveElmSourceMembership({
			elmJsonText: exec!.readText(`${VTK10_ELM_PROJECT_ROOT}/elm.json`),
			listBlobPaths: (prefix) => exec!.listBlobPaths?.(prefix) ?? null,
		});
		writeIn(repo, `${VTK10_ELM_PROJECT_ROOT}/src/Extra.elm`, "module Extra exposing (y)\ny = 2\n");
		const P3 = commit(repo, "added Elm member");
		const pub3 = new GitSnapshot(repo, P3.commit);
		const evaluatedMembership = deriveElmSourceMembership({
			elmJsonText: pub3.readText(`${VTK10_ELM_PROJECT_ROOT}/elm.json`),
			listBlobPaths: (prefix) => pub3.listBlobPaths?.(prefix) ?? null,
		});
		expect(execMembership).toEqual([`${VTK10_ELM_PROJECT_ROOT}/src/Main.elm`]);
		expect(evaluatedMembership).toContain(`${VTK10_ELM_PROJECT_ROOT}/src/Extra.elm`);
		expect(evaluatedMembership?.some((m) => !(execMembership ?? []).includes(m))).toBe(true);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

