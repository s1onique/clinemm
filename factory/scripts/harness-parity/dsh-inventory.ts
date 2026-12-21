#!/usr/bin/env bun
/**
 * ACT-CLINEMM-DHP-01 — DeepSeek Harness (DSH) inventory adapter.
 *
 * A small, pure, local adapter over the CHP-01 substrate. It reuses the closed
 * leaf classification set and rule engine (`classify.ts`) and the CHP-01
 * `git ls-tree -r -l <commit>` enumeration contract; it adds ONLY what DSH
 * needs and the OpenCode/ClineMM pair does not have:
 *
 *   leaves       complete tracked-leaf accounting of the pinned DSH tree
 *   composition  first-party packages, shipped profile bundles and the
 *                registration rows those bundles mount (declared vs wired)
 *   anchors      resolves every anchor declared in the DSH capability sidecar
 *                against the pinned tree, failing closed on a missing path
 *
 * Nothing is fetched, installed or executed in the DSH checkout: only
 * read-only Git plumbing against local objects at the selected pin.
 *
 * Usage:
 *   bun factory/scripts/harness-parity/dsh-inventory.ts leaves|composition|anchors --dsh-repo <dir>
 */

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { LEAF_CLASSES, classifyLeaf, isProductBearingLeaf } from "./classify";

export const DSH_INVENTORY_DIR = "factory/inventories/harness-parity/dsh";
export const DSH_PINS_PATH = `${DSH_INVENTORY_DIR}/pins.dsh.json`;
export const DSH_LEAVES_DIR = `${DSH_INVENTORY_DIR}/leaves`;

export interface DshPin {
	readonly repository: string;
	readonly ref: string;
	readonly ref_kind: string;
	readonly commit: string;
	readonly tree: string;
	readonly pin_kind: string;
	readonly manifest_version: string;
}

export interface DshPinsDocument {
	readonly repositories: { readonly dsh: DshPin };
}

export interface TreeEntry {
	readonly path: string;
	readonly mode: string;
	readonly objectType: "blob" | "commit";
	readonly objectId: string;
	readonly sizeBytes: number | null;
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

const OID = /^[0-9a-f]{40}$/;

function revParse(repo: string, expression: string): string | null {
	const r = git(repo, ["rev-parse", "--verify", "--end-of-options", expression]);
	const oid = r.stdout.trim();
	return r.status === 0 && OID.test(oid) ? oid : null;
}

/** Enumerate the pinned tree. Symlinks and gitlinks stay typed boundaries. */
export function listPinnedTree(repo: string, pin: DshPin): TreeEntry[] {
	const resolvedCommit = revParse(repo, `${pin.commit}^{commit}`);
	if (resolvedCommit !== pin.commit) {
		throw new Error(`DSH identity mismatch: declared commit ${pin.commit}, local object ${resolvedCommit ?? "ABSENT"}`);
	}
	const resolvedTree = revParse(repo, `${pin.commit}^{tree}`);
	if (resolvedTree !== pin.tree) {
		throw new Error(`DSH tree mismatch: declared tree ${pin.tree}, actual ${resolvedTree ?? "ABSENT"}`);
	}
	const ls = git(repo, ["-c", "core.quotepath=false", "ls-tree", "-r", "-l", pin.commit]);
	if (ls.status !== 0) throw new Error(`ls-tree failed: ${ls.stderr}`);
	const entries: TreeEntry[] = [];
	for (const line of ls.stdout.split("\n")) {
		if (line.length === 0) continue;
		const tab = line.indexOf("\t");
		if (tab < 0) throw new Error(`malformed ls-tree line: ${line}`);
		const meta = line.slice(0, tab).trim().split(/\s+/);
		const path = line.slice(tab + 1);
		const [mode, objectType, objectId, sizeRaw] = meta as [string, string, string, string];
		if (!OID.test(objectId)) throw new Error(`bad object id for ${path}: ${objectId}`);
		if (objectType !== "blob" && objectType !== "commit") throw new Error(`unexpected object type for ${path}: ${objectType}`);
		const size = Number.parseInt(sizeRaw ?? "", 10);
		entries.push({ path, mode, objectType, objectId, sizeBytes: Number.isFinite(size) ? size : null });
	}
	return entries;
}

/** `path -> blob objectId` for the pinned tree, from the same enumeration. */
export function pinnedBlobIndex(entries: readonly TreeEntry[]): Map<string, string> {
	const index = new Map<string, string>();
	for (const e of entries) if (e.objectType === "blob") index.set(e.path, e.objectId);
	return index;
}

const TSV_HEADER = ["path", "mode", "object_type", "object_id", "size_bytes", "classification", "rule_id", "reason"].join("\t");

/** Classify every tracked leaf and serialise the canonical TSV. */
export function serialiseLeaves(entries: readonly TreeEntry[]): {
	tsv: string;
	byClassification: Record<string, number>;
	pending: string[];
} {
	const rows: string[] = [];
	const byClassification: Record<string, number> = {};
	for (const c of LEAF_CLASSES) byClassification[c] = 0;
	const pending: string[] = [];
	const sorted = [...entries].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
	for (const e of sorted) {
		const c = classifyLeaf("dsh", e.path);
		byClassification[c.classification] = (byClassification[c.classification] ?? 0) + 1;
		if (c.classification === "PENDING") pending.push(e.path);
		rows.push(
			[
				e.path,
				e.mode,
				e.objectType,
				e.objectId,
				e.sizeBytes === null ? "" : String(e.sizeBytes),
				c.classification,
				c.ruleId,
				c.reason,
			].join("\t"),
		);
	}
	return { tsv: [TSV_HEADER, ...rows].join("\n") + "\n", byClassification, pending };
}

const stripQuotes = (value: string): string => value.trim().replace(/^['"]|['"]$/g, "");

export interface PatchRow {
	readonly id: string;
	readonly name: string | null;
	readonly disabled: boolean;
	readonly disabledExpression: string | null;
}

/**
 * Parse a `cordis.patch.yml` patch layer into its registration rows.
 *
 * A bounded, auditable line parser (no YAML dependency is available in this
 * repository): it records exactly the three row facts the composition index
 * claims — the row id, the plugin `name` it mounts, and the row's DECLARED
 * `disabled` state (a boolean, or the expression text that decides it).
 */
export function parsePatchRows(text: string): PatchRow[] {
	const rows: PatchRow[] = [];
	let current: { id: string; name: string | null; disabled: boolean; disabledExpression: string | null } | null = null;
	for (const raw of text.split("\n")) {
		const line = raw.replace(/\s+$/, "");
		if (line.trim().length === 0 || line.trim().startsWith("#")) continue;
		const idMatch = /^\s*-\s+id:\s*(.+)$/.exec(line);
		if (idMatch) {
			if (current) rows.push(current);
			current = { id: stripQuotes(idMatch[1] as string), name: null, disabled: false, disabledExpression: null };
			continue;
		}
		if (!current) continue;
		const nameMatch = /^\s+name:\s*(.+)$/.exec(line);
		if (nameMatch) current.name = stripQuotes(nameMatch[1] as string);
		const disabledMatch = /^\s+disabled:\s*(.+)$/.exec(line);
		if (disabledMatch) {
			const value = (disabledMatch[1] as string).trim();
			if (value === "true") current.disabled = true;
			else if (value === "false") current.disabled = false;
			else current.disabledExpression = value;
		}
	}
	if (current) rows.push(current);
	return rows;
}

/** Package roots: every pinned `package.json` outside tests/fixtures and vendor. */
export const isFirstPartyManifest = (path: string): boolean =>
	path.endsWith("/package.json") && !/(^|\/)(tests?|fixtures?)\//.test(path) && !path.startsWith("vendor/");

export interface PackageRecord {
	readonly dir: string;
	readonly path: string;
	readonly name: string;
	readonly version: string;
	readonly private: boolean;
	readonly group: string;
	readonly bundlePatch: string | null;
}

/** Build the composition index: packages, shipped bundles, mounted rows. */
export function buildComposition(repo: string, pin: DshPin, entries: readonly TreeEntry[]) {
	const blobs = pinnedBlobIndex(entries);
	const readBlob = (path: string): string => {
		const r = git(repo, ["show", `${pin.commit}:${path}`]);
		if (r.status !== 0) throw new Error(`cannot read pinned blob ${path}: ${r.stderr}`);
		return r.stdout;
	};

	const packages: PackageRecord[] = [];
	const dirs = [...new Set(entries.filter((e) => e.objectType === "blob" && e.path.endsWith("/package.json")).map((e) => e.path.slice(0, -"/package.json".length)))]
		.filter((d) => isFirstPartyManifest(`${d}/package.json`))
		.sort();
	for (const dir of dirs) {
		const manifest = JSON.parse(readBlob(`${dir}/package.json`)) as {
			name?: string;
			version?: string;
			private?: boolean;
			dsh?: { bundle?: { patch?: string } };
		};
		packages.push({
			dir,
			path: `${dir}/package.json`,
			name: manifest.name ?? "",
			version: manifest.version ?? "",
			private: manifest.private === true,
			group: dir.startsWith("packages/") ? (dir.split("/")[1] as string) : (dir.split("/")[0] as string),
			bundlePatch: manifest.dsh?.bundle?.patch ?? null,
		});
	}

	const bundles = packages
		.filter((p) => typeof p.bundlePatch === "string" && p.bundlePatch.length > 0)
		.map((p) => {
			const raw = p.bundlePatch as string;
			const patchPath = raw.startsWith("./") ? `${p.dir}/${raw.slice(2)}` : `${p.dir}/${raw}`;
			const exists = blobs.has(patchPath);
			const rows = exists ? parsePatchRows(readBlob(patchPath)) : [];
			return {
				package: p.name,
				packageDir: p.dir,
				patchPath,
				patchObjectId: blobs.get(patchPath) ?? null,
				patchResolvable: exists,
				registrationCount: rows.length,
				gatedRowCount: rows.filter((r) => r.disabled || r.disabledExpression !== null).length,
				registrations: rows.map((r) => ({
					id: r.id,
					name: r.name,
					disabled: r.disabled,
					disabledExpression: r.disabledExpression,
				})),
			};
		})
		.sort((a, b) => (a.package < b.package ? -1 : 1));

	// A package is MOUNTED only when a shipped bundle patch names its Cordis
	// plugin. Presence in the monorepo is never treated as being mounted.
	const mountedNames = new Set<string>();
	for (const b of bundles) for (const r of b.registrations) if (r.name) mountedNames.add(r.name);
	for (const p of packages) {
		(p as PackageRecord & { mountedBy?: string[] }).mountedBy = bundles
			.filter((b) => b.registrations.some((r) => r.name === p.name))
			.map((b) => b.package);
	}

	const otherProfileLayers = entries
		.filter((e) => e.objectType === "blob" && /(^|\/)cordis\.patch\.yml$/.test(e.path) && !/(^|\/)(tests?|fixtures?)\//.test(e.path))
		.map((e) => e.path)
		.filter((p) => !bundles.some((b) => b.patchPath === p))
		.sort();

	return {
		schema_version: 1,
		document: "DHP-01 DSH composition index (packages, shipped bundles, mounted registration rows)",
		act_id: "ACT-CLINEMM-DHP-01",
		observed_date: "2026-12-21",
		pin: { commit: pin.commit, tree: pin.tree, pin_kind: pin.pin_kind, manifest_version: pin.manifest_version },
		note:
			"A package being present in the monorepo is NOT evidence that a profile mounts it. `mountedBy` lists only bundles whose patch layer names the package's Cordis plugin name; `mountedBy: []` means NOT_MOUNTED_BY_A_SHIPPED_BUNDLE at this pin. `disabled` / `disabledExpression` record the row's DECLARED condition at the pin, which is configuration, not runtime enforcement.",
		packageCount: packages.length,
		packageNamesNotMentionedByAnyBundle: packages.filter((p) => (p as PackageRecord & { mountedBy?: string[] }).mountedBy?.length === 0).length,
		distinctMountedPluginNames: mountedNames.size,
		packages,
		bundles,
		otherProfileLayers,
	};
}

export const DSH_CAPABILITIES_PATH = `${DSH_INVENTORY_DIR}/capabilities.dsh.json`;

interface AnchorDecl {
	path: string;
	objectType: string;
	objectId: string;
	kind: string;
}

interface SidecarLike {
	rows: Array<{ id: string; dsh: { anchors: AnchorDecl[] } }>;
	newCandidates?: Array<{ id: string; dsh: { anchors: AnchorDecl[] } }>;
}

/**
 * Resolve every declared anchor path against the pinned tree, writing the blob
 * object id into the sidecar. Fails closed: a declared path that is absent from
 * the selected pin is an error, never silently dropped.
 */
export function resolveAnchors(entries: readonly TreeEntry[]) {
	const blobs = pinnedBlobIndex(entries);
	const doc = JSON.parse(readFileSync(join(process.cwd(), DSH_CAPABILITIES_PATH), "utf8")) as SidecarLike;
	const unresolved: string[] = [];
	let resolved = 0;
	for (const row of [...doc.rows, ...(doc.newCandidates ?? [])]) {
		for (const anchor of row.dsh.anchors) {
			if (anchor.objectType !== "blob") continue;
			const oid = blobs.get(anchor.path);
			if (!oid) {
				unresolved.push(`${row.id}:${anchor.path}`);
				continue;
			}
			anchor.objectId = oid;
			resolved += 1;
		}
	}
	if (unresolved.length > 0) {
		throw new Error(`anchor paths absent from the pinned tree (${unresolved.length}): ${unresolved.slice(0, 12).join(", ")}`);
	}
	writeFileSync(join(process.cwd(), DSH_CAPABILITIES_PATH), JSON.stringify(doc, null, "\t") + "\n", "utf8");
	return { resolved };
}

function main(): number {
	const argv = process.argv.slice(2);
	const command = argv[0];
	const i = argv.indexOf("--dsh-repo");
	const repo = i === -1 ? null : (argv[i + 1] ?? null);
	if (!command || !repo) {
		process.stderr.write("usage: dsh-inventory.ts leaves|composition|anchors --dsh-repo <dir>\n");
		return 2;
	}
	const pins = JSON.parse(readFileSync(join(process.cwd(), DSH_PINS_PATH), "utf8")) as DshPinsDocument;
	const pin = pins.repositories.dsh;
	const entries = listPinnedTree(repo, pin);

	if (command === "leaves") {
		const { tsv, byClassification, pending } = serialiseLeaves(entries);
		mkdirSync(join(process.cwd(), DSH_LEAVES_DIR), { recursive: true });
		const key = `dsh-${pin.commit.slice(0, 12)}`;
		writeFileSync(join(process.cwd(), `${DSH_LEAVES_DIR}/${key}.leaves.tsv`), tsv, "utf8");
		writeFileSync(
			join(process.cwd(), `${DSH_LEAVES_DIR}/${key}.pending.tsv`),
			[
				"path\tpending_scope",
				...pending.map((p) => `${p}\t${isProductBearingLeaf("dsh", p) ? "PRODUCT_BEARING" : "NON_PRODUCT"}`),
			].join("\n") + "\n",
			"utf8",
		);
		const ls = git(repo, ["-c", "core.quotepath=false", "ls-tree", "-r", "-t", "-d", pin.commit]);
		const dirRows: string[] = [];
		for (const line of ls.stdout.split("\n")) {
			const tab = line.indexOf("\t");
			if (tab < 0) continue;
			const [, type, oid] = line.slice(0, tab).trim().split(/\s+/);
			if (type !== "tree" || !oid) continue;
			dirRows.push(`${line.slice(tab + 1)}\t${oid}`);
		}
		writeFileSync(join(process.cwd(), `${DSH_LEAVES_DIR}/${key}.dirs.tsv`), ["path\tobject_id", ...dirRows].join("\n") + "\n", "utf8");
		const doc = {
			schema_version: 1,
			document: "DHP-01 DSH source inventory",
			act_id: "ACT-CLINEMM-DHP-01",
			observed_date: "2026-12-21",
			enumeration: "git ls-tree -r -l <pinned commit>",
			excluded_from_accounting: {
				working_tree: "NOT_READ (committed tree only)",
				untracked_files: "NOT_READ",
				submodule_contents: "NOT_ATTRIBUTED (typed gitlink leaf recorded only)",
				symlink_targets: "NOT_DEREFERENCED (typed blob leaf recorded only)",
				installed_distribution: "NOT_READ",
			},
			repositories: { dsh: pins.repositories.dsh },
			snapshots: [
				{
					key,
					repository: pin.repository,
					ref: pin.ref,
					commit: pin.commit,
					tree: pin.tree,
					pin_kind: pin.pin_kind,
					manifest_version: pin.manifest_version,
					leafCount: entries.length,
					byClassification,
					pendingCount: pending.length,
					contentReviewedCount: 0,
					coverageStatus: pending.length === 0 ? "EXAMINED_COMPLETE" : "EXAMINED_PARTIAL",
					leavesFile: `${DSH_LEAVES_DIR}/${key}.leaves.tsv`,
					pendingLeavesFile: `${DSH_LEAVES_DIR}/${key}.pending.tsv`,
					dirsFile: `${DSH_LEAVES_DIR}/${key}.dirs.tsv`,
				},
			],
		};
		writeFileSync(join(process.cwd(), `${DSH_INVENTORY_DIR}/source-inventory.json`), JSON.stringify(doc, null, "\t") + "\n", "utf8");
		process.stdout.write(JSON.stringify({ key, leafCount: entries.length, pendingCount: pending.length, byClassification }, null, 1) + "\n");
		return 0;
	}

	if (command === "composition") {
		const doc = buildComposition(repo, pin, entries);
		writeFileSync(join(process.cwd(), `${DSH_INVENTORY_DIR}/composition-index.json`), JSON.stringify(doc, null, "\t") + "\n", "utf8");
		process.stdout.write(
			JSON.stringify(
				{
					packageCount: doc.packageCount,
					packageNamesNotMentionedByAnyBundle: doc.packageNamesNotMentionedByAnyBundle,
					distinctMountedPluginNames: doc.distinctMountedPluginNames,
					bundles: doc.bundles.map((b) => [b.package, b.registrationCount, b.gatedRowCount]),
					otherProfileLayers: doc.otherProfileLayers,
				},
				null,
				1,
			) + "\n",
		);
		return 0;
	}

	if (command === "anchors") {
		process.stdout.write(JSON.stringify(resolveAnchors(entries), null, 1) + "\n");
		return 0;
	}

	process.stderr.write(`unknown command: ${command}\n`);
	return 2;
}

if (import.meta.main) {
	try {
		process.exit(main());
	} catch (error) {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
		process.exit(1);
	}
}

