#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-04-B-C1 — GREEN qualification of the publication-integrity
 * correction (W1), the review-receipt contract (W2) and the bounded read-only
 * stable-release observation adapter (W3).
 *
 * Every W1/W2 fixture runs the REAL CLI against a disposable repository built
 * by maintain-comparison.fixture.ts. The W3 fixtures use an inert injected
 * transport (no network) and then feed the adapter's own observation file to
 * the real detector.
 */

import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	commitAll,
	gitOut,
	INVENTORY,
	makeFixture,
	reviewedDriftReceipt,
	runCli,
	sha256,
	stageArgs,
	wsSnapshot,
	writeJson,
} from "./maintain-comparison.fixture";
import { CANONICAL_RELEASE_ENDPOINT, readLatestRelease } from "./observe-release";

const REAL_GIT = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();

/** A PATH `git` shim that fails deterministically on one git invocation shape. */
function makeGitShim(dir: string, opts: { failWhen: string[]; repoPath?: string }): string {
	mkdirSync(dir, { recursive: true });
	const shim = join(dir, "git");
	const tokens = opts.failWhen.map((t) => `"${t}"`).join(" ");
	const repoGuard = opts.repoPath ? `[ "$2" = "${opts.repoPath}" ] && ` : "";
	writeFileSync(
		shim,
		`#!/bin/sh\n` +
			`fail=0\n` +
			`if ${repoGuard}[ "$1" = "-C" ]; then\n` +
			`  all=1\n` +
			`  for t in ${tokens}; do\n` +
			`    found=0\n` +
			`    for a in "$@"; do\n` +
			`      [ "$a" = "$t" ] && found=1\n` +
			`    done\n` +
			`    [ "$found" = "1" ] || all=0\n` +
			`  done\n` +
			`  [ "$all" = "1" ] && fail=1\n` +
			`fi\n` +
			`if [ "$fail" = "1" ]; then echo "INJECTED_GIT_FAILURE" >&2; exit 1; fi\n` +
			`exec ${REAL_GIT} "$@"\n`,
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

function repoState(ws: string) {
	return {
		head: gitOut(ws, ["rev-parse", "HEAD"]).trim(),
		branch: gitOut(ws, ["rev-parse", "--abbrev-ref", "HEAD"]).trim(),
		ref: gitOut(ws, ["rev-parse", "refs/heads/main"]).trim(),
		tree: gitOut(ws, ["rev-parse", "HEAD^{tree}"]).trim(),
		index: indexDigest(ws),
		worktree: trackedDigest(ws),
		status: gitOut(ws, ["status", "--porcelain"]).trim(),
		canonical: wsSnapshot(ws),
	};
}

function publishArgs(f: ReturnType<typeof makeFixture>, stageRoot: string, receipt: string, extra: string[] = []): string[] {
	return [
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
		receipt,
		...extra,
	];
}

function stagedCandidate() {
	const f = makeFixture();
	const stageRoot = join(f.base, "stage-candidate");
	const receiptPath = writeJson(join(f.base, "receipt.json"), reviewedDriftReceipt(f));
	const st = stageArgs(f, stageRoot, ["--candidate-commit", f.candDrift, "--review", receiptPath]);
	if (st.json.publication_state !== "CANDIDATE_VALIDATED") {
		throw new Error(`fixture stage did not validate: ${st.json.publication_state} ${JSON.stringify(st.json.blocked_reasons)}`);
	}
	return { f, stageRoot, receiptPath, st };
}

describe("ACT-CLINEMM-CHP-04-B-C1 — W1 publication failure conservation (non-mutating proposal)", () => {
	test("W1-a failure BEFORE the commit point (write-tree) leaves HEAD/ref/index/worktree/epoch unchanged", () => {
		const { f, stageRoot, receiptPath } = stagedCandidate();
		const before = repoState(f.ws);
		const shim = makeGitShim(join(f.base, "shim-writetree"), { failWhen: ["write-tree"], repoPath: f.ws });
		const r = runCli(publishArgs(f, stageRoot, receiptPath, ["--authorize-publish"]), {
			PATH: `${shim}:${process.env.PATH ?? ""}`,
		});
		expect(r.status).toBe(3);
		expect(r.json.publication_state).toBe("BLOCKED");
		expect(r.json.blocked_reasons.some((b: string) => b.startsWith("WRITE_TREE_FAILED"))).toBe(true);
		const after = repoState(f.ws);
		expect(after.head).toBe(before.head);
		expect(after.ref).toBe(before.ref);
		expect(after.index).toBe(before.index);
		expect(after.worktree).toBe(before.worktree);
		expect(after.status).toBe(before.status);
		expect(after.canonical).toEqual(before.canonical);
	});

	test("W1-b failure AFTER the defined commit point reports PROPOSAL_READY with recoverable identity, never an unchanged BLOCKED", () => {
		const { f, stageRoot, receiptPath } = stagedCandidate();
		const before = repoState(f.ws);
		// `cat-file -t <proposal>` is the ancillary verification AFTER commit-tree.
		const shim = makeGitShim(join(f.base, "shim-catfile"), { failWhen: ["cat-file", "-t"], repoPath: f.ws });
		const r = runCli(publishArgs(f, stageRoot, receiptPath, ["--authorize-publish"]), {
			PATH: `${shim}:${process.env.PATH ?? ""}`,
		});
		expect(r.status).toBe(0);
		expect(r.json.publication_state).toBe("PROPOSAL_READY");
		expect(r.json.publication.status).toBe("PROPOSAL_PREPARED");
		expect(String(r.json.publication.ancillary_failure)).toContain("PROPOSAL_VERIFICATION_FAILED");
		const proposalCommit = String(r.json.publication.proposal_commit);
		expect(proposalCommit).toMatch(/^[0-9a-f]{40}$/);
		// The named object really exists in the repository (recoverable identity).
		expect(gitOut(f.ws, ["cat-file", "-t", proposalCommit]).trim()).toBe("commit");
		const after = repoState(f.ws);
		expect(after.head).toBe(before.head);
		expect(after.index).toBe(before.index);
		expect(after.worktree).toBe(before.worktree);
		expect(after.status).toBe(before.status);
	});
});

describe("ACT-CLINEMM-CHP-04-B-C1 — W1 refusal of concurrent base, dirty state and changed bytes", () => {
	test("W1-c concurrent base move (clean tree, non-canonical commit) is refused, no clobber", () => {
		const { f, stageRoot, receiptPath } = stagedCandidate();
		// A concurrent actor commits an unrelated file: canonical digests are
		// unchanged, so ONLY the reviewed-base binding can discriminate this.
		writeFileSync(join(f.ws, "README.md"), "# concurrent actor change\n", "utf8");
		commitAll(f.ws, "concurrent actor");
		const before = repoState(f.ws);
		const r = runCli(publishArgs(f, stageRoot, receiptPath, ["--authorize-publish"]));
		expect(r.status).toBe(3);
		expect(r.json.publication_state).toBe("BLOCKED");
		expect(r.json.blocked_reasons.some((b: string) => b.startsWith("BASE_MOVED"))).toBe(true);
		const after = repoState(f.ws);
		expect(after.head).toBe(before.head);
		expect(after.index).toBe(before.index);
		expect(after.worktree).toBe(before.worktree);
	});

	test("W1-d dirty tracked state is refused, no clobber", () => {
		const { f, stageRoot, receiptPath } = stagedCandidate();
		const tracked = join(f.ws, "docs/upstream-parity/chp-decision-summary.md");
		const original = readFileSync(tracked, "utf8");
		writeFileSync(tracked, "# uncommitted operator edit\n", "utf8");
		const before = repoState(f.ws);
		const r = runCli(publishArgs(f, stageRoot, receiptPath, ["--authorize-publish"]));
		expect(r.status).toBe(3);
		expect(r.json.publication_state).toBe("BLOCKED");
		expect(r.json.blocked_reasons.some((b: string) => b.startsWith("WORKTREE_DIRTY"))).toBe(true);
		const after = repoState(f.ws);
		expect(after.head).toBe(before.head);
		expect(after.worktree).toBe(before.worktree);
		expect(readFileSync(tracked, "utf8")).toBe("# uncommitted operator edit\n");
		writeFileSync(tracked, original, "utf8");
	});

	test("W1-e changed candidate bytes or changed receipt bytes are refused", () => {
		const { f, stageRoot, receiptPath } = stagedCandidate();
		const before = repoState(f.ws);
		// (1) change one staged candidate document byte.
		const doc = join(stageRoot, `${INVENTORY}/coverage.json`);
		const original = readFileSync(doc, "utf8");
		writeFileSync(doc, original.replace("fixture row", "fixture row (mutated)"), "utf8");
		const r1 = runCli(publishArgs(f, stageRoot, receiptPath, ["--authorize-publish"]));
		expect(r1.status).toBe(3);
		expect(r1.json.publication_state).toBe("BLOCKED");
		expect(r1.json.blocked_reasons.some((b: string) => b.startsWith("STALE_CANDIDATE_DOCUMENT"))).toBe(true);
		writeFileSync(doc, original, "utf8");
		// (2) change one receipt byte after staging.
		const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as Record<string, any>;
		receipt.reviewer = "another-reviewer";
		const mutatedReceipt = writeJson(join(f.base, "receipt-mutated.json"), receipt);
		const r2 = runCli(publishArgs(f, stageRoot, mutatedReceipt, ["--authorize-publish"]));
		expect(r2.status).toBe(3);
		expect(r2.json.publication_state).toBe("BLOCKED");
		expect(r2.json.blocked_reasons.some((b: string) => b.startsWith("REVIEW_BINDING_MISMATCH"))).toBe(true);
		const after = repoState(f.ws);
		expect(after.head).toBe(before.head);
		expect(after.index).toBe(before.index);
		expect(after.worktree).toBe(before.worktree);
	});

	test("W1-f proposal has no alternate mutation path: the legacy branch-update/reset sequence is gone", () => {
		const { f, stageRoot, receiptPath } = stagedCandidate();
		const before = repoState(f.ws);
		const r = runCli(publishArgs(f, stageRoot, receiptPath, ["--authorize-publish"]));
		expect(r.json.publication_state).toBe("PROPOSAL_READY");
		expect(r.json.publication.moved_branch).toBe(false);
		expect(r.json.publication.wrote_index_or_worktree).toBe(false);
		const after = repoState(f.ws);
		expect(after.head).toBe(before.head);
		expect(after.ref).toBe(before.ref);
		expect(after.index).toBe(before.index);
		expect(after.worktree).toBe(before.worktree);
		// The structure of the returned publication is a proposal, not an acceptance.
		expect(r.json.publication.status).not.toBe("PUBLISHED");
		expect(r.json.publication_state).not.toBe("ACCEPTED");
		expect(String(r.json.publication.operator_handoff?.proposal_commit)).toBe(String(r.json.publication.proposal_commit));
		expect(JSON.stringify(r.json.publication)).not.toContain("reset --hard");
		const source = readFileSync(join(import.meta.dir, "maintain-comparison.ts"), "utf8");
		expect(source).not.toContain('["reset", "--hard"');
		expect(source).not.toContain("update-ref");
	});
});

function stageWithReceipt(mutate: (receipt: Record<string, any>) => void): {
	status: number;
	publication_state: string;
	blocked_reasons: string[];
} {
	const f = makeFixture();
	const receipt = JSON.parse(JSON.stringify(reviewedDriftReceipt(f))) as Record<string, any>;
	mutate(receipt);
	const p = writeJson(join(f.base, "receipt-w2.json"), receipt);
	const s = stageArgs(f, join(f.base, "stage-w2"), ["--candidate-commit", f.candDrift, "--review", p]);
	return {
		status: s.status,
		publication_state: s.json.publication_state,
		blocked_reasons: (s.json.blocked_reasons ?? []) as string[],
	};
}

describe("ACT-CLINEMM-CHP-04-B-C1 — W2 review receipt integrity", () => {
	test("W2-a positive control: the complete reviewed receipt still validates", () => {
		const r = stageWithReceipt(() => undefined);
		expect(r.status).toBe(0);
		expect(r.publication_state).toBe("CANDIDATE_VALIDATED");
	});

	test("W2-b a machine-flagged row with no disposition and no justification is refused", () => {
		const r = stageWithReceipt((receipt) => {
			receipt.affected = (receipt.affected as Record<string, any>[]).map((e) =>
				e.id === "cm.brq.probe" ? { id: e.id, negative_search: e.negative_search } : e,
			);
		});
		expect(r.status).toBe(3);
		expect(r.publication_state).toBe("BLOCKED");
		expect(r.blocked_reasons.some((b) => b.startsWith("REVIEW_MISSING_DISPOSITION"))).toBe(true);
		expect(r.blocked_reasons.some((b) => b.startsWith("REVIEW_MISSING_JUSTIFICATION"))).toBe(true);
	});

	test("W2-c an ID-only entry is refused and never satisfies coverage", () => {
		const r = stageWithReceipt((receipt) => {
			receipt.affected = (receipt.affected as Record<string, any>[]).map((e) =>
				e.id === "cm.brq.probe" ? { id: e.id } : e,
			);
		});
		expect(r.status).toBe(3);
		expect(r.blocked_reasons.some((b) => b.startsWith("REVIEW_MISSING_DISPOSITION"))).toBe(true);
		expect(r.blocked_reasons.some((b) => b.startsWith("REVIEW_MISSING_JUSTIFICATION"))).toBe(true);
	});

	test("W2-d duplicate contradictory entries for one ID are refused (never last-writer-wins)", () => {
		const r = stageWithReceipt((receipt) => {
			(receipt.affected as Record<string, any>[]).push({
				id: "cm.brq.probe",
				disposition: "UNCHANGED_REBOUND_CONSERVED",
				justification: "contradicts the earlier CHANGED_REVIEWED entry",
				negative_search: { status: "RE_RUN", note: "duplicate" },
			});
		});
		expect(r.status).toBe(3);
		expect(r.blocked_reasons.some((b) => b.startsWith("REVIEW_DUPLICATE_ID: cm.brq.probe"))).toBe(true);
	});

	test("W2-e unknown capability ID and invented discovery lead are refused", () => {
		const unknownId = stageWithReceipt((receipt) => {
			(receipt.affected as Record<string, any>[]).push({
				id: "cm.nope.does.not.exist",
				disposition: "CHANGED_REVIEWED",
				justification: "not a real capability",
			});
		});
		expect(unknownId.status).toBe(3);
		expect(unknownId.blocked_reasons.some((b) => b.startsWith("REVIEW_UNKNOWN_ID"))).toBe(true);
		const unknownLead = stageWithReceipt((receipt) => {
			(receipt.discovery_leads as Record<string, any>[]).push({
				path: "apps/probe/never-changed.ts",
				disposition: "REVIEWED_NO_NEW_ID",
				note: "invented lead",
			});
		});
		expect(unknownLead.status).toBe(3);
		expect(unknownLead.blocked_reasons.some((b) => b.startsWith("UNKNOWN_DISCOVERY_LEAD"))).toBe(true);
	});

	test("W2-f missing reviewer identity is refused", () => {
		const r = stageWithReceipt((receipt) => {
			delete receipt.reviewer;
		});
		expect(r.status).toBe(3);
		expect(r.publication_state).toBe("BLOCKED");
		expect(r.blocked_reasons.some((b) => b.startsWith("MISSING_REVIEWER_IDENTITY"))).toBe(true);
	});

	test("W2-g STALE_UNQUALIFIED annotation-only is refused unless the catalogue record is actually downgraded", () => {
		const f = makeFixture();
		const catPath = join(f.ws, `${INVENTORY}/capabilities.json`);
		const cat = JSON.parse(readFileSync(catPath, "utf8")) as Record<string, any>;
		const row = (cat.capabilities as Record<string, any>[]).find((c) => c.id === "cm.probe.removable") as Record<string, any>;
		row.harness.clinemm = {
			availability: "UNKNOWN",
			evidence: "STRUCTURAL",
			anchors: row.harness.clinemm.anchors,
			negativeSearchScope: null,
		};
		writeFileSync(catPath, JSON.stringify(cat, null, "\t") + "\n", "utf8");
		commitAll(f.ws, "non-decisive stale row baseline");
		const digests = {
			catalogue_sha256: sha256(readFileSync(catPath)),
			coverage_sha256: sha256(readFileSync(join(f.ws, `${INVENTORY}/coverage.json`))),
			inventory_sha256: sha256(readFileSync(join(f.ws, `${INVENTORY}/source-inventory.json`))),
			pins_sha256: sha256(readFileSync(join(f.ws, `${INVENTORY}/pins.json`))),
		};
		const baseReceipt = JSON.parse(JSON.stringify(reviewedDriftReceipt(f))) as Record<string, any>;
		const baseline = {
			clinemm_snapshot_key: f.key1,
			clinemm_commit: f.c1,
			clinemm_tree: f.t1,
			...digests,
		};
		// (1) annotation only — the removed anchor stays asserted.
		const annotation = JSON.parse(JSON.stringify(baseReceipt)) as Record<string, any>;
		annotation.baseline = baseline;
		annotation.affected = (annotation.affected as Record<string, any>[]).map((e) =>
			e.id === "cm.probe.removable"
				? { id: e.id, disposition: "STALE_UNQUALIFIED", justification: "annotation only" }
				: e,
		);
		const p1 = writeJson(join(f.base, "receipt-w2g-annotation.json"), annotation);
		const s1 = stageArgs(f, join(f.base, "stage-w2g-annotation"), ["--candidate-commit", f.candDrift, "--review", p1]);
		expect(s1.status).toBe(3);
		expect(s1.json.publication_state).toBe("BLOCKED");
		expect(s1.json.blocked_reasons.some((b: string) => b.startsWith("STALE_ANCHOR_RETAINED"))).toBe(true);

		// (2) actual downgrade — anchor removed, availability UNKNOWN, evidence null.
		const downgraded = JSON.parse(JSON.stringify(baseReceipt)) as Record<string, any>;
		downgraded.baseline = baseline;
		downgraded.affected = (downgraded.affected as Record<string, any>[]).map((e) =>
			e.id === "cm.probe.removable"
				? {
						id: e.id,
						disposition: "STALE_UNQUALIFIED",
						justification: "supporting anchor removed at candidate; availability downgraded to UNKNOWN",
						harness: { clinemm: { availability: "UNKNOWN", evidence: null, anchors: [], negativeSearchScope: null } },
					}
				: e,
		);
		const p2 = writeJson(join(f.base, "receipt-w2g-downgraded.json"), downgraded);
		const s2 = stageArgs(f, join(f.base, "stage-w2g-downgraded"), ["--candidate-commit", f.candDrift, "--review", p2]);
		expect(s2.status).toBe(0);
		expect(s2.json.publication_state).toBe("CANDIDATE_VALIDATED");
	});

	test("W2-h STALE_UNQUALIFIED with a promoted comparison is refused", () => {
		const f = makeFixture();
		const receipt = JSON.parse(JSON.stringify(reviewedDriftReceipt(f))) as Record<string, any>;
		receipt.affected = (receipt.affected as Record<string, any>[]).map((e) =>
			e.id === "cm.probe.removable"
				? {
						id: e.id,
						disposition: "STALE_UNQUALIFIED",
						justification: "claims PARTIAL_OVERLAP while annotated stale",
						claim: { comparison: "PARTIAL_OVERLAP" },
					}
				: e,
		);
		const p = writeJson(join(f.base, "receipt-w2h.json"), receipt);
		const s = stageArgs(f, join(f.base, "stage-w2h"), ["--candidate-commit", f.candDrift, "--review", p]);
		expect(s.status).toBe(3);
		expect(s.json.publication_state).toBe("BLOCKED");
		expect(s.json.blocked_reasons.some((b: string) => b.startsWith("STALE_REQUIRES_UNQUALIFIED"))).toBe(true);
	});

	test("W2-i a claimed RE_RUN negative-scope receipt needs a non-empty note", () => {
		const r = stageWithReceipt((receipt) => {
			receipt.affected = (receipt.affected as Record<string, any>[]).map((e) =>
				e.id === "cm.brq.probe" ? { ...e, negative_search: { status: "RE_RUN", note: "  " } } : e,
			);
		});
		expect(r.status).toBe(3);
		expect(r.blocked_reasons.some((b) => b.startsWith("NEGATIVE_SCOPE_RECEIPT_UNBOUND"))).toBe(true);
	});
});

function fakeResponse(status: number, body?: string) {
	return {
		status,
		ok: status === 200,
		body: undefined,
		text: async () => (body === undefined ? "" : body),
	};
}

function observationDetect(obs: Record<string, any>) {
	const f = makeFixture();
	const p = writeJson(join(f.base, "observation.json"), obs);
	return runCli([
		"--mode", "detect", "--root", f.ws, "--clinemm-repo", f.src, "--opencode-repo", f.opencode,
		"--candidate-commit", f.c1, "--release-observation", p,
	]);
}

function detectNoObservation(f: ReturnType<typeof makeFixture>) {
	return runCli([
		"--mode", "detect", "--root", f.ws, "--clinemm-repo", f.src, "--opencode-repo", f.opencode,
		"--candidate-commit", f.c1,
	]);
}

describe("ACT-CLINEMM-CHP-04-B-C1 — W3 stable-release observation adapter and detector connection", () => {
	test("W3-a fixed canonical endpoint, no credentials, metadata only (commit/tree never inferred)", async () => {
		let calledUrl = "";
		let calledHeaders: Record<string, string> = {};
		let calledInit: Record<string, any> = {};
		const obs = await readLatestRelease({
			fetchImpl: async (url, init) => {
				calledUrl = url;
				calledInit = init;
				calledHeaders = (init.headers ?? {}) as Record<string, string>;
				return fakeResponse(
					200,
					JSON.stringify({
						tag_name: "v2.6.6",
						draft: false,
						prerelease: false,
						target_commitish: "dev",
						published_at: "2026-12-01T00:00:00Z",
					}),
				);
			},
		});
		expect(calledUrl).toBe(CANONICAL_RELEASE_ENDPOINT);
		expect(calledUrl).toBe("https://api.github.com/repos/anomalyco/opencode/releases/latest");
		expect(Object.keys(calledHeaders).map((h) => h.toLowerCase())).not.toContain("authorization");
		expect(calledInit.redirect).toBe("error");
		expect(obs.observation_status).toBe("OBSERVED");
		expect(obs.tag).toBe("v2.6.6");
		expect(obs.commit).toBeNull();
		expect(obs.tree).toBeNull();
		expect(obs.metadata_only).toBe(true);
		// target_commitish (a branch name) is metadata only, never a commit identity.
		expect(obs.metadata?.target_commitish).toBe("dev");
	});

	test("W3-b same tag WITHOUT a verified identity is STABLE_METADATA_UNVERIFIED (not SAME_VERIFIED_STABLE)", async () => {
		const obs = await readLatestRelease({
			fetchImpl: async () =>
				fakeResponse(200, JSON.stringify({ tag_name: "v2.6.6", draft: false, prerelease: false, target_commitish: "dev" })),
		});
		const r = observationDetect(obs as unknown as Record<string, any>);
		expect(r.status).toBe(0);
		expect(r.json.release_observation.outcome).toBe("STABLE_METADATA_UNVERIFIED");
		expect(r.json.freshness.opencode).toBe("STABLE_METADATA_UNVERIFIED");
		expect(r.json.release_observation.accepted_stable_tag).toBe("v2.6.6");
		expect(String(r.json.release_observation.retention)).toContain("FRESHNESS_UNKNOWN");
	});

	test("W3-c a different admitted stable tag is NEW_STABLE_OBSERVED and pending custody", async () => {
		const obs = await readLatestRelease({
			fetchImpl: async () => fakeResponse(200, JSON.stringify({ tag_name: "v2.7.0", draft: false, prerelease: false })),
		});
		const r = observationDetect(obs as unknown as Record<string, any>);
		expect(r.status).toBe(0);
		expect(r.json.release_observation.outcome).toBe("NEW_STABLE_OBSERVED");
		expect(r.json.release_observation.verified_in_local_custody).toBe(false);
		expect(r.json.release_observation.admitted_stable_tag).toBe("v2.7.0");
		expect(String(r.json.release_observation.acquisition_requirement ?? "")).toContain("acquire");
	});

	test("W3-d draft / prerelease metadata is excluded from stable", async () => {
		for (const payload of [
			{ tag_name: "v2.7.0", draft: false, prerelease: true },
			{ tag_name: "v2.7.0", draft: true, prerelease: false },
		]) {
			const obs = await readLatestRelease({ fetchImpl: async () => fakeResponse(200, JSON.stringify(payload)) });
			expect(obs.observation_status).toBe("OBSERVED");
			const r = observationDetect(obs as unknown as Record<string, any>);
			expect(r.json.release_observation.outcome).toBe("METADATA_UNAVAILABLE");
			expect(r.json.release_observation.rejected_candidates.length).toBeGreaterThan(0);
			expect(r.json.release_observation.accepted_stable_tag).toBe("v2.6.6");
		}
	});

	test("W3-e invalid shape / invalid JSON -> INVALID_RESPONSE -> METADATA_UNAVAILABLE with freshness UNKNOWN", async () => {
		const bodies: string[] = [
			"{not valid json",
			JSON.stringify([{ tag_name: "v2.7.0", draft: false, prerelease: false }]),
			JSON.stringify({ draft: false, prerelease: false }),
			JSON.stringify({ tag_name: "v2.7.0" }),
		];
		for (const body of bodies) {
			const obs = await readLatestRelease({ fetchImpl: async () => fakeResponse(200, body) });
			expect(obs.observation_status).toBe("INVALID_RESPONSE");
			const r = observationDetect(obs as unknown as Record<string, any>);
			expect(r.json.release_observation.outcome).toBe("METADATA_UNAVAILABLE");
			expect(String(r.json.release_observation.retention)).toContain("FRESHNESS_UNKNOWN");
			expect(r.json.freshness.clinemm).toBe("SAME_PIN");
		}
	});

	test("W3-f HTTP error / rate limit / timeout / oversize are distinct and keep the offline report", async () => {
		const http = await readLatestRelease({ fetchImpl: async () => fakeResponse(500) });
		expect(http.observation_status).toBe("HTTP_ERROR");
		const rate = await readLatestRelease({ fetchImpl: async () => fakeResponse(429) });
		expect(rate.observation_status).toBe("RATE_LIMITED");
		const forbidden = await readLatestRelease({ fetchImpl: async () => fakeResponse(403) });
		expect(forbidden.observation_status).toBe("RATE_LIMITED");
		const timedOut = await readLatestRelease({
			timeoutMs: 100,
			fetchImpl: (_url, init) =>
				new Promise((_resolve, reject) => {
					(init.signal as AbortSignal).addEventListener("abort", () =>
						reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
					);
				}),
		});
		expect(timedOut.observation_status).toBe("TIMEOUT");
		const oversize = await readLatestRelease({
			maxBytes: 100,
			fetchImpl: async () =>
				fakeResponse(200, JSON.stringify({ tag_name: "v2.7.0", draft: false, prerelease: false, pad: "x".repeat(500) })),
		});
		expect(oversize.observation_status).toBe("INVALID_RESPONSE");
		for (const obs of [http, rate, forbidden, timedOut, oversize]) {
			const r = observationDetect(obs as unknown as Record<string, any>);
			expect(r.json.release_observation.outcome).toBe("METADATA_UNAVAILABLE");
			expect(r.json.freshness.clinemm).toBe("SAME_PIN");
			expect(String(r.json.release_observation.retention)).toContain("FRESHNESS_UNKNOWN");
		}
	});

	test("W3-g a conflicting tag identity in custody still blocks admission", async () => {
		const f = makeFixture();
		const conflictRepo = join(f.base, "opencode-conflict");
		mkdirSync(conflictRepo, { recursive: true });
		gitOut(conflictRepo, ["init", "-q", "-b", "main"]);
		gitOut(conflictRepo, ["config", "user.email", "fixture@example.test"]);
		gitOut(conflictRepo, ["config", "user.name", "Fixture"]);
		writeFileSync(join(conflictRepo, "README.md"), "# conflicting custody\n", "utf8");
		commitAll(conflictRepo, "other commit");
		gitOut(conflictRepo, ["tag", "-a", "-m", "v2.6.6", "v2.6.6"]);
		const obs = await readLatestRelease({
			fetchImpl: async () => fakeResponse(200, JSON.stringify({ tag_name: "v2.6.6", draft: false, prerelease: false })),
		});
		const p = writeJson(join(f.base, "observation.json"), obs);
		const r = runCli([
			"--mode", "detect", "--root", f.ws, "--clinemm-repo", f.src, "--opencode-repo", conflictRepo,
			"--candidate-commit", f.c1, "--release-observation", p,
		]);
		expect(r.status).toBe(3);
		expect(r.json.publication_state).toBe("BLOCKED");
		expect(r.json.release_observation.outcome).toBe("TAG_IDENTITY_CONFLICT");
	});

	test("W3-h offline fallback: no observation keeps the local drift report and freshness UNKNOWN", () => {
		const f = makeFixture();
		const r = detectNoObservation(f);
		expect(r.status).toBe(0);
		expect(r.json.release_observation.outcome).toBe("METADATA_UNAVAILABLE");
		expect(r.json.freshness.clinemm).toBe("SAME_PIN");
		expect(r.json.freshness.opencode).toBe("METADATA_UNAVAILABLE");
		expect(existsSync(f.ws)).toBe(true);
	});
});
