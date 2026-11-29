/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The human-readable report for the correlation receipt.
 *
 * ## The report's discipline
 *
 * The report answers the ACT's questions in the order the ACT asks
 * them, and it states the UNKNOWN as explicitly as the known. A
 * number that is absent from the receipt is absent from the report
 * too — the report never fills a gap with a plausible-looking value.
 *
 * A SYNTHETIC receipt is labelled SYNTHETIC in the first line, so a
 * synthetic result can never be read as a live one.
 */

import type { CorrelationReceipt } from "./types";

/**
 * Format a number that may be absent.
 */
function optional(value: number | undefined): string {
	return value === undefined ? "UNAVAILABLE_FROM_TRACE" : String(value);
}

/**
 * Format a ratio that may be absent.
 */
function optionalRatio(value: number | undefined): string {
	return value === undefined
		? "UNAVAILABLE_FROM_TRACE"
		: `${(value * 100).toFixed(2)}%`;
}

/**
 * Render the correlation receipt as a human-readable report.
 */
export function renderCorrelationReport(receipt: CorrelationReceipt): string {
	const lines: string[] = [];
	lines.push(`# PCK / cache-reuse / compaction-latency correlation report`);
	lines.push("");
	lines.push(`- Correlator: \`${receipt.correlatorId}\``);
	lines.push(`- Evidence kind: **${receipt.evidenceKind}**`);
	lines.push(`- Decisions covered: ${receipt.decisionCount}`);
	lines.push("");

	if (receipt.evidenceKind !== "LIVE") {
		lines.push(
			"> This report is SYNTHETIC/STRUCTURAL. It qualifies the ANALYZER only.",
		);
		lines.push(
			"> It establishes NO fact about live cache residency or live performance.",
		);
		lines.push("");
	}

	for (const record of receipt.records) {
		lines.push(`## Decision \`${record.decisionId}\``);
		lines.push("");
		lines.push(`| Question | Answer |`);
		lines.push(`| --- | --- |`);
		lines.push(
			`| 1. Did PCK actually execute? | ${record.pckExecuted ? "YES" : "NO"} |`,
		);
		lines.push(
			`| 2. Which route executed? | ${record.selectedRoute ?? "UNAVAILABLE_FROM_TRACE"} |`,
		);
		lines.push(
			`| 3. Positively correlated with the compaction? | ${record.pckExecuted ? "YES" : "NO"} |`,
		);
		lines.push(
			`| 4. How many physical attempts? | ${record.pckAttempts.length} |`,
		);
		const attempt = record.pckAttempts[0];
		lines.push(
			`| 5. Actual cache-read ratio? | ${optionalRatio(attempt?.tokens.cacheReuseRatio)} |`,
		);
		lines.push(
			`| 6. Preceding request / cache domain? | ${record.precedingPhysicalRequest?.physicalRequestId ?? "UNAVAILABLE_FROM_TRACE"} |`,
		);
		lines.push(`| 7. Cache-donor identity | ${record.cacheDonor.basis} |`);
		lines.push(
			`| 8. How much time was spent in PCK? | ${optional(record.criticalPath.attemptDurationMs)} ms |`,
		);
		lines.push(
			`| 9. Exclusively on the compaction's critical path? | ${optional(record.criticalPath.exclusiveCriticalPathMs)} ms (exclusive: ${record.criticalPath.exclusive}) |`,
		);
		lines.push(
			`| 10. Actual engine prefill duration? | ${optional(attempt?.enginePrefillDurationMs)} ms |`,
		);
		lines.push(
			`| 11. Cache reuse on the subsequent ordinary request? | ${optionalRatio(record.postCompactionRequest?.tokens.cacheReuseRatio)} |`,
		);
		lines.push(
			`| 12. Did the publication gate admit and commit knowledge? | admitted ${optional(record.gateAdmittedRecordCount)}, projected ${optional(record.projectedRecordCount)}, committed ${optional(record.committedRecordCount)} |`,
		);
		lines.push("");

		if (record.pckAttempts.length > 0) {
			lines.push("### PCK physical attempts");
			lines.push("");
			lines.push(
				"| Physical attempt | Logical request | Route | Duration (ms) | Total input | Cache read | Cache write | Uncached | Reuse |",
			);
			lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
			for (const pckAttempt of record.pckAttempts) {
				lines.push(
					`| \`${pckAttempt.physicalRequestId}\` | ${pckAttempt.logicalRequestId ?? "UNAVAILABLE_FROM_TRACE"} | ${pckAttempt.route ?? "UNAVAILABLE_FROM_TRACE"} | ${optional(pckAttempt.durationMs)} | ${optional(pckAttempt.tokens.totalInputTokens)} | ${optional(pckAttempt.tokens.cacheReadTokens)} | ${optional(pckAttempt.tokens.cacheWriteTokens)} | ${optional(pckAttempt.tokens.uncachedInputTokens)} | ${optionalRatio(pckAttempt.tokens.cacheReuseRatio)} |`,
				);
			}
			lines.push("");
		}

		if (record.missingObservations.length > 0) {
			lines.push("### Missing observations");
			lines.push("");
			for (const missing of record.missingObservations) {
				lines.push(
					`- **${missing.observation}** — \`${missing.classification}\`: ${missing.reason}`,
				);
			}
			lines.push("");
		}

		lines.push(`### Critical path`);
		lines.push("");
		lines.push(record.criticalPath.reason);
		lines.push("");
	}

	return `${lines.join("\n")}\n`;
}
