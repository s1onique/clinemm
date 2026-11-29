/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The reader of the PCK prefix capture.
 *
 * ## What the capture's `capturedAt` actually means
 *
 * The production writer emits the record at the DURABLE COMMIT
 * boundary — `compaction.ts` calls `emitPckPrefixCapture(...)` after
 * the compacted transcript was committed, and stamps `capturedAt` with
 * `new Date().toISOString()` at that moment. So `capturedAt` is the
 * instant the CAPTURE RECORD was written, long after the auxiliary
 * request was dispatched.
 *
 * It is therefore NOT the attempt's start, and this reader never
 * presents it as one.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The PCK prefix capture record, as the production capture writes it.
 */
export interface PckCaptureLine {
	readonly runCohortId?: string;
	readonly capturedAt?: string;
	readonly sessionId?: string;
	readonly decisionId?: string;
	readonly preparationRequestId?: string;
	readonly pckLogicalRequestId?: string;
	readonly pckPhysicalAttemptId?: string;
	readonly route?: "b_prime" | "legacy";
	readonly providerId?: string;
	readonly modelId?: string;
	readonly resolvedInferencePolicyId?: string;
	readonly inputTokens?: number;
	readonly cacheReadTokens?: number;
	readonly cacheWriteTokens?: number;
	readonly durationMs?: number;
	readonly physicalAttemptCount?: number;
	readonly extractionOutcome?: "accepted" | "rejected" | "failed";
	readonly gateAdmittedRecordCount?: number;
	readonly projectedRecordCount?: number;
	readonly committedRecordCount?: number;
}

/** The result of reading the PCK prefix capture. */
export interface PckCaptureReadResult {
	readonly lines: readonly PckCaptureLine[];
	/** The reasons the capture could not be read or parsed. */
	readonly failures: readonly string[];
	/** Whether the capture file was found at all. */
	readonly present: boolean;
}

/**
 * Read the PCK prefix capture's JSONL file.
 *
 * A missing file is reported as a FAILURE, so the receipt can say the
 * capture was absent instead of silently correlating nothing.
 */
export function readPckCapture(
	directory: string | undefined,
): PckCaptureReadResult {
	if (directory === undefined) {
		return {
			lines: [],
			failures: [],
			present: false,
		};
	}
	let content: string;
	try {
		content = readFileSync(join(directory, "pck-prefix-capture.jsonl"), "utf8");
	} catch {
		return {
			lines: [],
			failures: [`the PCK prefix capture is not readable at ${directory}`],
			present: false,
		};
	}
	const lines: PckCaptureLine[] = [];
	const failures: string[] = [];
	for (const raw of content.split("\n")) {
		const trimmed = raw.trim();
		if (trimmed.length === 0) {
			continue;
		}
		try {
			lines.push(JSON.parse(trimmed) as PckCaptureLine);
		} catch {
			failures.push("a PCK prefix capture line is not valid JSON");
		}
	}
	return { lines, failures, present: true };
}
