/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The reader of the provider usage-observability capture.
 *
 * The capture states the SCOPE of every recorded usage explicitly
 * (`physical-attempt`, `turn-aggregate`, `served-occupancy`,
 * `normalized`), because a turn aggregate must never be read as one
 * physical request's usage.
 *
 * The capture records the LOGICAL model-request identity. It does not
 * mint a physical attempt identity, so an observation is represented
 * at its LOGICAL boundary and a physical identity is never
 * synthesized from the logical identity and the attempt count.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { TokenAccountingScope } from "../types";

/** The provider usage-observability record, as the capture writes it. */
export interface UsageObservationLine {
	readonly providerId?: string;
	readonly modelId?: string;
	readonly sessionId?: string;
	readonly modelRequestId?: string;
	readonly physicalAttemptId?: string;
	readonly iteration?: number;
	readonly observedAt?: string;
	readonly sdkUsage?: Record<string, number | undefined>;
	readonly clineUsage?: Record<string, number | undefined>;
	readonly usageScope?: TokenAccountingScope;
	readonly observedAttemptCount?: number;
}

/** The result of reading the usage-observability capture. */
export interface UsageCaptureReadResult {
	readonly lines: readonly UsageObservationLine[];
	/** The reasons the capture could not be read or parsed. */
	readonly failures: readonly string[];
	/** Whether the capture directory was found at all. */
	readonly present: boolean;
}

/**
 * Read the usage-observability capture's JSON files.
 */
export function readUsageObservability(
	directory: string | undefined,
): UsageCaptureReadResult {
	if (directory === undefined) {
		return { lines: [], failures: [], present: false };
	}
	let names: string[];
	try {
		names = readdirSync(directory);
	} catch {
		return {
			lines: [],
			failures: [
				`the usage-observability capture is not readable at ${directory}`,
			],
			present: false,
		};
	}
	const lines: UsageObservationLine[] = [];
	const failures: string[] = [];
	for (const name of names) {
		if (!name.endsWith(".json")) {
			continue;
		}
		try {
			const content = readFileSync(join(directory, name), "utf8");
			lines.push(JSON.parse(content) as UsageObservationLine);
		} catch {
			failures.push(`the usage-observability file ${name} is not readable`);
		}
	}
	return { lines, failures, present: true };
}
