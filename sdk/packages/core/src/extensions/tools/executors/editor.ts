/**
 * Editor Executor
 *
 * Built-in implementation for filesystem editing operations.
 */

import * as fs from "node:fs/promises";
import { createHash } from "node:crypto";
import * as path from "node:path";
import type { AgentToolContext } from "@cline/shared";
import type { EditFileInput } from "../schemas";
import type {
	EditorExecutor,
	MutationFactReporter,
	ToolMutationFact,
} from "../types";
import {
	classifyEditFailure,
	type EditObservation,
	EditOperationError,
	readEditObservation,
	readMutationFactReporter,
} from "./edit-observation";
import {
	classifyEditInputPathKind,
	resolveEditDestination,
} from "./edit-target-resolution";
import {
	detectLineEnding,
	normalizeLineEndings,
	normalizeNewFileLineEndings,
} from "./line-endings";
import {
	isLosslesslyDecodableText,
	isSupportedSourceRevisionEncoding,
	parseSourceRevision,
	type SourceRevisionAssertion,
	SourceRevisionPreconditionError,
	sourceContentDigest,
	sourceSubjectDigest,
} from "./source-revision";

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02.
 *
 * THE OPAQUE CONTENT DIGEST.
 *
 * The mutation fact travels from the writer to the progress classifier, and
 * the classifier must be able to COMPARE two versions without ever seeing the
 * file's bytes. So the version is a digest of the content, never the content.
 *
 * The digest is a plain SHA-256 hex string. It is NOT an ephemeral identity
 * (the telemetry channel's own fingerprint is), because the fact has to be
 * comparable ACROSS two independent measurements taken inside ONE write —
 * which is exactly what establishes whether the write advanced the file.
 */
function digestContent(content: string): string {
	return createHash("sha256").update(content, "utf8").digest("hex");
}

/**
 * Report the VERIFIED mutation fact on the ADDITIVE channel.
 *
 * A reporter that THROWS must never fail the write: the write already
 * happened, so the fact's delivery is best-effort and the operation's own
 * outcome is preserved.
 */
function reportMutation(
	reporter: MutationFactReporter | undefined,
	mutation: ToolMutationFact,
): void {
	if (!reporter) {
		return;
	}
	try {
		reporter(mutation);
	} catch {
		// The fact is diagnostic. Its delivery NEVER changes the outcome.
	}
}

/**
 * Options for the editor executor
 */
export interface EditorExecutorOptions {
	/**
	 * File encoding used for read/write operations
	 * @default "utf-8"
	 */
	encoding?: BufferEncoding;

	/**
	 * Restrict relative-path file operations to paths inside cwd.
	 * Absolute paths are always accepted as-is.
	 * @default true
	 */
	restrictToCwd?: boolean;

	/**
	 * Maximum number of diff lines in str_replace output
	 * @default 200
	 */
	maxDiffLines?: number;

	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02.
	 *
	 * The ADDITIVE channel on which the executor REPORTS the VERIFIED
	 * mutation fact it established from the write it actually performed.
	 *
	 * It is ADDITIVE: it never changes what the executor returns, and an
	 * executor that does not call it simply reports no fact. The fact's
	 * ABSENCE means "not established" — never "unchanged".
	 */
	onMutation?: MutationFactReporter;
}

function resolveFilePath(
	cwd: string,
	inputPath: string,
	restrictToCwd: boolean,
): string {
	const isAbsoluteInput = path.isAbsolute(inputPath);
	const resolved = isAbsoluteInput
		? path.normalize(inputPath)
		: path.resolve(cwd, inputPath);
	if (!restrictToCwd) {
		return resolved;
	}

	// Absolute paths are accepted directly; cwd restriction applies to relative inputs.
	if (isAbsoluteInput) {
		return resolved;
	}

	const rel = path.relative(cwd, resolved);
	if (rel.startsWith("..") || path.isAbsolute(rel)) {
		throw new Error(`Path must stay within cwd: ${inputPath}`);
	}
	return resolved;
}

function countOccurrences(content: string, needle: string): number {
	if (needle.length === 0) return 0;
	return content.split(needle).length - 1;
}

/**
 * ACT-CLINEMM-HAA-03-03.
 *
 * Resolve an EXPLICITLY REQUESTED source revision from the edit input.
 *
 *   - `undefined` → NO revision was requested. The caller keeps the incumbent
 *     legacy route and receives NO revision-qualified claim.
 *   - anything else (including `null`, a number, an empty string) → a revision
 *     WAS requested. It must parse as an assertion, or the operation is
 *     REFUSED. A malformed value is never treated as absent.
 */
function resolveRequestedSourceRevision(
	input: EditFileInput,
): SourceRevisionAssertion | undefined {
	if (input.expected_revision === undefined) {
		return undefined;
	}
	const parsed = parseSourceRevision(input.expected_revision);
	if (!parsed.ok) {
		throw new SourceRevisionPreconditionError(
			`No edit performed: ${parsed.detail}. Re-read the file to obtain the supported revision and re-issue the guarded edit against a fresh observation; a requested revision obligation is never satisfied by dropping it.`,
			"revision_invalid_assertion",
		);
	}
	return parsed.assertion;
}

/**
 * ACT-CLINEMM-HAA-03-03.
 *
 * Refuse an explicitly requested revision on an operation the declaration does
 * NOT cover. The revision is never silently ignored: an operation that cannot
 * honour the obligation is refused instead of running unguarded.
 */
function refuseUnsupportedRevisionScope(
	requested: SourceRevisionAssertion | undefined,
	operation: "insert" | "create",
): void {
	if (requested === undefined) {
		return;
	}
	throw new SourceRevisionPreconditionError(
		`No edit performed: \`expected_revision\` is only supported for an ordinary replacement edit (\`old_text\` → \`new_text\`) on an existing regular file, and cannot be honoured for a${
			operation === "insert" ? "n insertion" : " file creation"
		}. The revision obligation is not resolved by discarding it: re-observe the source after an independently intentional ordinary operation decision.`,
		"revision_unsupported_scope",
	);
}

/**
 * ACT-CLINEMM-HAA-03-03.
 *
 * Verify the requested source revision against the ACTUAL source subject and
 * the EXACT RAW BYTES the edit's own decoded content came from.
 *
 * The check runs against the SAME buffer that produced the `content` used for
 * occurrence counting and replacement, so the validated source IS the source of
 * the planned edit. A mismatch refuses BEFORE any write: no fallback, no
 * automatic rebase, no silent downgrade.
 *
 * This is a bounded source check by the selected writer. It is NOT an atomic
 * compare-and-swap against independent writers.
 */
function verifyRequestedSourceRevision(
	filePath: string,
	rawBytes: Uint8Array,
	assertion: SourceRevisionAssertion,
): void {
	if (sourceSubjectDigest(filePath) !== assertion.subjectDigest) {
		throw new SourceRevisionPreconditionError(
			`No edit performed: the requested source revision was not observed for the resolved file ${filePath}. A source revision qualifies only the file it was minted for; re-read this file and use the revision it returned.`,
			"revision_mismatch",
		);
	}
	if (sourceContentDigest(rawBytes) !== assertion.contentDigest) {
		throw new SourceRevisionPreconditionError(
			`No edit performed: the content of ${filePath} does not match the requested source revision — the file is not in the state that revision describes. Re-read the file and re-issue the edit against the current content.`,
			"revision_mismatch",
		);
	}
}

// Reads produced via readline strip "\r", so models emit LF-only text even
// for CRLF files; edits must be normalized to the file's own EOL (see
// ./line-endings) or they create mixed line endings and break subsequent
// exact-match replacements.

function createLineDiff(
	oldContent: string,
	newContent: string,
	maxLines: number,
): string {
	const oldLines = oldContent.split(/\r\n|\n/);
	const newLines = newContent.split(/\r\n|\n/);

	// Trim the common prefix and suffix so only the changed region is emitted;
	// a naive positional compare would mispair every line after an edit that
	// changes the line count.
	let start = 0;
	while (
		start < oldLines.length &&
		start < newLines.length &&
		oldLines[start] === newLines[start]
	) {
		start++;
	}
	let oldEnd = oldLines.length;
	let newEnd = newLines.length;
	while (
		oldEnd > start &&
		newEnd > start &&
		oldLines[oldEnd - 1] === newLines[newEnd - 1]
	) {
		oldEnd--;
		newEnd--;
	}

	// Split the line budget between removals and additions so neither side is
	// silently dropped when the other alone would exhaust maxLines.
	const removedCount = oldEnd - start;
	const addedCount = newEnd - start;
	let removedBudget = removedCount;
	let addedBudget = addedCount;
	if (removedCount + addedCount > maxLines) {
		removedBudget = Math.min(
			removedCount,
			Math.max(Math.ceil(maxLines / 2), maxLines - addedCount),
		);
		addedBudget = Math.min(addedCount, maxLines - removedBudget);
	}

	const out: string[] = ["```diff"];
	for (let i = start; i < start + removedBudget; i++) {
		out.push(`-${i + 1}: ${oldLines[i]}`);
	}
	for (let i = start; i < start + addedBudget; i++) {
		out.push(`+${i + 1}: ${newLines[i]}`);
	}

	const omittedRemoved = removedCount - removedBudget;
	const omittedAdded = addedCount - addedBudget;
	if (omittedRemoved > 0 || omittedAdded > 0) {
		out.push(
			`... diff truncated (${omittedRemoved} more removed, ${omittedAdded} more added lines) ...`,
		);
	}

	out.push("```");
	return out.join("\n");
}

async function createFile(
	filePath: string,
	fileText: string,
	encoding: BufferEncoding,
	observation?: EditObservation,
	reporter?: MutationFactReporter,
): Promise<string> {
	const normalized = normalizeNewFileLineEndings(fileText);
	const pre = observation
		? await observation.measurePreWrite(filePath, undefined)
		: undefined;
	await fs.mkdir(path.dirname(filePath), { recursive: true });
	await fs.writeFile(filePath, normalized, {
		encoding,
	});
	observation?.recordIntendedContent(normalized);
	if (observation && pre) {
		const post = await observation.measurePostWrite(filePath, normalized);
		observation.recordMutation(pre, post, {
			added: normalized.split(/\r\n|\n/).length,
			removed: 0,
		});
	}
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — CORRECTION-01 (C1):
	// a CREATION transitions the destination's EXISTENCE, so it advances the
	// WORKSPACE even when the created file is EMPTY.
	//
	// The predecessor derived the verdict from content equality alone, so an
	// empty file's creation was classified as non-advancing. Existence is a
	// workspace-state fact that content equality cannot express.
	//
	// The PRE version is the digest of the EMPTY content, because the file
	// did not exist before the write. The write advanced the destination
	// because the destination CAME INTO EXISTENCE.
	reportMutation(reporter, {
		contentVersionPre: digestContent(""),
		contentVersionPost: digestContent(normalized),
		workspaceChanged: true,
		destinationTransitioned: true,
	});
	return `File created successfully at: ${filePath}`;
}

async function fileExists(filePath: string): Promise<boolean> {
	try {
		await fs.access(filePath);
		return true;
	} catch {
		return false;
	}
}

/**
 * ACT-CLINEMM-HAA-03-03.
 *
 * Whether the destination is a REGULAR FILE.
 *
 * The guarded replacement is declared for an existing regular file only; a
 * directory, device, FIFO or other non-regular destination has no bounded
 * complete source whose revision could be established.
 */
async function isRegularFile(filePath: string): Promise<boolean> {
	try {
		const stats = await fs.stat(filePath);
		return stats.isFile();
	} catch {
		return false;
	}
}

async function replaceInFile(
	filePath: string,
	oldStr: string,
	newStr: string | null | undefined,
	encoding: BufferEncoding,
	maxDiffLines: number,
	observation?: EditObservation,
	reporter?: MutationFactReporter,
	/** ACT-CLINEMM-HAA-03-03: the explicitly requested source revision, if any. */
	expectedRevision?: SourceRevisionAssertion,
): Promise<string> {
	// ACT-CLINEMM-HAA-03-03: ONE read produces BOTH the decoded content the
	// replacement plan is built on AND the raw bytes the source-revision
	// assertion is verified against. `Buffer#toString(encoding)` is the same
	// decoding `fs.readFile(path, encoding)` performed, so the legacy path is
	// byte-for-byte unchanged.
	let content: string;
	if (expectedRevision) {
		// ACT-CLINEMM-HAA-03-04 (F1): the declared LOSSLESS text-encoding policy
		// is enforced on the GUARD's own source, independently of the caller's
		// assertion. A configured encoding outside the policy, or raw bytes
		// whose decoded text would be a LOSSY view of them, cannot establish
		// the declared source scope, so the guarded edit refuses before any
		// planning or write. Ordinary legacy replacement (no revision
		// requested) keeps the incumbent decoding behavior unchanged.
		if (!isSupportedSourceRevisionEncoding(encoding)) {
			throw new SourceRevisionPreconditionError(
				`No edit performed: \`expected_revision\` supports only lossless UTF-8 source text, and this editor is configured with the unsupported encoding ${encoding}. The revision obligation cannot be established for that configuration.`,
				"revision_unsupported_scope",
			);
		}
		if (!(await isRegularFile(filePath))) {
			// The source condition cannot be established for a destination that
			// is not a regular file: the guarded edit refuses rather than
			// reading an unbounded or non-source subject.
			throw new SourceRevisionPreconditionError(
				`No edit performed: \`expected_revision\` requires an existing regular file, and ${filePath} is not one. Re-observe the source; the revision obligation is not resolved by discarding it.`,
				"revision_unavailable",
			);
		}
		const rawBytes = await fs.readFile(filePath);
		if (!isLosslesslyDecodableText(rawBytes)) {
			throw new SourceRevisionPreconditionError(
				`No edit performed: the source ${filePath} has no lossless UTF-8 text interpretation, so a source-revision-qualified edit is not supported for it. The revision scope covers lossless UTF-8 text only.`,
				"revision_unsupported_scope",
			);
		}
		verifyRequestedSourceRevision(filePath, rawBytes, expectedRevision);
		content = rawBytes.toString(encoding);
	} else {
		content = await fs.readFile(filePath, encoding);
	}
	const eol = detectLineEnding(content);
	const normalizedOldStr = normalizeLineEndings(oldStr, eol);
	const normalizedNewStr = normalizeLineEndings(newStr ?? "", eol);
	const occurrences = countOccurrences(content, normalizedOldStr);

	if (occurrences === 0) {
		throw new EditOperationError(
			`No replacement performed: text not found in ${filePath}.`,
			"text_not_found",
		);
	}

	if (occurrences > 1) {
		throw new EditOperationError(
			`No replacement performed: multiple occurrences of text found in ${filePath}.`,
			"multiple_matches",
		);
	}

	// Replacer function so "$"-sequences in new_text ($&, $', $`, $$, $n)
	// are inserted literally instead of being expanded by String.replace.
	const updated = content.replace(normalizedOldStr, () => normalizedNewStr);
	const pre = observation
		? await observation.measurePreWrite(filePath, content)
		: undefined;
	await fs.writeFile(filePath, updated, { encoding });
	observation?.recordIntendedContent(updated);
	if (observation && pre) {
		const post = await observation.measurePostWrite(filePath, updated);
		observation.recordMutation(pre, post, {
			added: updated.split(/\r\n|\n/).length,
			removed: content.split(/\r\n|\n/).length,
		});
	}

	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — CORRECTION-01 (C1):
	// the write's OWN VERIFIED workspace comparison.
	//
	// `content` is what the file held BEFORE the write and `updated` is what
	// it holds AFTER it. Comparing them establishes whether the write
	// ADVANCED THE WORKSPACE at all — a fact the input shape cannot
	// establish, because a replacement of text with IDENTICAL text is a
	// well-formed edit that changes nothing.
	//
	// This is an IN-PLACE write to an existing path, so the destination's
	// existence and path did NOT transition: the verdict is the content
	// comparison alone. The no-op edit is therefore still rejected.
	//
	// The versions are OPAQUE DIGESTS, never the content itself: the fact
	// travels to the progress classifier, which must be able to compare two
	// versions without ever seeing the file's bytes.
	reportMutation(reporter, {
		contentVersionPre: digestContent(content),
		contentVersionPost: digestContent(updated),
		workspaceChanged: content !== updated,
		destinationTransitioned: false,
	});

	const diff = createLineDiff(content, updated, maxDiffLines);
	return `Edited ${filePath}\n${diff}`;
}

async function insertInFile(
	filePath: string,
	insertLineOneBased: number,
	newStr: string,
	encoding: BufferEncoding,
	observation?: EditObservation,
	reporter?: MutationFactReporter,
): Promise<string> {
	const content = await fs.readFile(filePath, encoding);
	const eol = detectLineEnding(content);
	const lines = content.split(/\r\n|\n/);
	const maxBoundaryLine = lines.length + 1;

	if (insertLineOneBased < 1 || insertLineOneBased > maxBoundaryLine) {
		throw new EditOperationError(
			`Invalid insert_line: ${insertLineOneBased}. insert_line must be a positive one-based boundary line in the range 1-${maxBoundaryLine}. Use ${maxBoundaryLine} to append at EOF.`,
			"invalid_patch",
		);
	}

	const insertLine = insertLineOneBased - 1;
	lines.splice(insertLine, 0, ...newStr.split(/\r\n|\n/));
	const updated = lines.join(eol);
	const pre = observation
		? await observation.measurePreWrite(filePath, content)
		: undefined;
	await fs.writeFile(filePath, updated, { encoding });
	observation?.recordIntendedContent(updated);
	if (observation && pre) {
		const post = await observation.measurePostWrite(filePath, updated);
		observation.recordMutation(pre, post, {
			added: newStr.split(/\r\n|\n/).length,
			removed: 0,
		});
	}

	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — CORRECTION-01 (C1):
	// the write's OWN VERIFIED workspace comparison, exactly as for the
	// replacement path. An insertion is an IN-PLACE write to an existing
	// path, so only the content comparison decides the verdict.
	reportMutation(reporter, {
		contentVersionPre: digestContent(content),
		contentVersionPost: digestContent(updated),
		workspaceChanged: content !== updated,
		destinationTransitioned: false,
	});

	return `Inserted content at line ${insertLineOneBased} in ${filePath}.`;
}

/**
 * Create an editor executor using Node.js fs module
 */
export function createEditorExecutor(
	options: EditorExecutorOptions = {},
): EditorExecutor {
	const {
		encoding = "utf-8",
		restrictToCwd = true,
		maxDiffLines = 200,
	} = options;

	return async (
		input: EditFileInput,
		cwd: string,
		context: AgentToolContext,
	): Promise<string> => {
		// ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01: the
		// observation channel is OPTIONAL. When the trace is OFF the
		// metadata carries no sink and `readEditObservation` returns
		// undefined, so NO extra read, NO fingerprint and NO allocation
		// happen on the disabled path.
		const observation = readEditObservation(context.metadata, "editor");
		// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02: the VERIFIED
		// mutation fact reporter travels on the tool context, which is the
		// channel the executor already reads. Its ABSENCE means the fact is
		// NOT ESTABLISHED — never "unchanged".
		const reporter =
			options.onMutation ??
			readMutationFactReporter(context.metadata);
		const filePath = resolveFilePath(cwd, input.path, restrictToCwd);

		if (observation) {
			// ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01: the RUNTIME
			// is the sole reporter of the "edit requested → authorized"
			// link, because only it knows the authorization state. The
			// executor reports the "mutation applied" link — the only layer
			// that can say what the write actually did.
			observation.setRequestedFileCount(1);
		}

		// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R2): the
		// DESTINATION is resolved and classified BEFORE the write, so the
		// trace records where the write would land even when the write
		// itself later fails.
		//
		// This is INSIDE the `observation` guard: when the trace is OFF no
		// canonicalization, no `stat` and no extra read happens at all.
		const resolution = observation
			? await resolveEditDestination(
					filePath,
					classifyEditInputPathKind(input.path),
					observation.workspaceRoots,
				)
			: undefined;
		if (observation && resolution) {
			await observation.reportTargetResolution({
				inputPathKind: resolution.inputPathKind,
				absolutePath: resolution.absolutePath,
				destinationScope: resolution.destinationScope,
				canonicalized: resolution.canonicalized,
				existedBefore: resolution.existedBefore,
				// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01:
				// the EXECUTOR'S OWN working directory, carried from the
				// tool execution boundary. It is NEVER the destination.
				executorCwd: cwd,
				...(resolution.underBenchmarkRoot !== undefined
					? { underBenchmarkRoot: resolution.underBenchmarkRoot }
					: {}),
			});
		}

		try {
			const result = await runEditorOperation(
				input,
				filePath,
				encoding,
				maxDiffLines,
				observation,
				reporter,
			);
			observation?.reportApplication("applied", {
				noOp: observation.fileMutations.every(
					(mutation) =>
						mutation.contentVersionPre !== undefined &&
						mutation.contentVersionPre === mutation.contentVersionPost,
				),
				durationMs: observation.elapsedMs(),
			});
			// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R3): the
			// write is INDEPENDENTLY verified by reading the destination back
			// from disk. The intended content is passed in so the consumer
			// can compare the intended fingerprint against the actual one
			// without re-deriving the intent.
			if (observation) {
				await observation.reportWriteVerification({
					absolutePath: filePath,
					writeReturned: true,
					...(observation.lastIntendedContent !== undefined
						? { intendedContent: observation.lastIntendedContent }
						: {}),
				});
			}
			return result;
		} catch (error) {
			const category = classifyEditFailure(error);
			const outcome =
				category === "timeout"
					? "timed_out"
					: category === "text_not_found" ||
							category === "multiple_matches" ||
							category === "path_rejected" ||
							category === "invalid_patch"
						? "rejected"
						: "failed";
			observation?.reportApplication(outcome, {
				failureCategory: category,
				durationMs: observation.elapsedMs(),
			});
			throw error;
		}
	};
}

/**
 * Run the editor operation against an already-resolved path.
 */
async function runEditorOperation(
	input: EditFileInput,
	filePath: string,
	encoding: BufferEncoding,
	maxDiffLines: number,
	observation?: EditObservation,
	reporter?: MutationFactReporter,
): Promise<string> {
	// ACT-CLINEMM-HAA-03-03: an explicitly requested source revision is an
	// OBLIGATION, resolved BEFORE any operation is chosen. A malformed value is
	// refused here — never treated as absent, never downgraded to a legacy
	// edit. `undefined` means no revision was requested: the incumbent legacy
	// route below is untouched.
	const requestedRevision = resolveRequestedSourceRevision(input);

	if (input.insert_line != null) {
		// An insertion has no supported source-revision scope.
		refuseUnsupportedRevisionScope(requestedRevision, "insert");
		return insertInFile(
			filePath,
			input.insert_line, // One-based index
			input.new_text,
			encoding,
			observation,
			reporter,
		);
	}

	if (!(await fileExists(filePath))) {
		// A creation has no source to assert a revision against.
		refuseUnsupportedRevisionScope(requestedRevision, "create");
		return createFile(
			filePath,
			input.new_text,
			encoding,
			observation,
			reporter,
		);
	}
	if (input.old_text == null) {
		// R3 (upstream `2f0f78bb8e` editor null recovery): upstream spells the
		// recovery out so the next model call DIFFERS from the rejected one.
		// The fork keeps its typed `EditOperationError` with the
		// `invalid_patch` category, so the failure is still classified
		// structurally (never by substring-matching model prose) and the
		// fork's observation/audit trail is unchanged.
		throw new EditOperationError(
			`${filePath} already exists, but \`old_text\` was ${
				input.old_text === null ? "null" : "omitted"
			}. To edit an existing file, set \`old_text\` to the exact text in the file that \`new_text\` should replace (read the file first if needed). To insert instead, provide \`insert_line\`. Do not re-send this call unchanged.`,
			"invalid_patch",
		);
	}

	return replaceInFile(
		filePath,
		input.old_text,
		input.new_text,
		encoding,
		maxDiffLines,
		observation,
		reporter,
		requestedRevision,
	);
}
