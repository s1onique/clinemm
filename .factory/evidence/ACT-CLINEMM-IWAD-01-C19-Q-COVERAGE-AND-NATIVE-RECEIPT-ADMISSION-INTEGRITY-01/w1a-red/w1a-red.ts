/**
 * ACT-CLINEMM-IWAD-01-C19 — W1a EXECUTABLE RED.
 *
 * Runs the UNCHANGED C18 validator seams against the ACTUAL C18 evidence bytes
 * (read-only) and records the reproduced P0/P1 defects. SYNTHETIC fixtures over
 * REAL artifact bytes; no canonical evidence is written here and C18 is never
 * claimed finally accepted (it was COMPOSED_INCOMPLETE).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
	IWAD01_C18_EXECUTED_PHASES,
	IWAD01_EXPECTED_EXECUTION_COUNTS,
	IWAD01_PHASE_ARTIFACT_FILES,
	type Iwad01ComposedPhaseId,
} from "../../../../tools/formal-verification/verification/iwad01.composed.campaign.ts";
import {
	commandPopulationFailures,
	semanticArtifactFailures,
} from "../../../../tools/formal-verification/status/iwad01.composed.receipt.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../../..");

const C18_ROOT =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01/invocation-76ae63277a7b";

const sha256 = (content: string): string =>
	createHash("sha256").update(content, "utf8").digest("hex");

const receiptText = readFileSync(join(REPO_ROOT, C18_ROOT, "campaign-receipt.json"), "utf8");
const receipt = JSON.parse(receiptText) as {
	phases: Array<{
		phaseId: string;
		status: string;
		commands: Array<{ argv: string[]; cwd: string | null; exit: number | null }>;
	}>;
};

/** Real (read-only) evidence view over the ACTUAL C18 artifact bytes. */
const overrides = new Map<string, string>();
const realEvidence = {
	readText(rel: string): string | null {
		const o = overrides.get(rel);
		if (o !== undefined) return o;
		const abs = join(REPO_ROOT, rel);
		try {
			return existsSync(abs) ? readFileSync(abs, "utf8") : null;
		} catch {
			return null;
		}
	},
	sha256(rel: string): string | null {
		const o = overrides.get(rel);
		if (o !== undefined) return sha256(o);
		const t = realEvidence.readText(rel);
		return t === null ? null : sha256(t);
	},
};

/** Actual C18 phase -> declared artifact file -> repo-relative path map. */
const byPhase = new Map<Iwad01ComposedPhaseId, Map<string, string>>();
for (const phaseId of IWAD01_C18_EXECUTED_PHASES) {
	const m = new Map<string, string>();
	for (const f of IWAD01_PHASE_ARTIFACT_FILES[phaseId]) {
		m.set(f, `${C18_ROOT}/phases/${phaseId}/${f}`);
	}
	byPhase.set(phaseId, m);
}

const report: Record<string, unknown> = {
	act: "ACT-CLINEMM-IWAD-01-C19-Q-COVERAGE-AND-NATIVE-RECEIPT-ADMISSION-INTEGRITY-01",
	label: "SYNTHETIC_RED_FIXTURE_OVER_ACTUAL_C18_ARTIFACT_BYTES",
	c18FinalAcceptanceClaimed: false,
	c18RecordedVerdict: "COMPOSED_INCOMPLETE",
	seams: {},
};

// ---------------------------------------------------------------------------
// RED-1: absent Q01..Q12 rows in the ACTUAL C18 q-coverage.json are NOT refused.
// ---------------------------------------------------------------------------
const qCoveragePath = `${C18_ROOT}/phases/CORRESPONDENCE_WITNESS/q-coverage.json`;
const qParsed = JSON.parse(readFileSync(join(REPO_ROOT, qCoveragePath), "utf8")) as Record<string, unknown>;
const baselineSemantic = semanticArtifactFailures(byPhase, realEvidence);

(report.seams as Record<string, unknown>)["RED-1_absent_q_rows_not_refused"] = {
	unchanged_seam: "semanticArtifactFailures (iwad01.composed.receipt.ts)",
	actual_c18_q_coverage_schema: qParsed.schema,
	actual_c18_q_coverage_keys: Object.keys(qParsed),
	actual_c18_q_rows_present: Array.isArray(qParsed.q) ? (qParsed.q as unknown[]).length : 0,
	missing_evidence_required: "Q01..Q12 rows (absent from the actual C18 artifact)",
	observed_semantic_failures: baselineSemantic,
	refused: baselineSemantic.length > 0,
	DEFECT:
		"no refusal: the actual C18 q-coverage.json carries no Q01..Q12 rows at all and semanticArtifactFailures reports zero reasons",
};

// ---------------------------------------------------------------------------
// RED-2: load-bearing corruption of ORACLE_GENERATION / CORRESPONDENCE_WITNESS
//        artifacts under a CONSISTENT recomputed digest is NOT refused.
// ---------------------------------------------------------------------------
const corruptOracle = `${C18_ROOT}/phases/ORACLE_GENERATION/c6-measured.oracle.txt`;
const corruptAdmission = `${C18_ROOT}/phases/CORRESPONDENCE_WITNESS/c7-admission.receipt.json`;
const corruptSummary = `${C18_ROOT}/phases/CORRESPONDENCE_WITNESS/summary.json`;

const originalOracle = readFileSync(join(REPO_ROOT, corruptOracle), "utf8");
const originalAdmission = readFileSync(join(REPO_ROOT, corruptAdmission), "utf8");
const originalSummary = readFileSync(join(REPO_ROOT, corruptSummary), "utf8");

const mutatedOracle = originalOracle.replace(/^C6ROW\|.*$/m, "C6ROW|id=CORRUPTED-ROW|value=TAMPERED");
const mutatedAdmission = originalAdmission.replace(/"status":\s*"GREEN"/, '"status": "RED"');
const mutatedSummary = originalSummary.replace(/"status":\s*"PASS"/, '"status": "FAIL"');

overrides.set(corruptOracle, mutatedOracle);
overrides.set(corruptAdmission, mutatedAdmission);
overrides.set(corruptSummary, mutatedSummary);
const corruptedSemantic = semanticArtifactFailures(byPhase, realEvidence);

(report.seams as Record<string, unknown>)["RED-2_corrupted_phase_artifacts_not_refused"] = {
	unchanged_seam: "semanticArtifactFailures (iwad01.composed.receipt.ts)",
	mutations: {
		oracle_row_replaced: sha256(originalOracle) !== sha256(mutatedOracle),
		admission_status_flipped_to_RED: mutatedAdmission !== originalAdmission,
		correspondence_summary_status_flipped_to_FAIL: mutatedSummary !== originalSummary,
	},
	digest_consistency:
		"the evidence view sha256() is derived from the mutated bytes (consistent, recomputed)",
	observed_semantic_failures: corruptedSemantic,
	refused: corruptedSemantic.length > 0,
	DEFECT:
		"no refusal: semanticArtifactFailures reads ONLY MODEL_VERIFY_AUDIT artifacts, so ORACLE_GENERATION and CORRESPONDENCE_WITNESS corruption is invisible to it",
};
overrides.clear();

// ---------------------------------------------------------------------------
// RED-3: middle-argv substitution that keeps first arg + last basename EVADES
//        the command roster gate.
// ---------------------------------------------------------------------------
const byPhaseId = new Map(receipt.phases.map((p) => [p.phaseId, p] as const));
const oracleCommands = byPhaseId.get("ORACLE_GENERATION")!.commands;

const actualRosterVerdict = commandPopulationFailures(
	"ORACLE_GENERATION",
	oracleCommands as unknown as Record<string, unknown>[],
);

const substituted = oracleCommands.map((c) => ({ ...c, argv: [...c.argv] }));
const genIndex = substituted.findIndex((c) =>
	c.argv[1]?.endsWith("iwad01c6.oracle-harness-generator.ts"),
);
const gen = substituted[genIndex]!;
const originalMiddle = gen.argv[2]!;
gen.argv[2] = "/tmp/FOREIGN-OUTSIDE-INVOCATION/substituted.harness.dfy";
const cwdSubstituted = substituted.map((c) => ({ ...c, cwd: "/tmp" }));
const executableSubstituted = substituted.map((c) => ({
	...c,
	argv: ["/tmp/not-bun", ...c.argv.slice(1)],
}));

const verdictMiddle = commandPopulationFailures(
	"ORACLE_GENERATION",
	substituted as unknown as Record<string, unknown>[],
);
const verdictCwd = commandPopulationFailures(
	"ORACLE_GENERATION",
	cwdSubstituted as unknown as Record<string, unknown>[],
);
const verdictExec = commandPopulationFailures(
	"ORACLE_GENERATION",
	executableSubstituted as unknown as Record<string, unknown>[],
);

/** The exact projection the unchanged gate computes (argv[1] | last-arg basename). */
const rosterKeyOf = (c: { argv: string[] }): string =>
	`${c.argv[1] ?? ""}|${c.argv.length > 0 ? c.argv[c.argv.length - 1]!.split("/").pop()! : ""}`;

const keysBefore = oracleCommands.map(rosterKeyOf);
const keysAfterMiddle = substituted.map(rosterKeyOf);
const keysAfterCwd = cwdSubstituted.map(rosterKeyOf);
const keysAfterExec = executableSubstituted.map(rosterKeyOf);

(report.seams as Record<string, unknown>)["RED-3_middle_argv_substitution_evades_command_roster"] = {
	unchanged_seam: "commandPopulationFailures (iwad01.composed.receipt.ts)",
	expected_population: IWAD01_EXPECTED_EXECUTION_COUNTS.ORACLE_GENERATION,
	actual_roster_failures: actualRosterVerdict,
	substituted_command_index: genIndex,
	original_middle_argv: originalMiddle,
	substituted_middle_argv: gen.argv[2],
	verdict_after_middle_substitution: verdictMiddle,
	verdict_after_cwd_substitution: verdictCwd,
	verdict_after_executable_substitution: verdictExec,
	refused_middle: verdictMiddle.length > 0,
	refused_cwd: verdictCwd.length > 0,
	refused_executable: verdictExec.length > 0,
	roster_key_projection_before: keysBefore,
	roster_key_projection_invariant_under_middle_substitution:
		JSON.stringify(keysBefore) === JSON.stringify(keysAfterMiddle),
	roster_key_projection_invariant_under_cwd_substitution:
		JSON.stringify(keysBefore) === JSON.stringify(keysAfterCwd),
	roster_key_projection_invariant_under_executable_substitution:
		JSON.stringify(keysBefore) === JSON.stringify(keysAfterExec),
	baseline_roster_already_failing_reason:
		"the DECLARED IWAD01_C18_COMMAND_ROSTER entry for index 5 uses `.js` where the ACTUAL recorded argv uses `.cjs` (compiled-oracle wrapper run), so the baseline projection already mismatches; the point of RED-3 is the INVARIANCE of the projection, which proves the gate cannot discriminate a middle-argv substitution at all",
	DEFECT:
		"middle-argv / cwd / executable substitution leaves the roster key projection IDENTICAL: only argv[1] and the last-arg basename are compared, so neither a substituted middle argv nor a foreign cwd nor a foreign executable can ever change the roster verdict",
};

// ---------------------------------------------------------------------------
// RED-4 (P1): the build summary regex reports false negatives for the ACTUAL
//             C18 build counts (2/2/6/1 verified, 0 errors).
// ---------------------------------------------------------------------------
const buildLogs: Record<string, string> = {};
for (const tag of ["c6-measured", "c6-supplemental", "c7-f4", "c15-runtime"]) {
	buildLogs[tag] = readFileSync(
		join(REPO_ROOT, `${C18_ROOT}/phases/ORACLE_GENERATION/${tag}.build.log`),
		"utf8",
	);
}
const legacyRegex = /1 verified, 0 errors/;
const observedCounts = Object.fromEntries(
	Object.entries(buildLogs).map(([tag, log]) => {
		const m = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(log);
		return [
			tag,
			{
				observed_verified: m ? Number(m[1]) : null,
				observed_errors: m ? Number(m[2]) : null,
				legacy_buildVerified_regex: legacyRegex.test(log),
			},
		];
	}),
);

(report.seams as Record<string, unknown>)["RED-4_build_summary_false_negative"] = {
	unchanged_seam:
		"runIwad01OracleGenerationPhase buildVerified = /1 verified, 0 errors/.test(buildLog)",
	observed_counts: observedCounts,
	DEFECT:
		"buildVerified is false for the actual 2/2/6 verified builds: a universal /1 verified/ regex mis-reports successful builds",
};

const outPath = join(HERE, "w1a-red-result.json");
mkdirSync(HERE, { recursive: true });
writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
const seams = report.seams as Record<string, Record<string, unknown>>;
console.log(`W1a RED written to ${outPath}`);
console.log(
	JSON.stringify(
		{
			red1_refused: seams["RED-1_absent_q_rows_not_refused"]!.refused,
			red2_refused: seams["RED-2_corrupted_phase_artifacts_not_refused"]!.refused,
			red3_refused_middle:
				seams["RED-3_middle_argv_substitution_evades_command_roster"]!.refused_middle,
			red4_legacy_false_for_2: (
				(seams["RED-4_build_summary_false_negative"]!.observed_counts as Record<string, Record<string, unknown>>)[
					"c6-measured"
				]!
			).legacy_buildVerified_regex,
		},
		null,
		2,
	),
);
