/**
 * ACT-CLINEMM-HAA-03-02 — Editor Revision Integrity: Bounded Qualification
 *
 * ACT-owned defensive qualification controls for the selected ordinary editor
 * executor (`createEditorExecutor`). Every assertion is derived from the
 * independently observable content of a disposable `mkdtemp` fixture, never
 * from a constant manufactured by a mock under test.
 *
 * NEW ordinary controls authored here:
 *   Q01  ordinary replacement, uniquely matching preimage, content conserved
 *   Q05  EOL/encoding conservation assessed on the actual BYTES (not string eq)
 *   Q06  abstract revision-invariant contract double — SYNTHETIC ONLY
 *
 * Incumbent ordinary witnesses REUSED (not duplicated here; see the evidence
 * witness-matrix for exact test names and executions):
 *   Q02  edit-efficiency-trace01.test.ts  E02 (text_not_found, conserved)
 *   Q03  edit-efficiency-trace01.test.ts  E03 (multiple_matches, conserved)
 *   Q04  editor.test.ts  "only emits the changed region ..."
 *
 * NO production revision precondition exists on this route: EditFileInputSchema
 * carries {path, old_text, new_text, insert_line} and createEditorExecutor /
 * replaceInFile accept no revision (they re-read the file themselves). The Q06
 * double is an isolated classification of the DESIRED contract — not a
 * reproduction of a production defect and not evidence that the editor binds a
 * source revision.
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createEditorExecutor } from "./editor";

const context = {
	agentId: "agent-1",
	conversationId: "conv-1",
	iteration: 1,
};

async function withTempFile(
	content: string,
	run: (filePath: string, dir: string) => Promise<void>,
): Promise<void> {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), "haa0302-editor-"));
	const filePath = path.join(dir, "fixture.txt");
	await fs.writeFile(filePath, content, "utf-8");
	try {
		await run(filePath, dir);
	} finally {
		await fs.rm(dir, { recursive: true, force: true });
	}
}

describe("ACT-CLINEMM-HAA-03-02 Q01 — ordinary replacement with unique preimage", () => {
	it("replaces exactly the submitted preimage and conserves unaffected content", async () => {
		await withTempFile("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const editor = createEditorExecutor();
			const result = await editor(
				{ path: filePath, old_text: "beta", new_text: "BETA" },
				dir,
				context,
			);

			// The ordinary successful result is the executor's own diff.
			expect(result).toBe(
				`Edited ${filePath}\n\`\`\`diff\n-2: beta\n+2: BETA\n\`\`\``,
			);

			// Assessed on the actual fixture content read back from disk.
			const after = await fs.readFile(filePath, "utf-8");
			expect(after).toBe("alpha\nBETA\ngamma\n");
			// Unaffected content is conserved (the leading and trailing lines).
			expect(after.startsWith("alpha\n")).toBe(true);
			expect(after.endsWith("\ngamma\n")).toBe(true);
		});
	});
});

describe("ACT-CLINEMM-HAA-03-02 Q05 — EOL/encoding conservation under the declared policy", () => {
	it("normalizes submitted LF-only old/new text to the file EOL and preserves bytes", async () => {
		// Declared normalization policy of the selected writer:
		//   encoding = "utf-8" (createEditorExecutor default);
		//   detectLineEnding(content) = "\r\n" iff the content contains "\r\n";
		//   submitted old_text/new_text are normalized to the detected EOL
		//   before occurrence counting and replacement.
		await withTempFile("a\r\nb\r\nc\r\nd\r\n", async (filePath, dir) => {
			const editor = createEditorExecutor();
			await editor(
				{ path: filePath, old_text: "b\nc", new_text: "B\nC\nX" },
				dir,
				context,
			);

			// BYTE-level assessment (not string equality): the resulting bytes
			// must equal the utf-8 encoding of the expected CRLF text.
			const expectedBytes = Buffer.from("a\r\nB\r\nC\r\nX\r\nd\r\n", "utf-8");
			const actualBytes = await fs.readFile(filePath);
			expect(actualBytes.equals(expectedBytes)).toBe(true);
			expect(actualBytes.byteLength).toBe(expectedBytes.byteLength);
		});
	});
});

// =============================================================================
// Q06 — abstract revision-invariant contract control (SYNTHETIC TEST DOUBLE)
// =============================================================================
//
// Recorded as NOT_SUPPORTED_BY_SELECTED_ROUTE: the production route exposes no
// first-class revision precondition. The control below CLASSIFIES the desired
// contract using explicitly supplied revision states.
//
// SYNTHETIC ONLY: a pure two-state predicate used ONLY by this test. It is NOT
// wired into production, NOT a reproduction of a current editor defect, and NOT
// evidence that the editor implements revision binding.

type RevisionAdmission =
	| { readonly admitted: true }
	| { readonly admitted: false; readonly disposition: "refuse_or_readmit" };

/**
 * The desired revision-invariant contract as an isolated predicate: a matching
 * observed/current revision is eligible (incumbent authorization unchanged); a
 * mismatching revision is refused / marked for fresh resolution (re-admission)
 * and is never admitted as a success.
 */
function evaluateRevisionPrecondition(input: {
	observedRevision: string;
	currentRevision: string;
}): RevisionAdmission {
	return input.observedRevision === input.currentRevision
		? { admitted: true }
		: { admitted: false, disposition: "refuse_or_readmit" };
}

/**
 * An opaque content revision (SHA-256), the same digest shape the production
 * mutation-fact channel reports for `contentVersionPre` / `contentVersionPost`.
 * Derived from the actual fixture content, never a manufactured constant.
 */
function revisionOf(content: string): string {
	return createHash("sha256").update(content, "utf-8").digest("hex");
}

describe("ACT-CLINEMM-HAA-03-02 Q06 — abstract revision-invariant contract (SYNTHETIC)", () => {
	it("admits a matching observed/current revision state", async () => {
		const observedContent = "alpha\nbeta\ngamma\n";
		await withTempFile(observedContent, async (filePath) => {
			const currentContent = await fs.readFile(filePath, "utf-8");
			const decision = evaluateRevisionPrecondition({
				observedRevision: revisionOf(observedContent),
				currentRevision: revisionOf(currentContent),
			});
			expect(decision).toEqual({ admitted: true });
		});
	});

	it("refuses a mismatching (stale) revision state and claims no success", async () => {
		const observedContent = "alpha\nbeta\ngamma\n";
		await withTempFile(observedContent, async (filePath) => {
			// Simulate a source change after the observation: the file now holds
			// different content than what was observed.
			await fs.writeFile(filePath, "alpha\nBETA\ngamma\n", "utf-8");
			const currentContent = await fs.readFile(filePath, "utf-8");

			const observedRevision = revisionOf(observedContent);
			const currentRevision = revisionOf(currentContent);
			expect(observedRevision).not.toBe(currentRevision);

			const decision = evaluateRevisionPrecondition({
				observedRevision,
				currentRevision,
			});
			expect(decision).toEqual({
				admitted: false,
				disposition: "refuse_or_readmit",
			});
			expect(decision.admitted).toBe(false);
		});
	});
});
