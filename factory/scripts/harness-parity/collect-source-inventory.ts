#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-01 — source-inventory collector.
 *
 * Enumerates the COMMITTED tree at each pinned identity with
 * `git ls-tree -r -l <commit>` (never the working tree, never the installed
 * distribution), classifies every tracked leaf with `classify.ts`, and writes:
 *
 *   factory/inventories/harness-parity/leaves/<key>.leaves.tsv
 *   factory/inventories/harness-parity/source-inventory.json
 *   factory/inventories/harness-parity/leaves/<key>.pending.tsv
 *
 * Determinism: given identical Git objects and identical rules the output is
 * byte-identical. Nothing is fetched, installed or executed in the upstream
 * checkout; the only Git calls are read-only plumbing against local objects.
 *
 * Usage:
 *   bun factory/scripts/harness-parity/collect-source-inventory.ts \
 *     --clinemm-repo <dir> --opencode-stable-repo <dir> [--opencode-dev-repo <dir>]
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	CONTENT_REVIEWED_PATHS,
	LEAF_CLASSES,
	classifyLeaf,
	isProductBearingLeaf,
	type InventoryRepository,
	type LeafClass,
} from "./classify";

const INVENTORY_DIR = "factory/inventories/harness-parity";
const LEAVES_DIR = `${INVENTORY_DIR}/leaves`;
const PINS_PATH = `${INVENTORY_DIR}/pins.json`;

export const TSV_HEADER = [
	"path",
	"mode",
	"object_type",
	"object_id",
	"size_bytes",
	"classification",
	"rule_id",
	"reason",
].join("\t");

/** One classified tracked leaf. */
export interface LeafRecord {
	readonly path: string;
	readonly mode: string;
	readonly objectType: "blob" | "commit";
	readonly objectId: string;
	readonly sizeBytes: number | null;
	readonly classification: LeafClass;
	readonly ruleId: string;
	readonly reason: string;
}

interface PinsDocument {
	repositories: Record<
		InventoryRepository,
		{ repository: string; ref: string; ref_kind: string; commit: string; tree: string; accounting: string }
	>;
	observed_unpinned: Record<
		string,
		{ repository: string; ref: string; ref_kind: string; commit: string; tree: string; accounting: string; note: string }
	>;
	seed: Record<string, unknown>;
}

function git(repo: string, args: readonly string[]) {
	const r = spawnSync("git", args, {
		cwd: repo,
		encoding: "utf8",
		maxBuffer: 512 * 1024 * 1024,
		stdio: ["ignore", "pipe", "pipe"],
	});
	return { status: r.status, stdout: (r.stdout ?? "").toString(), stderr: (r.stderr ?? "").toString() };
}

function revParse(repo: string, expression: string): string | null {
	const r = git(repo, ["rev-parse", "--verify", "--end-of-options", expression]);
	const oid = r.stdout.trim();
	return r.status === 0 && /^[0-9a-f]{40}$/.test(oid) ? oid : null;
}

/**
 * Parse `git ls-tree -r -l` output into leaf records.
 * Line shape: `<mode> <type> <oid> <size>\t<path>`.
 * A submodule (mode 160000, type commit) has no size; a symlink (mode 120000)
 * is a blob whose content is the link target. Symlinks are NOT dereferenced and
 * submodule contents are NOT attributed to the parent tree.
 */
export function parseLsTreeLong(repository: InventoryRepository, text: string): LeafRecord[] {
	const leaves: LeafRecord[] = [];
	for (const line of text.split("\n")) {
		if (line.length === 0) continue;
		const tab = line.indexOf("\t");
		if (tab < 0) throw new Error(`malformed ls-tree line: ${line}`);
		const meta = line.slice(0, tab).trim().split(/\s+/);
		const path = line.slice(tab + 1);
		if (meta.length < 4) throw new Error(`malformed ls-tree meta: ${line}`);
		const mode = meta[0] as string;
		const objectType = meta[1] as string;
		const objectId = meta[2] as string;
		const sizeRaw = meta[3] as string;
		if (!/^[0-9a-f]{40}$/.test(objectId)) throw new Error(`bad object id for ${path}: ${objectId}`);
		if (objectType !== "blob" && objectType !== "commit") {
			throw new Error(`unexpected object type for ${path}: ${objectType}`);
		}
		const size = Number.parseInt(sizeRaw, 10);
		const c = classifyLeaf(repository, path);
		leaves.push({
			path,
			mode,
			objectType,
			objectId,
			sizeBytes: Number.isFinite(size) ? size : null,
			classification: c.classification,
			ruleId: c.ruleId,
			reason: c.reason,
		});
	}
	return leaves;
}

/** Serialise leaf records as the canonical TSV. Stable ordering by path. */
export function serialiseLeaves(leaves: readonly LeafRecord[]): string {
	const sorted = [...leaves].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
	const rows = sorted.map((l) =>
		[
			l.path,
			l.mode,
			l.objectType,
			l.objectId,
			l.sizeBytes === null ? "" : String(l.sizeBytes),
			l.classification,
			l.ruleId,
			l.reason,
		].join("\t"),
	);
	return [TSV_HEADER, ...rows].join("\n") + "\n";
}

/** Aggregate accounting for one repository snapshot. */
export interface SnapshotAccounting {
	readonly key: string;
	readonly repository: string;
	readonly ref: string;
	readonly commit: string;
	readonly tree: string;
	readonly leafCount: number;
	readonly byClassification: Record<string, number>;
	readonly pendingByRoot: Record<string, number>;
	readonly pendingCount: number;
	readonly contentReviewedCount: number;
	readonly dirCount: number;
	readonly dirsFile: string;
	readonly pendingLeaves: ReadonlyArray<{ path: string; productBearing: boolean }>;
	readonly leavesFile: string;
}

function accountFor(
	key: string,
	repository: InventoryRepository,
	meta: { repository: string; ref: string; commit: string; tree: string },
	leaves: readonly LeafRecord[],
	leavesFile: string,
): SnapshotAccounting {
	const byClassification: Record<string, number> = {};
	for (const c of LEAF_CLASSES) byClassification[c] = 0;
	for (const l of leaves) byClassification[l.classification] = (byClassification[l.classification] ?? 0) + 1;

	const pendingLeaves = leaves
		.filter((l) => l.classification === "PENDING")
		.map((l) => ({ path: l.path, productBearing: isProductBearingLeaf(repository, l.path) }));

	const pendingByRoot: Record<string, number> = {};
	for (const p of pendingLeaves) {
		const root = p.path.split("/")[0] ?? "";
		pendingByRoot[root] = (pendingByRoot[root] ?? 0) + 1;
	}

	const reviewed = new Set(CONTENT_REVIEWED_PATHS[repository]);
	return {
		key,
		repository: meta.repository,
		ref: meta.ref,
		commit: meta.commit,
		tree: meta.tree,
		leafCount: leaves.length,
		byClassification,
		pendingByRoot,
		pendingCount: pendingLeaves.length,
		contentReviewedCount: leaves.filter((l) => reviewed.has(l.path)).length,
		dirCount: 0,
		dirsFile: "",
		pendingLeaves,
		leavesFile,
	};
}

function parseFlag(argv: readonly string[], flag: string): string | null {
	const i = argv.indexOf(flag);
	return i === -1 ? null : (argv[i + 1] ?? null);
}

function collect(
	key: string,
	repository: InventoryRepository,
	repoDir: string,
	commit: string,
	tree: string,
	ref: string,
	repositoryName: string,
): SnapshotAccounting {
	const resolvedCommit = revParse(repoDir, `${commit}^{commit}`);
	if (resolvedCommit !== commit) {
		throw new Error(`identity mismatch for ${key}: declared commit ${commit}, local object ${resolvedCommit ?? "ABSENT"}`);
	}
	const resolvedTree = revParse(repoDir, `${commit}^{tree}`);
	if (resolvedTree !== tree) {
		throw new Error(`tree mismatch for ${key}: declared tree ${tree}, actual ${resolvedTree ?? "ABSENT"}`);
	}
	// `core.quotepath=false` keeps non-ASCII repository paths verbatim. Git would
	// otherwise octal-escape them inside quotes, which would both hide them from
	// the classification rules and corrupt the recorded path.
	const ls = git(repoDir, ["-c", "core.quotepath=false", "ls-tree", "-r", "-l", commit]);
	if (ls.status !== 0) throw new Error(`ls-tree failed for ${key}: ${ls.stderr}`);
	const leaves = parseLsTreeLong(repository, ls.stdout);
	const leavesFile = `${LEAVES_DIR}/${key}.leaves.tsv`;
	mkdirSync(join(process.cwd(), LEAVES_DIR), { recursive: true });
	writeFileSync(join(process.cwd(), leavesFile), serialiseLeaves(leaves), "utf8");

	// Directory (tree) entries: needed because a candidate anchor may legitimately
	// point at a DIRECTORY rather than a leaf. `-d` limits the listing to trees.
	const dirsLs = git(repoDir, ["ls-tree", "-r", "-t", "-d", commit]);
	if (dirsLs.status !== 0) throw new Error(`ls-tree -d failed for ${key}: ${dirsLs.stderr}`);
	const dirRows: string[] = [];
	for (const line of dirsLs.stdout.split("\n")) {
		if (line.length === 0) continue;
		const tab = line.indexOf("\t");
		if (tab < 0) continue;
		const [, objectType, objectId] = line.slice(0, tab).trim().split(/\s+/);
		if (objectType !== "tree" || !objectId) continue;
		dirRows.push(`${line.slice(tab + 1)}\t${objectId}`);
	}
	const dirsFile = `${LEAVES_DIR}/${key}.dirs.tsv`;
	writeFileSync(join(process.cwd(), dirsFile), ["path\tobject_id", ...dirRows].join("\n") + "\n", "utf8");

	const accounting = accountFor(key, repository, { repository: repositoryName, ref, commit, tree }, leaves, leavesFile);
	return { ...accounting, dirCount: dirRows.length, dirsFile };
}

function main(): number {
	const argv = process.argv.slice(2);
	const clinemmRepo = parseFlag(argv, "--clinemm-repo");
	const stableRepo = parseFlag(argv, "--opencode-stable-repo");
	const devRepo = parseFlag(argv, "--opencode-dev-repo");
	if (!clinemmRepo || !stableRepo) {
		process.stderr.write(
			"usage: collect-source-inventory.ts --clinemm-repo <dir> --opencode-stable-repo <dir> [--opencode-dev-repo <dir>]\n",
		);
		return 2;
	}

	const pins = JSON.parse(readFileSync(join(process.cwd(), PINS_PATH), "utf8")) as PinsDocument;
	const cm = pins.repositories.clinemm;
	const oc = pins.repositories.opencode;

	const snapshots: SnapshotAccounting[] = [];
	snapshots.push(collect("clinemm", "clinemm", clinemmRepo, cm.commit, cm.tree, cm.ref, cm.repository));
	snapshots.push(collect("opencode-v2.6.6", "opencode", stableRepo, oc.commit, oc.tree, oc.ref, oc.repository));

	const devPin = pins.observed_unpinned.opencode_dev;
	if (devRepo && devPin) {
		snapshots.push(collect("opencode-dev", "opencode", devRepo, devPin.commit, devPin.tree, devPin.ref, devPin.repository));
	}

	const doc = {
		schema_version: 1,
		document: "CHP-01 source inventory",
		act_id: "ACT-CLINEMM-CHP-01",
		observed_date: "2026-12-20",
		enumeration: "git ls-tree -r -l <pinned commit>",
		excluded_from_accounting: {
			working_tree: "NOT_READ (committed tree only)",
			untracked_files: "NOT_READ",
			submodule_contents: "NOT_ATTRIBUTED (typed gitlink leaf recorded only)",
			symlink_targets: "NOT_DEREFERENCED (typed blob leaf recorded only)",
			installed_distribution: "NOT_READ",
		},
		repositories: {
			clinemm: pins.repositories.clinemm,
			opencode: pins.repositories.opencode,
		},
		observed_unpinned: pins.observed_unpinned,
		snapshots: snapshots.map((s) => {
			const { pendingLeaves: _pending, ...rest } = s;
			return {
				...rest,
				// EXAMINED_COMPLETE means every tracked leaf is ACCOUNTED FOR by an
				// explicit rule (zero PENDING). It never means the content was read:
				// contentReviewedCount records the leaves actually opened.
				coverageStatus: s.pendingCount === 0 ? "EXAMINED_COMPLETE" : "EXAMINED_PARTIAL",
				pendingLeavesFile: `${LEAVES_DIR}/${s.key}.pending.tsv`,
			};
		}),
	};
	writeFileSync(join(process.cwd(), `${INVENTORY_DIR}/source-inventory.json`), JSON.stringify(doc, null, "\t") + "\n", "utf8");

	// The explicit pending queue is its own artifact: it is the CHP-02 discovery
	// queue and it must be visible, never buried.
	for (const s of snapshots) {
		const rows = s.pendingLeaves.map((p) => `${p.path}\t${p.productBearing ? "PRODUCT_BEARING" : "NON_PRODUCT"}`);
		writeFileSync(
			join(process.cwd(), `${LEAVES_DIR}/${s.key}.pending.tsv`),
			["path\tpending_scope", ...rows].join("\n") + "\n",
			"utf8",
		);
	}

	process.stdout.write(
		JSON.stringify(
			snapshots.map((s) => ({
				key: s.key,
				commit: s.commit,
				tree: s.tree,
				leafCount: s.leafCount,
				pendingCount: s.pendingCount,
				contentReviewedCount: s.contentReviewedCount,
				byClassification: s.byClassification,
			})),
			null,
			1,
		) + "\n",
	);
	return 0;
}

if (import.meta.main) {
	try {
		process.exit(main());
	} catch (error) {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
		process.exit(1);
	}
}
