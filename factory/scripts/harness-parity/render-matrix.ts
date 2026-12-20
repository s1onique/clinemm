#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-01 — generated matrix projection.
 *
 * Renders the canonical catalogue into:
 *   docs/upstream-parity/chp-capability-matrix.md
 *   docs/upstream-parity/chp-capability-matrix.csv
 *
 * The projection is GENERATED. Human-authored claims live in the catalogue; the
 * generated files carry no independent authority and must never be hand-edited.
 * Deterministic: identical input bytes produce identical output bytes.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CatalogueDocument } from "./validate";

export const PROJECTION_DIR = "docs/upstream-parity";
export const PROJECTION_MD = `${PROJECTION_DIR}/chp-capability-matrix.md`;
export const PROJECTION_CSV = `${PROJECTION_DIR}/chp-capability-matrix.csv`;

const CSV_COLUMNS = [
	"id",
	"domain",
	"label",
	"origin",
	"comparison",
	"intent",
	"opencode_availability",
	"opencode_evidence",
	"opencode_anchor_count",
	"clinemm_availability",
	"clinemm_evidence",
	"clinemm_anchor_count",
	"contract_normalized",
	"gate",
	"disposition",
] as const;

const csvCell = (value: unknown): string => `"${String(value ?? "").replaceAll('"', '""')}"`;
const mdCell = (value: unknown): string =>
	String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");

function anchorLabel(anchor: { snapshot: string; path: string; objectType: string; objectId: string; kind: string }): string {
	const short = anchor.objectId.slice(0, 12);
	return `${anchor.snapshot}:${anchor.path} (${anchor.objectType} ${short}, ${anchor.kind})`;
}

/** Render the CSV body. */
export function renderCsv(catalogue: CatalogueDocument): string {
	const rows = catalogue.capabilities.map((cap) =>
		[
			cap.id,
			cap.domain,
			cap.label,
			cap.origin,
			cap.comparison,
			cap.intent,
			cap.harness.opencode.availability,
			cap.harness.opencode.evidence,
			cap.harness.opencode.anchors.length,
			cap.harness.clinemm.availability,
			cap.harness.clinemm.evidence,
			cap.harness.clinemm.anchors.length,
			cap.contract === null ? "NO" : "YES",
			cap.gate === null ? "" : `${cap.gate.flag}=${cap.gate.defaultAtPin}`,
			cap.disposition,
		]
			.map(csvCell)
			.join(","),
	);
	return [CSV_COLUMNS.join(","), ...rows].join("\n") + "\n";
}

/** Render the Markdown projection. */
export function renderMarkdown(catalogue: CatalogueDocument): string {
	const lines: string[] = [];
	lines.push("# CHP capability matrix (generated)");
	lines.push("");
	lines.push("**GENERATED — do not edit.** Human-authored claims live in");
	lines.push("`factory/inventories/harness-parity/capabilities.json`; this file is a projection.");
	lines.push("");
	lines.push("**NOT a parity, equivalence or availability assertion.** `comparison = UNQUALIFIED`");
	lines.push("means exactly that: the contract has not been normalized and neither side has");
	lines.push("two-sided qualified evidence. An absent anchor means UNMAPPED, never ABSENT.");
	lines.push("");
	lines.push("## Pinned identities");
	lines.push("");
	lines.push("| Repository | Ref | Commit | Tree |");
	lines.push("|---|---|---|---|");
	for (const [repo, id] of Object.entries(catalogue.repositories).sort()) {
		lines.push(`| ${repo} | ${mdCell(id.ref ?? "")} | \`${id.commit}\` | \`${id.tree}\` |`);
	}
	lines.push("");
	lines.push("## Candidates");
	lines.push("");
	lines.push(
		"| ID | Domain | Capability | OpenCode availability / evidence | ClineMM availability / evidence | Comparison | Intent |",
	);
	lines.push("|---|---|---|---|---|---|---|");
	for (const cap of catalogue.capabilities) {
		const side = (s: typeof cap.harness.clinemm) =>
			`${s.availability} / ${s.evidence} (${s.anchors.length} anchor${s.anchors.length === 1 ? "" : "s"})`;
		lines.push(
			`| \`${cap.id}\` | ${mdCell(cap.domain)} | ${mdCell(cap.label)} | ${mdCell(side(cap.harness.opencode))} | ${mdCell(side(cap.harness.clinemm))} | ${cap.comparison} | ${cap.intent} |`,
		);
	}
	lines.push("");
	lines.push("## Anchor index");
	lines.push("");
	for (const cap of catalogue.capabilities) {
		lines.push(`### \`${cap.id}\``);
		lines.push("");
		const o = cap.harness.opencode.anchors;
		const c = cap.harness.clinemm.anchors;
		lines.push(`- OpenCode: ${o.length === 0 ? "UNMAPPED" : o.map(anchorLabel).join("; ")}`);
		lines.push(`- ClineMM: ${c.length === 0 ? "UNMAPPED" : c.map(anchorLabel).join("; ")}`);
		lines.push(`- Contract normalized: ${cap.contract === null ? "NO" : "YES"}`);
		lines.push(`- Disposition: ${cap.disposition}`);
		if (cap.aliases.length > 0) {
			lines.push(`- Aliases: ${cap.aliases.map((a) => `${a.id} (${a.relation})`).join(", ")}`);
		}
		lines.push("");
	}
	return lines.join("\n") + "\n";
}

function main(): number {
	const catalogue = JSON.parse(
		readFileSync(join(process.cwd(), "factory/inventories/harness-parity/capabilities.json"), "utf8"),
	) as CatalogueDocument;
	mkdirSync(join(process.cwd(), PROJECTION_DIR), { recursive: true });
	writeFileSync(join(process.cwd(), PROJECTION_MD), renderMarkdown(catalogue), "utf8");
	writeFileSync(join(process.cwd(), PROJECTION_CSV), renderCsv(catalogue), "utf8");
	process.stdout.write(
		JSON.stringify(
			{ md: PROJECTION_MD, csv: PROJECTION_CSV, capabilities: catalogue.capabilities.length },
			null,
			1,
		) + "\n",
	);
	return 0;
}

if (import.meta.main) {
	process.exit(main());
}
