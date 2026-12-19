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
 *
 * Q06 (SYNTHETIC abstract double) was RETIRED by ACT-CLINEMM-HAA-03-03 once the
 * real capability existed: its test-local predicate and its two tests are
 * removed, because the production route NOW carries an explicitly requested
 * source-revision precondition. The replacement witnesses are production-bound
 * and live in `editor.revision-precondition.haa0303.test.ts` (RP01–RP10).
 *
 * Incumbent ordinary witnesses REUSED (not duplicated here; see the evidence
 * witness-matrix for exact test names and executions):
 *   Q02  edit-efficiency-trace01.test.ts  E02 (text_not_found, conserved)
 *   Q03  edit-efficiency-trace01.test.ts  E03 (multiple_matches, conserved)
 *   Q04  editor.test.ts  "only emits the changed region ..."
 */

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
// Q06 — RETIRED (replaced by the ACTUAL production-bound guard)
// =============================================================================
//
// HAA-03-02 recorded Q06 as NOT_SUPPORTED_BY_SELECTED_ROUTE and carried a
// SYNTHETIC two-state predicate used only by this file. ACT-CLINEMM-HAA-03-03
// delivered the real capability, so the test-local predicate and its two
// tests are REMOVED here and replaced by production-bound witnesses in
// `editor.revision-precondition.haa0303.test.ts` (RP01–RP10), which drive the
// REAL `createFileReadExecutor` / `createEditorExecutor` /
// `EditFileInputSchema` / `createEditorTool` and assert the ACTUAL guarded
// outcome against disposable fixtures.
//
// The historical HAA-03-02 dossier is preserved unchanged in its Git history;
// this file keeps its still-meaningful ordinary witnesses Q01 and Q05.
