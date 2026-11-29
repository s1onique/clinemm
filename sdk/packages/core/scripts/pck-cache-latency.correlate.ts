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
 * ## The EVIDENCE discipline
 *
 * The receipt's evidence kind comes from the operator's input
 * manifest, and from NOTHING else:
 *
 *   - no manifest → UNVERIFIED (the safe default);
 *   - a manifest that declares SYNTHETIC → SYNTHETIC;
 *   - a manifest that declares LIVE → LIVE only when it establishes
 *     the installed extension, the capture session, the configuration
 *     and the digest of every artifact in the bundle.
 *
 * The CLI never classifies a bundle LIVE on its own.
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
 *     [--latency-trace <file>] \
 *     [--manifest <file>]
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
	digestDirectory,
	digestFile,
	loadArtifacts,
} from "../src/observability/pck-cache-latency/artifact-loader";
import { correlate } from "../src/observability/pck-cache-latency/correlator";
import {
	type ReadArtifact,
	readInputManifest,
	resolveProvenance,
} from "../src/observability/pck-cache-latency/provenance";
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
			"[--pck-capture-dir <dir>] [--usage-dir <dir>] " +
			"[--latency-trace <file>] [--manifest <file>]\n",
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
const manifestFile = readOption(args, "--manifest");

const { manifest, failure: manifestFailure } = readInputManifest(manifestFile);

const artifacts = loadArtifacts({
	pckCaptureDir,
	usageObservabilityDir,
	...(latencyTraceFile !== undefined ? { latencyTraceFile } : {}),
});

// The artifacts the bundle ACTUALLY contains, with their measured
// digests. Only these can be classified LIVE.
const readArtifacts: ReadArtifact[] = [];
const pckDigest = digestFile(join(pckCaptureDir, "pck-prefix-capture.jsonl"));
if (pckDigest !== undefined) {
	readArtifacts.push({
		slot: "pckPrefixCapture",
		path: join(pckCaptureDir, "pck-prefix-capture.jsonl"),
		sha256: pckDigest,
	});
}
const usageDigest = digestDirectory(usageObservabilityDir);
if (usageDigest !== undefined) {
	readArtifacts.push({
		slot: "usageObservability",
		path: usageObservabilityDir,
		sha256: usageDigest,
	});
}
if (latencyTraceFile !== undefined) {
	const traceDigest = digestFile(latencyTraceFile);
	if (traceDigest !== undefined) {
		readArtifacts.push({
			slot: "latencyTrace",
			path: latencyTraceFile,
			sha256: traceDigest,
		});
	}
}

const provenance = resolveProvenance({
	...(manifest !== undefined ? { manifest } : {}),
	artifacts: readArtifacts,
});

const loaderFailures = [...artifacts.unreadableReasons];
if (manifestFailure !== undefined) {
	loaderFailures.push(manifestFailure);
}
const qualification = {
	evidenceKind: provenance.evidenceKind,
	complete: provenance.complete && loaderFailures.length === 0,
	provenance: provenance.provenance,
	reasons: [
		...provenance.reasons,
		...(artifacts.absentCaptures.length > 0
			? [
					`the following captures were requested but absent: ${artifacts.absentCaptures.join(", ")}; their absence is an absence of evidence, not evidence of non-execution`,
				]
			: []),
	],
	loaderFailureCount: loaderFailures.length,
	loaderFailureReasons: loaderFailures,
} as const;

const receipt = correlate({
	decisions: artifacts.decisions,
	requests: artifacts.requests,
	evidenceKind: provenance.evidenceKind,
	qualification,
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
process.stdout.write(`evidence kind: ${receipt.evidenceKind}\n`);
process.stdout.write(
	`input bundle complete: ${receipt.inputQualification.complete ? "yes" : "no"}\n`,
);
if (loaderFailures.length > 0) {
	process.stdout.write(
		`${loaderFailures.length} capture artifact(s) could not be read:\n`,
	);
	for (const reason of loaderFailures) {
		process.stdout.write(`  - ${reason}\n`);
	}
}
