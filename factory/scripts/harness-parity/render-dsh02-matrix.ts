#!/usr/bin/env bun
/**
 * ACT-CLINEMM-DHP-02 — deterministic ClineMM <-> DSH semantic comparison
 * projection.
 *
 * Renders the canonical comparison epoch into:
 *   docs/upstream-parity/dhp-dsh-semantic.md
 *   docs/upstream-parity/dhp-dsh-semantic.csv
 *
 * GENERATED, no independent authority, never hand-edited. Identical input bytes
 * produce identical output bytes. The projection is deliberately SEPARATE from
 * the DHP-01 discovery view (`dhp-dsh-inventory.*`), which stays unchanged.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SemanticRow, SemanticSidecar } from "./validate-dsh02";

export const DSH02_PROJECTION_DIR = "docs/upstream-parity";
export const DSH02_PROJECTION_MD = `${DSH02_PROJECTION_DIR}/dhp-dsh-semantic.md`;
export const DSH02_PROJECTION_CSV = `${DSH02_PROJECTION_DIR}/dhp-dsh-semantic.csv`;

export const DSH02_CSV_COLUMNS = [
	"id",
	"cohort",
	"dsh_led",
	"label",
	"dsh_availability",
	"dsh_evidence",
	"dsh_profile",
	"clinemm_availability",
	"clinemm_evidence",
	"clinemm_profile",
	"comparison",
	"comparison_scope",
	"review_status",
	"differentiator",
	"intent",
] as const;

const csvCell = (value: unknown): string => `"${String(value ?? "").replaceAll('"', '""')}"`;
const mdCell = (value: unknown): string => String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");

/** One joined view row: the canonical record in canonical order. */
export function semanticRows(sidecar: SemanticSidecar): SemanticRow[] {
	return [...sidecar.rows, ...(sidecar.additions ?? [])];
}

export function renderCsv(rows: readonly SemanticRow[]): string {
	const lines = rows.map((row) =>
		[
			row.id,
			row.cohort,
			row.dsh_led ? "dsH_LED" : "INHERITED_CHP",
			row.label,
			row.dsh.availability,
			row.dsh.evidence ?? "",
			row.dsh.profile ?? "",
			row.clinemm.availability,
			row.clinemm.evidence ?? "",
			row.clinemm.profile ?? "",
			row.comparison,
			row.comparisonScope ?? "",
			row.review.status,
			row.differentiator ?? "",
			row.intent,
		]
			.map(csvCell)
			.join(","),
	);
	return [DSH02_CSV_COLUMNS.join(","), ...lines].join("\n") + "\n";
}

export function renderMarkdown(
	sidecar: SemanticSidecar,
	rows: readonly SemanticRow[],
	canonicalPath = "factory/inventories/harness-parity/dsh/semantic.dsh02.json",
): string {
	const epoch = sidecar.epoch;
	const lines: string[] = [];
	lines.push("# DHP ClineMM <-> DSH semantic comparison view (generated)");
	lines.push("");
	lines.push("**GENERATED — do not edit.** Canonical data:");
	lines.push(`\`${canonicalPath}\`; this file is a projection.`);
	lines.push("");
	lines.push(`Comparison epoch: \`${epoch.epochId}\`.`);
	lines.push("");
	lines.push(`- DSH subject: \`${epoch.dsh.commit}\` / tree \`${epoch.dsh.tree}\` (${epoch.dsh.pinKind}, manifest ${epoch.dsh.manifestVersion}).`);
	lines.push(`- ClineMM subject: \`${epoch.clinemm.commit}\` / tree \`${epoch.clinemm.tree}\` (${epoch.clinemm.repository}@${epoch.clinemm.ref}).`);
	lines.push(`- Frozen DHP-01 inventory: \`${epoch.dshInventory.path}\` sha256 \`${epoch.dshInventory.sha256}\`.`);
	lines.push(`- Accepted CHP catalogue: \`${epoch.chpCatalogue.path}\` sha256 \`${epoch.chpCatalogue.sha256}\`.`);
	lines.push("");
	lines.push("**STATIC COMPARISON ONLY.** Every claim is source-qualified by reading a pinned");
	lines.push("committed tree; nothing here is live, executed, installed or adopted. `UNKNOWN`");
	lines.push("means comparison-pending and is never an absence. `PENDING` rows are unresolved,");
	lines.push("not reviewed. Adoption intent is `UNREVIEWED` for every row.");
	lines.push("");
	const reviewed = rows.filter((r) => r.review.status === "STATIC_REVIEWED").length;
	const unresolved = rows.filter((r) => r.review.status === "REVIEWED_UNRESOLVED").length;
	const pending = rows.filter((r) => r.review.status === "PENDING").length;
	lines.push(`Rows: ${rows.length} (STATIC_REVIEWED ${reviewed}, REVIEWED_UNRESOLVED ${unresolved}, PENDING ${pending}).`);
	lines.push("");
	lines.push("| ID | Cohort | DSH availability / evidence | ClineMM availability / evidence | Comparison | Review | Differentiator |");
	lines.push("|---|---|---|---|---|---|---|");
	for (const row of rows) {
		lines.push(
			`| \`${row.id}\` | ${row.cohort} | ${row.dsh.availability} / ${row.dsh.evidence ?? "—"} | ${row.clinemm.availability} / ${row.clinemm.evidence ?? "—"} | ${row.comparison} | ${row.review.status} | ${mdCell(row.differentiator ?? "—")} |`,
		);
	}
	lines.push("");
	return lines.join("\n") + "\n";
}

/**
 * Optional additive path parameters (defaults unchanged): `--sidecar <path>`
 * selects a successor canonical snapshot and `--md <path>` / `--csv <path>`
 * select a distinct successor projection path. Render semantics are unchanged.
 */
function argValue(flag: string, fallback: string): string {
	const index = process.argv.indexOf(flag);
	return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1]! : fallback;
}

function main(): number {
	const root = process.cwd();
	const sidecarPath = argValue("--sidecar", "factory/inventories/harness-parity/dsh/semantic.dsh02.json");
	const mdPath = argValue("--md", DSH02_PROJECTION_MD);
	const csvPath = argValue("--csv", DSH02_PROJECTION_CSV);
	const sidecar = JSON.parse(readFileSync(join(root, sidecarPath), "utf8")) as SemanticSidecar;
	const rows = semanticRows(sidecar);
	mkdirSync(join(root, DSH02_PROJECTION_DIR), { recursive: true });
	writeFileSync(join(root, mdPath), renderMarkdown(sidecar, rows, sidecarPath), "utf8");
	writeFileSync(join(root, csvPath), renderCsv(rows), "utf8");
	process.stdout.write(JSON.stringify({ md: mdPath, csv: csvPath, rows: rows.length }, null, 1) + "\n");
	return 0;
}

if (import.meta.main) {
	process.exit(main());
}
