#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-04-B — executable qualification of the periodic maintenance
 * path (`maintain-comparison.ts`) against disposable synthetic committed trees
 * and inert metadata fixtures.
 *
 * These fixtures exercise REAL behavior: the real CLI, the real
 * advance-comparison-snapshot.ts, the real validate.ts and the real
 * render-matrix.ts. Assertions are about outcomes derived from the contract
 * (states, dispositions, digests, bytes, exit codes), never fixture constants.
 *
 * The disposable-repository fixture builders live in
 * maintain-comparison.fixture.ts (extracted unchanged by ACT-CLINEMM-CHP-04-B-C1)
 * so the C1 publication-integrity witnesses use the same fixture.
 *
 * Targeted fixtures:
 *   1 identical pins -> NO_CHANGE, no redundant epoch, accepted bytes unchanged
 *   2 modified/add/remove candidate-bearing paths -> anchor mapping + discovery
 *   3 indirect dependency drift with unchanged direct anchor -> review (BRQ)
 *   4 negative-scope change -> re-run/review or stale, never retained absence
 *   5 release observation: new stable pending / metadata unavailable != no
 *     change / dev+prerelease excluded / conflicting tag blocked
 *   6 repeated immutable advancement conserves history; collision refused
 *   7 staged validation failure leaves accepted epoch and canonical bytes intact
 *   8 stale review or changed baseline refused; reviewed candidate accepted once
 *   9 deterministic report + four candidate projections; content-reviewed count
 *  10 read-only invocation never changes accepted canonical files
 */

import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	commitAll,
	detect,
	gitOut,
	initRepo,
	INVENTORY,
	LEAVES,
	makeFixture,
	makeReceipt,
	reviewedDriftReceipt,
	runCli,
	sha256,
	stageArgs,
	writeFiles,
	wsSnapshot,
	writeJson,
} from "./maintain-comparison.fixture";

describe("ACT-CLINEMM-CHP-04-B — read-only drift detection (fixture 1/2/3/4)", () => {
	test("1. identical pins -> NO_CHANGE, no redundant epoch, accepted bytes unchanged", () => {
		const f = makeFixture();
		const before = wsSnapshot(f.ws);
		const r = detect(f, ["--candidate-commit", f.c1]);
		expect(r.status).toBe(0);
		expect(r.json.publication_state).toBe("NO_CHANGE");
		expect(r.json.freshness.clinemm).toBe("SAME_PIN");
		expect(r.json.drift.clinemm.added + r.json.drift.clinemm.changed + r.json.drift.clinemm.removed).toBe(0);
		expect(wsSnapshot(f.ws)).toEqual(before);

		const stageRoot = join(f.base, "stage-nochange");
		const s = runCli([
			"--mode",
			"stage",
			"--root",
			f.ws,
			"--clinemm-repo",
			f.src,
			"--opencode-repo",
			f.opencode,
			"--candidate-commit",
			f.c1,
			"--stage-root",
			stageRoot,
		]);
		expect(s.json.publication_state).toBe("NO_CHANGE");
		expect(existsSync(stageRoot)).toBe(false);
		expect(wsSnapshot(f.ws)).toEqual(before);
	});

	test("2. modified/add/remove candidate-bearing paths -> anchor mapping and discovery lead", () => {
		const f = makeFixture();
		const r = detect(f, ["--candidate-commit", f.candDrift]);
		expect(r.status).toBe(0);
		expect(r.json.publication_state).toBe("DRIFT_REVIEW_REQUIRED");
		expect(r.json.drift.clinemm.status).toBe("DRIFT");
		expect(r.json.drift.clinemm.added).toBeGreaterThan(0);
		expect(r.json.drift.clinemm.removed).toBeGreaterThan(0);
		expect(r.json.drift.clinemm.changed).toBeGreaterThan(0);
		expect(r.json.drift.clinemm.pending_count).toBe(0);
		expect(r.json.unaccounted_leaf_count).toBe(0);

		const changedPaths: string[] = r.json.drift.clinemm.changes.map((c: Record<string, any>) => c.path);
		expect(changedPaths).toContain("apps/probe/consumer.ts");
		const removedChanges = r.json.drift.clinemm.changes.filter((c: Record<string, any>) => c.status === "REMOVED");
		expect(removedChanges.map((c: Record<string, any>) => c.path)).toContain("apps/probe/removable.ts");

		const byId = new Map<string, Record<string, any>>(
			r.json.affected_capabilities.map((a: Record<string, any>) => [String(a.id), a]),
		);
		expect(byId.get("cm.probe.gated")?.disposition).toBe("CHANGED_REVIEW_REQUIRED");
		expect(byId.get("cm.probe.removable")?.disposition).toBe("STALE_UNQUALIFIED");
		expect(byId.get("cm.brq.probe")?.disposition).toBe("CHANGED_REVIEW_REQUIRED");
		expect(r.json.discovery_leads).toContain("apps/probe/new-feature.ts");
		expect(r.json.scopes.review_required).toContain("cm.probe.gated");
		expect(r.json.scopes.stale_unqualified).toContain("cm.probe.removable");
	});

	test("3. BRQ class: indirect dependency changes with unchanged direct anchor -> review required", () => {
		const f = makeFixture();
		const r = detect(f, ["--candidate-commit", f.candBrq]);
		expect(r.status).toBe(0);
		expect(r.json.drift.clinemm.status).toBe("DRIFT");
		const byId = new Map<string, Record<string, any>>(
			r.json.affected_capabilities.map((a: Record<string, any>) => [String(a.id), a]),
		);
		const brq = byId.get("cm.brq.probe");
		expect(brq?.disposition).toBe("CHANGED_REVIEW_REQUIRED");
		// The direct anchor (coordinator.ts) did NOT change: the machine must NOT
		// carry the claim forward on the strength of the anchor alone.
		expect(brq?.changed_direct_anchors).toEqual([]);
		expect(brq?.changed_dependencies.negative_scope).toContain("clinemm:apps/probe/activation-policy.ts");
		expect(brq?.changed_dependencies.contract_text).toContain("clinemm:apps/probe/activation-policy.ts");
		expect(String(brq?.reopen_requirement ?? "")).toContain("review");
		// A capability whose anchors and dependencies are untouched is discriminated.
		expect(byId.get("cm.probe.gated")?.disposition).toBe("UNCHANGED_REBOUND");
	});

	test("4. negative-scope change -> re-run/review or stale; a review omitting it is blocked", () => {
		const f = makeFixture();
		const receipt = reviewedDriftReceipt(f);
		// Remove the negative-scope handling for cm.brq.probe.
		const stripped = {
			...receipt,
			affected: (receipt.affected as Record<string, any>[]).map((entry) =>
				entry.id === "cm.brq.probe" ? { ...entry, negative_search: undefined } : entry,
			),
		};
		const receiptPath = writeJson(join(f.base, "receipt-no-negscope.json"), stripped);
		const stageRoot = join(f.base, "stage-negscope");
		const s = runCli([
			"--mode",
			"stage",
			"--root",
			f.ws,
			"--clinemm-repo",
			f.src,
			"--opencode-repo",
			f.opencode,
			"--candidate-commit",
			f.candDrift,
			"--stage-root",
			stageRoot,
			"--review",
			receiptPath,
		]);
		expect(s.status).toBe(3);
		expect(s.json.publication_state).toBe("BLOCKED");
		expect(s.json.blocked_reasons.some((b: string) => b.startsWith("UNHANDLED_NEGATIVE_SCOPE"))).toBe(true);
	});

	test("10. read-only invocation never changes accepted canonical files even when drift exists", () => {
		const f = makeFixture();
		const before = wsSnapshot(f.ws);
		const headBefore = gitOut(f.ws, ["rev-parse", "HEAD"]).trim();
		for (let i = 0; i < 2; i += 1) {
			const r = detect(f, ["--candidate-commit", f.candDrift]);
			expect(r.status).toBe(0);
			expect(r.json.publication_state).toBe("DRIFT_REVIEW_REQUIRED");
		}
		expect(wsSnapshot(f.ws)).toEqual(before);
		expect(gitOut(f.ws, ["rev-parse", "HEAD"]).trim()).toBe(headBefore);
	});
});

describe("ACT-CLINEMM-CHP-04-B — stable-release observation (fixture 5)", () => {
	test("5a. offline / metadata unavailable is distinct from same-pin and retains the stable pin", () => {
		const f = makeFixture();
		const r = detect(f, ["--candidate-commit", f.c1]);
		expect(r.status).toBe(0);
		expect(r.json.release_observation.outcome).toBe("METADATA_UNAVAILABLE");
		expect(r.json.freshness.clinemm).toBe("SAME_PIN");
		expect(r.json.freshness.opencode).toBe("METADATA_UNAVAILABLE");
		expect(r.json.release_observation.retention).toContain("FRESHNESS_UNKNOWN");
		expect(r.json.release_observation.accepted_stable_tag).toBe("v2.6.6");
	});

	test("5b. observed new stable without local verified object is PENDING with acquisition requirement", () => {
		const f = makeFixture();
		const obs = writeJson(join(f.base, "obs-new.json"), {
			retrieval_time: "2026-12-20T07:37:00Z",
			source: "https://api.github.com/repos/anomalyco/opencode/releases?per_page=10",
			tag: "v2.7.0",
			commit: "1".repeat(40),
			tree: "2".repeat(40),
			prerelease: false,
			draft: false,
		});
		const r = detect(f, ["--candidate-commit", f.c1, "--release-observation", obs]);
		expect(r.status).toBe(0);
		expect(r.json.release_observation.outcome).toBe("NEW_STABLE_OBSERVED");
		expect(r.json.release_observation.verified_in_local_custody).toBe(false);
		expect(String(r.json.release_observation.acquisition_requirement ?? "")).toContain("acquire");
		expect(r.json.release_observation.accepted_stable_commit).toBe(f.o1);
	});

	test("5c. dev/prerelease tags are excluded from stable", () => {
		const f = makeFixture();
		for (const [name, obs] of [
			["dev", { tag: "v2.7.0-dev.1" }],
			["pre", { tag: "v2.7.0", prerelease: true }],
			["branch", { tag: "dev" }],
		] as const) {
			const p = writeJson(join(f.base, `obs-${name}.json`), {
				source: "https://api.github.com/repos/anomalyco/opencode/releases?per_page=10",
				...obs,
			});
			const r = detect(f, ["--candidate-commit", f.c1, "--release-observation", p]);
			expect(r.json.release_observation.outcome).toBe("METADATA_UNAVAILABLE");
			expect(r.json.release_observation.rejected_candidates.length).toBeGreaterThan(0);
			expect(r.json.release_observation.accepted_stable_commit).toBe(f.o1);
		}
	});

	test("5d. existing tag pointing at a different object is a TAG_IDENTITY_CONFLICT and blocks", () => {
		const f = makeFixture();
		// A second opencode custody repo where refs/tags/v2.6.6 points elsewhere.
		const conflictRepo = join(f.base, "opencode-conflict");
		initRepo(conflictRepo);
		writeFiles(conflictRepo, { "README.md": "# conflicting custody\n" });
		const other = commitAll(conflictRepo, "other commit");
		gitOut(conflictRepo, ["tag", "-a", "-m", "v2.6.6", "v2.6.6", other]);
		const r = runCli([
			"--mode",
			"detect",
			"--root",
			f.ws,
			"--clinemm-repo",
			f.src,
			"--opencode-repo",
			conflictRepo,
			"--candidate-commit",
			f.c1,
		]);
		expect(r.status).toBe(3);
		expect(r.json.publication_state).toBe("BLOCKED");
		expect(r.json.release_observation.outcome).toBe("TAG_IDENTITY_CONFLICT");
		expect(r.json.blocked_reasons.some((b: string) => b.startsWith("TAG_IDENTITY_CONFLICT"))).toBe(true);
	});

	test("5e. latest admissible stable resolving to the accepted identity is SAME_VERIFIED_STABLE", () => {
		const f = makeFixture();
		const obs = writeJson(join(f.base, "obs-same.json"), {
			source: "https://api.github.com/repos/anomalyco/opencode/releases?per_page=10",
			tag: "v2.6.6",
			commit: f.o1,
			tree: f.ot1,
			prerelease: false,
			draft: false,
		});
		const r = detect(f, ["--candidate-commit", f.c1, "--release-observation", obs]);
		expect(r.status).toBe(0);
		expect(r.json.release_observation.outcome).toBe("SAME_VERIFIED_STABLE");
		expect(r.json.release_observation.verified_in_local_custody).toBe(true);
	});
});

function stageArgs(f: Fixture, stageRoot: string, extra: readonly string[] = []): CliResult {
	return runCli([
		"--mode",
		"stage",
		"--root",
		f.ws,
		"--clinemm-repo",
		f.src,
		"--opencode-repo",
		f.opencode,
		"--stage-root",
		stageRoot,
		...extra,
	]);
}

describe("ACT-CLINEMM-CHP-04-B — private staging, review and publication gate (6/7/8/9)", () => {
	test("9. deterministic report and four candidate projections; content-reviewed count truthful", () => {
		const f = makeFixture();
		const r1 = detect(f, ["--candidate-commit", f.candDrift]);
		const r2 = detect(f, ["--candidate-commit", f.candDrift]);
		expect(r1.stdout).toBe(r2.stdout);

		const stageRoot = join(f.base, "stage-reviewed");
		const receiptPath = writeJson(join(f.base, "receipt.json"), reviewedDriftReceipt(f));
		const reviewedPath = join(f.base, "content-reviewed.json");
		writeFileSync(reviewedPath, JSON.stringify(["apps/probe/consumer.ts"]) + "\n", "utf8");
		const s = stageArgs(f, stageRoot, [
			"--candidate-commit",
			f.candDrift,
			"--review",
			receiptPath,
			"--content-reviewed",
			reviewedPath,
		]);
		expect(s.status).toBe(0);
		expect(s.json.publication_state).toBe("CANDIDATE_VALIDATED");
		expect(s.json.content_reviewed_count).toBe(1);
		expect(s.json.stage.validator.result).toBe("PASS");
		const manifest = JSON.parse(readFileSync(join(stageRoot, "candidate-manifest.json"), "utf8")) as Record<string, any>;
		expect(manifest.content_reviewed_count).toBe(1);
		expect(manifest.validator.result).toBe("PASS");
		for (const rel of [
			"docs/upstream-parity/chp-capability-matrix.md",
			"docs/upstream-parity/chp-capability-matrix.csv",
			"docs/upstream-parity/chp-decision-summary.md",
			"docs/upstream-parity/chp-claim-cards.md",
		]) {
			expect(existsSync(join(stageRoot, rel))).toBe(true);
			expect(manifest.documents[rel]).toBe(sha256(readFileSync(join(stageRoot, rel))));
		}
		// Truthful content-reviewed count: without --content-reviewed it is zero.
		const bare = join(f.base, "stage-unreviewed");
		const s2 = stageArgs(f, bare, ["--candidate-commit", f.candDrift]);
		expect(s2.json.publication_state).toBe("DRIFT_REVIEW_REQUIRED");
		expect(s2.json.content_reviewed_count).toBe(0);
	});

	test("7. staged validation failure leaves accepted epoch and all canonical bytes intact", () => {
		const f = makeFixture();
		const before = wsSnapshot(f.ws);
		const headBefore = gitOut(f.ws, ["rev-parse", "HEAD"]).trim();
		// Review carries a stale anchor object id -> validator must fail closed.
		const bad = reviewedDriftReceipt(f);
		const affected = (bad.affected as Record<string, any>[]).map((entry) => {
			if (entry.id !== "cm.probe.gated") return entry;
			const anchors = (entry.harness.clinemm.anchors as Record<string, any>[]).map((a) => ({ ...a, objectId: "0".repeat(40) }));
			return { ...entry, harness: { clinemm: { anchors } } };
		});
		const receiptPath = writeJson(join(f.base, "receipt-bad-anchors.json"), { ...bad, affected });
		const stageRoot = join(f.base, "stage-invalid");
		const s = stageArgs(f, stageRoot, ["--candidate-commit", f.candDrift, "--review", receiptPath]);
		expect(s.status).toBe(3);
		expect(s.json.publication_state).toBe("BLOCKED");
		expect(s.json.blocked_reasons.some((b: string) => b.startsWith("VALIDATION_FAILED"))).toBe(true);
		expect(wsSnapshot(f.ws)).toEqual(before);
		expect(gitOut(f.ws, ["rev-parse", "HEAD"]).trim()).toBe(headBefore);
	});

	test("8a. stale review receipt and changed baseline are refused", () => {
		const f = makeFixture();
		const stageRoot = join(f.base, "stage-stale");
		const good = reviewedDriftReceipt(f);
		const receiptPath = writeJson(join(f.base, "receipt-good.json"), good);
		const st = stageArgs(f, stageRoot, ["--candidate-commit", f.candDrift, "--review", receiptPath]);
		expect(st.json.publication_state).toBe("CANDIDATE_VALIDATED");

		// Stale receipt: baseline digest mismatch.
		const stale = writeJson(join(f.base, "receipt-stale.json"), {
			...good,
			baseline: { ...good.baseline, catalogue_sha256: "0".repeat(64) },
		});
		const p1 = runCli([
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
			stale,
			"--authorize-publish",
		]);
		expect(p1.status).toBe(3);
		expect(p1.json.publication_state).toBe("BLOCKED");
		expect(p1.json.blocked_reasons.some((b: string) => b.startsWith("REVIEW_BINDING_MISMATCH") || b.startsWith("STALE_REVIEW"))).toBe(true);

		// Concurrent baseline change committed after staging -> refused.
		const canonCatalogue = join(f.ws, `${INVENTORY}/capabilities.json`);
		const original = readFileSync(canonCatalogue, "utf8");
		writeFileSync(canonCatalogue, original.replace(/"fixture catalogue"/, '"fixture catalogue (edited)"'), "utf8");
		commitAll(f.ws, "concurrent baseline edit");
		const p2 = runCli([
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
		]);
		expect(p2.status).toBe(3);
		expect(p2.json.publication_state).toBe("BLOCKED");
		expect(p2.json.blocked_reasons.some((b: string) => b.startsWith("STALE_REVIEW"))).toBe(true);
	});

	test("8b. reviewed valid candidate prepares ONE non-mutating proposal; operator-only fast-forward accepts it in the fixture; repeat is refused", () => {
		const f = makeFixture();
		const stageRoot = join(f.base, "stage-accept");
		const receiptPath = writeJson(join(f.base, "receipt-accept.json"), reviewedDriftReceipt(f));
		const st = stageArgs(f, stageRoot, ["--candidate-commit", f.candDrift, "--review", receiptPath]);
		expect(st.json.publication_state).toBe("CANDIDATE_VALIDATED");
		const headBefore = gitOut(f.ws, ["rev-parse", "HEAD"]).trim();
		const headTreeBefore = gitOut(f.ws, ["rev-parse", "HEAD^{tree}"]).trim();
		const indexBefore = sha256(gitOut(f.ws, ["ls-files", "-s"]));
		const snapshotBefore = wsSnapshot(f.ws);
		const priorLeaves = readFileSync(join(f.ws, `${LEAVES}/${f.key1}.leaves.tsv`), "utf8");
		const sentinel = join(f.ws, "sentinel-untracked.txt");
		writeFileSync(sentinel, "operator sentinel\n", "utf8");

		const publishArgs = (authorize: boolean): string[] => [
			"--mode", "publish", "--root", f.ws, "--clinemm-repo", f.src, "--opencode-repo", f.opencode,
			"--stage-root", stageRoot, "--review", receiptPath, ...(authorize ? ["--authorize-publish"] : []),
		];

		// Without operator authorization: NOT_PUBLISHED, canonical subject unchanged.
		const unauth = runCli(publishArgs(false));
		expect(unauth.status).toBe(0);
		expect(unauth.json.publication_state).toBe("CANDIDATE_VALIDATED");
		expect(unauth.json.publication.status).toBe("NOT_PUBLISHED");
		expect(gitOut(f.ws, ["rev-parse", "HEAD"]).trim()).toBe(headBefore);

		// Explicit operator authorization prepares ONE immutable proposal OBJECT.
		// It is NOT an acceptance: branch, index, worktree and accepted bytes are untouched.
		const pub = runCli(publishArgs(true));
		expect(pub.status).toBe(0);
		expect(pub.json.publication_state).toBe("PROPOSAL_READY");
		expect(pub.json.publication.status).toBe("PROPOSAL_PREPARED");
		expect(pub.json.publication.moved_branch).toBe(false);
		expect(pub.json.publication.wrote_index_or_worktree).toBe(false);
		expect(gitOut(f.ws, ["rev-parse", "HEAD"]).trim()).toBe(headBefore);
		expect(gitOut(f.ws, ["rev-parse", "HEAD^{tree}"]).trim()).toBe(headTreeBefore);
		expect(sha256(gitOut(f.ws, ["ls-files", "-s"]))).toBe(indexBefore);
		expect(wsSnapshot(f.ws)).toEqual(snapshotBefore);
		expect(existsSync(sentinel)).toBe(true);
		const proposalCommit = String(pub.json.publication.proposal_commit);
		const proposalTree = String(pub.json.publication.proposal_tree);
		expect(pub.json.publication.base_commit).toBe(headBefore);
		expect(gitOut(f.ws, ["cat-file", "-t", proposalCommit]).trim()).toBe("commit");
		expect(gitOut(f.ws, ["rev-parse", `${proposalCommit}^{tree}`]).trim()).toBe(proposalTree);
		expect(gitOut(f.ws, ["rev-parse", `${proposalCommit}^`]).trim()).toBe(headBefore);
		// The proposal tree carries the exact staged candidate bytes.
		const changed = pub.json.publication.files as string[];
		expect(changed).toContain(`${INVENTORY}/capabilities.json`);
		for (const rel of changed) {
			expect(gitOut(f.ws, ["show", `${proposalCommit}:${rel}`])).toBe(readFileSync(join(stageRoot, rel), "utf8"));
		}

		// Repeating the authorized gate before integration yields the SAME deterministic
		// proposal object and still moves no branch (no duplicate acceptance).
		const again = runCli(publishArgs(true));
		expect(again.status).toBe(0);
		expect(again.json.publication_state).toBe("PROPOSAL_READY");
		expect(again.json.publication.proposal_commit).toBe(proposalCommit);
		expect(gitOut(f.ws, ["rev-parse", "HEAD"]).trim()).toBe(headBefore);

		// Operator-owned integration (documented safe manual step, disposable fixture only):
		// fast-forward only; it refuses on a dirty worktree or moved HEAD and never resets.
		gitOut(f.ws, ["merge", "--ff-only", proposalCommit]);
		const newHead = gitOut(f.ws, ["rev-parse", "HEAD"]).trim();
		expect(newHead).toBe(proposalCommit);
		expect(gitOut(f.ws, ["rev-parse", `${newHead}^`]).trim()).toBe(headBefore);
		expect(gitOut(f.ws, ["rev-list", "--count", `${headBefore}..${newHead}`]).trim()).toBe("1");
		const message = gitOut(f.ws, ["log", "-1", "--format=%B", newHead]);
		expect(message).toContain(`clinemm-${f.candDrift}`);
		expect(message).toContain(f.key1);
		expect(readFileSync(join(f.ws, `${LEAVES}/${f.key1}.leaves.tsv`), "utf8")).toBe(priorLeaves);
		const inventory = JSON.parse(readFileSync(join(f.ws, `${INVENTORY}/source-inventory.json`), "utf8")) as Record<string, any>;
		const keys = (inventory.snapshots as Record<string, any>[]).map((s) => String(s.key));
		expect(keys).toContain(f.key1);
		expect(keys).toContain(`clinemm-${f.candDrift}`);
		expect(inventory.superseded_comparison_pins[f.key1]).toBeTruthy();
		expect(gitOut(f.ws, ["status", "--porcelain", "--untracked-files=no"]).trim()).toBe("");
		expect(existsSync(sentinel)).toBe(true);

		// Repeat acceptance after integration with the now-stale receipt is refused.
		const after = runCli(publishArgs(true));
		expect(after.status).toBe(3);
		expect(after.json.publication_state).toBe("BLOCKED");
		expect(gitOut(f.ws, ["rev-parse", "HEAD"]).trim()).toBe(newHead);
	});

	test("6. repeated immutable advancement conserves history; key collision refused before writes", () => {
		const f = makeFixture();
		const before = wsSnapshot(f.ws);
		// Collision: reusing the active snapshot key is refused before any write.
		const collideRoot = join(f.base, "stage-collide");
		const collide = stageArgs(f, collideRoot, [
			"--candidate-commit",
			f.candDrift,
			"--key",
			f.key1,
		]);
		expect(collide.status).toBe(3);
		expect(collide.json.publication_state).toBe("BLOCKED");
		expect(collide.json.blocked_reasons.some((b: string) => b.startsWith("SNAPSHOT_KEY_COLLISION"))).toBe(true);
		expect(existsSync(collideRoot)).toBe(false);
		expect(wsSnapshot(f.ws)).toEqual(before);

		// Advance once (reviewed proposal prepared and then integrated by the
		// operator — documented fast-forward — in this disposable fixture), then
		// advance again with a different candidate: every prior snapshot record
		// and leaf manifest is conserved.
		const s1 = join(f.base, "stage-advance-1");
		const r1 = writeJson(join(f.base, "receipt-advance-1.json"), reviewedDriftReceipt(f));
		const st1 = stageArgs(f, s1, ["--candidate-commit", f.candDrift, "--review", r1]);
		expect(st1.json.publication_state).toBe("CANDIDATE_VALIDATED");
		const pub1 = runCli([
			"--mode",
			"publish",
			"--root",
			f.ws,
			"--clinemm-repo",
			f.src,
			"--opencode-repo",
			f.opencode,
			"--stage-root",
			s1,
			"--review",
			r1,
			"--authorize-publish",
		]);
		expect(pub1.json.publication_state).toBe("PROPOSAL_READY");
		const proposalCommit1 = String(pub1.json.publication.proposal_commit);
		gitOut(f.ws, ["merge", "--ff-only", proposalCommit1]);
		expect(gitOut(f.ws, ["rev-parse", "HEAD"]).trim()).toBe(proposalCommit1);
		const priorLeaves = readFileSync(join(f.ws, `${LEAVES}/clinemm-${f.candDrift}.leaves.tsv`), "utf8");

		// Second advancement (unreviewed): DRIFT_REVIEW_REQUIRED, append-only.
		const s2 = join(f.base, "stage-advance-2");
		const st2 = stageArgs(f, s2, ["--candidate-commit", f.candBrq]);
		expect(st2.json.publication_state).toBe("DRIFT_REVIEW_REQUIRED");
		const stageInv = JSON.parse(readFileSync(join(s2, `${INVENTORY}/source-inventory.json`), "utf8")) as Record<string, any>;
		const keys = (stageInv.snapshots as Record<string, any>[]).map((s) => String(s.key));
		expect(keys).toContain(f.key1);
		expect(keys).toContain(`clinemm-${f.candDrift}`);
		expect(keys).toContain(`clinemm-${f.candBrq}`);
		// The prior snapshot leaf manifest is byte-identical in the new stage.
		expect(readFileSync(join(s2, `${LEAVES}/clinemm-${f.candDrift}.leaves.tsv`), "utf8")).toBe(priorLeaves);
		expect(readFileSync(join(s2, `${LEAVES}/${f.key1}.leaves.tsv`), "utf8")).toBe(
			readFileSync(join(f.ws, `${LEAVES}/${f.key1}.leaves.tsv`), "utf8"),
		);
	});
});
