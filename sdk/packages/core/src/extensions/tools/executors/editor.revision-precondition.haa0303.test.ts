/**
 * ACT-CLINEMM-HAA-03-03 — Revision-Precondition Implementation
 *
 * PRODUCTION-BOUND qualification of the SCOPED source-revision precondition.
 *
 * Every witness below drives the REAL production modules:
 *
 *   - `createFileReadExecutor`      (read-side assertion, complete observations only)
 *   - `createEditorExecutor`        (the guarded replacement boundary)
 *   - `EditFileInputSchema` /
 *     `createEditorTool`            (the model-facing input carrier)
 *   - `parseSourceRevision` / `sourceSubjectDigest` / `sourceContentDigest`
 *                                   (the assertion's own production identity)
 *
 * Nothing here is a test-local copy of the implementation, a synthetic
 * predicate or a simulated editor: each assertion is derived from the actual
 * content/bytes read back from a disposable `mkdtemp` fixture.
 *
 * The witness IDs map to the ACT matrix RP01–RP10 (see the evidence root).
 */

import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { validateWithZod } from "@cline/shared";
import { describe, expect, it } from "vitest";
import {
	TOOL_RESULT_CACHE_MISS,
	ToolResultCache,
} from "../../../session/services/tool-result-cache";
import { createEditorTool } from "../definitions";
import { type EditFileInput, EditFileInputSchema } from "../schemas";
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
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), "haa0303-revision-"));
	const filePath = path.join(dir, "fixture.txt");
	await fs.writeFile(filePath, content);
	try {
		await run(filePath, dir);
	} finally {
		await fs.rm(dir, { recursive: true, force: true });
	}
}

/**
 * Read through the REAL production read executor with the additive
 * source-revision reporter installed, exactly as the read tool envelope does.
 */
async function readThroughProduction(
	filePath: string,
	range?: { start_line?: number; end_line?: number },
	metadata?: Record<string, unknown>,
): Promise<{
	text: string;
	sourceRevision: string | undefined;
	factReported: boolean;
}> {
	const readFile = createFileReadExecutor();
	let fact: ToolSourceRevisionFact | undefined;
	const context = withSourceRevisionReporter(
		{
			...toolContext,
			...(metadata === undefined ? {} : { metadata }),
		},
		(reported) => {
			fact = reported;
		},
	);
	const text = (await readFile(
		{ path: filePath, ...range },
		context,
	)) as string;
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
): Promise<EditAttempt> {
	const editor = createEditorExecutor();
	try {
		const result = await editor(input as unknown as EditFileInput, dir, toolContext);
		return { outcome: "applied", result };
	} catch (error) {
		return {
			outcome: "refused",
			error,
			message: error instanceof Error ? error.message : String(error),
			category: classifyEditFailure(error),
			reason:
				error instanceof SourceRevisionPreconditionError ? error.reason : undefined,
		};
	}
}

// =============================================================================
// RP01 — the supported ordinary read produces an attributable assertion
// =============================================================================

describe("ACT-CLINEMM-HAA-03-03 RP01 — source observation produces an attributable revision assertion", () => {
	it("binds the observed subject and the exact raw bytes, and is stable across repeated unchanged observations", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath) => {
			const first = await readThroughProduction(filePath);

			// The model-visible text is the INCUMBENT line-numbered window: the
			// assertion never alters it.
			expect(first.text).toBe("1 | alpha\n2 | beta\n3 | gamma");

			// ATTRIBUTABLE: the assertion is exactly the digest of the resolved
			// subject and the raw bytes of THIS fixture.
			const rawBytes = await fs.readFile(filePath);
			expect(first.sourceRevision).toBe(
				formatSourceRevision(
					sourceSubjectDigest(filePath),
					sourceContentDigest(rawBytes),
				),
			);

			// REPEATED UNCHANGED observation is semantically stable.
			const second = await readThroughProduction(filePath);
			expect(second.sourceRevision).toBe(first.sourceRevision);
			expect(second.text).toBe(first.text);
		});
	});

	it("changes the assertion when the raw bytes change even if the decoded text is line-ending-normalized", async () => {
		await withFixture("alpha\nbeta\n", async (lfPath) => {
			const lf = await readThroughProduction(lfPath);
			await fs.writeFile(lfPath, "alpha\r\nbeta\r\n", "utf-8");
			const crlf = await readThroughProduction(lfPath);
			expect(lf.sourceRevision).toBeDefined();
			expect(crlf.sourceRevision).toBeDefined();
			expect(crlf.sourceRevision).not.toBe(lf.sourceRevision);
		});
	});
});

// =============================================================================
// RP02 — the real guarded executor applies a matching assertion normally
// =============================================================================

describe("ACT-CLINEMM-HAA-03-03 RP02 — guarded replacement succeeds with a matching assertion", () => {
	it("applies the intended edit through the real guarded executor and conserves unaffected content", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const read = await readThroughProduction(filePath);
			expect(read.sourceRevision).toBeDefined();

			const attempt = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: read.sourceRevision,
			});

			expect(attempt.outcome).toBe("applied");
			if (attempt.outcome === "applied") {
				expect(attempt.result).toBe(
					`Edited ${filePath}\n\`\`\`diff\n-2: beta\n+2: BETA\n\`\`\``,
				);
			}

			// Effect evidence is read back from the fixture itself.
			const after = await fs.readFile(filePath, "utf-8");
			expect(after).toBe("alpha\nBETA\ngamma\n");
			expect(after.startsWith("alpha\n")).toBe(true);
			expect(after.endsWith("\ngamma\n")).toBe(true);
		});
	});
});

// =============================================================================
// RP03 — an outdated / mismatching assertion is REFUSED with the fixture unchanged
// =============================================================================

describe("ACT-CLINEMM-HAA-03-03 RP03 — a stale source assertion is refused and the fixture is unchanged", () => {
	it("refuses an assertion whose content no longer matches, without falling back to an unguarded edit", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const observed = await readThroughProduction(filePath);
			const staleRevision = observed.sourceRevision;
			expect(staleRevision).toBeDefined();

			// The source moves on between the observation and the edit. The
			// submitted preimage (`beta`) is STILL present and unique, so the
			// incumbent preimage check alone would have accepted this edit.
			await fs.writeFile(filePath, "alpha\nbeta\ngamma\ndelta\n", "utf-8");

			const attempt = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: staleRevision,
			});

			expect(attempt.outcome).toBe("refused");
			if (attempt.outcome === "refused") {
				expect(attempt.reason).toBe("revision_mismatch");
				expect(attempt.category).toBe("revision_mismatch");
				expect(attempt.error).toBeInstanceOf(SourceRevisionPreconditionError);
				expect(attempt.message).toContain("Re-read");
			}

			// NO EFFECT: the fixture still holds exactly the post-change content.
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nbeta\ngamma\ndelta\n",
			);
		});
	});

	it("permits the same edit once the file is re-observed and the fresh assertion is supplied", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const stale = await readThroughProduction(filePath);
			await fs.writeFile(filePath, "alpha\nbeta\ngamma\ndelta\n", "utf-8");

			const refused = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: stale.sourceRevision,
			});
			expect(refused.outcome).toBe("refused");

			// Fresh legitimate observation → fresh assertion → the edit applies.
			const fresh = await readThroughProduction(filePath);
			expect(fresh.sourceRevision).not.toBe(stale.sourceRevision);
			const applied = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: fresh.sourceRevision,
			});
			expect(applied.outcome).toBe("applied");
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nBETA\ngamma\ndelta\n",
			);
		});
	});
});

// =============================================================================
// RP04 — invalid assertions and unsupported scopes cannot become unguarded edits
// =============================================================================

describe("ACT-CLINEMM-HAA-03-03 RP04 — invalid assertions and unsupported scopes are refused", () => {
	it("refuses a malformed assertion and never treats it as absent", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const malformed = [
				"not-a-revision",
				"",
				"cline-source-revision:2:aa:bb",
				"cline-source-revision:1:abc:def",
				`cline-source-revision:1:${"z".repeat(64)}:${"z".repeat(64)}`,
			];
			for (const bad of malformed) {
				const attempt = await attemptEdit(dir, {
					path: filePath,
					old_text: "beta",
					new_text: "BETA",
					expected_revision: bad,
				});
				expect(attempt.outcome).toBe("refused");
				if (attempt.outcome === "refused") {
					expect(attempt.reason).toBe("revision_invalid_assertion");
					expect(attempt.category).toBe("revision_invalid_assertion");
				}
			}
			// Content conserved across every malformed attempt.
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nbeta\ngamma\n",
			);
		});
	});

	it("refuses a present-but-null value instead of downgrading to the legacy edit", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const attempt = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: null,
			});
			expect(attempt.outcome).toBe("refused");
			if (attempt.outcome === "refused") {
				expect(attempt.reason).toBe("revision_invalid_assertion");
			}
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nbeta\ngamma\n",
			);
		});
	});

	it("refuses an explicitly requested revision on an insertion and on a file creation", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const rawBytes = await fs.readFile(filePath);
			const validRevision = formatSourceRevision(
				sourceSubjectDigest(filePath),
				sourceContentDigest(rawBytes),
			);

			// INSERT is outside the declared source-revision scope.
			const insert = await attemptEdit(dir, {
				path: filePath,
				insert_line: 2,
				new_text: "INSERTED",
				expected_revision: validRevision,
			});
			expect(insert.outcome).toBe("refused");
			if (insert.outcome === "refused") {
				expect(insert.reason).toBe("revision_unsupported_scope");
				expect(insert.category).toBe("revision_unsupported_scope");
			}
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nbeta\ngamma\n",
			);

			// CREATION has no source to assert a revision against.
			const missingPath = path.join(dir, "missing.txt");
			const create = await attemptEdit(dir, {
				path: missingPath,
				new_text: "created\n",
				expected_revision: validRevision,
			});
			expect(create.outcome).toBe("refused");
			if (create.outcome === "refused") {
				expect(create.reason).toBe("revision_unsupported_scope");
			}
			await expect(fs.access(missingPath)).rejects.toThrow();
		});
	});
});

// =============================================================================
// RP05 — the incumbent preimage / uniqueness constraints still apply
// =============================================================================

describe("ACT-CLINEMM-HAA-03-03 RP05 — a guarded replacement stays subject to the incumbent preimage constraints", () => {
	it("rejects an absent preimage and an ambiguous preimage even with a matching assertion", async () => {
		await withFixture("alpha\ndup\ndup\n", async (filePath, dir) => {
			const read = await readThroughProduction(filePath);
			const expected_revision = read.sourceRevision;

			const absent = await attemptEdit(dir, {
				path: filePath,
				old_text: "missing",
				new_text: "X",
				expected_revision,
			});
			expect(absent.outcome).toBe("refused");
			if (absent.outcome === "refused") {
				expect(absent.category).toBe("text_not_found");
			}

			const ambiguous = await attemptEdit(dir, {
				path: filePath,
				old_text: "dup",
				new_text: "X",
				expected_revision,
			});
			expect(ambiguous.outcome).toBe("refused");
			if (ambiguous.outcome === "refused") {
				expect(ambiguous.category).toBe("multiple_matches");
			}

			// Neither refusal wrote anything.
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\ndup\ndup\n",
			);
		});
	});

	it("performs a controlled multi-line guarded replacement and conserves unrelated content", async () => {
		await withFixture("a\nb\nc\nd\ne\nf\n", async (filePath, dir) => {
			const read = await readThroughProduction(filePath);
			const attempt = await attemptEdit(dir, {
				path: filePath,
				old_text: "b\nc\nd",
				new_text: "B",
				expected_revision: read.sourceRevision,
			});
			expect(attempt.outcome).toBe("applied");
			expect(await fs.readFile(filePath, "utf-8")).toBe("a\nB\ne\nf\n");
		});
	});
});

// =============================================================================
// RP06 — unqualified observations do not manufacture an assertion
// =============================================================================

describe("ACT-CLINEMM-HAA-03-03 RP06 — partial, truncated and cached observations advertise no assertion", () => {
	it("produces no assertion for a ranged, truncated or capped read, and still produces one for the supported control", async () => {
		await withFixture("alpha\nbeta\ngamma\ndelta\n", async (filePath) => {
			const control = await readThroughProduction(filePath);
			expect(control.sourceRevision).toBeDefined();

			const ranged = await readThroughProduction(filePath, {
				start_line: 1,
				end_line: 2,
			});
			expect(ranged.text).toBe("1 | alpha\n2 | beta");
			expect(ranged.sourceRevision).toBeUndefined();
			expect(ranged.factReported).toBe(false);

			const fromLineTwo = await readThroughProduction(filePath, {
				start_line: 2,
			});
			expect(fromLineTwo.sourceRevision).toBeUndefined();
		});

		// A line that exceeds the per-line display cap is a LOSSY view.
		await withFixture(`${"x".repeat(2_100)}\nend\n`, async (filePath) => {
			const read = await readThroughProduction(filePath);
			expect(read.text).toContain("[line truncated]");
			expect(read.sourceRevision).toBeUndefined();
		});

		// A file beyond the per-read line cap is a PARTIAL view.
		const manyLines = Array.from(
			{ length: 2_100 },
			(_, index) => `line ${index + 1}`,
		).join("\n");
		await withFixture(manyLines, async (filePath) => {
			const read = await readThroughProduction(filePath);
			expect(read.text).toContain("[Showing lines 1-2000 of 2100.");
			expect(read.sourceRevision).toBeUndefined();
		});
	});

	it("produces no assertion for a cache URI read", async () => {
		const cache = new ToolResultCache("session");
		const uri = cache.store("call", "alpha\nbeta\n") ?? "";
		const readFile = createFileReadExecutor();
		let fact: ToolSourceRevisionFact | undefined;
		const context = withSourceRevisionReporter(
			{ ...toolContext, metadata: { toolResultCache: cache } },
			(reported) => {
				fact = reported;
			},
		);
		const text = (await readFile({ path: uri }, context)) as string;
		expect(text).toBe("1 | alpha\n2 | beta");
		expect(fact).toBeUndefined();

		// The cache-miss refusal is unchanged and still carries no assertion.
		await expect(
			readFile({ path: uri }, { ...toolContext }),
		).rejects.toThrow(TOOL_RESULT_CACHE_MISS);
	});
});

// =============================================================================
// RP07 — the schema / validated-input / tool-argument path conserves the field
// =============================================================================

describe("ACT-CLINEMM-HAA-03-03 RP07 — the argument carrier conserves a supplied assertion exactly", () => {
	it("validates and preserves expected_revision through EditFileInputSchema and createEditorTool", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const read = await readThroughProduction(filePath);
			const supplied = read.sourceRevision;
			expect(supplied).toBeDefined();

			// Schema validation conserves the value verbatim.
			const validated = validateWithZod(EditFileInputSchema, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: supplied,
			});
			expect(validated.expected_revision).toBe(supplied);

			// The model-facing JSON schema advertises the field.
			const realExecutor = createEditorExecutor();
			const seen: Array<EditFileInput> = [];
			const tool = createEditorTool(
				async (input, cwd, context) => {
					seen.push(input);
					return realExecutor(input, cwd, context);
				},
				{ cwd: dir },
			);
			const schema = tool.inputSchema as {
				properties?: Record<string, unknown>;
			};
			expect(Object.keys(schema.properties ?? {})).toContain(
				"expected_revision",
			);

			// The REAL tool argument path carries the assertion to the executor,
			// which enforces it and applies the matching edit.
			const result = await tool.execute(
				{
					path: filePath,
					old_text: "beta",
					new_text: "BETA",
					expected_revision: supplied,
				} as never,
				toolContext,
			);
			expect(result.success).toBe(true);
			expect(seen).toHaveLength(1);
			expect(seen[0]?.expected_revision).toBe(supplied);
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nBETA\ngamma\n",
			);
		});
	});

	it("keeps omitted-field compatibility: no expected_revision means the ordinary legacy edit", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const seen: Array<EditFileInput> = [];
			const realExecutor = createEditorExecutor();
			const tool = createEditorTool(
				async (input, cwd, context) => {
					seen.push(input);
					return realExecutor(input, cwd, context);
				},
				{ cwd: dir },
			);

			const result = await tool.execute(
				{ path: filePath, old_text: "beta", new_text: "BETA" } as never,
				toolContext,
			);
			expect(result.success).toBe(true);
			expect(seen[0]?.expected_revision).toBeUndefined();
			expect(Object.hasOwn(seen[0] ?? {}, "expected_revision")).toBe(false);
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nBETA\ngamma\n",
			);
		});
	});

	it("refuses a null expected_revision at the schema boundary before approval/execution", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			expect(() =>
				validateWithZod(EditFileInputSchema, {
					path: filePath,
					old_text: "beta",
					new_text: "BETA",
					expected_revision: null,
				}),
			).toThrow();
			const realExecutor = createEditorExecutor();
			const tool = createEditorTool(realExecutor, { cwd: dir });
			await expect(
				tool.execute(
					{
						path: filePath,
						old_text: "beta",
						new_text: "BETA",
						expected_revision: null,
					} as never,
					toolContext,
				),
			).rejects.toThrow();
			// The unconsumed fixture is unchanged.
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nbeta\ngamma\n",
			);
		});
	});
});

// =============================================================================
// RP08 — byte identity and the declared encoding / EOL semantics
// =============================================================================

describe("ACT-CLINEMM-HAA-03-03 RP08 — byte identity under the declared encoding/EOL policy", () => {
	it("qualifies the raw UTF-8 bytes of a CRLF fixture and preserves the declared EOL normalization", async () => {
		await withFixture("a\r\nb\r\nc\r\nd\r\n", async (filePath, dir) => {
			const read = await readThroughProduction(filePath);
			expect(read.sourceRevision).toBeDefined();

			// The assertion is over the RAW BYTES (the CRLF encoding), not the
			// decoded LF-normalized text.
			expect(read.sourceRevision).toBe(
				formatSourceRevision(
					sourceSubjectDigest(filePath),
					sourceContentDigest(Buffer.from("a\r\nb\r\nc\r\nd\r\n", "utf-8")),
				),
			);

			const attempt = await attemptEdit(dir, {
				path: filePath,
				old_text: "b\nc",
				new_text: "B\nC\nX",
				expected_revision: read.sourceRevision,
			});
			expect(attempt.outcome).toBe("applied");

			// BYTE-level assessment of the resulting fixture.
			const expectedBytes = Buffer.from("a\r\nB\r\nC\r\nX\r\nd\r\n", "utf-8");
			const actualBytes = await fs.readFile(filePath);
			expect(actualBytes.equals(expectedBytes)).toBe(true);
			expect(actualBytes.byteLength).toBe(expectedBytes.byteLength);
		});
	});

	it("refuses an assertion minted for the LF bytes when the file holds the same text as CRLF", async () => {
		await withFixture("alpha\nbeta\n", async (filePath, dir) => {
			const lfRevision = (await readThroughProduction(filePath))
				.sourceRevision;

			// Same logical text, different bytes.
			await fs.writeFile(filePath, "alpha\r\nbeta\r\n", "utf-8");

			const attempt = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: lfRevision,
			});
			expect(attempt.outcome).toBe("refused");
			if (attempt.outcome === "refused") {
				expect(attempt.reason).toBe("revision_mismatch");
			}
			expect(await fs.readFile(filePath, "utf-8")).toBe("alpha\r\nbeta\r\n");
		});
	});
});

// =============================================================================
// RP09 — cross-subject correspondence
// =============================================================================

describe("ACT-CLINEMM-HAA-03-03 RP09 — an assertion qualifies only its declared source scope", () => {
	it("refuses an assertion minted for another file with identical content", async () => {
		const dir = await fs.mkdtemp(path.join(os.tmpdir(), "haa0303-subject-"));
		try {
			const fileA = path.join(dir, "a.txt");
			const fileB = path.join(dir, "b.txt");
			const identicalContent = "alpha\nbeta\ngamma\n";
			await fs.writeFile(fileA, identicalContent, "utf-8");
			await fs.writeFile(fileB, identicalContent, "utf-8");

			const revisionA = (await readThroughProduction(fileA)).sourceRevision;
			expect(revisionA).toBeDefined();

			// The same assertion, applied to a DIFFERENT subject, must refuse
			// even though the content is byte-identical.
			const crossSubject = await attemptEdit(dir, {
				path: fileB,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: revisionA,
			});
			expect(crossSubject.outcome).toBe("refused");
			if (crossSubject.outcome === "refused") {
				expect(crossSubject.reason).toBe("revision_mismatch");
				expect(crossSubject.message).toContain("not observed for");
			}
			// Subject B is unchanged.
			expect(await fs.readFile(fileB, "utf-8")).toBe(identicalContent);

			// Control: the SAME assertion qualifies its own subject.
			const ownSubject = await attemptEdit(dir, {
				path: fileA,
				old_text: "beta",
				new_text: "BETA",
				expected_revision: revisionA,
			});
			expect(ownSubject.outcome).toBe("applied");
			expect(await fs.readFile(fileA, "utf-8")).toBe(
				"alpha\nBETA\ngamma\n",
			);
			expect(await fs.readFile(fileB, "utf-8")).toBe(identicalContent);
		} finally {
			await fs.rm(dir, { recursive: true, force: true });
		}
	});
});

// =============================================================================
// RP10 — non-revision legacy-route conservation and honest result semantics
// =============================================================================

describe("ACT-CLINEMM-HAA-03-03 RP10 — the legacy route is conserved and result semantics stay honest", () => {
	it("keeps the ordinary omitted-field edit unchanged, with no revision-qualified claim", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const attempt = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
			});
			expect(attempt.outcome).toBe("applied");
			if (attempt.outcome === "applied") {
				// The legacy result is the executor's ordinary diff — it carries
				// no revision claim.
				expect(attempt.result).toBe(
					`Edited ${filePath}\n\`\`\`diff\n-2: beta\n+2: BETA\n\`\`\``,
				);
				// The legacy result carries no revision assertion and no
				// revision-qualified wording.
				expect(attempt.result).not.toContain("cline-source-revision");
				expect(attempt.result).not.toContain("expected_revision");
				expect(attempt.result).not.toContain("source revision");
			}
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nBETA\ngamma\n",
			);
		});
	});

	it("keeps the legacy route working when the source changes underneath it, while the guarded route refuses the same stale assertion", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath, dir) => {
			const stale = (await readThroughProduction(filePath)).sourceRevision;
			await fs.writeFile(filePath, "alpha\nbeta\ngamma\ndelta\n", "utf-8");

			// Legacy (no revision requested): ordinary outcome, NO revision claim.
			const legacy = await attemptEdit(dir, {
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
			});
			expect(legacy.outcome).toBe("applied");
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nBETA\ngamma\ndelta\n",
			);

			// The SAME stale assertion is still refused on the current content:
			// a refusal is not success and does not claim any effect.
			const guarded = await attemptEdit(dir, {
				path: filePath,
				old_text: "gamma",
				new_text: "GAMMA",
				expected_revision: stale,
			});
			expect(guarded.outcome).toBe("refused");
			if (guarded.outcome === "refused") {
				expect(guarded.reason).toBe("revision_mismatch");
			}
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nBETA\ngamma\ndelta\n",
			);
		});
	});
});

