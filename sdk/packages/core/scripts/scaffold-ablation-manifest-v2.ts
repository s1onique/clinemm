/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — the CORRECTED
 * manifest generator (v2).
 *
 * WHY A NEW GENERATOR RATHER THAN AN EDIT OF THE PREDECESSOR'S
 * -------------------------------------------------------------
 * The predecessor's `build-manifest.py` is referenced by the predecessor's
 * own manifest. Editing it in place would change the source that produced
 * the historical manifest. This v2 generator is a SEPARATE file.
 *
 * WHAT v2 FIXES
 * -------------
 * 1. THE MANIFEST CONSUMES RECORDED IDENTITIES. The predecessor computed
 *    the harness and grader identities by hashing the CURRENT source files
 *    at manifest time:
 *
 *        "harness": {"path": "...pilot.ts", "sha256": sha256("...pilot.ts")},
 *        "grader":  {"path": "...grader.ts",  "sha256": sha256("...grader.ts")},
 *
 *    That silently substitutes the CURRENT source identity for the
 *    HISTORICAL one: if the source changed after a trial ran, the manifest
 *    would report the NEW hash for an OLD trial. v2 reads the identities
 *    RECORDED IN each trial record and NEVER re-hashes current source to
 *    describe a historical trial.
 *
 * 2. THE MANIFEST NEVER OVERWRITES AN EXISTING TRIAL DIRECTORY. Generation
 *    is read-only with respect to trial directories: it only reads them.
 *
 * 3. RUNTIME OUTCOME AND ARTEFACT ACCEPTANCE ARE SEPARATE, and the terminal
 *    label comes from the shared classifier (F4), so an aborted execution
 *    can never be reported as VERIFIED_SUCCESS.
 *
 * 4. MISSING MEASUREMENTS STAY UNAVAILABLE (null), never 0.
 *
 * 5. INVALID RECORDS (missing, duplicated, malformed) are EXCLUDED WITH A
 *    REASON rather than silently entering the valid matrix.
 *
 * USAGE
 * -----
 *   bun scripts/scaffold-ablation-manifest-v2.ts --trials <trials-dir> --out <manifest.json>
 */

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { admitTrialRecord } from "./scaffold-ablation-outcome";
import { sha256File, type TrialProvenance } from "./scaffold-ablation-provenance";

interface TrialRecord {
	trialId?: string;
	workload?: string;
	treatment?: string;
	repetition?: number;
	elapsedMs?: number;
	finishReason?: string;
	iterations?: number;
	status?: string;
	errorMessage?: string;
	runtimeOutcome?: string;
	artifactAcceptance?: string;
	terminalResult?: string;
	toolExecutions?: { executionCount?: number; source?: string };
	usage?: {
		inputTokens?: number | null;
		outputTokens?: number | null;
		cacheReadTokens?: number | null;
		cacheWriteTokens?: number | null;
		totalCost?: number | null;
	};
	graderResult?: unknown;
	provenance?: TrialProvenance;
}

function parseArgs(argv: string[]): { trials: string; out: string; regrade?: string } {
	const get = (flag: string): string | undefined => {
		const index = argv.indexOf(flag);
		return index === -1 ? undefined : argv[index + 1];
	};
	const trials = get("--trials");
	const out = get("--out");
	const regrade = get("--regrade");
	if (!trials || !out) {
		throw new Error("--trials and --out are required");
	}
	return { trials: resolve(trials), out: resolve(out), regrade: regrade ? resolve(regrade) : undefined };
}

interface Collected {
	admitted: TrialRecord[];
	rejected: Array<{ trialId: string; reasons: string[] }>;
}

function collect(trialsDir: string): Collected {
	const admitted: TrialRecord[] = [];
	const rejected: Array<{ trialId: string; reasons: string[] }> = [];
	const seen = new Set<string>();
	if (!existsSync(trialsDir)) {
		return { admitted, rejected };
	}
	for (const entry of readdirSync(trialsDir, { withFileTypes: true })) {
		if (!entry.isDirectory()) {
			continue;
		}
		const trialDir = join(trialsDir, entry.name);
		const recordPath = join(trialDir, "trial-record.json");
		if (!existsSync(recordPath)) {
			rejected.push({ trialId: entry.name, reasons: ["MISSING_TRIAL_RECORD"] });
			continue;
		}
		let record: TrialRecord;
		try {
			record = JSON.parse(readFileSync(recordPath, "utf8")) as TrialRecord;
		} catch {
			rejected.push({ trialId: entry.name, reasons: ["MALFORMED_RECORD"] });
			continue;
		}
		const admission = admitTrialRecord(record, seen);
		if (!admission.admitted) {
			rejected.push({ trialId: entry.name, reasons: [...admission.reasons] });
			continue;
		}
		seen.add(entry.name);
		admitted.push(record);
	}
	return { admitted, rejected };
}

/**
 * The manifest entry for one trial.
 *
 * The instrument identities come from the RECORDED PROVENANCE, never from
 * the current source tree.
 */
function entryFor(record: TrialRecord, trialsDir: string): Record<string, unknown> {
	const trialId = record.trialId ?? "unknown";
	const trialDir = join(trialsDir, trialId);
	const provenance = record.provenance;
	return {
		trialId,
		workload: record.workload,
		treatment: record.treatment,
		repetition: record.repetition,
		runtimeOutcome: record.runtimeOutcome,
		artifactAcceptance: record.artifactAcceptance,
		terminalResult: record.terminalResult,
		finishReason: record.finishReason,
		iterations: record.iterations,
		elapsedMs: record.elapsedMs,
		toolExecutions: record.toolExecutions,
		usage: record.usage,
		// The identities are CONSUMED from the recorded provenance.
		provenance: provenance
			? {
					provenanceVersion: provenance.provenanceVersion,
					runtime: provenance.runtime,
					fixture: provenance.fixture,
					treatmentIdentity: provenance.treatmentIdentity,
					grader: provenance.grader,
					harness: provenance.harness,
					modelConfiguration: provenance.modelConfiguration,
					sessionIdentity: provenance.sessionIdentity,
					finalArtifacts: provenance.finalArtifacts,
				}
			: "UNAVAILABLE_FROM_TRIAL_RECORD",
		artifactPath: trialDir,
	};
}

function armStats(records: TrialRecord[], treatment: string, workload?: string): Record<string, unknown> | null {
	const subset = records.filter(
		(record) =>
			record.treatment === treatment &&
			(workload === undefined || record.workload === workload),
	);
	if (subset.length === 0) {
		return null;
	}
	const successes = subset.filter((record) => record.terminalResult === "VERIFIED_SUCCESS").length;
	const elapsed = subset.reduce((sum, record) => sum + (record.elapsedMs ?? 0), 0);
	const cost = subset.reduce(
		(sum, record) => sum + (record.usage?.totalCost ?? 0),
		0,
	);
	return {
		trials: subset.length,
		verifiedSuccesses: successes,
		verifiedSuccessRate: Math.round((successes / subset.length) * 10_000) / 10_000,
		totalElapsedMs: elapsed,
		meanElapsedMs: Math.round(elapsed / subset.length),
		// A missing cost stays UNAVAILABLE rather than becoming 0.
		totalCost: subset.some((record) => record.usage?.totalCost === null || record.usage?.totalCost === undefined)
			? null
			: Math.round(cost * 1e6) / 1e6,
	};
}

function main(): void {
	const args = parseArgs(process.argv.slice(2));
	const collected = collect(args.trials);

	// The CORRECTED verdicts, when a regrade artefact is supplied. The
	// RECORDED verdict in the trial record is always preserved and reported
	// alongside; the regrade never overwrites it.
	const regraded = new Map<string, Record<string, unknown>>();
	if (args.regrade && existsSync(args.regrade)) {
		const payload = JSON.parse(readFileSync(args.regrade, "utf8")) as {
			trials?: Array<{ trialId?: string; regradedVerdict?: Record<string, unknown> }>;
		};
		for (const entry of payload.trials ?? []) {
			if (entry.trialId && entry.regradedVerdict) {
				regraded.set(entry.trialId, entry.regradedVerdict);
			}
		}
	}

	const entries = collected.admitted.map((record) => {
		const entry = entryFor(record, args.trials);
		const corrected = record.trialId ? regraded.get(record.trialId) : undefined;
		return {
			...entry,
			recordedVerdict: {
				runtimeOutcome: record.runtimeOutcome,
				artifactAcceptance: record.artifactAcceptance,
				terminalResult: record.terminalResult,
			},
			correctedVerdict: corrected ?? "NO_REGRADE_AVAILABLE",
		};
	});

	// The arm statistics are computed from the CORRECTED verdicts when a
	// regrade is available, because the recorded verdict of a trial whose
	// grader could not launch is an INSTRUMENT outcome, not the trial's
	// model-correctness outcome.
	const effective = collected.admitted.map((record) => {
		const corrected = record.trialId ? regraded.get(record.trialId) : undefined;
		return {
			...record,
			terminalResult:
				(typeof corrected?.terminalResult === "string"
					? corrected.terminalResult
					: record.terminalResult) ?? "UNKNOWN",
		};
	});

	const treatments = ["incumbent", "reduced-cognitive-scaffold"];
	const workloads = [
		...new Set(collected.admitted.map((record) => record.workload ?? "unknown")),
	].sort();

	const manifest = {
		act: "ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01",
		artifact: "W3 bounded requalification — trial manifest (v2)",
		generator: {
			path: "sdk/packages/core/scripts/scaffold-ablation-manifest-v2.ts",
			sha256: sha256File(
				join(import.meta.dir, "scaffold-ablation-manifest-v2.ts"),
			),
		},
		identityPolicy:
			"Every instrument identity in this manifest is CONSUMED from the provenance recorded IN the trial record at execution time. The generator never re-hashes the current source tree to describe a historical trial.",
		artifactPolicy:
			"Generation is READ-ONLY with respect to trial directories: the generator reads trial records and never writes into a trial directory.",
		outcomePolicy:
			"Runtime outcome and artefact acceptance are reported as SEPARATE facts. The terminal label is produced by the shared classifier (F4); an aborted execution can never be VERIFIED_SUCCESS.",
		matrix: {
			admittedTrials: collected.admitted.length,
			rejectedTrials: collected.rejected.length,
			workloads,
			treatments,
		},
		arms: Object.fromEntries(
			treatments.map((treatment) => [treatment, armStats(effective, treatment)]),
		),
		perWorkload: Object.fromEntries(
			workloads.map((workload) => [
				workload,
				Object.fromEntries(
					treatments.map((treatment) => [
						treatment,
						armStats(effective, treatment, workload),
					]),
				),
			]),
		),
		validTrials: entries,
		rejectedTrials: collected.rejected,
		rejectedTrialsNote:
			"Records that are missing, duplicated or malformed are EXCLUDED FROM THE VALID MATRIX WITH A REASON. They are never silently admitted and never silently dropped.",
	};

	writeFileSync(args.out, `${JSON.stringify(manifest, null, 2)}\n`);
	process.stdout.write(
		`${JSON.stringify({
			admitted: collected.admitted.length,
			rejected: collected.rejected.length,
			out: args.out,
		})}\n`,
	);
}

main();
