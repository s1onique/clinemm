/**
 * ACT-CLINEMM-IWAD-01-C19 — W3 INDEPENDENT RECEIVER VALIDATION of the ACTUAL
 * native invocation artifacts (no synthetic mutation here).
 *
 * Parses the committed-subject invocation's ACTUAL campaign-receipt.json through
 * the native composed-family receiver (parseIwad01ComposedReceipt) using:
 *   - a filesystem evidence view over the actual artifact bytes, and
 *   - real Git provenance (GitSnapshot at the recorded execution commit).
 *
 * The receiver MUST refuse final acceptance (verdict COMPOSED_INCOMPLETE) and
 * the refusal reasons MUST be EXCLUSIVELY the ADVERSE-deferral reasons: any
 * additional code (VERIFY_*, Q_*, ORACLE_*, SEMANTIC_*, COMMAND_*) would mean
 * the phase admission is unsound on real artifacts.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
	composedEvidenceView,
	composedProvenance,
	GitSnapshot,
} from "../../../../tools/formal-verification/status/freshness-status.ts";
import { parseIwad01ComposedReceipt } from "../../../../tools/formal-verification/status/iwad01.composed.receipt.ts";
import {
	IWAD01_COMPOSED_EVIDENCE_ROOT,
	IWAD01_EXECUTION_OWNER_ACT_ID,
} from "../../../../tools/formal-verification/verification/iwad01.composed.campaign.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../../..");
const COMMIT = process.argv[2] ?? "7a707581ae26100357c42f4ff5af595341964cbd";
const TREE = process.argv[3] ?? "f89165e71518742fd6f047ac6de547488e69d4b1";
const INVOCATION_ROOT = `${IWAD01_COMPOSED_EVIDENCE_ROOT}/invocation-${COMMIT.slice(0, 12)}`;

const receiptPath = join(REPO_ROOT, INVOCATION_ROOT, "campaign-receipt.json");
const receiptText = readFileSync(receiptPath, "utf8");

const sha256 = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");
const worktreeEvidence = {
	readText(rel: string): string | null {
		const abs = join(REPO_ROOT, rel);
		try {
			return existsSync(abs) ? readFileSync(abs, "utf8") : null;
		} catch {
			return null;
		}
	},
	sha256(rel: string): string | null {
		const t = worktreeEvidence.readText(rel);
		return t === null ? null : sha256(t);
	},
};
// also exercise the committed-blob evidence view for the tracked roster only
const snapshot = new GitSnapshot(REPO_ROOT, COMMIT);
const committedEvidence = composedEvidenceView(snapshot);
const provenance = composedProvenance(snapshot);

const parsed = parseIwad01ComposedReceipt(receiptText, {
	evidence: worktreeEvidence,
	provenance,
	expectedExecutionOwnerAct: IWAD01_EXECUTION_OWNER_ACT_ID,
	expectedExecutionSubject: { commit: COMMIT, tree: TREE },
	confinedEvidenceRoot: IWAD01_COMPOSED_EVIDENCE_ROOT,
});

const reasonCodes = parsed.acceptanceReasons.map((r) => `${r.code}${r.detail ? `:${r.detail}` : ""}`);
const allowedRefusalPredicate = (s: string): boolean =>
	s.startsWith("PHASE_NOT_PASS:ADVERSE") ||
	s.startsWith("PHASE_NOT_EXECUTED:ADVERSE") ||
	s.startsWith("MISSING_COMMAND_IDENTITY:ADVERSE") ||
	s.startsWith("PHASE_FAILURE_REASON:ADVERSE") ||
	s.startsWith("COMPOSED_AGGREGATION_NOT_PASS") ||
	s.startsWith("FINAL_VERDICT_NOT_PASS:INCOMPLETE") ||
	s.startsWith("FINAL_VERDICT_REASONS_PRESENT") ||
	s.startsWith("RECEIPT_VERDICT_NOT_COMPOSED_PASS:COMPOSED_INCOMPLETE");
const unexpectedReasons = reasonCodes.filter((s) => !allowedRefusalPredicate(s));

const parsedReceipt = JSON.parse(receiptText) as {
	act: string;
	executionOwnerAct: string;
	verdict: string;
	verdictReasons?: string[];
	phases?: { phaseId: string; status: string; executionCount: number }[];
	finalComposedQualification?: { status: string };
};
const phaseStatuses = (parsedReceipt.phases ?? []).map(
	(p) => `${p.phaseId}:${p.status}:${p.executionCount}`,
);

// Independent checks of the actual artifact content, not of summary strings.
const summaryPath = (phase: string): Record<string, unknown> =>
	JSON.parse(
		readFileSync(join(REPO_ROOT, INVOCATION_ROOT, "phases", phase, "summary.json"), "utf8"),
	) as Record<string, unknown>;
const oracleSummary = summaryPath("ORACLE_GENERATION") as {
	oracles: Record<string, Record<string, unknown>>;
};
const corrSummary = summaryPath("CORRESPONDENCE_WITNESS") as {
	qRowsMet: number;
	qRowsUnmet: string[];
	f4: { modelLevel: boolean; productionCaptureClaim: boolean; rowCount: number };
};

const report = {
	act: "ACT-CLINEMM-IWAD-01-C19-Q-COVERAGE-AND-NATIVE-RECEIPT-ADMISSION-INTEGRITY-01",
	label: "W3_INDEPENDENT_RECEIVER_VALIDATION_ACTUAL_ARTIFACTS",
	invocationRoot: INVOCATION_ROOT,
	executionSubject: { commit: COMMIT, tree: TREE },
	receiptSha256: sha256(receiptText),
	receiptAct: parsedReceipt.act,
	receiptExecutionOwnerAct: parsedReceipt.executionOwnerAct,
	receiptVerdict: parsedReceipt.verdict,
	receiptVerdictReasons: parsedReceipt.verdictReasons ?? [],
	finalComposedQualificationStatus: parsedReceipt.finalComposedQualification?.status ?? null,
	phaseStatuses,
	receiverParseError: parsed.parseError,
	receiverAcceptanceValid: parsed.acceptanceValid,
	receiverAcceptanceReasons: reasonCodes,
	unexpectedReasons,
	independentObservations: {
		oracleBuildVerifiedCounts: Object.fromEntries(
			Object.entries(oracleSummary.oracles).map(([tag, f]) => [tag, f.buildVerifiedCount]),
		),
		oracleBuildErrorCounts: Object.fromEntries(
			Object.entries(oracleSummary.oracles).map(([tag, f]) => [tag, f.buildErrorCount]),
		),
		oracleRowLines: Object.fromEntries(
			Object.entries(oracleSummary.oracles).map(([tag, f]) => [tag, f.oracleRowLines]),
		),
		correspondenceQRowsMet: corrSummary.qRowsMet,
		correspondenceQRowsUnmet: corrSummary.qRowsUnmet,
		f4: corrSummary.f4,
	},
	acceptanceRefused: parsed.acceptanceValid === false,
	refusalIsAdverseOnly: parsed.acceptanceValid === false && unexpectedReasons.length === 0,
	registeredRosterEvidenceViewOk: committedEvidence.sha256("package.json") !== null,
};

mkdirSync(HERE, { recursive: true });
writeFileSync(join(HERE, "receiver-validation-result.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
