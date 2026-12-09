/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04) — the OFFLINE section evaluation.
 *
 * QUESTION
 * --------
 * Can the captured document identity + content revision support OFFLINE
 * reconstruction of the relevant AGENTS.md content, and can the pre-AG-03 and
 * post-AG-03 revisions of the root AGENTS.md be distinguished from that
 * identity alone?
 *
 * WHAT THIS IS (AND IS NOT)
 * -------------------------
 * This is an OFFLINE witness. It runs the REAL production rule parser
 * (`parseRuleConfigFromMarkdown`) and the REAL production digest primitive
 * (`sha256Hex` over the parsed instruction body) against the REAL historical
 * revisions of the root AGENTS.md, recovered from Git objects.
 *
 * It adds NO section parsing to the runtime and builds NO instruction
 * registry. The section comparison below is done HERE, in the test, with
 * ordinary text handling — the runtime is untouched.
 *
 * THE HONESTY RULE THIS WITNESS ENFORCES
 * ---------------------------------------
 * A document HASH alone does NOT establish historical content recoverability.
 * A hash proves that two contents DIFFER; it does not recover either of them.
 * So this witness asserts BOTH:
 *
 *   (a) the pre-AG-03 and post-AG-03 revisions are DISTINGUISHABLE from the
 *       captured identity + content revision, and
 *   (b) the exact historical CONTENT is independently RECOVERABLE — because
 *       the revision is present in Git history, which the offline tooling can
 *       read.
 *
 * If the matching content cannot be recovered, the witness records
 * CONTENT_UNAVAILABLE rather than pretending the hash proves recoverability.
 * The `recoverable` flag below is COMPUTED, not asserted by hand.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "@cline/shared";
import { parseRuleConfigFromMarkdown } from "./user-instruction-config-loader";
import { toInstructionDocumentProvenance } from "./instruction-document-provenance";

/** The repository root, located from this file's own location. */
function findRepositoryRoot(): string {
	let current = dirname(fileURLToPath(import.meta.url));
	for (;;) {
		if (
			existsSync(join(current, ".leamas", "ledger")) &&
			existsSync(join(current, ".factory"))
		) {
			return current;
		}
		const parent = dirname(current);
		if (parent === current) {
			throw new Error("Could not locate the repository root.");
		}
		current = parent;
	}
}

const REPO_ROOT = findRepositoryRoot();

/** The AG-03 commit that changed the root AGENTS.md. */
const AG03_COMMIT = "0de467b81f0c53717d8207247f6d3605f5600064";

/**
 * Recover a file's content at a given revision from Git objects.
 *
 * Returns `undefined` when the content cannot be recovered — the witness
 * then records CONTENT_UNAVAILABLE rather than a fabricated claim.
 */
function recoverContentAtRevision(
	revision: string,
	path: string,
): string | undefined {
	try {
		return execFileSync("git", ["show", `${revision}:${path}`], {
			cwd: REPO_ROOT,
			encoding: "utf8",
			maxBuffer: 16 * 1024 * 1024,
		});
	} catch {
		return undefined;
	}
}

/**
 * The offline section of a numbered contract item.
 *
 * The item body is the text from the item's own marker up to the next
 * numbered item marker. This is OFFLINE text handling in the witness — the
 * runtime performs no section parsing.
 */
function extractNumberedSection(
	content: string,
	itemNumber: number,
): string | undefined {
	const marker = new RegExp(`^${itemNumber}\\. `, "m");
	const start = content.search(marker);
	if (start === -1) {
		return undefined;
	}
	const rest = content.slice(start);
	// The section ENDS at the NEXT numbered item. The search must start
	// AFTER the current item's own marker, otherwise the marker itself
	// matches and the section would be empty.
	const afterMarker = rest.slice(marker.source.length);
	const next = afterMarker.search(/^\d+\. /m);
	const body = next === -1 ? rest : rest.slice(0, marker.source.length + next);
	return body.trim();
}

/**
 * The offline verdict for one historical revision.
 */
interface RevisionEvaluation {
	/** The revision's source identity, as the production seam would report it. */
	readonly sourceId: string;
	/** The scope of the source identity. */
	readonly scope: string;
	/** The content revision — the digest of the CONSUMED instruction body. */
	readonly contentSha256: string;
	/** Whether the exact historical content could be recovered offline. */
	readonly recoverable: boolean;
	/** The recovered content, when recoverable. */
	readonly content?: string;
	/** The parsed instruction body of the recovered content. */
	readonly instructions?: string;
}

/**
 * Evaluate the root AGENTS.md at a given revision, THROUGH THE PRODUCTION
 * PARSER, and record whether its content is recoverable.
 */
function evaluateRevision(revision: string): RevisionEvaluation {
	const raw = recoverContentAtRevision(revision, "AGENTS.md");
	if (raw === undefined) {
		// CONTENT_UNAVAILABLE: the content cannot be recovered, so no digest
		// can be claimed for it.
		return {
			sourceId: "AGENTS.md",
			scope: "workspace",
			contentSha256: "CONTENT_UNAVAILABLE",
			recoverable: false,
		};
	}
	const parsed = parseRuleConfigFromMarkdown(raw, "Workspace AGENTS.md");
	// The provenance primitive the production seam uses: the digest of the
	// CONSUMED instruction body.
	const provenance = toInstructionDocumentProvenance(
		{
			id: "workspace-agents-md",
			filePath: join(REPO_ROOT, "AGENTS.md"),
			item: {
				name: parsed.name,
				instructions: parsed.instructions,
				frontmatter: parsed.frontmatter,
			},
		},
		{ workspacePath: REPO_ROOT },
	);
	return {
		sourceId: provenance.sourceId,
		scope: provenance.scope,
		contentSha256: provenance.contentSha256,
		recoverable: true,
		content: raw,
		instructions: parsed.instructions,
	};
}

describe("AG-04 offline section evaluation of the root AGENTS.md", () => {
	it("distinguishes the pre-AG-03 and post-AG-03 revisions from the captured identity and content revision", () => {
		const pre = evaluateRevision(`${AG03_COMMIT}^`);
		const post = evaluateRevision(AG03_COMMIT);

		// Both revisions are independently recoverable from Git history.
		expect(pre.recoverable).toBe(true);
		expect(post.recoverable).toBe(true);

		// The same document identity: this is the SAME document at two
		// revisions, not two different documents.
		expect(pre.sourceId).toBe("AGENTS.md");
		expect(post.sourceId).toBe("AGENTS.md");
		expect(pre.scope).toBe("workspace");
		expect(post.scope).toBe("workspace");

		// The content revision DIFFERS — the two revisions are
		// distinguishable from the captured identity + content revision alone.
		expect(pre.contentSha256).not.toBe(post.contentSha256);
		expect(pre.contentSha256).toMatch(/^[0-9a-f]{64}$/);
		expect(post.contentSha256).toMatch(/^[0-9a-f]{64}$/);
	});

	it("identifies item 7 as CHANGED and the adjacent item 8 as CONSERVED", () => {
		const pre = evaluateRevision(`${AG03_COMMIT}^`);
		const post = evaluateRevision(AG03_COMMIT);
		expect(pre.instructions).toBeDefined();
		expect(post.instructions).toBeDefined();

		// Item 7 — the item AG-03 changed.
		const preItem7 = extractNumberedSection(pre.instructions ?? "", 7);
		const postItem7 = extractNumberedSection(post.instructions ?? "", 7);
		expect(preItem7).toBeDefined();
		expect(postItem7).toBeDefined();
		expect(postItem7).not.toBe(preItem7);
		// The change is an EXTENSION of the original text, not a replacement
		// of the original requirement.
		expect(postItem7?.startsWith(preItem7 ?? "")).toBe(true);

		// Item 8 — the ADJACENT item, conserved across the revision.
		const preItem8 = extractNumberedSection(pre.instructions ?? "", 8);
		const postItem8 = extractNumberedSection(post.instructions ?? "", 8);
		expect(preItem8).toBeDefined();
		expect(postItem8).toBeDefined();
		expect(postItem8).toBe(preItem8);

		// Item 9 — also conserved, confirming the change is bounded to item 7.
		expect(extractNumberedSection(post.instructions ?? "", 9)).toBe(
			extractNumberedSection(pre.instructions ?? "", 9),
		);
	});

	it("records CONTENT_UNAVAILABLE rather than fabricating a digest for an unrecoverable revision", () => {
		// A revision that does not exist: the content CANNOT be recovered, so
		// no content revision may be claimed for it.
		const unavailable = evaluateRevision("0".repeat(40));
		expect(unavailable.recoverable).toBe(false);
		expect(unavailable.contentSha256).toBe("CONTENT_UNAVAILABLE");
		expect(unavailable.content).toBeUndefined();
		expect(unavailable.instructions).toBeUndefined();
	});

	it("the digest is of the CONSUMED instruction body, not of the raw file bytes", () => {
		const revision = evaluateRevision(AG03_COMMIT);
		expect(revision.recoverable).toBe(true);
		// The consumed body is the frontmatter-stripped instruction text: it
		// begins with the document's own prose, and it carries NO frontmatter
		// block, because the parser consumed the frontmatter separately.
		expect(revision.instructions?.startsWith("This is the **Cline**")).toBe(
			true,
		);
		expect(revision.instructions).not.toContain("---\nname:");
		// The digest is over that consumed body.
		expect(revision.contentSha256).toBe(sha256Hex(revision.instructions ?? ""));
		// And it differs from a digest of the raw file, because the consumed
		// body is not the file.
		expect(revision.contentSha256).not.toBe(
			sha256Hex(revision.content ?? ""),
		);
	});
});
