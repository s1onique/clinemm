/**
 * ACT-CLINEMM-HAA-03-03 — SCOPED SOURCE-REVISION PRECONDITION.
 *
 * THE ASSERTION
 * -------------
 * A source revision is an OPAQUE, VERSIONED assertion produced ONLY from a
 * complete, ordinary observation of one regular text file. It binds:
 *
 *   - the intended SOURCE SUBJECT — the resolved path the observation (and the
 *     guarded edit) addresses, as a SHA-256 digest so no private absolute path
 *     is ever exposed; and
 *   - the EXACT RAW BYTES the returned text was decoded from — as a plain
 *     SHA-256 digest of the file's raw bytes, NOT of the decoded, normalized or
 *     line-numbered text the model saw.
 *
 * WHAT IT IS NOT
 * --------------
 *   - It is NOT a credential, an approval, a proof of model attention, or a
 *     proof that any content was read into a model's context.
 *   - It is NOT a persistent anchor, token service or registry: nothing is
 *     retained beyond the string itself.
 *   - It is NOT a concurrency guarantee. It qualifies a bounded source check
 *     performed by the selected writer; the selected writer is an ordinary
 *     asynchronous filesystem write and establishes no atomic
 *     compare-and-swap against independent writers.
 *
 * ABSENCE IS "NO REVISION-QUALIFIED CLAIM"
 * ----------------------------------------
 * An observation that is partial, truncated, capped, served from a cache URI,
 * binary/image, or otherwise unqualified produces NO assertion. Its absence
 * means "not established", never "unchanged".
 *
 * A caller that omits `expected_revision` on the edit keeps the incumbent
 * legacy behaviour and receives NO revision-qualified guarantee. A caller that
 * SUPPLIES one expresses an obligation that is never silently downgraded.
 */

import { createHash } from "node:crypto";
import type { AgentToolContext } from "@cline/shared";
import type { ToolSourceRevisionFact } from "../types";
import { EditOperationError } from "./edit-observation";

const SOURCE_REVISION_SCHEME = "cline-source-revision";
const SOURCE_REVISION_VERSION = "1";

/**
 * Domain separator for the subject digest, so a subject digest can never be
 * confused with a content digest of a file whose bytes happen to be a path.
 */
const SUBJECT_DIGEST_DOMAIN = "cline-source-subject:1\n";

const HEX_DIGEST = /^[0-9a-f]{64}$/;

/**
 * The DECLARED SOURCE SCOPE of the assertion.
 *
 * This is the incumbent authorized path scope: the resolved absolute path the
 * reader/editor actually addressed. The assertion never grants access to that
 * path and never widens it; a mismatching subject refuses.
 */
export interface SourceRevisionAssertion {
	/** SHA-256 of the resolved source subject (never the path itself). */
	readonly subjectDigest: string;
	/** SHA-256 of the raw bytes the observed text was decoded from. */
	readonly contentDigest: string;
}

/**
 * The typed refusal vocabulary of the precondition.
 *
 * These are the ACTUAL reasons a guarded operation can be refused; they are
 * carried both on the typed error and on the structural failure category the
 * observation seam reports.
 */
export type SourceRevisionRefusalReason =
	| "revision_invalid_assertion"
	| "revision_mismatch"
	| "revision_unsupported_scope"
	| "revision_unavailable";

/**
 * The typed refusal raised by the guarded editor boundary.
 *
 * It extends {@link EditOperationError} so the incumbent structural
 * classification (`classifyEditFailure`) reports its category WITHOUT
 * substring-matching model prose, and so the incumbent failure reporting keeps
 * working unchanged.
 *
 * A refusal is NOT a success, NOT an instruction to retry silently, and NOT
 * proof of any effect: the guarded operation returned before any write.
 */
export class SourceRevisionPreconditionError extends EditOperationError {
	constructor(
		message: string,
		readonly reason: SourceRevisionRefusalReason,
	) {
		super(message, reason);
		this.name = "SourceRevisionPreconditionError";
	}
}

/**
 * The digest of the resolved source subject.
 *
 * The subject is the resolved absolute path under the incumbent authorized
 * path handling. It is digested, never emitted, so no private absolute path is
 * exposed by the assertion.
 */
export function sourceSubjectDigest(resolvedAbsolutePath: string): string {
	return createHash("sha256")
		.update(SUBJECT_DIGEST_DOMAIN, "utf8")
		.update(resolvedAbsolutePath, "utf8")
		.digest("hex");
}

/**
 * The digest of the exact RAW BYTES of the source.
 *
 * Raw bytes are deliberately distinct from the decoded / normalized / displayed
 * text: the assertion qualifies the bytes, never a lossy view of them.
 */
export function sourceContentDigest(rawBytes: Uint8Array): string {
	return createHash("sha256").update(rawBytes).digest("hex");
}

/** Format an assertion into its opaque, versioned wire form. */
export function formatSourceRevision(
	subjectDigest: string,
	contentDigest: string,
): string {
	return `${SOURCE_REVISION_SCHEME}:${SOURCE_REVISION_VERSION}:${subjectDigest}:${contentDigest}`;
}

export type SourceRevisionParseResult =
	| { readonly ok: true; readonly assertion: SourceRevisionAssertion }
	| { readonly ok: false; readonly detail: string };

/**
 * Parse an assertion from its wire form.
 *
 * The grammar is EXACT: a wrong scheme, a wrong version, a missing field, an
 * extra field, or a non-hex digest is rejected. Nothing is coerced, repaired
 * or guessed — an unparseable assertion is INVALID, never ABSENT.
 */
export function parseSourceRevision(token: unknown): SourceRevisionParseResult {
	if (typeof token !== "string") {
		return { ok: false, detail: "expected_revision must be a string" };
	}
	const parts = token.split(":");
	if (parts.length !== 4) {
		return {
			ok: false,
			detail:
				"expected_revision must have the form cline-source-revision:1:<subject>:<content>",
		};
	}
	const [scheme, version, subjectDigest, contentDigest] = parts;
	if (scheme !== SOURCE_REVISION_SCHEME) {
		return {
			ok: false,
			detail: `expected_revision scheme must be ${SOURCE_REVISION_SCHEME}`,
		};
	}
	if (version !== SOURCE_REVISION_VERSION) {
		return {
			ok: false,
			detail: `expected_revision version must be ${SOURCE_REVISION_VERSION}`,
		};
	}
	if (
		subjectDigest === undefined ||
		contentDigest === undefined ||
		!HEX_DIGEST.test(subjectDigest) ||
		!HEX_DIGEST.test(contentDigest)
	) {
		return {
			ok: false,
			detail: "expected_revision digests must be 64 lowercase hex characters",
		};
	}
	return { ok: true, assertion: { subjectDigest, contentDigest } };
}

// =============================================================================
// The additive read-side reporting channel
// =============================================================================

/**
 * The tool-context metadata key that carries the SOURCE-REVISION REPORTER.
 *
 * The read tool envelope installs it; the read executor reads it. It is the
 * same additive-channel pattern the incumbent observation fact uses: the
 * executor owns the observation, the envelope owns the result.
 */
export const SOURCE_REVISION_REPORTER_METADATA_KEY =
	"__clineSourceRevisionReporter";

export type SourceRevisionReporter = (fact: ToolSourceRevisionFact) => void;

export function readSourceRevisionReporter(
	metadata: Record<string, unknown> | undefined,
): SourceRevisionReporter | undefined {
	if (!metadata) {
		return undefined;
	}
	const reporter = metadata[SOURCE_REVISION_REPORTER_METADATA_KEY];
	if (typeof reporter !== "function") {
		return undefined;
	}
	return reporter as SourceRevisionReporter;
}

/**
 * Report the source revision established by an observation.
 *
 * A reporter that THROWS must never fail the read: the observation already
 * happened, so the assertion's delivery is best-effort and the read's own
 * outcome is preserved.
 */
export function reportSourceRevision(
	reporter: SourceRevisionReporter | undefined,
	fact: ToolSourceRevisionFact,
): void {
	if (!reporter) {
		return;
	}
	try {
		reporter(fact);
	} catch {
		// The assertion is additive. Its delivery NEVER changes the outcome.
	}
}

/**
 * The tool context the reporter travels on.
 *
 * The context is COPIED, never mutated: the caller's own metadata is preserved
 * exactly, and only the reporter key is added.
 */
export function withSourceRevisionReporter(
	context: AgentToolContext,
	reporter: SourceRevisionReporter,
): AgentToolContext {
	return {
		...context,
		metadata: {
			...(context.metadata ?? {}),
			[SOURCE_REVISION_REPORTER_METADATA_KEY]: reporter,
		},
	};
}
