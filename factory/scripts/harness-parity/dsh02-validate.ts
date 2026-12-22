#!/usr/bin/env bun
/**
 * ACT-CLINEMM-DHP-02 — production runner for the semantic comparison layer.
 *
 * Local, read-only: it reads the frozen DHP-01 sidecar, the accepted CHP
 * catalogue, the DSH pinned leaf index and the ClineMM comparison-pin blob
 * index (`git ls-tree` against the declared pin, no network), then runs the
 * pure `validateDsh02`. It never executes DSH code, never installs, never
 * fetches and never mutates any input.
 *
 * Exit 0 = ok, exit 1 = at least one invariant failed.
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateDsh02, type SemanticSidecar } from "./validate-dsh02";

const DHP01 = "factory/inventories/harness-parity/dsh/capabilities.dsh.json";
const CHP = "factory/inventories/harness-parity/capabilities.json";
const SEMANTIC = "factory/inventories/harness-parity/dsh/semantic.dsh02.json";
const DSH_LEAVES = "factory/inventories/harness-parity/dsh/leaves/dsh-9e7a0955611d.leaves.tsv";

/**
 * Optional additive path parameters (defaults unchanged): `--sidecar <path>`
 * selects a successor snapshot and `--rendered <csv>` supplies the rendered
 * projection ids for the RENDER_COVER check. Semantic policy is unchanged.
 */
function argValue(flag: string, fallback: string): string {
	const index = process.argv.indexOf(flag);
	return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1]! : fallback;
}

function renderedIdsFromCsv(path: string): string[] {
	const text = readFileSync(join(process.cwd(), path), "utf8");
	const ids: string[] = [];
	for (const line of text.split("\n").slice(1)) {
		if (line.length === 0) continue;
		const comma = line.indexOf(",");
		if (comma < 0) continue;
		ids.push(line.slice(0, comma).replace(/^"|"$/g, "").replaceAll('""', '"'));
	}
	return ids;
}

interface DshSidecarLike {
	readonly rows: ReadonlyArray<{ readonly id: string }>;
	readonly newCandidates?: ReadonlyArray<{ readonly id: string }>;
}

function dshLeafIndex(path: string): Map<string, string> {
	const text = readFileSync(join(process.cwd(), path), "utf8");
	const index = new Map<string, string>();
	for (const line of text.split("\n")) {
		if (line.length === 0) continue;
		const cols = line.split("\t");
		if (cols[0] === "path") continue;
		const [p, , objectType, objectId] = cols;
		if (objectType === "blob" && p && objectId) index.set(p, objectId);
	}
	return index;
}

function clinemmBlobIndex(repoCommit: string): Map<string, string> {
	const r = spawnSync("git", ["ls-tree", "-r", repoCommit], {
		cwd: process.cwd(),
		encoding: "utf8",
		maxBuffer: 512 * 1024 * 1024,
		stdio: ["ignore", "pipe", "pipe"],
	});
	if (r.status !== 0) throw new Error(`git ls-tree ${repoCommit} failed: ${r.stderr}`);
	const index = new Map<string, string>();
	for (const line of (r.stdout ?? "").split("\n")) {
		const tab = line.indexOf("\t");
		if (tab < 0) continue;
		const meta = line.slice(0, tab).trim().split(/\s+/);
		const [, objectType, objectId] = meta;
		const p = line.slice(tab + 1);
		if (objectType === "blob" && objectId) index.set(p, objectId);
	}
	return index;
}

function main(): number {
	const root = process.cwd();
	const dshRaw = readFileSync(join(root, DHP01));
	const dsh = JSON.parse(dshRaw.toString("utf8")) as DshSidecarLike;
	const chpRaw = readFileSync(join(root, CHP));
	const chp = JSON.parse(chpRaw.toString("utf8")) as { capabilities: ReadonlyArray<{ id: string }> };
	const sidecarPath = argValue("--sidecar", SEMANTIC);
	const sidecar = JSON.parse(readFileSync(join(root, sidecarPath), "utf8")) as SemanticSidecar;
	const parents = [...dsh.rows, ...(dsh.newCandidates ?? [])].map((r) => r.id);

	const crypto = require("node:crypto") as typeof import("node:crypto");
	const sha = (buf: Buffer): string => crypto.createHash("sha256").update(buf).digest("hex");

	const renderedArg = argValue("--rendered", "");
	const renderedIds = renderedArg.length > 0 ? renderedIdsFromCsv(renderedArg) : undefined;

	const result = validateDsh02({
		sidecar,
		parentIds: parents,
		acceptedIds: chp.capabilities.map((c) => c.id),
		dshInventorySha256: sha(dshRaw),
		chpCatalogueSha256: sha(chpRaw),
		dshLeaves: dshLeafIndex(DSH_LEAVES),
		clinemmBlobs: clinemmBlobIndex(sidecar.epoch.clinemm.commit),
		renderedIds,
	});

	const rows = [...sidecar.rows, ...(sidecar.additions ?? [])];
	const counts = {
		rows: rows.length,
		reviewed: rows.filter((r) => r.review.status === "STATIC_REVIEWED").length,
		unresolved: rows.filter((r) => r.review.status === "REVIEWED_UNRESOLVED").length,
		pending: rows.filter((r) => r.review.status === "PENDING").length,
	};
	process.stdout.write(JSON.stringify({ ok: result.ok, counts, failures: result.failures }, null, 2) + "\n");
	return result.ok ? 0 : 1;
}

if (import.meta.main) {
	try {
		process.exit(main());
	} catch (error) {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
		process.exit(1);
	}
}
