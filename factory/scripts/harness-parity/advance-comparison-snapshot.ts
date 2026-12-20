#!/usr/bin/env bun
/**
 * Advance the ClineMM comparison snapshot (repeatable, custody-preserving).
 *
 * Introduced by ACT-CLINEMM-CHP-02-C1 for the first advance and repaired by
 * ACT-CLINEMM-CHP-04-A so it is safe to run again:
 *
 *   - EVERY requested identity, key, prior pin and output path is preflighted
 *     before a single byte is written;
 *   - snapshot keys are immutable: reusing an existing key (or an existing
 *     output path) is rejected without modifying the catalogue, leaves, pins
 *     or prior epoch;
 *   - every prior snapshot record is conserved (append-only) and each
 *     superseded epoch keeps its own explicit mapping;
 *   - the recorded ACT identity comes from `--act-id`, so a repeat advance is
 *     never misattributed to CHP-02-C1;
 *   - `--content-reviewed` supplies the paths actually opened at the NEW
 *     snapshot; the historical CHP-01 reviewed set is never copied forward.
 *
 * It reuses the CHP-01 classifier and TSV serialiser — nothing is fetched,
 * installed, executed or checked out; the only Git calls are read-only
 * plumbing against local objects.
 *
 * Usage:
 *   bun factory/scripts/harness-parity/advance-comparison-snapshot.ts \
 *     --clinemm-repo <dir> --commit <oid> --tree <oid> --key <new-key> \
 *     --act-id <ACT-ID> [--ref main] [--root <dir>] [--content-reviewed <json>]
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	LEAF_CLASSES,
	CONTENT_REVIEWED_PATHS,
	classifyLeaf,
	isProductBearingLeaf,
	type InventoryRepository,
} from "./classify";

const INVENTORY_DIR = "factory/inventories/harness-parity";
const LEAVES_DIR = `${INVENTORY_DIR}/leaves`;
const PINS_PATH = `${INVENTORY_DIR}/pins.json`;
const INVENTORY_PATH = `${INVENTORY_DIR}/source-inventory.json`;
const CATALOGUE_PATH = `${INVENTORY_DIR}/capabilities.json`;

const TSV_HEADER = ["path", "mode", "object_type", "object_id", "size_bytes", "classification", "rule_id", "reason"].join("\t");

interface LeafRecord {
	readonly path: string;
	readonly mode: string;
	readonly objectType: "blob" | "commit";
	readonly objectId: string;
	readonly sizeBytes: number | null;
	readonly classification: string;
	readonly ruleId: string;
	readonly reason: string;
}

function git(repo: string, args: readonly string[]) {
	const r = spawnSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 1024 * 1024 * 256 });
	return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function flag(argv: readonly string[], name: string): string | null {
	const i = argv.indexOf(name);
	return i === -1 ? null : (argv[i + 1] ?? null);
}

function parseLsTreeLong(text: string): LeafRecord[] {
	const leaves: LeafRecord[] = [];
	for (const line of text.split("\n")) {
		if (line.length === 0) continue;
		const tab = line.indexOf("\t");
		if (tab < 0) throw new Error(`malformed ls-tree line: ${line}`);
		const meta = line.slice(0, tab).trim().split(/\s+/);
		const path = line.slice(tab + 1);
		const mode = meta[0] as string;
		const objectType = meta[1] as string;
		const objectId = meta[2] as string;
		const sizeRaw = meta[3] as string;
		if (!/^[0-9a-f]{40}$/.test(objectId)) throw new Error(`bad object id for ${path}: ${objectId}`);
		if (objectType !== "blob" && objectType !== "commit") throw new Error(`unexpected object type for ${path}: ${objectType}`);
		const size = Number.parseInt(sizeRaw, 10);
		const c = classifyLeaf("clinemm", path);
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

function serialiseLeaves(leaves: readonly LeafRecord[]): string {
	const sorted = [...leaves].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
	const rows = sorted.map((l) =>
		[l.path, l.mode, l.objectType, l.objectId, l.sizeBytes === null ? "" : String(l.sizeBytes), l.classification, l.ruleId, l.reason].join("\t"),
	);
	return [TSV_HEADER, ...rows].join("\n") + "\n";
}

function main(): number {
	const argv = process.argv.slice(2);
	const repoDir = flag(argv, "--clinemm-repo");
	const commit = flag(argv, "--commit");
	const declaredTree = flag(argv, "--tree");
	const key = flag(argv, "--key");
	const ref = flag(argv, "--ref") ?? "main";
	const actId = flag(argv, "--act-id");
	const root = flag(argv, "--root") ?? process.cwd();
	const reviewedFile = flag(argv, "--content-reviewed");
	if (!repoDir || !commit || !declaredTree || !key || !actId) {
		process.stderr.write(
			"usage: advance-comparison-snapshot.ts --clinemm-repo <dir> --commit <oid> --tree <oid> --key <new-key> --act-id <ACT-ID> [--ref main] [--root <dir>] [--content-reviewed <json>]\n",
		);
		return 2;
	}

	// --- preflight: NO byte is written until every custody check passes -----
	if (!/^[a-z0-9][a-z0-9._-]*$/.test(key) || key.includes("..")) {
		throw new Error(`invalid snapshot key ${JSON.stringify(key)}: must be a safe, collision-free identifier`);
	}
	// Identity assertions: the declared commit and tree must be exactly what the
	// local object store holds. Nothing is written on a mismatch.
	const resolvedCommit = git(repoDir, ["rev-parse", "--verify", "--end-of-options", `${commit}^{commit}`]).stdout.trim();
	if (resolvedCommit !== commit) throw new Error(`commit identity mismatch: declared ${commit}, local object ${resolvedCommit || "ABSENT"}`);
	const resolvedTree = git(repoDir, ["rev-parse", "--verify", "--end-of-options", `${commit}^{tree}`]).stdout.trim();
	if (resolvedTree !== declaredTree) throw new Error(`tree identity mismatch: declared ${declaredTree}, actual ${resolvedTree || "ABSENT"}`);

	const pins = JSON.parse(readFileSync(join(root, PINS_PATH), "utf8")) as Record<string, any>;
	const inventory = JSON.parse(readFileSync(join(root, INVENTORY_PATH), "utf8")) as Record<string, any>;
	const catalogue = JSON.parse(readFileSync(join(root, CATALOGUE_PATH), "utf8")) as Record<string, any>;
	const previous = inventory.repositories.clinemm as { commit: string; tree: string; [k: string]: unknown };
	if (previous.commit === commit) throw new Error(`snapshot ${key}: comparison pin already at ${commit}`);
	const previousSnapshots = (inventory.snapshots as any[]).filter((s) => s.commit === previous.commit && s.tree === previous.tree);
	if (previousSnapshots.length !== 1) {
		throw new Error(`previous active pin ${previous.commit} does not resolve to exactly one preserved snapshot (found ${previousSnapshots.length})`);
	}
	const previousKey = previousSnapshots[0].key as string;

	// Snapshot identities are immutable: a key is never reused or replaced.
	for (const existing of inventory.snapshots as any[]) {
		if (existing.key === key) throw new Error(`snapshot key ${key} is an existing immutable snapshot; choose a new key`);
	}
	if (pins.successor_comparison_pins && pins.successor_comparison_pins[key]) {
		throw new Error(`snapshot key ${key} is already declared in pins.successor_comparison_pins`);
	}
	if (inventory.superseded_comparison_pins && inventory.superseded_comparison_pins[key]) {
		throw new Error(`snapshot key ${key} is already used as a superseded epoch key`);
	}

	const outPaths = {
		leaves: join(root, LEAVES_DIR, `${key}.leaves.tsv`),
		dirs: join(root, LEAVES_DIR, `${key}.dirs.tsv`),
		pending: join(root, LEAVES_DIR, `${key}.pending.tsv`),
	};
	for (const p of Object.values(outPaths)) {
		if (existsSync(p)) throw new Error(`refusing to overwrite existing output ${p}`);
	}

	const ls = git(repoDir, ["-c", "core.quotepath=false", "ls-tree", "-r", "-l", commit]);
	if (ls.status !== 0) throw new Error(`ls-tree failed: ${ls.stderr}`);
	const leaves = parseLsTreeLong(ls.stdout);

	const dirsLs = git(repoDir, ["ls-tree", "-r", "-t", "-d", commit]);
	if (dirsLs.status !== 0) throw new Error(`ls-tree -d failed: ${dirsLs.stderr}`);
	const dirRows: string[] = [];
	for (const line of dirsLs.stdout.split("\n")) {
		if (line.length === 0) continue;
		const tab = line.indexOf("\t");
		if (tab < 0) continue;
		const [, objectType, objectId] = line.slice(0, tab).trim().split(/\s+/);
		if (objectType !== "tree" || !objectId) continue;
		dirRows.push(`${line.slice(tab + 1)}\t${objectId}`);
	}

	const byClassification: Record<string, number> = {};
	for (const c of LEAF_CLASSES) byClassification[c] = 0;
	for (const l of leaves) byClassification[l.classification] = (byClassification[l.classification] ?? 0) + 1;
	const pendingLeaves = leaves.filter((l) => l.classification === "PENDING");
	const pendingByRoot: Record<string, number> = {};
	for (const p of pendingLeaves) {
		const root = p.path.split("/")[0] ?? "";
		pendingByRoot[root] = (pendingByRoot[root] ?? 0) + 1;
	}
	// Content-reviewed paths are supplied per advance: the CHP-01 historical
	// reviewed set is NOT copied onto a successor snapshot.
	const reviewed = new Set<string>(reviewedFile ? (JSON.parse(readFileSync(reviewedFile, "utf8")) as string[]) : []);
	const pendingRows = pendingLeaves.map(
		(p) => `${p.path}\t${isProductBearingLeaf("clinemm" as InventoryRepository, p.path) ? "PRODUCT_BEARING" : "NON_PRODUCT"}`,
	);

	const snapshot = {
		key,
		repository: "s1onique/clinemm",
		ref,
		commit,
		tree: declaredTree,
		leafCount: leaves.length,
		byClassification,
		pendingByRoot,
		pendingCount: pendingLeaves.length,
		contentReviewedCount: leaves.filter((l) => reviewed.has(l.path)).length,
		dirCount: dirRows.length,
		dirsFile: `${LEAVES_DIR}/${key}.dirs.tsv`,
		leavesFile: `${LEAVES_DIR}/${key}.leaves.tsv`,
		coverageStatus: pendingLeaves.length === 0 ? "EXAMINED_COMPLETE" : "EXAMINED_PARTIAL",
		pendingLeavesFile: `${LEAVES_DIR}/${key}.pending.tsv`,
	};

	// --- publish: every document is written together after all checks pass --
	// Each superseded epoch keeps its own mapping; the previously active pin is
	// recorded under its own snapshot key so no epoch identity is overwritten.
	inventory.superseded_comparison_pins = inventory.superseded_comparison_pins ?? {};
	if (!inventory.superseded_comparison_pins[previousKey]) {
		inventory.superseded_comparison_pins[previousKey] = {
			...previous,
			snapshot_key: previousKey,
			superseded_by: key,
			superseded_by_act_id: actId,
			note: `Superseded comparison epoch admitted by ${actId}. Its pin and snapshot ${previousKey} are preserved unchanged; the active comparison identity has moved to ${key}.`,
		};
	}
	pins.successor_comparison_pins = pins.successor_comparison_pins ?? {};
	pins.successor_comparison_pins[key] = {
		repository: "s1onique/clinemm",
		ref,
		ref_kind: "BRANCH",
		commit,
		tree: declaredTree,
		act_id: actId,
		accounting: "REQUIRED_COMPLETE",
		supersedes: previous.commit,
		note: `Successor comparison snapshot admitted by ${actId}. Prior snapshot ${previousKey} stays declared and its leaves are conserved.`,
	};
	pins.repositories.clinemm = { ...pins.repositories.clinemm, commit, tree: declaredTree, ref, ref_kind: "BRANCH" };

	inventory.repositories.clinemm = {
		...previous,
		commit,
		tree: declaredTree,
		ref,
		ref_kind: "BRANCH",
		repository: "s1onique/clinemm",
		accounting: "REQUIRED_COMPLETE",
	};
	// Append only: every prior snapshot record is conserved.
	inventory.snapshots = [...(inventory.snapshots as any[]), snapshot];
	catalogue.repositories.clinemm = { ...(catalogue.repositories.clinemm ?? {}), commit, tree: declaredTree, ref };

	writeFileSync(outPaths.leaves, serialiseLeaves(leaves), "utf8");
	writeFileSync(outPaths.dirs, ["path\tobject_id", ...dirRows].join("\n") + "\n", "utf8");
	writeFileSync(outPaths.pending, ["path\tpending_scope", ...pendingRows].join("\n") + "\n", "utf8");
	writeFileSync(join(root, PINS_PATH), JSON.stringify(pins, null, "\t") + "\n", "utf8");
	writeFileSync(join(root, INVENTORY_PATH), JSON.stringify(inventory, null, "\t") + "\n", "utf8");
	writeFileSync(join(root, CATALOGUE_PATH), JSON.stringify(catalogue, null, "\t") + "\n", "utf8");

	process.stdout.write(
		JSON.stringify(
			{
				act_id: actId,
				key,
				commit,
				tree: declaredTree,
				leafCount: leaves.length,
				pendingCount: pendingLeaves.length,
				dirCount: dirRows.length,
				superseded: previous.commit,
				superseded_key: previousKey,
			},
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
