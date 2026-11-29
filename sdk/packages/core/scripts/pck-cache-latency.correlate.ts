/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The OFFLINE correlator's command entry point.
 *
 * ## What it does
 *
 * It reads the EXISTING capture artifacts and writes:
 *
 *   - a compact JSON receipt (`correlation-receipt.json`), and
 *   - a human-readable report (`correlation-report.md`).
 *
 * ## What it does NOT do
 *
 * It captures nothing. It installs no probe. It changes no production
 * behaviour. It reaches no network. It only READS files the operator
 * already has.
 *
 * ## Usage
 *
 *   bun scripts/pck-cache-latency.correlate.ts <output-dir> \
 *     [--pck-capture-dir <dir>] \
 *     [--usage-dir <dir>] \
 *     [--latency-trace <file>]
 *
 * The default capture directories are the ones the production
 * instrumentation writes to:
 *
 *   - `~/.cline/data/pck-prefix-capture`
 *   - `~/.cline/data/usage-observability`
 *
 * The Round C latency trace has no fixed location — the extension
 * dumps it into its own global storage directory — so it is named
 * explicitly.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadArtifacts } from "../src/observability/pck-cache-latency/artifact-loader";
import { correlate } from "../src/observability/pck-cache-latency/correlator";
import { renderCorrelationReport } from "../src/observability/pck-cache-latency/report";

/**
 * Read a `--flag value` pair from the arguments.
 */
function readOption(args: readonly string[], flag: string): string | undefined {
	const index = args.indexOf(flag);
	if (index < 0 || index + 1 >= args.length) {
		return undefined;
	}
	return args[index + 1];
}

const args = process.argv.slice(2);
const outputDir = args[0];
if (outputDir === undefined) {
	process.stderr.write(
		"usage: bun scripts/pck-cache-latency.correlate.ts <output-dir> " +
			"[--pck-capture-dir <dir>] [--usage-dir <dir>] [--latency-trace <file>]\n",
	);
	process.exit(2);
}

const home = process.env.HOME ?? homedir();
const pckCaptureDir =
	readOption(args, "--pck-capture-dir") ??
	join(home, ".cline", "data", "pck-prefix-capture");
const usageObservabilityDir =
	readOption(args, "--usage-dir") ??
	join(home, ".cline", "data", "usage-observability");
const latencyTraceFile = readOption(args, "--latency-trace");

const artifacts = loadArtifacts({
	pckCaptureDir,
	usageObservabilityDir,
	...(latencyTraceFile !== undefined ? { latencyTraceFile } : {}),
});

const receipt = correlate({
	decisions: artifacts.decisions,
	requests: artifacts.requests,
	evidenceKind: "LIVE",
});

mkdirSync(outputDir, { recursive: true });
writeFileSync(
	join(outputDir, "correlation-receipt.json"),
	`${JSON.stringify(receipt, null, 2)}\n`,
	"utf8",
);
writeFileSync(
	join(outputDir, "correlation-report.md"),
	renderCorrelationReport(receipt),
	"utf8",
);

process.stdout.write(
	`wrote ${receipt.decisionCount} decision record(s) to ${outputDir}\n`,
);
if (artifacts.unreadableFileCount > 0) {
	process.stdout.write(
		`${artifacts.unreadableFileCount} capture artifact(s) could not be read:\n`,
	);
	for (const reason of artifacts.unreadableReasons) {
		process.stdout.write(`  - ${reason}\n`);
	}
}
