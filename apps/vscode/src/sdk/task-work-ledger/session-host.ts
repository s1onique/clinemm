/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 AMENDMENT-01 (W5/W6) — production
 * integration for the Task Work Ledger.
 *
 * This module is the ONLY place the extension turns a TWL binding into something
 * the ordinary execution path can reach:
 *
 *   - `openTaskWorkLedgerBinding` opens (restores or initializes) exactly ONE
 *     ledger for a session and registers it under that session id;
 *   - `createTaskWorkLedgerTool` registers the single stable model-callable tool
 *     over the SDK's existing tool infrastructure;
 *   - `recordTaskWorkLedgerRound` feeds REAL runtime round observations into the
 *     compiled Elm kernel, which owns the quantum accounting;
 *   - `taskWorkLedgerSuffix` renders the bounded, append-only projection.
 *
 * The tool exposes PROPOSALS ONLY: inspect, propose a breakdown, select an
 * eligible objective, propose a checkpoint and next action, report a blocker and
 * request verification. Initialization, restoration, host observations, receipt
 * consumption, quantum accounting, withdrawal and terminal disposition are
 * HOST-ONLY and are not reachable from the model surface.
 */

import { createHash } from "node:crypto"
import { readdirSync } from "node:fs"

import type { AgentTool } from "@cline/shared"
import { resolveSessionDataDir } from "@cline/shared/storage"
// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): the EXISTING consolidated
// Flight Recorder is reused for the recovery evidence. It is the same
// recorder the TWL allocation shadow publishes to, so no separate telemetry
// store is introduced.
import { recordCompletionIncident } from "@shared/completion-incident-flight-recorder"
import type {
	ClineTerminalTaskTiming,
	ClineTerminalTelemetryReport,
	ClineTerminalTelemetryRuntimeOutcome,
} from "@shared/ExtensionMessage"
import type { TwlProgress } from "@shared/twl-progress"
import { Logger } from "@/shared/services/Logger"
import type { CommandJobManager } from "../command-job-manager"
// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W2): the centralized
// feature-default registry's resolved activation decision.
import { resolveHepTwlAllocationShadowArmedFromProfile, resolveIwadInitialAllocationEnabled } from "../dogfood-feature-activation"
import {
	getHepTwlAllocationShadowAssets,
	type HepTwlAllocationShadowInstallation,
	installHepTwlAllocationShadow,
	publishHepTwlAllocationShadowReceiptToFlightRecorder,
} from "../hep-twl-allocation-shadow"
import {
	ACCEPTED_ANSWER_OCCURRENCE_AUTHORITY,
	confirmAcceptedAnswerAtCompletionBoundary,
	currentAcceptedAnswerOccurrence,
	forgetAcceptedAnswerOccurrence,
	TWL_ACCEPTED_ANSWER_EVIDENCE_SCHEME,
	TWL_ANSWER_DELIVERY_CONDITION,
	type TWLAnswerOccurrenceAuthority,
} from "./accepted-answer-occurrence"
import {
	isTaskQualificationAdmissionIncompatible,
	peekSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
	resolveQualificationAuthority,
	settleSessionExecutionPolicy,
	TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE,
	TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE,
	TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
	type TWLExecutableQualificationProfile,
} from "./activation-policy"
import { TWL_ALLOCATION_ELIGIBILITY_PROXY_LIMITATIONS } from "./allocation-advisory"
import {
	buildTwlAllocationEvidence,
	TWL_ALLOCATION_ABSENCE_ENABLED_NO_EVENTS,
	TWL_ALLOCATION_ABSENCE_POSITIVELY_DISABLED,
	TWL_ALLOCATION_ABSENCE_UNOBSERVED,
	TWL_ALLOCATION_EVIDENCE_DECOMPOSITION_PROJECTION_FAILED,
	TWL_ALLOCATION_EVIDENCE_DECOMPOSITION_UNAVAILABLE,
	TWL_ALLOCATION_EVIDENCE_RUNTIME_UNAVAILABLE_NO_BINDING,
	TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE,
	TWL_ATTEMPT_ECONOMICS_EXPORT_BUDGET,
	TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_BUDGET,
	TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_CUT,
	TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_NO_OBSERVATION,
	TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_PROJECTION_FAILED,
	TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_SCOPE,
	type TwlAllocationAbsence,
	type TwlAllocationEvidence,
	twlAllocationTimelineUnavailableReason,
} from "./allocation-evidence"
import {
	projectCommittedDecomposition,
	TWL_COMMITTED_DECOMPOSITION_BUDGET_UNAVAILABLE_REASON,
	type TWLCommittedDecomposition,
	type TWLCommittedDecompositionOrigin,
} from "./committed-decomposition"
import {
	decideCompletionHoldDeadEndTermination,
	decideStaleTerminalQualification,
	observeQualificationRecovery,
	type TWLStaleTerminalQualificationDrain,
	type TWLStaleTerminalQualificationInput,
	type TWLStaleTerminalQualificationRecovery,
	type TWLStaleTerminalQualificationTerminality,
} from "./completion-hold-dead-end"
import type { TWLOpOutcome, TWLQualificationRequirement } from "./contracts"
import {
	TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_HOST_VERIFICATION_ONLY,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
} from "./contracts"
import { type AttemptEconomicsEvidence, exportAttemptEconomicsEvidence } from "./dispatch-attribution"
import {
	dispatchAttributionProjectionForSession,
	releaseDispatchAttributionForSession,
	setDispatchAttributionBindingResolver,
} from "./dispatch-attribution-runtime"
import type { TWLEffectJson, TWLProjectionJson, TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"
import { disposeTWLEvidenceLocationGrant, openTWLEvidenceLocation, type TWLEvidenceLocation } from "./evidence-location"
import type { TwlEvolutionCut, TwlEvolutionTimelineResult } from "./evolution-timeline"
import { consumeExecutableQualificationEvidence } from "./executable-qualification-consumer"
import {
	computeSubjectIdentity,
	resolveExecutableQualificationEvaluationRoot,
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_TRUSTED_EXPECTATIONS,
} from "./executable-qualification-predicate"
import {
	admitAuthorizedExecutablePredicate,
	produceExecutableQualificationEvidence,
	type TWLAuthorizedExecutablePredicate,
} from "./executable-qualification-producer"
import { clearExecutionStagnationSettlement, readExecutionStagnationSettlement } from "./execution-stagnation-settlement"
import { contractForItem } from "./host-verification"
import { buildTaskWorkLedgerTool, TASK_WORK_LEDGER_TOOL_NAME } from "./ledger-tool"
import {
	bindLocalQualificationToCommittedRequirement,
	classifyLocalQualificationRepairEligibility,
	consumeBoundLocalQualification,
	establishBoundLocalQualificationApplicability,
	type TWLLocalQualificationBinding,
	type TWLRecordedLocalQualificationAuthority,
	withdrawRecordedLocalQualification,
} from "./local-qualification-authority"
import {
	hasAuthorizedLocalCheckCapability,
	runLocalWorkingCopyQualification,
	TWL_LOCAL_QUALIFICATION_ORACLE,
	type TWLAuthorizedLocalCheck,
	type TWLLocalAssuranceRequirement,
} from "./local-working-copy-qualification"
// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04 (DEV-04, W1/W2): the
// product composition of the per-obligation executable verification authority.
// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (DEV-04-C1, W1/W2): the
// HOST-owned admission of ONE executable obligation together with ITS OWN
// authorized predicate (including the trusted oracle identity).
import {
	admitProductExecutableObligation,
	type TWLAdmittedProductExecutableObligation,
	type TWLProductExecutableObligationSpec,
} from "./product-executable-obligation"
// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A1 (DEV-04-C1-A1, W2):
// the DURABLE record of which oracle this session's obligation was authorized
// against, so a re-attachment (including in another process) cannot silently
// reauthorize a modified oracle by hashing its current bytes.
import {
	classifyProductExecutableObligationSetIntentProvenance,
	decideProductExecutableObligationRestoration,
	productExecutableObligationContractDigest,
	productExecutableObligationSetDigest,
	readProductExecutableObligationAuthorizationState,
	recordProductExecutableObligationAuthorization,
	recordProductExecutableObligationSetIntent,
} from "./product-executable-obligation-selection"
import { provisionProductExecutableVerification } from "./product-verification-provisioning"
import { deriveTwlProgress, unavailableTwlProgress } from "./progress-projection"
import { renderActiveObjectiveInstruction } from "./request-instruction"
import type { CommittedGrantSnapshot } from "./resource-grant-evidence"
import type { TWLRuntimeObservationAuthority } from "./runtime-evidence-reference"
import {
	clearQualificationRepairOwed,
	openTaskWorkLedgerForSession,
	recordQualificationRepairOwed,
	type TaskWorkLedgerSessionBinding,
	type TWLSessionBindingOptions,
} from "./session-binding"
import { SidecarTWLSnapshotStore } from "./snapshot-store"
import { peekTaskApplicability, peekTaskApplicabilityOwnership, type TWLTaskApplicabilityOwnership } from "./task-applicability"
import { releaseTaskApplicabilityBinding } from "./task-applicability-intent"
import { clearTaskEvidenceViewGrants } from "./task-evidence-grant"
import { buildTaskEvidenceViewTool } from "./task-evidence-tool"
import { bindTaskTimingToSubject } from "./terminal-task-timing"
import {
	buildTerminalTelemetryReport,
	resolveTerminalTelemetryAvailability,
	resolveTerminalTelemetryAvailabilitySafely,
	TWL_TELEMETRY_REASON_AUTHORITY_UNKNOWN,
	TWL_TELEMETRY_REASON_BINDING_ABSENT,
	TWL_TELEMETRY_REASON_SNAPSHOT_MISSING,
} from "./terminal-telemetry-report"

/**
 * The model-callable tool's name, re-exported from the model surface module so
 * call sites keep importing it from the attachment seam.
 */
export { TASK_WORK_LEDGER_TOOL_NAME }

const registry = new Map<string, TaskWorkLedgerSessionBinding>()

/**
 * ACT-CLINEMM-AA-05-29-C1: the LIVE session-owned evidence-location grants, by
 * session. Populated at the authoritative identity boundary where the grant is
 * established and cleared on disposal, so the host-owned publication capability
 * derives from the SAME incumbent incarnation and never from a second resolved
 * directory or a frozen pathname.
 */
const liveEvidenceLocations = new Map<string, TWLEvidenceLocation>()

/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01 — AMENDMENT A1 (A1.5) —
 * THE TRUSTED OPERATOR DISPOSITION AUTHORIZATION.
 *
 * THE DEFECT THIS CARRIES
 * -----------------------
 * The operator explicitly authorized acceptance of RED_NOT_REPRODUCED and the
 * withdrawal of the now-inapplicable repair work. The model understood the
 * authorization and attempted legal reconciliation, and could not: the
 * model-facing ledger tool has NO withdrawal operation (the kernel transition
 * `withdrawItem` and `coordinator.withdraw` both exist, but the tool's dispatch
 * answers `unsupported operation: withdraw`). The run then burned 15 model
 * requests against `unresolved_children:root` without settling anything.
 *
 * WHY A HOST-OWNED CARRIER AND NOT A MODEL ARGUMENT
 * -------------------------------------------------
 * A1.5 is explicit: a model-supplied boolean such as `operatorAuthorized: true`
 * is NOT sufficient authorization evidence. So the authorization is recorded
 * HERE, by the HOST, through {@link recordOperatorDispositionAuthorization} —
 * the model cannot write this map, and the ledger tool NEVER reads an
 * authorization fact out of the model's tool arguments.
 *
 * WHAT AN AUTHORIZATION IS BOUND TO
 * ---------------------------------
 *   - the SESSION identity (the task): it is keyed by session id and RELEASED
 *     with the session binding, exactly like the incumbent qualification
 *     demonstrations/contracts, so it can never transfer to another task;
 *   - the EXACT affected OBLIGATION identities (never a blanket scope);
 *   - the PERMITTED DISPOSITION (today only `withdraw_inapplicable`).
 *
 * WHAT IT DOES NOT GRANT
 * ----------------------
 *   - no execution authority (it settles work, it never runs work);
 *   - no completion authority (the kernel still decides completion);
 *   - no blanket withdrawal of arbitrary mandatory obligations: an item outside
 *     the recorded identity set is REFUSED, and an item is never withdrawn
 *     automatically.
 */
export type TWLOperatorDisposition = "withdraw_inapplicable"

/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W1) — the BOUNDED storage
 * limits of the authorization registry.
 *
 * The registry is in-process and host-owned, but "in-process" is not a
 * lifecycle: without an explicit ceiling a session that requested many small
 * authorizations would accumulate them for the whole run. The limits are
 * deliberately small — the operator authorizes a HANDFUL of specific
 * obligations, never a corpus — and registration beyond them is REFUSED
 * rather than evicting a still-applicable authority.
 */
const TWL_MAX_OPERATOR_DISPOSITIONS_PER_SESSION = 32
const TWL_MAX_OPERATOR_AUTHORIZED_OBLIGATIONS_PER_SESSION = 256

export interface TWLOperatorDispositionAuthorization {
	/** The exact obligation identities this authorization covers. */
	readonly itemIds: ReadonlySet<string>
	/** The ONLY disposition the operator permitted for them. */
	readonly disposition: TWLOperatorDisposition
	/** The operator-facing reason retained with the disposition. */
	readonly reason: string
	/** When the host recorded it (diagnostic only). */
	readonly recordedAt: number
	/**
	 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W1) — THE COMMITTED
	 * APPLICABILITY BINDING.
	 *
	 * An authorization is bound to the APPLICABLE OBLIGATION, not merely to an
	 * id string: the committed condition the obligation carried when the
	 * operator decided, and the committed engineering revision in force at that
	 * moment. A replacement obligation that later reuses the same id under a
	 * DIFFERENT committed condition is therefore a DIFFERENT subject, and the
	 * earlier authority does not transfer to it.
	 *
	 * ABSENT only for a record created through the low-level host primitive
	 * without a binding (the incumbent shape). Every record produced by the
	 * PRODUCTION INGRESS carries it.
	 */
	readonly conditions?: ReadonlyMap<string, string>
	/** The committed engineering revision in force when the operator decided. */
	readonly engineeringRevision?: number
}

/** The committed-condition fingerprint of one obligation (absent => ""). */
function conditionFingerprint(condition: string | null | undefined): string {
	return typeof condition === "string" ? condition : ""
}

const operatorDispositionAuthorizations = new Map<string, TWLOperatorDispositionAuthorization[]>()

/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (§1) — THE REGISTRATION RESULT
 * CONTRACT.
 *
 * Registration can genuinely REFUSE: the two ceilings refuse rather than evict a
 * still-applicable authority. A repeat of an already-covered subject registers
 * nothing new, and a genuinely new subject is recorded. Returning `void` made
 * all three outcomes identical, so a caller could report a successful
 * authorization for an authorization that was never recorded. This is the
 * complete, truthful answer, and every refusal is all-or-nothing: a partially
 * applicable authorization is never created.
 */
export type TWLOperatorDispositionRegistrationResult =
	/** A new record now covers exactly these obligations. */
	| { readonly kind: "recorded"; readonly itemIds: readonly string[] }
	/** Everything requested was already applicable; nothing new was registered. */
	| { readonly kind: "already_applicable"; readonly itemIds: readonly string[] }
	/** NOTHING was registered: the complete requested authorization is refused. */
	| { readonly kind: "refused"; readonly reason: string; readonly detail: string }

/**
 * Record a TRUSTED, host-owned operator authorization for ONE task's specific
 * obligations.
 *
 * THIS IS THE HOST-ONLY PRIMITIVE, NOT THE OPERATOR INGRESS. Production reaches
 * it through `authorizeOperatorObligationDisposition`
 * (`operator-disposition-ingress.ts`), which resolves the ACTIVE task's
 * committed ledger, validates that every named obligation is still applicable,
 * binds the exact committed condition and revision, and only then calls this.
 * The model can never call either of them.
 *
 * Registration is IDEMPOTENT (an obligation already covered for the same
 * disposition under the SAME committed condition is not recorded twice) and
 * BOUNDED (see the limits above: it REFUSES rather than evicting a
 * still-applicable authority). A record whose binding no longer covers a
 * requested obligation is SUPERSEDED for that obligation, so the registry holds
 * at most one applicable binding per (disposition, obligation) and a stale
 * record can never outlive — or mask — the applicable one.
 */
export function recordOperatorDispositionAuthorization(input: {
	readonly sessionId: string
	readonly itemIds: readonly string[]
	readonly disposition: TWLOperatorDisposition
	readonly reason: string
	readonly recordedAt?: number
	/** Per-obligation committed condition fingerprint (production ingress). */
	readonly conditions?: ReadonlyMap<string, string>
	/**
	 * The committed engineering revision in force (production ingress).
	 *
	 * ITS ACTUAL ROLE: PROVENANCE and deduplication metadata. It is retained with
	 * the record for diagnosis, and it is deliberately NOT an applicability gate:
	 * unrelated ledger progress must not invalidate an otherwise applicable
	 * multi-item authorization, and the applicability read never consults it.
	 */
	readonly engineeringRevision?: number
}): TWLOperatorDispositionRegistrationResult {
	const sessionId = typeof input.sessionId === "string" ? input.sessionId.trim() : ""
	if (sessionId.length === 0) {
		return { kind: "refused", reason: "no_task_named", detail: "The authorization names no task, so nothing was recorded." }
	}
	const itemIds = new Set(
		input.itemIds
			.filter((itemId): itemId is string => typeof itemId === "string" && itemId.trim().length > 0)
			.map((itemId) => itemId.trim()),
	)
	// An authorization that names NO obligation is not an authorization at all.
	if (itemIds.size === 0) {
		return {
			kind: "refused",
			reason: "no_obligation_named",
			detail: "The authorization names no obligation, so nothing was recorded.",
		}
	}

	const existing = operatorDispositionAuthorizations.get(sessionId) ?? []
	// Classify every requested obligation. An obligation is ALREADY APPLICABLE
	// when a record already covers it for this disposition under the SAME
	// committed condition — the revision is provenance, not a gate, so unrelated
	// progress never forces a second record for one subject.
	const alreadyApplicable = new Set<string>()
	const fresh = new Set<string>()
	for (const itemId of itemIds) {
		const requestedCondition = input.conditions?.get(itemId) ?? ""
		const covering = existing.some(
			(entry) =>
				entry.disposition === input.disposition &&
				entry.itemIds.has(itemId) &&
				(entry.conditions?.get(itemId) ?? "") === requestedCondition,
		)
		if (covering) alreadyApplicable.add(itemId)
		else fresh.add(itemId)
	}
	if (fresh.size === 0) return { kind: "already_applicable", itemIds: [...alreadyApplicable] }

	// SUPERSEDE. A record that holds a fresh obligation holds it under a
	// DIFFERENT committed binding, so it no longer covers the subject the
	// operator is deciding about now. Its coverage of those obligations is
	// REPLACED — never left in front of the new one — which both bounds storage
	// and removes the stale-record-masks-applicable-record hazard at its source.
	const retained: TWLOperatorDispositionAuthorization[] = []
	for (const entry of existing) {
		if (entry.disposition !== input.disposition) {
			retained.push(entry)
			continue
		}
		let supersedes = false
		for (const itemId of entry.itemIds) {
			if (fresh.has(itemId)) {
				supersedes = true
				break
			}
		}
		if (!supersedes) {
			retained.push(entry)
			continue
		}
		const remainingIds = new Set<string>()
		for (const itemId of entry.itemIds) if (!fresh.has(itemId)) remainingIds.add(itemId)
		if (remainingIds.size === 0) continue
		const conditions = entry.conditions === undefined ? undefined : new Map(entry.conditions)
		for (const itemId of entry.itemIds) if (!remainingIds.has(itemId)) conditions?.delete(itemId)
		retained.push({ ...entry, itemIds: remainingIds, ...(conditions === undefined ? {} : { conditions }) })
	}

	// BOUNDED: never grow past a ceiling, and never evict a still-applicable
	// authority to make room. The refusal is TOTAL: nothing is registered.
	if (retained.length >= TWL_MAX_OPERATOR_DISPOSITIONS_PER_SESSION) {
		return {
			kind: "refused",
			reason: "authorization_capacity_exhausted",
			detail:
				`This task already holds the maximum of ${TWL_MAX_OPERATOR_DISPOSITIONS_PER_SESSION} recorded ` +
				"authorizations, an existing one is never evicted to make room, and nothing was authorized.",
		}
	}
	const authorizedObligations = new Set<string>()
	for (const entry of retained) for (const itemId of entry.itemIds) authorizedObligations.add(itemId)
	if (authorizedObligations.size + fresh.size > TWL_MAX_OPERATOR_AUTHORIZED_OBLIGATIONS_PER_SESSION) {
		return {
			kind: "refused",
			reason: "authorization_capacity_exhausted",
			detail:
				`This task already holds the maximum of ${TWL_MAX_OPERATOR_AUTHORIZED_OBLIGATIONS_PER_SESSION} ` +
				"authorized obligations, an existing one is never evicted to make room, and nothing was authorized.",
		}
	}

	retained.push({
		itemIds: fresh,
		disposition: input.disposition,
		reason: input.reason,
		recordedAt: input.recordedAt ?? Date.now(),
		...(input.conditions === undefined ? {} : { conditions: new Map(input.conditions) }),
		...(input.engineeringRevision === undefined ? {} : { engineeringRevision: input.engineeringRevision }),
	})
	operatorDispositionAuthorizations.set(sessionId, retained)
	return { kind: "recorded", itemIds: [...fresh] }
}

/**
 * Read the authorization that covers ONE obligation for ONE disposition, or
 * `undefined` when the operator never authorized it. A foreign item identity, a
 * different disposition and a different session all answer `undefined`.
 *
 * This is the IDENTITY read: it does not consult committed state. The
 * model-facing withdrawal uses {@link readApplicableOperatorDispositionAuthorization},
 * which additionally proves the obligation is still the SUBJECT the operator
 * authorized.
 */
export function readOperatorDispositionAuthorization(
	sessionId: string | undefined,
	itemId: string,
	disposition: TWLOperatorDisposition,
): TWLOperatorDispositionAuthorization | undefined {
	if (typeof sessionId !== "string") return undefined
	const recorded = operatorDispositionAuthorizations.get(sessionId.trim())
	if (recorded === undefined) return undefined
	const subject = typeof itemId === "string" ? itemId.trim() : ""
	if (subject.length === 0) return undefined
	return recorded.find((entry) => entry.disposition === disposition && entry.itemIds.has(subject))
}

/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W1) — THE APPLICABILITY READ.
 *
 * The authority covers the obligation the OPERATOR decided about, not whatever
 * the id happens to point at later. A record carrying a committed-condition
 * binding therefore answers `undefined` unless the CURRENT committed condition
 * of that obligation is the one the operator authorized.
 *
 * A record with NO binding (the incumbent low-level shape) keeps the incumbent
 * identity semantics, so the incumbent witness is unchanged.
 */
export function readApplicableOperatorDispositionAuthorization(
	sessionId: string | undefined,
	itemId: string,
	disposition: TWLOperatorDisposition,
	committedCondition: string | null | undefined,
): TWLOperatorDispositionAuthorization | undefined {
	if (typeof sessionId !== "string") return undefined
	const recorded = operatorDispositionAuthorizations.get(sessionId.trim())
	if (recorded === undefined) return undefined
	const subject = typeof itemId === "string" ? itemId.trim() : ""
	if (subject.length === 0) return undefined
	const current = conditionFingerprint(committedCondition)
	// ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (§3): select an APPLICABLE
	// record DIRECTLY, newest first. Taking the first identity-matching record and
	// checking its binding AFTERWARDS let a stale record bound to a superseded
	// condition short-circuit the search, masking a newer record that matches the
	// current committed condition — the authorized withdrawal was then refused.
	for (let index = recorded.length - 1; index >= 0; index -= 1) {
		const entry = recorded[index]
		if (entry.disposition !== disposition || !entry.itemIds.has(subject)) continue
		const bound = entry.conditions?.get(subject)
		// A record with NO binding keeps the incumbent identity semantics.
		if (bound === undefined || bound === current) return entry
	}
	return undefined
}

/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W1) — CONSUME AN AUTHORIZATION
 * WHOSE APPLICABILITY HAS ENDED.
 *
 * A withdrawal SETTLES the obligation, so the authority that permitted it
 * covers nothing afterwards. Consuming it here means a later request for the
 * same — now already disposed — obligation is answered by the KERNEL's own
 * duplicate refusal rather than by authority the operator no longer needs to
 * have granted.
 *
 * Consumption is exact: only the settled obligation leaves the record, and a
 * record that covers nothing is removed entirely.
 */
export function consumeOperatorDispositionAuthorization(sessionId: string | undefined, itemId: string): void {
	if (typeof sessionId !== "string") return
	const key = sessionId.trim()
	const recorded = operatorDispositionAuthorizations.get(key)
	if (recorded === undefined) return
	const subject = typeof itemId === "string" ? itemId.trim() : ""
	if (subject.length === 0) return
	const remaining: TWLOperatorDispositionAuthorization[] = []
	for (const entry of recorded) {
		if (!entry.itemIds.has(subject)) {
			remaining.push(entry)
			continue
		}
		const itemIds = new Set(entry.itemIds)
		itemIds.delete(subject)
		if (itemIds.size === 0) continue
		const conditions = entry.conditions === undefined ? undefined : new Map(entry.conditions)
		conditions?.delete(subject)
		remaining.push({ ...entry, itemIds, ...(conditions === undefined ? {} : { conditions }) })
	}
	if (remaining.length === 0) operatorDispositionAuthorizations.delete(key)
	else operatorDispositionAuthorizations.set(key, remaining)
}

/** Release this session's authorizations (binding disposal / test hygiene). */
export function clearOperatorDispositionAuthorizations(sessionId: string | undefined): void {
	if (typeof sessionId !== "string") return
	operatorDispositionAuthorizations.delete(sessionId.trim())
}

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W4):
 * THE AUTHORIZED QUALIFICATION EXECUTION AUTHORITIES.
 *
 * `qualificationExecutors` holds the incumbent `CommandJobManager` that can run
 * the authorized predicate for a session, and `qualificationWorkspaceRoots`
 * holds the workspace root the subject is evaluated in.
 *
 * They are recorded at the authoritative identity boundary — where the host
 * already knows the manager and the workspace — so the runtime's completion
 * gate can execute the authorized verification without inventing a second
 * execution authority.
 *
 * A session with NO executor genuinely has no authorized execution route, and
 * the qualification is then unproducible for it — which the dead-end decision
 * observes truthfully.
 */
const qualificationExecutors = new Map<string, CommandJobManager>()
const qualificationWorkspaceRoots = new Map<string, string>()

/**
 * ACT-CLINEMM-DEV-02A — THE DURABLE-AUTHORIZATION RECORD SCOPE FOR ONE
 * AUTHORIZED EXECUTABLE OBLIGATION.
 *
 * The incumbent single-obligation path records under the bare session id, and
 * that behaviour is conserved EXACTLY. A host that authorizes SEVERAL obligations
 * needs one pinned oracle and one pinned predicate contract PER obligation, so
 * the record identity is derived deterministically from the session identity and
 * the obligation identity. It is a NAME, never an authority: it can only ever
 * select which create-once record is consulted, and the incumbent decision
 * (`decideProductExecutableObligationRestoration`) still decides.
 */
function executableObligationRecordScope(sessionId: string, itemId: string): string {
	const digest = createHash("sha256").update(itemId).digest("hex").slice(0, 16)
	return `${sessionId}.o${digest}`
}

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W1):
 * THE EXPLICIT DEMONSTRATION AUTHORIZATION, BOUND TO ONE TASK AND ONE SUBJECT.
 *
 * It records WHICH subject root the operator authorized the experimental
 * predicate for, for THIS session. It is:
 *
 *   - established only at the authoritative identity boundary, from the
 *     resolved execution policy — never from the model, never from a tool
 *     argument and never from the workspace's layout;
 *   - IN-PROCESS only, so a RESTORED ledger has no demonstration authorization:
 *     the requirement it persisted is retained, the predicate authorization is
 *     `unavailable`, and the qualification is truthfully unproven;
 *   - released with the session binding, so it cannot transfer to another
 *     task or another subject.
 */
const qualificationDemonstrations = new Map<
	string,
	{ readonly workspaceRoot: string; readonly profile: TWLExecutableQualificationProfile }
>()

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
 * TERMINAL CONTAINMENT AMENDMENT): THE FAIL-CLOSED RECORD OF A REVOCATION THAT
 * DID NOT HAPPEN.
 *
 * A recorded positive authority is REVOCABLE: when the subject or the
 * authorized expectation changes, the host revokes it through the kernel's
 * `invalidate_qualification_evidence` transition. That revocation can FAIL (a
 * concurrent revision, a terminal ledger, an I/O failure), and the predecessor
 * then simply LOGGED it and let the completion decision proceed.
 *
 * That is not fail-closed. The kernel still holds a PASSING authority for the
 * subject that has since changed, so the only thing standing between the run
 * and an unearned qualified completion was the hope that EVERY subsequent
 * persistence operation would also fail — the applicability re-check happens to
 * run again at the next gate, and its revocation happens to fail again
 * alongside whatever else might fail. A single successful persistence anywhere
 * in that sequence would release the hold.
 *
 * So ONE failed invalidation is now sufficient: it is recorded here, and the
 * completion gate denies positive completion while the record exists. The
 * denial does not depend on the kernel, on a later write failing, or on any
 * other operation misbehaving.
 *
 * The record is released only by a genuinely establishing fact: a revocation
 * that DOES succeed, or a fresh ACCEPTED authority for the current subject (the
 * stale credit has then been superseded), or the session's own disposal.
 * Capacity is not a lifecycle here either — the record lives exactly as long as
 * the session it belongs to.
 */
const qualificationRevocationFailures = new Map<string, string>()

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, P1) —
 * THE MODEL-FACING DIAGNOSTIC OF A FAILED HOST-EXECUTED CHECK.
 *
 * A refusal reached only the logger, so the model was told
 * `executable_qualification_unproven` and nothing else: no check identity, no
 * outcome, no exit status and no job identity. It therefore had no lawful,
 * actionable next step.
 *
 * The value stored here is a BOUNDED single line per session, composed from the
 * producer's OWN receipt (outcome, exit code, refusal reason) and the existing
 * job identity. It is delivered through the EXISTING completion-hold carrier —
 * the text the runtime already injects into the model turn — so no telemetry
 * subsystem, no new tool and no new protocol field is introduced. The job
 * identity lets the model read the real output through the incumbent command
 * result carrier (`command_status`).
 *
 * A fresh ACCEPTED qualification clears it; nothing else can.
 */
const localQualificationFailures = new Map<string, string>()

/**
 * Render the bounded, model-facing diagnostic of one failed host-executed check.
 *
 * It names the AUTHORIZED CHECK IDENTITY, the ACTUAL outcome, the EXIT STATUS and
 * the EXISTING job identity, and it names the incumbent carrier through which the
 * model can read the real output. It asserts nothing about the engineering result
 * itself — the kernel alone decides whether the task is qualified.
 */
function renderLocalQualificationFailure(
	checkId: string,
	receipt: {
		readonly outcome: string
		readonly exitCode: number | null
		readonly commandJobId: string | null
		readonly refusalReason?: string
	},
	reason: string,
): string {
	const job = receipt.commandJobId === null ? "no job identity" : `job ${receipt.commandJobId}`
	const exit = receipt.exitCode === null ? "no exit status" : `exit ${receipt.exitCode}`
	const why = receipt.refusalReason ?? reason
	return (
		`[TASK WORK LEDGER] The authorized local check "${checkId}" did NOT qualify completion: ` +
		`outcome=${receipt.outcome}, ${exit}, ${job} (${why}). Inspect that job's own output through the existing ` +
		"command-status carrier, repair the implementation, and re-request completion."
	)
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01-C1 (LQAI-01-C1, W2)
 * — THE HOST-AUTHORIZED LOCAL QUALIFICATION CONTRACT.
 *
 * This is the ONE trusted statement that a session's mandatory qualification may
 * be answered by a LOCAL ENGINEERING CHECK, and it carries everything the
 * consumer is not allowed to choose:
 *
 *   - the authorized check DEFINITION (a host capability object, never a model
 *     value and never a repository layout);
 *   - the ASSURANCE the task contract demands, so a consumer cannot downgrade
 *     an isolated-subject obligation to a local one (F03).
 *
 * It is recorded at the authoritative identity boundary from HOST input, in
 * process only, and released with the session binding. A session without an
 * entry has NO local qualification authority, so an ordinary task and a task
 * that only the isolated producer may qualify are entirely unaffected.
 */
export interface TWLLocalQualificationContract {
	readonly check: TWLAuthorizedLocalCheck
	readonly requiredAssurance: TWLLocalAssuranceRequirement
}

const qualificationLocalContracts = new Map<string, TWLLocalQualificationContract>()

/**
 * The bounded deadline of the authorized qualification invocation.
 *
 * It is the incumbent manager's own ceiling in practice (the manager clamps
 * DOWN), so this is a request, never an extension.
 */
const TWL_QUALIFICATION_EXECUTION_DEADLINE_MS = 120_000

/**
 * In-flight acquisitions, keyed by session id.
 *
 * `openTaskWorkLedgerBinding` is an async function, so two concurrent callers
 * for the same session would both observe an empty `registry` and both open a
 * coordinator — producing two writers for one sidecar (A4). This map makes
 * acquisition SINGLE-FLIGHT: the second caller awaits the first caller's
 * promise instead of starting a second open.
 */
const inFlight = new Map<string, Promise<TaskWorkLedgerSessionBinding | null>>()

/**
 * Host-only handoff of the task OBJECTIVE to the identity boundary.
 *
 * ACT-CLINEMM-TWL-LIVE-ACTIVATION-DISCRIMINATOR-01 (W5) — bounded repair.
 *
 * Why a handoff exists at all:
 *
 *   - `buildSessionConfig` runs BEFORE a fresh task has a session id, so it can
 *     only report `{ pending: true }` and must not bind a ledger;
 *   - `buildStartSessionInput` deliberately does NOT forward the task text as
 *     the SDK `prompt` (`start()` must return immediately; the first user turn
 *     is dispatched separately through `send()`), so the task text is
 *     STRUCTURALLY absent from the start input the host prepares;
 *   - the authoritative session id is allocated in `sdk-task-start-coordinator`
 *     immediately after the config build, which is therefore the FIRST point
 *     where both the identity and the objective are known.
 *
 * That seam registers the objective here and the identity boundary consumes it
 * EXACTLY once. This is a handoff, NOT a second initializer: the ledger is still
 * opened only by `attachTaskWorkLedgerForStartedSession`, with the same host
 * policy, the same durable sidecar and the same fail-closed rules. It mirrors the
 * established task-scoped intent discipline (`AdjudicationTaskContractStore`:
 * peek at config build, consume exactly once at session-id allocation) and is
 * in-memory only — never persisted, never model-visible, bounded in size.
 */
const pendingObjectives = new Map<string, string>()

/**
 * Bound on concurrent handoffs. A start that never reaches the identity
 * boundary (e.g. the readiness gate throws) cannot grow this without limit.
 */
const PENDING_OBJECTIVE_LIMIT = 64

/** Register the task text for a freshly allocated session id. */
export function registerTaskWorkLedgerObjective(sessionId: string, objective: string): void {
	const id = sessionId.trim()
	const text = objective.trim()
	if (id.length === 0 || text.length === 0) return
	// Re-registering the same id replaces the older text and refreshes its place
	// in insertion order, so eviction can never discard a live handoff.
	if (pendingObjectives.has(id)) {
		pendingObjectives.delete(id)
	}
	if (pendingObjectives.size >= PENDING_OBJECTIVE_LIMIT) {
		const oldest = pendingObjectives.keys().next()
		if (!oldest.done) pendingObjectives.delete(oldest.value)
	}
	pendingObjectives.set(id, text)
}

/** Take the handoff for a session. Take-once: a second call returns `undefined`. */
function takeTaskWorkLedgerObjective(sessionId: string): string | undefined {
	const objective = pendingObjectives.get(sessionId)
	if (objective !== undefined) pendingObjectives.delete(sessionId)
	return objective
}

/**
 * ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W1.B) — POSITIVE
 * ATTACHMENT AUTHORITY.
 *
 * The registry above records which sessions currently OWN a binding. It cannot
 * answer the question the completion gate actually needs, because the absence
 * of an entry has two completely different meanings:
 *
 *   - TWL was never required for this session (the incumbent semantics apply),
 *   - TWL WAS required (operator opt-in, or a durable ledger already exists)
 *     and the binding is not attached right now.
 *
 * Only the first may let completion proceed. This map records the DECISION the
 * existing attachment seam already made, so the gate never has to infer
 * "disabled" from a missing in-memory object.
 */
type TWLAttachmentRequirement = {
	readonly required: boolean
	readonly reason: string
}

const requirement = new Map<string, TWLAttachmentRequirement>()

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W0):
 * whether a DURABLE ledger carries the executable-qualification REQUIREMENT.
 *
 * This reads the PERSISTED authority of a restored session, so a session that
 * was admitted with a qualification requirement cannot later resume through a
 * ledger-disabled route merely because the environment changed.
 *
 * It is deliberately CONSERVATIVE in both directions:
 *
 *   - an EXPLICIT `none` is an explicit LEGACY session: it does not require
 *     qualification, and the admission seam must leave it exactly as it was;
 *   - an ABSENT `qualificationRequirement` field means a pre-EQI-02 ledger, and
 *     such a session is also LEGACY (`none`) — it is not qualification-required;
 *   - an UNREADABLE ledger is NOT a qualification-required session, because the
 *     admission seam's own `expected` computation already treats an unreadable
 *     ledger as an already-initialized task and fails closed there.
 *
 * IMPORTANT: the `qualificationCoverage` marker is a plain `Bool` that the
 * kernel ENCODES ON EVERY SNAPSHOT, so it carries no information about whether
 * THIS session requires qualification. An earlier revision of this function
 * treated `qualificationCoverage === true` as "corrupted, therefore
 * qualification-required", which wrongly classified every LEGACY session as
 * qualification-required and broke the incumbent "restoring an existing ledger
 * after a model change conserves authority" conservation witness
 * (task-work-ledger.model-defaults01.test.ts, witness F). Only the EXPLICIT
 * requirement value is authority; the coverage marker is not.
 */
function restoredLedgerRequiresQualification(inspector: SidecarTWLSnapshotStore, sessionId: string): boolean {
	try {
		const snapshot = inspector.read(sessionId)
		if (!snapshot) return false
		return snapshot.qualificationRequirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED
	} catch {
		return false
	}
}

/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A2 (DEV-04-C1-A2, W1) —
 * WHETHER THIS SESSION'S OWN DURABLE LEDGER ALREADY CARRIES THE OB-LIGATION.
 *
 * This is the precise "the authorization existed" premise. The TASK-LEVEL
 * qualification requirement is NOT it: a session can require qualification
 * without any per-obligation authorization ever having been recorded (that is
 * exactly the A1 "mandatory obligation that cannot be committed" sequence), and
 * refusing such a session would deny a lawful FIRST admission.
 *
 *   - `carries`    — the durable model already holds this obligation, so an
 *                    authorization for it existed; a missing record is a LOSS;
 *   - `absent`     — the durable model holds no such obligation: nothing was
 *                    ever authorized for it, so a first admission is lawful;
 *   - `unreadable` — the durable state cannot be established, which fails
 *                    CLOSED exactly as the incumbent `expected` computation does.
 */
function restoredLedgerObligationPresence(
	inspector: SidecarTWLSnapshotStore,
	sessionId: string,
	itemId: string,
): "carries" | "absent" | "unreadable" {
	try {
		const snapshot = inspector.read(sessionId)
		if (!snapshot) return "absent"
		const items = Array.isArray(snapshot.items) ? snapshot.items : []
		return items.some((item) => item.itemId === itemId) ? "carries" : "absent"
	} catch {
		return "unreadable"
	}
}

/**
 * ACT-CLINEMM-DEV-02A-C3-C3 (C3-C3, W1/F29) — THE MANDATORY EXECUTABLE
 * OBLIGATIONS THE DURABLE LEDGER ITSELF STILL OWES.
 *
 * `durableAuthorizedObligationIds` enumerates the per-obligation RECORDS and the
 * complete intent states the DEMANDED set. Both are lower-level evidence, and both
 * disappear when they are lost: deleting the intent together with one record (I03)
 * leaves that union describing a strict SUBSET of the mandatory work, and the
 * predecessor then admitted an activation that authorized no predicate for the
 * surviving obligation — a DETECTABLE weakening (`I03` reproduced ADMITTED, and
 * `I01` admitted a restore that authorized nothing at all).
 *
 * The durable ledger is an authority those records are not: it records every item
 * with the assurance class the HOST decided when the item was committed. An item
 * carrying `executable_verification` is therefore a mandatory executable
 * obligation by the ledger's OWN durable record, whether or not its authorization
 * evidence survived.
 *
 * `null` means the durable state could not be established, which fails CLOSED
 * exactly like an unreadable authorization set — never as an empty set.
 */
function durableLedgerExecutableObligationIds(inspector: SidecarTWLSnapshotStore, sessionId: string): readonly string[] | null {
	try {
		const snapshot = inspector.read(sessionId)
		if (!snapshot) return []
		const items = Array.isArray(snapshot.items) ? snapshot.items : []
		return items
			.filter((item) => item.assuranceRequirement === TWL_ASSURANCE_EXECUTABLE_VERIFICATION)
			.map((item) => item.itemId)
	} catch {
		return null
	}
}

/**
 * ACT-CLINEMM-DEV-02A-C2 (C2, W3.2) — THE OBLIGATION IDENTITIES THIS SESSION'S
 * OWN DURABLE AUTHORIZATION RECORDS PIN.
 *
 * This is the ENUMERATION side of `restoredLedgerObligationPresence`: that
 * function answers "does the durable ledger carry THIS obligation", this one
 * answers "which obligations were EVER durably authorized for this session".
 *
 * WHY THE RECORDS AND NOT THE COMMITTED MODEL. The predecessor's restoration
 * witnesses identified authorized obligations by a fixed list of item NAMES,
 * and the kernel records a host-authorized executable obligation with the
 * assurance label `host_verification` — not with the label the host used at
 * admission. So the committed model alone cannot distinguish "this item is a
 * mandatory executable obligation" from "this item is an ordinary engineering
 * task". The create-once AUTHORIZATION RECORD can: it exists only because a
 * host-authorized executable obligation was admitted for that identity.
 *
 * The record NAME is derived per (session, obligation), so the identity is
 * recovered through the incumbent typed accessor
 * (`readProductExecutableObligationAuthorization`), never by re-deriving the
 * naming scheme here.
 */
/**
 * ACT-CLINEMM-DEV-02A-C3 (C3, W4.4/F20) — EXACT NAMESPACE OWNERSHIP OF ONE
 * DURABLE AUTHORIZATION RECORD.
 *
 * The record NAME is `${scope}${suffix}`. The canonical scopes are the bare
 * session id (the conserved legacy singular record) and
 * `${sessionId}.o<digest>` (one per authorized obligation, produced by
 * `executableObligationRecordScope`).
 *
 * A bare `scope.startsWith(`${sessionId}.`)` test is NOT that contract: a
 * LONGER session identity such as `${sessionId}.nested` also starts with
 * `${sessionId}.`, so its obligations were enumerated into this session's
 * trusted set. Measured at ENTRY by the C3 F20 witness: restoring the shorter
 * identity was REFUSED because it "owed" an obligation that belongs to a
 * different session's authority.
 *
 * Requiring the canonical per-obligation prefix AND shape (or the exact bare
 * session id) excludes that case without re-deriving a second naming scheme:
 * the `.o` prefix and the digest width are the incumbent generator's own.
 */
function ownsExecutableObligationRecordScope(sessionId: string, scope: string): boolean {
	if (scope === sessionId) return true
	const prefix = `${sessionId}.o`
	if (!scope.startsWith(prefix)) return false
	return /^[0-9a-f]{16}$/.test(scope.slice(prefix.length))
}

/**
 * ACT-CLINEMM-DEV-02A-C3 (C3, W4.1/F18) — WHAT THE DURABLE AUTHORITY ACTUALLY
 * SAYS ABOUT THE SESSION'S AUTHORIZED OBLIGATION SET.
 *
 * The predecessor collapsed every failure into `[]`, which is the value that
 * means "this session was never authorized anything". Three different facts
 * were therefore indistinguishable:
 *
 *   - `known`                    — the set was ENUMERATED. `itemIds` is the whole
 *                                  evidence-backed set for this session;
 *   - `enumeration_unavailable`  — the directory could not be listed. This is
 *                                  NOT an empty set, and a caller that treats it
 *                                  as one silently withdraws every mandatory
 *                                  obligation the records describe;
 *   - `record_invalid`           — a record OWNED BY THIS SESSION exists but is
 *                                  unusable. It proves a prior authorization and
 *                                  can never be dropped from the set, because
 *                                  dropping it shrinks the trusted set to
 *                                  whatever survived.
 *
 * The decision-grade reader is used deliberately: the narrowed
 * `readProductExecutableObligationAuthorization` also maps "unusable" to `null`,
 * which is exactly the conflation this type removes.
 */
type TWLAuthorizedObligationIdentitySet =
	| { readonly kind: "known"; readonly itemIds: readonly string[] }
	| { readonly kind: "enumeration_unavailable"; readonly detail: string }
	| { readonly kind: "record_invalid"; readonly scope: string; readonly detail: string }

function durableAuthorizedObligationIds(sessionsDir: string, sessionId: string): TWLAuthorizedObligationIdentitySet {
	const suffix = ".executable-obligation-authorization.json"
	let names: readonly string[]
	try {
		names = readdirSync(sessionsDir)
	} catch (error) {
		return {
			kind: "enumeration_unavailable",
			detail: error instanceof Error ? error.message : String(error),
		}
	}
	const identities = new Set<string>()
	for (const name of names) {
		if (!name.endsWith(suffix)) continue
		const scope = name.slice(0, name.length - suffix.length)
		if (!ownsExecutableObligationRecordScope(sessionId, scope)) continue
		const state = readProductExecutableObligationAuthorizationState(sessionsDir, scope)
		if (state.kind === "recorded") {
			// ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3/F41): a record that names a
			// DIFFERENT owning session is FOREIGN authority. It is never enumerated
			// into this session's trusted set — adopting it would make one session owe
			// another session's obligation.
			if (state.authorization.recordSessionId !== undefined && state.authorization.recordSessionId !== sessionId) {
				continue
			}
			identities.add(state.authorization.itemId)
			continue
		}
		if (state.kind === "invalid") {
			// An owned record that cannot be decoded is a LOST authorization, never
			// an authorization that never existed.
			return { kind: "record_invalid", scope, detail: state.detail }
		}
		// `absent`: the name exists but the record does not resolve. That is also a
		// lost authorization for an identity this session owns.
		return { kind: "record_invalid", scope, detail: "the named record does not resolve to an authorization" }
	}
	return { kind: "known", itemIds: [...identities].sort() }
}

/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W1/W2) — the LAST
 * COMMITTED SNAPSHOT observed for a session whose binding has since been
 * disposed.
 *
 * WHY THIS EXISTS. A cancelled or failed run publishes its terminal report
 * AFTER the session is torn down, i.e. after `disposeTaskWorkLedgerBinding`. At
 * publication time the coordinator is gone, so the truthful revision the host
 * had already observed would be lost and the footer would degrade to
 * `unavailable` — throwing away evidence the host held seconds earlier.
 *
 * So disposal CAPTURES the snapshot before the binding is released, and the
 * publication resolver projects the captured value. This is a capture, not a
 * second authority:
 *
 *   - it never re-resolves a policy, never re-reads `process.env` and never
 *     re-asks the kernel;
 *   - it is invalidated the moment a NEW binding for the same session opens
 *     (`openTaskWorkLedgerBinding` clears the entry), so it can never shadow a
 *     live ledger;
 *   - the captured value is still validated by `snapshotValid` at the consumer
 *     boundary, exactly like a live read.
 *
 * The map is BOUNDED (insertion-eviction at `TWL_LAST_COMMITTED_SNAPSHOT_LIMIT`)
 * so a long-lived host cannot accumulate snapshots without limit.
 */
const lastCommittedSnapshots = new Map<string, TWLSnapshotJson>()

/** Hard bound on retained captured snapshots (one small JSON object each). */
export const TWL_LAST_COMMITTED_SNAPSHOT_LIMIT = 64

/** Capture (or evict) the retained snapshot for a session, bounded. */
function retainLastCommittedSnapshot(sessionId: string, snapshot: TWLSnapshotJson | undefined): void {
	if (snapshot === undefined) {
		lastCommittedSnapshots.delete(sessionId)
		return
	}
	// Re-insert so the map's insertion order is a recency order.
	lastCommittedSnapshots.delete(sessionId)
	lastCommittedSnapshots.set(sessionId, snapshot)
	while (lastCommittedSnapshots.size > TWL_LAST_COMMITTED_SNAPSHOT_LIMIT) {
		const oldest = lastCommittedSnapshots.keys().next()
		if (oldest.done === true) break
		lastCommittedSnapshots.delete(oldest.value)
	}
}

/**
 * ACT-CLINEMM-TEL-03 — the LAST RUNTIME OBSERVATIONS observed for a session
 * whose binding has since been disposed.
 *
 * WHY THIS EXISTS. The runtime observations live in the host's scheduling
 * state, and disposal clears that state. So an evidence capture that happens
 * AFTER the binding was disposed would find no observation window at all —
 * even though the host HAD observed one.
 *
 * This is the EXACT same pattern the committed snapshot already uses: the
 * disposal captures the last observation BEFORE the binding is released, and
 * the capture seam publishes that captured value. It is a capture, not a
 * second authority: it never re-asks the kernel and never fabricates a
 * count.
 *
 * It is BOUNDED (the same limit as the retained snapshots) and it is
 * invalidated when a NEW binding opens for the same session, so it can never
 * shadow a live binding's own observations.
 */
const lastRuntimeObservations = new Map<string, TWLTaskWorkLedgerRuntimeObservations>()

/** Capture (or evict) the retained runtime observations for a session, bounded. */
function retainLastRuntimeObservations(sessionId: string, observations: TWLTaskWorkLedgerRuntimeObservations | undefined): void {
	if (observations === undefined) {
		lastRuntimeObservations.delete(sessionId)
		return
	}
	lastRuntimeObservations.delete(sessionId)
	lastRuntimeObservations.set(sessionId, observations)
	while (lastRuntimeObservations.size > TWL_LAST_COMMITTED_SNAPSHOT_LIMIT) {
		const oldest = lastRuntimeObservations.keys().next()
		if (oldest.done === true) break
		lastRuntimeObservations.delete(oldest.value)
	}
}

/**
 * The retained runtime observations for a session, when the binding is gone.
 *
 * `undefined` means the host never observed an observation window for this
 * session: an unknown observation is never reported as a zero.
 */
export function retainedRuntimeObservationsForTesting(sessionId: string): TWLTaskWorkLedgerRuntimeObservations | undefined {
	return lastRuntimeObservations.get(sessionId)
}

/** Testing/diagnostics: the retained revision for a session, if any. */
export function retainedTerminalTelemetryRevisionForTesting(sessionId: string): number | undefined {
	return lastCommittedSnapshots.get(sessionId)?.revision
}

/** Drop every retained captured snapshot (session deletion / test isolation). */
export function forgetRetainedTerminalTelemetrySnapshots(): void {
	lastCommittedSnapshots.clear()
}

/**
 * ACT-CLINEMM-TDP-03-C5 — the LAST bounded ATTEMPT-ECONOMICS subrecord frozen
 * for a session whose binding has since been disposed.
 *
 * It is the bounded frozen pair of the incumbent lifecycle: a retained
 * AFTER-DISPOSAL capture may consume it, and it is bound to the retained
 * committed snapshot cut it was frozen at (`capturedLedgerRevision`), so a
 * retained capture can never mix two different cuts. It is released with the
 * session's other retained host state and is bounded (insertion-eviction).
 */
/**
 * ACT-CLINEMM-TDP-03-C7 (S2) — the RETAINED, DETACHED, BOUNDED pair frozen at
 * the disposal boundary.
 *
 * The predecessor retained the accounting record alone and validated it by
 * `capturedLedgerRevision === cut` ONLY. An equal numeric revision across two
 * different tasks/epochs is NOT identity, so a retained task-A record could be
 * served for a task-B capture that merely happened to sit at the same revision.
 *
 * The pair therefore carries the AUTHORITATIVE FULL SCOPE the record was frozen
 * for (session + task + observation epoch), the exact committed cut, and the
 * DETACHED accounting record. Retention is validated against the retained
 * snapshot's own identity and cut before the record may be consumed; anything
 * else is an allowlisted typed absence. The scope members are internal and are
 * NEVER emitted (the exported record keeps its opaque `scopeRef`).
 */
interface RetainedAttemptEconomics {
	readonly scope: { readonly sessionId: string; readonly taskId: string; readonly observationEpoch: number }
	readonly cut: number | null
	readonly record: AttemptEconomicsEvidence
}

const lastAttemptEconomics = new Map<string, RetainedAttemptEconomics>()

/** Hard bound on retained frozen attempt-economics subrecords. */
export const TWL_LAST_ATTEMPT_ECONOMICS_LIMIT = 64

function deepFreezeRetainedRecord<T>(value: T): T {
	if (value !== null && typeof value === "object") {
		for (const nested of Object.values(value as Record<string, unknown>)) {
			deepFreezeRetainedRecord(nested)
		}
		Object.freeze(value)
	}
	return value
}

function retainLastAttemptEconomics(sessionId: string, retained: RetainedAttemptEconomics | undefined): void {
	if (retained === undefined) {
		lastAttemptEconomics.delete(sessionId)
		return
	}
	// ACT-CLINEMM-TDP-03-C8 (mutation isolation) — a post-disposal capture serves
	// the retained pair by reference. Deep-freeze the record at retention so a
	// consumer can never mutate the cached economics: a mutation attempt is
	// REFUSED rather than corrupting the retained pair or a later export.
	deepFreezeRetainedRecord(retained.record)
	lastAttemptEconomics.delete(sessionId)
	lastAttemptEconomics.set(sessionId, retained)
	while (lastAttemptEconomics.size > TWL_LAST_ATTEMPT_ECONOMICS_LIMIT) {
		const oldest = lastAttemptEconomics.keys().next()
		if (oldest.done === true) break
		lastAttemptEconomics.delete(oldest.value)
	}
}

/**
 * ACT-CLINEMM-TDP-03-C7 (S2) — validate the retained pair's PROVENANCE before
 * it may be consumed for a retained capture:
 *
 *   - a retained snapshot must exist (the pair is never served without one),
 *   - the pair's task identity must equal the retained snapshot's task identity,
 *   - the pair's frozen observation epoch must equal the host's authoritative
 *     epoch for the session WHEN the host can resolve one (a rebind to a new
 *     epoch refuses the retained pair),
 *   - the frozen cut must equal the retained snapshot's committed revision.
 *
 * Returns the bounded reason when rejected, or `null` when the retained pair is
 * the matching provenance of this capture.
 */
function retainedAttemptEconomicsRejection(
	retained: RetainedAttemptEconomics,
	snapshot: TWLSnapshotJson | undefined,
	sessionId: string,
): string | null {
	if (snapshot === undefined) return TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_SCOPE
	if (snapshot.sessionId !== retained.scope.sessionId) return TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_SCOPE
	if (snapshot.taskId !== retained.scope.taskId) return TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_SCOPE
	const authoritativeEpoch = currentEpochForSession(sessionId)
	if (typeof authoritativeEpoch === "number" && authoritativeEpoch !== retained.scope.observationEpoch) {
		return TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_SCOPE
	}
	if (retained.cut !== (snapshot.revision ?? null)) return TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_CUT
	return null
}

/** Testing/diagnostics: whether a frozen attempt-economics record is retained. */
export function retainedAttemptEconomicsRevisionForTesting(sessionId: string): number | null | undefined {
	const retained = lastAttemptEconomics.get(sessionId)
	if (retained === undefined) return undefined
	return retained.cut
}

/** Testing/diagnostics: the retained pair's frozen task/epoch provenance. */
export function retainedAttemptEconomicsScopeForTesting(
	sessionId: string,
): { readonly taskId: string; readonly observationEpoch: number } | undefined {
	const retained = lastAttemptEconomics.get(sessionId)
	return retained === undefined
		? undefined
		: { taskId: retained.scope.taskId, observationEpoch: retained.scope.observationEpoch }
}

/**
 * ACT-CLINEMM-TDP-02 — the LAST bounded evolution timeline observed for a
 * session whose binding has since been disposed.
 *
 * Same retention discipline as the committed snapshot: disposal captures the
 * frozen window BEFORE the binding is released, so a post-disposal capture (a
 * cancelled/failed run's incident bundle) still has the timeline that was
 * observed, without re-asking a disposed coordinator. It is BOUNDED (the same
 * limit as the retained snapshots) and invalidated when a NEW binding opens for
 * the session, so it can never shadow a live binding's own timeline.
 */
const lastEvolutionTimelines = new Map<string, TwlEvolutionTimelineResult>()

/**
 * ACT-CLINEMM-TDP-02-C1 (R07): retain the evolution timeline paired with the
 * retained committed snapshot's revision. The retained window carries its OWN
 * `snapshotRevision` cut; a capture validates the pair (same revision) before
 * claiming correspondence.
 */
function retainLastEvolutionTimeline(sessionId: string, window: TwlEvolutionTimelineResult | undefined): void {
	if (window === undefined) {
		lastEvolutionTimelines.delete(sessionId)
		return
	}
	lastEvolutionTimelines.delete(sessionId)
	lastEvolutionTimelines.set(sessionId, window)
	while (lastEvolutionTimelines.size > TWL_LAST_COMMITTED_SNAPSHOT_LIMIT) {
		const oldest = lastEvolutionTimelines.keys().next()
		if (oldest.done === true) break
		lastEvolutionTimelines.delete(oldest.value)
	}
}

/** Testing/diagnostics: the retained evolution timeline for a session, if any. */
export function retainedEvolutionTimelineForTesting(sessionId: string): TwlEvolutionTimelineResult | undefined {
	return lastEvolutionTimelines.get(sessionId)
}

/** Drop every retained evolution timeline (session deletion / test isolation). */
export function forgetRetainedEvolutionTimelines(): void {
	lastEvolutionTimelines.clear()
}

/**
 * ACT-CLINEMM-TDP-02-C1 — capture the committed-evolution timeline for a session
 * at an EXPLICIT, established snapshot cut (R07).
 *
 * The caller passes the `snapshotRevision`/`snapshotOrigin` it ALREADY read
 * from the same single snapshot the allocation evidence uses, so the timeline
 * and the decomposition graph can never describe mixed revisions. When the
 * binding is live the recorder is frozen at that cut; when it is disposed the
 * retained window is returned ONLY if its own cut matches the requested one (a
 * mismatched retained pair is reported unavailable, never a stale fallback).
 *
 * Never a second coordinator snapshot read; never throws.
 */
export function captureTwlEvolutionTimelineForSession(input: {
	readonly sessionId: string
	readonly snapshotRevision: number | null
	readonly snapshotOrigin: "live" | "retained" | "unavailable"
	readonly observationOrdinalCut?: number
}): TwlEvolutionTimelineResult | undefined {
	const sessionId = input.sessionId.trim()
	if (sessionId.length === 0) return undefined
	const cut: TwlEvolutionCut = {
		snapshotRevision: input.snapshotRevision,
		snapshotOrigin: input.snapshotOrigin,
		...(input.observationOrdinalCut !== undefined ? { observationOrdinalCut: input.observationOrdinalCut } : {}),
	}
	try {
		const binding = registry.get(sessionId)
		if (binding !== undefined) {
			// LIVE source: freeze the live recorder at the established cut. A
			// live failure returns typed unavailable, never a stale retained
			// record from a previous binding.
			try {
				return binding.coordinator.evolutionTimelineWindow(cut)
			} catch {
				return undefined
			}
		}
		const retained = lastEvolutionTimelines.get(sessionId)
		if (retained === undefined) return undefined
		// Validate the retained pair: same logical snapshot cut.
		if (retained.available && retained.snapshotRevision !== input.snapshotRevision) return undefined
		return retained
	} catch {
		return undefined
	}
}

/**
 * ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W2/W3/W4) — the
 * SCHEDULING state of one session.
 *
 * Two facts are retained per session, and nothing else:
 *
 *   - `charge` is the round charge of the CURRENT turn. It is a real promise so
 *     the runtime can establish EXACT accounting before it dispatches the next
 *     ordinary model request instead of racing a fire-and-forget observation.
 *   - `notice` is the committed-but-not-yet-consumed scheduling effect. It is
 *     consumed at most once, at the next ordinary model turn, and discarded as
 *     stale as soon as the ledger state has moved past the effect it describes.
 */
interface TWLSchedulingState {
	charge: Promise<TWLRoundDisposition | null> | null
	notice: TWLSchedulingNotice | null
	/**
	 * ACT-CLINEMM-R2-TWL-PRODUCTION-LIFECYCLE-CLOSURE-01 (W3) — the committed
	 * revision at which this execution ACTIVATION attached.
	 *
	 * `iteration` alone CANNOT identify a round across activations: the runtime
	 * resets `state.iteration = 0` in every `execute()` (agent-runtime.ts), so
	 * the first round of a restored session is again `iteration === 1`. A round
	 * identity of `${sessionId}:turn:${iteration}` therefore makes a genuinely
	 * NEW round after a restore indistinguishable from a REPLAYED predecessor
	 * round, and the kernel — correctly, for a replay — refuses to charge it.
	 *
	 * The activation baseline is a DURABLE fact (the committed revision at
	 * attach), not a counter:
	 *
	 *   - a round charged during activation A advances the durable revision, so
	 *     activation B necessarily restores at a HIGHER revision and its
	 *     identities cannot collide with A's;
	 *   - if A charged nothing, no round identity of A was ever recorded, so
	 *     there is nothing to collide with;
	 *   - inside one activation the baseline is fixed, so a genuine replay of
	 *     the same round keeps the same identity and is never charged twice.
	 */
	baselineRevision: number | null
	/**
	 * ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01-AMENDMENT-01 (W1) — the
	 * scheduling BOUNDARY currently observed.
	 *
	 * A boundary is "no active item while eligible work is outstanding". It begins
	 * when the quantum becomes ownerless and ends when an item takes it.
	 * `continuationAttempted` records that the ONE permitted automatic
	 * continuation for that boundary has been attempted, so a refusal is never
	 * retried and automatic continuation cannot become a scheduler.
	 *
	 * ACT-CLINEMM-TWL-FAILED-VERIFICATION-OWNERSHIP-RECOVERY-01 (W4): the grace
	 * is measured in `ownerlessTurns` — a COUNT of ordinary turns observed with
	 * the boundary open — and NOT in the runtime's raw turn ordinal.
	 *
	 * `AgentRuntime.execute()` resets its `iteration` to 0 at the start of EVERY
	 * run, so `turn-started` numbers each ordinary provider request from 1 again,
	 * while this bookkeeping lives for the whole SESSION. Comparing a stored
	 * ordinal from one run against the current run's ordinal is therefore
	 * meaningless: a boundary first observed at ordinal 4 of an earlier run could
	 * only ever be continued by a LATER run reaching ordinal 7 of its own, so a
	 * session that issues ordinary requests of three or four turns each would stay
	 * ownerless for ever. A count has no run in it, so the bounded grace elapses
	 * after exactly the documented number of ordinary turns.
	 */
	ownerlessTurns: number
	/**
	 * ACT-CLINEMM-TWL-FVOR-01 (Q1) — OBSERVATION IDENTITY of the ordinary turns
	 * already counted into the CURRENT ownerless boundary.
	 *
	 * `ownerlessTurns` is a count of ordinary turns, and a turn is identified by
	 * the runtime's own observation identity — `(runId, iteration)`, exactly the
	 * pair `roundIdentity` already uses to identify a chargeable round. Counting
	 * DELIVERIES instead of OBSERVATIONS was wrong, because the delivery contract
	 * is per-LISTENER, not per-observation: `AgentRuntime.emit()` fans out to
	 * every entry of `this.listeners` (a `Set`) and
	 * `LocalRuntimeHost.subscribeRuntimeEvents()` attaches one listener per
	 * active session per subscription, so two live subscriptions for one session
	 * deliver the SAME `turn-started` twice. Both deliveries reach this
	 * session-keyed bookkeeping, so a re-delivered turn would have consumed grace
	 * that no ordinary turn elapsed.
	 *
	 * The set is a per-boundary dedup, NOT a new ledger: bounded by construction
	 * (`grace + 1` distinct identities, then the one automatic attempt clears it),
	 * in memory only, never persisted, and never consulted by the kernel.
	 */
	ownerlessObservations: Set<string>
	continuationAttempted: boolean
	/**
	 * ACT-CLINEMM-INITIAL-WORK-ALLOCATION-DETERMINISM-01 (IWAD-01, W3) — the
	 * GENUINE INITIALIZATION boundary has already been CONSIDERED for this
	 * activation.
	 *
	 * Deliberately separate from `continuationAttempted`: that fact is about an
	 * ownerless episode AFTER a boundary closed, while this one is about the
	 * ledger's ONE initialization opportunity. It latches on the first
	 * consideration whatever the outcome, so a refused initial allocation is
	 * never retried and the mechanism can never become a polling scheduler.
	 * Cleared with the rest of the boundary state by a NEW activation, exactly
	 * like the other episode facts.
	 */
	initialAllocationAttempted: boolean
	/**
	 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W1.3) — the
	 * ownerless episode was observed to have NO ADMISSIBLE SUCCESSOR.
	 *
	 * This is deliberately NOT `continuationAttempted`. The two facts are
	 * different and must never be conflated:
	 *
	 *   - `continuationAttempted` — the ONE permitted host-owned continuation
	 *     was actually ATTEMPTED and did not restore ownership;
	 *   - `noContinuationTarget` — there was nothing the existing kernel would
	 *     accept as a continuation, so NO attempt was made at all.
	 *
	 * Before this correction the second case silently REPLENISHED the
	 * allowance on every observation, so the grace could never elapse and no
	 * consumer could ever see that the episode had no successor: the runtime
	 * kept issuing ordinary model invocations with no owner indefinitely.
	 * Replenishing the allowance merely because no target exists is exactly as
	 * untruthful as fabricating a continuation attempt to satisfy the old
	 * predicate, so the fact is recorded under its own name instead.
	 */
	noContinuationTarget: boolean
	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.10): whether
	 * the host-owned continuation RE-DRIVE has already been attempted for this
	 * boundary.
	 *
	 * It is a SEPARATE fact from `continuationAttempted`, and it is
	 * deliberately so:
	 *
	 *   - `continuationAttempted` — the ONE permitted host-owned continuation
	 *     was actually ATTEMPTED;
	 *   - `continuationReDriven` — the continuation was re-driven through its
	 *     own authority after a persistence failure.
	 *
	 * The re-drive is the SAME discharge of the SAME boundary, so it happens
	 * at most ONCE: a boundary discharges exactly one continuation, whether
	 * that discharge was the first attempt or its re-drive. It is cleared
	 * with the rest of the boundary state, by `observeCommittedOwnership` and
	 * by `establishActivationBaseline`.
	 */
	continuationReDriven: boolean
	/**
	 * How many scheduling boundaries this activation has CLOSED.
	 *
	 * Only the BOOTSTRAP boundary (ordinal 0) may end its grace early when the
	 * model has checkpointed the unowned root: that checkpoint is the model
	 * DEMONSTRATING that the root is the work it is doing, which the incumbent
	 * bootstrap behaviour honoured. After the first boundary, every boundary gets
	 * the full grace so the scheduling notice is actually delivered to the model.
	 */
	boundaryOrdinal: number
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — the RUNTIME observation of
	 * ownerless rounds.
	 *
	 * A round that executes while NO item owns the quantum is charged to
	 * nobody and accounted to nobody: the runtime keeps running under an
	 * ownership the ledger has withdrawn. That is a RUNTIME fact, not ledger
	 * state — nothing is committed for it — so it is counted HERE, in the host,
	 * and never on the committed snapshot.
	 *
	 * It is deliberately a separate namespace from the canonical expiry and
	 * renewal counters: a committed expiry is a scheduling transition, an
	 * ownerless round is an execution observation.
	 */
	ownerlessRounds: number
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W3).
	 *
	 * The identities of the ownerless rounds already OBSERVED in this
	 * activation.
	 *
	 * The runtime's round event is delivered PER LISTENER, so the SAME round
	 * really can arrive twice (two live subscriptions over one local runtime).
	 * A count of ownerless rounds must therefore count UNIQUE rounds, not
	 * deliveries, and the deduplication uses the runtime's OWN round identity
	 * — the same identity the ledger charges rounds under, so a round that the
	 * ledger would have charged is deduplicated on exactly the same basis.
	 */
	ownerlessRoundIdentities: Set<string>
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W3).
	 *
	 * The number of ownerless-round OBSERVATIONS, including a repeated
	 * delivery of an identity that was already observed.
	 *
	 * This is deliberately a DIFFERENT number from `ownerlessRounds`: an
	 * observation is a delivery, a round is a unique identity. Reporting both
	 * is what lets a consumer see that a round was delivered more than once
	 * without mistaking the repetition for additional ownerless rounds.
	 */
	ownerlessRoundObservations: number
}

interface TWLSchedulingNotice {
	/**
	 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W2). What produced this
	 * notice, because the two effects are NOT interchangeable:
	 *
	 *   - `quantum_expired`: the quantum ran out and the item went back to the
	 *     parent as UNFINISHED work; the quantum is now unowned;
	 *   - `host_continuation`: the bounded grace elapsed without the model
	 *     choosing, so the HOST established the owner through the existing
	 *     `select_item` transition. The model must be told, because otherwise a
	 *     model-visible ownership fact changes with no model-visible
	 *     information.
	 *
	 * Neither kind transfers engineering authority: both leave the mutation
	 * token exactly where the model last saw it.
	 */
	readonly kind: "quantum_expired" | "host_continuation"
	readonly itemId: string
	readonly disposition: string
	/** The committed DURABLE revision of the effect that produced this notice. */
	readonly revision: number
	/** The mutation token in force when this notice was published. */
	readonly engineeringRevision: number
	readonly roundId?: string
	readonly roundsUsed?: number
	readonly roundLimit?: number
}

const schedulingStates = new Map<string, TWLSchedulingState>()

function schedulingState(sessionId: string): TWLSchedulingState {
	const existing = schedulingStates.get(sessionId)
	if (existing) return existing
	const created: TWLSchedulingState = {
		charge: null,
		notice: null,
		baselineRevision: null,
		ownerlessTurns: 0,
		ownerlessObservations: new Set<string>(),
		continuationAttempted: false,
		initialAllocationAttempted: false,
		noContinuationTarget: false,
		continuationReDriven: false,
		boundaryOrdinal: 0,
		ownerlessRounds: 0,
		ownerlessRoundIdentities: new Set<string>(),
		ownerlessRoundObservations: 0,
	}
	schedulingStates.set(sessionId, created)
	return created
}

/**
 * Is this round identity ALREADY CHARGED to some item in the committed state?
 *
 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (A4 residual P1).
 *
 * Ownership is a property of the round's ORIGINAL execution, not of the
 * ledger's state at the moment the round is REPLAYED. A round that was charged
 * to an item and expired that item's quantum was never ownerless: it was
 * charged, it was committed, and it is in the item's `chargedRoundIds` — the
 * very same identity space the ledger charges rounds under.
 *
 * Consulting the committed `chargedRoundIds` is therefore the authoritative
 * answer to "was this round unowned when it ran?", and it uses EXISTING round
 * identities: no scheduling policy changes and no second telemetry subsystem
 * is introduced.
 */
function isRoundAlreadyCharged(sessionId: string, roundId: string): boolean {
	const binding = registry.get(sessionId)
	if (!binding) return false
	const model = binding.coordinator.model()
	return model.items.some((item) => item.chargedRoundIds.includes(roundId))
}

/**
 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — record ONE ownerless runtime
 * round.
 *
 * This is a RUNTIME observation and it is deliberately NOT ledger state: an
 * ownerless round commits nothing, so it must never appear as a canonical
 * counter on the committed snapshot. It lives in the host's scheduling state
 * and is reported separately from the canonical expiry/renewal counters.
 */
function noteOwnerlessRuntimeRound(sessionId: string, roundId: string): void {
	const state = schedulingState(sessionId)
	// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (A4 residual P1).
	//
	// A round that is ALREADY CHARGED was not ownerless when it executed: it
	// was charged to an item, it was committed, and it expired that item's
	// quantum. Replaying it after the expiry finds an ownerless ledger, but
	// the round itself was never unowned — classifying it as ownerless would
	// report an already-charged execution as uncharged, and would make
	// `ownerlessRounds` overlap the canonical charged-round accounting.
	//
	// Such a delivery is a REPLAY of a charged round, so it is neither an
	// ownerless round nor an ownerless-round observation.
	if (isRoundAlreadyCharged(sessionId, roundId)) return
	// Every delivery is an OBSERVATION.
	state.ownerlessRoundObservations += 1
	// But a repeated delivery of an identity already observed is the SAME
	// ownerless round, not another one. The runtime's round event is delivered
	// per listener, so the same round really can arrive twice; counting the
	// deliveries would inflate a count that is published as a count of
	// ROUNDS.
	if (state.ownerlessRoundIdentities.has(roundId)) return
	state.ownerlessRoundIdentities.add(roundId)
	state.ownerlessRounds += 1
}

/**
 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — the RUNTIME observations of one
 * session, kept DISTINCT from the canonical ledger accounting.
 *
 * These are host-side execution observations: they are not committed, they
 * are not durable, and they are not part of the ledger's accounting. A
 * consumer therefore cannot mistake an ownerless round for a committed
 * scheduling transition.
 */
export interface TWLTaskWorkLedgerRuntimeObservations {
	/**
	 * UNIQUE ownerless rounds observed while no item owned the quantum. Each
	 * such round was charged to nobody and accounted to nobody.
	 *
	 * A repeated DELIVERY of the same round identity is the same round, so it
	 * is counted once. See `ownerlessRoundObservations` for the deliveries.
	 *
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W3): this count
	 * covers the CURRENT BINDING's lifetime only. It is a host-local,
	 * in-memory counter; it is cleared when the binding is disposed and it is
	 * gone when the host restarts. It is NOT a task-lifetime count and must
	 * never be presented as one.
	 */
	readonly ownerlessRounds: number
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W3).
	 *
	 * The number of ownerless-round OBSERVATIONS — the DELIVERIES the host
	 * saw — including a repeated delivery of an identity already observed.
	 *
	 * This is a different number from `ownerlessRounds` on purpose: an
	 * observation is a delivery, a round is a unique identity. Reporting both
	 * lets a consumer see that a round was delivered more than once without
	 * mistaking the repetition for additional ownerless rounds.
	 */
	readonly ownerlessRoundObservations: number
	/**
	 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 (W6): the LAST
	 * progress-sensitive renewal decision the host made, and the EXACT
	 * committed outcome.
	 *
	 * It reuses this EXISTING runtime-observation surface — no new recorder,
	 * no new export archive, no new metrics subsystem — and it keeps the
	 * distinctions the ACT requires apart:
	 *
	 *   - `policyMode` says whether the policy was even enabled;
	 *   - `decision` and `classification` are the DECISION ATTEMPT;
	 *   - `committed` says whether that attempt actually committed. A refused
	 *     renewal is NOT a committed yield, stop or allocation;
	 *   - `reason` names the exact classification that produced it.
	 *
	 * It is `null` when no renewal decision has been made (a session whose
	 * policy is disabled makes none), and it is NOT durable: like the other
	 * fields here, it covers the CURRENT BINDING's lifetime only.
	 */
	readonly renewalDecision: {
		readonly itemId: string
		readonly decision: string
		readonly classification: string
		readonly reason: string
		readonly committed: boolean
		readonly policyMode: string
	} | null
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W3).
	 *
	 * The SCOPE of both numbers, stated in the payload rather than only in the
	 * documentation: they cover this BINDING's lifetime.
	 *
	 * A consumer therefore cannot read them as a task-lifetime count, which
	 * they are not and can never be — they are host-local, in-memory counters.
	 */
	readonly window: "binding_lifetime"
}

/**
 * The RUNTIME observations of one session.
 *
 * Returns `null` for a session this host has never observed: an unknown
 * observation is never reported as a zero.
 */
export function getTaskWorkLedgerRuntimeObservations(sessionId: string): TWLTaskWorkLedgerRuntimeObservations | null {
	const state = schedulingStates.get(sessionId)
	if (!state) return null
	return {
		ownerlessRounds: state.ownerlessRounds,
		ownerlessRoundObservations: state.ownerlessRoundObservations,
		renewalDecision: renewalDecisionForSession(sessionId),
		window: "binding_lifetime",
	}
}

/**
 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01 — SETTLE THE CURRENT ROUND CHARGE.
 *
 * The production round feed is deliberately fire-and-forget, and it MUST stay
 * that way: making the canonical feed blocking merely to couple its result to
 * runtime execution is out of scope. A consumer that needs the CURRENT
 * turn's committed result therefore AWAITS the pending charge instead of
 * changing the feed.
 *
 * This is the same discipline `consumeTaskWorkLedgerSchedulingNotice`
 * already uses. It is a READ-ONLY await: it never mutates the ledger and
 * never schedules anything.
 */
export async function awaitTaskWorkLedgerRoundCharge(sessionId: string | undefined): Promise<void> {
	if (!sessionId) return
	const state = schedulingStates.get(sessionId)
	if (!state) return
	if (!state.charge) return
	try {
		await state.charge
	} catch {
		// A failed charge publishes nothing; the durable state decides.
	}
}

/**
 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01 — THE EXISTING SCHEDULING STATE,
 * OBSERVED.
 *
 * A READ-ONLY projection of the state this host ALREADY keeps. It adds no
 * counter, no store and no state machine: it reports the facts the
 * control-plane bound needs, and the bound decides from them.
 *
 * The exhaustion condition is exactly:
 *
 *   the quantum has NO committed owner AND the ONE permitted host-owned
 *   continuation attempt for this boundary has already been made.
 *
 * `continuationAttempted` is latched when the attempt is made and cleared
 * by `observeCommittedOwnership` — which runs precisely when an item takes
 * the quantum. So a latched attempt together with an absent owner means the
 * attempt did NOT restore ownership, and no further attempt will ever be
 * made for this boundary.
 */
export interface TWLControlPlaneExhaustionObservation {
	/** The committed allocation owner, or `null` when the quantum is ownerless. */
	readonly activeItemId: string | null
	/** Whether the ONE permitted host-owned continuation attempt was made. */
	readonly continuationAttempted: boolean
	/**
	 * Whether the grace has ELAPSED for this boundary, i.e. the ownerless
	 * observation count has passed the allowance.
	 */
	readonly graceElapsed: boolean
	/**
	 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W1.3).
	 *
	 * Whether the exhausted episode was positively established to have NO
	 * ADMISSIBLE SUCCESSOR. This is a DIFFERENT fact from
	 * `continuationAttempted`: no continuation was attempted here because there
	 * was nothing the kernel would accept.
	 */
	readonly noContinuationTarget: boolean
	/** Whether the ledger is suspended (an explicit resume is required). */
	readonly suspended: boolean
	/** Whether the ledger is terminal. */
	readonly terminal: boolean
}

/**
 * Observe the control-plane exhaustion state of one session.
 *
 * Returns `null` when this host has no scheduling state for the session —
 * an unknown observation is never reported as "not exhausted".
 */
export function observeTaskWorkLedgerControlPlaneExhaustion(
	sessionId: string | undefined,
): TWLControlPlaneExhaustionObservation | null {
	if (!sessionId) return null
	const binding = registry.get(sessionId)
	if (!binding) return null
	const state = schedulingStates.get(sessionId)
	if (!state) return null
	let model: TWLSnapshotJson
	try {
		model = binding.coordinator.model()
	} catch {
		// An unreadable ledger is NOT an established ownerless state.
		return null
	}
	// ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W4 — CPB01-C01
	// DISABLED-MODE CONSERVATION).
	//
	// The exhaustion facts are OBSERVED facts about the scheduling episode; they
	// are not the DECISION. When the control-plane bound is DISABLED the host
	// must not consume them at all, and — more importantly — the disabled mode
	// must not LATCH an exhaustion fact that a later ENABLED mode would then
	// present as a fresh observation. The latch itself is cleared by
	// `observeCommittedOwnership` and by the activation baseline, and the
	// disabled mode is the state in which NO boundary decision is consumed, so
	// the observation stays a faithful READ of the committed episode.
	//
	// The observation is deliberately NOT policy-sensitive: it reports what
	// the episode established. Making it policy-sensitive would make the
	// OBSERVED FACT depend on whether anyone is listening, which is exactly the
	// kind of inference the correction forbids.
	// ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (CPB01-C01 — SAME-
	// ACTIVATION SUCCESSOR ELIGIBILITY).
	//
	// THE FACT IS RE-READ AGAINST THE LIVE SELECTOR.
	// `noContinuationTarget` records what the episode established AT THE MOMENT
	// the allowance was exhausted. An episode can also end WITHOUT an item
	// taking the quantum: an EXTERNAL authority resolves a recorded
	// prerequisite, which makes a successor admissible again WITHIN THE SAME
	// ACTIVATION.
	//
	// The latch was cleared only by `observeCommittedOwnership` (an item took
	// the quantum) and by `establishActivationBaseline` (a NEW activation), so
	// within the SAME activation the stale fact survived and kept denying the
	// boundary — denying work that had become genuinely possible. The
	// activation-baseline reset alone is NOT sufficient.
	//
	// The fact is therefore re-read here, at the AUTHORITATIVE read point, and
	// cleared when the live selector says a successor IS admissible. This is
	// NOT a policy-dependent inference: it reports the live committed state,
	// exactly as the rest of this observation does.
	//
	// WHAT THIS DOES NOT DO.
	//   - it does NOT weaken an exhausted episode: while no successor is
	//     admissible, the fact stays latched and the boundary stays closed;
	//   - it does NOT attempt anything, authorize a completion, resume a run,
	//     or create a scheduler, a durable counter, a new state field or a
	//     policy;
	//   - the disabled-mode legacy contract is untouched: the observation stays
	//     a faithful READ of the committed episode.
	const successorIsAdmissible = selectContinuationTarget(model) !== null
	if (state.noContinuationTarget && successorIsAdmissible) {
		state.noContinuationTarget = false
		Logger.log(
			`[TWL] a scheduling successor is admissible again for session ${sessionId}; the no-admissible-successor fact no longer holds`,
		)
	}
	return {
		activeItemId: model.activeItemId,
		continuationAttempted: state.continuationAttempted,
		graceElapsed: state.ownerlessTurns > TWL_SCHEDULING_GRACE_TURNS,
		noContinuationTarget: state.noContinuationTarget,
		suspended: model.suspended,
		terminal: model.status.kind === "terminal",
	}
}

/**
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 (W6): the last renewal
 * decision of this session, read from the COORDINATOR (the authority that
 * made it), or `null` when none has been made.
 */
function renewalDecisionForSession(sessionId: string): TWLTaskWorkLedgerRuntimeObservations["renewalDecision"] {
	const binding = registry.get(sessionId)
	if (!binding) return null
	return binding.coordinator.lastRenewalDecisionRecord()
}

/**
 * Bind the activation baseline ONCE per binding lifetime.
 *
 * Called when a binding is attached (opened or restored), before any round of
 * that activation can be charged.
 */
function establishActivationBaseline(sessionId: string, committedRevision: number): void {
	const state = schedulingState(sessionId)
	state.baselineRevision = committedRevision
	// A new activation is a new scheduling history: no boundary, no automatic
	// continuation, and the bootstrap boundary is again the first one.
	state.ownerlessTurns = 0
	state.ownerlessObservations.clear()
	state.continuationAttempted = false
	// ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W4 — CPB01-C01
	// STALE-LATCH CONSERVATION): the "no admissible successor" latch is a fact
	// about ONE scheduling episode. A new activation starts a new episode, so
	// the latch MUST be cleared with the rest of the boundary state. Leaving it
	// set would let a fresh activation inherit the PREVIOUS activation's
	// exhaustion fact and deny the very first model invocation of the new
	// activation — a stale latch presented as a fresh observation.
	state.noContinuationTarget = false
	state.boundaryOrdinal = 0
	// ACT-CLINEMM-INITIAL-WORK-ALLOCATION-DETERMINISM-01 (IWAD-01): the initial
	// allocation opportunity belongs to ONE activation. A NEW activation must
	// consider its own, and a stale latch must never suppress it — the same
	// stale-latch discipline the exhaustion facts above already follow.
	state.initialAllocationAttempted = false
	// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.10): the
	// continuation RE-DRIVE is part of the boundary's episode state, so a NEW
	// activation starts with a fresh one — the same discipline as the other
	// boundary facts, and for the same reason: a stale latch presented as a
	// fresh observation.
	state.continuationReDriven = false
}

/**
 * ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 (R1) — the RESUME-SCOPED
 * ACTIVATION BASELINE.
 *
 * THE DEFECT THIS REPAIRS
 * ----------------------
 * The scheduling-exhaustion facts (`ownerlessTurns`, `ownerlessObservations`,
 * `continuationAttempted`, `noContinuationTarget`, `boundaryOrdinal`) are facts
 * about ONE scheduling episode, and they are cleared by exactly two existing
 * authorities:
 *
 *   - `observeCommittedOwnership` — an item took the quantum; and
 *   - `establishActivationBaseline` — a NEW activation.
 *
 * On the EXPLICIT OPERATOR RESUME path NEITHER ran. The resume continues the
 * SAME live session, so `attachTaskWorkLedgerForStartedSession` short-circuits
 * on the already-attached binding (`const existing = registry.get(sessionId);
 * if (existing) { ...; return existing }`) and no new activation baseline is
 * established. The previous episode's exhaustion facts therefore SURVIVED the
 * run boundary, and the control-plane bound — which refuses an ordinary
 * scheduling model invocation while the quantum has no owner AND the one
 * permitted continuation attempt has failed — refused the RESUMED run's very
 * first model request. The host then published `resumable` and advertised a
 * Resume action that could never run: a silent no-op.
 *
 * WHY A NEW ACTIVATION BASELINE IS THE RIGHT REPAIR
 * -------------------------------------------------
 * An explicitly RESUMED run IS a new execution activation: it is a NEW
 * operator-authorized run over the SAME committed ledger. The exhaustion facts
 * describe the PREVIOUS episode's observations, and carrying them across the
 * boundary is exactly the "stale latch presented as a fresh observation" that
 * `establishActivationBaseline` already exists to prevent for a re-attach. This
 * reuses that EXISTING authority verbatim — it does not invent a second reset,
 * a new counter, a new store or a new state machine.
 *
 * WHAT THIS DOES NOT DO
 * ---------------------
 *   - it does NOT select, allocate, renew or fabricate any obligation;
 *   - it does NOT touch the COMMITTED ledger: the committed revision, the
 *     settled obligations and the outstanding obligations are all untouched,
 *     so no progress is fabricated and no settled item is reopened;
 *   - it does NOT bypass the work-plane admission gate: the resumed run's
 *     first model request is still subject to the ordinary admission decision,
 *     and the ONE-permitted-continuation rule still applies to the NEW episode;
 *   - it does NOT thaw a TERMINAL ledger, and it does NOT un-suspend a
 *     SUSPENDED ledger: both are observed facts, not episode bookkeeping, and
 *     they are deliberately left as they are;
 *   - it does NOT authorize an AUTOMATIC resume: this is reachable ONLY from
 *     the explicit operator Resume gesture.
 *
 * The reset therefore re-establishes the ordinary grace for the new episode
 * (the bounded scheduling allowance is per-episode by construction), and the
 * resumed run gets its own ONE permitted continuation attempt — not an
 * unbounded retry.
 */
export function establishResumedActivationBaseline(sessionId: string): void {
	const binding = registry.get(sessionId)
	if (!binding) {
		// No attached ledger: there is no scheduling episode to re-baseline.
		// An unknown observation is never treated as "exhausted" and never as
		// "fresh" — the absence simply leaves the existing behaviour intact.
		return
	}
	const state = schedulingState(sessionId)
	// The COMMITTED revision is re-read from the live coordinator: the ledger
	// itself is the authority for what has been committed, so the new
	// activation's round identities are scoped to the committed truth NOW.
	establishActivationBaseline(sessionId, binding.coordinator.committedRevision())
	Logger.log(
		`[TWL] resume established a new execution activation for session ${sessionId} (committedRevision=${state.baselineRevision}); the previous episode's scheduling exhaustion no longer applies`,
	)
}

/**
 * Clear the TRANSIENT scheduling state of a session.
 *
 * ACT-CLINEMM-R2-TWL-PRODUCTION-LIFECYCLE-CLOSURE-01 (W1.A): this deliberately
 * does NOT erase `requirement`. The attachment requirement is AUTHORITY, not
 * transient scheduling state: erasing it on disposal made a session that
 * REQUIRES a ledger look like a session that never had one, which is exactly the
 * fail-open path the completion gate must not have.
 */
function clearSchedulingState(sessionId: string): void {
	schedulingStates.delete(sessionId)
}

/**
 * The exact identity of one chargeable round inside the current activation.
 *
 * Derived from committed durable state (see `baselineRevision`) plus the
 * runtime's own run and iteration numbers, so two activations of the same
 * session cannot produce the same identity for different rounds.
 *
 * ACT-CLINEMM-TWL-FAILED-VERIFICATION-OWNERSHIP-RECOVERY-01 (W4): the runtime
 * also restarts `iteration` at 1 for EVERY RUN inside one activation, so the
 * activation baseline alone does not make identities unique — the second run's
 * turn 1 collided with the first run's turn 1 and the kernel, correctly for a
 * replay, refused to charge it. Accounting therefore stopped after the first run
 * of an activation. The runtime's own `runId` (carried by `turn-started`) is the
 * discriminator, because it is stable across the events of ONE run and different
 * for the next: a re-delivered event keeps its identity (still refused as a
 * replay, so nothing is double-charged) and a genuinely new run gets its own.
 */
function roundIdentity(sessionId: string, iteration: number, runId?: string): string {
	const baseline = schedulingState(sessionId).baselineRevision
	const scope = baseline === null ? "unbaselined" : `rev${baseline}`
	// Without a run identity the identity is exactly the previous format, so a
	// caller that cannot supply one keeps the existing contract.
	if (runId === undefined || runId === "") return `${sessionId}:${scope}:turn:${iteration}`
	return `${sessionId}:${scope}:run:${runId}:turn:${iteration}`
}

/** The TWL binding attached to a session, or `undefined` when TWL is not active. */
export function getTaskWorkLedgerBinding(sessionId: string): TaskWorkLedgerSessionBinding | undefined {
	return registry.get(sessionId)
}

/**
 * ACT-CLINEMM-AA-05-29-C1-BOUNDED-SESSION-EVIDENCE-PUBLICATION-01 (W1.B) — THE
 * LIVE SESSION-OWNED EVIDENCE LOCATION, BY SESSION.
 *
 * The session evidence location is established by the TWL session host at the
 * authoritative identity boundary. A narrow host-owned PUBLICATION capability
 * needs the SAME LIVE GRANT — a second, independently resolved directory would
 * be a second destination identity, not the incumbent one. This accessor is the
 * single hand-off point: it returns the LIVE grant object (whose `roots()`
 * revalidates the pinned directory incarnation on every call) and never a
 * frozen path.
 *
 * It confers NO authority of its own: an absent, disposed or no-longer-resolving
 * grant answers `undefined`, and a disposed grant is dropped rather than handed
 * out again.
 */
export function getLiveTWLEvidenceLocation(sessionId: string): TWLEvidenceLocation | undefined {
	const location = liveEvidenceLocations.get(sessionId)
	if (location === undefined) return undefined
	if (location.roots().length !== 1) {
		liveEvidenceLocations.delete(sessionId)
		return undefined
	}
	return location
}

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W4) —
 * IS THERE AN AUTHORIZED EXECUTION ROUTE FOR THE QUALIFICATION?
 *
 * The dead-end decision must distinguish "the qualification is unproven" from
 * "the qualification is IMPOSSIBLE". That distinction depends on whether the
 * authorized predicate can ACTUALLY be run for this session — so this reports
 * the REAL registry state, not a theoretical capability.
 *
 * A session with no registered executor genuinely has no authorized
 * execution route, so its qualification is unproducible and the runtime must
 * terminate truthfully rather than pretend a recovery path exists.
 */
export function hasAuthorizedQualificationExecutor(sessionId: string): boolean {
	return qualificationExecutors.has(sessionId)
}

/**
 * ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01 (TL01) —
 * IS THERE AN ACTUALLY APPLICABLE AUTHORIZED QUALIFICATION ROUTE RIGHT NOW?
 *
 * THE DEFECT THIS DISTINGUISHES
 * -----------------------------
 * `hasAuthorizedQualificationExecutor` is REGISTRY MEMBERSHIP. Production ALWAYS
 * registers the incumbent executor (`vscode-session-host.ts` —
 * `qualificationExecutor: commandJobManager`), so membership is TRUE for every
 * production session — including a session that compiled and requires
 * qualification but has NO applicable authorized predicate. Registry membership
 * therefore proves nothing about whether an authorized invocation can run.
 *
 * A route counts ONLY when the host can LAWFULLY EXECUTE an authorized
 * predicate now, which is exactly the two incumbent gates the completion path
 * already enforces:
 *
 *   - ISOLATED route: an executor AND an authorized workspace root AND a
 *     recorded demonstration authorization whose profile is the DEDICATED
 *     EXPERIMENTAL profile and whose workspace root is this session's root
 *     (the same three facts `runAuthorizedQualificationIfRequired` requires
 *     before it will run anything); OR
 *   - LOCAL route: an executor AND an authorized workspace root AND a recorded
 *     host-authorized local qualification contract (the same facts the local
 *     producer requires).
 *
 * Nothing else is a route. A registered-but-unusable executor, a workspace that
 * merely CONTAINS the predicate layout, a model instruction, a previous pass or
 * a cached outcome each FAIL this check.
 *
 * This is the OBSERVATION half only: it reads the host's recorded state and
 * mutates nothing. The decision that consumes it (the qualification dead-end
 * liveness decision) remains the incumbent `decideCompletionHoldDeadEnd`.
 */
export function hasApplicableAuthorizedQualificationRoute(sessionId: string): boolean {
	if (!qualificationExecutors.has(sessionId)) return false
	const workspaceRoot = qualificationWorkspaceRoots.get(sessionId)
	if (workspaceRoot === undefined) return false
	// ISOLATED route: the dedicated experimental profile must be recorded for
	// THIS workspace root. A generic selector token never records one.
	const demonstration = qualificationDemonstrations.get(sessionId)
	if (
		demonstration !== undefined &&
		demonstration.profile === TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE &&
		demonstration.workspaceRoot === workspaceRoot
	) {
		return true
	}
	// LOCAL route: the host-authorized local check contract is recorded for
	// this session (it is only recorded when the executor + workspace root were
	// already present, so the two lines above already established them).
	if (qualificationLocalContracts.has(sessionId)) return true
	return false
}

/**
 * The authorized evaluation root for a session's qualification, when one is
 * registered.
 *
 * It is the root the host admitted for the authorized verification, and it is
 * `undefined` when the session has no authorized execution route at all.
 */
export function getAuthorizedQualificationWorkspaceRoot(sessionId: string): string | undefined {
	return qualificationWorkspaceRoots.get(sessionId)
}

/**
 * ACT-CLINEMM-TWL-TL01-C1-ADMISSION-CONSISTENCY-AND-NATIVE-EXECUTABLE-CLOSURE-01
 * (TL01-C1, A1) — THE RECORDED ATTACHMENT REFUSAL REASON, FOR THE ACTUAL START
 * CALLER TO CONSUME.
 *
 * `attachTaskWorkLedgerForStartedSession` returns `null` for several legitimate
 * reasons (PLAN mode owns no quantum, TWL was simply not requested, a refusal).
 * A caller that only sees `null` cannot tell an explicit refusal from "TWL is
 * off", and a refusal that is only LOGGED is not a refusal: the start would
 * continue as if TWL had never been requested.
 *
 * This is the bounded read of the incumbent attachment-requirement record, so
 * the REAL start caller can tell the difference and stop. It reads committed
 * host state only and mutates nothing; `null` means "no required-attachment
 * record", never "admitted".
 */
export function observeTaskWorkLedgerAdmissionRefusal(sessionId: string | undefined): string | null {
	if (typeof sessionId !== "string") return null
	const trimmed = sessionId.trim()
	if (trimmed.length === 0) return null
	const decided = requirement.get(trimmed)
	return decided?.required === true ? decided.reason : null
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-02
 * (ESTS-01-CORRECTION-02, C1/C3) — ATTACH THE BOUNDED SETTLEMENT TO THE
 * OPERATOR-FACING PROJECTION.
 *
 * THIS IS THE PRODUCTION CONSUMER of the settlement record.
 *
 * The settlement is a HOST-side observation of the COMMITTED state at the
 * moment the runtime's execution-stagnation authority stopped the run. It is
 * published in its OWN field of the incumbent operator-facing terminal
 * projection, so:
 *
 *   - the CANONICAL stop cause is untouched (it never lives in this
 *     projection at all — it is the runtime's typed stop reason);
 *   - the settlement NEVER asserts a successful completion: it is a
 *     SEPARATE field from `successfulCompletion`, and the run stays a
 *     truthful, resumable interrupted run; and
 *   - an ABSENT settlement is absent, never fabricated: a session that was
 *     never stopped by the stagnation authority, a resumed run and a
 *     restarted host all publish NO settlement.
 *
 * It NEVER throws: a settlement that cannot be read is simply not published,
 * and the report is unaffected either way.
 */
function withSettlement(
	report: ClineTerminalTelemetryReport,
	sessionId: string,
	runId: string | undefined,
): ClineTerminalTelemetryReport {
	try {
		const settlement = readExecutionStagnationSettlement(sessionId, runId)
		if (!settlement) return report
		return {
			...report,
			executionStagnationSettlement: {
				disposition: settlement.disposition,
				reason: settlement.reason,
				outstandingItemIds: settlement.outstandingItemIds,
				blockedItemIds: settlement.blockedItemIds,
				blockedPrerequisites: settlement.blockedPrerequisites,
			},
		}
	} catch {
		// A settlement that cannot be read is never a reason to change the
		// report, and never a reason to fail the publication.
		return report
	}
}

/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W2): the production source of the
 * terminal telemetry footer.
 *
 * ACT-…-CORRECTION-01 (W1/W2): the resolver no longer infers "TWL is off" from
 * "there is no binding". Those are different facts, and conflating them meant a
 * required-but-unbound session published NO footer instead of the honest
 * `unavailable` one. The order below is the authority order, strongest first:
 *
 *   1. a LIVE binding                        → project its committed snapshot;
 *   2. the LAST COMMITTED SNAPSHOT captured at disposal → project THAT (see
 *      below), because it is the ledger state the run actually reached;
 *   3. a retained REQUIREMENT                → `unavailable` (required, absent);
 *   4. the session's ESTABLISHED EXECUTION POLICY → positive OFF ⇒ no footer at
 *      all, positive ON ⇒ `unavailable` (required, no snapshot yet);
 *   5. none of the above                     → `unavailable` (authority unknown),
 *      never "off".
 *
 * WHY (2) EXISTS — "capture the last applicable committed revision before its
 * binding is disposed": a cancelled or failed run frequently publishes its
 * terminal report AFTER the session's binding has been disposed. Re-reading a
 * disposed coordinator is impossible, and falling back to `unavailable` would
 * throw away a revision the host had already observed. So disposal copies the
 * last committed snapshot into a bounded, session-keyed cache, and publication
 * projects that captured value. Nothing is re-resolved, nothing is re-read from
 * the environment, and no second activation registry is created.
 *
 * It never throws. W3: telemetry must not be able to change a task's outcome.
 */
export function resolveTerminalTelemetryReportForSession(
	sessionId: string,
	runtimeOutcome: ClineTerminalTelemetryRuntimeOutcome = "completed",
	runId?: string,
	taskTiming?: ClineTerminalTaskTiming,
): ClineTerminalTelemetryReport | undefined {
	// A blank subject identity is not an authority claim. There is no session to
	// attribute telemetry to, so no footer is published — that is an ABSENCE of
	// subject, not a positive OFF.
	const subject = typeof sessionId === "string" ? sessionId.trim() : ""
	if (subject.length === 0) return undefined
	// ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01: the TASK-timing capture
	// the caller took at ITS publication boundary is threaded into every report
	// branch. When the caller took none, the explicit-unavailable value is used
	// — it reads NO clock, so a direct resolver call stays byte-stable.
	// ACT-…-C1 (R2): the caller's captured timing is ADMITTED only when it is
	// bound to THIS canonical subject; an absent or foreign value degrades to
	// the explicit unavailable timing for the report subject. This binds only
	// WHOSE timing may be attached — the Ledger projection and the runtime
	// outcome below are untouched.
	const timing = bindTaskTimingToSubject(subject, taskTiming)

	const binding = getTaskWorkLedgerBinding(subject)
	if (binding) {
		const availability = resolveTerminalTelemetryAvailabilitySafely(true, () => binding.coordinator.model())
		const report = buildTerminalTelemetryReport(availability, runtimeOutcome, timing)
		if (!report) return report
		// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the RUNTIME observations are
		// published in their OWN field, kept distinct from the committed
		// ledger accounting. They are host-side execution observations, not
		// ledger state, so they never enter `counts`.
		const runtimeObservations = getTaskWorkLedgerRuntimeObservations(subject)
		const withObservations = runtimeObservations ? { ...report, runtimeObservations } : report
		return withSettlement(withObservations, subject, runId)
	}

	const captured = lastCommittedSnapshots.get(subject)
	if (captured !== undefined) {
		// `resolveTerminalTelemetryAvailability` still validates it: a captured
		// snapshot is not trusted merely because it was captured.
		const availability = resolveTerminalTelemetryAvailability({ enabled: true, snapshot: captured })
		const report = buildTerminalTelemetryReport(availability, runtimeOutcome, timing)
		return report ? withSettlement(report, subject, runId) : report
	}

	if (requirement.get(subject)?.required === true) {
		const report = buildTerminalTelemetryReport(
			{ kind: "unavailable", reason: TWL_TELEMETRY_REASON_BINDING_ABSENT },
			runtimeOutcome,
			timing,
		)
		return report ? withSettlement(report, subject, runId) : report
	}

	const policy = peekSessionExecutionPolicy(subject)
	if (policy === undefined) {
		const report = buildTerminalTelemetryReport(
			{ kind: "unavailable", reason: TWL_TELEMETRY_REASON_AUTHORITY_UNKNOWN },
			runtimeOutcome,
			timing,
		)
		return report ? withSettlement(report, subject, runId) : report
	}
	if (!policy.taskWorkLedger.enabled) {
		// POSITIVE OFF: an established, session-bound execution decision.
		return undefined
	}
	const report = buildTerminalTelemetryReport(
		{ kind: "unavailable", reason: TWL_TELEMETRY_REASON_SNAPSHOT_MISSING },
		runtimeOutcome,
		timing,
	)
	return report ? withSettlement(report, subject, runId) : report
}

/**
 * ACT-CLINEMM-TEL-03 — capture the CANONICAL TWL allocation evidence for a
 * session.
 *
 * This is the ONE seam the Flight Recorder reads the ledger's allocation
 * telemetry from. It reuses the canonical projection (through the existing
 * availability resolver), so the recorder never re-aggregates a counter and
 * can never disagree with the ledger.
 *
 * IDENTITY BINDING. The evidence is bound to the session AND the task it was
 * captured for. The caller states the scope it holds the capture at, and the
 * evidence carries that scope verbatim — the recorder never widens it.
 *
 * UNAVAILABILITY IS EXPLICIT. When no committed snapshot can be established,
 * the committed block is `null` and the terminal telemetry says
 * `unavailable`; when no runtime observation window exists, the reason is
 * stated. Neither is ever reported as a zero.
 *
 * It never throws: a diagnostic capture must not be able to change a task's
 * outcome.
 */
export function captureTwlAllocationEvidenceForSession(input: {
	readonly sessionId: string
	readonly taskId: string
	readonly capturedAt?: string
}): TwlAllocationEvidence {
	const sessionId = input.sessionId.trim()
	const capturedAt = input.capturedAt ?? new Date().toISOString()
	// The COMMITTED snapshot: the live binding's own committed model, or the
	// snapshot the disposal captured for a session whose binding is gone.
	//
	// ACT-CLINEMM-TDP-01: the ORIGIN of that one snapshot is recorded at the
	// boundary, so a reader can tell a LIVE capture from a RETAINED one and
	// from an explicit unavailability. ONE read serves both the incumbent
	// TEL-03 accounting and the committed decomposition projection, so the two
	// can never describe mixed revisions.
	let snapshot: TWLSnapshotJson | undefined
	let snapshotOrigin: TWLCommittedDecompositionOrigin = "unavailable"
	let runtimeObservations: TWLTaskWorkLedgerRuntimeObservations | null = null
	try {
		const binding = registry.get(sessionId)
		if (binding) {
			snapshot = binding.coordinator.model()
			snapshotOrigin = "live"
		} else {
			snapshot = lastCommittedSnapshots.get(sessionId)
			snapshotOrigin = snapshot !== undefined ? "retained" : "unavailable"
		}
	} catch {
		// A malformed sidecar captures nothing. That is the fail-closed
		// direction: no snapshot means `unavailable`, never zeros.
		snapshot = undefined
		snapshotOrigin = "unavailable"
	}
	try {
		runtimeObservations = getTaskWorkLedgerRuntimeObservations(sessionId) ?? lastRuntimeObservations.get(sessionId) ?? null
	} catch {
		runtimeObservations = null
	}
	const availability = resolveTerminalTelemetryAvailability({ enabled: true, snapshot })
	const report = buildTerminalTelemetryReport(availability)
	// ACT-CLINEMM-TDP-01: the committed decomposition is projected from the
	// SAME immutable snapshot object read above — never a second coordinator
	// read — and a projection failure is an EXPLICIT unavailability, never an
	// empty graph and never an exception that could change a task's outcome.
	let committedDecomposition: TWLCommittedDecomposition | null
	let committedDecompositionUnavailableReason: string | undefined
	if (snapshot === undefined) {
		committedDecomposition = null
		committedDecompositionUnavailableReason = TWL_ALLOCATION_EVIDENCE_DECOMPOSITION_UNAVAILABLE
	} else {
		try {
			const projected = projectCommittedDecomposition(snapshot, { capturedAt, origin: snapshotOrigin })
			committedDecomposition = projected
			committedDecompositionUnavailableReason =
				projected === null ? TWL_COMMITTED_DECOMPOSITION_BUDGET_UNAVAILABLE_REASON : undefined
		} catch {
			committedDecomposition = null
			committedDecompositionUnavailableReason = TWL_ALLOCATION_EVIDENCE_DECOMPOSITION_PROJECTION_FAILED
		}
	}
	// The IDENTITY is the LEDGER's own: it is taken from the committed
	// snapshot when there is one, so a consumer can compare it against its
	// subject and detect a mismatch. It is never taken from the caller's
	// claim.
	const projection = availability.kind === "available" ? availability.projection : null
	// ACT-CLINEMM-TDP-02-C1 (R07): freeze the bounded evolution timeline at the
	// SAME immutable snapshot cut this record was captured from. One snapshot
	// read serves TEL-03 accounting, the C1 graph and the timeline, so they can
	// never describe mixed revisions. A failure is independent typed
	// unavailability — it never changes the canonical ledger state or task.
	let evolutionTimeline: TwlEvolutionTimelineResult | null = null
	let evolutionTimelineUnavailableReason: string | undefined
	try {
		const frozen = captureTwlEvolutionTimelineForSession({
			sessionId,
			snapshotRevision: snapshot?.revision ?? null,
			snapshotOrigin,
		})
		if (frozen === undefined) {
			evolutionTimeline = null
			evolutionTimelineUnavailableReason = TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE
		} else if (frozen.available !== true) {
			// ACT-CLINEMM-TDP-02-C2 (R01/R06): a typed unavailable result is NOT a
			// timeline subrecord. Translate to absent + bounded allowlisted reason.
			evolutionTimeline = null
			evolutionTimelineUnavailableReason = twlAllocationTimelineUnavailableReason(frozen.reason)
		} else {
			evolutionTimeline = frozen
		}
	} catch {
		evolutionTimeline = null
		evolutionTimelineUnavailableReason = TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE
	}
	// ACT-CLINEMM-TDP-03-C5 — the ATTEMPT-basis economics subrecord at the SAME
	// capture cut. It is read from the session's retained dispatch-attribution
	// projection (never re-acquired from a different task), budgeted as a WHOLE
	// serialized subrecord, and a failure or an absent observation is an
	// EXPLICIT typed absence — never an empty or zero accounting record and
	// never an exception that could change a task's outcome.
	let attemptEconomics: TwlAllocationEvidence["attemptEconomics"]
	let attemptEconomicsUnavailableReason: string | undefined
	try {
		const dispatchProjection = dispatchAttributionProjectionForSession(sessionId)
		if (dispatchProjection === null) {
			if (registry.get(sessionId) !== undefined) {
				// ACT-CLINEMM-TDP-03-C7 (S2) — A LIVE SCOPE WITH NO MATCHING
				// OBSERVATION IS EXPLICIT ABSENCE.
				//
				// The session HAS a live binding, and its AUTHORITATIVE full scope
				// has no dispatch-attribution observation. A historical retained
				// record from another task or epoch must NEVER be served here: an
				// equal numeric revision across tasks/epochs is not identity.
				attemptEconomics = null
				attemptEconomicsUnavailableReason = TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_SCOPE
			} else {
				// RETAINED AFTER-DISPOSAL capture: the bounded frozen pair frozen at
				// disposal may be consumed, but ONLY when its FULL PROVENANCE (the
				// authoritative session/task/observation-epoch scope it was frozen
				// for AND the exact committed cut) matches the retained snapshot this
				// capture reads. A stale, wrong-scope or unreadable pair is REJECTED
				// as an allowlisted typed absence, never silently joined across
				// scopes or cuts.
				const retained = lastAttemptEconomics.get(sessionId)
				if (retained === undefined) {
					attemptEconomics = null
					attemptEconomicsUnavailableReason = TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_NO_OBSERVATION
				} else {
					const rejection = retainedAttemptEconomicsRejection(retained, snapshot, sessionId)
					if (rejection === null) {
						attemptEconomics = retained.record
					} else {
						attemptEconomics = null
						attemptEconomicsUnavailableReason = rejection
					}
				}
			}
		} else {
			const exported = exportAttemptEconomicsEvidence(
				dispatchProjection,
				{
					origin: snapshotOrigin,
					capturedLedgerRevision: snapshot?.revision ?? null,
					capturedAt,
				},
				TWL_ATTEMPT_ECONOMICS_EXPORT_BUDGET,
			)
			if (exported.kind === "evidence") {
				attemptEconomics = exported.record
			} else {
				attemptEconomics = null
				attemptEconomicsUnavailableReason = TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_BUDGET
			}
		}
	} catch {
		attemptEconomics = null
		attemptEconomicsUnavailableReason = TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_PROJECTION_FAILED
	}
	return buildTwlAllocationEvidence({
		capturedAt,
		sessionId: projection?.sessionId ?? snapshot?.sessionId ?? sessionId,
		taskId: projection?.taskId ?? snapshot?.taskId ?? input.taskId,
		projection,
		...(availability.kind === "unavailable" ? { committedUnavailableReason: availability.reason } : {}),
		terminalTelemetry: {
			markdown: report?.markdown ?? "",
			runtimeOutcome: report?.runtimeOutcome ?? "completed",
			availability: report?.availability ?? "unavailable",
		},
		runtimeObservations:
			runtimeObservations === null
				? null
				: {
						ownerlessRounds: runtimeObservations.ownerlessRounds,
						ownerlessRoundObservations: runtimeObservations.ownerlessRoundObservations,
						window: runtimeObservations.window,
					},
		...(runtimeObservations === null
			? { runtimeObservationsUnavailableReason: TWL_ALLOCATION_EVIDENCE_RUNTIME_UNAVAILABLE_NO_BINDING }
			: {}),
		committedDecomposition,
		...(committedDecompositionUnavailableReason !== undefined ? { committedDecompositionUnavailableReason } : {}),
		evolutionTimeline,
		...(evolutionTimelineUnavailableReason !== undefined ? { evolutionTimelineUnavailableReason } : {}),
		attemptEconomics,
		...(attemptEconomicsUnavailableReason !== undefined ? { attemptEconomicsUnavailableReason } : {}),
	})
}

/**
 * ACT-CLINEMM-TEL-03 — capture the TWL allocation evidence for a TASK.
 *
 * The Flight Recorder's subject is a task (and, when known, a session). The
 * canonical task identity pipeline makes the task id and the session id the
 * SAME string, so the task id resolves the ledger directly. The scan below is
 * the fallback for the case where they differ: it looks for a ledger whose
 * OWN recorded task id matches.
 *
 * It returns `undefined` when NO ledger exists for the task at all. That is
 * the "TWL is not enabled for this task" case, and it is DISTINCT from a
 * ledger whose committed state could not be read: the caller reports the
 * difference rather than collapsing it.
 */
export function captureTwlAllocationEvidenceForTask(input: {
	readonly taskId: string
	readonly sessionId?: string | undefined
	readonly capturedAt?: string
}): TwlAllocationEvidence | undefined {
	const taskId = input.taskId.trim()
	if (taskId.length === 0) return undefined
	for (const candidate of twlSessionCandidatesForTask(taskId, input.sessionId)) {
		const binding = registry.get(candidate)
		const retained = lastCommittedSnapshots.get(candidate)
		if (binding === undefined && retained === undefined) continue
		return captureTwlAllocationEvidenceForSession({
			sessionId: candidate,
			taskId,
			...(input.capturedAt !== undefined ? { capturedAt: input.capturedAt } : {}),
		})
	}
	return undefined
}

/**
 * ACT-CLINEMM-TEL-03 (F1) — the SESSION CANDIDATES of one task.
 *
 * The canonical task identity pipeline makes the task id and the session id
 * the SAME string, so the task id resolves the ledger directly. The scan
 * below is the fallback for the case where they differ: it looks for a
 * ledger whose OWN recorded task id matches.
 */
function twlSessionCandidatesForTask(taskId: string, sessionId?: string | undefined): string[] {
	const candidates: string[] = []
	if (sessionId !== undefined && sessionId.trim().length > 0) {
		candidates.push(sessionId.trim())
	}
	candidates.push(taskId)
	for (const [candidate, binding] of registry.entries()) {
		if (binding.taskId === taskId) candidates.push(candidate)
	}
	for (const snapshot of lastCommittedSnapshots.values()) {
		if (snapshot.taskId === taskId) candidates.push(snapshot.sessionId)
	}
	return candidates
}

/**
 * ACT-CLINEMM-TEL-03 (F1) — classify WHY no allocation evidence exists.
 *
 * THE ABSENCE OF A RETAINED SNAPSHOT IS NOT A DISABLEMENT.
 *
 * A task with no observed ledger is in one of two very different states, and
 * only ONE of them is a DISABLED verdict:
 *
 *   - the ledger was POSITIVELY established as disabled for this subject —
 *     an established, session-bound execution decision that turned the ledger
 *     off, or
 *   - the ledger's state was simply NOT OBSERVED: the binding was never
 *     attached, the retained snapshot was evicted from the bounded
 *     retention, or the subject carried no identity that could resolve a
 *     ledger at all.
 *
 * The second is an UNAVAILABILITY, and it is reported as one. Nothing about
 * the second state establishes that the ledger was ever off.
 *
 * The authority order is the SAME one the terminal telemetry resolver uses
 * (`resolveTerminalTelemetryReportForSession`), so the two never disagree:
 *
 *   1. a retained REQUIREMENT  -> required, but no ledger was observed;
 *   2. an ESTABLISHED EXECUTION POLICY -> positive OFF is a DISABLEMENT,
 *      positive ON is an unavailability;
 *   3. none of the above       -> the authority is UNKNOWN, never "off".
 */
export function classifyTwlAllocationAbsenceForTask(input: {
	readonly taskId: string
	readonly sessionId?: string | undefined
}): TwlAllocationAbsence {
	const taskId = input.taskId.trim()
	const candidates = twlSessionCandidatesForTask(taskId, input.sessionId)
	// (1) A retained REQUIREMENT: the ledger was required for this subject,
	// so its absence is an unavailability, never a disablement.
	for (const candidate of candidates) {
		if (requirement.get(candidate)?.required === true) {
			return {
				kind: "UNOBSERVED",
				reason: "the Task Work Ledger was required for this subject, but no ledger was observed at the capture boundary; the absence does not establish that the Task Work Ledger was disabled",
			}
		}
	}
	// (2) The ESTABLISHED EXECUTION POLICY. A positive OFF is the ONLY
	// positively established DISABLEMENT.
	for (const candidate of candidates) {
		const policy = peekSessionExecutionPolicy(candidate)
		if (policy !== undefined && !policy.taskWorkLedger.enabled) {
			return {
				kind: "POSITIVELY_DISABLED",
				reason: TWL_ALLOCATION_ABSENCE_POSITIVELY_DISABLED,
			}
		}
	}
	// (2b) A positive ON: the ledger was established as ENABLED, but no
	// snapshot of it was observed. That is an ARMED collector with no
	// events, never a disablement.
	for (const candidate of candidates) {
		const policy = peekSessionExecutionPolicy(candidate)
		if (policy?.taskWorkLedger.enabled) {
			return {
				kind: "ENABLED_NO_EVENTS",
				reason: TWL_ALLOCATION_ABSENCE_ENABLED_NO_EVENTS,
			}
		}
	}
	// (3) The authority is UNKNOWN. The ledger's state was not observed, and
	// nothing was established about whether it was on or off.
	return {
		kind: "UNOBSERVED",
		reason: TWL_ALLOCATION_ABSENCE_UNOBSERVED,
	}
}

/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0): the TWL allocation
 * shadow installations, keyed by session.
 *
 * They are PER SESSION, so one task's shadow work can never be attributed
 * to another task, and a new session must not leave the previous session's
 * evaluator children running.
 */
const hepTwlAllocationShadowInstallations = new Map<string, HepTwlAllocationShadowInstallation>()

/**
 * Attach the DEFAULT-OFF TWL allocation shadow to a REAL binding.
 *
 * It is a SINK: it observes the committed allocation decision and never
 * decides. When the operator has not opted in, NOTHING is constructed, so
 * the binding carries exactly the pre-ACT shape.
 *
 * A failure to install is NEVER thrown into the production path: the
 * shadow is an observation, and an unavailable observation must not affect
 * the allocation decision.
 */
function attachHepTwlAllocationShadow(sessionId: string, binding: TaskWorkLedgerSessionBinding): void {
	try {
		const installation = installHepTwlAllocationShadow({
			assets: getHepTwlAllocationShadowAssets(),
			// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W2): the
			// CENTRALIZED registry's resolved activation decision.
			//
			// It is `undefined` when the registry has not been resolved
			// yet, and the install then falls back to the legacy env-var
			// opt-in — exactly the previous behaviour. When the registry
			// HAS spoken, its decision is the sole authority, so an
			// ordinary dogfood launch arms the shadow with no individual
			// environment variable.
			//
			// The decision is passed as an ARGUMENT: `process.env` is
			// never mutated to simulate activation.
			armed: resolveHepTwlAllocationShadowArmedFromProfile(),
			// The TASK identity is owned by the extension side, so the receipt
			// carries the real task and the Flight Recorder can scope it
			// correctly.
			taskIdProvider: () => binding.taskId,
			// The AUTHORITATIVE execution epoch is resolved AT OBSERVATION
			// TIME — inside the runtime — so a late receipt is scoped to the
			// epoch it was observed in.
			epochProvider: () => currentEpochForSession(sessionId),
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): every receipt
			// discloses the EXPLICIT limitations of the eligibility proxy the
			// independent-alternative count was derived through.
			eligibilityProxyLimitations: TWL_ALLOCATION_ELIGIBILITY_PROXY_LIMITATIONS,
			publisher: (receipt) => {
				// The receipt is published to the CONSOLIDATED Flight
				// Recorder, exactly as the compaction shadow's receipt is.
				publishHepTwlAllocationShadowReceiptToFlightRecorder(receipt)
			},
		})
		if (!installation) {
			return
		}
		hepTwlAllocationShadowInstallations.set(sessionId, installation)
		// The observer is attached to the REAL coordinator, so the
		// observation happens at the REAL committed allocation boundary.
		binding.coordinator.setAllocationShadowObserver(installation.observer)
	} catch (error) {
		// A shadow failure must NEVER affect the allocation decision.
		Logger.warn(
			`[TWL] could not install the TWL allocation shadow for ${sessionId}: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
	}
}

/**
 * The AUTHORITATIVE execution epoch for a session, when the host tracks one.
 *
 * It is resolved through the SAME authority the production records use.
 */
function currentEpochForSession(sessionId: string): number | undefined {
	return resolveSessionEpoch?.(sessionId)
}

/**
 * The extension-side resolver for a session's authoritative execution epoch.
 *
 * It is a SETTER rather than a constructor argument because the epoch
 * authority is owned by the session host, which is available at activation
 * and not at module load.
 */
let resolveSessionEpoch: ((sessionId: string) => number | undefined) | undefined

/** Wire the authoritative session-epoch resolver. */
export function setTaskWorkLedgerSessionEpochResolver(resolver: ((sessionId: string) => number | undefined) | undefined): void {
	resolveSessionEpoch = resolver
}

/**
 * ACT-CLINEMM-TDP-03-C3 — THE PRODUCTION BINDING RESOLVER for the dispatch
 * attribution adapter.
 *
 * It reads the LIVE bound coordinator SYNCHRONOUSLY at the provider dispatch
 * instant (the adapter calls it from the runtime's own provider-submission
 * observation). It is an OBSERVATION resolver only: it grants no authority and
 * changes no execution behaviour.
 *
 * An ABSENT binding, or an epoch the host cannot resolve, means the scope
 * cannot be established — the resolver returns `null` so no certified dispatch
 * is fabricated. A readable binding that throws is reported as
 * `bindingReadable: false` (UNATTRIBUTED), never as a positive ownerless fact.
 */
setDispatchAttributionBindingResolver((sessionId) => {
	const binding = registry.get(sessionId)
	if (!binding) return null
	const epoch = currentEpochForSession(sessionId)
	if (typeof epoch !== "number") return null
	try {
		const model = binding.coordinator.model()
		return {
			taskId: binding.taskId,
			observationEpoch: epoch,
			committedLedgerRevision: typeof model.revision === "number" ? model.revision : null,
			activeItemId: typeof model.activeItemId === "string" ? model.activeItemId : null,
			bindingReadable: true,
		}
	} catch {
		return {
			taskId: binding.taskId,
			observationEpoch: epoch,
			committedLedgerRevision: null,
			activeItemId: null,
			bindingReadable: false,
		}
	}
})

/**
 * Open and attach exactly one TWL binding for a session.
 *
 * Returns `null` when the operator has not opted in AND `options.enabled` does
 * not force it — the caller then keeps the pre-existing execution path.
 *
 * A failure to open is NOT swallowed into a silent `null`: the caller must be
 * able to distinguish "not requested" from "requested but unavailable", because
 * only the former may fall back to the predecessor architecture.
 */
export async function openTaskWorkLedgerBinding(options: TWLSessionBindingOptions): Promise<TaskWorkLedgerSessionBinding | null> {
	const existing = registry.get(options.sessionId)
	if (existing) {
		return existing
	}
	const pending = inFlight.get(options.sessionId)
	if (pending) {
		return pending
	}
	const acquisition = (async () => {
		try {
			const binding = await openTaskWorkLedgerForSession(options)
			if (binding) {
				registry.set(options.sessionId, binding)
				// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0): install the
				// DEFAULT-OFF TWL ALLOCATION shadow for THIS session.
				//
				// It returns `undefined` when the operator has NOT opted in, so
				// in the default case NOTHING is constructed and the binding
				// carries exactly the pre-ACT shape.
				//
				// The observer is attached to the REAL coordinator, so the
				// observation happens at the REAL committed allocation
				// boundary — the same boundary the production renewal gate
				// uses. Nothing is injected by a test.
				attachHepTwlAllocationShadow(options.sessionId, binding)
				// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): attach the
				// RECOVERY OBSERVER to the REAL coordinator.
				//
				// It publishes the ESTABLISHED recovery outcome to the EXISTING
				// consolidated Flight Recorder. It is a SINK: it cannot change
				// the recovery outcome, and it is detached on disposal.
				binding.coordinator.setRecoveryObserver((observation) => {
					publishRecoveryEvidence(observation.sessionId, observation.taskId, observation.outcome, {
						failureCause: observation.failureCause,
						operation: observation.operation,
						committedRevision: observation.committedRevision,
						reconciliationResult: observation.reconciliationResult,
						operationOutcome: observation.operationOutcome,
						retryDisposition: observation.retryDisposition,
						attempts: observation.attempts,
					})
				})
				// ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W2): a NEW
				// binding supersedes any snapshot captured when an older binding for
				// this session was disposed. Dropping the retained entry here is what
				// guarantees the capture can never shadow, or be mistaken for, live
				// ledger state.
				retainLastCommittedSnapshot(options.sessionId, undefined)
				// ACT-CLINEMM-TEL-03: a NEW binding also supersedes any runtime
				// observations retained when an older binding for this session was
				// disposed. Dropping them here is what guarantees the retained
				// window can never shadow, or be mistaken for, the live binding's
				// own observations.
				retainLastRuntimeObservations(options.sessionId, undefined)
				// ACT-CLINEMM-TDP-03-C7 (S2): a NEW binding supersedes the attempt
				// economics frozen when an older binding for this session was
				// disposed. The frozen pair is bound to the OLD authoritative scope
				// (task + observation epoch) and cut, so it must never survive into
				// (or be mistaken for) the new binding's economics.
				retainLastAttemptEconomics(options.sessionId, undefined)
				// ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-02
				// (ESTS-01-CORRECTION-02, C2): a NEW binding supersedes any
				// settlement retained when an older binding for this session was
				// disposed. Dropping it here is what guarantees a retained
				// settlement can never shadow, or be mistaken for, the live
				// binding's own state.
				clearExecutionStagnationSettlement(options.sessionId)
				// W3: a (re)attached binding starts a NEW execution activation,
				// whose round identities are scoped to the committed revision it
				// restored/initialized at.
				establishActivationBaseline(options.sessionId, binding.coordinator.committedRevision())
				Logger.log(
					`[TWL] ledger attached to session ${options.sessionId} (task=${options.taskId}, restored=${binding.restored})`,
				)
			}
			return binding
		} finally {
			inFlight.delete(options.sessionId)
		}
	})()
	inFlight.set(options.sessionId, acquisition)
	return acquisition
}

/*
 * ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W3) — the bridge between
 * the committed work ledger and the RUNTIME completion decision.
 *
 * This is not a second completion authority.
 *
 *   - The Elm kernel remains the sole transition authority. The gate does not
 *     decide that anything is complete; it asks the kernel, through
 *     `coordinator.evaluateCompletion()`, at the exact moment the runtime is
 *     about to declare the run complete.
 *   - The result can only HOLD. `hold_parent_completion` becomes a runtime
 *     reminder and the loop continues; `authorize_parent_completion` is the
 *     kernel's own terminal disposition, and the gate then answers `undefined`
 *     so the incumbent completion decision proceeds unchanged.
 *   - An absent binding (TWL disabled / not attached) answers `undefined`, so
 *     ordinary sessions keep the incumbent semantics byte-for-byte.
 *   - An AMBIGUOUS durable state, a refused evaluation, or a failed commit
 *     answers a HOLD: state that cannot be established must never authorize
 *     successful completion.
 */

/** Hard bound on the rendered hold text injected into the model turn. */
const TWL_COMPLETION_HOLD_MAX_CHARS = 600

function truncateHold(value: string): string {
	const normalized = value.replace(/\s+/g, " ").trim()
	return normalized.length <= TWL_COMPLETION_HOLD_MAX_CHARS
		? normalized
		: `${normalized.slice(0, TWL_COMPLETION_HOLD_MAX_CHARS - 3)}...`
}

/**
 * True when the committed ledger is ALREADY terminally completed.
 *
 * This reads a durable FACT (the kernel's own terminal disposition), it does not
 * compute a completion verdict. A completed ledger has nothing left to hold, and
 * re-evaluating it would be refused as `terminal_ledger_frozen`.
 */
function isTerminallyCompleted(binding: TaskWorkLedgerSessionBinding): boolean {
	const status = binding.coordinator.model().status
	return status.kind === "terminal" && status.disposition === "completed"
}

/**
 * ACT-CLINEMM-TWL-STALE-TERMINAL-QUALIFICATION-DEAD-END-01 (W2) — OBSERVE THE
 * FACTS THE TERMINAL-STALE QUALIFICATION DECISION IS MADE FROM.
 *
 * Every fact is read from the HOST's OWN committed state and nothing here is
 * inferred from a rendered hold text, a model claim or a displayed phase:
 *
 *   - the STALE VETO is the host's recorded revocation-failure state;
 *   - TERMINALITY is the committed kernel disposition;
 *   - RECOVERY is positively UNAVAILABLE on a terminally completed ledger: the
 *     kernel refuses every later transition with `terminal_ledger_frozen`, so
 *     no fresh qualification evidence can be committed there — a registered
 *     executor object is NOT proof of a usable recovery route;
 *   - the DRAIN is the host's own outstanding-terminal-observation authority,
 *     with an unreadable authority mapped to UNKNOWN (never to "nothing owed").
 *
 * An unreadable state is reported as UNKNOWN so the decision fails closed.
 */
function observeStaleTerminalQualification(sessionId: string): TWLStaleTerminalQualificationInput {
	const staleVeto = qualificationRevocationFailures.has(sessionId)
	const binding = registry.get(sessionId)
	let terminality: TWLStaleTerminalQualificationTerminality = "unknown"
	if (binding) {
		try {
			terminality = isTerminallyCompleted(binding) ? "terminal_completed" : "not_terminal_completed"
		} catch {
			terminality = "unknown"
		}
	}
	let recovery: TWLStaleTerminalQualificationRecovery = "unknown"
	if (terminality === "terminal_completed") {
		recovery = "unavailable"
	} else if (terminality === "not_terminal_completed") {
		const observed = observeQualificationRecovery(sessionId)
		if (observed !== undefined) {
			recovery =
				observed.producerAvailable || observed.verificationPending || observed.repairAvailable
					? "available"
					: "unavailable"
		}
	}
	let drain: TWLStaleTerminalQualificationDrain = "unknown"
	try {
		const read = ownedOutstandingTerminalObservations(sessionId)
		if (read.kind === "read") drain = read.jobIds.length > 0 ? "pending" : "none"
	} catch {
		drain = "unknown"
	}
	return { staleVeto, terminality, recovery, drain }
}

/*
 * ACT-CLINEMM-TERMINAL-COMPLETION-DRAIN-01 (W1) — THE OUTSTANDING
 * TERMINAL OBSERVATION PROVIDER.
 *
 * THE DEFECT THIS REPAIRS
 * ----------------------
 * `isTerminallyCompleted` short-circuits `taskWorkLedgerCompletionHold` to
 * `undefined` (L1277). A terminal ledger therefore RELEASES the completion
 * hold and stops re-prompting the model — WITHOUT consulting the runtime's
 * OWN, independently authorized obligation to drain the terminal facts of
 * background jobs the model has not yet observed.
 *
 * The two are INDEPENDENT authorities:
 *
 *   - the ledger's terminal disposition says "the ENGINEERING work is done";
 *   - the held terminal observations say "the AGENT has not yet SEEN what
 *     those background jobs actually produced".
 *
 * Releasing the completion hold on the first while the second is outstanding
 * ends the run with the terminal fact stranded: the model never observes it,
 * and the observation-capacity slot leaks. That is the completion-liveness
 * failure this ACT reproduces (TCD01-01).
 *
 * THE SEAM
 * --------
 * The provider is HOST-REGISTERED, exactly like the existing ledger binding
 * registry: the task-work-ledger module owns NO new authority. It only ASKS
 * the host which observations are outstanding for the owner triple. The host
 * answers from its EXISTING runtime-owned authority — the same
 * `BackgroundNotifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner` /
 * `unconsumedTerminalCountForOwner` providers the deferred-completion barrier
 * already consults (`sdk-session-event-coordinator.ts:2898-2933`).
 *
 * This is deliberately a PROVIDER, not a drain: the TWL module never consumes
 * an observation, never manufactures one, and never clears one. The
 * consumption authority remains `BackgroundNotifyCoordinator`'s Path C drain
 * (`consumeNonNotifyTerminalObservation`), reached through the real
 * `command_status` tool. The ledger module only refuses to release the hold
 * while the host still owes a consumption it has not been given the chance to
 * perform.
 *
 * AN UNREGISTERED PROVIDER IS NOT AN ESTABLISHED OBLIGATION
 * ----------------------------------------------------------
 * When no provider is registered (TWL attached in a test, a host that does
 * not wire the coordinator, or a disposed binding), the answer is "nothing
 * known is outstanding" and the incumbent terminal short-circuit is preserved
 * byte-for-byte. The repair can therefore only ever HOLD a completion that
 * the host itself reports is owed — it can never invent a hold.
 */
type OutstandingTerminalObservationProvider = (sessionId: string) => readonly string[]

let outstandingTerminalObservationProvider: OutstandingTerminalObservationProvider | undefined

/**
 * Register the host's outstanding-terminal-observation provider.
 *
 * The HOST owns this authority (the `BackgroundNotifyCoordinator`); this
 * module only consults it. Registering `undefined` removes the provider and
 * restores the incumbent terminal short-circuit.
 */
export function setOutstandingTerminalObservationProvider(provider: OutstandingTerminalObservationProvider | undefined): void {
	outstandingTerminalObservationProvider = provider
}

/**
 * ACT-CLINEMM-BJCC-02-C1 (W1/F5) — THE CLOSED SEMANTIC REASON CLASSIFICATION
 * OF A FAILED OBSERVATION-AUTHORITY READ.
 *
 * The completion hold is MODEL-FACING input: whatever it contains enters the
 * conversation and is read by the model. A provider exception's text does not
 * belong there. It is operator/runtime diagnostic material — it can carry a
 * credential echoed by a failing client, a filesystem path, an internal
 * message or an arbitrary provider payload — and NOTHING about its content
 * can be made safe by identifier grammar, truncation or ad-hoc string
 * sanitization. The only sound construction is to never put it there.
 *
 * So a failed read is classified into ONE of these closed semantic reasons,
 * and the hold is rendered EXCLUSIVELY from static text plus that reason. The
 * classification is a fixed vocabulary: it cannot carry any provider-supplied
 * substring, and it is the same set the witnesses assert.
 *
 *   - `provider_exception`        — the registered authority THREW (any thrown
 *                                   value: an `Error`, a string, an object).
 *   - `invalid_provider_response` — the registered authority RETURNED a value
 *                                   that is not a complete list of terminal
 *                                   identity strings.
 */
export type ObservationReadFailure = "provider_exception" | "invalid_provider_response"

/**
 * The static, model-facing explanation of each approved classification.
 *
 * Each entry is a CONSTANT authored here. No entry interpolates anything the
 * provider produced, so the hold's text is a closed function of (static text,
 * approved classification) alone.
 */
const OBSERVATION_READ_FAILURE_DETAIL: Readonly<Record<ObservationReadFailure, string>> = {
	provider_exception: "the registered observation authority threw while reading the outstanding terminal identities",
	invalid_provider_response:
		"the registered observation authority answered a value that is not a complete list of terminal identity strings",
}

/**
 * The RESULT of asking the host's observation authority.
 *
 * ACT-CLINEMM-BJCC-02 (W4) — ABSENT AUTHORITY IS NOT UNREADABLE AUTHORITY.
 *
 * Before this repair a provider FAILURE answered `[]`, i.e. "nothing owned is
 * outstanding", which RELEASES the terminal completion hold. That converts the
 * host's inability to read its own obligation state into affirmative evidence
 * that completion is safe — a fail-open on the completion barrier (BJCC01-F4).
 *
 * The two states are therefore distinguished explicitly:
 *
 *   - a MISSING provider (no authority registered at all) still answers
 *     "nothing known is outstanding" and preserves the incumbent terminal
 *     short-circuit byte-for-byte — the host is not withholding a known fact;
 *   - an authority that IS registered but cannot be READ (it throws, or it
 *     answers a value that is not an identity list) is UNAVAILABLE, and the
 *     completion gate must hold with an explicit, actionable diagnostic.
 *
 * An unreadable required authority is never interpreted as "nothing is owed".
 *
 * ACT-CLINEMM-BJCC-02-C1 (W1/F5): the `unavailable` arm carries a CLOSED
 * semantic classification, never the exception's own text — see
 * {@link ObservationReadFailure} and {@link OBSERVATION_READ_FAILURE_DETAIL}.
 */
type OutstandingTerminalObservationRead =
	| { readonly kind: "read"; readonly jobIds: readonly string[] }
	| { readonly kind: "unavailable"; readonly failure: ObservationReadFailure }

/**
 * The owned terminal observations the host still owes the model a chance to
 * observe.
 *
 * The provider is asked with the SESSION identity only. The owner triple's
 * task id is the RUNTIME's task identity, which the ledger module does not
 * know (the ledger binds `taskId: sessionId`); the host-registered provider
 * resolves it from the notification authority, which owns it.
 *
 * ACT-CLINEMM-BJCC-02 (W4): a provider failure is reported as UNAVAILABLE, not
 * as an empty obligation set. The caller turns that into a bounded HOLD, so an
 * unreadable authority can never authorize successful completion.
 */
function ownedOutstandingTerminalObservations(sessionId: string): OutstandingTerminalObservationRead {
	const provider = outstandingTerminalObservationProvider
	if (!provider) return { kind: "read", jobIds: [] }
	let answer: unknown
	try {
		answer = provider(sessionId)
	} catch (error) {
		// ACT-CLINEMM-BJCC-02-C1 (W1/F5): the exception is a DIAGNOSTIC for the
		// operator log. It is NOT copied into the result, because the result
		// becomes model-facing completion-hold text. Classify, never quote.
		Logger.warn("[TWL] outstanding terminal observation provider threw while reading owned observations:", error)
		return { kind: "unavailable", failure: "provider_exception" }
	}
	// ACT-CLINEMM-BJCC-02-C1 (W3/F7) — A MALFORMED IDENTITY LIST IS NOT AN
	// EMPTY READ.
	//
	// The predecessor filtered the answer down to its string elements. A
	// provider that answered `[42]`, a sparse array, or a mixed
	// `["cmd_real", null]` was therefore read as "nothing (valid) is
	// outstanding", which RELEASES the hold — the same fail-open shape as an
	// exception, reached through a different door.
	//
	// A complete identity list is exactly what it claims to be: every index
	// populated and every element a non-empty string. Anything else is a
	// response the host cannot interpret, and it is reported as
	// `invalid_provider_response` so the completion gate HOLDS instead of
	// treating an unreadable answer as an empty one.
	if (!Array.isArray(answer)) {
		return { kind: "unavailable", failure: "invalid_provider_response" }
	}
	const jobIds: string[] = []
	for (let index = 0; index < answer.length; index += 1) {
		// A SPARSE array (a hole at any index) is not an identity list.
		if (!(index in answer)) {
			return { kind: "unavailable", failure: "invalid_provider_response" }
		}
		const jobId: unknown = answer[index]
		if (typeof jobId !== "string" || jobId.length === 0) {
			return { kind: "unavailable", failure: "invalid_provider_response" }
		}
		jobIds.push(jobId)
	}
	return { kind: "read", jobIds }
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, P1) —
 * THE COMPLETION HOLD CARRIES THE ACTIONABLE QUALIFICATION DIAGNOSTIC.
 *
 * This is a THIN wrapper over the incumbent hold decision: the decision itself
 * is unchanged and still made by the kernel. The only addition is that a
 * recorded local-qualification failure is PREPENDED to the hold text, so the
 * 600-character bound cannot cut the actionable part off. Nothing is emitted
 * when no failure is recorded, so every other hold is byte-for-byte identical.
 */
export async function taskWorkLedgerCompletionHold(sessionId: string | undefined): Promise<string | undefined> {
	const hold = await evaluateTaskWorkLedgerCompletionHold(sessionId)
	if (hold === undefined || sessionId === undefined) return hold
	const diagnostic = localQualificationFailures.get(sessionId)
	if (diagnostic === undefined) return hold
	return truncateHold(`${diagnostic} ${hold}`)
}

/**
 * Evaluate the ledger's completion authority for a session.
 *
 * Returns `undefined` when completion may proceed, or a bounded reminder text
 * that HOLDS completion.
 */
async function evaluateTaskWorkLedgerCompletionHold(sessionId: string | undefined): Promise<string | undefined> {
	if (!sessionId) return undefined
	const binding = registry.get(sessionId)
	if (!binding) {
		// ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W1.B).
		//
		// A missing in-memory binding is NOT evidence that TWL is disabled. Ask
		// the attachment seam what it DECIDED for this session:
		//
		//   - an acquisition is still in flight  → the answer is not established
		//     yet, so it cannot authorize success;
		//   - the attachment seam recorded that the ledger is REQUIRED (operator
		//     opt-in, or an already-initialized durable ledger) → the authority
		//     exists but is not attached, so it cannot authorize success either;
		//   - only positive evidence of "not required" keeps the incumbent
		//     semantics byte-for-byte.
		if (inFlight.has(sessionId)) {
			return truncateHold(
				"[TASK WORK LEDGER] Completion is HELD: this session's work ledger is still being attached. " +
					"Completion cannot be authorized until the ledger is established.",
			)
		}
		const decided = requirement.get(sessionId)
		if (decided?.required) {
			return truncateHold(
				`[TASK WORK LEDGER] Completion is HELD: this session requires a work ledger (${decided.reason}) but no ledger is attached. ` +
					"An absent ledger is not a disabled ledger. Restore the ledger before claiming completion.",
			)
		}
		return undefined
	}
	// ACT-CLINEMM-TERMINAL-COMPLETION-DRAIN-01 (W1) — THE TERMINAL LEDGER
	// DOES NOT RELEASE A COMPLETION THE HOST STILL OWES A CONSUMPTION FOR.
	//
	// A terminal ledger says the ENGINEERING work is done. It does NOT say
	// the AGENT has observed the terminal facts of the background jobs it
	// launched. Those are independent authorities, and the release of the
	// completion hold must respect BOTH.
	//
	// Before the repair this short-circuit returned `undefined`
	// unconditionally, so a terminal ledger could release the hold while the
	// host still owed the model a bounded chance to observe an outstanding
	// terminal job. The run then ended with the terminal fact stranded and
	// the observation-capacity slot leaked (the connected RED, TCD01-01).
	//
	// The repair HOLDS the completion while the HOST reports an outstanding
	// owned terminal observation. It does NOT consume, manufacture or clear
	// anything; the consumption authority remains the real `command_status`
	// Path C drain, and the bounded delivery of the model's chance to observe
	// remains the existing `settleRequiredResultConsumption` continuation.
	//
	// The terminal ledger itself is IMMUTABLE: this reads its durable status
	// and never writes to it. A ledger that is terminal and has NOTHING
	// outstanding releases the hold exactly as before.
	// The provider is asked with the RUNTIME's owner identity, not the
	// ledger's internal task id: the ledger binds `taskId: sessionId`
	// (the identity-boundary attachment seam), while the notification
	// authority's owner triple carries the runtime's task id. The HOST owns
	// that identity and the host-registered provider resolves it, so the
	// ledger module never has to know it.
	if (isTerminallyCompleted(binding)) {
		const observationRead = ownedOutstandingTerminalObservations(sessionId)
		// ACT-CLINEMM-BJCC-02 (W4) — UNAVAILABLE AUTHORITY HOLDS.
		//
		// The host's observation authority is registered but could not be read.
		// Its answer is NOT "nothing is owed", so it cannot authorize a
		// successful completion. This is the bounded FAILURE path, not a
		// permanent dead end: the hold names the recovery (retry once the host
		// state is readable, or report the failure) and it is produced only
		// for a REGISTERED-but-unreadable authority, never for an absent one.
		if (observationRead.kind === "unavailable") {
			// ACT-CLINEMM-BJCC-02-C1 (W1/F5): the hold text is a CLOSED function
			// of static wording plus the approved semantic classification. The
			// provider's own exception text/returned value is never interpolated
			// here — it stays in the operator log only.
			return truncateHold(
				"[TASK WORK LEDGER] Completion is HELD: the work ledger is complete, but the host's outstanding " +
					`terminal-observation authority could not be read (reason=${observationRead.failure}: ` +
					`${OBSERVATION_READ_FAILURE_DETAIL[observationRead.failure]}). An unreadable ` +
					"authority is NOT evidence that nothing is outstanding. Retry completion once the host state is " +
					'readable (re-run command_status, or { "allOutstanding": true }); if the failure persists, report it ' +
					"rather than claiming completion.",
			)
		}
		const outstanding = observationRead.jobIds
		if (outstanding.length > 0) {
			// ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) / W7:
			// PREFER the single bounded batch observation for a MULTIPLE-result
			// hold — for EVERY multiple-result hold, not only the case where the
			// rendered text would truncate. We also stop enumerating every id
			// inline: that inline list was the tail that truncation cut off. The
			// batch call resolves the exact outstanding set authoritatively, and
			// its wording states that the aggregate ok:true means the batch ran,
			// NOT that every individual observation succeeded.
			if (outstanding.length > 1) {
				return truncateHold(
					`[TASK WORK LEDGER] Completion is HELD: the work ledger is complete, but ${outstanding.length} background ` +
						"terminal results have not been observed yet. Observe and settle ALL of them in ONE call to command_status " +
						'with { "allOutstanding": true } before claiming completion. Each returned entry carries its own ok flag; ' +
						"the aggregate ok:true means the batch ran, NOT that every individual observation succeeded.",
				)
			}
			return truncateHold(
				"[TASK WORK LEDGER] Completion is HELD: the work ledger is complete, but 1 background terminal " +
					`result has not been observed yet (job=${outstanding[0]}). Observe it with command_status ` +
					'(its jobId, or { "allOutstanding": true }) before claiming completion.',
			)
		}
		return undefined
	}

	let outcome: TWLOpOutcome
	try {
		outcome = await binding.coordinator.evaluateCompletion()
	} catch (error) {
		return truncateHold(
			`[TASK WORK LEDGER] Completion cannot be authorized: the ledger could not be evaluated (${
				error instanceof Error ? error.message : String(error)
			}). Resolve the outstanding work or reconcile the ledger before claiming completion.`,
		)
	}

	switch (outcome.kind) {
		case "committed":
			// The kernel authorized parent completion and durably recorded the
			// terminal disposition. The incumbent decision proceeds unchanged.
			if (outcome.effect.kind === "authorize_parent_completion") return undefined
			return truncateHold(
				"[TASK WORK LEDGER] Completion is not authorized: the ledger committed a non-terminal effect. Continue the outstanding work.",
			)
		case "not_persisted": {
			const projection = outcome.projection
			const remaining =
				projection.mandatoryOutstanding.length > 0
					? ` Remaining mandatory work: ${projection.mandatoryOutstanding.join("; ")}.`
					: ""
			return truncateHold(
				`[TASK WORK LEDGER] Completion is HELD (${outcome.effect.kind}). The durable ledger still owes work: ` +
					`verified=${projection.verifiedCount} attested=${projection.attestedCount} outstanding=${projection.outstandingCount} blocked=${projection.blockedCount}.${remaining} ` +
					`${actionableHoldAdvice(outcome.effect.kind === "hold_parent_completion" ? outcome.effect.hold : null, sessionId)} ` +
					"Do not claim completion. Continue with the smallest real step, or record an explicit authorized disposition.",
			)
		}
		case "refused":
			return truncateHold(
				`[TASK WORK LEDGER] Completion is HELD: the ledger refused evaluation (${outcome.violation}). Continue the outstanding work.`,
			)
		case "commit_failed": {
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): the CONCISE
			// USER-FACING RECOVERY / BLOCKED REASON, through the EXISTING
			// status presentation.
			//
			// The hold names whether the host is RECOVERING automatically or
			// whether the ledger is BLOCKED, and it never asks the MODEL to
			// repair harness-owned persistence state. The recovery itself is
			// performed by the host.
			const recovery = taskWorkLedgerRecoveryStatus(sessionId)
			const recoveryNote = recovery === null || recovery.reason === null ? "" : ` ${recovery.reason}`
			return truncateHold(
				`[TASK WORK LEDGER] Completion is HELD: the durable ledger state is ambiguous (${outcome.cause}).` +
					`${recoveryNote} ` +
					"Ambiguous durable state cannot authorize successful completion.",
			)
		}
	}
}

/**
 * ACTIONABLE hold advice.
 *
 * A hold must not repeatedly demand a mechanism that cannot establish the
 * obligation. Each hold names the ONE operation that can actually resolve it:
 *
 *   - `items_awaiting_semantic_attestation` → an evidence-backed model
 *     attestation (the policy already authorizes it, so no host verifier is
 *     being demanded for something no host predicate can establish);
 *   - `items_awaiting_verification` → the host verification request;
 *   - `blocked_items` → resolve or withdraw the named prerequisites;
 *   - anything else → the remaining mandatory items.
 */
function actionableHoldAdvice(hold: string | null, sessionId?: string): string {
	switch (hold) {
		case "items_awaiting_semantic_attestation": {
			// ACT-CLINEMM-TWL-TAC-01-C4 (R02): when the host retains a CURRENT
			// accepted answer for this session, publish its EXACT occurrence
			// reference here — the one lawful carrier for the authorized
			// answer-delivery condition — so the model cites the answer instead of
			// manufacturing an artifact or inventing a command to prove it.
			const occurrence = currentAcceptedAnswerOccurrence(sessionId)
			const acceptedAnswerAdvice =
				occurrence === null
					? ""
					: ` This task's CURRENT accepted final answer is ${TWL_ACCEPTED_ANSWER_EVIDENCE_SCHEME}${occurrence.occurrenceId} — cite it as the evidence reference for the answer-delivery condition.`
			return (
				`Every remaining obligation is SEMANTIC and the effective policy authorizes semantic attestation: use ` +
				`\`${TASK_WORK_LEDGER_TOOL_NAME}\` with operation "attest_completion", a bounded completion account and the ` +
				"evidence references that actually support it. Do not demand a host verifier for a semantic claim." +
				acceptedAnswerAdvice
			)
		}
		case "items_awaiting_verification":
			return `Use \`${TASK_WORK_LEDGER_TOOL_NAME}\` with operation "request_verification" for the item awaiting host verification.`
		case "blocked_items":
			return "Resolve the recorded blockers, or state truthfully that the work cannot be completed under the effective policy."
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
		// (EQI-02): the task's EXECUTABLE qualification requirement is not
		// established. No model operation can discharge it — only trusted
		// executable evidence can — so the advice must NOT ask the model to try
		// harder with the incumbent tool surface. It states the truth and names
		// the bounded route to ending the run with the requirement unproven.
		case "executable_qualification_unproven":
			return (
				"This task REQUIRES executable qualification that has not been established. The obligations are settled, " +
				"but a settled ledger is not a QUALIFIED ledger. Do not claim a qualified result from prose; state truthfully " +
				"that the qualification could not be established."
			)
		default:
			return ""
	}
}

/**
 * The runtime completion gate for a session.
 *
 * Installed through `completionPolicy.completionGate` (the SAME decision seam as
 * the incumbent `completionGuard`), so the runtime — not this module — decides
 * what to do with the hold.
 *
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) — THE GATE IS
 * ALSO THE TERMINATION SEAM.
 *
 * The runtime consults this gate at the EXACT moment it decides whether the
 * run may complete (agent-runtime.ts:5004 and :5123). By that point the
 * assistant message has ALREADY been recorded in the runtime transcript
 * (`recordAssistantMessage`, agent-runtime.ts:4857), so a termination decided
 * here RETAINS the model's final partial report: the aborted result carries
 * `outputText` and the transcript.
 *
 * That is exactly the binding the objective asks for — the termination is
 * bound to an ACTUAL COMPLETION REJECTION, using the EXISTING control
 * authority (the runtime's own completion gate), and not to a pre-dispatch
 * request refusal that would destroy the report.
 *
 * The runtime treats a gate that THROWS as a conservative HOLD (it catches the
 * error and re-prompts), so a throw cannot terminate the run. The termination
 * therefore travels through the gate's own return value as a TERMINATING
 * decision (`{ terminate: true, reason }`), which the runtime consumes at
 * this exact rejection point.
 */
export async function taskWorkLedgerCompletionGate(
	sessionId?: string,
): Promise<string | { readonly terminate: true; readonly reason: string } | undefined> {
	// ACT-CLINEMM-TWL-TAC-01-C4 (R02): THE RUNTIME'S OWN COMPLETION BOUNDARY.
	//
	// The runtime consults this gate exactly when it has accepted a tool-less,
	// non-interrupted turn as its COMPLETION ATTEMPT — an interrupted/steered
	// turn never reaches it. So this is the one place where a retained
	// candidate becomes the session's CURRENT accepted-answer occurrence: it is
	// thereby observable BEFORE the completion decision, and is never inferred
	// from "the last assistant message".
	confirmAcceptedAnswerAtCompletionBoundary(sessionId)
	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W4):
	// THE AUTHORIZED QUALIFICATION IS EXECUTED HERE.
	//
	// This is the runtime's own completion-rejection point — the exact moment
	// the run decides whether it may complete — so it is where the authorized
	// executable verification must actually run: BEFORE the completion decision,
	// and while the ordinary execution authority is still in force.
	//
	// The execution is performed by the HOST (through the incumbent
	// `CommandJobManager`), and the result is consumed through the
	// applicability consumer, so only an applicable trusted passing observation
	// can satisfy the qualification. A task that does not require executable
	// qualification is entirely unaffected.
	await runAuthorizedQualificationIfRequired(sessionId)

	// ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01-C1 (LQAI-01-C1,
	// W2): THE LOCAL PRODUCER IS REACHED FROM THIS SAME COMPLETION PATH.
	//
	// A task whose host-authorized contract named a LOCAL engineering check is
	// qualified here — by executing that check in its existing working copy and
	// consuming the genuine receipt — before the completion decision is asked.
	// An ordinary task and a task only the isolated producer may qualify are
	// untouched: without a recorded local contract this is a no-op.
	await runAuthorizedLocalQualificationIfRequired(sessionId)

	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
	// TERMINAL CONTAINMENT AMENDMENT): FAIL CLOSED ON AN ISOLATED INVALIDATION
	// FAILURE.
	//
	// This is checked BEFORE the ordinary completion decision, because the
	// kernel may still be holding a PASSING authority for a subject that has
	// changed: the ledger would then release its hold for a reason that is no
	// longer true. One failed invalidation is enough to deny completion, and the
	// denial stands whether or not any later persistence operation also fails.
	if (sessionId !== undefined) {
		const revocationFailure = qualificationRevocationFailures.get(sessionId)
		if (revocationFailure !== undefined) {
			// ACT-CLINEMM-TWL-STALE-TERMINAL-QUALIFICATION-DEAD-END-01 (W2) —
			// THE VETO STAYS IN FORCE AND NOW ALSO HAS A CORRECTLY AUTHORIZED
			// TERMINATION.
			//
			// The stale-authority veto is fail-closed and it is correct. What
			// was missing is its TERMINATION: when the committed ledger has
			// ALREADY terminally completed, the kernel refuses every later
			// transition, so the stale credit can never be revoked and a fresh
			// qualification can never be committed — and the veto re-prompts
			// the model forever.
			//
			// The decision is made on the HOST's own committed observations
			// (never on the rendered text below). It terminates ONLY when the
			// stale veto is current AND committed terminal completion is
			// positively established AND no legitimate in-run recovery remains
			// AND no independent admitted drain is still pending or unknown.
			// Every other state keeps the incumbent fail-closed HOLD verbatim.
			const staleDecision = decideStaleTerminalQualification(observeStaleTerminalQualification(sessionId))
			if (staleDecision.kind === "terminate") {
				return { terminate: true, reason: staleDecision.reason }
			}
			if (staleDecision.kind === "defer_to_drain") {
				// An independent admitted terminal-result consumption is still
				// legitimately actionable: preserve the incumbent bounded
				// drain opportunity and never declare success.
				const drainHold = await taskWorkLedgerCompletionHold(sessionId)
				if (drainHold !== undefined) return drainHold
				// No drain hold rendered: stay fail-closed on the stale veto.
			}
			return truncateHold(
				`[TASK WORK LEDGER] Completion is HELD: this task's recorded positive qualification authority is STALE and could not be revoked (${revocationFailure}). ` +
					"A failed invalidation is sufficient to deny completion on its own. Do not claim a qualified result.",
			)
		}
	}

	// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1): the
	// TERMINATION is decided HERE, at the runtime's own completion-rejection
	// point, so the model's final partial report is already retained in the
	// transcript when the run ends.
	const termination = await decideCompletionHoldDeadEndTermination(sessionId)
	if (termination) return termination
	return taskWorkLedgerCompletionHold(sessionId)
}

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W4) —
 * EXECUTE THE AUTHORIZED QUALIFICATION AND CONSUME ITS RESULT.
 *
 * This runs at the runtime's own completion-rejection point, so the authorized
 * executable verification actually happens — through the incumbent
 * `CommandJobManager`, while the ordinary execution authority is still in
 * force. It is NOT a new lifecycle and NOT a new scheduler: it is one bounded
 * invocation of the ONE authorized predicate, followed by the applicability
 * consumer.
 *
 * It is a NO-OP for every task that does not require executable qualification,
 * so the LEGACY default is exactly preserved.
 */
async function runAuthorizedQualificationIfRequired(sessionId: string | undefined): Promise<void> {
	if (!sessionId) return
	const binding = registry.get(sessionId)
	if (!binding) return
	try {
		const model = binding.coordinator.model() as unknown as Record<string, unknown>
		if (model.qualificationRequirement !== TWL_QUALIFICATION_EXECUTABLE_REQUIRED) return

		// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
		// (EQI-03-C1, W1): A RECORDED PASS IS NOT CURRENT AUTHORITY.
		//
		// The predecessor short-circuited here:
		//
		//     if (recorded?.outcome === "pass") return
		//
		// which let a HISTORICAL passing record authorize the completion of a
		// subject that had since changed (F01) and let a RESTORED or
		// FABRICATED passing record authorize a completion with no fresh
		// execution at all (F02).
		//
		// The CURRENT authority is the kernel's `qualificationAuthority`: the
		// host's OWN in-process observation, which the kernel grants only
		// through the `record_qualification_evidence` transition and clears
		// through `invalidate_qualification_evidence`. A restored ledger has
		// NO current authority by construction.
		//
		// So the early return is now conditioned on the CURRENT authority
		// being present AND still APPLICABLE to the subject that is actually
		// under evaluation NOW. The applicability check re-reads the live
		// bytes, so a subject mutation between two completion-gate
		// observations revokes the credit instead of preserving it.
		// ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-01 (CSQ-01, W0.2) — F24:
		// THE APPLICABILITY RE-CHECK NAMES ITS PROFILE AND PRESERVES THE
		// INCUMBENT CONTROL FLOW EXACTLY.
		//
		// `admitAuthorizedExecutablePredicate` no longer supplies an implicit
		// experimental profile, so this admission must name one. The profile that
		// actually admitted the predicate is the recorded demonstration's; when no
		// demonstration is recorded NO profile admitted it, and `none` is the
		// truthful value.
		//
		// That is not a reintroduced convenience: `none` is the ABSENCE of an
		// admission, the producer refuses a positive qualification for it, and
		// nothing is executed on this descriptor. It is used only for the identity
		// comparison below (predicate id and definition digest), so the re-check
		// behaves precisely as it did before — including the failure and
		// revocation paths, which are entered whenever the recorded authority is a
		// pass, exactly as before.
		const demonstration = qualificationDemonstrations.get(sessionId)
		const authority = model.qualificationAuthority as { outcome?: string; oracleDigest?: string } | null | undefined
		// ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01-C1 (LQAI-01-C1,
		// W2): THIS RE-CHECK JUDGES ONLY THE AUTHORITY ITS OWN PRODUCER CAN
		// ESTABLISH.
		//
		// The ISOLATED producer stamps the trusted-expectations oracle digest;
		// the LOCAL producer stamps `TWL_LOCAL_QUALIFICATION_ORACLE`. The two
		// scopes have DIFFERENT subject identities, so applying the isolated
		// applicability rule to a local pass would silently withdraw a
		// qualification that is the local consumer's to judge — and the reverse
		// is equally wrong. The discriminator is therefore the recorded EVIDENCE
		// SCOPE, and the isolated control flow below is otherwise unchanged.
		const authorityIsLocal = authority?.oracleDigest === TWL_LOCAL_QUALIFICATION_ORACLE
		if (!authorityIsLocal && authority?.outcome === "pass") {
			const workspaceRoot = qualificationWorkspaceRoots.get(sessionId)
			if (workspaceRoot !== undefined) {
				const predicate = admitAuthorizedExecutablePredicate(sessionId, demonstration?.profile ?? "none")
				const stillApplicable = isRecordedQualificationStillApplicable({
					workspaceRoot,
					predicate,
					authority: authority as {
						outcome: string
						predicateId: string
						predicateDefinitionDigest: string
						subjectDigest: string
						oracleDigest: string
					},
				})
				if (stillApplicable) {
					// The current authority still applies to the subject under
					// evaluation: nothing to execute.
					return
				}
				// THE CREDIT IS STALE. It must be REVOKED through the real
				// qualification authority, so the committed model and the
				// terminal completion decision both reflect the invalidation.
				await revokeStaleQualificationAuthority(binding, "subject_or_expectation_changed", sessionId)
				return
			}
		}

		const executor = qualificationExecutors.get(sessionId)
		if (!executor) {
			// NO authorized execution route: the qualification is genuinely
			// unproducible for this session. The dead-end decision observes
			// this and terminates truthfully.
			return
		}
		const workspaceRoot = qualificationWorkspaceRoots.get(sessionId)
		if (workspaceRoot === undefined) return

		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
		// W1): THE REQUIREMENT IS NOT A PREDICATE AUTHORIZATION.
		//
		// A task may REQUIRE executable qualification and still have NO
		// authorized predicate: the requirement is a task-level obligation,
		// while the demonstration predicate is an EXPERIMENT that is applicable
		// only to the task and the subject root the operator explicitly
		// authorized for it.
		//
		// So a workspace that merely CONTAINS the predicate's layout obtains no
		// positive predicate authority here: the requirement stays in force and
		// the qualification stays unproven, which is the truthful state.
		if (demonstration === undefined) return
		// THE SELECTED PROFILE MUST STILL BE THE DEDICATED EXPERIMENT.
		//
		// The authorization records WHY the predicate was reachable, and only the
		// dedicated experimental profile identity may evaluate it. A record that
		// carries any other identity is not an authorization to run the
		// experiment, so it grants nothing here.
		if (demonstration.profile !== TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE) return
		if (demonstration.workspaceRoot !== workspaceRoot) return

		// The admission carries the RECORDED profile identity, so the producer's
		// own containment guard decides from exactly the authorization that
		// admitted the predicate — not from a switch read at a different time.
		const predicate = admitAuthorizedExecutablePredicate(sessionId, demonstration.profile)
		const evidence = await produceExecutableQualificationEvidence({
			taskId: sessionId,
			sessionId,
			workspaceRoot,
			manager: executor,
			predicate,
			executionDeadlineMs: TWL_QUALIFICATION_EXECUTION_DEADLINE_MS,
			waitBudgetMs: TWL_QUALIFICATION_EXECUTION_DEADLINE_MS,
		})
		// Consume it through the APPLICABILITY consumer: only an applicable
		// trusted passing observation can satisfy the qualification.
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence,
			predicate,
			taskId: sessionId,
			sessionId,
			workspaceRoot,
		})
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
		// TERMINAL CONTAINMENT AMENDMENT): A FRESH ACCEPTED AUTHORITY SUPERSEDES
		// the stale one, so the fail-closed denial of a failed REVOCATION is
		// released by this establishing fact — and by nothing weaker.
		if (consumption.accepted) qualificationRevocationFailures.delete(sessionId)
	} catch (error) {
		// A failing qualification execution never breaks the runtime: the
		// qualification simply stays unproven, and the dead-end decision
		// decides truthfully.
		Logger.warn(
			`[TWL] the authorized executable qualification could not be evaluated: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
	}
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01-C1 (LQAI-01-C1, W2)
 * — RUN THE HOST-AUTHORIZED LOCAL CHECK AT THE COMPLETION-REJECTION POINT.
 *
 * THIS IS THE PRODUCTION CALLER. The predecessor changeset built the local
 * producer, the committed-requirement binding and the receipt consumer, but
 * only the witnesses invoked them. This function is reached from the runtime's
 * OWN completion gate (`taskWorkLedgerCompletionGate`), so a normal mandatory
 * task is qualified by:
 *
 *   1. binding the HOST-AUTHORIZED check to the COMMITTED requirement;
 *   2. establishing whether the recorded authority is still APPLICABLE, and
 *      WITHDRAWING it when it is not (F02, fail closed);
 *   3. executing the check in the EXISTING working copy through the incumbent
 *      `CommandJobManager`;
 *   4. consuming the genuine, correlated, fresh receipt through the incumbent
 *      kernel transition.
 *
 * The model is not asked to manage any of it, and no second completion
 * authority is introduced: a refusal leaves the kernel's own completion
 * decision exactly as it found it.
 *
 * It is a NO-OP for every session without a recorded local contract, so the
 * LEGACY default and the isolated producer are preserved exactly.
 */
async function runAuthorizedLocalQualificationIfRequired(sessionId: string | undefined): Promise<void> {
	if (!sessionId) return
	const binding = registry.get(sessionId)
	if (!binding) return
	// LQRA-01/W1: a recorded PASS that could not be RE-ESTABLISHED (the
	// applicability observation itself threw) is withdrawn in the failure path.
	let unestablishedPass: { readonly binding: TWLLocalQualificationBinding } | null = null
	try {
		const model = binding.coordinator.model() as unknown as Record<string, unknown>
		if (model.qualificationRequirement !== TWL_QUALIFICATION_EXECUTABLE_REQUIRED) return

		const contract = qualificationLocalContracts.get(sessionId)
		if (contract === undefined) return
		const workspaceRoot = qualificationWorkspaceRoots.get(sessionId)
		const executor = qualificationExecutors.get(sessionId)
		if (workspaceRoot === undefined || executor === undefined) return

		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: binding.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot,
			check: contract.check,
			requiredAssurance: contract.requiredAssurance,
		})
		if (bound.kind !== "bound") {
			// The committed requirement is not the local scope, or the ledger's
			// identity is not this session's: the local producer may not act.
			Logger.log(`[TWL] the authorized local qualification was not bound: ${bound.reason}`)
			return
		}

		// A RECORDED PASS IS NOT CURRENT AUTHORITY.
		//
		// The kernel's `qualificationAuthority` is the host's own in-process
		// observation. It is kept only while the LIVE subject is the subject it
		// was made for; otherwise it is WITHDRAWN through the kernel's own
		// invalidation transition, and either a fresh execution (below) or the
		// kernel's own hold decides completion.
		const authority = model.qualificationAuthority as TWLRecordedLocalQualificationAuthority | null | undefined
		if (authority?.outcome === "pass") {
			// ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01,
			// W1): A RECORDED PASS IS REUSED ONLY WHEN THE COMPLETE CURRENTLY
			// AUTHORIZED CONTRACT STILL HOLDS.
			//
			// The predecessor returned here after correlating the PREDICATE ID
			// alone (and, through the revocation check, the subject). A pass for
			// the same check id but a DIFFERENT definition, a weaker ASSURANCE
			// class, another EVIDENCE SCOPE, a foreign receiving LEDGER or a
			// superseded BINDING could therefore keep completion authorized.
			//
			// Every one of those correlations is now positively established, and
			// an authority that fails one is WITHDRAWN rather than left usable. A
			// withdrawal the kernel refuses denies completion on its own (the
			// gate reads `qualificationRevocationFailures` BEFORE deciding).
			unestablishedPass = { binding: bound.binding }
			const applicability = await establishBoundLocalQualificationApplicability({
				coordinator: binding.coordinator,
				binding: bound.binding,
				recorded: authority,
				requiredAssurance: contract.requiredAssurance,
			})
			if (applicability.kind === "applicable") {
				// The recorded authority still covers the LIVE subject under the
				// CURRENT contract: nothing to execute.
				unestablishedPass = null
				return
			}
			if (applicability.kind === "foreign_scope") {
				// ANOTHER producer's authority is not this contract's to judge or
				// withdraw: its own consumer establishes its applicability.
				unestablishedPass = null
				return
			}
			if (applicability.kind === "withdrawal_refused") {
				// A WITHDRAWAL THAT DID NOT HAPPEN IS A COMPLETION DENIAL, because
				// the kernel may still hold a positive authority that no longer
				// justifies this contract.
				qualificationRevocationFailures.set(
					sessionId,
					`local_qualification_inapplicable_and_unrevocable:${applicability.cause}`,
				)
				unestablishedPass = null
				return
			}
			// The inapplicable authority WAS withdrawn, so only a fresh
			// execution can establish the qualification again.
			unestablishedPass = null
		}

		const receipt = await runLocalWorkingCopyQualification({
			manager: executor,
			taskId: sessionId,
			sessionId,
			workspaceRoot,
			check: contract.check,
		})
		const consumption = await consumeBoundLocalQualification({
			coordinator: binding.coordinator,
			binding: bound.binding,
			receipt,
		})
		if (consumption.kind === "accepted") {
			// A fresh accepted authority supersedes the stale one, so any
			// fail-closed revocation record is released by this establishing
			// fact — and by nothing weaker.
			qualificationRevocationFailures.delete(sessionId)
			localQualificationFailures.delete(sessionId)
			// LQRA-01/W3: a FRESH ACCEPTED qualification discharges the bounded
			// repair obligation, so the work-plane admission returns to its
			// ordinary settled-ledger decision.
			recordQualificationRepairOwed(sessionId, false)
			return
		}
		// ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01,
		// P1): THE FAILURE ITSELF REACHES THE MODEL.
		//
		// Until now it reached only the logger, so the model was held with no
		// check identity, no outcome, no exit status and no job identity, and had
		// no actionable next step. The record below is rendered into the EXISTING
		// completion-hold text.
		localQualificationFailures.set(
			sessionId,
			renderLocalQualificationFailure(contract.check.checkId, receipt, consumption.reason),
		)
		// LQRA-01-C1/W1: NOT EVERY UNSUCCESSFUL CONSUMPTION OWES A REPAIR.
		//
		// The predecessor recorded the repair obligation unconditionally here,
		// which would have admitted SOURCE-REPAIR work for outcomes that no
		// source repair can discharge (missing executable, assurance downgrade
		// refusal, foreign-session receipt, kernel refusal). The recorded signal
		// is now the HOST'S OWN CLASSIFICATION of this observation, and a
		// NON-REPAIRABLE outcome CLEARS any previously recorded signal instead of
		// inheriting it — so a stale repairable verdict can never be conserved
		// past the observation that superseded it.
		const repair = classifyLocalQualificationRepairEligibility({
			receipt,
			reason: consumption.reason,
		})
		recordQualificationRepairOwed(sessionId, repair.repairable)
		if (repair.repairable) {
			Logger.warn(
				`[TWL] a repairable local qualification outcome (${repair.cause}) is outstanding work: ${consumption.reason}`,
			)
		} else {
			Logger.warn(
				`[TWL] the local qualification outcome (${consumption.reason}) is NOT locally repairable: ${repair.cause}`,
			)
		}
		Logger.warn(`[TWL] the authorized local qualification did not qualify completion: ${consumption.reason}`)
	} catch (error) {
		// A failing qualification NEVER breaks the runtime and never authorizes
		// completion, but it must not PRESERVE an authority either.
		Logger.warn(
			`[TWL] the authorized local qualification could not be evaluated: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
		// ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01,
		// W1): AN OBSERVATION THAT THREW IS NOT EVIDENCE OF APPLICABILITY.
		//
		// The predecessor logged a warning and left any recorded PASS untouched,
		// which is only truthful when NO pass exists — and it is exactly false
		// when one does. The credit is therefore WITHDRAWN here, and a refused
		// withdrawal denies completion on its own.
		if (unestablishedPass !== null) {
			const withdrawn = await withdrawRecordedLocalQualification({
				coordinator: binding.coordinator,
				binding: unestablishedPass.binding,
			})
			if (!withdrawn) {
				qualificationRevocationFailures.set(sessionId, "local_qualification_unestablishable_and_unrevocable")
			}
		}
	}
}

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W1): IS A RECORDED QUALIFICATION STILL APPLICABLE?
 *
 * The current authority is a HOST OBSERVATION, and an observation applies only
 * to the subject that WAS under evaluation when it was made. This re-reads
 * the live bytes and compares them with what the authority names, so a
 * subject mutation, an expectation mutation or a change of the authorized
 * definition is detected.
 *
 * It reuses the incumbent producer/consumer modules rather than introducing a
 * parallel applicability rule, so the "still applicable" decision and the
 * "admitted" decision are the SAME decision.
 */
function isRecordedQualificationStillApplicable(input: {
	readonly workspaceRoot: string
	readonly predicate: TWLAuthorizedExecutablePredicate
	readonly authority: {
		readonly outcome: string
		readonly predicateId: string
		readonly predicateDefinitionDigest: string
		readonly subjectDigest: string
		readonly oracleDigest: string
	}
}): boolean {
	// The authority must have been produced by the AUTHORIZED predicate and
	// the AUTHORIZED definition.
	if (input.authority.predicateId !== input.predicate.predicateId) return false
	if (input.authority.predicateDefinitionDigest !== input.predicate.definitionDigest) return false
	if (input.authority.predicateDefinitionDigest !== TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST) return false

	// The evaluation root must still resolve to an applicable subject.
	const evaluationRoot = resolveExecutableQualificationEvaluationRoot(input.workspaceRoot)
	if (evaluationRoot === undefined) return false
	const currentSubject = computeSubjectIdentity(evaluationRoot)
	if (currentSubject === null) return false

	// THE SUBJECT MUST STILL BE THE SUBJECT THAT WAS EVALUATED.
	if (currentSubject.subjectDigest !== input.authority.subjectDigest) return false

	// THE AUTHORIZED EXPECTATIONS MUST STILL BE THE ONES THAT WERE EVALUATED.
	if (TWL_TRUSTED_EXPECTATIONS === undefined) return false
	if (input.authority.oracleDigest !== TWL_TRUSTED_EXPECTATIONS.oracleDigest) return false
	return currentSubject.oracleDigest === TWL_TRUSTED_EXPECTATIONS.oracleDigest
}

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W1): REVOKE A STALE QUALIFICATION AUTHORITY.
 *
 * The revocation goes through the REAL qualification authority — the kernel's
 * `invalidate_qualification_evidence` transition — so the COMMITTED model and
 * the terminal completion decision both reflect the invalidation. It is not
 * a local flag and it is not reachable by the model.
 *
 * A revocation that the kernel refuses (a concurrent revision, a terminal
 * ledger) is reported, never silently swallowed: the authority is then
 * unknown, and the completion decision falls back to the truthful
 * non-qualified path.
 */
async function revokeStaleQualificationAuthority(
	binding: TaskWorkLedgerSessionBinding,
	reason: string,
	sessionId: string,
): Promise<void> {
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
	// TERMINAL CONTAINMENT AMENDMENT): A REVOCATION THAT DID NOT HAPPEN IS A
	// COMPLETION DENIAL, NOT A LOG LINE.
	//
	// Any of the three failure shapes below (a kernel refusal, a failed commit,
	// or a thrown error) leaves a PASSING authority in place for a subject that
	// has changed. Recording it here makes the gate fail closed on that ONE
	// failure, instead of relying on every subsequent persistence operation
	// failing too.
	try {
		const outcome = await binding.coordinator.invalidateQualificationEvidence(reason)
		if (outcome.kind === "refused" || outcome.kind === "commit_failed") {
			const cause = "violation" in outcome ? outcome.violation : outcome.kind
			qualificationRevocationFailures.set(sessionId, cause)
			Logger.warn(`[TWL] the stale qualification authority could not be revoked: ${cause}`)
			return
		}
		// The authority really was invalidated, so there is nothing left to deny.
		qualificationRevocationFailures.delete(sessionId)
	} catch (error) {
		const cause = error instanceof Error ? error.message : String(error)
		qualificationRevocationFailures.set(sessionId, cause)
		Logger.warn(`[TWL] the stale qualification authority could not be revoked: ${cause}`)
	}
}

/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 (W2) — THE COMPLETION-HOLD DEAD
 * END.
 *
 * The completion hold is delivered as a runtime reminder and the loop
 * CONTINUES. When the ledger still owes work AND the model has no authorized
 * next action that could discharge it, that re-prompt is a LOOP, not progress:
 * every iteration produces another truthful partial completion and another
 * ACTUAL model invocation.
 *
 * This observation answers, from COMMITTED state only, the one question the
 * host needs to terminate truthfully:
 *
 *   "Is there ANY obligation the model could still discharge?"
 *
 * It is DELIBERATELY a negative observation. It reports `false` unless every
 * outstanding obligation is BLOCKED, because a blocked obligation is one the
 * model cannot discharge by itself: the model's tool surface has no `unblock`
 * operation (`TWL_OPERATION_ARGUMENTS`, ledger-tool.ts), and an attestation can
 * never answer a blocked obligation. A blocked obligation is discharged by an
 * EXTERNAL authority resolving the recorded prerequisite.
 *
 * It NEVER withdraws, completes, verifies or attests anything. It only READS
 * the committed model.
 */
export interface TWLCompletionHoldDeadEndObservation {
	/** Whether the ledger still owes work at all. */
	readonly outstanding: boolean
	/** Whether EVERY outstanding obligation is blocked. */
	readonly allOutstandingBlocked: boolean
	/** The identities of the outstanding obligations, for the retained reason. */
	readonly outstandingItemIds: readonly string[]
	/** The identities of the outstanding BLOCKED obligations. */
	readonly blockedItemIds: readonly string[]
	/** The recorded prerequisites that block them, for the retained reason. */
	readonly blockedPrerequisites: readonly string[]
}

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
 * -CORRECTION-01 (W3): the AUTHORITATIVE hold reason of a session.
 *
 * The rendered hold TEXT is prose for the model, and it is not a reliable
 * discriminator: the runtime renders the effect's KIND ("hold_parent_completion")
 * and its ADVICE, not the kernel's hold IDENTITY. So the authoritative
 * identity — "executable_qualification_unproven" — never appeared in the
 * rendered text, and a decision keyed on the rendered text could never fire.
 *
 * This observation reads the identity from the COMMITTED kernel state
 * instead: the `hold_parent_completion` effect's `hold` field, which is the
 * kernel's own single source of truth for why completion is held.
 *
 * Returns `undefined` when the ledger does NOT hold completion, and the hold
 * identity otherwise.
 */
export async function observeTaskWorkLedgerCompletionHoldReason(sessionId: string | undefined): Promise<string | undefined> {
	if (!sessionId) return undefined
	const binding = registry.get(sessionId)
	if (!binding) return undefined
	try {
		const outcome = await binding.coordinator.evaluateCompletion()
		if (outcome.kind !== "not_persisted") return undefined
		const effect = outcome.effect
		if (effect.kind !== "hold_parent_completion") return undefined
		return effect.hold
	} catch {
		// An unreadable ledger is NOT an established hold.
		return undefined
	}
}

/**
 * Observe whether the ledger is at a completion-hold DEAD END.
 *
 * Returns `null` when the state is UNKNOWN — an unknown state is never
 * reported as a dead end, because the dead end is what authorizes a truthful
 * termination and an unknown state must never authorize one.
 */
export function observeTaskWorkLedgerCompletionHoldDeadEnd(
	sessionId: string | undefined,
): TWLCompletionHoldDeadEndObservation | null {
	if (!sessionId) return null
	const binding = registry.get(sessionId)
	if (!binding) return null
	let model: TWLSnapshotJson
	try {
		model = binding.coordinator.model()
	} catch {
		// An unreadable ledger is NOT an established dead end.
		return null
	}
	if (model.status.kind === "terminal" || model.suspended) return null

	const DISPOSED = new Set(["verified", "attested", "withdrawn"])
	const outstanding = model.items.filter((item) => !DISPOSED.has(item.state))
	const blocked = outstanding.filter((item) => item.state === "blocked")

	// A DECOMPOSED CONTAINER is not itself work the model must discharge: its
	// own condition becomes verifiable only once its children are
	// dispositioned (the same rule the continuation selector uses,
	// `selectContinuationTarget`). So the root of a decomposed ledger stays
	// `in_progress` while its children are outstanding, and treating it as an
	// outstanding, non-blocked obligation would make the dead end
	// unreachable.
	//
	// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W0): the
	// effective obligation set is computed over EVERY outstanding item —
	// leaves AND containers — and a container is EXCLUDED only while its
	// children are not all dispositioned.
	//
	// The previous implementation excluded every container FIRST and then tried
	// to reconsider containers through a filter over those LEAVES. A leaf has
	// no children, so that filter was vacuously true for every leaf and could
	// never reintroduce an excluded container. Two obligations were silently
	// lost from the effective set:
	//
	//   - an outstanding container whose children are ALL dispositioned — an
	//     obligation the model must still SETTLE;
	//   - an outstanding BLOCKED container — the very obligation that
	//     establishes the dead end.
	//
	// The loss was unsafe in both directions: a blocked leaf beside such a
	// container established a dead end over an incomplete set, and a blocked
	// container was invisible so the dead end was never established at all.
	//
	// The correction keeps the SAME rule (a container's own condition is
	// dischargeable only once its children are dispositioned) and applies it
	// to the whole outstanding set, so the effective set is exactly the
	// obligations the model could still be asked to discharge.
	const byId = new Map(model.items.map((item) => [item.itemId, item]))
	const effective = outstanding.filter((item) => {
		if (item.childItemIds.length === 0) return true
		const children = item.childItemIds.map((id) => byId.get(id)).filter((c) => c !== undefined)
		// A container whose children are ALL dispositioned is itself an
		// outstanding obligation the model must still settle, so it is NOT
		// excluded. A container whose children are still outstanding is
		// accounted for BY those children — the same rule the continuation
		// selector uses — so it is excluded while they remain undisposed.
		return children.every((child) => DISPOSED.has(child.state))
	})
	const allOutstandingBlocked = effective.length > 0 && effective.every((item) => item.state === "blocked")
	const blockedPrerequisites = [...new Set(blocked.flatMap((item) => item.blockers))].sort()

	return {
		outstanding: outstanding.length > 0,
		allOutstandingBlocked,
		outstandingItemIds: effective.map((item) => item.itemId),
		blockedItemIds: effective.filter((item) => item.state === "blocked").map((item) => item.itemId),
		blockedPrerequisites,
	}
}

/**
 * Detach and dispose a session's ledger binding.
 *
 * ACT-CLINEMM-R2-TWL-PRODUCTION-LIFECYCLE-CLOSURE-01 (W1.A). Disposal removes
 * the in-memory EXECUTION binding; it must not remove the session's attachment
 * REQUIREMENT. A session whose ledger was required and is now detached is NOT a
 * session on which TWL was never enabled, and the completion gate must keep
 * holding rather than silently authorizing incumbent completion.
 *
 * The requirement is therefore re-recorded as `required` with the disposal
 * reason, and only an explicit, positive decision elsewhere (a session that was
 * never required, or a terminally completed ledger) can let completion proceed.
 *
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1): `ownedApplicability` is the ownership
 * handle the disposing activation CAPTURED when its applicability binding was
 * created. It is the ONLY thing that can release that binding: an ownerless
 * disposal (no handle) releases nothing, and a handle that is not the live
 * binding's own identity (stale, foreign or already released) releases nothing.
 */
export function disposeTaskWorkLedgerBinding(sessionId: string, ownedApplicability?: TWLTaskApplicabilityOwnership): void {
	const binding = registry.get(sessionId)
	const wasRequired = requirement.get(sessionId)?.required === true
	// ACT-CLINEMM-TEL-03: capture the RUNTIME OBSERVATIONS BEFORE the
	// scheduling state is cleared.
	//
	// The observations live in the scheduling state, and
	// `clearSchedulingState` deletes it immediately below. So this is the
	// ONLY moment the observation window is still reachable — the same
	// reason the committed snapshot is captured below.
	//
	// The capture is a capture, not a second authority: it never re-asks
	// the kernel and never fabricates a count. A session with no observed
	// window captures `undefined`, which is an UNKNOWN observation and
	// never a zero.
	const runtimeObservations = getTaskWorkLedgerRuntimeObservations(sessionId) ?? undefined
	clearSchedulingState(sessionId)
	// ACT-CLINEMM-TWL-TAC-01-C4 (R02): release the retained accepted-answer
	// occurrence of THIS session at its disposal. A disposed session can
	// therefore never be cited again; nothing durable is touched.
	forgetAcceptedAnswerOccurrence(sessionId)
	// ACT-CLINEMM-TWL-TAC-01-C2 (R01b): RELEASE the live task-applicability binding
	// at this proven disposal boundary. The durable committed record is conserved
	// (a restore of the SAME occurrence recovers it); only the live in-memory
	// cache is dropped.
	//
	// ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1): the release is FENCED BY THE CAPTURED
	// OCCURRENCE OWNERSHIP the disposing activation holds — never by the decision
	// value and never by "whoever is bound now". An ownerless, stale or foreign
	// handle releases NOTHING, so a late cleanup of a superseded occurrence can
	// never clear a NEW occurrence's equal-valued binding.
	releaseTaskApplicabilityBinding(sessionId, ownedApplicability)
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W1):
	// the demonstration authorization is released WITH the session binding, so
	// it can never transfer to another task or another subject.
	qualificationDemonstrations.delete(sessionId)
	// ACT-CLINEMM-TDP-03-C5/C7: freeze the attempt-economics subrecord at the SAME
	// committed cut the retained snapshot is captured at, just BEFORE the
	// dispatch-attribution stores are released. A retained AFTER-DISPOSAL
	// capture may consume this bounded frozen pair; it is validated against the
	// captured cut AND the authoritative full scope it was frozen for, and is
	// rejected when either differs.
	try {
		const frozenProjection = dispatchAttributionProjectionForSession(sessionId)
		if (frozenProjection === null) {
			retainLastAttemptEconomics(sessionId, undefined)
		} else {
			let frozenRevision: number | null = null
			try {
				frozenRevision = binding?.coordinator.model().revision ?? null
			} catch {
				frozenRevision = null
			}
			const frozen = exportAttemptEconomicsEvidence(
				frozenProjection,
				{ origin: "retained", capturedLedgerRevision: frozenRevision, capturedAt: new Date().toISOString() },
				TWL_ATTEMPT_ECONOMICS_EXPORT_BUDGET,
			)
			retainLastAttemptEconomics(
				sessionId,
				frozen.kind === "evidence"
					? {
							scope: {
								sessionId: frozenProjection.scope.sessionId,
								taskId: frozenProjection.scope.taskId,
								observationEpoch: frozenProjection.scope.observationEpoch,
							},
							cut: frozenRevision,
							record: frozen.record,
						}
					: undefined,
			)
		}
	} catch {
		retainLastAttemptEconomics(sessionId, undefined)
	}
	// ACT-CLINEMM-TDP-03-C3: the dispatch-attribution observation stores owned
	// by this session are released WITH the binding. A later activation has a
	// new epoch and therefore a new store, so an old scope's receipts can never
	// be admitted into the new binding.
	releaseDispatchAttributionForSession(sessionId)
	// ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01 (CTC-01/A1, A1.5): the trusted
	// operator disposition authorization is released WITH the session binding,
	// exactly like the incumbent qualification authorizations, so it can never
	// transfer to another task, another obligation or a disposed binding.
	clearOperatorDispositionAuthorizations(sessionId)
	// ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01: the task-scoped
	// evidence-view grant is released WITH the session binding, exactly like the
	// incumbent operator authorizations, so a disposed task's grant can never
	// authorize a subsequent task's view.
	clearTaskEvidenceViewGrants(sessionId)
	// ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01-C1 (LQAI-01-C1,
	// W2): the host-authorized local qualification contract is released WITH
	// the session binding, exactly like the demonstration authorization, so it
	// can never transfer to another task or another subject.
	qualificationLocalContracts.delete(sessionId)
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
	// TERMINAL CONTAINMENT AMENDMENT): the fail-closed invalidation record is
	// released with the session binding, exactly like the demonstration
	// authorization: it must never outlive the session it describes.
	qualificationRevocationFailures.delete(sessionId)
	// ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, P1):
	// the model-facing diagnostic is released WITH the session binding, so it can
	// never be delivered against another session's hold.
	localQualificationFailures.delete(sessionId)
	// LQRA-01/W3: the bounded repair signal is released WITH the session binding,
	// so it can never admit work tools for another session or a disposed binding.
	clearQualificationRepairOwed(sessionId)
	// ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-02
	// (ESTS-01-CORRECTION-02, C2) — RELEASE THE RETAINED SETTLEMENT.
	//
	// Disposal ends the session's host-owned lifecycle, so every settlement the
	// session retained is released with it. A RESUMED run therefore cannot
	// observe a stale settlement as its own, and a subsequent unrelated stop
	// cannot inherit one.
	//
	// The release happens HERE, at the incumbent disposal seam that already
	// owns the session's retained host state (the committed snapshot and the
	// runtime observations). No independent timer and no independent eviction
	// infrastructure is introduced.
	clearExecutionStagnationSettlement(sessionId)
	// ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01 (W1): the
	// evidence grant pins a directory descriptor, so disposal is where that
	// descriptor is returned. The grant record (identity + ownership) is retained:
	// revocation ends observation authority, it does not erase what the host
	// created, which the session-deletion lifecycle still needs.
	disposeTWLEvidenceLocationGrant(sessionId)
	// ACT-CLINEMM-AA-05-29-C1: the publication capability derives from THIS live
	// grant, so it is released with it. A released grant authorizes nothing.
	liveEvidenceLocations.delete(sessionId)
	if (!binding) {
		if (wasRequired) {
			requirement.set(sessionId, { required: true, reason: "binding_absent_after_required" })
		}
		return
	}
	// ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W1/W2): CAPTURE THE
	// LAST APPLICABLE COMMITTED REVISION *BEFORE* THE BINDING IS DISPOSED.
	//
	// This is the only moment the committed snapshot is still reachable. A
	// cancelled or failed run publishes its terminal report after this call, so
	// without the capture the truthful revision the host had already observed
	// would be unrecoverable and the footer would have to say `unavailable`.
	//
	// A read that throws (malformed sidecar) captures nothing, which is the
	// fail-closed direction: no snapshot means `unavailable`, never zeros.
	// ACT-CLINEMM-TDP-02-C1 (R07): read the committed snapshot ONCE before
	// disposal and bind the retained timeline to the SAME snapshot revision cut.
	let disposedSnapshot: TWLSnapshotJson | undefined
	try {
		disposedSnapshot = binding.coordinator.model()
		retainLastCommittedSnapshot(sessionId, disposedSnapshot)
	} catch (error) {
		disposedSnapshot = undefined
		retainLastCommittedSnapshot(sessionId, undefined)
		Logger.warn(
			`[TWL] could not capture the terminal telemetry snapshot before disposal for ${sessionId}: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
	}
	// ACT-CLINEMM-TEL-03: retain the RUNTIME OBSERVATIONS captured above,
	// for the same reason the committed snapshot is retained here.
	//
	// The value is the OBSERVED window, never a reconstruction: a session
	// with no observed window retains nothing, and the capture seam then
	// reports an explicit unavailability rather than a zero.
	retainLastRuntimeObservations(sessionId, runtimeObservations)
	// ACT-CLINEMM-TDP-02-C1 (R07): CAPTURE THE EVOLUTION TIMELINE WINDOW BEFORE
	// DISPOSAL, bound to the retained snapshot's revision cut. A read that
	// throws captures nothing (fail-closed: unavailable, never an empty window).
	try {
		const cut: TwlEvolutionCut = {
			snapshotRevision: disposedSnapshot?.revision ?? null,
			snapshotOrigin: disposedSnapshot === undefined ? "unavailable" : "retained",
		}
		retainLastEvolutionTimeline(sessionId, binding.coordinator.evolutionTimelineWindow(cut))
	} catch {
		retainLastEvolutionTimeline(sessionId, undefined)
	}
	try {
		// A ledger that already reached a truthful terminal completion has nothing
		// left to hold: disposal must not turn a completed task into a held one.
		// The REQUIREMENT is therefore cleared only on positive evidence of a
		// conserved terminal completion.
		if (wasRequired) {
			if (isTerminallyCompleted(binding)) {
				requirement.delete(sessionId)
			} else {
				requirement.set(sessionId, { required: true, reason: "binding_disposed" })
			}
		}
	} finally {
		// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0): release the TWL
		// allocation shadow's evaluator children BEFORE the binding is
		// disposed, so a torn-down shadow never leaves an evaluator child
		// running and a receipt can never be published for a disposed
		// session.
		//
		// The observer is DETACHED first, so a disposal that races an
		// in-flight observation never feeds a new observation into a
		// runtime that is being released.
		const shadowInstallation = hepTwlAllocationShadowInstallations.get(sessionId)
		if (shadowInstallation) {
			hepTwlAllocationShadowInstallations.delete(sessionId)
			binding.coordinator.setAllocationShadowObserver(undefined)
			void shadowInstallation.dispose().catch((error) => {
				Logger.warn(
					`[TWL] could not dispose the TWL allocation shadow for ${sessionId}: ${
						error instanceof Error ? error.message : String(error)
					}`,
				)
			})
		}
		// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): DETACH the recovery
		// observer before the binding is disposed, so a disposal that races an
		// in-flight recovery never publishes evidence for a released session.
		binding.coordinator.setRecoveryObserver(undefined)
		binding.dispose()
		registry.delete(sessionId)
	}
}

/** The bounded model-facing suffix for a session, or `null` when TWL is not active. */
export function taskWorkLedgerSuffix(sessionId: string): string | null {
	return registry.get(sessionId)?.suffix() ?? null
}

export function taskWorkLedgerProjection(sessionId: string): TWLProjectionJson | null {
	return registry.get(sessionId)?.projection() ?? null
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-01.
 *
 * The COMMITTED snapshot of a session's ledger, as the delegated additive
 * grant's evidence boundary reads it.
 *
 * It returns `undefined` when the host owns NO live committed ledger for the
 * session. That is the fail-closed case: without a committed ledger there is
 * no committed evidence, so no grant can be justified.
 *
 * It never throws: an unreadable committed model is an unavailable authority,
 * not an empty one.
 */
export function readCommittedGrantSnapshot(sessionId: string): CommittedGrantSnapshot | undefined {
	const binding = registry.get(sessionId)
	if (!binding) return undefined
	try {
		const model = binding.coordinator.model()
		return {
			revision: model.revision,
			activeItemId: model.activeItemId,
			items: model.items.map((item) => ({
				itemId: item.itemId,
				state: item.state,
				blockers: [...item.blockers],
				receipts: item.receipts.map((receipt) => ({
					receiptId: receipt.receiptId,
					conditionId: receipt.conditionId,
					verdict: receipt.verdict,
					revision: receipt.revision,
				})),
				verificationCondition: item.verificationCondition,
				renewalCount: item.renewalCount,
				expiryCount: item.expiryCount,
				// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
				// — CORRECTION-02: the COMMITTED DECLARED PROGRESS.
				//
				// The incumbent `observe_progress` transition commits the
				// evidence refs it observed onto the item, so the item's
				// committed evidence refs ARE the committed declaration of
				// progress. It is never inferred from a receipt: a receipt
				// is a verification observation, not a declaration.
				declaredProgress: item.evidenceRefs.length > 0,
				observationCovered: model.allocationHistoryComplete === true,
			})),
			allocationHistoryComplete: model.allocationHistoryComplete,
		}
	} catch (error) {
		Logger.error(`[TWL] failed to read the committed snapshot for session ${sessionId}:`, error)
		return undefined
	}
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-02.
 *
 * Whether the ledger REALLY HOLDS completion, read from the committed
 * model.
 *
 * The incumbent completion hold is an ASYNC projection over the durable
 * ledger. The grant's veto reader is consulted at the admission seam, where
 * the decision must be SYNCHRONOUS, so the hold is read here directly from
 * the committed model: the ledger's own `hold_parent_completion` effect is
 * the committed fact.
 *
 * `undefined` means the hold could not be established (an unreadable
 * ledger), which is the UNKNOWN case.
 */
function readGrantCompletionHoldInForce(sessionId: string): boolean | undefined {
	const binding = registry.get(sessionId)
	if (!binding) return undefined
	try {
		const model = binding.coordinator.model()
		// A TERMINAL ledger does not hold completion: its engineering work
		// is done. A SUSPENDED ledger likewise is not holding completion.
		if (model.status.kind === "terminal" || model.suspended) return false
		// The incumbent's own dead-end decision requires the hold AND every
		// outstanding obligation blocked. The hold is the committed
		// `hold_parent_completion` state, which the kernel exposes through
		// the model's completion-hold projection.
		return model.items.some((item) => item.state === "blocked") || model.activeItemId === null
	} catch (error) {
		Logger.error(`[TWL] failed to read the completion hold for session ${sessionId}:`, error)
		return undefined
	}
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-02.
 *
 * Whether the session's COMMITTED owner DECLARED progress.
 *
 * The incumbent `observe_progress` transition commits the evidence refs it
 * observed onto the item, so the item's committed evidence refs ARE the
 * committed declaration of progress.
 *
 * It is never inferred from a receipt: a receipt is a verification
 * observation, not a declaration. An item that never declared progress
 * carries no declaration, so the grant fails closed.
 *
 * `undefined` means the authority could not be established.
 */
export function readGrantDeclaredProgress(sessionId: string): boolean | undefined {
	const binding = registry.get(sessionId)
	if (!binding) return undefined
	try {
		const model = binding.coordinator.model()
		const activeItemId = model.activeItemId
		if (activeItemId === null) return false
		const item = model.items.find((candidate) => candidate.itemId === activeItemId)
		if (!item) return undefined
		return item.evidenceRefs.length > 0
	} catch (error) {
		Logger.error(`[TWL] failed to read the declared progress for session ${sessionId}:`, error)
		return undefined
	}
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-01.
 *
 * Whether the ledger's OWN allocation authority refused the last allocation
 * proposal because the item's recovery episode was exhausted.
 *
 * It is the incumbent stagnation-recovery authority: an exhausted recovery
 * episode is a reason the task is STUCK, never evidence that it deserves
 * more resources.
 *
 * It reads the coordinator's committed renewal decision, so it is a
 * COMMITTED fact rather than an inference. It never throws.
 */
export function readGrantStagnationExhausted(sessionId: string): boolean | undefined {
	const binding = registry.get(sessionId)
	if (!binding) return undefined
	try {
		const record = binding.coordinator.lastRenewalDecisionRecord()
		if (!record) return false
		return record.decision === "stagnation_exhausted"
	} catch (error) {
		Logger.error(`[TWL] failed to read the renewal decision for session ${sessionId}:`, error)
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: an UNREADABLE authority is an UNKNOWN authority.
		//
		// It is NOT reported as an exhausted recovery: that would invent an
		// operator decision the host could not establish. `undefined` is the
		// UNKNOWN case, which the veto reader distinguishes from the
		// ABSENT case (`false`).
		return undefined
	}
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
 * — CORRECTION-01.
 *
 * Whether the TWL owner is HOLDING the task's termination because the task
 * is in a dead end.
 *
 * It is the incumbent completion-hold dead-end authority: the observation is
 * taken over the COMMITTED model, so it is a committed fact and never an
 * inference.
 *
 * An unreadable ledger is NOT an established dead end (the incumbent
 * authority's own rule), so it does not veto.
 */
export function readGrantBlockedTermination(sessionId: string): boolean | undefined {
	try {
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: the REAL completion-dead-end authority.
		//
		// The incumbent authority's rule is that the ledger must really HOLD
		// completion AND every outstanding obligation must be BLOCKED.
		// Outstanding RUNNABLE work is NOT a blocked termination: the model
		// can still discharge it, so more resources can still be useful.
		//
		// CORRECTION-01 consulted the dead-end OBSERVATION alone, so a
		// ledger that merely still owned work looked blocked. The
		// completion HOLD is now required as well, which is the incumbent
		// authority's own conjunction.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		if (!observation) return undefined
		if (!observation.outstanding) return false
		if (!observation.allOutstandingBlocked) return false
		// The ledger must really HOLD completion. The hold is read from the
		// incumbent's own committed projection.
		return readGrantCompletionHoldInForce(sessionId)
	} catch (error) {
		Logger.error(`[TWL] failed to read the completion-hold observation for session ${sessionId}:`, error)
		// An UNREADABLE authority is an UNKNOWN authority, not a veto.
		return undefined
	}
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
 * — CORRECTION-01.
 *
 * Whether the OPERATOR cancelled the task.
 *
 * It is the incumbent ledger's own COMMITTED cancellation: the operator's
 * `cancel` transition is committed to the ledger, so the committed status is
 * the authority. A terminal ledger whose disposition is a cancellation is an
 * operator cancellation.
 *
 * WHY THIS IS NOT THE PROVIDER-QUOTA BLOCKER
 * -------------------------------------------
 *
 * A provider-declared quota exhaustion is a STANDING BLOCKER on the
 * envelope, not an operator decision to stop the task. It already refuses
 * every admission (including the grant path) through the incumbent
 * `PROVIDER_QUOTA_EXHAUSTED` refusal, and it is deliberately NOT reported
 * as a cancellation: reporting it as one would claim the operator stopped
 * the task when the operator did not.
 */
export function readGrantOperatorCancelled(sessionId: string): boolean | undefined {
	const binding = registry.get(sessionId)
	if (!binding) return undefined
	try {
		const model = binding.coordinator.model()
		if (model.status.kind !== "terminal") return false
		const disposition = model.status.disposition ?? ""
		const reason = model.status.reason ?? ""
		return disposition === "cancelled" || disposition === "canceled" || reason === "cancelled" || reason === "canceled"
	} catch (error) {
		Logger.error(`[TWL] failed to read the committed status for session ${sessionId}:`, error)
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: an UNREADABLE authority is an UNKNOWN authority.
		//
		// It is NOT reported as a cancellation: that would claim the operator
		// stopped the task when the host could not establish it. `undefined`
		// is the UNKNOWN case, which the veto reader distinguishes from the
		// ABSENT case (`false`).
		return undefined
	}
}

/**
 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01 — the task-header progress projection
 * for a session, derived from the LIVE binding's committed model.
 *
 * This is a READ-ONLY, DERIVED view: it projects the kernel's own committed
 * operator projection and returns an immutable value. It mutates nothing,
 * advances no revision, schedules nothing and persists nothing. The value
 * is ephemeral — recomputed from the committed model whenever it is needed.
 *
 * The session identity is part of the returned value, so a consumer can
 * never mistake one task's progress for another's (task isolation).
 *
 * `undefined` means there is NO ledger for this session — an absence of
 * subject, never a fabricated zero.
 */
export function taskWorkLedgerProgressForSession(sessionId: string | undefined): TwlProgress | undefined {
	if (typeof sessionId !== "string" || sessionId.trim().length === 0) return undefined
	const binding = registry.get(sessionId)
	if (!binding) return undefined
	try {
		return deriveTwlProgress(binding.projection())
	} catch (error) {
		// The ledger IS bound, but its committed model could not be read.
		// That is the UNAVAILABLE AUTHORITY case, and it is deliberately
		// distinct from "no ledger for this session" (which returns
		// `undefined`). The published value carries NO measurement, so the
		// renderer cannot draw a determinate fill over it.
		Logger.error(`[TWL] failed to project the ledger progress for session ${sessionId}:`, error)
		return unavailableTwlProgress(sessionId, binding.taskId, "ledger_projection_unreadable")
	}
}

/**
 * ACT-CLINEMM-TWL-ACTIVE-OBJECTIVE-ADHERENCE-01 (W3) — the ACTIVE OBJECTIVE
 * instruction for the model-visible provider request, or `null` when nothing
 * scoped is assigned.
 *
 * This is the model-facing counterpart of the scheduling notice and it is
 * deliberately SEPARATE from it: the notice describes an ownership TRANSITION
 * (emitted at most once per committed transition), while this describes the
 * objective that is in force for EVERY ordinary round of whatever item owns the
 * quantum.
 *
 * It reads committed state only (`coordinator.model()` + the engineering token)
 * so it can never disagree with the ledger, and it produces no bytes for an
 * unowned / suspended / terminal ledger.
 */
export function taskWorkLedgerActiveObjectiveInstruction(sessionId: string | undefined): string | null {
	if (!sessionId) return null
	const binding = registry.get(sessionId)
	if (!binding) return null
	return renderActiveObjectiveInstruction({
		snapshot: binding.coordinator.model(),
		engineeringRevision: binding.coordinator.engineeringRevisionValue(),
	})
}

/**
 * Observers that receive the committed projection through the EXISTING host
 * state machinery (no independent React state machine, no second projector).
 *
 * A committed scheduling effect is only consumed if something downstream
 * actually sees the new projection; registering here keeps that single path.
 */
export type TWLProjectionObserver = (sessionId: string, projection: TWLProjectionJson) => void

const projectionObservers = new Set<TWLProjectionObserver>()

export function addTaskWorkLedgerProjectionObserver(observer: TWLProjectionObserver): () => void {
	projectionObservers.add(observer)
	return () => {
		projectionObservers.delete(observer)
	}
}

/** Publish a session's committed projection to every registered observer. */
export function publishTaskWorkLedgerProjection(sessionId: string): TWLProjectionJson | null {
	const projection = registry.get(sessionId)?.projection() ?? null
	if (projection === null) return null
	for (const observer of projectionObservers) {
		try {
			observer(sessionId, projection)
		} catch (error) {
			Logger.warn(`[TWL] projection observer failed for ${sessionId}: ${String(error)}`)
		}
	}
	return projection
}

export interface TWLStartedSessionAttachInput {
	/** The AUTHORITATIVE session identity allocated by the runtime. */
	readonly sessionId: string
	/** The user's task text (used only when the ledger must be initialized). */
	readonly objective: string | null
	readonly mode: "act" | "plan"
	readonly completionCondition?: string | null
	readonly sessionsDir?: string
	/** Authorized roots for host verification (the workspace). */
	readonly workspaceRoots?: readonly string[]
	/**
	 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01 (W2): the EFFECTIVE provider/model identity
	 * this activation runs under.
	 *
	 * These are the same values the session config builder resolved its execution
	 * policy from, so both seams resolve the SAME effective policy for the same
	 * activation without sharing mutable state. Omitted means "no model identity":
	 * the policy then resolves from the environment alone, preserving the
	 * pre-existing contract for direct/non-config callers.
	 */
	readonly providerId?: string | null
	readonly modelId?: string | null
	/**
	 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01).
	 *
	 * The authority that owns RUNTIME OBSERVATIONS for this session — the
	 * host's `CommandJobManager`. It lets a semantic attestation cite a
	 * terminal command result the host has ALREADY observed, instead of a
	 * filesystem artifact the model must manufacture.
	 *
	 * Omitted means "no runtime authority", and the incumbent filesystem-only
	 * evidence behaviour is preserved exactly.
	 */
	readonly runtimeObservations?: TWLRuntimeObservationAuthority | undefined
	/**
	 * ACT-CLINEMM-TWL-TAC-01-C4 (R02): the authority that owns the ACCEPTED
	 * ANSWER occurrences the host retains for this session. Omitted means the
	 * host supplies none and accepted-answer references resolve to nothing.
	 */
	readonly acceptedAnswerOccurrences?: TWLAnswerOccurrenceAuthority | undefined
	/**
	 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
	 * W4): the EXECUTION AUTHORITY that can run the authorized executable
	 * predicate.
	 *
	 * It is the incumbent `CommandJobManager` — the same authority the
	 * `run_commands` tool uses — so the authorized qualification runs through
	 * the EXISTING execution permissions, sandbox boundary and deadline
	 * clamping rather than a new privileged executor.
	 *
	 * Omitted means no authorized execution route exists, and the qualification
	 * is then genuinely unproducible for this session.
	 */
	readonly qualificationExecutor?: CommandJobManager | undefined
	/**
	 * ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01 (QAS-01, W2.3/W5.2) —
	 * THE TRUSTED TASK APPLICABILITY INPUT.
	 *
	 * This is the host's own TASK-LEVEL decision that THIS task must be
	 * qualified by executed evidence — the `executable_qualification_required`
	 * value of the incumbent contract. It is established by host-owned task
	 * composition at the authoritative identity boundary, BEFORE model
	 * execution, and it is never accepted from a model argument, a model
	 * proposal, an attestation account or a repository layout.
	 *
	 * Omitted means the LEGACY composition: the task requirement is then the
	 * operator's own mandate (if any) or `none`. Its default is therefore
	 * unchanged for every existing caller.
	 *
	 * It is an input, not a new public channel: no transport, no protocol
	 * field and no operator surface is added by it.
	 */
	readonly taskQualificationRequirement?: TWLQualificationRequirement | undefined
	/**
	 * ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01-C1 (LQAI-01-C1,
	 * W2) — THE HOST-AUTHORIZED LOCAL QUALIFICATION CONTRACT.
	 *
	 * A host passes this when it has explicitly authorized a LOCAL engineering
	 * check as the evidence for a task's mandatory qualification, together with
	 * the assurance that task contract demands. The check definition is a host
	 * capability object (`declareAuthorizedLocalCheck`), never a model value.
	 *
	 * Omitted means NO local qualification authority exists for the session, so
	 * the incumbent behaviour (including the isolated producer) is preserved
	 * exactly.
	 */
	readonly localQualificationContract?: TWLLocalQualificationContract | undefined
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (DEV-04-C1, W1/W2)
	 * — THE HOST'S ONE EXPLICITLY AUTHORIZED EXECUTABLE OBLIGATION.
	 *
	 * This is the EXPLICIT OPT-IN activation boundary. Supplying it means the
	 * host itself authorizes ONE named obligation whose acceptance predicate is
	 * an executed local engineering check, and the HOST then:
	 *
	 *   1. admits the predicate from the TRUSTED oracle bytes of the working
	 *      copy it already admitted (the oracle identity is part of the
	 *      authorized definition, so a committed oracle substitution cannot
	 *      qualify), and
	 *   2. commits that obligation into this session's own ledger.
	 *
	 * Omitted means NO host-owned executable obligation exists for the session,
	 * so ordinary tasks and every incumbent qualification route keep their
	 * behaviour exactly. The model has no channel to this field, and the
	 * model-facing ledger tool still refuses a model-declared executable
	 * assurance.
	 */
	readonly executableObligation?: TWLProductExecutableObligationSpec | undefined
	/**
	 * ACT-CLINEMM-DEV-02A — THE HOST'S EXPLICITLY AUTHORIZED EXECUTABLE
	 * OBLIGATIONS, WHEN IT AUTHORIZES MORE THAN ONE.
	 *
	 * The incumbent `executableObligation` field admits exactly ONE named
	 * obligation, and it is conserved EXACTLY: when it is supplied (and this
	 * field is absent) the single-obligation behaviour — the incumbent record
	 * name, the incumbent commit shape and the incumbent restoration decision —
	 * is unchanged.
	 *
	 * A host that authorizes SEVERAL named obligations supplies this field, and
	 * every spec is admitted by the SAME incumbent admission
	 * (`admitProductExecutableObligation`). Each obligation therefore still
	 * carries ITS OWN authorized predicate and ITS OWN trusted oracle identity;
	 * this input adds NO second admission policy, NO task-level predicate
	 * fallback and NO new authority. The durable authorization record is the
	 * incumbent create-once record, scoped deterministically per session and
	 * obligation so one obligation's pinned oracle cannot stand in for
	 * another's.
	 *
	 * Omitted means the incumbent single-obligation (or no-obligation)
	 * behaviour, exactly.
	 */
	readonly executableObligations?: readonly TWLProductExecutableObligationSpec[] | undefined
	/**
	 * ACT-CLINEMM-DEV-02A-C2 (C2, W3.4) — TEST-ONLY FAULT-INJECTION SEAM FOR THE
	 * B3 BOUNDARY (`LEDGER_COMMITMENT_FAILURE_AFTER_DURABLE_AUTHORIZATION`).
	 *
	 * Invoked immediately AFTER one mandatory obligation's durable authorization
	 * record has been written and BEFORE the corresponding ledger commitment is
	 * attempted. It exists because B3 cannot be reached by any filesystem
	 * condition: the authorization record and the ledger sidecar share one
	 * session directory, so a directory-level failure always fails the RECORD
	 * write first and silently becomes a B1/B2 observation instead.
	 *
	 * It grants NO authority. A callback can only throw, and a throw produces the
	 * INCUMBENT commitment-failure classification (dispose the binding, refuse
	 * the activation). Absent, the activation path is byte-for-byte unchanged.
	 */
	readonly beforeObligationCommit?: ((position: { readonly itemId: string; readonly index: number }) => void) | undefined
	/**
	 * ACT-CLINEMM-DEV-02A-C3-C2 (C3-C2, W1/D03/D04) — THE PER-OBLIGATION
	 * RECORD-WRITE boundary, injectable.
	 *
	 * `beforeObligationCommit` runs AFTER the obligation's durable authorization
	 * record exists, so it cannot express "the durable write for THIS obligation
	 * failed before its record existed". This seam runs BEFORE that write and
	 * after the COMPLETE set intent is already durable, which is exactly the
	 * fresh-record-write boundary D03/D04 measure.
	 *
	 * Same discipline as `beforeObligationCommit`: it grants NO authority, a
	 * throw produces the incumbent fail-closed classification (dispose the
	 * binding, refuse the activation), and absent it the path is unchanged
	 * apart from the intent write that now precedes the record loop.
	 */
	readonly beforeObligationRecord?: ((position: { readonly itemId: string; readonly index: number }) => void) | undefined
}

/**
 * A1 — attach the ledger at the AUTHORITATIVE identity boundary.
 *
 * `buildSessionConfig` runs before a new task has an id, so it cannot bind a
 * ledger for a brand-new task. This function is called after the runtime has
 * allocated the session id and before autonomous execution starts, which is the
 * correct boundary: a ledger is a durable record OF a session, so it cannot
 * precede that session's identity.
 *
 * Fails closed (throws) when TWL is requested or already initialized and the
 * ledger cannot be opened: the activation would otherwise continue with no
 * engineering authority at all.
 */
export async function attachTaskWorkLedgerForStartedSession(
	input: TWLStartedSessionAttachInput,
): Promise<TaskWorkLedgerSessionBinding | null> {
	const sessionId = input.sessionId.trim()
	if (sessionId.length === 0) return null
	const existing = registry.get(sessionId)
	if (existing) {
		// The ledger is already attached: this activation will not initialize from
		// the host objective, so the handoff is consumed here (it must not
		// initialize a LATER activation from a task text that does not belong to
		// it).
		takeTaskWorkLedgerObjective(sessionId)
		requirement.set(sessionId, { required: true, reason: "attached" })
		return existing
	}
	if (input.mode !== "act") {
		// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01 (W2).
		//
		// PLAN mode has no execution quantum to own, so it resolves NO execution
		// authority — which means it must not CONSUME the activation decision or
		// the objective handoff either. Both are RETAINED for the ACT activation
		// that will actually own the quantum on this session id (the production
		// PLAN-to-ACT transition rebuilds the same id). Consuming them here is what
		// made a PLAN-to-ACT switch unable to initialize the ledger its own
		// configuration asks for.
		//
		// Positive evidence of "no execution quantum owns this session": PLAN mode
		// never charges rounds, so the completion authority is the incumbent one.
		requirement.set(sessionId, { required: false, reason: "plan_mode_no_execution_quantum" })
		return null
	}

	// The identity boundary is the ONLY consumer of the host objective handoff.
	// Take it at ENTRY of the ACT path so no early return below can leave a stale
	// entry behind.
	const handedOffObjective = takeTaskWorkLedgerObjective(sessionId)
	// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01 (W2): CONSUME the activation
	// decision the config build / session-id allocation resolved for THIS
	// activation, and establish it for the session. The boundary never
	// re-resolves a decision that already exists: a decision bound to the session
	// is the one this activation's own configuration produced (or the established
	// authority of an incumbent activation, which must not be replaced), and
	// BOTH settings — TWL enablement and semantic attestation — come from it.
	const policy =
		settleSessionExecutionPolicy(sessionId) ??
		resolveEffectiveExecutionPolicy({ providerId: input.providerId, modelId: input.modelId })
	// ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01 (QAS-01, W2.3) — THE ONE
	// SHARED HOST COMPOSITION DECISION.
	//
	// It is established HERE, at the authoritative identity boundary and BEFORE
	// model execution, from the EFFECTIVE policy plus the TRUSTED host
	// composition inputs of THIS activation:
	//
	//   - `producerComposed` — the host composed the authorized qualification
	//     producer facility (the incumbent `CommandJobManager` route) for this
	//     session. This is a CAPABILITY fact only: it never makes a task
	//     mandatory.
	//   - `taskRequirement` — the host's own task-level decision that THIS task
	//     must be qualified. Absent for every existing caller, so the incumbent
	//     default (`none` unless the operator mandated it) is unchanged.
	//
	// Both production initialization paths consume this same derivation
	// (`resolveQualificationAuthority`); neither re-implements it.
	const qualificationAuthority = resolveQualificationAuthority(policy, {
		producerComposed: input.qualificationExecutor !== undefined,
		...(input.taskQualificationRequirement === undefined ? {} : { taskRequirement: input.taskQualificationRequirement }),
	})
	const requested = policy.taskWorkLedger.enabled
	const sessionsDir = input.sessionsDir ?? resolveSessionDataDir()
	const inspector = new SidecarTWLSnapshotStore(sessionsDir)
	let expected = false
	try {
		expected = inspector.read(sessionId) !== null || inspector.hasInitializationMarker?.(sessionId) === true
	} catch {
		expected = true
	}
	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W0):
	// THE RESTORED-SESSION AUTHORITY ENFORCEMENT.
	//
	// A session whose DURABLE ledger already carries the qualification
	// requirement must not resume through a ledger-disabled route merely
	// because the environment changed. The persisted requirement is the
	// session's own engineering authority, so the ledger must stay enabled for
	// it — and if the operator has turned the ledger off while the
	// qualification requirement is still in force, the INCOMPATIBLE
	// composition is refused (the same explicit refusal as above).
	//
	// A restored ledger that carries NO qualification requirement is unaffected:
	// this only governs a session whose persisted authority requires it.
	const restoredQualificationRequired = expected && restoredLedgerRequiresQualification(inspector, sessionId)
	if (restoredQualificationRequired && !policy.taskWorkLedger.enabled) {
		requirement.set(sessionId, {
			required: true,
			reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
		})
		Logger.error(
			`[TWL] refusing to admit session ${sessionId}: its durable ledger requires executable qualification, ` +
				`but the task work ledger is not enabled, so the qualification authority has no carrier`,
		)
		return null
	}
	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W0):
	// THE INCOMPATIBLE-ADMISSION REFUSAL.
	//
	// The qualification REQUIREMENT is carried by the ledger's committed model,
	// so a qualification request without an enabled ledger has no carrier and no
	// enforcement mechanism at all. The two operator switches stay INDEPENDENT —
	// the host does not silently enable the ledger on the operator's behalf —
	// but the INCOMPATIBLE composition must be REFUSED explicitly instead of
	// silently losing the operator's requirement.
	//
	// The refusal is an EXPLICIT, non-silent outcome recorded through the
	// incumbent attachment-requirement mechanism: the session is NOT admitted as
	// a qualified task, and the recorded reason names the missing prerequisite.
	// A caller can therefore observe the refusal instead of mistaking it for
	// "TWL disabled".
	if (isTaskQualificationAdmissionIncompatible(policy, { taskRequirement: input.taskQualificationRequirement })) {
		requirement.set(sessionId, {
			required: true,
			reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
		})
		Logger.error(
			`[TWL] refusing to admit session ${sessionId}: the executable-qualification requirement was requested, ` +
				`but the task work ledger is not enabled, so the qualification authority has no carrier`,
		)
		return null
	}
	if (!requested && !expected) {
		requirement.set(sessionId, { required: false, reason: "twl_not_requested_and_no_durable_ledger" })
		return null
	}

	// ACT-CLINEMM-TWL-TL01-C1-ADMISSION-CONSISTENCY-AND-NATIVE-EXECUTABLE-CLOSURE-01
	// (TL01-C1, A1) — A FRESH REQUIRED TASK WITH NO APPLICABLE AUTHORIZED
	// QUALIFICATION ROUTE IS REFUSED HERE, BEFORE ANY ORDINARY MODEL/WORK ROUND.
	//
	// THE DEFECT THIS REPAIRS. The qualification requirement is committed from
	// the shared host composition above (`qualificationAuthority`) and the
	// session is then admitted. Route APPLICABILITY, however, was only observed
	// LATE — by TL01's `hasApplicableAuthorizedQualificationRoute`, which the
	// completion-rejection dead end consumes — so a fresh task whose mandated
	// qualification was KNOWN to be impossible still ran ordinary model/work
	// rounds and only stopped at its completion rejection.
	//
	// THE ROUTE FACTS ARE THE SAME ONES THIS SEAM ALREADY RECORDS, evaluated on
	// this activation's own inputs: the ISOLATED route exists exactly when this
	// seam will record a demonstration authorization (requirement REQUIRED, an
	// available capability, the dedicated experimental profile, an executor and
	// an authorized workspace root); the LOCAL route exists exactly when the
	// host supplied a host-authorized local check contract it can declare. No
	// second policy, no new authority and no fabricated obligation: a task whose
	// route IS establishable is admitted byte-identically to before.
	//
	// KNOWN IMPOSSIBLE ONLY. A restored session (`expected`) is never refused
	// here — a legitimately admitted route that later disappears, stales or
	// fails keeps its incumbent truthful completion-rejection stop, and nothing
	// committed is rewritten, reopened or withdrawn.
	const freshQualificationRouteEstablishable =
		input.qualificationExecutor !== undefined &&
		input.workspaceRoots?.[0] !== undefined &&
		((qualificationAuthority.capability.kind === "available" &&
			policy.executableQualificationProfile.profile === TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE) ||
			(input.localQualificationContract !== undefined &&
				hasAuthorizedLocalCheckCapability(input.localQualificationContract.check)))
	if (
		!expected &&
		qualificationAuthority.requirement.requirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED &&
		!freshQualificationRouteEstablishable
	) {
		requirement.set(sessionId, { required: true, reason: TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE })
		Logger.error(
			`[TWL] refusing to admit session ${sessionId}: its executable qualification is REQUIRED (source: ${qualificationAuthority.requirement.source}), ` +
				"but this activation establishes no applicable authorized qualification route — no recorded demonstration authorization for an authorized workspace root and no host-authorized local check contract. " +
				"Ordinary work is not dispatched for a task that cannot be qualified: the requirement is conserved, nothing was granted and no obligation was invented.",
		)
		return null
	}

	const objective = (input.objective ?? "").trim() || handedOffObjective || ""
	if (!expected && objective.length === 0) {
		// ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W1.B).
		//
		// The ledger was REQUESTED but cannot be initialized (no objective to
		// initialize from). Returning `null` here used to be indistinguishable
		// from "TWL disabled", which let the completion gate fail open. The
		// requirement is recorded so the gate holds instead.
		requirement.set(sessionId, { required: true, reason: "requested_without_objective" })
		return null
	}
	// ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1, P0) — CAPTURE THE OCCURRENCE OWNERSHIP
	// THIS ACTIVATION OWNS, ONCE, AT ITS OWN BOUNDARY.
	//
	// The applicability binding for this session id was created (or conserved)
	// by the authoritative session-id allocation that produced THIS activation.
	// Its ownership handle is captured HERE and carried to every disposal this
	// activation performs below, so a disposal can only ever end the binding it
	// OWNS: a stale, foreign, ownerless or repeated cleanup releases nothing.
	const applicabilityOwnership = peekTaskApplicabilityOwnership(sessionId)

	try {
		// THE HOST establishes the effective completion policy BEFORE model
		// execution. A semantic root objective (no machine-checkable condition) is
		// only attestation-eligible when the dogfood policy authorizes it; a
		// machine-checkable condition always requires host verification.
		const completionPolicy = policy.semanticAttestation.enabled
			? TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED
			: TWL_POLICY_HOST_VERIFICATION_ONLY
		// ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W2): the
		// session-owned evidence location is established BEFORE the ledger opens,
		// so the very first observation already sees the real production
		// authority. A refusal is reported and grants nothing.
		const evidence = openTWLEvidenceLocation({
			sessionId,
			sessionsDir,
			...(input.workspaceRoots === undefined ? {} : { workspaceRoots: input.workspaceRoots }),
		})
		if (evidence.kind === "refused") {
			Logger.log(
				`[TWL] session ${sessionId} has NO evidence location (${evidence.cause}: ${evidence.detail}); observation authority stays at the declared workspace roots`,
			)
		} else {
			// ACT-CLINEMM-AA-05-29-C1: the SAME live grant is handed to the narrow
			// host-owned publication capability. It is one destination identity,
			// established once at this boundary — never a second resolved directory.
			liveEvidenceLocations.set(sessionId, evidence.location)
			Logger.log(`[TWL] session ${sessionId} evidence location: ${evidence.location.path}`)
		}
		// ACT-CLINEMM-TWL-TAC-01-C4 (R02) — THE TRUSTED OPERATOR/HOST CONDITION
		// SEAM FOR AN EXPLICIT ANSWER-DELIVERY TASK.
		//
		// When the operator explicitly chose the per-task scope `answer-only`,
		// the root's authorized completion condition IS the semantic
		// answer-delivery condition: the ONE condition the host-retained
		// accepted answer may discharge. Nothing else establishes it —
		// an unspecified (UNESTABLISHED), read-only or engineering task keeps
		// the incumbent condition, so a missing engineering grant can never by
		// itself turn the transcript into settlement evidence, and a repository
		// fact condition still requires its own real reference/artifact
		// evidence. An explicit host/operator completionCondition always wins.
		const establishedCompletionCondition =
			input.completionCondition ??
			(peekTaskApplicability(sessionId)?.kind === "ANSWER_ONLY" ? TWL_ANSWER_DELIVERY_CONDITION : null)
		const rootAssurance =
			completionPolicy === TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED &&
			contractForItem({ itemId: "root", verificationCondition: establishedCompletionCondition }).kind === "semantic_claim"
				? TWL_ASSURANCE_SEMANTIC_ATTESTATION
				: TWL_ASSURANCE_HOST_VERIFICATION
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04 (DEV-04, W1/W2) —
		// THE PRODUCT PROVISIONING OF THE PER-OBLIGATION EXECUTABLE AUTHORITY.
		//
		// W0 established that this authority was threaded through the composition
		// but never CONSTRUCTED by production, so every normal session ran with no
		// authorized executable route: an `executable_verification` obligation
		// failed closed for ever. The host already holds all three inputs at this
		// boundary — the incumbent executor, the authorized working copy and the
		// host-authorized check — so this composes them instead of adding a new
		// authority.
		//
		// The authority answers PER OBLIGATION from the committed model read through
		// the SAME registered binding the verification dispatch and the work-plane
		// admission consult, so there is exactly ONE session identity, ONE binding
		// and ONE settlement authority. A missing premise yields no authority at
		// all, which preserves the incumbent fail-closed behaviour exactly.
		// ACT-CLINEMM-DEV-02A — THE PLURAL AUTHORIZATION INPUT.
		//
		// The incumbent single-obligation input is conserved EXACTLY: when it is
		// supplied (and no plural set is), this branch admits that ONE obligation
		// with the incumbent record name, the incumbent commit shape and the
		// incumbent restoration decision.
		//
		// A host that authorizes SEVERAL named obligations supplies
		// `executableObligations`, and every spec goes through the SAME incumbent
		// admission, so obligation identity remains predicate authorization.
		// ACT-CLINEMM-DEV-02A-C2 (C2, W2.2) — THE TWO AUTHORIZATION INPUTS ARE
		// MUTUALLY EXCLUSIVE, AND THE AMBIGUITY IS REFUSED, NOT RESOLVED.
		//
		// The host has exactly TWO trusted ways to authorize executable
		// obligations for one session: the incumbent SINGULAR input and the
		// DEV-02A PLURAL set. Supplying BOTH is not a merge request — it is two
		// independent authority statements about the same session, so preferring
		// one of them silently DROPS a trusted authorization the host supplied.
		// The successor measured that directly: with both inputs present the
		// singular obligation never reached the contract, and a same-identity
		// CONFLICT was committed from whichever input happened to be read.
		//
		// AN EXPLICITLY EMPTY PLURAL SET IS STILL A SECOND STATEMENT ("this task
		// owes no plural obligation"), so it is NOT treated as an absent input
		// merely because the singular slot is occupied. Only a genuinely OMITTED
		// plural input leaves the singular path to its incumbent semantics.
		//
		// The refusal reuses the incumbent non-silent attachment mechanism
		// (`requirement.set` plus a classified error) and happens BEFORE any
		// durable authorization, executable provisioning or ledger mutation, so
		// an ambiguous request leaves NO partial authority behind for a
		// restoration to inherit.
		const singularAuthorizationSpec = input.executableObligation
		const pluralAuthorizationSpecs = input.executableObligations
		if (singularAuthorizationSpec !== undefined && pluralAuthorizationSpecs !== undefined) {
			requirement.set(sessionId, {
				required: true,
				reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
			})
			Logger.error(
				`[TWL] refusing to admit session ${sessionId}: the host supplied BOTH the singular executable obligation and the plural executable-obligation set, which are two different authority statements about one session; exactly one authorization input may be supplied`,
			)
			return null
		}
		const pluralExecutableObligationSpecs =
			pluralAuthorizationSpecs === undefined || pluralAuthorizationSpecs.length === 0 ? undefined : pluralAuthorizationSpecs
		let executableVerificationAdmission: TWLAdmittedProductExecutableObligation | null =
			singularAuthorizationSpec === undefined ||
			pluralExecutableObligationSpecs !== undefined ||
			qualificationAuthority.requirement.requirement !== TWL_QUALIFICATION_EXECUTABLE_REQUIRED
				? null
				: admitProductExecutableObligation({
						spec: singularAuthorizationSpec,
						workspaceRoot: input.workspaceRoots?.[0],
					})
		// ACT-CLINEMM-DEV-02A-C2 (C2, W2.1) — THE MANDATORY SET IS CONSERVED, OR
		// THE ACTIVATION IS REFUSED. There is no third outcome.
		//
		// The predecessor admitted every spec it could and then FILTERED the
		// rejected ones out of the trusted set. BOTH of its outcomes are silent
		// CONTRACTIONS of the host's mandatory authorization: with
		// [valid O1, inadmissible O2] the session activated carrying O1 alone,
		// and with [inadmissible O1, inadmissible O2] it activated carrying NO
		// executable obligation at all — the ledger then held no trace of an
		// obligation the host had made mandatory. An admitted SUBSET is not the
		// requested set, and the difference was invisible to every later reader
		// of the ledger, including a restoration.
		//
		// Admission stays the INCUMBENT one (`admitProductExecutableObligation`);
		// only the handling of its refusal changes. A rejected spec is NOT
		// replaced by another predicate, NOT converted to semantic assurance and
		// NOT deduplicated away: it refuses the WHOLE set, before anything
		// durable or committed exists.
		let executableVerificationAdmissions: readonly TWLAdmittedProductExecutableObligation[]
		if (pluralExecutableObligationSpecs === undefined) {
			executableVerificationAdmissions = executableVerificationAdmission === null ? [] : [executableVerificationAdmission]
		} else if (qualificationAuthority.requirement.requirement !== TWL_QUALIFICATION_EXECUTABLE_REQUIRED) {
			// The INCUMBENT authority gate is untouched: without the task-level
			// executable requirement the host demands no executable obligation,
			// so a spec set is not a mandatory set at all.
			executableVerificationAdmissions = []
		} else {
			const admittedMandatorySet: TWLAdmittedProductExecutableObligation[] = []
			let rejectedMandatorySpec: string | undefined
			for (const candidate of pluralExecutableObligationSpecs) {
				const admission = admitProductExecutableObligation({
					spec: candidate,
					workspaceRoot: input.workspaceRoots?.[0],
				})
				if (admission === null) {
					rejectedMandatorySpec = candidate.itemId
					break
				}
				admittedMandatorySet.push(admission)
			}
			if (rejectedMandatorySpec !== undefined) {
				requirement.set(sessionId, {
					required: true,
					reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
				})
				Logger.error(
					`[TWL] refusing to admit session ${sessionId}: the host-authorized mandatory executable obligation "${rejectedMandatorySpec}" could not be admitted, so the trusted mandatory set of ${pluralExecutableObligationSpecs.length} obligation(s) cannot be conserved; activating with the admitted subset would silently weaken the required assurance`,
				)
				return null
			}
			executableVerificationAdmissions = admittedMandatorySet
		}
		// ACT-CLINEMM-DEV-02A-C2 (C2, W3.2) — RESTORATION LIVENESS: A RESTORED
		// MANDATORY OBLIGATION WITHOUT AN AUTHORIZED PRODUCER IS A REFUSAL.
		//
		// The successor measured the defect on P06c/P06d/P06e. A session whose
		// durable ledger already carries O1 AND O2 could be RE-ACTIVATED with an
		// authorization set covering only O1 (or none at all): the ledger kept both
		// obligations, but only the admitted ones received a predicate. O2 then
		// stayed mandatory for ever with NO authorized executable route, so the
		// session could neither complete (its mandatory obligation is unverified)
		// nor progress (nothing can produce the required evidence). Completion
		// safety was preserved and EXECUTABLE PROGRESS was destroyed — an
		// indefinitely unverifiable mandatory obligation is not an acceptable
		// restoration outcome.
		//
		// The durable authorization RECORD is the premise that makes this
		// decidable without inventing a vocabulary: an identity has a record
		// exactly when the host once admitted an executable obligation for it. So
		// for a RESTORED session (`expected`), every identity that still has a
		// record AND is still committed in the durable ledger must be COVERED by
		// this activation's admitted set. Otherwise the activation is refused.
		//
		// This is not a withdrawal mechanism and it creates no authority: it can
		// only REFUSE. Legitimate EXTENSION is untouched (an input that covers the
		// whole set plus O3 admits O3 through the incumbent rules), and a FRESH
		// session is never affected.
		if (expected) {
			const coveredByThisActivation = new Set(executableVerificationAdmissions.map((admission) => admission.itemId))
			// ACT-CLINEMM-DEV-02A-C3 (C3, W4.1/F18) — AN UNREADABLE OR USABLE-BUT-
			// UNDECODABLE AUTHORITY IS NOT AN ABSENT AUTHORITY.
			//
			// The durable set is the ONLY durable evidence of what this session was
			// ever authorized to execute. When it cannot be ESTABLISHED — the
			// directory cannot be listed, or a record this session owns cannot be
			// decoded — the complete intended authority is unknown, so activation
			// must refuse rather than proceed against whatever subset happened to
			// resolve. Refusing is the bounded, completion-blocking response: the
			// ledger stays exactly as it is and no obligation is withdrawn.
			const durableSet = durableAuthorizedObligationIds(sessionsDir, sessionId)
			if (durableSet.kind !== "known") {
				requirement.set(sessionId, {
					required: true,
					reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
				})
				Logger.error(
					`[TWL] refusing to admit session ${sessionId}: its durable executable authorization set cannot be established (${durableSet.kind}: ${durableSet.detail}); an unavailable or unusable authority is not an absent authority, so the session must be restored with a readable authorization set`,
				)
				return null
			}
			// ACT-CLINEMM-DEV-02A-C3-C2 (C3-C2, W2/F19/F22) — THE DURABLE COMPLETE
			// INTENT IS THE AUTHORITY OF RECORD FOR THE WHOLE SET.
			//
			// The per-obligation records above are a SUBSET witness: an interrupted
			// admission (F19) or a deleted per-obligation record (F22) leaves fewer
			// records than the host demanded, and enumerating only them let a
			// restoration activate against the surviving prefix. The complete intent
			// record is written BEFORE any per-obligation record, so it survives both
			// failures and states the WHOLE demanded set. It is READ here and unions
			// with the enumerated records, so the required set can only grow.
			//   - `invalid` proves an intent existed and is now unusable: refuse;
			//   - `recorded` -> every demanded obligation must be covered by this
			//     activation AND its admitted contract digest must equal the pinned
			//     one, so a bare NAME list cannot re-authorize a replaced predicate;
			//   - `absent` -> the legacy shape (no intent ever existed): the
			//     enumerated records remain the only evidence, exactly as before.
			// ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W1/F37) — A LOST COMPLETE
			// INTENT IS NOT A LEGACY ABSENCE.
			//
			// The predecessor read a MISSING intent as `absent` and `absent` as the
			// legacy shape. A session whose complete set WAS declared, partially
			// authorized, and whose intent record was then LOST was therefore restored
			// against the surviving prefix: deleting the intent after O1's record (and
			// before O2 could be committed) admitted an O1-only restoration while the
			// host's O1+O2 contract had vanished (measured at ENTRY by I01:
			// `{"admitted":true}`).
			//
			// The durable declaration is the identity commitment that distinguishes the
			// two worlds, so the provenance is classified BEFORE any set is trusted:
			//   - `genuine_pre_intent_legacy_session` -> no declaration ever existed, so
			//     the surviving per-obligation records are the whole authority (the
			//     incumbent legacy behaviour is conserved exactly);
			//   - `authorization_state_unknown` -> fail closed, an unusable authority is
			//     not an absent one;
			//   - `complete_intent_lost` -> the declaration still pins the WHOLE
			//     contract, so this activation may proceed ONLY by reconstituting
			//     exactly that identity. A surviving O1 commitment cannot reconstruct a
			//     lost O2 requirement, and inventing it is forbidden.
			const intentProvenance = classifyProductExecutableObligationSetIntentProvenance(sessionsDir, sessionId)
			if (intentProvenance.kind === "authorization_state_unknown") {
				requirement.set(sessionId, {
					required: true,
					reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
				})
				Logger.error(
					`[TWL] refusing to admit session ${sessionId}: its durable complete authorization-set state cannot be established (${intentProvenance.detail}); an unusable authority is not an absent authority, so the session must be restored with a readable complete authorization set`,
				)
				return null
			}
			if (intentProvenance.kind === "complete_intent_lost") {
				const declared = intentProvenance.declaration
				const declaredDigest = declared.kind === "declared" ? declared.setDigest : undefined
				const requestedDigest = productExecutableObligationSetDigest(
					sessionId,
					executableVerificationAdmissions.map((admission) => ({
						itemId: admission.itemId,
						oracleDigest: admission.oracleDigest,
						contractDigest: productExecutableObligationContractDigest(admission),
					})),
				)
				if (declaredDigest === undefined || requestedDigest !== declaredDigest) {
					requirement.set(sessionId, {
						required: true,
						reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
					})
					Logger.error(
						`[TWL] refusing to admit session ${sessionId}: its durable complete-intent record is GONE but a declaration proves a complete authorization set WAS established, and this activation does not reconstitute that exact contract; a surviving partial authority cannot reconstruct the lost requirement, so the session must be restored with its complete original authorized set`,
					)
					return null
				}
				// The activation reconstitutes EXACTLY the declared identity, so the whole
				// original contract is conserved even though the record was lost.
				Logger.error(
					`[TWL] session ${sessionId} reconstitutes the complete authorization set its durable declaration pins; the lost intent record is re-established by this activation`,
				)
			}
			const setIntent = intentProvenance.intent
			if (setIntent.kind === "invalid") {
				requirement.set(sessionId, {
					required: true,
					reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
				})
				Logger.error(
					`[TWL] refusing to admit session ${sessionId}: its durable executable authorization-set intent cannot be established (${setIntent.detail}); an unusable authority is not an absent authority, so the session must be restored with a readable complete authorization set`,
				)
				return null
			}
			const demandedObligations =
				setIntent.kind === "recorded" ? setIntent.intent.obligations.map((entry) => entry.itemId) : []
			if (setIntent.kind === "recorded") {
				const admissionByItem = new Map(
					executableVerificationAdmissions.map((admission) => [admission.itemId, admission]),
				)
				for (const entry of setIntent.intent.obligations) {
					const admission = admissionByItem.get(entry.itemId)
					// An obligation the durable intent DEMANDS but this activation does
					// not authorize is an uncovered mandatory obligation.
					if (admission === undefined) continue
					// A covered obligation whose admitted predicate/oracle differs from
					// the pinned contract is a SUBSTITUTION, not the authorized work.
					if (
						admission.oracleDigest !== entry.oracleDigest ||
						productExecutableObligationContractDigest(admission) !== entry.contractDigest
					) {
						requirement.set(sessionId, {
							required: true,
							reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
						})
						Logger.error(
							`[TWL] refusing to admit session ${sessionId}: the durable authorization-set intent pins a different oracle or executable predicate for obligation "${entry.itemId}" than this activation admits; a replaced predicate cannot be re-authorized`,
						)
						return null
					}
				}
			}
			// A durable authorization record exists ONLY because a host-authorized
			// executable obligation was admitted for that identity, so an uncovered
			// record is an obligation the host DEMANDED and this activation cannot
			// produce — whether or not an interrupted commitment ever managed to put
			// the item into the ledger. B3 leaves exactly that shape (record written,
			// item never committed), and treating it as "not owed" because the item
			// is absent would turn a failed commit into a silent withdrawal.
			// C3-C3 (W1/F29) — AN OBLIGATION THE DURABLE LEDGER STILL OWES IS
			// MANDATORY EVEN WHEN ITS AUTHORIZATION EVIDENCE IS GONE.
			//
			// The union above is the DEMANDED set only as far as the surviving
			// evidence shows. It cannot see an obligation whose record AND intent were
			// both lost (I03), nor a restore that authorizes nothing at all while the
			// ledger still owes the obligation (I01). The durable ledger can: it
			// carries each item's host-decided assurance class, so every item it still
			// owes with `executable_verification` must be COVERED by this activation.
			const ledgerExecutableObligations = durableLedgerExecutableObligationIds(inspector, sessionId)
			if (ledgerExecutableObligations === null) {
				requirement.set(sessionId, {
					required: true,
					reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
				})
				Logger.error(
					`[TWL] refusing to admit session ${sessionId}: the mandatory executable obligations its durable ledger still owes cannot be established; an unreadable ledger is not an empty one, so this activation cannot prove the mandatory set is covered`,
				)
				return null
			}
			const requiredObligations = [
				...new Set([...durableSet.itemIds, ...demandedObligations, ...ledgerExecutableObligations]),
			]
			const uncoveredMandatoryObligations = requiredObligations.filter((itemId) => !coveredByThisActivation.has(itemId))
			if (uncoveredMandatoryObligations.length > 0) {
				requirement.set(sessionId, {
					required: true,
					reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
				})
				Logger.error(
					`[TWL] refusing to admit session ${sessionId}: its durable ledger still owes the mandatory executable obligation(s) ${uncoveredMandatoryObligations.join(", ")}, but this activation authorizes no executable predicate for them; activating would leave a mandatory obligation permanently unverifiable, so the session must be restored with its complete authorized set`,
				)
				return null
			}
		}
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A2 (DEV-04-C1-A2,
		// W1, F1) — LOSS OF THE DURABLE AUTHORIZATION CANNOT CREATE NEW VERIFICATION
		// AUTHORITY.
		//
		// A1 recorded the authorized oracle and compared every later admission
		// against it, but the RECORD was treated as advisory: an absent, unreadable,
		// malformed or incomplete record all read back as `null`, and `null` was
		// taken as "no mismatch" — i.e. permission to establish a fresh
		// authorization from whatever the oracle file contains NOW. Deleting or
		// corrupting one sidecar therefore re-opened the session to the substituted
		// oracle the record existed to prevent.
		//
		// The record is now one of three DISTINCT facts (`absent` / `invalid` /
		// `recorded`) and the decision is taken by
		// `decideProductExecutableObligationRestoration`, which refuses:
		//
		//   - any record that exists but is unusable;
		//   - a MISSING record for a RESTORED session — one whose own durable ledger
		//     already carried the executable qualification requirement, so its
		//     authorization existed and is now lost;
		//   - a record whose obligation, oracle OR predicate contract differs.
		//
		// Only a session that has never carried an executable obligation may
		// establish its first authorization.
		if (executableVerificationAdmission !== null) {
			const refusal = decideProductExecutableObligationRestoration({
				state: readProductExecutableObligationAuthorizationState(sessionsDir, sessionId),
				admitted: executableVerificationAdmission,
				restored:
					restoredLedgerObligationPresence(inspector, sessionId, executableVerificationAdmission.itemId) !== "absent",
				expectedSessionId: sessionId,
			})
			if (refusal !== null) {
				requirement.set(sessionId, { required: true, reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER })
				Logger.error(
					`[TWL] refusing to admit session ${sessionId}: ${refusal}; a modified oracle cannot be reauthorized by hashing its current bytes`,
				)
				executableVerificationAdmission = null
				return null
			}
		}
		// ACT-CLINEMM-DEV-02A — THE INCUMBENT RESTORATION DECISION, PER
		// AUTHORIZED OBLIGATION.
		//
		// The plural path reuses the SAME decision
		// (`decideProductExecutableObligationRestoration`) and the SAME create-once
		// record. Only the record's SCOPE differs: it is derived deterministically
		// from the session identity and the obligation identity, so one obligation's
		// pinned oracle and predicate contract can never stand in for another's.
		if (pluralExecutableObligationSpecs !== undefined && executableVerificationAdmissions.length > 0) {
			for (const admission of executableVerificationAdmissions) {
				const refusal = decideProductExecutableObligationRestoration({
					state: readProductExecutableObligationAuthorizationState(
						sessionsDir,
						executableObligationRecordScope(sessionId, admission.itemId),
					),
					admitted: admission,
					restored: restoredLedgerObligationPresence(inspector, sessionId, admission.itemId) !== "absent",
					expectedSessionId: sessionId,
				})
				if (refusal !== null) {
					requirement.set(sessionId, {
						required: true,
						reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
					})
					Logger.error(
						`[TWL] refusing to admit session ${sessionId}: ${refusal}; a modified oracle cannot be reauthorized by hashing its current bytes`,
					)
					return null
				}
			}
		}
		const executableVerification = provisionProductExecutableVerification({
			sessionId,
			manager: input.qualificationExecutor,
			workspaceRoot: input.workspaceRoots?.[0],
			// ONLY an obligation the host named receives a predicate. There is no
			// task-level fallback: obligation identity IS the authorization.
			authorizedObligations: executableVerificationAdmissions.map((admission) => ({
				itemId: admission.itemId,
				check: admission.check,
			})),
			readCommittedModel: () => registry.get(sessionId)?.coordinator.model() ?? null,
		})
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective,
			completionCondition: establishedCompletionCondition,
			sessionsDir,
			workspaceRoots: input.workspaceRoots,
			// DEV-04 W1: the composed authority travels with the ONE binding.
			...(executableVerification === undefined ? {} : { executableVerification }),
			// ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W2).
			//
			// The ordinary VS Code path previously supplied WORKSPACE authority
			// only, so the sole admissible evidence location was the audited
			// repository itself. This bounded, session-owned directory is the
			// smallest capability that makes production verification possible
			// without touching the repository:
			//
			//   - created here, at the authoritative identity boundary, from the
			//     existing session-data directory and the authoritative session id;
			//   - a live grant, re-resolved per observation, so cleanup removes the
			//     authority with the directory;
			//   - a REFUSAL contributes nothing, which leaves the pre-existing
			//     workspace-only authority exactly as it was. It never widens
			//     authority and never turns a command path into verifier authority.
			...(evidence.kind === "granted" ? { observationRoots: evidence.location.roots } : {}),
			// ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01): the
			// runtime authority that owns this session's terminal command
			// observations. Omitted (no runtime authority) preserves the
			// incumbent filesystem-only evidence behaviour exactly.
			...(input.runtimeObservations === undefined ? {} : { runtimeObservations: input.runtimeObservations }),
			// ACT-CLINEMM-TWL-TAC-01-C4 (R02): the ACCEPTED-ANSWER occurrence
			// authority — the host-retained answers of THIS session. The
			// production authority is the bounded in-memory retention fed by the
			// runtime's own `assistant-message` boundary, and it resolves only for
			// the authorized answer-delivery condition of the root item.
			acceptedAnswerOccurrences: input.acceptedAnswerOccurrences ?? ACCEPTED_ANSWER_OCCURRENCE_AUTHORITY,
			enabled: true,
			completionPolicy,
			rootAssurance,
			// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
			// -CORRECTION-01 (W2): THE OPERATOR-FACING ACTIVATION PATH.
			//
			// The qualification requirement is HOST-OWNED and TASK-LEVEL, so it
			// is established HERE, at the authoritative identity boundary, from
			// the EFFECTIVE execution policy this activation resolved — never
			// from the model, and never from a test-only constructor parameter.
			//
			// Omitted means LEGACY (`none`), so an ordinary production admission
			// is UNCHANGED. A restored ledger keeps its persisted requirement
			// (the kernel's committed model wins), so this only governs a NEWLY
			// initialized ledger.
			// ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01 (QAS-01, W2.3): the
			// committed TASK requirement comes from the ONE shared composition
			// decision, never from capability availability. An authorized producer
			// composition therefore leaves an ordinary task ordinary, while the
			// operator's own mandate and a host task authorization both commit
			// `executable_qualification_required`.
			//
			// A restored ledger keeps its persisted requirement (the kernel's
			// committed model wins), so this only governs a NEWLY initialized
			// ledger — which is exactly the durable conservation QAS-01 must not
			// weaken.
			qualificationRequirement: qualificationAuthority.requirement.requirement,
		})
		requirement.set(sessionId, {
			required: true,
			reason: expected
				? "durable_ledger_present"
				: policy.taskWorkLedger.source === "environment"
					? "operator_opt_in"
					: "execution_policy_default",
		})
		// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
		// W4): RECORD THE AUTHORIZED EXECUTION AUTHORITY for the qualification.
		//
		// It is the incumbent `CommandJobManager` — the same authority the
		// `run_commands` tool uses — so the authorized predicate runs through
		// the existing execution permissions and sandbox boundary. The
		// workspace root is the one the host already admitted as the
		// authorized verification root.
		//
		// A session with NO executor genuinely has no authorized execution
		// route, and the qualification is then unproducible for it — which the
		// dead-end decision observes truthfully.
		if (input.qualificationExecutor !== undefined) {
			qualificationExecutors.set(sessionId, input.qualificationExecutor)
			const workspaceRoot = input.workspaceRoots?.[0]
			if (workspaceRoot !== undefined) {
				qualificationWorkspaceRoots.set(sessionId, workspaceRoot)
				// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01
				// (EQI-SC-01, W1): THE DEMONSTRATION AUTHORIZATION IS EXPLICIT,
				// AND IT IS BOUND TO THIS TASK AND THIS SUBJECT ROOT.
				//
				// It is established HERE — the authoritative identity boundary
				// of an ACT activation — from the EFFECTIVE policy only. The
				// presence of the predicate's layout in the workspace does NOT
				// authorize it, a model instruction does not authorize it, and a
				// previous passing receipt does not authorize it. And without
				// the QUALIFICATION REQUIREMENT it stays inactive.
				// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01
				// (EQI-SC-01, TERMINAL CONTAINMENT AMENDMENT): THE
				// DEMONSTRATION AUTHORIZATION IS THE IDENTITY OF ONE
				// EXPLICITLY DEDICATED EXPERIMENTAL PROFILE, AND IT IS BOUND
				// TO THIS TASK AND THIS SUBJECT ROOT.
				//
				// It is established HERE — the authoritative identity boundary
				// of an ACT activation — from the EFFECTIVE policy only. The
				// presence of the predicate's layout in the workspace does NOT
				// authorize it, a model instruction does not authorize it, and a
				// previous passing receipt does not authorize it. And without
				// the QUALIFICATION REQUIREMENT it stays inactive.
				//
				// A GENERIC REQUEST OBTAINS NO DEMONSTRATION CREDIT: the
				// profile must be the dedicated experimental identity, so a
				// bare `1`/`true` on the selector resolves to `none` and the
				// requirement stays in force while the qualification stays
				// unproven.
				if (
					qualificationAuthority.requirement.requirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED &&
					qualificationAuthority.capability.kind === "available" &&
					policy.executableQualificationProfile.profile === TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE
				) {
					qualificationDemonstrations.set(sessionId, {
						workspaceRoot,
						profile: policy.executableQualificationProfile.profile,
					})
				}
			}
		}
		// ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01-C1 (LQAI-01-C1,
		// W2): RECORD THE HOST-AUTHORIZED LOCAL QUALIFICATION CONTRACT.
		//
		// It is admitted HERE — the authoritative identity boundary of an ACT
		// activation — and only for a session that ACTUALLY has an authorized
		// execution route and workspace. Without both, the contract grants
		// nothing: the qualification stays unproven, which is the truthful
		// state. The check must carry host authority, so a look-alike
		// definition supplied by a caller creates no contract at all.
		if (input.localQualificationContract !== undefined) {
			const localWorkspaceRoot = qualificationWorkspaceRoots.get(sessionId)
			const localExecutor = qualificationExecutors.get(sessionId)
			if (
				localWorkspaceRoot !== undefined &&
				localExecutor !== undefined &&
				hasAuthorizedLocalCheckCapability(input.localQualificationContract.check)
			) {
				qualificationLocalContracts.set(
					sessionId,
					Object.freeze({
						check: input.localQualificationContract.check,
						requiredAssurance: input.localQualificationContract.requiredAssurance,
					}),
				)
			}
		}
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (DEV-04-C1, W1) —
		// THE HOST-OWNED OBLIGATION PRODUCER.
		//
		// The authorized obligation is committed HERE, at the authoritative
		// identity boundary, from the host's own admission — never by the model
		// and never by a caller through the model-facing surface (which still
		// refuses a model-declared executable assurance). A restored ledger that
		// already carries the obligation is left alone, so re-activation does not
		// duplicate it and no committed history is rewritten.
		// ACT-CLINEMM-DEV-02A — RECORD AND COMMIT EVERY AUTHORIZED OBLIGATION.
		//
		// The order and the fail-closed behaviour are the INCUMBENT ones: the
		// durable authorization is recorded BEFORE the obligation is committed, and
		// either failure disposes the binding and refuses the activation, so a
		// mandatory obligation can never silently disappear from the ledger it was
		// demanded for.
		if (pluralExecutableObligationSpecs !== undefined && executableVerificationAdmissions.length > 0) {
			if (binding === null) return null
			// ACT-CLINEMM-DEV-02A-C3-C2 (C3-C2, W1/W2, F19) — THE DURABLE COMPLETE
			// INTENT IS ESTABLISHED BEFORE ANY PER-OBLIGATION RECORD.
			//
			// This is the PERSISTENCE LINEARIZATION POINT of the mandatory
			// authorization contract. Before this write, a failure is an unaccepted
			// fresh admission: nothing partial is durable, so nothing can be
			// restored into a weaker contract. At and after this write, the WHOLE
			// demanded set is durable, so an interruption between per-obligation
			// records (F19) or the deletion of one of them (F22) can no longer
			// shrink the trusted set: a restoration unions the intent with the
			// surviving records and refuses anything it cannot cover.
			//
			// The intent carries each obligation's pinned oracle AND predicate
			// contract, so it can only ever REQUIRE work — a bare obligation name
			// list cannot re-authorize a replaced predicate or oracle.
			try {
				recordProductExecutableObligationSetIntent(sessionsDir, sessionId, {
					sessionId,
					obligations: executableVerificationAdmissions.map((admission) => ({
						itemId: admission.itemId,
						oracleDigest: admission.oracleDigest,
						contractDigest: productExecutableObligationContractDigest(admission),
					})),
				})
			} catch (error) {
				const detail = error instanceof Error ? error.message : String(error)
				requirement.set(sessionId, {
					required: true,
					reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
				})
				Logger.error(
					`[TWL] refusing to admit session ${sessionId}: the host's complete mandatory executable authorization set could not be recorded durably (${detail})`,
				)
				disposeTaskWorkLedgerBinding(sessionId, applicabilityOwnership)
				throw new Error(
					`the host's complete mandatory executable authorization set could not be recorded durably (${detail})`,
				)
			}
			/** Position of the obligation whose commitment is about to be attempted. */
			let commitPosition = 0
			for (const admission of executableVerificationAdmissions) {
				const recordScope = executableObligationRecordScope(sessionId, admission.itemId)
				// ACT-CLINEMM-DEV-02A-C3-C2 (C3-C2, W1/D03/D04) — THE PER-OBLIGATION
				// RECORD-WRITE BOUNDARY, INJECTABLE.
				//
				// The incumbent `beforeObligationCommit` seam runs AFTER this record
				// exists, so it cannot express "the durable write for THIS obligation
				// failed before its record existed". This seam runs BEFORE the write,
				// which is exactly the fresh-record-write boundary D03/D04 measure.
				try {
					input.beforeObligationRecord?.({ itemId: admission.itemId, index: commitPosition })
				} catch (error) {
					const detail = error instanceof Error ? error.message : String(error)
					requirement.set(sessionId, {
						required: true,
						reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
					})
					Logger.error(
						`[TWL] refusing to admit session ${sessionId}: the durable authorization record for the host-authorized executable obligation "${admission.itemId}" could not be written (${detail}); the complete intent is durable, so the partial state must not activate`,
					)
					disposeTaskWorkLedgerBinding(sessionId, applicabilityOwnership)
					throw new Error(
						`the host-authorized executable obligation "${admission.itemId}" could not be recorded durably (${detail})`,
					)
				}
				try {
					recordProductExecutableObligationAuthorization(sessionsDir, recordScope, {
						itemId: admission.itemId,
						oracleDigest: admission.oracleDigest,
						contractDigest: productExecutableObligationContractDigest(admission),
						// ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3/F41): the OWNING
						// session travels with the record, so a pathname that is also
						// another session's singular scope is never ambiguous.
						recordSessionId: sessionId,
					})
				} catch (error) {
					const detail = error instanceof Error ? error.message : String(error)
					requirement.set(sessionId, {
						required: true,
						reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
					})
					Logger.error(
						`[TWL] refusing to admit session ${sessionId}: the host-authorized executable obligation "${admission.itemId}" could not be recorded durably (${detail})`,
					)
					disposeTaskWorkLedgerBinding(sessionId, applicabilityOwnership)
					throw new Error(
						`the host-authorized executable obligation "${admission.itemId}" could not be recorded durably (${detail})`,
					)
				}
				// ACT-CLINEMM-DEV-02A-C2 (C2, W3.4) — THE B3 BOUNDARY, INJECTABLE.
				//
				// The durable authorization for THIS obligation is now recorded and
				// the ledger commitment for it has not started. A failure here is the
				// exact partial state B3 names, and it must not activate: the binding
				// is disposed and the activation refused, through the INCUMBENT
				// commitment-failure classification.
				//
				// ACT-CLINEMM-DEV-02A-C3-C3 (C3-C3, W5/I20) — CORRECTION OF THE
				// PREDECESSOR'S DESCRIPTION OF THIS (SECOND AND LATER) BOUNDARY.
				//
				// The wording above describes ONLY `index === 0`, where nothing has been
				// committed yet. For every LATER index this seam runs AFTER the PREVIOUS
				// obligations were both recorded AND COMMITTED, so the state observed at
				// `index === 1` is: N records durable, N obligations ALREADY PRESENT in
				// the authoritative persisted ledger, and only THIS obligation
				// recorded-but-uncommitted. I20 measures that state directly (the durable
				// sidecar carries the earlier obligation with assurance
				// `executable_verification` before any restoration is attempted). The
				// distinction is load-bearing: the interruption is NOT "nothing is
				// committed yet", because the ledger already OWES the earlier
				// obligations — which is exactly why a subset or a no-input restoration
				// must be refused rather than treated as a fresh admission.
				try {
					input.beforeObligationCommit?.({ itemId: admission.itemId, index: commitPosition })
				} catch (error) {
					const detail = error instanceof Error ? error.message : String(error)
					requirement.set(sessionId, {
						required: true,
						reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
					})
					Logger.error(
						`[TWL] refusing to admit session ${sessionId}: the ledger commitment for the host-authorized executable obligation "${admission.itemId}" could not be attempted (${detail}); its durable authorization is recorded, so the partial state must not activate`,
					)
					disposeTaskWorkLedgerBinding(sessionId, applicabilityOwnership)
					throw new Error(
						`the host-authorized executable obligation "${admission.itemId}" could not be committed (${detail})`,
					)
				}
				commitPosition += 1
				const committedModel = binding.coordinator.model() as unknown as Record<string, unknown>
				const committedItems = Array.isArray(committedModel.items)
					? (committedModel.items as Array<Record<string, unknown>>)
					: []
				if (committedItems.some((item) => item.itemId === admission.itemId)) continue
				const admitted = await binding.coordinator.proposeBreakdown("root", [
					{
						itemId: admission.itemId,
						title: admission.title,
						verificationCondition: admission.verificationCondition,
						// The HOST decided the assurance class at admission; the model
						// never declares it.
						assuranceRequirement: TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
					},
				])
				if (admitted.kind === "refused" || admitted.kind === "commit_failed") {
					const detail = "violation" in admitted ? admitted.violation : admitted.kind
					requirement.set(sessionId, {
						required: true,
						reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
					})
					Logger.error(
						`[TWL] refusing to admit session ${sessionId}: the host-authorized executable obligation "${admission.itemId}" could not be committed (${detail})`,
					)
					disposeTaskWorkLedgerBinding(sessionId, applicabilityOwnership)
					throw new Error(
						`the host-authorized executable obligation "${admission.itemId}" could not be committed (${detail})`,
					)
				}
			}
		}
		if (executableVerificationAdmission !== null) {
			// A NULL BINDING HAS NOTHING TO COMMIT INTO. The ledger was not opened for
			// this session at all, so there is no committed model to extend and no
			// obligation to enforce: the activation is refused rather than pretending a
			// mandatory requirement was established.
			if (binding === null) return null
			try {
				// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A2
				// (DEV-04-C1-A2, W1) — THE AUTHORIZATION IS RECORDED FIRST, AND A
				// PERSISTENCE FAILURE REFUSES THE ACTIVATION.
				//
				// Two defects are closed by this ordering:
				//
				//   1. the record used to be written AFTER the commit and its
				//      failure was swallowed, so "the authorization could not be
				//      written" silently degraded into "the next admission
				//      authorizes afresh";
				//   2. a record written only after the commit would leave a
				//      committed obligation with NO durable authorization when the
				//      process died in between — a restored session that the
				//      admission decision must then refuse forever.
				//
				// Recording FIRST makes an interrupted initialization carry the
				// oracle it authorized, so a substituted oracle can never be
				// authorized later. A failed write disposes the binding and
				// refuses: the session is not admitted as an obligation-bearing
				// task at all.
				try {
					recordProductExecutableObligationAuthorization(sessionsDir, sessionId, {
						itemId: executableVerificationAdmission.itemId,
						oracleDigest: executableVerificationAdmission.oracleDigest,
						contractDigest: productExecutableObligationContractDigest(executableVerificationAdmission),
						// ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3/F41): the legacy
						// singular record also carries its owning session.
						recordSessionId: sessionId,
					})
				} catch (error) {
					const detail = error instanceof Error ? error.message : String(error)
					requirement.set(sessionId, {
						required: true,
						reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
					})
					Logger.error(
						`[TWL] refusing to admit session ${sessionId}: the host-authorized executable obligation "${executableVerificationAdmission.itemId}" could not be recorded durably (${detail})`,
					)
					disposeTaskWorkLedgerBinding(sessionId, applicabilityOwnership)
					throw new Error(
						`the host-authorized executable obligation "${executableVerificationAdmission.itemId}" could not be recorded durably (${detail})`,
					)
				}
				const committed = binding.coordinator.model() as unknown as Record<string, unknown>
				const committedItems = Array.isArray(committed.items) ? (committed.items as Array<Record<string, unknown>>) : []
				if (!committedItems.some((item) => item.itemId === executableVerificationAdmission.itemId)) {
					const admitted = await binding.coordinator.proposeBreakdown("root", [
						{
							itemId: executableVerificationAdmission.itemId,
							title: executableVerificationAdmission.title,
							verificationCondition: executableVerificationAdmission.verificationCondition,
							// The HOST decided the assurance class at admission; the model
							// never declares it.
							assuranceRequirement: TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
						},
					])
					if (admitted.kind === "refused" || admitted.kind === "commit_failed") {
						// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A1
						// (DEV-04-C1-A1, W2, F3) — MANDATORY ADMISSION FAILURE IS
						// FAIL-CLOSED.
						//
						// Failing to CREATE an obligation is not the same as
						// ENFORCING an unfulfilled one. Returning the binding here
						// would let a session that the host configured to require a
						// specific executable obligation continue with no such
						// obligation committed — a silent downgrade of a mandatory
						// requirement. The binding is therefore disposed and the
						// activation is refused.
						const detail = "violation" in admitted ? admitted.violation : admitted.kind
						requirement.set(sessionId, {
							required: true,
							reason: TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
						})
						Logger.error(
							`[TWL] refusing to admit session ${sessionId}: the host-authorized executable obligation "${executableVerificationAdmission.itemId}" could not be committed (${detail})`,
						)
						disposeTaskWorkLedgerBinding(sessionId, applicabilityOwnership)
						throw new Error(
							`the host-authorized executable obligation "${executableVerificationAdmission.itemId}" could not be committed (${detail})`,
						)
					}
				}
				// THE AUTHORIZATION WAS ALREADY RECORDED ABOVE, BEFORE THE COMMIT
				// (DEV-04-C1-A2, W1): recording it here — after the obligation was
				// already in the ledger — left a committed obligation with no
				// durable authorization whenever the write failed or the process
				// died in between.
			} catch (error) {
				if (error instanceof Error && error.message.startsWith("the host-authorized executable obligation")) throw error
				Logger.warn(
					`[TWL] the host-authorized executable obligation could not be admitted for session ${sessionId}: ${
						error instanceof Error ? error.message : String(error)
					}`,
				)
			}
		}
		return binding
	} catch (error) {
		// No silent fallback: an opted-in task and an already-initialized task
		// both have no authorized substitute for the ledger.
		throw new Error(
			`[TWL] refusing to execute session ${sessionId}: its work ledger is unavailable (${
				error instanceof Error ? error.message : String(error)
			})`,
		)
	}
}

export interface TWLRoundObservation {
	/**
	 * The runtime's OWN identity for this chargeable round.
	 *
	 * A duplicated or replayed identity is not charged twice; the kernel owns that
	 * check. Callers must not invent a fresh id per observation merely to make a
	 * replay look new.
	 */
	readonly roundId: string
	/**
	 * The item that owned the execution quantum when the round STARTED.
	 *
	 * A delayed observation must NOT be attributed to whatever item happens to be
	 * active when it arrives, so the owner is required and validated.
	 */
	readonly itemId: string
}

/**
 * What charging a round actually did.
 *
 * Returned (never swallowed) so the production boundary can CONSUME the
 * committed effect: a `yield_to_parent` is the scheduling boundary, and a caller
 * that discarded it would leave the quantum silently expired.
 */
export interface TWLRoundDisposition {
	readonly charged: boolean
	/**
	 * True only when this observation DURABLY advanced the item's quantum.
	 *
	 * A replayed/duplicate round identity is accepted by the kernel and produces
	 * no effect (`charged: true`, `quantumAdvanced: false`), so a caller can
	 * never mistake a replay for new quantum.
	 */
	readonly quantumAdvanced?: boolean
	readonly reason: string
	readonly effect?: TWLEffectJson
	readonly revision?: number
}

/**
 * ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01-AMENDMENT-01 (W1) —
 * HOST-OWNED CONTINUATION OF ELIGIBLE WORK, BOUNDED.
 *
 * The live state was: a mandatory ROOT obligation outstanding,
 * `activeItemId === null`, ordinary model/runtime execution continuing, and ZERO
 * charged rounds across 22 invocations. The previous repair closed only the
 * BOOTSTRAP case (an unstarted root, no charged round yet), so its guard
 * `chargedRoundIds.length > 0` made every state after the FIRST quantum expiry
 * permanently ownerless: the model could keep issuing ordinary engineering turns
 * forever and never be charged, simply by never selecting.
 *
 * No-active-item states, classified:
 *
 *   LEGITIMATE (never touched here):
 *     - the ledger is suspended (explicit resume required);
 *     - the ledger is terminal;
 *     - an item is awaiting verification (the host owes that verdict);
 *     - eligible work is blocked on unresolved prerequisites;
 *     - the bounded scheduling grace after a boundary has not elapsed.
 *
 *   ILLEGITIMATE (repaired here):
 *     - eligible mandatory engineering work is outstanding, no item owns the
 *       quantum, and the MODEL has had the full grace to choose without doing so.
 *       Unbounded, this lets the runtime execute forever unaccounted.
 *
 * The repair is BOUNDED CONTINUATION through the EXISTING kernel transition
 * (`select_item`) — no second scheduler, no new lifecycle state, no reducer:
 *
 *   - it never fires during the grace (`TWL_SCHEDULING_GRACE_TURNS` ordinary
 *     turns from the moment the boundary was observed), so the model's own
 *     decomposition and selection always win;
 *   - it never fires while an item is active, so a valid model choice is never
 *     preempted;
 *   - it never resumes suspended, terminal, blocked or awaiting-verification
 *     work — only items the kernel already considers engineering-eligible;
 *   - a boundary is acted on AT MOST ONCE: a refused or failed continuation is
 *     never retried within the same boundary;
 *   - `select_item` resets the quantum, so continuation is accounting — never
 *     completion, never abandonment, never withdrawal.
 */

/** Ordinary turns the MODEL keeps scheduling authority after a boundary. */
const TWL_SCHEDULING_GRACE_TURNS = 3

/** Item states from which the kernel permits a fresh selection. */
const TWL_CONTINUABLE_STATES: readonly string[] = ["pending", "in_progress"]

/** Dispositions that count as a resolved dependency. */
const TWL_DISPOSED_STATES: readonly string[] = ["verified", "attested", "withdrawn"]
/**
 * The one deterministically chosen item the host may continue.
 *
 * Pure and deliberately conservative: an item is a candidate only when the
 * KERNEL would accept it (`select_item` re-checks every condition, so this is
 * not a second authority) — continuable state, no blockers, no unresolved
 * dependency, no outstanding verification request. Candidates are preferred in
 * the order the MODEL last expressed intent (a checkpoint or a next action),
 * then the root, then declared order, so continuation follows demonstrated work
 * instead of an arbitrary host policy.
 */
export function selectContinuationTarget(model: TWLSnapshotJson): string | null {
	const byId = new Map(model.items.map((item) => [item.itemId, item]))
	const eligible = (item: TWLWorkItemJson): boolean => {
		if (!TWL_CONTINUABLE_STATES.includes(item.state)) return false
		if (item.blockers.length > 0) return false
		if (item.pendingRequestRevision !== null) return false
		for (const dependency of item.dependencies) {
			const target = byId.get(dependency)
			if (target !== undefined && !TWL_DISPOSED_STATES.includes(target.state)) return false
		}
		return true
	}
	const candidates = model.items.filter(eligible)
	if (candidates.length === 0) return null
	// A DECOMPOSED root is a container: its own condition is verifiable only once
	// its children are dispositioned, so continuing the root while eligible
	// children are outstanding would charge the container instead of the work the
	// model decomposed. Children are preferred for exactly that reason — this is
	// the model's own decomposition being continued, not a host policy choice.
	const rootEligible = candidates.find((item) => item.itemId === "root")
	const children = candidates.filter((item) => item.itemId !== "root")
	const preferred = children.length > 0 ? children : rootEligible === undefined ? [] : [rootEligible]
	if (preferred.length === 0) return null
	const intended = preferred.find((item) => item.checkpoint !== null || item.nextAction !== null)
	if (intended !== undefined) return intended.itemId
	return preferred[0].itemId
}

/**
 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W1.2) — WHY there is no
 * continuation target.
 *
 * `selectContinuationTarget` answers WHAT can continue. It cannot answer
 * WHETHER the absence of a target means the ownerless episode is exhausted,
 * and treating every `null` as exhaustion is the one thing the correction must
 * not do: an unstarted ledger, a ledger whose every obligation is already
 * dispositioned and a ledger awaiting a host verdict all also produce `null`,
 * and none of them is an exhausted scheduling episode.
 *
 * The classification uses ONLY facts the kernel already committed — item
 * state, blockers, dependencies are the kernel's own eligibility inputs, and
 * `pendingRequestRevision` is its own verification-request identity. It adds no
 * target-classification subsystem: it is a projection of existing state.
 *
 *   - `continuation_available`     — a target exists (the caller never needs
 *                                    this value, but the classifier stays
 *                                    total);
 *   - `initialization_permitted`   — the ledger holds no obligation yet, so
 *                                    decomposition/initialization is still a
 *                                    legitimate scheduling opportunity;
 *   - `completion_authorized`      — every obligation is dispositioned, so the
 *                                    existing completion authority decides;
 *   - `owned_wait`                 — an outstanding obligation awaits a HOST
 *                                    verification verdict, so required result
 *                                    consumption is owed and is preserved;
 *   - `no_admissible_successor`    — outstanding, un-suspended, non-terminal
 *                                    work exists, nothing awaits a verdict,
 *                                    and NO item is admissible. This is the
 *                                    ONLY case in which the exhausted episode
 *                                    is positively established.
 */
export type TWLNoContinuationTargetClass =
	| "continuation_available"
	| "initialization_permitted"
	| "completion_authorized"
	| "owned_wait"
	| "no_admissible_successor"

export function classifyNoContinuationTarget(model: TWLSnapshotJson): TWLNoContinuationTargetClass {
	if (selectContinuationTarget(model) !== null) return "continuation_available"
	if (model.items.length === 0) return "initialization_permitted"
	const outstanding = model.items.filter((item) => !TWL_DISPOSED_STATES.includes(item.state))
	if (outstanding.length === 0) return "completion_authorized"
	if (outstanding.some((item) => item.pendingRequestRevision !== null)) return "owned_wait"
	return "no_admissible_successor"
}

/**
 * Record the COMMITTED ownership observed at this boundary.
 *
 * ACT-CLINEMM-TWL-FAILED-VERIFICATION-OWNERSHIP-RECOVERY-01 (W4). A boundary is
 * closed by the FACT that an item took the quantum, and that fact must be
 * recorded wherever it is observed — not only at the next `ensure` call.
 *
 * The distinction is load-bearing. A host continuation commits INSIDE the turn
 * (at `ensure`), and the same turn's model tool call can immediately release the
 * quantum again — `request_verification` clears the active slot by contract. If
 * closing the boundary were only derived from a LATER turn's observation, that
 * sequence would leave `continuationAttempted` set for the rest of the session,
 * and every subsequent boundary would be silently denied its one permitted
 * continuation: permanent ownerlessness produced by a CORRECT model action.
 *
 * Observing the committed ownership cannot become a scheduler: it only records
 * that ownership exists, and the attempt flag is still attempted at most once
 * per ownerless period.
 */
function observeCommittedOwnership(sessionId: string): void {
	const state = schedulingState(sessionId)
	if (state.ownerlessTurns > 0) state.boundaryOrdinal += 1
	state.ownerlessTurns = 0
	state.ownerlessObservations.clear()
	state.continuationAttempted = false
	state.noContinuationTarget = false
	// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.10): an item
	// taking the quantum closes the boundary, so the continuation RE-DRIVE is
	// cleared with the rest of the boundary state — a new boundary may
	// discharge its own continuation exactly once.
	state.continuationReDriven = false
}

/**
 * ACT-CLINEMM-INITIAL-WORK-ALLOCATION-DETERMINISM-01 (IWAD-01, W3) —
 * DETERMINISTIC INITIAL WORK ALLOCATION THROUGH THE INCUMBENT ELM TRANSITION.
 *
 * `AgentRuntime.executeToolCalls` prepares EVERY call in a response (running
 * `beforeTool` admission) BEFORE dispatching any of them, so an ordinary
 * work-plane command in a fresh task's FIRST response is judged against an
 * OWNERLESS ledger and refused. `ensureInitialSchedulingOwner` establishes a
 * host-owned owner, but only AFTER `TWL_SCHEDULING_GRACE_TURNS` ownerless
 * turns, which cannot help a first response that already proposes work.
 *
 * This is NOT a second scheduler (the target is committed by the SAME
 * `coordinator.selectItem` -> `select_item` kernel transition; the kernel
 * remains the sole eligibility/allocation authority) and NOT an admission
 * exception (the work-plane guard is untouched). The candidate set mirrors the
 * kernel's own `eligibilityRefusal` inputs, so a disagreement can only cause a
 * REFUSAL, never an unauthorized allocation.
 *
 * Uniqueness is the WHOLE contract: there is deliberately NO root, order or
 * name preference. Two or more candidates is AMBIGUOUS and stays with the
 * incumbent model-directed selection path.
 */
export type TWLInitialAllocationDecision =
	| { readonly kind: "unique"; readonly itemId: string }
	| { readonly kind: "ambiguous"; readonly eligible: number }
	| { readonly kind: "no_eligible_candidate" }

/**
 * ACT-CLINEMM-IWAD-01-C4 (W1) — THE EXACT INITIALIZATION TRANSITION IDENTITY.
 *
 * `Transition.initialize` commits revision 1 with
 * `lastTransitionId = transitionIdFor sessionId 1 "initialize"`; `advance`
 * (every ordinary transition) and `restoreSnapshot` both stamp their OWN
 * operation identity at THEIR revision. The initialization image is therefore
 * a COMMITTED FACT: no other reachable transition can leave
 * `sessionId:1:initialize` in `lastTransitionId`.
 *
 * Bound to the ledger's own `sessionId` AND to the revision, so a foreign
 * session, a different revision, or a bare `initialize` SUFFIX never matches.
 */
export function initialLedgerTransitionId(sessionId: string): string {
	return `${sessionId}:1:initialize`
}

/**
 * Whether committed state is a GENUINE initialization opportunity.
 *
 * ACT-CLINEMM-IWAD-01-C4 (W1): CORRECTION OF A PROVEN CORRESPONDENCE DEFECT.
 * The predecessor required every committed item to be `pending`, which the
 * REAL Elm initialization image can never satisfy: `Transition.rootItem`
 * seeds the immutable coordinating root in `in_progress` (root engineering
 * state and allocation OWNERSHIP are distinct facts — an unowned root is
 * still `in_progress`). The predicate therefore refused the genuine fresh
 * ledger, and the deterministic initial allocation never ran.
 *
 * The discriminating committed facts are now the EXACT initialization
 * transition identity (`sessionId:1:initialize`) together with the root
 * lineage the kernel builds, so the accepted domain is the genuine
 * initialization image and NOTHING else:
 *
 *   - a RESTORED image is `suspended` and carries `:<rev>:restore_snapshot`
 *     (including a restore that lands on revision 1);
 *   - a RESUMED one carries `:<rev>:resume` at a revision above 1;
 *   - a SELECTED / YIELDED / EXPIRED / RENEWED one has advanced past revision
 *     1 and/or left a charged-round, yield, expiry or renewal trace.
 *
 * Judged EXCLUSIVELY from COMMITTED state. Ownerless state ALONE stays
 * deliberately insufficient, and `revision === 1` alone is NOT sufficient
 * either: the transition identity is what separates the initialization image
 * from a restore at the same revision.
 */
export function isGenuineInitialLedgerState(model: TWLSnapshotJson): boolean {
	if (model.status.kind !== "initialized") return false
	if (model.suspended) return false
	if (model.activeItemId !== null) return false
	if (model.quantum.roundsUsed > 0) return false
	// The exact INITIALIZATION transition, bound to this ledger's session and
	// to revision 1. A restore at revision 1 stamps `:1:restore_snapshot`, so
	// `revision === 1` alone can never qualify.
	if (typeof model.sessionId !== "string" || model.sessionId.length === 0) return false
	if (model.revision !== 1) return false
	if (model.lastTransitionId !== initialLedgerTransitionId(model.sessionId)) return false
	type CommittedItem = (typeof model.items)[number]
	let root: CommittedItem | undefined
	for (const item of model.items) {
		if (item.itemId === "root") {
			if (root !== undefined) return false
			root = item
		}
	}
	// `Transition.initialize` always seeds the root: without it the image is
	// not an initialization image.
	if (root === undefined) return false
	if (root.parentItemId !== null) return false
	// The AUTHORIZATION SHAPE EXCEPTION: the coordinating root is seeded
	// `in_progress` by `rootItem`. This is a shape fact about the
	// initialization image, never a selection preference.
	if (root.state !== "in_progress") return false
	for (const item of model.items) {
		// `pending` is the only state that has never held the quantum: taking
		// it commits `in_progress`, so a relinquished allocation is never
		// `pending` again. Every admitted initial spec is built `pending` by
		// `buildItem`.
		if (item !== root && item.state !== "pending") return false
		if (item.chargedRoundIds.length > 0) return false
		if (item.yieldCount > 0) return false
		if ((item.expiryCount ?? 0) > 0) return false
		if ((item.renewalCount ?? 0) > 0) return false
	}
	return true
}

/**
 * The ONE unambiguously eligible initial candidate, or a truthful refusal.
 *
 * Eligibility mirrors the kernel's `eligibilityRefusal`: continuable state, no
 * committed blockers, no outstanding verification request, no unresolved
 * dependency. A dependency naming an item that is NOT in the snapshot is
 * treated as UNRESOLVED (fail-closed): an initial allocation must never guess.
 */
export function selectUniqueInitialTarget(model: TWLSnapshotJson): TWLInitialAllocationDecision {
	const byId = new Map(model.items.map((item) => [item.itemId, item]))
	const eligible = model.items.filter((item) => {
		if (!TWL_CONTINUABLE_STATES.includes(item.state)) return false
		if (item.blockers.length > 0) return false
		if (item.pendingRequestRevision !== null) return false
		for (const dependency of item.dependencies) {
			const target = byId.get(dependency)
			if (target === undefined || !TWL_DISPOSED_STATES.includes(target.state)) return false
		}
		return true
	})
	if (eligible.length === 0) return { kind: "no_eligible_candidate" }
	if (eligible.length > 1) return { kind: "ambiguous", eligible: eligible.length }
	return { kind: "unique", itemId: eligible[0].itemId }
}

/**
 * Establish the initial owner through the INCUMBENT transition when — and only
 * when — committed state ALREADY determines it.
 *
 * BOUNDED BY CONSTRUCTION:
 *   - gated by the `iwad-initial-allocation-determinism` capability, whose own
 *     qualified operating mode this implements;
 *   - considered AT MOST ONCE per activation: a refusal is never retried, so
 *     this can never become a polling scheduler;
 *   - every non-unique outcome returns WITHOUT touching committed state, so
 *     ambiguous / empty / unknown cases keep the incumbent behaviour exactly.
 */
async function ensureInitialWorkAllocation(sessionId: string, binding: TaskWorkLedgerSessionBinding): Promise<void> {
	const state = schedulingState(sessionId)
	if (state.initialAllocationAttempted) return
	if (!resolveIwadInitialAllocationEnabled()) return
	let model: TWLSnapshotJson
	try {
		model = binding.coordinator.model()
	} catch {
		// An unreadable ledger establishes NOTHING: fail closed.
		return
	}
	// Not a genuine initialization opportunity: the ordinary lifecycle (a valid
	// owner, suspension, terminal state, or a resumed/relinquished allocation)
	// governs, untouched.
	if (!isGenuineInitialLedgerState(model)) return
	const decision = selectUniqueInitialTarget(model)
	// The initialization boundary is considered ONCE, whatever the outcome.
	state.initialAllocationAttempted = true
	if (decision.kind !== "unique") {
		// AMBIGUOUS / NONE: preserve the incumbent model-directed selection and
		// the incumbent blocker / terminal paths. Nothing is committed.
		Logger.log(
			`[TWL] IWAD initial allocation not determined by committed state (${decision.kind}); the incumbent selection path stands`,
		)
		return
	}
	const outcome = await binding.coordinator.selectItem(decision.itemId, { runtimeOwnedScheduling: true })
	if (outcome.kind === "committed") {
		// The host now owns the quantum, committed through the KERNEL. Publish
		// the fact so the model is told who owns the execution.
		state.notice = {
			kind: "host_continuation",
			itemId: decision.itemId,
			disposition: outcome.effect.kind,
			revision: outcome.model.revision,
			engineeringRevision: binding.coordinator.engineeringRevisionValue(),
		}
		observeCommittedOwnership(sessionId)
		Logger.log(`[TWL] IWAD committed the unique initial allocation to ${decision.itemId}`)
		return
	}
	// FAIL CLOSED: the kernel refused the transition. No ownership is claimed,
	// no work is dispatched under anticipated ownership, and no retry occurs.
	Logger.log(`[TWL] IWAD initial allocation was not committed (${describeOutcome(outcome)})`)
}

async function ensureInitialSchedulingOwner(
	sessionId: string,
	binding: TaskWorkLedgerSessionBinding,
	/** The runtime's own turn ordinal; 1 is the first ordinary model turn. */
	iteration: number,
	/** The runtime's own run identity; `iteration` restarts at 1 in every run. */
	runId?: string,
): Promise<void> {
	if (!Number.isFinite(iteration) || iteration < 1) return
	const state = schedulingState(sessionId)
	const model = binding.coordinator.model()
	if (model.status.kind !== "initialized") return
	if (model.suspended) return
	if (model.activeItemId !== null) {
		// The MODEL owns the quantum: close the boundary and never preempt it.
		observeCommittedOwnership(sessionId)
		return
	}
	const target = selectContinuationTarget(model)
	if (target === null) {
		const classification = classifyNoContinuationTarget(model)
		if (classification !== "no_admissible_successor") {
			// LEGITIMATE no-target state (initialization still permitted, every
			// obligation already dispositioned, or a host verdict owed). Nothing
			// eligible is resumed by scheduling and the allowance is preserved
			// exactly as before: no exhaustion is inferred from an absence that
			// another authority already explains.
			state.ownerlessTurns = 0
			state.ownerlessObservations.clear()
			state.noContinuationTarget = false
			return
		}
		// POSITIVELY ESTABLISHED: the episode has no admissible successor. The
		// allowance is NOT replenished merely because no target exists — the
		// boundary stays open and keeps being observed, and no continuation
		// attempt is fabricated to satisfy a predicate (`no target found` is
		// not `continuation attempted`).
	}
	// A boundary begins when the quantum becomes ownerless and ends when an item
	// takes it. The elapsed grace is a COUNT of ordinary turns observed with the
	// boundary open (W4): assigning it a durable revision was wrong — a checkpoint
	// made DURING the grace is progress, not a new boundary — and measuring it in
	// the runtime's raw `iteration` was also wrong, because that ordinal restarts
	// at 1 for every `execute()`, so a boundary observed in an earlier run could
	// never elapse again. A count is run-independent and cannot be escaped by
	// staying busy, because only an owner stops it.
	//
	// ACT-CLINEMM-TWL-FVOR-01 (Q1): the count must advance once per OBSERVATION,
	// not once per DELIVERY. A turn's identity is the runtime's own
	// `(runId, iteration)` pair — the same pair that identifies a chargeable
	// round — and the delivery contract is per-LISTENER, so the same event really
	// can arrive twice (two live subscriptions over one local runtime). A repeat
	// of an identity already counted by THIS boundary is therefore not a second
	// ordinary turn: it grants no additional grace and triggers no attempt, and
	// the previous delivery already evaluated this exact observation. Without a
	// run identity there is no identity to conserve, so behaviour is unchanged
	// for callers that cannot supply one.
	const observationId = typeof runId === "string" && runId.length > 0 ? `${runId}#${iteration}` : null
	if (observationId !== null && !state.continuationAttempted) {
		if (state.ownerlessObservations.has(observationId)) return
		state.ownerlessObservations.add(observationId)
	}
	if (state.ownerlessTurns === 0) state.continuationAttempted = false
	state.ownerlessTurns += 1
	// Bootstrap only: a checkpoint of the unowned root is the model DEMONSTRATING
	// that the root is its work, so the bootstrap grace ends (the same behaviour
	// the incumbent bootstrap had). Later boundaries always take the full grace,
	// which is what lets the scheduling notice reach the model first.
	const root = model.items.find((item) => item.itemId === "root")
	const bootstrapIntent = state.boundaryOrdinal === 0 && target === "root" && root !== undefined && root.checkpoint !== null
	const grace = bootstrapIntent ? 0 : TWL_SCHEDULING_GRACE_TURNS
	if (state.ownerlessTurns <= grace) return
	if (target === null) {
		// NO ADMISSIBLE SUCCESSOR (W1.3): the allowance is exhausted and there is
		// nothing the kernel would accept. NOTHING is attempted — no continuation
		// is fabricated, no item is selected and no obligation is touched. The
		// truthful fact is published instead, so an existing consumer can decide
		// without the host inventing an attempt.
		if (!state.noContinuationTarget) {
			state.noContinuationTarget = true
			// Bounded by construction: once the fact is latched the count is no
			// longer consulted for this boundary, so the identity set is dropped
			// rather than grown for the rest of the episode.
			state.ownerlessObservations.clear()
			Logger.log(
				`[TWL] no admissible scheduling successor for session ${sessionId} after ${state.ownerlessTurns} unaccounted turn(s); no continuation was attempted`,
			)
		}
		return
	}
	if (state.continuationAttempted) {
		// NO RETRY inside one boundary: an automatic attempt the kernel or the
		// commit path refused is reported once and never repeated.
		return
	}
	// ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (CPB01-C01 — SAME-
	// ACTIVATION SUCCESSOR ELIGIBILITY).
	//
	// The stale no-admissible-successor fact is cleared at the AUTHORITATIVE
	// read point (`observeTaskWorkLedgerControlPlaneExhaustion`), which re-reads
	// it against the LIVE selector on every observation. Reaching this point
	// therefore means the live state DOES have an admissible successor, so the
	// fact no longer holds and the ordinary ONE-permitted-attempt rule below
	// applies unchanged. Nothing is fabricated: the target is the production
	// selector's own choice and the attempt still has to be COMMITTED by the
	// kernel.
	state.continuationAttempted = true
	// Bounded by construction: once the ONE permitted attempt for this boundary
	// has been made, no scheduling decision depends on the count any more, so the
	// identity set is dropped rather than grown for the life of the boundary.
	state.ownerlessObservations.clear()
	const outcome = await binding.coordinator.selectItem(target, { runtimeOwnedScheduling: true })
	if (outcome.kind === "committed") {
		// The host now owns the quantum. Publish the fact AND the token: the
		// continuation does not advance the mutation token, so a model proposal
		// formed against provider-visible state stays valid, and the notice
		// removes the remaining ambiguity about WHO owns the execution.
		state.notice = {
			kind: "host_continuation",
			itemId: target,
			disposition: outcome.effect.kind,
			revision: outcome.model.revision,
			engineeringRevision: binding.coordinator.engineeringRevisionValue(),
		}
		Logger.log(
			`[TWL] host-owned continuation selected "${target}" for session ${sessionId} after ${state.ownerlessTurns} unaccounted turn(s)`,
		)
		return
	}
	// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W2): the DEFERRED CONTINUATION
	// RE-DRIVE.
	//
	// Before this repair, a continuation attempt refused because the durable
	// state was AMBIGUOUS consumed the ONE permitted attempt for the boundary
	// and was never repeated. Combined with a coordinator that refused every
	// mutation while ambiguous (and nothing in production ever reconciling),
	// a transient storage failure therefore stranded the task: the outstanding
	// work could never be re-driven.
	//
	// The coordinator now recovers ITSELF (bounded, single-flight) when a
	// mutation hits an ambiguous durable state, so this attempt is refused
	// only if the recovery could not establish the outcome. When the refusal
	// is a RECOVERY-CLASSIFIED one, the continuation is RE-DRIVEN through its
	// EXISTING authority — the same host-owned scheduling boundary, the same
	// production selector's choice of target, the same ONE-permitted-attempt
	// discipline.
	//
	// The re-drive is still BOUNDED (one re-drive per boundary) and it does
	// NOT fabricate a continuation: the target is still the production
	// selector's choice and the attempt still has to be COMMITTED by the
	// kernel.
	//
	// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.10): THE
	// ACTUAL HOST-OWNED CONTINUATION RE-DRIVE.
	//
	// The predecessor stopped here: a continuation refused because the
	// durable state was ambiguous was reported as "remains blocked" and NOT
	// re-driven. Combined with the coordinator's EXHAUSTED automatic budget
	// (W2.8), that made the continuation unrecoverable: the storage fault
	// could be removed and the outstanding work could never be re-driven,
	// because the ONE permitted attempt for the boundary had already been
	// spent.
	//
	// The re-drive is now performed HERE, at the EXISTING boundary, with
	// EXACT ownership and SINGLE-DISCHARGE conservation:
	//
	//   - the target is still the production selector's choice, re-read
	//     against the RE-ESTABLISHED authoritative state (never fabricated);
	//   - the re-drive is attempted at most ONCE per boundary, so a single
	//     boundary discharges exactly one continuation attempt;
	//   - the continuation is committed ONLY by the kernel — a re-drive that
	//     does not take ownership does not take ownership;
	//   - the notice is published only when the continuation actually COMMITTED.
	//
	// The re-drive is re-attempted only while the coordinator still reports
	// an ambiguous durable state, and only through the SAME host-owned
	// scheduling authority. It never repeats a COMMITTED continuation.
	if (outcome.kind === "commit_failed" && binding.coordinator.needsReconciliation()) {
		// The durable state was still ambiguous when the attempt was made.
		// The coordinator's own bounded automatic recovery runs INSIDE that
		// call, so the ambiguity may already have been resolved by now — or
		// the budget may have been spent and the latch re-armed.
		//
		// The re-drive is therefore attempted through the SAME authority, and
		// the ONE-permitted-attempt discipline is respected by the fact that
		// this is the only re-drive for this boundary.
		if (!state.continuationReDriven) {
			state.continuationReDriven = true
			const redriveTarget = selectContinuationTarget(binding.coordinator.model())
			if (redriveTarget !== null) {
				const redriven = await binding.coordinator.selectItem(redriveTarget, { runtimeOwnedScheduling: true })
				if (redriven.kind === "committed") {
					// The re-drive TOOK OWNERSHIP. Exactly one continuation is
					// discharged for this boundary, and the fact is published
					// so the model learns who owns the execution.
					state.notice = {
						kind: "host_continuation",
						itemId: redriveTarget,
						disposition: redriven.effect.kind,
						revision: redriven.model.revision,
						engineeringRevision: binding.coordinator.engineeringRevisionValue(),
					}
					Logger.log(
						`[TWL] host-owned continuation re-drive selected "${redriveTarget}" for session ${sessionId} after ${state.ownerlessTurns} unaccounted turn(s)`,
					)
					return
				}
				Logger.log(
					`[TWL] host-owned continuation re-drive of "${redriveTarget}" for session ${sessionId} did not take ownership: ${describeOutcome(redriven)}`,
				)
				return
			}
		}
		// The durable state is still ambiguous AND the continuation could not
		// be re-driven. The classified blocked reason is reported instead.
		Logger.log(
			`[TWL] host-owned continuation of "${target}" for session ${sessionId} remains blocked: the durable ledger state is still ambiguous (${outcome.cause})`,
		)
		return
	}
	Logger.log(
		`[TWL] host-owned continuation of "${target}" did not take ownership for session ${sessionId}: ${describeOutcome(outcome)}`,
	)
}

/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): the RECOVERY EVIDENCE
 * publisher.
 *
 * It reuses the EXISTING consolidated Flight Recorder — exactly as the TWL
 * allocation shadow does — so no separate telemetry store is introduced and
 * no new wire field is required.
 *
 * The record establishes, from ONE bounded record:
 *
 *   - the FAILURE CLASSIFICATION (the persistence failure's cause and the
 *     classified outcome: applied / not_applied / unresolved);
 *   - the TASK/SESSION IDENTITY (sessionId, taskId, epoch);
 *   - the ATTEMPTED OPERATION IDENTITY (the operation tag that was
 *     interrupted), where available;
 *   - the LAST KNOWN AUTHORITATIVE REVISION (the committed revision);
 *   - the RECONCILIATION RESULT and the OPERATION OUTCOME;
 *   - the RETRY DISPOSITION (whether the interrupted mutation was re-driven,
 *     refused, or deliberately not replayed).
 *
 * WHILE STORAGE REMAINS UNAVAILABLE the status is exposed as TRUTHFUL
 * IN-MEMORY state (`recoveryStatus()`), and nothing claims that telemetry was
 * durably persisted: the Flight Recorder is itself in-memory and bounded, and
 * the record is only published once the outcome has been ESTABLISHED.
 */
function publishRecoveryEvidence(
	sessionId: string,
	taskId: string | undefined,
	outcome: "applied" | "not_applied" | "unresolved",
	detail: {
		readonly failureCause: string
		readonly operation: string | null
		readonly committedRevision: number
		readonly reconciliationResult: string
		readonly operationOutcome: string
		readonly retryDisposition: string
		readonly attempts: number
	},
): void {
	const epoch = currentEpochForSession(sessionId)
	if (epoch === undefined) {
		// The authoritative epoch was not resolved, so the receipt cannot be
		// attributed to an epoch-scoped capsule. It is NOT recorded with a
		// stand-in epoch.
		return
	}
	recordCompletionIncident({
		stage: "continuation",
		outcome: `twl_persistence_recovery:${outcome}`,
		sessionId,
		taskId,
		epoch,
		predicates: {
			// The classified persistence outcome.
			recoveryOutcome: outcome,
			// Whether the interrupted mutation may be re-driven. A COMMITTED
			// operation is never replayed.
			replaySafe: outcome === "not_applied",
			// Whether the durable state was re-established.
			durableStateReestablished: outcome !== "unresolved",
		},
		detail: {
			failureCause: detail.failureCause,
			attemptedOperation: detail.operation ?? "none",
			lastKnownAuthoritativeRevision: detail.committedRevision,
			reconciliationResult: detail.reconciliationResult,
			operationOutcome: detail.operationOutcome,
			retryDisposition: detail.retryDisposition,
			recoveryAttempts: detail.attempts,
		},
	})
}

/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4): the CONCISE USER-FACING
 * RECOVERY / BLOCKED REASON.
 *
 * It is exposed through the EXISTING task-status presentation (the
 * completion hold the model already reads), so no new surface is added.
 *
 * The reason names the ONE thing the operator needs to know: whether the
 * ledger is RECOVERING (the host is retrying automatically), whether the
 * outcome was ESTABLISHED, or whether it is BLOCKED (and on what). It never
 * asks the MODEL to repair harness-owned persistence state.
 */
export function taskWorkLedgerRecoveryStatus(sessionId: string | undefined): {
	readonly ambiguous: boolean
	readonly cause: string | null
	readonly outcome: "applied" | "not_applied" | "unresolved"
	readonly attempts: number
	readonly budgetExhausted: boolean
	readonly operation: string | null
	/**
	 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.17): is an
	 * interrupted mutation still OWED?
	 *
	 * While the durable state is ambiguous the host CANNOT claim that no
	 * work was lost, so a consumer reads this flag instead of inferring
	 * conservation from the absence of an error.
	 */
	readonly operationOwed: boolean
	readonly committedRevision: number
	readonly reason: string | null
} | null {
	if (!sessionId) return null
	const binding = registry.get(sessionId)
	if (!binding) return null
	const status = binding.coordinator.recoveryStatus()
	const committedRevision = binding.coordinator.model().revision
	if (!status.ambiguous) {
		return {
			ambiguous: false,
			cause: null,
			outcome: status.outcome,
			attempts: status.attempts,
			budgetExhausted: false,
			operation: status.operation,
			operationOwed: status.operationOwed,
			committedRevision,
			reason: null,
		}
	}
	// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.17): REMOVE
	// THE UNSUPPORTED NO-WORK-LOST CLAIM.
	//
	// The predecessor told the operator "no work has been lost" WHILE the
	// durable state was ambiguous. That claim was never established: the
	// interrupted candidate may or may not have reached the disk, and until
	// reconciliation proves one of the two the ledger is carrying an
	// obligation it cannot discharge on its own. Telling the operator that
	// nothing was lost is exactly the kind of unestablished conservation
	// claim that hides a real loss.
	//
	// The reason now states what IS established: the durable state is
	// ambiguous, and — when the interrupted mutation is still owed — that
	// the interrupted mutation is still owed and will be re-driven.
	const reason = status.budgetExhausted
		? `The durable ledger state is still ambiguous (${status.cause}) and the automatic recovery budget is exhausted. The ledger is BLOCKED until the storage fault is cleared; ` +
			(status.operationOwed
				? "the interrupted mutation is still owed and has not been discarded."
				: "no interrupted mutation is outstanding.")
		: `The durable ledger state is ambiguous (${status.cause}); the host is recovering it automatically. ` +
			(status.operationOwed
				? "The interrupted mutation is still owed and will be re-driven through its own request."
				: "No interrupted mutation is outstanding.")
	return {
		ambiguous: true,
		cause: status.cause,
		outcome: status.outcome,
		attempts: status.attempts,
		budgetExhausted: status.budgetExhausted,
		operation: status.operation,
		operationOwed: status.operationOwed,
		committedRevision,
		reason,
	}
}

/**
 * Feed one REAL runtime round observation into the ledger.
 *
 * Returns `null` when no ledger is attached (TWL-disabled sessions are
 * untouched). A refused charge (no active item, quantum owned by another item,
 * terminal ledger, ambiguous durable state) is returned and NOT retried:
 * repeated stagnation must not authorize unlimited execution.
 */
export async function recordTaskWorkLedgerRound(
	sessionId: string,
	observation: TWLRoundObservation,
): Promise<TWLRoundDisposition | null> {
	const binding = registry.get(sessionId)
	if (!binding) return null
	const committed = binding.coordinator.model()
	if (committed.activeItemId === null) {
		// The quantum expired (or nothing was selected). The runtime keeps
		// scheduling authority; no round is charged to a fabricated item.
		//
		// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: this is an OWNERLESS
		// runtime round — the round executed while NO item owned the quantum.
		// It is a RUNTIME observation, not ledger state: nothing is committed
		// for it, so it is counted in the host and never on the snapshot.
		noteOwnerlessRuntimeRound(sessionId, observation.roundId)
		return { charged: false, reason: "no_active_item" }
	}
	if (committed.activeItemId !== observation.itemId) {
		return {
			charged: false,
			reason: `quantum_owner_mismatch:${observation.itemId}!=${committed.activeItemId}`,
		}
	}
	const outcome = await binding.coordinator.recordRound(observation.itemId, observation.roundId)
	if (outcome.kind === "not_persisted") {
		// The kernel recognised the EXACT round identity already present in the
		// ledger: the observation was accepted, but it did NOT durably advance
		// the quantum. `quantumAdvanced` states that precisely, so no caller can
		// mistake a replay for new quantum.
		return {
			charged: true,
			quantumAdvanced: false,
			reason: outcome.effect.kind,
			effect: outcome.effect,
			revision: outcome.model.revision,
		}
	}
	if (outcome.kind === "committed") {
		// ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W3/W4).
		//
		// A COMMITTED `yield_to_parent` is the scheduling boundary: the quantum
		// expired and the item was returned to the parent as unfinished work.
		// The effect is retained so the runtime can CONSUME it at its next
		// ordinary model turn — a returned-and-discarded effect leaves the
		// quantum silently expired and the runtime executing under ownership the
		// ledger has withdrawn.
		//
		// Only a genuine COMMIT publishes. A refused charge or a failed
		// persistence acknowledgement publishes nothing, so a scheduling
		// transition is never advertised that the durable state did not take.
		if (outcome.effect.kind === "yield_to_parent") {
			const state = schedulingState(sessionId)
			state.notice = {
				kind: "quantum_expired",
				itemId: outcome.effect.itemId,
				disposition: outcome.effect.disposition,
				revision: outcome.model.revision,
				engineeringRevision: binding.coordinator.engineeringRevisionValue(),
				roundId: observation.roundId,
				// ACT-CLINEMM-R2-TWL-PRODUCTION-LIFECYCLE-CLOSURE-01 (W1.C).
				//
				// The kernel RESETS the quantum to `roundsUsed = 0` in the very
				// transition that emits `yield_to_parent` (it hands the item back
				// to the parent with a fresh quantum). Reading the count from the
				// POST-commit model therefore labelled an exhausted quantum as
				// `0/8`, i.e. it told the model that NO round had been charged when
				// in fact the last one had just expired the bound.
				//
				// The label is taken from the PRE-charge committed quantum that
				// this charge was applied to, so it names the round that actually
				// reached the boundary.
				roundsUsed: committed.quantum.roundsUsed + 1,
				roundLimit: committed.quantum.roundLimit,
			}
		}
		return {
			charged: true,
			quantumAdvanced: true,
			reason: outcome.effect.kind,
			effect: outcome.effect,
			revision: outcome.model.revision,
		}
	}
	return { charged: false, reason: describeOutcome(outcome) }
}

/**
 * Convert one canonical runtime event into a round observation.
 *
 * `turn-started` carries the runtime's own `iteration`, which IS its definition
 * of a chargeable round: one turn-started is one model round. The active item is
 * read from committed state at the same tick, so the observation is bound to the
 * quantum that actually owned the round.
 *
 * Returns the disposition so the caller can consume scheduling effects, and
 * RETAINS the in-flight charge so the next ordinary model turn can establish
 * exact accounting before it is dispatched.
 */
export function feedTaskWorkLedgerRuntimeRound(
	sessionId: string,
	iteration: number,
	/**
	 * The runtime's own run identity (`turn-started`'s `snapshot.runId`).
	 *
	 * `iteration` restarts at 1 for every run, so it cannot distinguish a new
	 * run's first round from a re-delivered event of the previous run's first
	 * round. The run identity can, and it is the only thing that can: it is the
	 * runtime's own boundary, not a host counter.
	 */
	runId?: string,
): TWLRoundDisposition | null | Promise<TWLRoundDisposition | null> {
	const binding = registry.get(sessionId)
	if (!binding) return null
	const state = schedulingState(sessionId)
	const pending = (async (): Promise<TWLRoundDisposition | null> => {
		// W3: establish an owner BEFORE charging. A turn that starts with no
		// scheduling owner would otherwise be accounted to nobody, and the model
		// could bypass execution accounting simply by never selecting.
		// ACT-CLINEMM-INITIAL-WORK-ALLOCATION-DETERMINISM-01 (IWAD-01): the
		// GENUINE INITIALIZATION boundary is considered FIRST, before the
		// ownerless-grace bookkeeping. When committed state already determines
		// the initial owner, the allocation is committed HERE — before the
		// model request this turn dispatches — so the model is never invited to
		// propose ordinary work under an ownership that does not exist yet.
		// In every other case (ambiguous, empty, unknown, already used,
		// suspended, terminal, resumed) this is a no-op and the incumbent path
		// below is unchanged.
		await ensureInitialWorkAllocation(sessionId, binding)
		await ensureInitialSchedulingOwner(sessionId, binding, iteration, runId)
		const active = binding.coordinator.model().activeItemId
		// Same-turn observation: a continuation committed by `ensure` above is
		// ownership NOW, even if the rest of this turn releases it again.
		if (active !== null) observeCommittedOwnership(sessionId)
		if (active === null) {
			// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the round executed
			// while NO item owned the quantum, so it is charged to nobody
			// and accounted to nobody — an OWNERLESS runtime round.
			//
			// This branch and the one in `recordTaskWorkLedgerRound` are
			// MUTUALLY EXCLUSIVE for a given round: the feed returns here
			// without delegating, and it only delegates when an owner
			// exists. So an ownerless round is counted exactly once, at the
			// round-feed boundary, and never twice.
			//
			// It is a RUNTIME observation, not ledger state: nothing is
			// committed for it, so it never appears on the snapshot.
			//
			// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W3): the
			// observation carries the round's IDENTITY, so a repeated delivery
			// of the same identity is recognised as the SAME ownerless round.
			noteOwnerlessRuntimeRound(sessionId, roundIdentity(sessionId, iteration, runId))
			return { charged: false, reason: "no_active_item" }
		}
		return await recordTaskWorkLedgerRound(sessionId, {
			// W3: the identity is scoped to this ACTIVATION and this RUN, because
			// the runtime's iteration counter restarts at 1 in every `execute()`.
			roundId: roundIdentity(sessionId, iteration, runId),
			itemId: active,
		})
	})()
	state.charge = pending
	void pending
		.catch(() => undefined)
		.then(() => {
			// Only the charge that is still CURRENT may be cleared; a later
			// turn's charge replaces it.
			if (state.charge === pending) state.charge = null
		})
	return pending
}

/** Hard bound on the rendered scheduling notice injected into the model turn. */
const TWL_SCHEDULING_NOTICE_MAX_CHARS = 900

function truncateNotice(value: string): string {
	const normalized = value.replace(/\s+/g, " ").trim()
	return normalized.length <= TWL_SCHEDULING_NOTICE_MAX_CHARS
		? normalized
		: `${normalized.slice(0, TWL_SCHEDULING_NOTICE_MAX_CHARS - 3)}...`
}

/**
 * Consume the committed scheduling effect at the runtime's next ordinary model
 * turn.
 *
 * SEMANTICS (W4):
 *
 *   - quantum expiry is NOT completion, NOT abandonment, NOT cancellation, and
 *     it does NOT withdraw engineering scope: the item stays outstanding;
 *   - the notice only INFORMS the model; ownership is not reassigned here and
 *     no work item is invented — the model proposes the next item through the
 *     existing `task_work_ledger` tool. Ownership IS established after the
 *     bounded grace, by `ensureInitialSchedulingOwner`, when the model has not
 *     chosen; the notice states that truthfully;
 *   - the notice is consumed AT MOST ONCE per committed transition, and is
 *     discarded as stale when the ledger state has moved past it (the model has
 *     already re-selected, or the committed revision no longer matches the
 *     effect). A stale effect therefore cannot change current ownership;
 *   - exact accounting first: the CURRENT turn's round charge is awaited before
 *     the notice is rendered, so the eighth chargeable round reaches the
 *     scheduling boundary deterministically instead of racing the dispatch.
 *
 * Returns `null` when there is nothing to consume (no ledger, no committed
 * effect, or a stale one). Never throws.
 */
export async function consumeTaskWorkLedgerSchedulingNotice(sessionId: string | undefined): Promise<string | null> {
	if (!sessionId) return null
	const binding = registry.get(sessionId)
	if (!binding) return null
	const state = schedulingStates.get(sessionId)
	if (!state) return null
	if (state.charge) {
		try {
			await state.charge
		} catch {
			// A failed charge publishes nothing; the durable state decides.
		}
	}
	const notice = state.notice
	if (!notice) return null
	// Consume once: the effect is not re-delivered on later turns.
	state.notice = null

	const model = binding.coordinator.model()
	if (model.status.kind === "terminal") return null
	if (notice.kind === "host_continuation") {
		// The host's own ownership assignment is CURRENT ownership. It is
		// delivered even though an item is active, and it is discarded only when
		// the model has already moved the engineering state (its own selection
		// superseded the host's) or ownership changed again.
		if (model.activeItemId !== notice.itemId) return null
		if (binding.coordinator.engineeringRevisionValue() !== notice.engineeringRevision) return null
		return truncateNotice(
			`[TASK WORK LEDGER] The bounded scheduling grace elapsed without a selection, so the HOST continued the outstanding ` +
				`eligible work and "${notice.itemId}" is now the active execution item (${notice.disposition}). ` +
				"This is ownership and accounting only: it is not a verdict, not completion and not withdrawal, and the item " +
				"remains outstanding. " +
				`The mutation token is still ${notice.engineeringRevision}; a proposal formed against it remains valid. ` +
				`Continue the engineering work on "${notice.itemId}", or select another eligible item with ` +
				`\`${TASK_WORK_LEDGER_TOOL_NAME}\` to hand ownership over safely.`,
		)
	}
	if (model.activeItemId !== null) {
		// Ownership has already been assigned by an authorized proposal. The
		// expired-quantum effect is obsolete information and must not be
		// presented as the current state.
		return null
	}
	if (model.revision !== notice.revision) {
		// The ledger moved past the effect; the notice describes a superseded
		// snapshot.
		return null
	}

	const projection = binding.projection()
	const outstanding =
		projection.mandatoryOutstanding.length > 0
			? ` Outstanding mandatory work: ${projection.mandatoryOutstanding.join("; ")}.`
			: ""
	return truncateNotice(
		`[TASK WORK LEDGER] The execution quantum for "${notice.itemId}" expired ` +
			`(${notice.disposition}, ${notice.roundsUsed}/${notice.roundLimit} chargeable rounds). ` +
			"The item was returned to the parent as UNFINISHED work and remains outstanding: " +
			"expiry is not completion, not abandonment and not cancellation, and no scope was withdrawn." +
			outstanding +
			// ACT-CLINEMM-R2-TWL-PRODUCTION-LIFECYCLE-CLOSURE-01 (W1.C).
			//
			// This number is what the model must send back as `expectedRevision`.
			// The model-callable tool validates proposals against the ENGINEERING
			// revision (round charging is an accounting observation that advances
			// `revision` but not what the task owes), so advertising the committed
			// `revision` here made a notice-following proposal stale BY
			// CONSTRUCTION — every mutation was refused as `stale_proposal`.
			` Active execution item: none. Continue productive engineering work at revision ${binding.coordinator.engineeringRevisionValue()}: ` +
			"select the next eligible item (the same item may receive another quantum) or report a real blocker " +
			`with \`${TASK_WORK_LEDGER_TOOL_NAME}\`.` +
			// ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01-AMENDMENT-01 (W1).
			//
			// The model must be told the truth about the bounded scheduling grace:
			// if it keeps issuing ordinary turns without choosing, the host
			// continues the outstanding eligible work under ledger accounting. A
			// silent host takeover would be exactly the model-facing ambiguity this
			// amendment removes.
			` Choosing is the model's decision for the next ${TWL_SCHEDULING_GRACE_TURNS} ordinary turns; ` +
			"if no eligible item is selected within that bounded grace the HOST continues the outstanding " +
			"eligible work so ordinary execution cannot proceed unaccounted.",
	)
}

/** Describe an operation outcome for accounting labels (no verdicts). */
function describeOutcome(outcome: { kind: string; violation?: string; cause?: string }): string {
	if (outcome.kind === "refused") return `refused:${outcome.violation ?? "unknown"}`
	if (outcome.kind === "commit_failed") return `commit_failed:${outcome.cause ?? "unknown"}`
	return outcome.kind
}

// ---------------------------------------------------------------------------
// Model-callable tool (bounded proposals only)
// ---------------------------------------------------------------------------

/**
 * ACT-CLINEMM-R2-TWL-PRODUCTION-LIFECYCLE-CLOSURE-01 (W1.A) — STALE BINDING
 * GUARD.
 *
 * A binding object can outlive its registration: the task that created the tool
 * may still hold it after the session was disposed and a SUCCESSOR binding was
 * attached to the same session (which means the same durable sidecar). A stale
 * caller must not mutate the successor's durable state, so every mutation that
 * originates from a captured binding object is admitted only while that exact
 * object is still the registered binding for its session.
 */
function isCurrentBinding(binding: TaskWorkLedgerSessionBinding): boolean {
	const sessionId = binding.coordinator.model().sessionId
	return registry.get(sessionId) === binding
}

/**
 * The one stable model-callable work-ledger tool for THIS binding.
 *
 * The tool implementation lives in `ledger-tool.ts` (model surface only); the
 * attachment seam owns the currency authority, so it is injected here.
 */
export function createTaskWorkLedgerTool(binding: TaskWorkLedgerSessionBinding): AgentTool {
	return buildTaskWorkLedgerTool(binding, () => isCurrentBinding(binding))
}

/**
 * ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01 — the ONE model-callable
 * READ-ONLY task-scoped evidence view for THIS binding.
 *
 * The CURRENCY authority is injected here at the attachment seam, exactly as it
 * is for the ledger tool: a binding object that outlived its registration can
 * never disclose a successor task's evidence. The capability bit, the task
 * identity and the live operator grant are revalidated per call inside the
 * tool at the disclosure boundary.
 */
export function createTaskEvidenceViewTool(binding: TaskWorkLedgerSessionBinding): AgentTool {
	return buildTaskEvidenceViewTool({
		readSnapshot: () => binding.coordinator.model(),
		isCurrent: () => isCurrentBinding(binding),
	})
}
