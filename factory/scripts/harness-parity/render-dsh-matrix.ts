#!/usr/bin/env bun
/**
 * ACT-CLINEMM-DHP-01 — deterministic DSH inventory projection.
 *
 * Renders the canonical DSH sidecar joined with the accepted, read-only CHP
 * catalogue into:
 *   docs/upstream-parity/dhp-dsh-inventory.md
 *   docs/upstream-parity/dhp-dsh-inventory.csv
 *
 * The projection is GENERATED, carries no independent authority and is never
 * hand-edited. Identical input bytes produce identical output bytes.
 *
 * It is a DISCOVERY view, not a parity claim: every row is comparison
 * UNQUALIFIED and intent UNREVIEWED, and an UNKNOWN slot is comparison-pending,
 * never an absence.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DshRow, DshSidecar } from "./validate-dsh";

export const DSH_PROJECTION_DIR = "docs/upstream-parity";
export const DSH_PROJECTION_MD = `${DSH_PROJECTION_DIR}/dhp-dsh-inventory.md`;
export const DSH_PROJECTION_CSV = `${DSH_PROJECTION_DIR}/dhp-dsh-inventory.csv`;

const CSV_COLUMNS = [
	"id",
	"id_origin",
	"domain",
	"dsh_availability",
	"dsh_evidence",
	"dsh_anchor_count",
	"dsh_mounted_plugins",
	"clinemm_availability",
	"opencode_availability",
	"comparison",
	"intent",
	"dhp02_cohort",
] as const;

const csvCell = (value: unknown): string => `"${String(value ?? "").replaceAll('"', '""')}"`;
const mdCell = (value: unknown): string => String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");

interface AcceptedCatalogue {
	readonly capabilities: ReadonlyArray<{ readonly id: string; readonly domain: string; readonly label: string }>;
}

/** One joined view row: the canonical DSH record plus the accepted CHP join. */
export function joinedRows(sidecar: DshSidecar, accepted: AcceptedCatalogue): DshRow[] {
	const acceptedById = new Map(accepted.capabilities.map((c) => [c.id, c]));
	const out: DshRow[] = [];
	for (const row of [...sidecar.rows, ...(sidecar.newCandidates ?? [])]) {
		const chp = acceptedById.get(row.id);
		out.push(chp ? { ...row, domain: chp.domain } : row);
	}
	return out;
}

export function renderCsv(rows: readonly DshRow[]): string {
	const lines = rows.map((row) =>
		[
			row.id,
			row.id_origin,
			row.domain,
			row.dsh.availability,
			row.dsh.evidence ?? "",
			row.dsh.anchors.length,
			(row.dsh.mountedPluginNames ?? []).join(" "),
			row.clinemm?.availability ?? "",
			row.opencode?.availability ?? "",
			row.comparison,
			row.intent,
			(row as DshRow & { dhp02_queue?: { cohort?: string } }).dhp02_queue?.cohort ?? "",
		]
			.map(csvCell)
			.join(","),
	);
	return [CSV_COLUMNS.join(","), ...lines].join("\n") + "\n";
}

export function renderMarkdown(rows: readonly DshRow[], sidecar: DshSidecar): string {
	const lines: string[] = [];
	lines.push("# DHP DSH inventory view (generated)");
	lines.push("");
	lines.push("**GENERATED — do not edit.** Canonical data:");
	lines.push("`factory/inventories/harness-parity/dsh/capabilities.dsh.json`; this file is a projection.");
	lines.push("");
	lines.push("**NOT a parity or availability assertion.** Every row is `UNQUALIFIED` / `UNREVIEWED`.");
	lines.push("`UNKNOWN` means comparison-pending, never absence; `REACHABLE_GATED` means a mapped");
	lines.push("first-party package is named by a shipped profile bundle patch and its declared gating");
	lines.push("was NOT evaluated at runtime.");
	lines.push("");
	lines.push(`Pinned DSH snapshot: \`${sidecar.snapshot_key}\` (PREVIEW_PINNED).`);
	lines.push("");
	lines.push("| ID | Origin | Domain | DSH availability / evidence | DSH anchors | ClineMM slot | OpenCode slot | Comparison | Intent |");
	lines.push("|---|---|---|---|---|---|---|---|---|");
	for (const row of rows) {
		lines.push(
			`| \`${row.id}\` | ${row.id_origin} | ${mdCell(row.domain)} | ${row.dsh.availability} / ${row.dsh.evidence ?? "—"} | ${row.dsh.anchors.length} | ${row.clinemm?.availability ?? "—"} | ${row.opencode?.availability ?? "PENDING"} | ${row.comparison} | ${row.intent} |`,
		);
	}
	lines.push("");
	return lines.join("\n") + "\n";
}

function main(): number {
	const sidecar = JSON.parse(
		readFileSync(join(process.cwd(), "factory/inventories/harness-parity/dsh/capabilities.dsh.json"), "utf8"),
	) as DshSidecar;
	const accepted = JSON.parse(
		readFileSync(join(process.cwd(), "factory/inventories/harness-parity/capabilities.json"), "utf8"),
	) as AcceptedCatalogue;
	const rows = joinedRows(sidecar, accepted);
	mkdirSync(join(process.cwd(), DSH_PROJECTION_DIR), { recursive: true });
	writeFileSync(join(process.cwd(), DSH_PROJECTION_MD), renderMarkdown(rows, sidecar), "utf8");
	writeFileSync(join(process.cwd(), DSH_PROJECTION_CSV), renderCsv(rows), "utf8");
	process.stdout.write(
		JSON.stringify({ md: DSH_PROJECTION_MD, csv: DSH_PROJECTION_CSV, rows: rows.length }, null, 1) + "\n",
	);
	return 0;
}

if (import.meta.main) {
	process.exit(main());
}
