#!/usr/bin/env bun
/**
 * Disposable-repository fixture builders for the periodic comparison
 * maintenance CLI (`maintain-comparison.ts`).
 *
 * Extracted from maintain-comparison.test.ts by ACT-CLINEMM-CHP-04-B-C1 so the
 * read-only / publication-integrity witnesses in the C1 test files reuse the
 * SAME real-CLI, disposable-repository fixture. Nothing here touches the real
 * checkout: every repository is created under a fresh mkdtemp directory.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LEAF_CLASSES, type LeafClass } from "./classify";
import { parseLsTreeLong, serialiseLeaves } from "./collect-source-inventory";

export const SCRIPT = join(import.meta.dir, "maintain-comparison.ts");
export const INVENTORY = "factory/inventories/harness-parity";
export const LEAVES = `${INVENTORY}/leaves`;
export const PROJECTIONS = "docs/upstream-parity";
export const ACT = "ACT-CLINEMM-CHP-04-B";

export const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex");

export function gitOut(repo: string, args: readonly string[]): string {
	const r = spawnSync("git", ["-C", repo, ...args], {
		encoding: "utf8",
		env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
	});
	if ((r.status ?? 1) !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
	return r.stdout;
}

export function initRepo(dir: string): void {
	mkdirSync(dir, { recursive: true });
	gitOut(dir, ["init", "-q", "-b", "main"]);
	gitOut(dir, ["config", "user.email", "fixture@example.test"]);
	gitOut(dir, ["config", "user.name", "Fixture"]);
}

export function commitAll(dir: string, message: string): string {
	gitOut(dir, ["add", "-A"]);
	gitOut(dir, ["commit", "-q", "-m", message]);
	return gitOut(dir, ["rev-parse", "HEAD"]).trim();
}

export function writeFiles(dir: string, files: Record<string, string>): void {
	for (const [rel, content] of Object.entries(files)) {
		const p = join(dir, rel);
		mkdirSync(p.slice(0, p.lastIndexOf("/")), { recursive: true });
		writeFileSync(p, content, "utf8");
	}
}

export interface BuiltLeaves {
	readonly leavesFile: string;
	readonly dirsFile: string;
	readonly pendingFile: string;
	readonly leafCount: number;
	readonly pendingCount: number;
	readonly dirCount: number;
	readonly byClassification: Record<string, number>;
	readonly objectId: (path: string) => string | null;
}

export function buildLeaves(repo: string, commit: string, repository: "clinemm" | "opencode"): BuiltLeaves {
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

export interface Fixture {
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

export const BASE_FILES: Record<string, string> = {
	"apps/probe/registration.ts": "export const register = () => 'probe';\n",
	"apps/probe/consumer.ts": "export const consume = () => 'probe-v1';\n",
	"apps/probe/entry.ts": "import { register } from './registration';\nexport const entry = register();\n",
	"apps/probe/coordinator.ts": "export const coordinator = () => 'direct-anchor';\n",
	"apps/probe/activation-policy.ts": "export const policy = () => 'baseline-relative: no runtime selector';\n",
	"apps/probe/removable.ts": "export const removable = () => 'probe';\n",
	"README.md": "# fixture readme\n",
};

export function makeSourceRepos(base: string) {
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

export function capabilityCatalogue(
	key1: string,
	commit: string,
	repo: string,
	tree: string,
	opencode: { commit: string; tree: string },
	cmLeaves: BuiltLeaves,
): Record<string, any> {
	void repo;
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

export function makeFixture(): Fixture {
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

export interface CliResult {
	readonly status: number;
	readonly json: Record<string, any>;
	readonly stdout: string;
	readonly stderr: string;
}

export function runCli(args: readonly string[], env?: Record<string, string>): CliResult {
	const r = spawnSync(process.execPath, [SCRIPT, ...args], {
		encoding: "utf8",
		env: env ? { ...process.env, ...env } : process.env,
	});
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

export function wsSnapshot(ws: string): Record<string, string> {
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

export function makeReceipt(
	f: Fixture,
	over: {
		candidateCommit?: string;
		candidateTree?: string;
		affected?: Record<string, any>[];
		discovery_leads?: Record<string, any>[];
		id_lineage?: Record<string, any>[];
		baseline?: Record<string, any>;
		reviewer?: string | null;
	} = {},
): Record<string, any> {
	const cand = over.candidateCommit ?? f.candDrift;
	const tree = over.candidateTree ?? f.candDriftTree;
	const receipt: Record<string, any> = {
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
	if (over.reviewer === null) delete receipt.reviewer;
	return receipt;
}

/** A complete, honest review of the drift candidate fixture. */
export function reviewedDriftReceipt(f: Fixture, candCommit = f.candDrift, candTree = f.candDriftTree): Record<string, any> {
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
				negative_search: { status: "NOT_AFFECTED", note: "no declared negative perimeter on this capability" },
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

export function detect(f: Fixture, extra: readonly string[] = [], env?: Record<string, string>): CliResult {
	return runCli(
		["--mode", "detect", "--root", f.ws, "--clinemm-repo", f.src, "--opencode-repo", f.opencode, ...extra],
		env,
	);
}

export function writeJson(path: string, value: unknown): string {
	writeFileSync(path, JSON.stringify(value, null, "\t") + "\n", "utf8");
	return path;
}

export function stageArgs(f: Fixture, stageRoot: string, extra: readonly string[] = [], env?: Record<string, string>): CliResult {
	return runCli(
		[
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
		],
		env,
	);
}
