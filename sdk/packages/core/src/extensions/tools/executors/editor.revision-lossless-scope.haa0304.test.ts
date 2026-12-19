/**
 * ACT-CLINEMM-HAA-03-04 — F1 lossless encoding scope + F3 refusal conservation.
 *
 * PRODUCTION-BOUND controls for the DECLARED LOSSLESS TEXT-ENCODING POLICY of
 * the revision-qualified route. Every witness drives the REAL production
 * modules on disposable `mkdtemp` fixtures:
 *
 *   - `createFileReadExecutor`  (the producer: assertion minted only from a
 *                                complete observation with a lossless decoding)
 *   - `createEditorExecutor`    (the guard: independent lossless-source check,
 *                                typed refusal before any planning or write)
 *   - `classifyEditFailure`     (the incumbent typed classification)
 *
 * The controls are ordinary fixture inputs: valid UTF-8 (including multibyte
 * and a legitimate literal U+FFFD), BOM/CRLF policy, and bytes with no
 * lossless UTF-8 interpretation. No unguarded lossy scenario is reproduced and
 * no test-only production interface is introduced.
 */

import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { EditFileInputSchema } from "../schemas";
import type { ToolSourceRevisionFact } from "../types";
import { classifyEditFailure } from "./edit-observation";
import { createEditorExecutor } from "./editor";
import { createFileReadExecutor } from "./file-read";
import {
	formatSourceRevision,
	SourceRevisionPreconditionError,
	sourceContentDigest,
	sourceSubjectDigest,
	withSourceRevisionReporter,
} from "./source-revision";

const toolContext = {
	agentId: "agent-1",
	conversationId: "conv-1",
	iteration: 1,
};

async function withFixture(
	content: string | Buffer,
	run: (filePath: string, dir: string) => Promise<void>,
): Promise<void> {
	const dir = await fs.mkdtemp(
		path.join(os.tmpdir(), "haa0304-lossless-"),
	);
	const filePath = path.join(dir, "fixture.txt");
	await fs.writeFile(filePath, content);
	try {
		await run(filePath, dir);
	} finally {
		await fs.rm(dir, { recursive: true, force: true });
	}
}

/** Read through the REAL producer with the additive reporter installed. */
async function readThroughProduction(
	filePath: string,
	options?: { encoding?: BufferEncoding },
): Promise<{
	text: string;
	sourceRevision: string | undefined;
	factReported: boolean;
}> {
	const readFile = createFileReadExecutor(options ?? {});
	let fact: ToolSourceRevisionFact | undefined;
	const context = withSourceRevisionReporter({ ...toolContext }, (reported) => {
		fact = reported;
	});
	const text = (await readFile({ path: filePath }, context)) as string;
	return {
		text,
		sourceRevision: fact?.sourceRevision,
		factReported: fact !== undefined,
	};
}

type EditAttempt =
	| { readonly outcome: "applied"; readonly result: string }
	| {
			readonly outcome: "refused";
			readonly error: unknown;
			readonly message: string;
			readonly category: string;
			readonly reason: string | undefined;
	  };

/** Drive the REAL guarded editor executor and classify its actual outcome. */
async function attemptEdit(
	dir: string,
	input: Record<string, unknown>,
	options?: Parameters<typeof createEditorExecutor>[0],
): Promise<EditAttempt> {
	const editor = createEditorExecutor(options ?? {});
	try {
		const result = await editor(
			input as unknown as Parameters<typeof editor>[0],
			dir,
			toolContext,
		);
		return { outcome: "applied", result };
	} catch (error) {
		return {
			outcome: "refused",
			error,
			message: error instanceof Error ? error.message : String(error),
			category: classifyEditFailure(error),
			reason:
				error instanceof SourceRevisionPreconditionError
					? error.reason
					: undefined,
		};
	}
}

// =============================================================================
// CA06 / F1 — the producer declares lossless scope or mints NOTHING
// =============================================================================

describe("ACT-CLINEMM-HAA-03-04 CA06 — producer lossless-encoding scope", () => {
	it("mints an assertion for valid multibyte UTF-8 and keeps the legacy read text unchanged", async () => {
		const content = "héllo — 世界\nsecond β line\n";
		await withFixture(content, async (filePath) => {
			const read = await readThroughProduction(filePath);

			expect(read.text).toBe("1 | héllo — 世界\n2 | second β line");
			expect(read.sourceRevision).toBe(
				formatSourceRevision(
					sourceSubjectDigest(filePath),
					sourceContentDigest(Buffer.from(content, "utf-8")),
				),
			);
		});
	});

	it("mints an assertion when the source legitimately contains a literal U+FFFD character", async () => {
		const content = "before\uFFFDafter\n";
		await withFixture(content, async (filePath) => {
			const read = await readThroughProduction(filePath);
			expect(read.text).toBe("1 | before\uFFFDafter");
			expect(read.sourceRevision).toBeDefined();
		});
	});

	it("mints NO assertion for bytes without a lossless UTF-8 interpretation while preserving the legacy read", async () => {
		const invalid = Buffer.concat([
			Buffer.from("alpha\n", "utf-8"),
			Buffer.from([0xff, 0xfe]),
			Buffer.from("\nbeta\n", "utf-8"),
		]);
		await withFixture(invalid, async (filePath) => {
			const read = await readThroughProduction(filePath);

			// The incumbent read still succeeds with the ordinary decoder's
			// replacement character; it simply is NOT presented as a qualified
			// revision.
			expect(read.text).toContain("alpha");
			expect(read.text).toContain("beta");
			expect(read.factReported).toBe(false);
			expect(read.sourceRevision).toBeUndefined();
		});
	});

	it("mints NO assertion for a trailing incomplete multibyte sequence (finalization)", async () => {
		const truncated = Buffer.concat([
			Buffer.from("alpha\n", "utf-8"),
			Buffer.from([0xe2, 0x82]),
		]);
		await withFixture(truncated, async (filePath) => {
			const read = await readThroughProduction(filePath);
			expect(read.text).toContain("alpha");
			expect(read.sourceRevision).toBeUndefined();
		});
	});

	it("mints NO assertion when the read executor is configured with an encoding outside the declared policy", async () => {
		await withFixture("alpha\nbeta\n", async (filePath) => {
			const read = await readThroughProduction(filePath, {
				encoding: "latin1",
			});
			expect(read.text).toBe("1 | alpha\n2 | beta");
			expect(read.factReported).toBe(false);
			expect(read.sourceRevision).toBeUndefined();
		});
	});

	it("mints an assertion for a UTF-8 BOM + CRLF source and preserves the incumbent BOM/CRLF text policy", async () => {
		const content = "\uFEFFalpha\r\nbeta\r\n";
		await withFixture(content, async (filePath) => {
			const read = await readThroughProduction(filePath);
			// The incumbent decoding keeps the BOM in the first line and the
			// line reader strips the CR; the assertion does not alter it.
			expect(read.text).toBe("1 | \uFEFFalpha\n2 | beta");
			expect(read.sourceRevision).toBe(
				formatSourceRevision(
					sourceSubjectDigest(filePath),
					sourceContentDigest(Buffer.from(content, "utf-8")),
				),
			);
		});
	});
});


// =============================================================================
// CA06 / F1 — the guard independently enforces the lossless source policy
// =============================================================================

describe("ACT-CLINEMM-HAA-03-04 CA06 — guard lossless-encoding scope", () => {
	it("applies a guarded replacement on valid multibyte UTF-8 and conserves unaffected bytes, BOM and CRLF", async () => {
		const content = "\uFEFFalpha\r\nhéllo\r\nomega\r\n";
		await withFixture(content, async (filePath, dir) => {
			const read = await readThroughProduction(filePath);
			expect(read.sourceRevision).toBeDefined();

			const attempt = await attemptEdit(dir, {
				path: filePath,
				old_text: "héllo",
				new_text: "héllo world",
				expected_revision: read.sourceRevision,
			});
			expect(attempt.outcome).toBe("applied");

			const after = await fs.readFile(filePath, "utf-8");
			expect(after).toBe("\uFEFFalpha\r\nhéllo world\r\nomega\r\n");
		});
	});

	it("refuses a guarded edit on a source with no lossless UTF-8 interpretation, even with an assertion computed from its exact bytes", async () => {
		const invalid = Buffer.concat([
			Buffer.from("alpha\n", "utf-8"),
			Buffer.from([0xff]),
			Buffer.from("\nbeta\n", "utf-8"),
		]);
		await withFixture(invalid, async (filePath, dir) => {
			// The producer would never mint this assertion (the observation is
			// not lossless); the control supplies the exact-byte assertion to
			// prove the GUARD refuses independently of the caller's claim.
			const exactBytesAssertion = formatSourceRevision(
				sourceSubjectDigest(filePath),
				sourceContentDigest(invalid),
			);

			const attempt = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: exactBytesAssertion,
			});
			expect(attempt.outcome).toBe("refused");
			if (attempt.outcome === "refused") {
				expect(attempt.reason).toBe("revision_unsupported_scope");
				expect(attempt.category).toBe("revision_unsupported_scope");
			}

			// NO EFFECT: the fixture bytes are exactly as created.
			expect(await fs.readFile(filePath)).toEqual(invalid);
		});
	});

	it("refuses a guarded edit when the editor is configured with an encoding outside the declared policy", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const rawBytes = await fs.readFile(filePath);
			const assertion = formatSourceRevision(
				sourceSubjectDigest(filePath),
				sourceContentDigest(rawBytes),
			);
			const attempt = await attemptEdit(
				dir,
				{
					path: filePath,
					old_text: "beta",
					new_text: "BETA",
					expected_revision: assertion,
				},
				{ encoding: "latin1" },
			);
			expect(attempt.outcome).toBe("refused");
			if (attempt.outcome === "refused") {
				expect(attempt.reason).toBe("revision_unsupported_scope");
			}
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nbeta\ngamma\n",
			);
		});
	});

	it("preserves the ordinary legacy replacement when no revision is requested", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const attempt = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
			});
			expect(attempt.outcome).toBe("applied");
			if (attempt.outcome === "applied") {
				expect(attempt.result).toBe(
					`Edited ${filePath}\n\`\`\`diff\n-2: beta\n+2: BETA\n\`\`\``,
				);
			}
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nBETA\ngamma\n",
			);
		});
	});
});

// =============================================================================
// CA07 / F3 — refusal guidance conserves the revision obligation
// =============================================================================

describe("ACT-CLINEMM-HAA-03-04 CA07 — refusal guidance and legacy field compatibility", () => {
	it("does not suggest discarding a requested revision obligation as a recovery action", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const badFormat = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: "not-a-revision",
			});
			expect(badFormat.outcome).toBe("refused");
			if (badFormat.outcome === "refused") {
				expect(badFormat.message).not.toMatch(/omit `expected_revision`/i);
				expect(badFormat.message).not.toMatch(/without `expected_revision`/i);
				expect(badFormat.message).toMatch(/Re-read/);
			}

			const unsupported = await attemptEdit(dir, {
				path: filePath,
				insert_line: 2,
				new_text: "x",
				expected_revision: formatSourceRevision(
					sourceSubjectDigest(filePath),
					sourceContentDigest(await fs.readFile(filePath)),
				),
			});
			expect(unsupported.outcome).toBe("refused");
			if (unsupported.outcome === "refused") {
				expect(unsupported.reason).toBe("revision_unsupported_scope");
				expect(unsupported.message).not.toMatch(
					/without `expected_revision`/i,
				);
			}
		});
	});

	it("keeps expected_revision optional in the model-facing schema (legacy omission stays valid)", () => {
		const omitted = EditFileInputSchema.safeParse({
			path: "/tmp/fixture.txt",
			old_text: "a",
			new_text: "b",
		});
		expect(omitted.success).toBe(true);
		const supplied = EditFileInputSchema.safeParse({
			path: "/tmp/fixture.txt",
			old_text: "a",
			new_text: "b",
			expected_revision: `cline-source-revision:1:${"a".repeat(64)}:${"b".repeat(64)}`,
		});
		expect(supplied.success).toBe(true);
	});
});

