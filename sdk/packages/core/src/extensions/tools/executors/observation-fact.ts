import { createHash } from "node:crypto";
/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
 *
 * THE VERIFIED OBSERVATION FACT CHANNEL.
 *
 * WHY THIS EXISTS
 * ---------------
 * The runtime's execution-round classification had NO verdict for "an
 * inspection that ADVANCED the objective". `inspected` was the fallback for
 * "the round had tool calls but produced no successful edit, no successful
 * execution, no failure and no wait", so a reconnaissance round that
 * established a NEW production boundary was charged to the stagnation
 * streak exactly like a round that re-read the same content. The recovery
 * episode allowance was then spent on the reconnaissance and the run was
 * terminated with `execution_stagnation_recovery_exhausted` while it was
 * still gathering evidence.
 *
 * WHAT THE FACT IS
 * ----------------
 * The inspection tool that actually performed a read or a search reports
 * the OPAQUE identity of the observation it actually produced. The identity
 * is a digest: never the observation content, never a path, never prose.
 *
 * TWO ROUNDS THAT RETURNED THE SAME OBSERVATION CARRY THE SAME IDENTITY;
 * TWO ROUNDS THAT RETURNED DIFFERENT OBSERVATIONS CARRY DIFFERENT
 * IDENTITIES. That is the machine-observable discriminator between a
 * bounded, advancing reconnaissance and a repeated one.
 *
 * WHY A SEPARATE ADDITIVE CHANNEL
 * -------------------------------
 * The fact is CONTROL-PLANE EVIDENCE, not model-facing content. The
 * incumbent read and search result envelopes are a STABLE contract whose
 * exact shape the incumbent tool-definition suite asserts, so the fact
 * travels on its own additive channel and the envelope's shape is
 * unchanged. This mirrors the incumbent verified-mutation-fact channel
 * exactly.
 *
 * THE TRUST BOUNDARY
 * ------------------
 * The reporter is installed by the tool envelope that owns the inspection's
 * result, and only the production read and search tools' own envelope may
 * assert a fact. An UNTRUSTED producer leaves the fact NOT ESTABLISHED, so
 * the incumbent classification applies unchanged and the model cannot
 * manufacture its own progress signal.
 *
 * ABSENCE IS "NOT ESTABLISHED"
 * ----------------------------
 * The reporter's ABSENCE means the fact was NOT established - never
 * "unchanged" and never "unchanged, therefore unproductive". A reporter
 * that THROWS must never fail the inspection: the observation already
 * happened, so the fact's delivery is best-effort.
 */

import type { AgentToolContext } from "@cline/shared";
import type { ToolObservationFact } from "../types";

/**
 * The tool-context metadata key that carries the OBSERVATION REPORTER.
 *
 * The tool envelope installs it; the executor reads it. Both packages agree
 * on ONE key without either depending on the other.
 */
export const OBSERVATION_REPORTER_METADATA_KEY = "__clineObservationReporter";

/**
 * The reporter's signature.
 *
 * It carries ONE verified fact per inspection, and it establishes no
 * authority.
 */
export type ObservationFactReporter = (
	observation: ToolObservationFact,
) => void;

/**
 * Read the VERIFIED OBSERVATION FACT REPORTER from the tool context.
 *
 * `undefined` means no reporter is installed - the fact is then NOT
 * ESTABLISHED, which is never the same as "unchanged".
 */
export function readObservationFactReporter(
	metadata: Record<string, unknown> | undefined,
): ObservationFactReporter | undefined {
	if (!metadata) {
		return undefined;
	}
	const reporter = metadata[OBSERVATION_REPORTER_METADATA_KEY];
	if (typeof reporter !== "function") {
		return undefined;
	}
	return reporter as ObservationFactReporter;
}

/**
 * Report the VERIFIED observation fact on the ADDITIVE channel.
 *
 * A reporter that THROWS must never fail the inspection: the observation
 * already happened, so the fact's delivery is best-effort and the
 * operation's own outcome is preserved.
 */
export function reportObservation(
	reporter: ObservationFactReporter | undefined,
	observation: ToolObservationFact,
): void {
	if (!reporter) {
		return;
	}
	try {
		reporter(observation);
	} catch {
		// The fact is diagnostic. Its delivery NEVER changes the outcome.
	}
}

/**
 * The OPAQUE identity of an observation.
 *
 * It is a plain SHA-256 hex digest of the observation the tool actually
 * returned - NEVER the observation itself. It is never the file content,
 * never the search result text, never a path and never prose, so the fact
 * carries no content across the boundary.
 *
 * The digest is deliberately a plain content digest (not an ephemeral
 * identity), because the fact has to be COMPARABLE across two independent
 * observations taken at two different rounds - which is exactly what
 * establishes whether the second round repeated the first.
 *
 * A non-string observation (an image read, a structured payload) is
 * digested through its JSON form, so every observation has a stable
 * identity.
 */
export function digestObservation(observation: unknown): string {
	const payload =
		typeof observation === "string"
			? observation
			: (JSON.stringify(observation) ?? "");
	return createHash("sha256").update(payload, "utf8").digest("hex");
}

/**
 * The tool context the reporter travels on.
 *
 * The context is COPIED, never mutated: the caller's own metadata is
 * preserved exactly, and only the reporter key is added.
 */
export function withObservationReporter(
	context: AgentToolContext,
	reporter: ObservationFactReporter,
): AgentToolContext {
	return {
		...context,
		metadata: {
			...(context.metadata ?? {}),
			[OBSERVATION_REPORTER_METADATA_KEY]: reporter,
		},
	};
}
