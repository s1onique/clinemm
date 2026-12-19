/**
 * File Read Executor
 *
 * Built-in implementation for reading files using Node.js fs module.
 */

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { createInterface } from "node:readline";
import { Readable, Transform } from "node:stream";
import type { AgentToolContext } from "@cline/shared";
import { resolveExistingFilePath } from "@cline/shared/storage";
import {
	TOOL_RESULT_CACHE_MISS,
	ToolResultCache,
} from "../../../session/services/tool-result-cache";
import type { ReadFileRequest } from "../schemas";
import type { FileReadExecutor } from "../types";
import {
	digestObservation,
	readObservationFactReporter,
	reportObservation,
} from "./observation-fact";
import {
	MAX_LINE_CHARS,
	MAX_READ_LINES,
	MAX_READ_OUTPUT_CHARS,
} from "./output-limits";
import {
	createLosslessTextValidator,
	formatSourceRevision,
	isSupportedSourceRevisionEncoding,
	readSourceRevisionReporter,
	reportSourceRevision,
	sourceSubjectDigest,
} from "./source-revision";

const IMAGE_MEDIA_TYPES = new Map<string, string>([
	[".gif", "image/gif"],
	[".png", "image/png"],
	[".jpg", "image/jpeg"],
	[".jpeg", "image/jpeg"],
	[".webp", "image/webp"],
]);

/**
 * Options for the file read executor
 */
export interface FileReadExecutorOptions {
	/**
	 * Maximum file size to read in bytes
	 * @default 10_000_000 (10MB)
	 */
	maxFileSizeBytes?: number;

	/**
	 * File encoding
	 * @default "utf-8"
	 */
	encoding?: BufferEncoding;

	/**
	 * Whether to include line numbers in output
	 * @default false
	 */
	includeLineNumbers?: boolean;
}

const DEFAULT_FILE_READ_OPTIONS: Required<FileReadExecutorOptions> = {
	maxFileSizeBytes: 10_000_000, // 10MB default limit
	encoding: "utf-8", // Default to UTF-8 encoding
	includeLineNumbers: true, // Include line numbers by default
};

const MAX_TEXT_STREAM_BYTES = 100_000_000;
const MAX_UNRANGED_LINE_SCAN = 50_000;

interface CapturedLine {
	lineNumber: number;
	text: string;
}

/**
 * ACT-CLINEMM-HAA-03-03.
 *
 * The result of one text-window read.
 *
 * `complete` is true ONLY when this read observed the WHOLE file: no requested
 * line range, no line cap, no character cap, no truncated line and no bounded
 * scan. A source-revision assertion may be minted ONLY from a complete
 * observation; a partial/truncated/capped read is DISTINGUISHED by
 * `complete === false` and manufactures no assertion.
 */
interface TextWindowRead {
	readonly text: string;
	readonly complete: boolean;
}

/**
 * ACT-CLINEMM-HAA-03-03.
 *
 * A pass-through transform that hashes the RAW BYTES it forwards.
 *
 * The assertion binds the raw bytes, never the decoded / line-numbered /
 * normalized text. Hashing on the fly adds no second read and buffers nothing:
 * the memory profile of a read is unchanged.
 *
 * ACT-CLINEMM-HAA-03-04 (F1): the SAME streamed chunks are also validated for a
 * LOSSLESS text decoding under the declared strict-UTF-8 policy. Hashing exact
 * bytes does not establish that the decoded text the observation returned is
 * the lossless interpretation of those bytes — ordinary stream decoding
 * substitutes U+FFFD for malformed sequences without any error. Validation is
 * streaming (no buffering, no second read) and is FINALIZED when the assertion
 * is minted, so a trailing incomplete sequence cannot be accepted.
 */
function createRawByteDigestTransform(): {
	stream: Transform;
	digestHex: () => string;
	losslesslyDecodable: () => boolean;
} {
	const hash = createHash("sha256");
	const lossless = createLosslessTextValidator();
	let digest: string | undefined;
	const stream = new Transform({
		transform(chunk, _encoding, callback) {
			hash.update(chunk as Buffer);
			lossless.update(chunk as Buffer);
			callback(null, chunk);
		},
	});
	return {
		stream,
		digestHex: () => {
			digest ??= hash.digest("hex");
			return digest;
		},
		losslesslyDecodable: () => lossless.complete(),
	};
}

function getAbortError(signal: AbortSignal): Error {
	const { reason } = signal;
	if (reason instanceof Error) {
		return reason;
	}
	if (reason !== undefined) {
		return new Error(String(reason));
	}
	return new Error("File read was aborted");
}

async function readTextWindow(
	stream: Readable,
	includeLineNumbers: boolean,
	startLine: number | null | undefined,
	endLine: number | null | undefined,
	signal?: AbortSignal,
): Promise<TextWindowRead> {
	if (signal?.aborted) {
		stream.destroy();
		throw getAbortError(signal);
	}

	const requestedStartLine = Math.max(startLine ?? 1, 1);
	const requestedEndLine = endLine ?? Number.POSITIVE_INFINITY;
	const hasFiniteEndLine = Number.isFinite(requestedEndLine);
	const maxScannedLine = hasFiniteEndLine
		? requestedEndLine
		: requestedStartLine + MAX_UNRANGED_LINE_SCAN - 1;
	const captured: CapturedLine[] = [];
	let chars = 0;
	let totalLines = 0;
	let capped = false;
	let approximateTotalLines = false;
	// ACT-CLINEMM-HAA-03-03: a truncated line makes the DISPLAYED text a lossy
	// view of the source, so the observation is not qualified to mint an
	// assertion even though the raw bytes were hashed exactly.
	let lineTruncated = false;
	const maxCapturedLineNumber = Number.isFinite(requestedEndLine)
		? Math.min(requestedEndLine, requestedStartLine + MAX_READ_LINES - 1)
		: requestedStartLine + MAX_READ_LINES - 1;
	const lineNumberPrefixChars = includeLineNumbers
		? String(maxCapturedLineNumber).length + 3
		: 0;

	const reader = createInterface({
		input: stream,
		crlfDelay: Number.POSITIVE_INFINITY,
	});
	const abortHandler = signal
		? () => stream.destroy(getAbortError(signal))
		: undefined;

	if (signal && abortHandler) {
		signal.addEventListener("abort", abortHandler, { once: true });
	}

	try {
		for await (const rawLine of reader) {
			totalLines += 1;
			if (totalLines > requestedEndLine) {
				totalLines = requestedEndLine;
				break;
			}
			if (!hasFiniteEndLine && capped && totalLines >= maxScannedLine) {
				approximateTotalLines = true;
				break;
			}
			if (totalLines < requestedStartLine || capped) {
				continue;
			}
			if (captured.length >= MAX_READ_LINES) {
				capped = true;
				continue;
			}

			let line = rawLine;
			if (line.length > MAX_LINE_CHARS) {
				line = `${line.slice(0, MAX_LINE_CHARS)} [line truncated]`;
				lineTruncated = true;
			}

			const nextChars = chars + line.length + lineNumberPrefixChars + 1;
			if (nextChars > MAX_READ_OUTPUT_CHARS && captured.length > 0) {
				capped = true;
				continue;
			}

			captured.push({ lineNumber: totalLines, text: line });
			chars = nextChars;
		}
	} finally {
		if (signal && abortHandler) {
			signal.removeEventListener("abort", abortHandler);
		}
		reader.close();
		stream.destroy();
	}

	const maxLineNumWidth = String(
		captured[captured.length - 1]?.lineNumber ?? totalLines,
	).length;
	const body = captured
		.map(({ lineNumber, text }) =>
			includeLineNumbers
				? `${String(lineNumber).padStart(maxLineNumWidth, " ")} | ${text}`
				: text,
		)
		.join("\n");
	// ACT-CLINEMM-HAA-03-03: the observation is COMPLETE only when this read
	// observed the whole file. Anything else — a requested range, a line cap, a
	// character cap, a truncated line, a bounded scan — is PARTIAL and
	// manufactures no source-revision assertion.
	const complete =
		!capped &&
		!approximateTotalLines &&
		!lineTruncated &&
		!hasFiniteEndLine &&
		requestedStartLine === 1;
	const lastCapturedLine = captured[captured.length - 1]?.lineNumber;
	if (lastCapturedLine === undefined) {
		return { text: body, complete };
	}

	const effectiveEndLine = Math.min(requestedEndLine, totalLines);
	if (lastCapturedLine >= effectiveEndLine) {
		return { text: body, complete };
	}
	const totalLineText = approximateTotalLines
		? `${totalLines}+ lines`
		: effectiveEndLine;

	return {
		text:
			`${body}\n\n` +
			`[Showing lines ${requestedStartLine}-${lastCapturedLine} of ${totalLineText}. ` +
			"Use start_line/end_line to read other sections.]",
		complete,
	};
}

/**
 * Create a file read executor using Node.js fs module
 *
 * @example
 * ```typescript
 * const readFile = createFileReadExecutor({
 *   maxFileSizeBytes: 5_000_000, // 5MB limit
 *   includeLineNumbers: true,
 * })
 *
 * const content = await readFile({ path: "/path/to/file.ts" }, context)
 * ```
 */
export function createFileReadExecutor(
	options: FileReadExecutorOptions = {},
): FileReadExecutor {
	const { maxFileSizeBytes, encoding, includeLineNumbers } = {
		...DEFAULT_FILE_READ_OPTIONS,
		...options,
	};

	return async (request: ReadFileRequest, context: AgentToolContext) => {
		const { path: filePath, start_line, end_line } = request;
		if (filePath.startsWith("cline://")) {
			context.signal?.throwIfAborted();
			const cache = context.metadata?.toolResultCache;
			if (!(cache instanceof ToolResultCache))
				throw new Error(TOOL_RESULT_CACHE_MISS);
			// ACT-CLINEMM-HAA-03-03: a cache URI is NOT an observation of a
			// source file, so no source-revision assertion is ever minted for it.
			const cached = await readTextWindow(
				Readable.from([cache.read(filePath)]),
				includeLineNumbers,
				start_line,
				end_line,
				context.signal,
			);
			return cached.text;
		}
		const initialPath = path.isAbsolute(filePath)
			? path.normalize(filePath)
			: path.resolve(process.cwd(), filePath);
		// Tolerate Unicode-whitespace mismatches (e.g. macOS Sonoma+
		// screenshot paths where the on-disk filename contains U+202F but
		// the caller's string has a regular space).
		const resolvedPath = resolveExistingFilePath(initialPath) ?? initialPath;
		const extension = path.extname(resolvedPath).toLowerCase();
		const imageMediaType = IMAGE_MEDIA_TYPES.get(extension);

		// Check if file exists
		const stat = await fs.stat(resolvedPath);

		if (!stat.isFile()) {
			throw new Error(`Path is not a file: ${resolvedPath}`);
		}

		if (imageMediaType) {
			if (stat.size > maxFileSizeBytes) {
				throw new Error(
					`Image file too large: ${stat.size} bytes (max: ${maxFileSizeBytes} bytes).`,
				);
			}
			if (context.metadata?.modelSupportsImages !== true) {
				throw new Error("Current model does not support image input");
			}
			const data = await fs.readFile(resolvedPath);
			return [
				{
					type: "text",
					text: "Successfully read image",
				},
				{
					type: "image",
					data: data.toString("base64"),
					mediaType: imageMediaType,
				},
			];
		}

		if (stat.size > MAX_TEXT_STREAM_BYTES) {
			throw new Error(
				`Text file too large to stream safely: ${stat.size} bytes (max: ${MAX_TEXT_STREAM_BYTES} bytes). Use a targeted command such as sed, grep, head, or tail to inspect specific sections.`,
			);
		}

		// ACT-CLINEMM-HAA-03-03: the raw bytes are hashed WHILE they are
		// streamed, so a complete observation can mint its source-revision
		// assertion without a second read and without buffering the file.
		const rawStream = createReadStream(resolvedPath);
		const digesting = createRawByteDigestTransform();
		// Preserve the read-stream error semantics: a source error must fail
		// the read exactly as it did when the decoded stream was passed
		// directly, never hang the line reader.
		rawStream.on("error", (error) => digesting.stream.destroy(error));
		rawStream.pipe(digesting.stream);
		digesting.stream.setEncoding(encoding);
		let read: TextWindowRead;
		try {
			read = await readTextWindow(
				digesting.stream,
				includeLineNumbers,
				start_line,
				end_line,
				context.signal,
			);
		} finally {
			rawStream.destroy();
		}
		const content = read.text;
		// ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01):
		// the VERIFIED observation fact. The executor owns the observation it
		// actually produced, so it reports that observation's OPAQUE identity.
		// It is never the content itself.
		//
		// The fact travels on the ADDITIVE channel, so the tool envelope's
		// model-facing shape is unchanged. Its absence means "not
		// established" - never "unchanged".
		reportObservation(readObservationFactReporter(context.metadata), {
			observationId: digestObservation(content),
		});
		// ACT-CLINEMM-HAA-03-03: the SOURCE-REVISION ASSERTION is minted ONLY
		// from a COMPLETE observation, binding the resolved source subject and
		// the raw bytes the returned text was decoded from. A partial,
		// truncated, capped, cached or image read reports NOTHING: absence
		// means "not established", never "unchanged".
		//
		// ACT-CLINEMM-HAA-03-04 (F1): the observation must ALSO have a LOSSLESS
		// decoding under the declared encoding policy. A configured encoding
		// outside that policy, or raw bytes whose text interpretation is lossy
		// (ordinary decoding substitutes U+FFFD for malformed sequences), is
		// presented as NO QUALIFIED REVISION — the ordinary legacy read result
		// is still returned, unchanged, and no assertion is minted.
		const sourceRevisionReporter = readSourceRevisionReporter(
			context.metadata,
		);
		if (
			read.complete &&
			sourceRevisionReporter &&
			isSupportedSourceRevisionEncoding(encoding) &&
			digesting.losslesslyDecodable()
		) {
			reportSourceRevision(sourceRevisionReporter, {
				sourceRevision: formatSourceRevision(
					sourceSubjectDigest(resolvedPath),
					digesting.digestHex(),
				),
			});
		}
		return content;
	};
}
