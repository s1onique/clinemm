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
import type { CapabilityRecord, CatalogueDocument } from "./validate";

export const PROJECTION_DIR = "docs/upstream-parity";
export const PROJECTION_MD = `${PROJECTION_DIR}/chp-capability-matrix.md`;
export const PROJECTION_CSV = `${PROJECTION_DIR}/chp-capability-matrix.csv`;
export const PROJECTION_SUMMARY = `${PROJECTION_DIR}/chp-decision-summary.md`;
export const PROJECTION_CARDS = `${PROJECTION_DIR}/chp-claim-cards.md`;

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

/** Decision-facing summary: comparison classes, intent classes, no parity score. */
export function renderDecisionSummary(catalogue: CatalogueDocument): string {
	const caps: readonly CapabilityRecord[] = catalogue.capabilities;
	const by = (pred: (c: CapabilityRecord) => boolean): string[] =>
		caps.filter(pred).map((c) => `\`${c.id}\` (${c.comparison}, ${c.intent})`);
	const lines: string[] = [];
	lines.push("# CHP decision-facing summary (generated)");
	lines.push("");
	lines.push("**GENERATED — do not edit.** Derived mechanically from");
	lines.push("`factory/inventories/harness-parity/capabilities.json`.");
	lines.push("");
	lines.push("This is NOT a numeric parity score: no finite denominator of all possible");
	lines.push("capabilities is declared, so no parity percentage is reported. Feature count is");
	lines.push("not product value, and static structural comparison is not an economic");
	lines.push("speed/cost claim (assigned to CHP-03).");
	lines.push("");
	const section = (title: string, ids: string[]): void => {
		lines.push(`## ${title} (${ids.length})`);
		lines.push("");
		lines.push(ids.length === 0 ? "- none" : ids.map((i) => `- ${i}`).join("\n"));
		lines.push("");
	};
	section("Equivalent features", by((c) => c.comparison === "EQUIVALENT"));
	section("ClineMM stronger/only (bounded, evidenced)", by((c) => c.comparison === "CLINEMM_STRONGER" || c.comparison === "CLINEMM_ONLY"));
	section("OpenCode stronger/only (bounded, evidenced)", by((c) => c.comparison === "OPENCODE_STRONGER" || c.comparison === "OPENCODE_ONLY"));
	section("Partial / different semantics", by((c) => c.comparison === "PARTIAL_OVERLAP" || c.comparison === "DIFFERENT_SEMANTICS"));
	section("Unresolved / not comparable", by((c) => c.comparison === "UNQUALIFIED" || c.comparison === "NOT_COMPARABLE"));
	section("Intent: adoption candidates (ADOPT/ADAPT)", by((c) => c.intent === "ADOPT" || c.intent === "ADAPT"));
	section("Intent: intentionally omitted", by((c) => c.intent === "INTENTIONALLY_OMIT"));
	section("Intent: unreviewed", by((c) => c.intent === "UNREVIEWED"));
	lines.push("## Coverage note");
	lines.push("");
	lines.push(`${caps.length} tracked candidate records. Semantic qualification is partial:`);
	lines.push("a record marked UNQUALIFIED is a documented evidence gap, not an absence claim.");
	lines.push("OpenCode dev source is tracked separately and is not a stable-comparison authority.");
	return lines.join("\n") + "\n";
}

/** One human-readable claim card per qualified comparison. */
export function renderClaimCards(catalogue: CatalogueDocument): string {
	const qualified = catalogue.capabilities.filter(
		(c) => c.comparison !== "UNQUALIFIED" && c.comparison !== "NOT_COMPARABLE",
	);
	const sideLines = (s: CapabilityRecord["harness"]["opencode"]): string =>
		s.anchors.length === 0
			? "UNMAPPED"
			: s.anchors.map((a) => `\`${a.snapshot}:${a.path}\` (${a.kind}, ${a.objectId.slice(0, 12)})`).join("; ");
	const lines: string[] = [];
	lines.push("# CHP claim cards (generated)");
	lines.push("");
	lines.push("**GENERATED — do not edit.** One card per qualified comparison in");
	lines.push("`factory/inventories/harness-parity/capabilities.json`.");
	lines.push("");
	lines.push("Evidence type is source-level (STATIC_PRODUCTION_PATH at the pinned trees).");
	lines.push("It is NOT executed-test, real-production-seam or live evidence; executable");
	lines.push("witnesses for consequential claims are CHP-03 work.");
	lines.push("");
	for (const c of qualified) {
		lines.push(`## \`${c.id}\` — ${c.label}`);
		lines.push("");
		lines.push(`- Comparison: **${c.comparison}** · Intent: **${c.intent}**`);
		lines.push(`- Operator value: ${c.contract?.observableResult ?? "N/A"}`);
		if (c.contract?.commonDimensions?.length) lines.push(`- Common contract dimensions: ${c.contract.commonDimensions.join("; ")}`);
		if (c.contract?.differingDimensions?.length) lines.push(`- Differing contract dimensions: ${c.contract.differingDimensions.join("; ")}`);
		lines.push(`- OpenCode evidence: ${c.harness.opencode.availability} / ${c.harness.opencode.evidence}`);
		lines.push(`  - OpenCode anchors: ${sideLines(c.harness.opencode)}`);
		lines.push(`- ClineMM evidence: ${c.harness.clinemm.availability} / ${c.harness.clinemm.evidence}`);
		lines.push(`  - ClineMM anchors: ${sideLines(c.harness.clinemm)}`);
		lines.push("- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.");
		lines.push("");
	}
	if (qualified.length === 0) lines.push("- no qualified comparisons yet");
	return lines.join("\n") + "\n";
}

function main(): number {
	const catalogue = JSON.parse(
		readFileSync(join(process.cwd(), "factory/inventories/harness-parity/capabilities.json"), "utf8"),
	) as CatalogueDocument;
	mkdirSync(join(process.cwd(), PROJECTION_DIR), { recursive: true });
	writeFileSync(join(process.cwd(), PROJECTION_MD), renderMarkdown(catalogue), "utf8");
	writeFileSync(join(process.cwd(), PROJECTION_CSV), renderCsv(catalogue), "utf8");
	writeFileSync(join(process.cwd(), PROJECTION_SUMMARY), renderDecisionSummary(catalogue), "utf8");
	writeFileSync(join(process.cwd(), PROJECTION_CARDS), renderClaimCards(catalogue), "utf8");
	process.stdout.write(
		JSON.stringify(
			{
				md: PROJECTION_MD,
				csv: PROJECTION_CSV,
				summary: PROJECTION_SUMMARY,
				cards: PROJECTION_CARDS,
				capabilities: catalogue.capabilities.length,
			},
			null,
			1,
		) + "\n",
	);
	return 0;
}

if (import.meta.main) {
	process.exit(main());
}
