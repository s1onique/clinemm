/**
 * ACT-CLINEMM-IWAD-01-C19 — W1c GREEN probe over the ACTUAL C18 artifact bytes.
 * Runs the NEW independent phase-specific semantic validators and the exact
 * command-descriptor comparison, first on unmodified C18 bytes and then on
 * CONSISTENT-DIGEST mutations. SYNTHETIC probe.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
	IWAD01_C18_EXECUTED_PHASES,
	IWAD01_PHASE_ARTIFACT_FILES,
	type Iwad01ComposedPhaseId,
} from "../../../../tools/formal-verification/verification/iwad01.composed.campaign.ts";
import {
	commandPopulationFailures,
	correspondenceWitnessFailures,
	oracleGenerationFailures,
	type Iwad01CommandContext,
} from "../../../../tools/formal-verification/status/iwad01.composed.receipt.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../../..");
const C18_ROOT =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01/invocation-76ae63277a7b";

const sha256 = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");
const overrides = new Map<string, string>();
const evidence = {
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
		const t = evidence.readText(rel);
		return t === null ? null : sha256(t);
	},
};

const byPhase = new Map<Iwad01ComposedPhaseId, Map<string, string>>();
for (const phaseId of IWAD01_C18_EXECUTED_PHASES) {
	const m = new Map<string, string>();
	for (const f of IWAD01_PHASE_ARTIFACT_FILES[phaseId]) {
		m.set(f, `${C18_ROOT}/phases/${phaseId}/${f}`);
	}
	byPhase.set(phaseId, m);
}

const receipt = JSON.parse(readFileSync(join(REPO_ROOT, C18_ROOT, "campaign-receipt.json"), "utf8")) as {
	toolchain: Record<string, { path?: string; realPath?: string }>;
	invocation: { cwd: string };
	phases: Array<{ phaseId: string; commands: Array<Record<string, unknown>> }>;
};
const toolPaths: Record<string, string[]> = {};
for (const name of ["dafny", "bun", "node"] as const) {
	const t = receipt.toolchain[name];
	toolPaths[name] = [t?.path, t?.realPath].filter((v): v is string => typeof v === "string");
}
const ctx: Iwad01CommandContext = {
	repoRoot: receipt.invocation.cwd,
	invocationRootRel: C18_ROOT,
	toolPaths,
	artifactSha256: (phaseId, fileName) =>
		evidence.sha256(`${C18_ROOT}/phases/${phaseId}/${fileName}`),
};

const codesOf = (rs: readonly { code: string; detail?: string }[]): string[] =>
	rs.map((r) => `${r.code}${r.detail ? `:${r.detail}` : ""}`);

const report: Record<string, unknown> = {
	act: "ACT-CLINEMM-IWAD-01-C19-Q-COVERAGE-AND-NATIVE-RECEIPT-ADMISSION-INTEGRITY-01",
	label: "SYNTHETIC_W1C_PROBE_OVER_ACTUAL_C18_BYTES",
	seams: {},
};
const seams = report.seams as Record<string, unknown>;

const oracleCmds = receipt.phases.find((p) => p.phaseId === "ORACLE_GENERATION")!.commands;

seams["BASELINE_actual_c18"] = {
	oracle_generation_failures: codesOf(
		oracleGenerationFailures({ byPhase, evidence, provenance: null, executionCommit: null }),
	),
	correspondence_witness_failures: codesOf(correspondenceWitnessFailures({ byPhase, evidence })),
	command_descriptor_failures: codesOf(commandPopulationFailures("ORACLE_GENERATION", oracleCmds, ctx)),
};

// Mutation A: middle-argv substitution keeping first+last.
const substituted = oracleCmds.map((c) => ({ ...c, argv: [...(c.argv as string[])] }));
substituted[3]!.argv = [
	...substituted[3]!.argv.slice(0, 2),
	"/tmp/FOREIGN-OUTSIDE-INVOCATION/substituted.harness.dfy",
	...substituted[3]!.argv.slice(3),
];
const aFails = commandPopulationFailures("ORACLE_GENERATION", substituted, ctx);
seams["MUTATION_A_middle_argv_substitution"] = {
	command_descriptor_failures: codesOf(aFails),
	refused: aFails.length > 0,
};

// Mutation B: foreign cwd + foreign executable.
const cwdMut = oracleCmds.map((c, i) => (i === 5 ? { ...c, cwd: "/tmp" } : c));
const execMut = oracleCmds.map((c, i) =>
	i === 5 ? { ...c, argv: ["/tmp/not-node", ...(c.argv as string[]).slice(1)] } : c,
);
seams["MUTATION_B_cwd_and_executable"] = {
	cwd_failures: codesOf(commandPopulationFailures("ORACLE_GENERATION", cwdMut, ctx)),
	executable_failures: codesOf(commandPopulationFailures("ORACLE_GENERATION", execMut, ctx)),
};

// Mutation C: corrupted oracle row + RED admission verdict, CONSISTENT digests.
const oraclePath = `${C18_ROOT}/phases/ORACLE_GENERATION/c6-measured.oracle.txt`;
const admPath = `${C18_ROOT}/phases/CORRESPONDENCE_WITNESS/c7-admission.receipt.json`;
overrides.set(oraclePath, evidence.readText(oraclePath)!.replace("IWAD01C6|id=R1|", "IWAD01C6|id=CORRUPT|"));
overrides.set(admPath, evidence.readText(admPath)!.replace('"verdict": "GREEN"', '"verdict": "RED"'));
const cOracle = oracleGenerationFailures({ byPhase, evidence, provenance: null, executionCommit: null });
const cCorr = correspondenceWitnessFailures({ byPhase, evidence });
seams["MUTATION_C_corrupted_semantics_consistent_digest"] = {
	oracle_failures: codesOf(cOracle),
	correspondence_failures: codesOf(cCorr),
	refused: cOracle.length > 0 || cCorr.length > 0,
};
overrides.clear();

// Mutation D: F4 semantic value change retaining the id.
const f4Path = `${C18_ROOT}/phases/ORACLE_GENERATION/c7-f4.oracle.txt`;
const origF4 = evidence.readText(f4Path)!;
overrides.set(
	f4Path,
	origF4.replace("F4A-MATCH|proposed=root|", "F4A-MATCH|proposed=spec-a|").replace("|admits=true", "|admits=false"),
);
const dFails = correspondenceWitnessFailures({ byPhase, evidence });
seams["MUTATION_D_f4_value_change_same_ids"] = {
	correspondence_failures: codesOf(dFails),
	refused: dFails.length > 0,
};
overrides.clear();

const outPath = join(HERE, "w1c-semantic-probe-result.json");
mkdirSync(HERE, { recursive: true });
writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(`W1c probe written to ${outPath}`);
console.log(
	JSON.stringify(
		{
			baseline_oracle_failures: (seams["BASELINE_actual_c18"] as Record<string, unknown>).oracle_generation_failures,
			mutation_A_refused: (seams["MUTATION_A_middle_argv_substitution"] as Record<string, unknown>).refused,
			mutation_C_refused: (seams["MUTATION_C_corrupted_semantics_consistent_digest"] as Record<string, unknown>).refused,
			mutation_D_refused: (seams["MUTATION_D_f4_value_change_same_ids"] as Record<string, unknown>).refused,
		},
		null,
		2,
	),
);

