/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 * (CORRECTION-01)
 *
 * The END-TO-END CLI qualification.
 *
 * ## What this file proves
 *
 * It runs the ACTUAL command entry point and reads the ACTUAL machine
 * readable output:
 *
 *   - a SYNTHETIC bundle stays SYNTHETIC all the way through the CLI
 *     (the reproduced defect D1 classified a synthetic bundle LIVE);
 *   - a bundle with NO operator manifest is UNVERIFIED — the safe
 *     default — and is never classified LIVE by the CLI itself;
 *   - a bundle becomes LIVE only when the operator's manifest
 *     establishes the installed extension, the capture session, the
 *     configuration and the digest of every artifact;
 *   - the loader's read and parse failures are preserved in the
 *     machine-readable output, and an incomplete bundle cannot carry
 *     an unqualified complete correlation claim.
 *
 * Every fixture is SYNTHETIC.
 */

import { spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { digestDirectory, digestFile } from "./artifact-loader";

const roots: string[] = [];

afterEach(() => {
	for (const root of roots.splice(0)) {
		rmSync(root, { recursive: true, force: true });
	}
});

/**
 * The command entry point under qualification.
 */
const CLI = join(
	fileURLToPath(new URL(".", import.meta.url)),
	"..",
	"..",
	"..",
	"scripts",
	"pck-cache-latency.correlate.ts",
);

/**
 * Resolve the bun binary.
 */
function resolveBun(): string {
	const candidates = [
		process.env.BUN_INSTALL !== undefined
			? join(process.env.BUN_INSTALL, "bin", "bun")
			: undefined,
		join(homedir(), ".bun", "bin", "bun"),
		"bun",
	].filter((candidate): candidate is string => candidate !== undefined);
	for (const candidate of candidates) {
		const probe = spawnSync(candidate, ["--version"], { encoding: "utf8" });
		if (probe.status === 0) {
			return candidate;
		}
	}
	throw new Error("the bun runtime was not found");
}

/**
 * Create a SYNTHETIC bundle and run the CLI over it.
 */
function runCli(options: {
	readonly manifest?: Record<string, unknown>;
	readonly pckLines?: readonly Record<string, unknown>[];
	readonly pckCaptureDirMissing?: boolean;
}): {
	readonly status: number;
	readonly stdout: string;
	readonly receipt: {
		evidenceKind: string;
		decisionCount: number;
		inputQualification: {
			complete: boolean;
			loaderFailureCount: number;
			loaderFailureReasons: string[];
		};
	};
	readonly report: string;
} {
	const root = mkdtempSync(join(tmpdir(), "pck-cli-"));
	roots.push(root);
	const pckCaptureDir = join(root, "pck");
	const usageObservabilityDir = join(root, "usage");
	const outDir = join(root, "out");
	mkdirSync(pckCaptureDir, { recursive: true });
	mkdirSync(usageObservabilityDir, { recursive: true });
	writeFileSync(
		join(pckCaptureDir, "pck-prefix-capture.jsonl"),
		options.pckLines === undefined
			? ""
			: `${options.pckLines.map((line) => JSON.stringify(line)).join("\n")}\n`,
		"utf8",
	);
	const latencyTraceFile = join(root, "roundc-latency-trace.json");
	writeFileSync(
		latencyTraceFile,
		`${JSON.stringify({ schema: "cline.roundc-latency-trace.v1", events: [] })}\n`,
		"utf8",
	);

	const args = [
		CLI,
		outDir,
		"--pck-capture-dir",
		options.pckCaptureDirMissing === true
			? join(root, "no-such-capture")
			: pckCaptureDir,
		"--usage-dir",
		usageObservabilityDir,
		"--latency-trace",
		latencyTraceFile,
	];
	if (options.manifest !== undefined) {
		const manifestFile = join(root, "manifest.json");
		writeFileSync(
			manifestFile,
			`${JSON.stringify(options.manifest)}\n`,
			"utf8",
		);
		args.push("--manifest", manifestFile);
	}

	const result = spawnSync(resolveBun(), args, { encoding: "utf8" });
	const receipt = JSON.parse(
		readFileSync(join(outDir, "correlation-receipt.json"), "utf8"),
	) as {
		evidenceKind: string;
		decisionCount: number;
		inputQualification: {
			complete: boolean;
			loaderFailureCount: number;
			loaderFailureReasons: string[];
		};
	};
	return {
		status: result.status ?? -1,
		stdout: result.stdout,
		receipt,
		report: readFileSync(join(outDir, "correlation-report.md"), "utf8"),
	};
}

describe("the correlator CLI (SYNTHETIC)", () => {
	it("D1: a SYNTHETIC bundle stays SYNTHETIC through the actual CLI", () => {
		const result = runCli({
			manifest: {
				schemaVersion: 1,
				bundleKind: "SYNTHETIC",
				installedExtension: { id: "claude-dev", version: "0.0.0" },
				captureSessionId: "session-synthetic",
				configuration: { CLINEMM_PCK_PREFIX_CAPTURE: "1" },
			},
		});
		expect(result.status).toBe(0);
		expect(result.receipt.evidenceKind).toBe("SYNTHETIC");
		expect(result.stdout).toContain("evidence kind: SYNTHETIC");
		expect(result.report).toContain("Evidence kind: **SYNTHETIC**");
	});

	it("never classifies a bundle LIVE without an operator manifest", () => {
		const result = runCli({});
		expect(result.status).toBe(0);
		expect(result.receipt.evidenceKind).toBe("UNVERIFIED");
		expect(result.receipt.inputQualification.complete).toBe(false);
		expect(result.stdout).toContain("evidence kind: UNVERIFIED");
	});

	it("refuses to classify a bundle LIVE when the manifest is incomplete", () => {
		const result = runCli({
			manifest: {
				schemaVersion: 1,
				bundleKind: "LIVE",
				installedExtension: { id: "claude-dev" },
			},
		});
		expect(result.receipt.evidenceKind).toBe("UNVERIFIED");
		expect(result.receipt.inputQualification.complete).toBe(false);
	});

	it("preserves the loader failures in the machine-readable output", () => {
		const result = runCli({
			pckCaptureDirMissing: true,
			manifest: {
				schemaVersion: 1,
				bundleKind: "SYNTHETIC",
			},
		});
		expect(
			result.receipt.inputQualification.loaderFailureCount,
		).toBeGreaterThan(0);
		expect(
			result.receipt.inputQualification.loaderFailureReasons.length,
		).toBeGreaterThan(0);
		// An incomplete bundle cannot carry an unqualified complete
		// correlation claim.
		expect(result.receipt.inputQualification.complete).toBe(false);
		expect(result.report).toContain("Input bundle complete: **NO**");
	});

	it("classifies a bundle LIVE only when the operator's manifest establishes it", () => {
		const root = mkdtempSync(join(tmpdir(), "pck-cli-live-"));
		roots.push(root);
		const pckCaptureDir = join(root, "pck");
		const usageObservabilityDir = join(root, "usage");
		mkdirSync(pckCaptureDir, { recursive: true });
		mkdirSync(usageObservabilityDir, { recursive: true });
		writeFileSync(join(pckCaptureDir, "pck-prefix-capture.jsonl"), "", "utf8");
		const latencyTraceFile = join(root, "roundc-latency-trace.json");
		writeFileSync(
			latencyTraceFile,
			`${JSON.stringify({ schema: "cline.roundc-latency-trace.v1", events: [] })}\n`,
			"utf8",
		);
		const outDir = join(root, "out");
		const manifestFile = join(root, "manifest.json");
		writeFileSync(
			manifestFile,
			`${JSON.stringify({
				schemaVersion: 1,
				bundleKind: "LIVE",
				installedExtension: { id: "claude-dev", version: "1.2.3" },
				captureSessionId: "session-live",
				configuration: { CLINEMM_PCK_PREFIX_CAPTURE: "1" },
				artifacts: {
					pckPrefixCapture: {
						sha256: digestFile(join(pckCaptureDir, "pck-prefix-capture.jsonl")),
					},
					usageObservability: {
						sha256: digestDirectory(usageObservabilityDir),
					},
					latencyTrace: { sha256: digestFile(latencyTraceFile) },
				},
			})}\n`,
			"utf8",
		);
		const result = spawnSync(
			resolveBun(),
			[
				CLI,
				outDir,
				"--pck-capture-dir",
				pckCaptureDir,
				"--usage-dir",
				usageObservabilityDir,
				"--latency-trace",
				latencyTraceFile,
				"--manifest",
				manifestFile,
			],
			{ encoding: "utf8" },
		);
		expect(result.status).toBe(0);
		const receipt = JSON.parse(
			readFileSync(join(outDir, "correlation-receipt.json"), "utf8"),
		) as { evidenceKind: string };
		expect(receipt.evidenceKind).toBe("LIVE");
	});
});
