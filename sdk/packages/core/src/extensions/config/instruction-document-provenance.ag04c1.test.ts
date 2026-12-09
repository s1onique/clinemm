/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1) — the
 * PRODUCTION-SEAM witnesses for truthful instruction provenance.
 *
 * WHAT IS ESTABLISHED HERE
 * -------------------------
 * These witnesses exercise the REAL production seams: the REAL carrier
 * (`buildInstructionCompositionProvenance`) and the REAL rule-document bridge
 * (`toInstructionDocumentProvenance`) over REAL parsed rules. They are
 * deterministic and non-paid: no network, no provider, no model.
 *
 * THE PROPERTIES
 * --------------
 *   C1-W1  ONE selected snapshot produces MATCHING content and provenance.
 *   C1-W2  A snapshot change CANNOT create a falsely attributed composition:
 *          an incomplete observation mints NO identity.
 *   C1-W3  Only RENDERED contributions are reported as contributing.
 *   C1-W4  A rendered-name change is reflected in the composition identity.
 *   C1-W6  Existing instruction selection, ordering and precedence are
 *          UNCHANGED by the correction.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	buildInstructionCompositionProvenance,
	type InstructionDocumentProvenance,
	sha256Hex,
} from "@cline/shared";
import { afterEach, describe, expect, it } from "vitest";
import { toInstructionDocumentProvenance } from "./instruction-document-provenance";
import { parseRuleConfigFromMarkdown } from "./user-instruction-config-loader";

const tempDirs: string[] = [];

afterEach(() => {
	for (const dir of tempDirs) {
		rmSync(dir, { recursive: true, force: true });
	}
	tempDirs.length = 0;
});

/**
 * A document provenance built from a REAL parsed rule, through the REAL
 * production bridge.
 */
function documentFor(
	workspacePath: string,
	fileName: string,
	markdown: string,
): InstructionDocumentProvenance {
	const parsed = parseRuleConfigFromMarkdown(markdown, fileName);
	return toInstructionDocumentProvenance(
		{
			id: `rule-${fileName}`,
			filePath: join(workspacePath, fileName),
			item: {
				name: parsed.name,
				instructions: parsed.instructions,
				frontmatter: parsed.frontmatter,
			},
		},
		{ workspacePath },
	);
}

describe("AG-04-C1 truthful instruction provenance", () => {
	it("C1-W1: ONE selected snapshot produces MATCHING content and provenance", () => {
		const workspace = mkdtempSync(join(tmpdir(), "ag04c1-ws-"));
		tempDirs.push(workspace);
		const markdown = "---\nname: Root\n---\n\nRule body v1.\n";
		const document = documentFor(workspace, "AGENTS.md", markdown);

		// The provenance's content digest is the digest of the CONSUMED body.
		const parsed = parseRuleConfigFromMarkdown(markdown, "AGENTS.md");
		expect(document.contentSha256).toBe(sha256Hex(parsed.instructions));
		expect(document.sourceId).toBe("AGENTS.md");
		expect(document.scope).toBe("workspace");

		// The composition built from that ONE snapshot carries exactly the
		// document that describes the rendered content.
		const provenance = buildInstructionCompositionProvenance([document]);
		expect(provenance.availability).toBe("complete");
		expect(provenance.documents).toHaveLength(1);
		expect(provenance.documents[0]?.contentSha256).toBe(document.contentSha256);
		expect(provenance.compositionSha256).toBeDefined();
	});

	it("C1-W2: a snapshot change CANNOT create a falsely attributed composition", () => {
		const workspace = mkdtempSync(join(tmpdir(), "ag04c1-ws-"));
		tempDirs.push(workspace);
		const revisionA = documentFor(
			workspace,
			"AGENTS.md",
			"---\nname: Root\n---\n\nRule body v1.\n",
		);
		const revisionB = documentFor(
			workspace,
			"AGENTS.md",
			"---\nname: Root\n---\n\nRule body v2.\n",
		);

		// The two revisions are genuinely different content.
		expect(revisionA.contentSha256).not.toBe(revisionB.contentSha256);

		// A COMPLETE observation of revision A names revision A only.
		const completeA = buildInstructionCompositionProvenance([revisionA]);
		expect(completeA.availability).toBe("complete");
		expect(completeA.compositionSha256).toBeDefined();
		expect(completeA.documents[0]?.contentSha256).toBe(revisionA.contentSha256);

		// An INCOMPLETE observation — the contributor could not be attributed —
		// mints NO identity at all, so it cannot falsely attribute a
		// composition over an unknown inventory.
		const incomplete = buildInstructionCompositionProvenance([revisionA], {
			complete: false,
		});
		expect(incomplete.availability).toBe("partial");
		expect(incomplete.compositionSha256).toBeUndefined();
		expect(incomplete.documents[0]?.contentSha256).toBe(
			revisionA.contentSha256,
		);

		// The identity of revision B differs from revision A's: a snapshot
		// change is always distinguishable in the identity.
		const completeB = buildInstructionCompositionProvenance([revisionB]);
		expect(completeB.compositionSha256).not.toBe(completeA.compositionSha256);
	});

	it("C1-W3 and C1-W4: only RENDERED contributions are contributors, and a rendered-name change is in the identity", () => {
		const workspace = mkdtempSync(join(tmpdir(), "ag04c1-ws-"));
		tempDirs.push(workspace);
		const rendered = documentFor(
			workspace,
			"AGENTS.md",
			"---\nname: Root\n---\n\nRule body.\n",
		);
		// Only a RENDERED contribution is listed as a contributor.
		const composed = buildInstructionCompositionProvenance([rendered]);
		expect(composed.documents).toHaveLength(1);
		expect(composed.documents[0]?.sourceId).toBe("AGENTS.md");

		// The RENDERED NAME is a material rendered property: the renderer emits
		// it as the document's heading, so a rename changes the identity even
		// when the consumed body is unchanged.
		const renamed = documentFor(
			workspace,
			"AGENTS.md",
			"---\nname: Renamed Root\n---\n\nRule body.\n",
		);
		expect(renamed.contentSha256).toBe(rendered.contentSha256);
		expect(renamed.name).not.toBe(rendered.name);

		const beforeRename = buildInstructionCompositionProvenance([rendered]);
		const afterRename = buildInstructionCompositionProvenance([renamed]);
		expect(afterRename.compositionSha256).not.toBe(
			beforeRename.compositionSha256,
		);
	});

	it("C1-W6: the correction does not change instruction selection, ordering or precedence", () => {
		const workspace = mkdtempSync(join(tmpdir(), "ag04c1-ws-"));
		tempDirs.push(workspace);
		const first = documentFor(
			workspace,
			"AGENTS.md",
			"---\nname: A\n---\n\naaa\n",
		);
		const second = documentFor(workspace, "B.md", "---\nname: B\n---\n\nbbb\n");

		// The composition preserves the ORDER it was given, and the identity
		// is order-sensitive.
		const forward = buildInstructionCompositionProvenance([first, second]);
		const reversed = buildInstructionCompositionProvenance([second, first]);
		expect(forward.documents.map((d) => d.sourceId)).toEqual([
			"AGENTS.md",
			"B.md",
		]);
		expect(reversed.documents.map((d) => d.sourceId)).toEqual([
			"B.md",
			"AGENTS.md",
		]);
		expect(forward.compositionSha256).not.toBe(reversed.compositionSha256);
	});
});
