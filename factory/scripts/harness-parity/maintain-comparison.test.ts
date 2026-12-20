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
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LEAF_CLASSES, type LeafClass, classifyLeaf } from "./classify";
import { parseLsTreeLong, serialiseLeaves } from "./collect-source-inventory";

const SCRIPT = join(import.meta.dir, "maintain-comparison.ts");
const INVENTORY = "factory/inventories/harness-parity";
const LEAVES = `${INVENTORY}/leaves`;
const PROJECTIONS = "docs/upstream-parity";
const ACT = "ACT-CLINEMM-CHP-04-B";

const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex");

function gitOut(repo: string, args: readonly string[]): string {
	const r = spawnSync("git", ["-C", repo, ...args], {
		encoding: "utf8",
		env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
	});
	if ((r.status ?? 1) !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
	return r.stdout;
}

function initRepo(dir: string): void {
	mkdirSync(dir, { recursive: true });
	gitOut(dir, ["init", "-q", "-b", "main"]);
	gitOut(dir, ["config", "user.email", "fixture@example.test"]);
	gitOut(dir, ["config", "user.name", "Fixture"]);
}

function commitAll(dir: string, message: string): string {
	gitOut(dir, ["add", "-A"]);
	gitOut(dir, ["commit", "-q", "-m", message]);
	return gitOut(dir, ["rev-parse", "HEAD"]).trim();
}

function writeFiles(dir: string, files: Record<string, string>): void {
	for (const [rel, content] of Object.entries(files)) {
		const p = join(dir, rel);
		mkdirSync(p.slice(0, p.lastIndexOf("/")), { recursive: true });
		writeFileSync(p, content, "utf8");
	}
}

interface BuiltLeaves {
	readonly leavesFile: string;
	readonly dirsFile: string;
	readonly pendingFile: string;
	readonly leafCount: number;
	readonly pendingCount: number;
	readonly dirCount: number;
	readonly byClassification: Record<string, number>;
	readonly objectId: (path: string) => string | null;
}

function buildLeaves(repo: string, commit: string, repository: "clinemm" | "opencode"): BuiltLeaves {
	const raw = gitOut(repo, ["-c", "core.quotepath=false", "ls-tree", "-r", "-l", commit]);
	const leaves = parseLsTreeLong(repository, raw);
	const byClassification: Record<string, number> = {};
	for (const c of LEAF_CLASSES) byClassification[c as LeafClass] = 0;
	for (const l of leaves) byClassification[l.classification] = (byClassification[l.classification] ?? 0) + 1;
	const dirsRaw = gitOut(repo, ["-c", "core.quotepath=false", "ls-tree", "-r", "-t", "-d", commit]);
	const dirRows: string[] = [];
	for (const line of dirsRaw.split("\n")) {
		if (line.length === 0) continue;
		const tab = line.indexOf("\t");
		if (tab < 0) continue;
		const [, objectType, objectId] = line.slice(0, tab).trim().split(/\s+/);
		if (objectType !== "tree" || !objectId) continue;
		dirRows.push(`${line.slice(tab + 1)}\t${objectId}`);
	}
	const pending = leaves.filter((l) => l.classification === "PENDING");
	const byPath = new Map(leaves.map((l) => [l.path, l.objectId]));
	return {
		leavesFile: serialiseLeaves(leaves),
		dirsFile: ["path\tobject_id", ...dirRows].join("\n") + "\n",
		pendingFile: ["path\tpending_scope", ...pending.map((p) => `${p.path}\tNON_PRODUCT`)].join("\n") + "\n",
		leafCount: leaves.length,
		pendingCount: pending.length,
		dirCount: dirRows.length,
		byClassification,
		objectId: (path: string) => byPath.get(path) ?? null,
	};
}

interface Fixture {
	readonly base: string;
	readonly src: string;
	readonly opencode: string;
	readonly ws: string;
	readonly c1: string;
	readonly t1: string;
	readonly o1: string;
	readonly ot1: string;
	readonly candDrift: string;
	readonly candDriftTree: string;
	readonly candBrq: string;
	readonly candBrqTree: string;
	readonly key1: string;
	readonly baselineDigests: Record<string, string>;
}

const BASE_FILES: Record<string, string> = {
	"apps/probe/registration.ts": "export const register = () => 'probe';\n",
	"apps/probe/consumer.ts": "export const consume = () => 'probe-v1';\n",
	"apps/probe/entry.ts": "import { register } from './registration';\nexport const entry = register();\n",
	"apps/probe/coordinator.ts": "export const coordinator = () => 'direct-anchor';\n",
	"apps/probe/activation-policy.ts": "export const policy = () => 'baseline-relative: no runtime selector';\n",
	"apps/probe/removable.ts": "export const removable = () => 'probe';\n",
	"README.md": "# fixture readme\n",
};

function makeSourceRepos(base: string) {
	const src = join(base, "src");
	initRepo(src);
	writeFiles(src, BASE_FILES);
	const c1 = commitAll(src, "c1 baseline");
	const t1 = gitOut(src, ["rev-parse", `${c1}^{tree}`]).trim();

	// BRQ-class candidate: ONLY the activation-policy dependency changes; the
	// direct anchor (coordinator.ts) and every anchor blob are unchanged.
	writeFileSync(
		join(src, "apps/probe/activation-policy.ts"),
		"export const policy = () => 'baseline-relative: gated selector added, default OFF';\n",
		"utf8",
	);
	const candBrq = commitAll(src, "brq dependency change");
	const candBrqTree = gitOut(src, ["rev-parse", `${candBrq}^{tree}`]).trim();

	// Candidate with an anchored path changed, an anchor path removed, a new
	// unanchored candidate-bearing file added and the activation-policy changed.
	writeFileSync(join(src, "apps/probe/consumer.ts"), "export const consume = () => 'probe-v2';\n", "utf8");
	gitOut(src, ["rm", "-q", "apps/probe/removable.ts"]);
	writeFiles(src, {
		"apps/probe/new-feature.ts": "export const feature = () => 'new-candidate-bearing-area';\n",
		"apps/probe/test/new.test.ts": "export const t = 1;\n",
	});
	const candDrift = commitAll(src, "candidate drift");
	const candDriftTree = gitOut(src, ["rev-parse", `${candDrift}^{tree}`]).trim();

	const opencode = join(base, "opencode");
	initRepo(opencode);
	writeFiles(opencode, {
		"packages/core/src/session/execution.ts": "export const execute = () => 'session';\n",
		"README.md": "# opencode fixture\n",
	});
	const o1 = commitAll(opencode, "opencode stable");
	const ot1 = gitOut(opencode, ["rev-parse", `${o1}^{tree}`]).trim();
	gitOut(opencode, ["tag", "-a", "-m", "v2.6.6", "v2.6.6", o1]);
	return { src, opencode, c1, t1, o1, ot1, candDrift, candDriftTree, candBrq, candBrqTree };
}

function capabilityCatalogue(
	key1: string,
	commit: string,
	repo: string,
	tree: string,
	opencode: { commit: string; tree: string },
	cmLeaves: BuiltLeaves,
): Record<string, any> {
	const oid = (p: string): string => cmLeaves.objectId(p) as string;
	const emptySide = { availability: "UNKNOWN", evidence: null, anchors: [], negativeSearchScope: null };
	return {
		schema_version: 1,
		document: "fixture catalogue",
		act_id: ACT,
		repositories: {
			opencode: { commit: opencode.commit, tree: opencode.tree, ref: "v2.6.6" },
			clinemm: { commit, tree, ref: "main" },
		},
		capabilities: [
			{
				id: "cm.probe.gated",
				domain: "Probe",
				label: "Gated probe capability",
				origin: "CLINEMM_FIRST",
				contract: null,
				surfaces: [],
				legacyStatus: "UNKNOWN",
				gate: null,
				harness: {
					opencode: { ...emptySide },
					clinemm: {
						availability: "REACHABLE_GATED",
						evidence: "STATIC_PRODUCTION_PATH",
						anchors: [
							{ snapshot: key1, path: "apps/probe/registration.ts", objectType: "blob", objectId: oid("apps/probe/registration.ts"), kind: "REGISTRATION" },
							{ snapshot: key1, path: "apps/probe/consumer.ts", objectType: "blob", objectId: oid("apps/probe/consumer.ts"), kind: "CONSUMER" },
							{ snapshot: key1, path: "apps/probe/entry.ts", objectType: "blob", objectId: oid("apps/probe/entry.ts"), kind: "ENTRYPOINT" },
						],
						negativeSearchScope: null,
					},
				},
				comparison: "UNQUALIFIED",
				intent: "KEEP",
				aliases: [],
				predecessor: null,
				successor: null,
				reviewedAt: null,
				disposition: "UNQUALIFIED",
			},
			{
				id: "cm.brq.probe",
				domain: "Probe",
				label: "BRQ baseline-relative probe",
				origin: "CLINEMM_FIRST",
				contract: {
					actor: "operator",
					precondition: "a bound baseline exists",
					action: "gated admission is decided in apps/probe/activation-policy.ts",
					observableResult: "a baseline-relative obligation is admitted or refused",
					failureAuthority: "coordinator",
				},
				surfaces: [],
				legacyStatus: "UNKNOWN",
				gate: null,
				harness: {
					opencode: { ...emptySide },
					clinemm: {
						availability: "CODE_PRESENT_UNREACHABLE",
						evidence: "STATIC_PRODUCTION_PATH",
						anchors: [
							{ snapshot: key1, path: "apps/probe/coordinator.ts", objectType: "blob", objectId: oid("apps/probe/coordinator.ts"), kind: "EFFECT" },
						],
						negativeSearchScope:
							"bounded search over apps/probe/activation-policy.ts for a baseline-relative selector; none found at this pin",
					},
				},
				comparison: "UNQUALIFIED",
				intent: "KEEP",
				aliases: [],
				predecessor: null,
				successor: null,
				reviewedAt: null,
				disposition: "UNQUALIFIED",
			},
			{
				id: "cm.probe.removable",
				domain: "Probe",
				label: "Removable probe capability",
				origin: "CLINEMM_FIRST",
				contract: null,
				surfaces: [],
				legacyStatus: "UNKNOWN",
				gate: null,
				harness: {
					opencode: { ...emptySide },
					clinemm: {
						availability: "CODE_PRESENT_UNREACHABLE",
						evidence: "STATIC_PRODUCTION_PATH",
						anchors: [
							{ snapshot: key1, path: "apps/probe/removable.ts", objectType: "blob", objectId: oid("apps/probe/removable.ts"), kind: "EFFECT" },
						],
						negativeSearchScope: "bounded search over apps/probe for the removable probe path",
					},
				},
				comparison: "UNQUALIFIED",
				intent: "KEEP",
				aliases: [],
				predecessor: null,
				successor: null,
				reviewedAt: null,
				disposition: "UNQUALIFIED",
			},
		],
	};
}

function makeFixture(): Fixture {
	const base = mkdtempSync(join(tmpdir(), "chp04b-maint-"));
	const repos = makeSourceRepos(base);
	const key1 = `clinemm-${repos.c1}`;
	const cmLeaves = buildLeaves(repos.src, repos.c1, "clinemm");
	const ocLeaves = buildLeaves(repos.opencode, repos.o1, "opencode");

	const ws = join(base, "ws");
	initRepo(ws);
	writeFiles(ws, {
		[`${LEAVES}/${key1}.leaves.tsv`]: cmLeaves.leavesFile,
		[`${LEAVES}/${key1}.dirs.tsv`]: cmLeaves.dirsFile,
		[`${LEAVES}/${key1}.pending.tsv`]: cmLeaves.pendingFile,
		[`${LEAVES}/opencode-v2.6.6.leaves.tsv`]: ocLeaves.leavesFile,
		[`${LEAVES}/opencode-v2.6.6.dirs.tsv`]: ocLeaves.dirsFile,
		[`${LEAVES}/opencode-v2.6.6.pending.tsv`]: ocLeaves.pendingFile,
	});
	const catalogue = capabilityCatalogue(
		key1,
		repos.c1,
		repos.src,
		repos.t1,
		{ commit: repos.o1, tree: repos.ot1 },
		cmLeaves,
	);
	const repositories = {
		clinemm: { repository: "s1onique/clinemm", ref: "main", ref_kind: "BRANCH", commit: repos.c1, tree: repos.t1, accounting: "REQUIRED_COMPLETE" },
		opencode: { repository: "anomalyco/opencode", ref: "v2.6.6", ref_kind: "TAG", commit: repos.o1, tree: repos.ot1, accounting: "REQUIRED_COMPLETE" },
	};
	const snapshotOf = (key: string, repository: string, ref: string, commit: string, tree: string, built: BuiltLeaves, label: string) => ({
		key,
		repository,
		ref,
		commit,
		tree,
		leafCount: built.leafCount,
		byClassification: built.byClassification,
		pendingByRoot: {},
		pendingCount: built.pendingCount,
		contentReviewedCount: 0,
		dirCount: built.dirCount,
		dirsFile: `${LEAVES}/${key}.dirs.tsv`,
		leavesFile: `${LEAVES}/${key}.leaves.tsv`,
		coverageStatus: "EXAMINED_COMPLETE",
		pendingLeavesFile: `${LEAVES}/${key}.pending.tsv`,
		label,
	});
	void snapshotOf;
	const inventory = {
		schema_version: 1,
		repositories,
		snapshots: [
			{
				key: key1,
				repository: "s1onique/clinemm",
				ref: "main",
				commit: repos.c1,
				tree: repos.t1,
				leafCount: cmLeaves.leafCount,
				byClassification: cmLeaves.byClassification,
				pendingByRoot: {},
				pendingCount: cmLeaves.pendingCount,
				contentReviewedCount: 0,
				dirCount: cmLeaves.dirCount,
				dirsFile: `${LEAVES}/${key1}.dirs.tsv`,
				leavesFile: `${LEAVES}/${key1}.leaves.tsv`,
				coverageStatus: "EXAMINED_COMPLETE",
				pendingLeavesFile: `${LEAVES}/${key1}.pending.tsv`,
			},
			{
				key: "opencode-v2.6.6",
				repository: "anomalyco/opencode",
				ref: "v2.6.6",
				commit: repos.o1,
				tree: repos.ot1,
				leafCount: ocLeaves.leafCount,
				byClassification: ocLeaves.byClassification,
				pendingByRoot: {},
				pendingCount: ocLeaves.pendingCount,
				contentReviewedCount: 0,
				dirCount: ocLeaves.dirCount,
				dirsFile: `${LEAVES}/opencode-v2.6.6.dirs.tsv`,
				leavesFile: `${LEAVES}/opencode-v2.6.6.leaves.tsv`,
				coverageStatus: "EXAMINED_COMPLETE",
				pendingLeavesFile: `${LEAVES}/opencode-v2.6.6.pending.tsv`,
			},
		],
		superseded_comparison_pins: {},
	};
	const pins = { schema_version: 1, repositories, successor_comparison_pins: {} };
	const coverage = {
		schema_version: 1,
		rows: [{ id: "probe", domain: "probe", repository: "clinemm", status: "PARTIAL", note: "fixture row" }],
	};
	writeFiles(ws, {
		[`${INVENTORY}/capabilities.json`]: JSON.stringify(catalogue, null, "\t") + "\n",
		[`${INVENTORY}/coverage.json`]: JSON.stringify(coverage, null, "\t") + "\n",
		[`${INVENTORY}/pins.json`]: JSON.stringify(pins, null, "\t") + "\n",
		[`${INVENTORY}/source-inventory.json`]: JSON.stringify(inventory, null, "\t") + "\n",
		[`${PROJECTIONS}/chp-capability-matrix.md`]: "# baseline matrix\n",
		[`${PROJECTIONS}/chp-capability-matrix.csv`]: "id\n",
		[`${PROJECTIONS}/chp-decision-summary.md`]: "# baseline summary\n",
		[`${PROJECTIONS}/chp-claim-cards.md`]: "# baseline cards\n",
	});
	commitAll(ws, "fixture baseline");
	const baselineDigests: Record<string, string> = {
		catalogue_sha256: sha256(readFileSync(join(ws, `${INVENTORY}/capabilities.json`))),
		coverage_sha256: sha256(readFileSync(join(ws, `${INVENTORY}/coverage.json`))),
		inventory_sha256: sha256(readFileSync(join(ws, `${INVENTORY}/source-inventory.json`))),
		pins_sha256: sha256(readFileSync(join(ws, `${INVENTORY}/pins.json`))),
	};
	return { base, ws, key1, baselineDigests, ...repos };
}

interface CliResult {
	readonly status: number;
	readonly json: Record<string, any>;
	readonly stdout: string;
	readonly stderr: string;
}

function runCli(args: readonly string[]): CliResult {
	const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
	const stdout = r.stdout ?? "";
	const stderr = r.stderr ?? "";
	let json: Record<string, any> = {};
	try {
		json = JSON.parse(stdout) as Record<string, any>;
	} catch {
		json = {};
	}
	return { status: r.status ?? 1, json, stdout, stderr };
}

function wsSnapshot(ws: string): Record<string, string> {
	const out: Record<string, string> = {};
	const walk = (dir: string, prefix: string): void => {
		if (!existsSync(dir)) return;
		for (const e of readdirSync(dir, { withFileTypes: true })) {
			const p = join(dir, e.name);
			const rel = prefix ? `${prefix}/${e.name}` : e.name;
			if (e.isDirectory()) walk(p, rel);
			else out[rel] = sha256(readFileSync(p));
		}
	};
	walk(join(ws, INVENTORY), INVENTORY);
	walk(join(ws, PROJECTIONS), PROJECTIONS);
	return out;
}

function makeReceipt(
	f: Fixture,
	over: {
		candidateCommit?: string;
		candidateTree?: string;
		affected?: Record<string, any>[];
		discovery_leads?: Record<string, any>[];
		id_lineage?: Record<string, any>[];
		baseline?: Record<string, any>;
	} = {},
): Record<string, any> {
	const cand = over.candidateCommit ?? f.candDrift;
	const tree = over.candidateTree ?? f.candDriftTree;
	return {
		schema_version: 1,
		act_id: ACT,
		reviewer: "fixture-operator",
		reviewed_at: "2026-12-20T00:00:00Z",
		baseline: {
			clinemm_snapshot_key: f.key1,
			clinemm_commit: f.c1,
			clinemm_tree: f.t1,
			...f.baselineDigests,
			...(over.baseline ?? {}),
		},
		candidate: { clinemm_commit: cand, clinemm_tree: tree, snapshot_key: `clinemm-${cand}` },
		affected: over.affected ?? [],
		discovery_leads: over.discovery_leads ?? [],
		id_lineage: over.id_lineage ?? [],
	};
}

/** A complete, honest review of the drift candidate fixture. */
function reviewedDriftReceipt(f: Fixture, candCommit = f.candDrift, candTree = f.candDriftTree): Record<string, any> {
	const key = `clinemm-${candCommit}`;
	const oid = (p: string): string => gitOut(f.src, ["rev-parse", `${candCommit}:${p}`]).trim();
	return makeReceipt(f, {
		candidateCommit: candCommit,
		candidateTree: candTree,
		affected: [
			{
				id: "cm.probe.gated",
				disposition: "CHANGED_REVIEWED",
				justification: "consumer anchor refreshed to the candidate blob; contract unchanged",
				harness: {
					clinemm: {
						anchors: [
							{ snapshot: key, path: "apps/probe/registration.ts", objectType: "blob", objectId: oid("apps/probe/registration.ts"), kind: "REGISTRATION" },
							{ snapshot: key, path: "apps/probe/consumer.ts", objectType: "blob", objectId: oid("apps/probe/consumer.ts"), kind: "CONSUMER" },
							{ snapshot: key, path: "apps/probe/entry.ts", objectType: "blob", objectId: oid("apps/probe/entry.ts"), kind: "ENTRYPOINT" },
						],
					},
				},
			},
			{
				id: "cm.brq.probe",
				disposition: "CHANGED_REVIEWED",
				justification:
					"indirect dependency changed: activation-policy now carries a gated selector; direct anchor coordinator.ts unchanged; ordinary production invocation NOT established -> claim stays UNQUALIFIED",
				harness: {
					clinemm: {
						negativeSearchScope:
							"re-run at candidate pin: apps/probe/activation-policy.ts now contains a gated selector; no production caller of the coordinator admission method",
					},
				},
				negative_search: { status: "RE_RUN", note: "perimeter re-run at candidate pin" },
			},
			{
				id: "cm.probe.removable",
				disposition: "STALE_UNQUALIFIED",
				justification: "supporting anchor path removed at candidate; claim downgraded to UNKNOWN",
				harness: {
					clinemm: { availability: "UNKNOWN", evidence: null, anchors: [], negativeSearchScope: null },
				},
			},
		],
		discovery_leads: [
			{ path: "apps/probe/activation-policy.ts", disposition: "REVIEWED_NO_NEW_ID", note: "linked to cm.brq.probe" },
			{ path: "apps/probe/new-feature.ts", disposition: "REVIEWED_NO_NEW_ID", note: "no independent contract established" },
		],
	});
}

function detect(f: Fixture, extra: readonly string[] = []): CliResult {
	return runCli([
		"--mode",
		"detect",
		"--root",
		f.ws,
		"--clinemm-repo",
		f.src,
		"--opencode-repo",
		f.opencode,
		...extra,
	]);
}

function writeJson(path: string, value: unknown): string {
	writeFileSync(path, JSON.stringify(value, null, "\t") + "\n", "utf8");
	return path;
}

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

	test("8b. explicitly reviewed valid candidate is accepted once; repeat acceptance is refused", () => {
		const f = makeFixture();
		const stageRoot = join(f.base, "stage-accept");
		const receiptPath = writeJson(join(f.base, "receipt-accept.json"), reviewedDriftReceipt(f));
		const st = stageArgs(f, stageRoot, ["--candidate-commit", f.candDrift, "--review", receiptPath]);
		expect(st.json.publication_state).toBe("CANDIDATE_VALIDATED");
		const headBefore = gitOut(f.ws, ["rev-parse", "HEAD"]).trim();
		const priorLeaves = readFileSync(join(f.ws, `${LEAVES}/${f.key1}.leaves.tsv`), "utf8");

		// Without operator authorization: NOT_PUBLISHED, canonical subject unchanged.
		const unauth = runCli([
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
		]);
		expect(unauth.status).toBe(0);
		expect(unauth.json.publication_state).toBe("CANDIDATE_VALIDATED");
		expect(unauth.json.publication.status).toBe("NOT_PUBLISHED");
		expect(gitOut(f.ws, ["rev-parse", "HEAD"]).trim()).toBe(headBefore);

		// Explicit operator authorization: one local commit accepted.
		const pub = runCli([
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
		expect(pub.status).toBe(0);
		expect(pub.json.publication_state).toBe("ACCEPTED");
		expect(pub.json.publication.status).toBe("PUBLISHED");
		const newHead = gitOut(f.ws, ["rev-parse", "HEAD"]).trim();
		expect(newHead).not.toBe(headBefore);
		expect(gitOut(f.ws, ["rev-list", "--count", `${headBefore}..${newHead}`]).trim()).toBe("1");
		// The accepted successor and the conserved predecessor are both referenced.
		const message = gitOut(f.ws, ["log", "-1", "--format=%B", newHead]);
		expect(message).toContain(`clinemm-${f.candDrift}`);
		expect(message).toContain(f.key1);
		// Historical snapshot bytes are conserved; the new snapshot key exists.
		expect(readFileSync(join(f.ws, `${LEAVES}/${f.key1}.leaves.tsv`), "utf8")).toBe(priorLeaves);
		const inventory = JSON.parse(readFileSync(join(f.ws, `${INVENTORY}/source-inventory.json`), "utf8")) as Record<string, any>;
		const keys = (inventory.snapshots as Record<string, any>[]).map((s) => String(s.key));
		expect(keys).toContain(f.key1);
		expect(keys).toContain(`clinemm-${f.candDrift}`);
		expect(inventory.superseded_comparison_pins[f.key1]).toBeTruthy();
		expect(gitOut(f.ws, ["status", "--porcelain", "--untracked-files=no"]).trim()).toBe("");

		// Repeat acceptance with the same (now stale) receipt is safely refused.
		const again = runCli([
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
		expect(again.status).toBe(3);
		expect(again.json.publication_state).toBe("BLOCKED");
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

		// Advance once (reviewed + accepted), then advance again with a different
		// candidate: every prior snapshot record and leaf manifest is conserved.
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
		expect(pub1.json.publication_state).toBe("ACCEPTED");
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
