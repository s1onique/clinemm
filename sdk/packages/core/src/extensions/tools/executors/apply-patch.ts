/**
 * Apply Patch Executor
 *
 * Built-in implementation for the documented GPT-5 apply_patch grammar.
 * It accepts the freeform patch body directly and tolerates the legacy shell
 * wrapper form used by older prompts.
 */

import * as fs from "node:fs/promises";
import { createHash } from "node:crypto";
import * as path from "node:path";
import type { AgentToolContext } from "@cline/shared";
import type { ApplyPatchInput } from "../schemas";
import type {
	ApplyPatchExecutor,
	MutationFactReporter,
	ToolMutationFact,
} from "../types";
import {
	BASH_WRAPPERS,
	DiffError,
	PATCH_MARKERS,
	PatchActionType,
	type PatchChunk,
	PatchParser,
	type PatchWarning,
} from "./apply-patch-parser";
import {
	classifyEditFailure,
	countPatchTargets,
	type EditObservation,
	readEditObservation,
	readMutationFactReporter,
} from "./edit-observation";
import {
	classifyEditInputPathKind,
	resolveEditDestination,
} from "./edit-target-resolution";
import {
	detectLineEnding,
	type LineEnding,
	normalizeLineEndings,
	normalizeNewFileLineEndings,
} from "./line-endings";

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02.
 *
 * THE OPAQUE CONTENT DIGEST.
 *
 * The mutation fact travels from the writer to the progress classifier, and
 * the classifier must be able to COMPARE two versions without ever seeing the
 * file's bytes. So the version is a digest of the content, never the content.
 */
function digestContent(content: string): string {
	return createHash("sha256").update(content, "utf8").digest("hex");
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02.
 *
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

export interface PatchFileChange {
	type: PatchActionType;
	oldContent?: string;
	newContent?: string;
	movePath?: string;
}

interface NormalizedPatchInput {
	lines: string[];
}

/**
 * Options for the apply_patch executor
 */
export interface ApplyPatchExecutorOptions {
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
	if (!restrictToCwd || isAbsoluteInput) {
		return resolved;
	}

	const rel = path.relative(cwd, resolved);
	if (rel.startsWith("..") || path.isAbsolute(rel)) {
		throw new DiffError(`Path must stay within cwd: ${inputPath}`);
	}
	return resolved;
}

function splitPatchInputLines(input: string): string[] {
	return input.split("\n").map((line) => line.replace(/\r$/, ""));
}

function isWrapperLine(line: string): boolean {
	if (line.trim() === "") {
		return false;
	}
	return BASH_WRAPPERS.some((wrapper) => line.startsWith(wrapper));
}

function trimWrapperLines(lines: string[]): string[] {
	let start = 0;
	let end = lines.length;

	while (start < end && isWrapperLine(lines[start] ?? "")) {
		start++;
	}

	while (end > start && isWrapperLine(lines[end - 1] ?? "")) {
		end--;
	}

	return lines.slice(start, end);
}

function normalizePatchInput(input: string): NormalizedPatchInput {
	const rawLines = splitPatchInputLines(input);
	const beginIndex = rawLines.findIndex((line) =>
		line.startsWith(PATCH_MARKERS.BEGIN),
	);
	let endIndex = -1;
	for (let i = rawLines.length - 1; i >= 0; i--) {
		if (rawLines[i]?.startsWith(PATCH_MARKERS.END)) {
			endIndex = i;
			break;
		}
	}

	if (beginIndex !== -1 || endIndex !== -1) {
		if (beginIndex === -1 || endIndex === -1 || endIndex < beginIndex) {
			throw new DiffError(
				"Invalid patch text - incomplete sentinels. Try breaking it into smaller patches.",
			);
		}
		const lines = rawLines.slice(beginIndex, endIndex + 1);
		return {
			lines,
		};
	}

	const stripped = trimWrapperLines(rawLines);
	while (stripped.length > 0 && stripped[0] === "") {
		stripped.shift();
	}
	while (stripped.length > 0 && stripped[stripped.length - 1] === "") {
		stripped.pop();
	}

	const lines = [PATCH_MARKERS.BEGIN, ...stripped, PATCH_MARKERS.END];
	return {
		lines,
	};
}

function extractFilesForOperations(
	lines: readonly string[],
	markers: readonly string[],
): string[] {
	const files = new Set<string>();

	for (const line of lines) {
		for (const marker of markers) {
			if (line.startsWith(marker)) {
				files.add(line.substring(marker.length).trim());
				break;
			}
		}
	}

	return [...files];
}

function applyChunks(
	content: string,
	chunks: PatchChunk[],
	filePath: string,
): string {
	if (chunks.length === 0) {
		return content;
	}

	const lines = content.split("\n");
	const result: string[] = [];
	let currentIndex = 0;

	for (const chunk of chunks) {
		if (chunk.origIndex > lines.length) {
			throw new DiffError(
				`${filePath}: chunk.origIndex ${chunk.origIndex} > lines.length ${lines.length}`,
			);
		}
		if (currentIndex > chunk.origIndex) {
			throw new DiffError(
				`${filePath}: currentIndex ${currentIndex} > chunk.origIndex ${chunk.origIndex}`,
			);
		}
		result.push(...lines.slice(currentIndex, chunk.origIndex));
		result.push(...chunk.insLines);
		currentIndex = chunk.origIndex + chunk.delLines.length;
	}

	result.push(...lines.slice(currentIndex));
	return result.join("\n");
}

interface LoadedFiles {
	/**
	 * File contents normalized to LF. The parser and chunk math work in LF
	 * space because models emit LF-only patch text even for CRLF files.
	 */
	files: Record<string, string>;
	/** Each file's own EOL, restored onto the output after chunks apply. */
	eols: Record<string, LineEnding>;
}

async function loadFiles(
	lines: readonly string[],
	cwd: string,
	encoding: BufferEncoding,
	restrictToCwd: boolean,
): Promise<LoadedFiles> {
	const filesToLoad = extractFilesForOperations(lines, [
		PATCH_MARKERS.UPDATE,
		PATCH_MARKERS.DELETE,
	]);
	const files: Record<string, string> = {};
	const eols: Record<string, LineEnding> = {};

	for (const filePath of filesToLoad) {
		const absolutePath = resolveFilePath(cwd, filePath, restrictToCwd);
		let fileContent: string;
		try {
			fileContent = await fs.readFile(absolutePath, encoding);
		} catch {
			throw new DiffError(`File not found: ${filePath}`);
		}
		files[filePath] = fileContent.replace(/\r\n/g, "\n");
		eols[filePath] = detectLineEnding(fileContent);
	}

	// ADD targets are loaded only when they already exist, so the parser's
	// "File already exists" guard reflects the real filesystem instead of
	// silently overwriting the file.
	for (const filePath of extractFilesForOperations(lines, [
		PATCH_MARKERS.ADD,
	])) {
		const absolutePath = resolveFilePath(cwd, filePath, restrictToCwd);
		try {
			files[filePath] = await fs.readFile(absolutePath, encoding);
		} catch {
			// Missing file is the expected case for ADD.
		}
	}

	return { files, eols };
}

function patchToChanges(
	patch: ReturnType<PatchParser["parse"]>["patch"],
	loaded: LoadedFiles,
): Record<string, PatchFileChange> {
	const changes: Record<string, PatchFileChange> = {};
	const originalFiles = loaded.files;
	// Chunk math ran in LF space; restore each file's own EOL on the way out
	// so an UPDATE never rewrites a CRLF file to LF wholesale.
	const withFileEol = (
		filePath: string,
		content: string | undefined,
	): string | undefined =>
		content === undefined
			? undefined
			: normalizeLineEndings(content, loaded.eols[filePath] ?? "\n");

	for (const [filePath, action] of Object.entries(patch.actions)) {
		switch (action.type) {
			case PatchActionType.DELETE:
				changes[filePath] = {
					type: PatchActionType.DELETE,
					oldContent: withFileEol(filePath, originalFiles[filePath]),
				};
				break;
			case PatchActionType.ADD:
				if (action.newFile === undefined) {
					throw new DiffError("ADD action without file content");
				}
				changes[filePath] = {
					type: PatchActionType.ADD,
					newContent: normalizeNewFileLineEndings(action.newFile),
				};
				break;
			case PatchActionType.UPDATE:
				changes[filePath] = {
					type: PatchActionType.UPDATE,
					oldContent: withFileEol(filePath, originalFiles[filePath]),
					newContent: withFileEol(
						filePath,
						applyChunks(originalFiles[filePath] ?? "", action.chunks, filePath),
					),
					movePath: action.movePath,
				};
				break;
		}
	}

	return changes;
}

function formatSkippedHunkFailure(warnings: readonly PatchWarning[]): string {
	const lines = [
		`Patch could not be applied because ${warnings.length} hunk${warnings.length === 1 ? "" : "s"} did not match the current file content.`,
	];

	for (const warning of warnings) {
		const hunkNumber =
			warning.chunkIndex === undefined
				? "unknown"
				: String(warning.chunkIndex + 1);
		lines.push(`${warning.path}: hunk ${hunkNumber}: ${warning.message}`);
		if (warning.context) {
			lines.push(`Context:\n${warning.context}`);
		}
	}

	return lines.join("\n");
}

async function applyChanges(
	changes: Record<string, PatchFileChange>,
	cwd: string,
	encoding: BufferEncoding,
	restrictToCwd: boolean,
	observation?: EditObservation,
): Promise<{ touched: string[]; mutation: ToolMutationFact }> {
	const touched: string[] = [];
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02: the patch's OWN
	// VERIFIED content comparison, accumulated across every patched file.
	//
	// The digests are accumulated into ONE pair, so the fact describes the
	// patch as a whole: the PRE digest covers the pre-patch state of every
	// touched file and the POST digest covers the post-patch state.
	let preDigest = "";
	let postDigest = "";
	let workspaceChanged = false;
	let destinationTransitioned = false;

	for (const [filePath, change] of Object.entries(changes)) {
		const sourceAbsPath = resolveFilePath(cwd, filePath, restrictToCwd);
		// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R2): the
		// DESTINATION of EVERY patched file is resolved and classified
		// BEFORE it is written, so the trace records where a patch landed
		// even when a later file in the same patch fails.
		if (observation) {
			const resolution = await resolveEditDestination(
				sourceAbsPath,
				classifyEditInputPathKind(filePath),
				observation.workspaceRoots,
			);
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
		switch (change.type) {
			case PatchActionType.DELETE: {
				const pre = observation
					? await observation.measurePreWrite(sourceAbsPath, change.oldContent)
					: undefined;
				await fs.rm(sourceAbsPath, { force: true });
				if (observation && pre) {
					const post = await observation.measurePostWrite(
						sourceAbsPath,
						undefined,
					);
					observation.recordMutation(pre, post, {
						removed: (change.oldContent ?? "").split("\n").length,
					});
				}
				touched.push(`${filePath}: [deleted]`);
				// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — CORRECTION-01 (C1):
				// a DELETE transitions the destination's EXISTENCE, so it advances
				// the WORKSPACE even when the deleted file was EMPTY.
				//
				// The predecessor derived the verdict from content equality
				// alone, so an empty file's deletion was classified as
				// non-advancing. Existence is a workspace-state fact that
				// content equality cannot express.
				preDigest += `${filePath}:${change.oldContent ?? ""}\n`;
				postDigest += `${filePath}:\n`;
				workspaceChanged = true;
				destinationTransitioned = true;
				break;
			}
			case PatchActionType.ADD: {
				if (change.newContent === undefined) {
					throw new DiffError(`Cannot create ${filePath} with no content`);
				}
				const pre = observation
					? await observation.measurePreWrite(sourceAbsPath, undefined)
					: undefined;
				await fs.mkdir(path.dirname(sourceAbsPath), { recursive: true });
				await fs.writeFile(sourceAbsPath, change.newContent, { encoding });
				if (observation && pre) {
					const post = await observation.measurePostWrite(
						sourceAbsPath,
						change.newContent,
					);
					observation.recordMutation(pre, post, {
						added: change.newContent.split("\n").length,
					});
				}
				touched.push(filePath);
				// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — CORRECTION-01 (C1):
				// an ADD transitions the destination's EXISTENCE, so it advances
				// the WORKSPACE even when the added file is EMPTY.
				preDigest += `${filePath}:\n`;
				postDigest += `${filePath}:${change.newContent}\n`;
				workspaceChanged = true;
				destinationTransitioned = true;
				break;
			}
			case PatchActionType.UPDATE: {
				if (change.newContent === undefined) {
					throw new DiffError(
						`UPDATE change for ${filePath} has no new content`,
					);
				}

				if (change.movePath) {
					const moveAbsPath = resolveFilePath(
						cwd,
						change.movePath,
						restrictToCwd,
					);
					const pre = observation
						? await observation.measurePreWrite(moveAbsPath, undefined)
						: undefined;
					await fs.mkdir(path.dirname(moveAbsPath), { recursive: true });
					await fs.writeFile(moveAbsPath, change.newContent, { encoding });
					await fs.rm(sourceAbsPath, { force: true });
					if (observation && pre) {
						const post = await observation.measurePostWrite(
							moveAbsPath,
							change.newContent,
						);
						observation.recordMutation(pre, post, {
							added: change.newContent.split("\n").length,
							removed: (change.oldContent ?? "").split("\n").length,
						});
					}
					touched.push(`${filePath} -> ${change.movePath}`);
					// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — CORRECTION-01 (C1):
					// a MOVE transitions the destination's PATH, so it advances the
					// WORKSPACE even when the content is preserved byte-for-byte.
					//
					// The predecessor derived the verdict from content equality
					// alone, so a content-preserving rename was classified as
					// non-advancing. The path transition is a workspace-state
					// fact that content equality cannot express.
					preDigest += `${filePath}:${change.oldContent ?? ""}\n`;
					postDigest += `${change.movePath}:${change.newContent}\n`;
					workspaceChanged = true;
					destinationTransitioned = true;
				} else {
					const pre = observation
						? await observation.measurePreWrite(
								sourceAbsPath,
								change.oldContent,
							)
						: undefined;
					await fs.writeFile(sourceAbsPath, change.newContent, { encoding });
					if (observation && pre) {
						const post = await observation.measurePostWrite(
							sourceAbsPath,
							change.newContent,
						);
						observation.recordMutation(pre, post, {
							added: change.newContent.split("\n").length,
							removed: (change.oldContent ?? "").split("\n").length,
						});
					}
					touched.push(filePath);
					// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 -- CORRECTION-01 (C1):
					// an in-place UPDATE is an IN-PLACE write to an existing
					// path, so the destination's existence and path did NOT
					// transition: only the content comparison decides the
					// verdict.
					//
					// A patch that rewrites text with IDENTICAL text is a
					// well-formed patch that changes nothing, and the fact
					// must say so. The no-op patch is therefore still rejected.
					preDigest += `${filePath}:${change.oldContent ?? ""}\n`;
					postDigest += `${filePath}:${change.newContent}\n`;
					workspaceChanged =
						workspaceChanged ||
						(change.oldContent ?? "") !== change.newContent;
				}
				break;
			}
		}

		// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R3): every
		// patched file is INDEPENDENTLY verified by reading it back from
		// disk. A file that was created and then deleted reports
		// `fileExistsAfterWrite: false` and is therefore never counted as a
		// retained change.
		if (observation) {
			const verificationPath =
				change.type === PatchActionType.UPDATE && change.movePath
					? resolveFilePath(cwd, change.movePath, restrictToCwd)
					: sourceAbsPath;
			await observation.reportWriteVerification({
				absolutePath: verificationPath,
				writeReturned: true,
				...(change.type === PatchActionType.DELETE
					? {}
					: { intendedContent: change.newContent ?? "" }),
			});
		}
	}

	return {
		touched,
		mutation: {
			contentVersionPre: digestContent(preDigest),
			contentVersionPost: digestContent(postDigest),
			workspaceChanged,
			destinationTransitioned,
		},
	};
}

/**
 * Parse a patch and compute the per-file changes it would apply, without
 * writing anything to disk. Reads the current contents of the files the patch
 * references. Exposed so hosts can preview a patch (e.g. in a diff editor)
 * before the executor applies it.
 */
export async function computePatchChanges(
	patchText: string,
	cwd: string,
	options: ApplyPatchExecutorOptions = {},
): Promise<{ changes: Record<string, PatchFileChange>; fuzz: number }> {
	const { encoding = "utf-8", restrictToCwd = true } = options;
	const normalizedInput = normalizePatchInput(patchText);
	const loaded = await loadFiles(
		normalizedInput.lines,
		cwd,
		encoding,
		restrictToCwd,
	);
	const parser = new PatchParser(normalizedInput.lines, loaded.files);
	const { patch, fuzz } = parser.parse();
	if (patch.warnings && patch.warnings.length > 0) {
		throw new DiffError(formatSkippedHunkFailure(patch.warnings));
	}

	return { changes: patchToChanges(patch, loaded), fuzz };
}

/**
 * Create an apply_patch executor using Node.js fs module.
 */
export function createApplyPatchExecutor(
	options: ApplyPatchExecutorOptions = {},
): ApplyPatchExecutor {
	const { encoding = "utf-8", restrictToCwd = true } = options;

	return async (
		input: ApplyPatchInput,
		cwd: string,
		context: AgentToolContext,
	): Promise<string> => {
		// ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01: the
		// observation channel is OPTIONAL and inert when the trace is OFF.
		const observation = readEditObservation(context.metadata, "apply_patch");
		// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02: the VERIFIED
		// mutation fact reporter travels on the tool context, which is the
		// channel the executor already reads. Its ABSENCE means the fact is
		// NOT ESTABLISHED — never "unchanged".
		const reporter =
			options.onMutation ??
			readMutationFactReporter(context.metadata);

		if (observation) {
			// ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01: the RUNTIME
			// is the sole reporter of the "edit requested → authorized"
			// link, because only it knows the authorization state. The
			// executor reports the "mutation applied" link — the only layer
			// that can say what the write actually did.
			//
			// ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01-CORR01: the
			// patch target count is computed INSIDE this guard. It is an
			// instrumentation-only value, so the tracing-OFF fast path must
			// not scan the patch body at all — the disabled path performs no
			// extra work over the pre-instrumentation behaviour.
			observation.setRequestedFileCount(countPatchTargets(input.input));
		}

		try {
			const { changes, fuzz } = await computePatchChanges(input.input, cwd, {
				encoding,
				restrictToCwd,
			});
			const { touched, mutation } = await applyChanges(
				changes,
				cwd,
				encoding,
				restrictToCwd,
				observation,
			);

			observation?.reportApplication("applied", {
				noOp: observation.fileMutations.every(
					(mutation) =>
						mutation.contentVersionPre !== undefined &&
						mutation.contentVersionPre === mutation.contentVersionPost,
				),
				durationMs: observation.elapsedMs(),
			});

			const responseLines = [
				"Successfully applied patch to the following files:",
			];
			for (const file of touched) {
				responseLines.push(file);
			}
			if (fuzz > 0) {
				responseLines.push(`Note: Patch applied with fuzz factor ${fuzz}`);
			}
			// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02: the
			// patch's OWN VERIFIED content comparison is REPORTED on the
			// ADDITIVE channel, so the progress classifier can tell a patch
			// that advanced the workspace from one that rewrote text with
			// identical text — WITHOUT changing what this executor returns.
			reportMutation(reporter, mutation);
			return responseLines.join("\n");
		} catch (error) {
			// ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01: a failure
			// AFTER one or more files were written is a PARTIAL application.
			// The observation already counted the files that were mutated, so
			// the report says "1 of 2 files mutated" rather than "nothing
			// changed".
			const category = classifyEditFailure(error);
			const outcome =
				category === "timeout"
					? "timed_out"
					: category === "invalid_patch" ||
							category === "hunk_mismatch" ||
							category === "path_rejected" ||
							category === "text_not_found" ||
							category === "multiple_matches"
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
