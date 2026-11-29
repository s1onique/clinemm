/**
 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C8.
 *
 * The MINIMUM capture configuration the live-qualification successor needs.
 *
 * ============================================================================
 * WHY THIS EXISTS
 * ============================================================================
 *
 * The successor must observe, for the auxiliary request:
 *
 *   run identity, session identity, compaction decision identity, parent
 *   request identity, PCK request identity, route/model identity, request
 *   purpose, effective generation policy, input tokens, cache-read tokens,
 *   request duration, extraction outcome and publication outcome.
 *
 * MOST of those are already observable through the EXISTING capture
 * infrastructure:
 *
 *   - `CLINEMM_PREFIX_FORENSICS=1` records the request REPRESENTATION
 *     fingerprint at the `ai_sdk_prompt` and `wire_request` stages, together
 *     with the session id, the preparation request id, the provider attempt
 *     id, the provider id and the model id.
 *   - `CLINEMM_USAGE_OBSERVABILITY=1` records the provider's reported usage,
 *     including `cacheReadTokens`.
 *
 * What those captures CANNOT express is the PCK-SPECIFIC identity: which
 * request was the auxiliary one, which compaction decision it belonged to,
 * which ROUTE it took, and what the extraction and publication outcomes
 * were.
 *
 * This module supplies EXACTLY that, and nothing else. It is a BOUNDED,
 * DEFAULT_OFF diagnostic.
 *
 * ============================================================================
 * THE DEFAULT-OFF CONTRACT
 * ============================================================================
 *
 * When `CLINEMM_PCK_PREFIX_CAPTURE` is not exactly "1", every function here
 * returns IMMEDIATELY: no key is generated, no directory is resolved and no
 * file is written. The disabled path performs NO serialization, NO hashing
 * and NO filesystem access, and it has NO semantic effect on the request.
 *
 * ============================================================================
 * THE JOIN KEY
 * ============================================================================
 *
 * The record carries the PHYSICAL provider request id, which is the SAME
 * identity the provider's own capture records. The successor therefore joins
 * this record with the prefix-forensics and usage records on that id.
 */

import type { Stats } from "node:fs";
import {
	appendFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { getPrefixForensicsCohortId } from "@cline/shared";
import { resolveClineDataDir } from "@cline/shared/storage";
import {
	isAuthorizedStrataEndpoint,
	normalizeEndpointOrigin,
	QWEN_STRATA_V1_ALLOWED_MODEL_IDS,
	QWEN_STRATA_V1_COMPATIBLE_PROVIDER_IDS,
	QWEN_STRATA_V1_POLICY_ID,
} from "./inference-policy";

/**
 * The environment variable that enables the capture.
 */
export const PCK_PREFIX_CAPTURE_ENV_VAR = "CLINEMM_PCK_PREFIX_CAPTURE";

/**
 * Whether the capture is enabled.
 */
export function isPckPrefixCaptureEnabled(
	env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
	return env[PCK_PREFIX_CAPTURE_ENV_VAR]?.trim() === "1";
}

/**
 * ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 — W2.
 *
 * ============================================================================
 * THE BOUNDED PUBLIC-RESPONSE SPECIMEN
 * ============================================================================
 *
 * WHY IT EXISTS. The extraction-failure reconnaissance established that the
 * failed public text is NOT retained anywhere: the prefix capture conserves
 * the identity and the outcome (`publicTextByteSize` 11 919, `max-tokens`,
 * `invalid_json`) but never the text. Without the text the ONE open
 * discriminator cannot be resolved: truncated JSON at the ceiling, non-JSON
 * prose, repetition and excessive enumeration are all consistent with the
 * observation.
 *
 * WHAT IT IS. A SEPARATE, DEFAULT-OFF, SINGLE-ATTEMPT specimen that persists
 * ONE attempt's COMPLETE public response inside the attempt's existing
 * maximum response-size bound, together with the attempt correlation and the
 * EFFECTIVE request authority that authorized it. A complete response is
 * preferred over head/tail excerpts: an excerpt that fails to resolve the
 * discriminator would spend the one authorized acquisition for nothing.
 *
 * THE SCOPE BOUNDS, ALL ENFORCED HERE RATHER THAN ONLY DOCUMENTED:
 *
 *   - DEFAULT_OFF: requires `CLINEMM_PCK_PUBLIC_RESPONSE_SPECIMEN` to be
 *     exactly "1". Anything else writes nothing, resolves nothing and
 *     performs no filesystem access.
 *   - EXPLICIT OPERATOR OPT-IN: the same variable.
 *   - ONE SELECTED PCK ATTEMPT: at most ONE specimen per process.
 *   - EFFECTIVE AUTHORITY ONLY: the route must be the authorized B', the
 *     policy must have been APPLIED by the resolver (not merely requested),
 *     and the effective provider, model AND endpoint must all be the
 *     qualified local Strata ones. Missing authority fails closed.
 *   - PUBLIC RESPONSE ONLY, REASONING EXCLUDED: the persisted text is the
 *     SHARED `extractPublicResponseText` definition the parser uses, so
 *     private reasoning cannot cross this boundary. Tool-call arguments,
 *     tool-result bodies and provider credentials are never read.
 *   - EXISTING MAXIMUM RESPONSE-SIZE BOUND: the caller reaches this writer
 *     only AFTER the attempt's own `MAX_PCK_RESPONSE_CHARS` check.
 *   - FRESH PRIVATE DESTINATION, EXCLUSIVE CREATION: a fresh `mkdtemp`
 *     directory under a `0o700` base whose existing permissions and symlink
 *     status are INSPECTED and refused rather than corrected, and a file
 *     created with `wx` and `0o600`.
 *   - NO PUBLICATION: nothing here writes to Git, to an evidence bundle or to
 *     the ledger.
 *   - NO STATE-SEMANTIC DELTA: the writer returns `void`, mutates no caller
 *     state and is not consulted by any decision.
 *   - NO ADDITIONAL INFERENCE: no model call, no tokenizer.
 *   - FAILURE-ISOLATED: every filesystem error is swallowed, so a diagnostic
 *     failure cannot change extraction or publication behaviour.
 *
 * REMOVAL TRIGGER: the first usable specimen, or `CAPTURE_INSUFFICIENT`.
 *
 * THE TEXT IS POTENTIALLY SENSITIVE even after reasoning separation. It is
 * inspected LOCALLY; only sanitized findings belong in normal evidence.
 */

/**
 * The environment variable that opts into the public-response specimen.
 */
export const PCK_PUBLIC_RESPONSE_SPECIMEN_ENV_VAR =
	"CLINEMM_PCK_PUBLIC_RESPONSE_SPECIMEN";

/**
 * Whether the bounded public-response specimen is enabled.
 *
 * The value must be exactly "1": a near-miss cannot arm the diagnostic.
 */
export function isPckPublicResponseSpecimenEnabled(
	env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
	return env[PCK_PUBLIC_RESPONSE_SPECIMEN_ENV_VAR]?.trim() === "1";
}

/**
 * The ROUTE the auxiliary request took.
 */
export type PckPrefixCaptureRoute = "b_prime" | "legacy";

/**
 * ONE capture record.
 *
 * EVERY field is a scalar, so the record is bounded by construction. The
 * record NEVER carries conversation content, a prompt, a tool argument or a
 * credential.
 *
 * ============================================================================
 * THE IDENTITY MODEL — EACH IDENTITY IS DISTINCT
 * ============================================================================
 *
 * The amendment requires that no identity substitutes for another:
 *
 *   runCohortId           the RUN identity. It is the SAME cohort id the
 *                         prefix-forensics capture uses, so the two captures
 *                         join on it.
 *   sessionId             the SESSION identity.
 *   decisionId            the COMPACTION DECISION identity.
 *   preparationRequestId  the CURRENT preparation identity — the request the
 *                         runtime is preparing now.
 *   lastDispatchedRequestId
 *                         the LAST DISPATCHED ordinary request identity. It
 *                         is ABSENT at the PCK boundary: the runtime does
 *                         not retain the dispatched request's identity there.
 *                         The ABSENCE is preserved explicitly by
 *                         `lastDispatchedRequestIdAvailable`, so it is never
 *                         inferred from timestamp proximity.
 *   pckLogicalRequestId   the PCK LOGICAL request identity — the attempt's
 *                         identity within the decision.
 *   pckPhysicalAttemptId  the PCK PHYSICAL attempt identity — the
 *                         transport's own per-request id. It is the JOIN key
 *                         with the provider's own capture.
 */
export interface PckPrefixCaptureRecord {
	/** The RUN identity: the shared prefix-forensics cohort id. */
	readonly runCohortId: string;
	/** The wall-clock instant of the attempt. */
	readonly capturedAt: string;
	/** The SESSION identity, when the host supplied it. */
	readonly sessionId: string | undefined;
	/**
	 * The COMPACTION DECISION identity.
	 *
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
	 * — F2.
	 *
	 * It is the EXACT identity of the decision that ORIGINATED the
	 * attempt. It is never minted, substituted or defaulted: a capture
	 * that cannot name its decision says so, but it never invents one.
	 */
	readonly decisionId: string | undefined;
	/** The CURRENT preparation identity, when the host supplied it. */
	readonly preparationRequestId: string | undefined;
	/**
	 * The LAST DISPATCHED ordinary request identity.
	 *
	 * It is ABSENT at the PCK boundary. The absence is preserved, never
	 * inferred.
	 */
	readonly lastDispatchedRequestId: string | undefined;
	/** Whether a last-dispatched ordinary request identity was available. */
	readonly lastDispatchedRequestIdAvailable: boolean;
	/** The PCK LOGICAL request identity. */
	readonly pckLogicalRequestId: string;
	/**
	 * The PCK PHYSICAL attempt identity — the JOIN key with the provider's
	 * own capture.
	 */
	readonly pckPhysicalAttemptId: string | undefined;
	/** The ROUTE the request took. */
	readonly route: PckPrefixCaptureRoute;
	/** The provider id. */
	readonly providerId: string | undefined;
	/** The model id. */
	readonly modelId: string | undefined;
	/** The REQUEST PURPOSE. It is ALWAYS "pck". */
	readonly purpose: "pck";
	/**
	 * The ACTUAL RESOLVED inference policy identifier.
	 *
	 * It is captured at the policy's RESOLUTION boundary, so it is the policy
	 * that was really applied — not the one an operator selected.
	 */
	readonly resolvedInferencePolicyId: string | undefined;
	/** The provider-reported input tokens. ABSENT means UNKNOWN. */
	readonly inputTokens: number | undefined;
	/** The provider-reported CACHE-READ tokens. ABSENT means UNKNOWN. */
	readonly cacheReadTokens: number | undefined;
	/** The request duration, in milliseconds, as observed by the runtime. */
	readonly durationMs: number | undefined;
	/**
	 * The OBSERVED PHYSICAL attempt cardinality — how many physical
	 * provider requests the attempt issued, including retries.
	 *
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
	 * — F2.
	 *
	 * It is the provider's own observed cardinality. It is ABSENT when
	 * the provider established none: an absent cardinality is UNKNOWN,
	 * and it is never replaced by a hardcoded constant.
	 */
	readonly physicalAttemptCount?: number;
	/**
	 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
	 *
	 * THE GENERATION-TERMINATION OBSERVATIONS.
	 *
	 * These are scalars the EXISTING generation seam already produces. They
	 * are recorded so an output-budget experiment can be read WITHOUT a new
	 * diagnostic subsystem and WITHOUT capturing a raw response:
	 *
	 *   normalizedFinishReason  the transport's normalized terminal reason
	 *                           (`AgentModelFinishReason`), verbatim.
	 *   incompleteReason        the transport's own incomplete reason.
	 *   outputTokens            the provider-reported output tokens.
	 *   reasoningTokenCount     the provider-reported reasoning tokens.
	 *   publicTextByteSize      the measured byte size of the public text.
	 *
	 * TWO of the six requested observations are NOT exposed by the existing
	 * seam, and they are therefore recorded as UNAVAILABLE — never as zero:
	 *
	 *   - the provider's RAW finish reason: the transport normalizes it and
	 *     does not publish the raw provider string, and exposing it would
	 *     require a shared-adapter/protocol change this ACT does not make;
	 *   - the PUBLIC-TEXT TOKEN count: no token count for the public text is
	 *     reported by any seam, and none is derived from a character count.
	 *
	 * Every field is OPTIONAL and carried by PRESENCE: a value the transport
	 * did not report is ABSENT, so an older record that predates these fields
	 * is indistinguishable from one the transport could not fill — and both
	 * are honestly UNKNOWN rather than a fabricated zero.
	 */
	readonly normalizedFinishReason?: string;
	readonly incompleteReason?: string;
	readonly outputTokens?: number;
	readonly reasoningTokenCount?: number;
	readonly publicTextByteSize?: number;
	/**
	 * The EXTRACTION outcome.
	 *
	 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2: it is decided by
	 * PARSING the public text, independently of how the generation
	 * TERMINATED. A `max-tokens` termination whose text still parses is
	 * `accepted`; a `stop` termination whose text does not parse is `failed`.
	 */
	readonly extractionOutcome: "accepted" | "rejected" | "failed";
	/** The failure reason, when the attempt failed. */
	readonly failureReason: string | undefined;
	/**
	 * The number of records the PUBLICATION GATE admitted.
	 *
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
	 * — F2.
	 *
	 * This is the ADMITTED count. It is NOT the projected count and NOT
	 * the committed count.
	 */
	readonly gateAdmittedRecordCount: number;
	/**
	 * The number of records PROJECTED into the compacted transcript.
	 *
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
	 * — F2.
	 *
	 * PROJECTED is the state between ADMITTED and COMMITTED: the records
	 * the projection placed into the transcript that is ABOUT to be
	 * written. It is distinct from the admitted count, because the
	 * projection can carry fewer records than the gate admitted.
	 */
	readonly projectedRecordCount: number;
	/**
	 * The number of records COMMITTED into the persisted transcript.
	 *
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
	 * — F2.
	 *
	 * COMMITTED is the state the installation actually persisted. It is
	 * ZERO when the installation did not happen, so a record that was
	 * admitted and projected but never written is distinguishable from
	 * one that was written.
	 */
	readonly committedRecordCount: number;
}

/**
 * The capture DIRECTORY.
 *
 * It lives under the shared Cline data directory, so it is separated from
 * the repository and is removed with the rest of the local state.
 *
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 — W4 (the capture
 * publication path).
 *
 * The directory is resolved through the SHARED data-directory resolver
 * (`resolveClineDataDir()`), which honours `CLINE_DATA_DIR`, then
 * `CLINE_DIR`, then `~/.cline/data`.
 *
 * The predecessor HARDCODED `~/.cline/data`. On a host whose extension data
 * directory is elsewhere — for example the dogfood profile, which binds
 * `CLINE_DATA_DIR` to the extension's global storage — the capture was
 * written to a directory the operator does not read, so an armed capture
 * produced no observable artifact. The sibling captures (the prefix-forensics
 * capture, the usage-observability capture and the provider-request capture)
 * already resolve their directory through the shared resolver; this one now
 * does too.
 */
function captureDirectory(): string {
	return join(resolveClineDataDir(), "pck-prefix-capture");
}

/**
 * Record ONE auxiliary-request observation.
 *
 * It is failure-isolated: a filesystem error never changes the request's
 * outcome.
 *
 * The RUN identity is the SHARED prefix-forensics cohort id, so the two
 * captures join on it. It is resolved HERE, at the capture's own boundary,
 * and it is never a substituted identity.
 */
export function recordPckPrefixCapture(
	record: Omit<PckPrefixCaptureRecord, "runCohortId">,
): void {
	try {
		if (!isPckPrefixCaptureEnabled()) {
			return;
		}
		const directory = captureDirectory();
		mkdirSync(directory, { recursive: true, mode: 0o700 });
		appendFileSync(
			join(directory, "pck-prefix-capture.jsonl"),
			`${JSON.stringify({
				...record,
				runCohortId: getPrefixForensicsCohortId(),
			})}\n`,
			{ encoding: "utf8", mode: 0o600 },
		);
	} catch {
		// The capture must never affect the attempt.
	}
}

/**
 * THE EFFECTIVE AUTHORITY of one PCK request.
 *
 * ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 (TERMINAL CORRECTION-01)
 * — W1.
 *
 * Every field is an OBSERVATION of the request that was actually dispatched:
 * the policy the runtime APPLIED, and the provider, model and endpoint that
 * answered it. It is never derived from the operator's requested environment
 * values, so a requested-but-not-applied policy cannot authorize anything.
 */
export interface PckEffectiveRequestAuthority {
	/** The policy identifier the runtime ACTUALLY applied, if any. */
	readonly policyId?: string;
	/** The EFFECTIVE provider id. */
	readonly providerId?: string;
	/** The EFFECTIVE model id. */
	readonly modelId?: string;
	/** The EFFECTIVE provider base URL. */
	readonly baseUrl?: string;
}

/**
 * Why the bounded specimen was or was not authorized.
 *
 * Every value is DISTINCT and OBSERVABLE, so a refusal is diagnosable without
 * weakening the gate. `authorized` is the only permitting value; every other
 * value FAILS CLOSED.
 */
export type PckSpecimenAuthorityReason =
	| "authorized"
	| "diagnostic_disabled"
	| "route_not_b_prime"
	| "authority_missing"
	| "policy_not_applied"
	| "provider_not_authorized"
	| "model_not_authorized"
	| "endpoint_not_authorized";

/**
 * Evaluate the EFFECTIVE authorization of one specimen acquisition.
 *
 * THIS IS THE CORRECTION. The predecessor admitted a specimen when the
 * REQUESTED policy environment variable matched, which is not authority: the
 * resolver can refuse the policy for the effective model, for the effective
 * provider, for a disabled feature or for an unknown policy id, and the
 * request then runs WITHOUT the qualified policy. The counterexample is
 * therefore reproducible: `CLINEMM_PCK_INFERENCE_POLICY=qwen-strata-v1` with a
 * direct `anthropic` provider, or with a non-allowlisted model, selects B′
 * with the policy NOT applied.
 *
 * The gate consumes the resolved authority only: applied policy identity,
 * effective provider, effective model and effective endpoint origin.
 */
export function evaluatePckSpecimenAuthority(input: {
	readonly route: "b_prime" | "legacy";
	readonly effective: PckEffectiveRequestAuthority | undefined;
	readonly env?: Readonly<Record<string, string | undefined>>;
}): PckSpecimenAuthorityReason {
	if (!isPckPublicResponseSpecimenEnabled(input.env)) {
		return "diagnostic_disabled";
	}
	if (input.route !== "b_prime") {
		return "route_not_b_prime";
	}
	const effective = input.effective;
	if (effective === undefined) {
		return "authority_missing";
	}
	if (effective.policyId !== QWEN_STRATA_V1_POLICY_ID) {
		return "policy_not_applied";
	}
	if (
		!effective.providerId ||
		!QWEN_STRATA_V1_COMPATIBLE_PROVIDER_IDS.includes(effective.providerId)
	) {
		return "provider_not_authorized";
	}
	if (
		!effective.modelId ||
		!QWEN_STRATA_V1_ALLOWED_MODEL_IDS.includes(effective.modelId)
	) {
		return "model_not_authorized";
	}
	if (!isAuthorizedStrataEndpoint(effective.baseUrl)) {
		return "endpoint_not_authorized";
	}
	return "authorized";
}

/**
 * ONE sanitized specimen.
 *
 * EVERY field other than the public response itself is a scalar, so the record
 * is bounded by construction. It NEVER carries the extraction objective, the
 * parent conversation, the extraction suffix, private reasoning, a tool-result
 * body, a tool argument or a credential.
 *
 * ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 (TERMINAL CORRECTION-01)
 * — W2: the record carries the COMPLETE public response inside the attempt's
 * existing maximum response-size bound, rather than incomplete head/tail
 * excerpts, because an excerpt that does not resolve the discriminator would
 * burn the one authorized acquisition.
 */
export interface PckPublicResponseSpecimenRecord {
	/** The wall-clock instant of the attempt. */
	readonly capturedAt: string;
	/** The session identity, when the host supplied it. */
	readonly sessionId: string | undefined;
	/** The compaction decision identity, when the host supplied it. */
	readonly decisionId: string | undefined;
	/** The physical provider request identity — the attempt correlation. */
	readonly providerRequestId: string | undefined;
	/** The authorized route. It is ALWAYS "b_prime". */
	readonly route: "b_prime";
	/** The policy identifier the runtime ACTUALLY applied. */
	readonly policyId: string;
	/** The EFFECTIVE provider id. */
	readonly providerId: string;
	/** The EFFECTIVE model id. */
	readonly modelId: string;
	/** The EFFECTIVE endpoint ORIGIN. It is ALWAYS the authorized origin. */
	readonly endpointOrigin: string;
	/** The measured byte size of the public response. */
	readonly publicTextByteSize: number;
	/** The measured character length of the public response. */
	readonly publicTextCharCount: number;
	/**
	 * Whether the attempt's OWN `extractCheckpointJson` produced an object.
	 *
	 * It is the attempt's parse result reported VERBATIM; nothing is
	 * re-parsed here.
	 */
	readonly jsonParsed: boolean;
	/**
	 * THE COMPLETE PUBLIC RESPONSE, with private reasoning excluded by the
	 * SAME definition the parser uses (`extractPublicResponseText`).
	 *
	 * It is potentially sensitive. It is written to a private local file ONLY
	 * and is never published to Git, to the ledger or to an evidence bundle.
	 */
	readonly publicResponse: string;
}

/**
 * Whether a specimen has already been written by this process.
 *
 * The bound is ONE SELECTED PCK ATTEMPT, so the second and every later
 * attempt is refused without touching the filesystem.
 */
let specimenWritten = false;

/**
 * Reset the at-most-once guard.
 *
 * It exists ONLY so a focused test can exercise the writer more than once in
 * one process. Production code never calls it.
 */
export function resetPckPublicResponseSpecimenStateForTesting(): void {
	specimenWritten = false;
}

/**
 * The specimen BASE directory.
 *
 * It sits beside the prefix capture, under the shared data directory, so it is
 * removed with the rest of the local state and is never part of the
 * repository.
 */
function specimenBaseDirectory(): string {
	return join(resolveClineDataDir(), "pck-public-response-specimen");
}

/**
 * Prepare a FRESH PRIVATE destination for ONE specimen.
 *
 * ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 (TERMINAL CORRECTION-01)
 * — W2. The predecessor relied on `mkdirSync(..., {mode})` plus
 * `appendFileSync(..., {mode})`, and BOTH are no-ops on a path that already
 * exists: a pre-existing world-readable directory or file kept its
 * permissions, and a pre-existing symbolic link was followed. This function
 * therefore:
 *
 *   1. inspects the base with `lstat` and REFUSES a symbolic link or a
 *      non-directory;
 *   2. REFUSES a base whose group/other permission bits are set, instead of
 *      "fixing" it — an unsafe destination is a refusal, not a repair;
 *   3. creates the base only when it is absent, with `0o700`;
 *   4. creates a FRESH per-acquisition directory with `mkdtemp` inside the
 *      base, so the destination never pre-exists.
 *
 * It returns `undefined` on any refusal, and the caller then records nothing.
 */
function prepareSpecimenDestination(): string | undefined {
	const base = specimenBaseDirectory();
	if (existsSync(base) || lstatOrUndefined(base) !== undefined) {
		const baseStat = lstatOrUndefined(base);
		if (baseStat === undefined || !baseStat.isDirectory()) {
			return undefined;
		}
		// A symbolic link is not a directory here, but be explicit: the
		// refusal must not depend on `lstat` semantics alone.
		if (baseStat.isSymbolicLink()) {
			return undefined;
		}
		// An unsafe EXISTING destination is REFUSED, never corrected.
		if ((baseStat.mode & 0o077) !== 0) {
			return undefined;
		}
	} else {
		mkdirSync(base, { recursive: true, mode: 0o700 });
		const created = lstatOrUndefined(base);
		if (created === undefined || !created.isDirectory()) {
			return undefined;
		}
		if ((created.mode & 0o077) !== 0) {
			return undefined;
		}
	}
	// A FRESH directory per acquisition: `mkdtemp` creates with `0o700` and
	// fails rather than reusing an existing path.
	return mkdtempSync(join(base, "specimen-"));
}

/** `lstat`, or `undefined` when the path does not exist. */
function lstatOrUndefined(path: string): Stats | undefined {
	try {
		return lstatSync(path);
	} catch {
		return undefined;
	}
}

/**
 * Write ONE specimen with EXCLUSIVE creation.
 *
 * `wx` fails if the path exists, so an existing file — including a symbolic
 * link — is never followed or overwritten. Permissions are requested at
 * creation (`0o600`) for a file that cannot pre-exist.
 */
function writeSpecimenFile(
	directory: string,
	record: PckPublicResponseSpecimenRecord,
): void {
	const path = join(directory, "public-response.json");
	writeFileSync(path, `${JSON.stringify(record)}\n`, {
		encoding: "utf8",
		mode: 0o600,
		flag: "wx",
	});
}

/**
 * Record ONE bounded specimen.
 *
 * It is the SINGLE write path, and it is failure-isolated: a filesystem error —
 * or an authorization refusal — never changes the attempt's outcome.
 */
export function recordPckPublicResponseSpecimen(input: {
	readonly publicResponse: string;
	readonly jsonParsed: boolean;
	readonly capturedAt: string;
	readonly route: "b_prime" | "legacy";
	readonly effective: PckEffectiveRequestAuthority | undefined;
	readonly sessionId?: string;
	readonly decisionId?: string;
	readonly providerRequestId?: string;
}): void {
	try {
		if (specimenWritten) {
			return;
		}
		// THE EFFECTIVE AUTHORITY ONLY. A requested-but-not-applied policy,
		// an unauthorized provider, model or endpoint, a missing authority and
		// a legacy route all FAIL CLOSED.
		if (
			evaluatePckSpecimenAuthority({
				route: input.route,
				effective: input.effective,
			}) !== "authorized"
		) {
			return;
		}
		const effective = input.effective as PckEffectiveRequestAuthority & {
			readonly policyId: string;
			readonly providerId: string;
			readonly modelId: string;
		};
		const endpointOrigin = normalizeEndpointOrigin(effective.baseUrl);
		if (endpointOrigin === undefined) {
			return;
		}
		const text = input.publicResponse;
		// An empty public response is not a specimen.
		if (text.trim().length === 0) {
			return;
		}
		// TERMINAL CORRECTION-01 — review follow-up (W1).
		//
		// A CONSERVATIVE REFUSAL OF AMBIGUOUS REASONING BOUNDARIES.
		//
		// The shared normalization removes COMPLETED `<think>…</think>`
		// blocks only. This experiment investigates responses terminated by
		// OUTPUT-BUDGET EXHAUSTION, where the reasoning block can be
		// UNTERMINATED or its closing tag TRUNCATED — the residual marker then
		// survives normalization and the text may still carry private
		// reasoning. The diagnostic therefore refuses any text that still
		// contains a `think` marker shape rather than persisting it. An
		// unterminated block leaves its OPENING marker behind, so both shapes
		// are caught by the same test.
		//
		// It is NOT a proof that arbitrary generated text contains no
		// reasoning: it is a bounded refusal for the KNOWN marker shapes. The
		// shared parser is deliberately NOT changed, and a refusal does not
		// consume the one-shot acquisition, so an ambiguous boundary cannot
		// waste the authorized attempt.
		if (/<\/?think\b/i.test(text)) {
			return;
		}
		const directory = prepareSpecimenDestination();
		if (directory === undefined) {
			return;
		}
		writeSpecimenFile(directory, {
			capturedAt: input.capturedAt,
			sessionId: input.sessionId,
			decisionId: input.decisionId,
			providerRequestId: input.providerRequestId,
			route: "b_prime",
			policyId: effective.policyId,
			providerId: effective.providerId,
			modelId: effective.modelId,
			endpointOrigin,
			publicTextByteSize: Buffer.byteLength(text, "utf8"),
			publicTextCharCount: text.length,
			jsonParsed: input.jsonParsed,
			publicResponse: text,
		});
		specimenWritten = true;
	} catch {
		// The diagnostic must never affect the attempt.
	}
}
