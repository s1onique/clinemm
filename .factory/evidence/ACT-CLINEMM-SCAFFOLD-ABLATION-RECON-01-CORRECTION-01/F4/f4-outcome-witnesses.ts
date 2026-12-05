/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — F4 executable
 * outcome-classification witnesses.
 *
 * EACH WITNESS IS A DISCRIMINATING PAIR: a case that MUST be classified one
 * way, and the neighbouring case that MUST be classified the other way. A
 * classifier that collapsed the two would fail the witness.
 *
 *   W1  An ABORTED execution with an ACCEPTED artefact is NOT a verified
 *       success; a COMPLETED execution with an ACCEPTED artefact IS.
 *   W2  RESOURCE exhaustion is RETAINED as its own outcome.
 *   W3  A PROVIDER failure and an ENVIRONMENT failure remain DISTINGUISHABLE.
 *   W4  A GRADER error is an INSTRUMENT failure, not a model-correctness
 *       failure.
 *   W5  A MISSING measurement stays UNAVAILABLE (null), never 0.
 *   W6  Missing, DUPLICATED and MALFORMED trial records cannot silently
 *       enter the valid matrix.
 *   W7  Tool EXECUTIONS are counted from ONE authoritative source.
 *
 * OUTPUT: F4/f4-outcome-witnesses.txt
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";

import {
	admitTrialRecord,
	classifyRuntimeOutcome,
	classifyTrialOutcome,
	countToolExecutions,
	normalizeUsage,
} from "../../../../sdk/packages/core/scripts/scaffold-ablation-outcome";

const HERE = import.meta.dir;
const lines: string[] = [];
const log = (message = ""): void => {
	lines.push(message);
};

const results: Array<{ id: string; ok: boolean; detail: string }> = [];
const check = (id: string, ok: boolean, detail: string): void => {
	results.push({ id, ok, detail });
	log(`[${ok ? "PASS" : "FAIL"}] ${id} :: ${detail}`);
};

/* ---------------- W1 — aborted cannot become VERIFIED_SUCCESS ---------------- */

log("=== W1  AN ABORTED EXECUTION CANNOT SILENTLY BECOME VERIFIED_SUCCESS ===");
const abortedAccepted = classifyTrialOutcome({
	finishReason: "aborted",
	graderResult: { workload: "wl-a", accepted: true, checks: [] },
});
const completedAccepted = classifyTrialOutcome({
	finishReason: "completed",
	graderResult: { workload: "wl-a", accepted: true, checks: [] },
});
log(
	`aborted + accepted artefact  -> runtime=${abortedAccepted.runtimeOutcome}, acceptance=${abortedAccepted.artifactAcceptance}, terminal=${abortedAccepted.terminalResult}`,
);
log(
	`completed + accepted artefact -> runtime=${completedAccepted.runtimeOutcome}, acceptance=${completedAccepted.artifactAcceptance}, terminal=${completedAccepted.terminalResult}`,
);
check(
	"W1a aborted execution is NOT VERIFIED_SUCCESS",
	abortedAccepted.terminalResult !== "VERIFIED_SUCCESS",
	`terminal=${abortedAccepted.terminalResult}`,
);
check(
	"W1b aborted execution retains ABORTED as its runtime outcome",
	abortedAccepted.runtimeOutcome === "ABORTED",
	`runtime=${abortedAccepted.runtimeOutcome}`,
);
check(
	"W1c the artefact acceptance is still reported separately (ACCEPTED)",
	abortedAccepted.artifactAcceptance === "ACCEPTED",
	`acceptance=${abortedAccepted.artifactAcceptance}`,
);
check(
	"W1d a completed execution with an accepted artefact IS a verified success",
	completedAccepted.terminalResult === "VERIFIED_SUCCESS",
	`terminal=${completedAccepted.terminalResult}`,
);
check(
	"W1e the two neighbouring cases are DISCRIMINATED",
	abortedAccepted.terminalResult !== completedAccepted.terminalResult,
	`${abortedAccepted.terminalResult} vs ${completedAccepted.terminalResult}`,
);
log("");

/* ---------------- W2 — resource exhaustion is retained ---------------- */

log("=== W2  RESOURCE EXHAUSTION IS RETAINED ===");
const resourceExhausted = classifyTrialOutcome({
	finishReason: "max_iterations",
	graderResult: { workload: "wl-a", accepted: true, checks: [] },
});
log(
	`max_iterations + accepted artefact -> runtime=${resourceExhausted.runtimeOutcome}, terminal=${resourceExhausted.terminalResult}`,
);
check(
	"W2a resource exhaustion is retained as RESOURCE_LIMIT_EXCEEDED",
	resourceExhausted.runtimeOutcome === "RESOURCE_LIMIT_EXCEEDED",
	`runtime=${resourceExhausted.runtimeOutcome}`,
);
check(
	"W2b resource exhaustion is NOT a verified success",
	resourceExhausted.terminalResult !== "VERIFIED_SUCCESS",
	`terminal=${resourceExhausted.terminalResult}`,
);
check(
	"W2c resource exhaustion is not collapsed into a plain FAILED",
	resourceExhausted.runtimeOutcome !== "FAILED",
	`runtime=${resourceExhausted.runtimeOutcome}`,
);
log("");

/* ---------------- W3 — provider vs environment failures ---------------- */

log("=== W3  PROVIDER AND ENVIRONMENT FAILURES REMAIN DISTINGUISHABLE ===");
const providerFailure = classifyRuntimeOutcome({
	errorMessage: "provider request failed with status 429 rate limit exceeded",
});
const environmentFailure = classifyRuntimeOutcome({
	errorMessage: "spawn bun ENOENT: no such file or directory",
});
log(`provider-shaped error   -> ${providerFailure.outcome}`);
log(`environment-shaped error -> ${environmentFailure.outcome}`);
check(
	"W3a a provider failure is classified as PROVIDER_FAILURE",
	providerFailure.outcome === "PROVIDER_FAILURE",
	`outcome=${providerFailure.outcome}`,
);
check(
	"W3b an environment failure is classified as ENVIRONMENT_FAILURE",
	environmentFailure.outcome === "ENVIRONMENT_FAILURE",
	`outcome=${environmentFailure.outcome}`,
);
check(
	"W3c the two remain distinguishable",
	providerFailure.outcome !== environmentFailure.outcome,
	`${providerFailure.outcome} vs ${environmentFailure.outcome}`,
);
const providerNotSuccess = classifyTrialOutcome({
	errorMessage: "provider request failed with status 401 unauthorized",
	graderResult: { workload: "wl-a", accepted: true, checks: [] },
});
check(
	"W3d a provider failure cannot become a verified success even with an accepted artefact",
	providerNotSuccess.terminalResult !== "VERIFIED_SUCCESS",
	`terminal=${providerNotSuccess.terminalResult}`,
);
log("");

/* ---------------- W4 — a grader error is not a model correctness failure ---------------- */

log("=== W4  A GRADER ERROR IS NOT A MODEL-CORRECTNESS FAILURE ===");
const graderErrored = classifyTrialOutcome({
	finishReason: "completed",
	graderResult: { workload: "wl-a", error: "ISOLATION_UNAVAILABLE: no node binary" },
});
const genuinelyRejected = classifyTrialOutcome({
	finishReason: "completed",
	graderResult: { workload: "wl-a", accepted: false, checks: [{ name: "x", ok: false }] },
});
const graderVanished = classifyTrialOutcome({
	finishReason: "completed",
	graderResult: undefined,
});
log(
	`grader error -> acceptance=${graderErrored.artifactAcceptance}, terminal=${graderErrored.terminalResult}`,
);
log(
	`genuine rejection -> acceptance=${genuinelyRejected.artifactAcceptance}, terminal=${genuinelyRejected.terminalResult}`,
);
log(
	`grader produced nothing -> acceptance=${graderVanished.artifactAcceptance}, terminal=${graderVanished.terminalResult}`,
);
check(
	"W4a a grader error yields UNAVAILABLE acceptance",
	graderErrored.artifactAcceptance === "UNAVAILABLE",
	`acceptance=${graderErrored.artifactAcceptance}`,
);
check(
	"W4b a grader error is NOT reported as a model-correctness failure (VERIFIED_FAILURE)",
	graderErrored.terminalResult !== "VERIFIED_FAILURE",
	`terminal=${graderErrored.terminalResult}`,
);
check(
	"W4c a genuine rejection IS a model-correctness failure",
	genuinelyRejected.terminalResult === "VERIFIED_FAILURE",
	`terminal=${genuinelyRejected.terminalResult}`,
);
check(
	"W4d the grader-error case is DISCRIMINATED from the genuine-rejection case",
	graderErrored.terminalResult !== genuinelyRejected.terminalResult,
	`${graderErrored.terminalResult} vs ${genuinelyRejected.terminalResult}`,
);
check(
	"W4e a grader that produced no result at all is UNAVAILABLE",
	graderVanished.artifactAcceptance === "UNAVAILABLE",
	`acceptance=${graderVanished.artifactAcceptance}`,
);
log("");

/* ---------------- W5 — missing measurements stay unavailable ---------------- */

log("=== W5  MISSING MEASUREMENTS STAY UNAVAILABLE, NOT ZERO ===");
const missingUsage = normalizeUsage(undefined);
const partialUsage = normalizeUsage({
	usage: { inputTokens: 100, outputTokens: undefined, totalCost: 0.5 },
});
log(`missing usage -> ${JSON.stringify(missingUsage)}`);
log(`partial usage -> ${JSON.stringify(partialUsage)}`);
check(
	"W5a a missing measurement is null, not 0",
	missingUsage.inputTokens === null &&
		missingUsage.outputTokens === null &&
		missingUsage.totalCost === null,
	`${JSON.stringify(missingUsage)}`,
);
check(
	"W5b a present measurement is preserved",
	partialUsage.inputTokens === 100,
	`inputTokens=${partialUsage.inputTokens}`,
);
check(
	"W5c an absent field inside a present usage record is null, not 0",
	partialUsage.outputTokens === null,
	`outputTokens=${partialUsage.outputTokens}`,
);
check(
	"W5d a genuine zero cost is preserved as 0, distinct from unavailable",
	partialUsage.totalCost === 0.5,
	`totalCost=${partialUsage.totalCost}`,
);
log("");

/* ---------------- W6 — missing/duplicated/malformed records ---------------- */

log("=== W6  MISSING, DUPLICATED OR MALFORMED TRIAL RECORDS CANNOT ENTER THE MATRIX ===");
const seen = new Set<string>();
const wellFormed = {
	trialId: "wl-a__incumbent__rep1",
	workload: "wl-a",
	treatment: "incumbent",
	repetition: 1,
	finishReason: "completed",
};
const admitted = admitTrialRecord(wellFormed, seen);
log(`well-formed record -> admitted=${admitted.admitted}, reasons=${JSON.stringify(admitted.reasons)}`);
check(
	"W6a a well-formed record is admitted",
	admitted.admitted,
	`reasons=${JSON.stringify(admitted.reasons)}`,
);
seen.add("wl-a__incumbent__rep1");
const duplicate = admitTrialRecord(wellFormed, seen);
log(`duplicate record -> admitted=${duplicate.admitted}, reasons=${JSON.stringify(duplicate.reasons)}`);
check(
	"W6b a DUPLICATED record is rejected with a reason",
	!duplicate.admitted && duplicate.reasons.includes("DUPLICATE_TRIAL_ID"),
	`reasons=${JSON.stringify(duplicate.reasons)}`,
);
const malformed = admitTrialRecord({ workload: 42 }, new Set());
log(`malformed record -> admitted=${malformed.admitted}, reasons=${JSON.stringify(malformed.reasons)}`);
check(
	"W6c a MALFORMED record is rejected with a reason",
	!malformed.admitted && malformed.reasons.includes("MALFORMED_RECORD"),
	`reasons=${JSON.stringify(malformed.reasons)}`,
);
const missing = admitTrialRecord(undefined, new Set());
log(`missing record -> admitted=${missing.admitted}, reasons=${JSON.stringify(missing.reasons)}`);
check(
	"W6d a MISSING record is rejected with a reason",
	!missing.admitted && missing.reasons.includes("MALFORMED_RECORD"),
	`reasons=${JSON.stringify(missing.reasons)}`,
);
const noOutcome = admitTrialRecord(
	{ trialId: "x", workload: "wl-a", treatment: "incumbent" },
	new Set(),
);
log(
	`record without a runtime outcome -> admitted=${noOutcome.admitted}, reasons=${JSON.stringify(noOutcome.reasons)}`,
);
check(
	"W6e a record without a runtime outcome is rejected with a reason",
	!noOutcome.admitted && noOutcome.reasons.includes("MISSING_RUNTIME_OUTCOME"),
	`reasons=${JSON.stringify(noOutcome.reasons)}`,
);
check(
	"W6f every rejection carries a REASON (nothing is silently dropped)",
	results
		.filter((result) => result.id.startsWith("W6"))
		.every((result) => result.detail.includes("reasons=")),
	"every W6 witness reports its reasons",
);
log("");

/* ---------------- W7 — one authoritative tool-call source ---------------- */

log("=== W7  TOOL EXECUTIONS ARE COUNTED FROM ONE AUTHORITATIVE SOURCE ===");
const bothSources = countToolExecutions({
	terminalToolCalls: ["read_files", "editor", "run_commands"],
	publishedToolEvents: ["read_files", "editor", "run_commands"],
});
log(`both sources observed -> ${JSON.stringify(bothSources)}`);
check(
	"W7a the execution count is the TERMINAL SUMMARY count, not the sum",
	bothSources.executionCount === 3,
	`executionCount=${bothSources.executionCount}`,
);
check(
	"W7b the authoritative source is recorded",
	bothSources.source === "terminal_summary",
	`source=${bothSources.source}`,
);
check(
	"W7c the two observation counts are reported separately",
	bothSources.terminalSummaryCount === 3 && bothSources.publishedEventCount === 3,
	`terminal=${bothSources.terminalSummaryCount}, published=${bothSources.publishedEventCount}`,
);
const eventsOnly = countToolExecutions({
	publishedToolEvents: ["read_files", "editor"],
});
check(
	"W7d the published events are the fallback when no terminal summary exists",
	eventsOnly.executionCount === 2 && eventsOnly.source === "published_events",
	`count=${eventsOnly.executionCount}, source=${eventsOnly.source}`,
);
const neither = countToolExecutions({});
check(
	"W7e with no observation at all the count is 0 and the source is 'none'",
	neither.executionCount === 0 && neither.source === "none",
	`count=${neither.executionCount}, source=${neither.source}`,
);
log("");

/* ---------------- verdict ---------------- */

const failed = results.filter((result) => !result.ok);
log(`F4 witnesses executed: ${results.length}; passed: ${results.length - failed.length}; failed: ${failed.length}`);
for (const failure of failed) {
	log(`FAILED: ${failure.id} :: ${failure.detail}`);
}
log(`ALL F4 EXECUTABLE WITNESSES PASSED: ${failed.length === 0}`);

writeFileSync(join(HERE, "f4-outcome-witnesses.txt"), `${lines.join("\n")}\n`);
process.stdout.write(`${lines.join("\n")}\n`);
process.exit(failed.length === 0 ? 0 : 1);
