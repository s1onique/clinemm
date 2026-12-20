#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-01 — seed reconciliation.
 *
 * Transforms the historical discovery seed (94 candidates pinned to the seed's
 * own source-map) into the normalized CHP-01 catalogue at the CHP-01 pins.
 *
 * Rules, in order:
 *   1. The seed id is PRESERVED. No candidate is invented or dropped here.
 *   2. Every seed anchor is RE-RESOLVED against the pinned tree.
 *   3. A seed anchor whose path does not exist at the CHP-01 pin is recorded in
 *      the drift report and dropped, so the side becomes UNMAPPED, not absent.
 *   4. comparison stays UNQUALIFIED, availability stays UNKNOWN, contract stays
 *      null: the seed carries no qualified evidence and CHP-01 awards none.
 *
 * Usage:
 *   bun factory/scripts/harness-parity/reconcile-seed.ts --seed <capabilities.json>
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Anchor, CapabilityRecord } from "./validate";

const INVENTORY_DIR = "factory/inventories/harness-parity";
const LEAVES_DIR = `${INVENTORY_DIR}/leaves`;

interface SeedAnchor {
	path: string;
	object_id: string;
	object_type: string;
	kind: string;
}
interface SeedCapability {
	id: string;
	domain: string;
	label: string;
	origin: string;
	opencode: SeedAnchor[];
	clinemm: SeedAnchor[];
	comparison: string;
	next_action: string;
	[key: string]: unknown;
}
export interface SeedDocument {
	schema_version: number;
	date: string;
	state: string;
	repositories: Record<string, { repository: string; ref: string; commit: string; tree: string }>;
	capabilities: SeedCapability[];
}

const SNAPSHOT_FOR: Record<"opencode" | "clinemm", string> = {
	opencode: "opencode-v2.6.6",
	clinemm: "clinemm",
};

function readTsv(file: string): Map<string, string[]> {
	const map = new Map<string, string[]>();
	for (const line of readFileSync(file, "utf8").split("\n").slice(1)) {
		if (!line) continue;
		const cells = line.split("\t");
		map.set(cells[0] as string, cells);
	}
	return map;
}

export interface DriftRecord {
	readonly capabilityId: string;
	readonly side: "opencode" | "clinemm";
	readonly path: string;
	readonly seedObjectId: string;
	readonly currentObjectId: string | null;
	readonly disposition: "IDENTITY_UNCHANGED" | "OBJECT_ID_CHANGED" | "PATH_ABSENT_AT_PIN";
}

export function reconcile(
	seed: SeedDocument,
	root: string,
): { catalogue: Record<string, unknown>; drift: DriftRecord[] } {
	const leaves = {
		opencode: readTsv(join(root, LEAVES_DIR, "opencode-v2.6.6.leaves.tsv")),
		clinemm: readTsv(join(root, LEAVES_DIR, "clinemm.leaves.tsv")),
	};
	const dirs = {
		opencode: readTsv(join(root, LEAVES_DIR, "opencode-v2.6.6.dirs.tsv")),
		clinemm: readTsv(join(root, LEAVES_DIR, "clinemm.dirs.tsv")),
	};

	const drift: DriftRecord[] = [];
	const capabilities: CapabilityRecord[] = [];

	for (const cap of seed.capabilities) {
		const resolve = (side: "opencode" | "clinemm"): Anchor[] => {
			const out: Anchor[] = [];
			for (const a of cap[side] ?? []) {
				const snapshot = SNAPSHOT_FOR[side];
				const dirRow = a.object_type === "tree" ? dirs[side].get(a.path) : undefined;
				const leafRow = leaves[side].get(a.path);
				const currentId = dirRow?.[1] ?? leafRow?.[3] ?? null;
				if (currentId === null) {
					drift.push({
						capabilityId: cap.id,
						side,
						path: a.path,
						seedObjectId: a.object_id,
						currentObjectId: null,
						disposition: "PATH_ABSENT_AT_PIN",
					});
					continue;
				}
				drift.push({
					capabilityId: cap.id,
					side,
					path: a.path,
					seedObjectId: a.object_id,
					currentObjectId: currentId,
					disposition: currentId === a.object_id ? "IDENTITY_UNCHANGED" : "OBJECT_ID_CHANGED",
				});
				out.push({
					snapshot,
					path: a.path,
					objectType: a.object_type === "tree" ? "tree" : "blob",
					objectId: currentId,
					kind: a.kind,
				});
			}
			return out;
		};

		const opencodeAnchors = resolve("opencode");
		const clinemmAnchors = resolve("clinemm");
		const evidenceOf = (anchors: Anchor[]): string | null => {
			if (anchors.length === 0) return null;
			return anchors.every((a) => a.kind.startsWith("DOC_")) ? "DOC_REPORTED" : "STRUCTURAL";
		};

		const record = {
			id: cap.id,
			domain: cap.domain,
			label: cap.label,
			origin: cap.origin === "opencode-first" ? "OPENCODE_FIRST" : "CLINEMM_FIRST",
			contract: null,
			surfaces: [],
			legacyStatus: "UNKNOWN",
			gate: null,
			harness: {
				opencode: {
					availability: "UNKNOWN",
					evidence: evidenceOf(opencodeAnchors),
					anchors: opencodeAnchors,
					negativeSearchScope: null,
				},
				clinemm: {
					availability: "UNKNOWN",
					evidence: evidenceOf(clinemmAnchors),
					anchors: clinemmAnchors,
					negativeSearchScope: null,
				},
			},
			comparison: "UNQUALIFIED",
			intent: "UNREVIEWED",
			aliases: [],
			predecessor: null,
			successor: null,
			reviewedAt: null,
			disposition: "UNREVIEWED",
			seed_provenance: { next_action: cap.next_action, origin: cap.origin },
		};
		capabilities.push(record as unknown as CapabilityRecord);
	}

	const pins = JSON.parse(readFileSync(join(root, INVENTORY_DIR, "pins.json"), "utf8")) as {
		repositories: Record<string, { commit: string; tree: string }>;
	};
	const catalogue = {
		schema_version: 1,
		document: "CHP-01 normalized capability catalogue",
		act_id: "ACT-CLINEMM-CHP-01",
		observed_date: "2026-12-20",
		seed_provenance: {
			seed_schema_version: seed.schema_version,
			seed_date: seed.date,
			seed_state: seed.state,
			seed_capability_count: seed.capabilities.length,
			seed_repositories: seed.repositories,
		},
		repositories: {
			opencode: { commit: pins.repositories.opencode!.commit, tree: pins.repositories.opencode!.tree, ref: "v2.6.6" },
			clinemm: { commit: pins.repositories.clinemm!.commit, tree: pins.repositories.clinemm!.tree, ref: "main" },
		},
		capabilities,
	};
	return { catalogue, drift };
}

if (import.meta.main) {
	const argv = process.argv.slice(2);
	const seedIndex = argv.indexOf("--seed");
	const seedPath = seedIndex === -1 ? null : argv[seedIndex + 1];
	if (!seedPath) {
		process.stderr.write("usage: reconcile-seed.ts --seed <seed capabilities.json>\n");
		process.exit(2);
	}
	const root = process.cwd();
	const seed = JSON.parse(readFileSync(seedPath, "utf8")) as SeedDocument;
	const { catalogue, drift } = reconcile(seed, root);
	writeFileSync(join(root, INVENTORY_DIR, "capabilities.json"), JSON.stringify(catalogue, null, "\t") + "\n", "utf8");
	writeFileSync(join(root, INVENTORY_DIR, "seed-drift.json"), JSON.stringify({ schema_version: 1, drift }, null, "\t") + "\n", "utf8");
	const counts: Record<string, number> = {};
	for (const d of drift) counts[d.disposition] = (counts[d.disposition] ?? 0) + 1;
	process.stdout.write(JSON.stringify({ capabilities: (catalogue.capabilities as unknown[]).length, drift: counts }, null, 1) + "\n");
}
