/**
 * ACT-CLINEMM-IWAD-01-C19 — W1c POSITIVE probe: a genuinely complete evidence
 * set (actual C18 oracle stdout/rows/receipts + the new summary fields the C19
 * runner emits) must pass the NEW validators with ZERO failures. SYNTHETIC.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
	IWAD01_C6_MEASURED_ORACLE_IDS,
	IWAD01_C6_SUPPLEMENTAL_ORACLE_IDS,
	IWAD01_C15_RUNTIME_ORACLE_IDS,
} from "../../../../tools/formal-verification/verification/iwad01.composed.campaign.ts";
import {
	correspondenceWitnessFailures,
	oracleGenerationFailures,
} from "../../../../tools/formal-verification/status/iwad01.composed.receipt.ts";
import {
	IWAD01_C18_EXECUTED_PHASES,
	IWAD01_PHASE_ARTIFACT_FILES,
	type Iwad01ComposedPhaseId,
} from "../../../../tools/formal-verification/verification/iwad01.composed.campaign.ts";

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

// Patch ONLY the two C18-era summary shapes the C19 runner now emits.
const oracleSummaryPath = `${C18_ROOT}/phases/ORACLE_GENERATION/summary.json`;
const oracleSummary = JSON.parse(evidence.readText(oracleSummaryPath)!) as {
	oracles: Record<string, Record<string, unknown>>;
};
const verifiedByTag: Record<string, number> = {
	"c6-measured": 2,
	"c6-supplemental": 2,
	"c7-f4": 6,
	"c15-runtime": 1,
};
for (const [tag, count] of Object.entries(verifiedByTag)) {
	const fact = oracleSummary.oracles[tag]!;
	fact.buildVerifiedCount = count;
	fact.buildErrorCount = 0;
	fact.buildTimeoutCount = 0;
	fact.buildVerified = true;
	fact.buildExit = 0;
	fact.runExit = 0;
	fact.buildTimedOut = false;
	fact.buildSpawnFailed = false;
}
// Recompute each fact's oracleSha256 and rawSha256 from the actual bytes.
for (const tag of Object.keys(verifiedByTag)) {
	const oracleRel = `${C18_ROOT}/phases/ORACLE_GENERATION/${tag}.oracle.txt`;
	oracleSummary.oracles[tag]!.oracleSha256 = evidence.sha256(oracleRel);
}
const witnessRuns = oracleSummary as unknown as {
	witnessRuns?: Array<{ tag: string; rawSha256: string | null }>;
};
if (Array.isArray(witnessRuns.witnessRuns)) {
	for (const w of witnessRuns.witnessRuns) {
		const rawRel = `${C18_ROOT}/phases/ORACLE_GENERATION/${w.tag === "c15-runtime" ? "c15-runtime-corpus.json" : `${w.tag}-rows.json`}`;
		w.rawSha256 = evidence.sha256(rawRel);
	}
}
overrides.set(oracleSummaryPath, `${JSON.stringify(oracleSummary, null, 2)}\n`);

// The correspondence summary now reports the Q map as met.
const corrSummaryPath = `${C18_ROOT}/phases/CORRESPONDENCE_WITNESS/summary.json`;
const corrSummary = JSON.parse(evidence.readText(corrSummaryPath)!) as Record<string, unknown>;
corrSummary.qRowsMet = 12;
corrSummary.qRowsUnmet = [];
corrSummary.admissionExit = 0;
corrSummary.comparisonExit = 0;
corrSummary.failures = [];
corrSummary.status = "PASS";
overrides.set(corrSummaryPath, `${JSON.stringify(corrSummary, null, 2)}\n`);

// A provenance stub binding each model to a tracked blob at the subject.
const provenance = {
	resolveTree: () => "0".repeat(40),
	readBlobSha256: () => "a".repeat(64),
	readBlobText: () => null,
};

const oracleFails = oracleGenerationFailures({
	byPhase,
	evidence,
	provenance: provenance as never,
	executionCommit: "b".repeat(40),
});
const corrFails = correspondenceWitnessFailures({ byPhase, evidence });

const report = {
	act: "ACT-CLINEMM-IWAD-01-C19-Q-COVERAGE-AND-NATIVE-RECEIPT-ADMISSION-INTEGRITY-01",
	label: "SYNTHETIC_W1C_POSITIVE_PROBE",
	note: "Actual C18 oracle/correspondence bytes + C19-era summary fields; expects ZERO failures.",
	expected_ids: {
		measured: IWAD01_C6_MEASURED_ORACLE_IDS.length,
		supplemental: IWAD01_C6_SUPPLEMENTAL_ORACLE_IDS.length,
		c15: IWAD01_C15_RUNTIME_ORACLE_IDS.length,
	},
	oracle_generation_failures: oracleFails,
	correspondence_witness_failures: corrFails,
	positive_ok: oracleFails.length === 0 && corrFails.length === 0,
};
mkdirSync(HERE, { recursive: true });
writeFileSync(join(HERE, "w1c-positive-probe-result.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
