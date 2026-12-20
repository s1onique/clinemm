#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-04-A — repeat-advance custody invariants for
 * `advance-comparison-snapshot.ts`.
 *
 * CHP-02-C1's one-shot advance wrote leaf files BEFORE checking the previous
 * commit, defaulted its key to the already-active `clinemm-current` and replaced
 * the selected snapshot record in place. A second advance therefore destroyed
 * historical custody. These fixtures run the REAL script against isolated
 * synthetic committed-tree Git repositories and assert:
 *
 *   RED  reusing an immutable snapshot key is rejected, no byte changes
 *   RED  a rejected advance (same commit) cannot leave a partial leaf write
 *   RED  a mismatched declared tree is rejected with no writes
 *   RED  an invalid key is rejected with no writes
 *   GREEN a valid successor key conserves prior leaves/pins/epoch mapping
 */

import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = join(import.meta.dir, "advance-comparison-snapshot.ts");

const git = (cwd: string, args: readonly string[]): string => {
	const r = spawnSync("git", ["-C", cwd, ...args], {
		encoding: "utf8",
		env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
	});
	if ((r.status ?? 1) !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
	return r.stdout.trim();
};

interface Fixture {
	readonly repo: string;
	readonly ws: string;
	readonly commit1: string;
	readonly commit2: string;
	readonly tree1: string;
	readonly tree2: string;
	readonly leavesDir: string;
}

/** Two-commit synthetic source repo + a workspace holding a prior epoch. */
function makeFixture(): Fixture {
	const base = mkdtempSync(join(tmpdir(), "chp04a-advance-"));
	const repo = join(base, "src");
	mkdirSync(repo, { recursive: true });
	git(repo, ["init", "-q", "-b", "main"]);
	writeFileSync(join(repo, "product.ts"), "export const a = 1;\n", "utf8");
	git(repo, ["add", "-A"]);
	git(repo, ["-c", "user.email=t@example.test", "-c", "user.name=T", "commit", "-q", "-m", "c1"]);
	const commit1 = git(repo, ["rev-parse", "HEAD"]);
	const tree1 = git(repo, ["rev-parse", "HEAD^{tree}"]);
	writeFileSync(join(repo, "product.ts"), "export const a = 2;\n", "utf8");
	writeFileSync(join(repo, "added.ts"), "export const b = 3;\n", "utf8");
	git(repo, ["add", "-A"]);
	git(repo, ["-c", "user.email=t@example.test", "-c", "user.name=T", "commit", "-q", "-m", "c2"]);
	const commit2 = git(repo, ["rev-parse", "HEAD"]);
	const tree2 = git(repo, ["rev-parse", "HEAD^{tree}"]);

	const ws = join(base, "ws");
	const inv = join(ws, "factory/inventories/harness-parity");
	const leavesDir = join(inv, "leaves");
	mkdirSync(leavesDir, { recursive: true });
	// Distinct synthetic identity for the older historical CHP-01 epoch so the
	// active pin resolves to exactly one preserved snapshot.
	const HIST_COMMIT = "e".repeat(40);
	const HIST_TREE = "f".repeat(40);

	// A prior accepted epoch already advanced once: historical `clinemm` pin and
	// active `clinemm-current` pin (at commit1).
	writeFileSync(
		join(inv, "pins.json"),
		JSON.stringify(
			{
				schema_version: 1,
				repositories: {
					clinemm: { repository: "s1onique/clinemm", ref: "main", ref_kind: "BRANCH", commit: commit1, tree: tree1, accounting: "REQUIRED_COMPLETE" },
					opencode: { repository: "anomalyco/opencode", ref: "v2.6.6", ref_kind: "TAG", commit: commit1, tree: tree1, accounting: "REQUIRED_COMPLETE" },
				},
				successor_comparison_pins: {
					"clinemm-current": {
						repository: "s1onique/clinemm",
						ref: "main",
						ref_kind: "BRANCH",
						commit: commit1,
						tree: tree1,
						act_id: "ACT-CLINEMM-CHP-02-C1",
						accounting: "REQUIRED_COMPLETE",
						supersedes: commit1,
						note: "PRIOR_EPOCH",
					},
				},
			},
			null,
			"\t",
		) + "\n",
		"utf8",
	);
	writeFileSync(
		join(inv, "source-inventory.json"),
		JSON.stringify(
			{
				schema_version: 1,
				repositories: {
					clinemm: { repository: "s1onique/clinemm", ref: "main", ref_kind: "BRANCH", commit: commit1, tree: tree1, accounting: "REQUIRED_COMPLETE" },
					opencode: { repository: "anomalyco/opencode", ref: "v2.6.6", ref_kind: "TAG", commit: commit1, tree: tree1, accounting: "REQUIRED_COMPLETE" },
				},
				snapshots: [
					{ key: "clinemm", repository: "s1onique/clinemm", ref: "main", commit: HIST_COMMIT, tree: HIST_TREE, leafCount: 1, byClassification: { EXAMINED_CANDIDATE_BEARING: 1 }, pendingCount: 0, coverageStatus: "EXAMINED_COMPLETE" },
					{ key: "clinemm-current", repository: "s1onique/clinemm", ref: "main", commit: commit1, tree: tree1, leafCount: 1, byClassification: { EXAMINED_CANDIDATE_BEARING: 1 }, pendingCount: 0, coverageStatus: "EXAMINED_COMPLETE" },
				],
				superseded_comparison_pins: {
					clinemm: {
						repository: "s1onique/clinemm",
						ref: "main",
						ref_kind: "BRANCH",
						commit: HIST_COMMIT,
						tree: HIST_TREE,
						accounting: "REQUIRED_COMPLETE",
						superseded_by: "clinemm-current",
						note: "HISTORICAL_CHP01",
					},
				},
			},
			null,
			"\t",
		) + "\n",
		"utf8",
	);
	writeFileSync(
		join(inv, "capabilities.json"),
		JSON.stringify(
			{ schema_version: 1, repositories: { clinemm: { commit: commit1, tree: tree1, ref: "main" } }, capabilities: [] },
			null,
			"\t",
		) + "\n",
		"utf8",
	);
	writeFileSync(join(leavesDir, "clinemm-current.leaves.tsv"), "OLD_CURRENT_LEAVES\n", "utf8");
	writeFileSync(join(leavesDir, "clinemm-current.dirs.tsv"), "OLD_CURRENT_DIRS\n", "utf8");
	writeFileSync(join(leavesDir, "clinemm-current.pending.tsv"), "OLD_CURRENT_PENDING\n", "utf8");
	return { repo, ws, commit1, commit2, tree1, tree2, leavesDir };
}

const snapshotOf = (ws: string): Record<string, string> => {
	const inv = join(ws, "factory/inventories/harness-parity");
	const out: Record<string, string> = {};
	const walk = (dir: string, prefix: string): void => {
		for (const name of readdirSync(dir, { withFileTypes: true })) {
			const p = join(dir, name.name);
			if (name.isDirectory()) walk(p, `${prefix}${name.name}/`);
			else out[`${prefix}${name.name}`] = readFileSync(p, "utf8");
		}
	};
	walk(inv, "");
	return out;
};

function advance(f: Fixture, extra: readonly string[]): { status: number; stdout: string; stderr: string } {
	const r = spawnSync(
		process.execPath,
		[
			SCRIPT,
			"--clinemm-repo",
			f.repo,
			"--commit",
			f.commit2,
			"--tree",
			f.tree2,
			"--ref",
			"main",
			"--act-id",
			"ACT-CLINEMM-CHP-04-A",
			...extra,
		],
		{ cwd: f.ws, encoding: "utf8" },
	);
	return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

describe("ACT-CLINEMM-CHP-04-A — repeat-advance preflight (real script, synthetic committed trees)", () => {
	test("RED: reusing the active immutable snapshot key is rejected and changes no byte", () => {
		const f = makeFixture();
		const before = snapshotOf(f.ws);
		const r = advance(f, ["--key", "clinemm-current"]);
		expect(r.status).not.toBe(0);
		expect(snapshotOf(f.ws)).toEqual(before);
	});

	test("RED: an advance against the already-active commit cannot leave a partial leaf write", () => {
		const f = makeFixture();
		const before = snapshotOf(f.ws);
		const r = spawnSync(
			process.execPath,
			[SCRIPT, "--clinemm-repo", f.repo, "--commit", f.commit1, "--tree", f.tree1, "--ref", "main", "--act-id", "ACT-CLINEMM-CHP-04-A", "--key", "clinemm-next"],
			{ cwd: f.ws, encoding: "utf8" },
		);
		expect(r.status ?? 1).not.toBe(0);
		expect(snapshotOf(f.ws)).toEqual(before);
		expect(existsSync(join(f.leavesDir, "clinemm-next.leaves.tsv"))).toBe(false);
	});

	test("RED: a mismatched declared tree is rejected with no writes", () => {
		const f = makeFixture();
		const before = snapshotOf(f.ws);
		const r = spawnSync(
			process.execPath,
			[SCRIPT, "--clinemm-repo", f.repo, "--commit", f.commit2, "--tree", f.tree1, "--ref", "main", "--act-id", "ACT-CLINEMM-CHP-04-A", "--key", "clinemm-next"],
			{ cwd: f.ws, encoding: "utf8" },
		);
		expect(r.status ?? 1).not.toBe(0);
		expect(snapshotOf(f.ws)).toEqual(before);
	});

	test("RED: an invalid/unsafe snapshot key is rejected with no writes", () => {
		const f = makeFixture();
		const before = snapshotOf(f.ws);
		const r = advance(f, ["--key", "../escape"]);
		expect(r.status).not.toBe(0);
		expect(snapshotOf(f.ws)).toEqual(before);
	});

	test("GREEN: a valid successor key conserves prior leaves, pins and the superseded epoch mapping", () => {
		const f = makeFixture();
		const priorLeaves = {
			leaves: readFileSync(join(f.leavesDir, "clinemm-current.leaves.tsv"), "utf8"),
			dirs: readFileSync(join(f.leavesDir, "clinemm-current.dirs.tsv"), "utf8"),
			pending: readFileSync(join(f.leavesDir, "clinemm-current.pending.tsv"), "utf8"),
		};
		const key = `clinemm-${f.commit2.slice(0, 12)}`;
		const r = advance(f, ["--key", key]);
		expect(r.status).toBe(0);

		// Prior leaf manifests are untouched byte-for-byte.
		expect(readFileSync(join(f.leavesDir, "clinemm-current.leaves.tsv"), "utf8")).toBe(priorLeaves.leaves);
		expect(readFileSync(join(f.leavesDir, "clinemm-current.dirs.tsv"), "utf8")).toBe(priorLeaves.dirs);
		expect(readFileSync(join(f.leavesDir, "clinemm-current.pending.tsv"), "utf8")).toBe(priorLeaves.pending);

		const inventory = JSON.parse(readFileSync(join(f.ws, "factory/inventories/harness-parity/source-inventory.json"), "utf8"));
		const keys = inventory.snapshots.map((s: { key: string }) => s.key);
		expect(keys).toContain("clinemm");
		expect(keys).toContain("clinemm-current");
		expect(keys).toContain(key);
		const added = inventory.snapshots.find((s: { key: string }) => s.key === key);
		expect(added.commit).toBe(f.commit2);
		expect(added.tree).toBe(f.tree2);
		// The previously active pin is conserved as an explicit superseded epoch.
		expect(inventory.superseded_comparison_pins.clinemm.note).toBe("HISTORICAL_CHP01");
		expect(inventory.superseded_comparison_pins["clinemm-current"].commit).toBe(f.commit1);
		expect(inventory.superseded_comparison_pins["clinemm-current"].superseded_by).toBe(key);
		expect(inventory.repositories.clinemm.commit).toBe(f.commit2);

		const pins = JSON.parse(readFileSync(join(f.ws, "factory/inventories/harness-parity/pins.json"), "utf8"));
		expect(pins.successor_comparison_pins[key].act_id).toBe("ACT-CLINEMM-CHP-04-A");
		expect(pins.successor_comparison_pins["clinemm-current"].note).toBe("PRIOR_EPOCH");
		expect(pins.repositories.clinemm.commit).toBe(f.commit2);

		const catalogue = JSON.parse(readFileSync(join(f.ws, "factory/inventories/harness-parity/capabilities.json"), "utf8"));
		expect(catalogue.repositories.clinemm.commit).toBe(f.commit2);

		// New leaf manifests exist for the successor key.
		expect(existsSync(join(f.leavesDir, `${key}.leaves.tsv`))).toBe(true);
	});
});
