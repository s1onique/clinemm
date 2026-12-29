/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 — production session binding (W4/W5/W9).
 *
 * This is the seam the extension uses for a TWL-enabled session:
 *
 *   - TWL is OFF unless the operator opted in, in which case this returns
 *     `null` and the caller keeps the pre-existing execution path UNCHANGED
 *     (T11). There is no partially-enabled mode.
 *   - When it is ON, exactly ONE recovery architecture runs for that activation:
 *     the caller does not attach the predecessor R2 bounded-objective policy,
 *     so no second planning request and no shadow state machine can exist
 *     (T12).
 *   - The ledger is opened from the durable snapshot when one exists, so a
 *     restart resumes unfinished work instead of re-deriving engineering state
 *     from the conversation.
 *
 * Verification contracts are derived here from what the host can actually
 * observe. A prose completion condition is NEVER promoted to a machine-checkable
 * one: when only evidence references exist, they are checked for resolvability;
 * otherwise the item is `unavailable` (W6).
 */

import { resolveSessionDataDir } from "@cline/shared/storage"
import type { TWLAnswerOccurrenceAuthority } from "./accepted-answer-occurrence"
import {
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_HOST_VERIFICATION_ONLY,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_NONE,
	type TWLExecutableVerificationAuthority,
	type TWLItemSpecInput,
	type TWLOpenOptions,
	type TWLQualificationRequirement,
} from "./contracts"
import { TaskWorkLedgerCoordinator } from "./coordinator"
import type { TWLProjectionJson } from "./elm-bridge"
import {
	contractForItem,
	defaultVerificationDeps,
	parseMachineCheckableCondition,
	type TWLHostVerificationDeps,
	type TWLVerificationContract,
} from "./host-verification"
import { isTaskWorkLedgerEnabled, renderLedgerSuffix } from "./projection"
import type { TWLRuntimeObservationAuthority } from "./runtime-evidence-reference"
import { SidecarTWLSnapshotStore, type TWLSnapshotStore } from "./snapshot-store"

export { contractForItem, parseMachineCheckableCondition }

export interface TWLSessionBindingOptions {
	readonly sessionId: string
	readonly taskId: string
	readonly objective: string
	readonly completionCondition: string | null
	readonly items?: TWLItemSpecInput[]
	readonly roundLimit?: number
	readonly sessionsDir?: string
	readonly store?: TWLSnapshotStore
	readonly verificationDeps?: TWLHostVerificationDeps
	/**
	 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01).
	 *
	 * The authority that owns RUNTIME OBSERVATIONS (a command's terminal
	 * result), so a semantic attestation can cite a fact the host has already
	 * observed instead of a file the model must manufacture.
	 *
	 * Resolved at EVERY observation, so an evicted or released observation
	 * stops authorizing immediately. A host that supplies no authority keeps
	 * the incumbent filesystem-only behaviour exactly.
	 */
	readonly runtimeObservations?: TWLRuntimeObservationAuthority | undefined
	/**
	 * ACT-CLINEMM-TWL-TAC-01-C4 (R02): the authority that owns the ACCEPTED
	 * ANSWER occurrences the host already retains for this session — the third
	 * evidence carrier. It resolves ONLY for the authorized semantic
	 * answer-delivery condition of the root item.
	 *
	 * A host that supplies no authority keeps the incumbent file/runtime
	 * behaviour exactly.
	 */
	readonly acceptedAnswerOccurrences?: TWLAnswerOccurrenceAuthority | undefined
	/**
	 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01).
	 *
	 * The session that owns the runtime observations this ledger may cite.
	 * It is what keeps one session's runtime facts out of another session's
	 * reach (invariant I03).
	 */
	readonly runtimeObservationOwnerSessionId?: string | undefined
	/**
	 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W4).
	 *
	 * LIVE, bounded observation grants for host verification — e.g. a
	 * user-authorized temporary external path directory. Resolved at EVERY
	 * observation, never captured once, so an expiring or revoked grant cannot
	 * become permanent verifier authority and an expired grant cannot authorize a
	 * new observation.
	 *
	 * This is an OBSERVATION authority only. It never authorizes command
	 * execution, and it never widens the workspace roots.
	 */
	readonly observationRoots?: () => readonly string[]
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W2):
	 * the HOST-OWNED executable verification authority (the incumbent manager,
	 * the working copy, and the authorized check for one obligation).
	 *
	 * Omitted means no authorized executable route: an executable-required
	 * obligation then fails closed instead of being settled by an artifact
	 * observation or a semantic attestation.
	 */
	readonly executableVerification?: TWLExecutableVerificationAuthority
	/**
	 * Authorized roots for host verification (the workspace). When supplied, a
	 * model-proposed `exists:`/`structure:` condition can only observe files
	 * inside them (V3).
	 */
	readonly workspaceRoots?: readonly string[]
	readonly enabled?: boolean
	/**
	 * The EFFECTIVE completion policy for this ledger, established by the HOST
	 * before model execution. Defaults to `host_verification_only`.
	 */
	readonly completionPolicy?: typeof TWL_POLICY_HOST_VERIFICATION_ONLY | typeof TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED
	/** Assurance class of the root obligation. Defaults to `host_verification`. */
	readonly rootAssurance?: typeof TWL_ASSURANCE_HOST_VERIFICATION | typeof TWL_ASSURANCE_SEMANTIC_ATTESTATION
	/**
	 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	 * (EQI-02): the HOST-OWNED task-level executable-qualification
	 * REQUIREMENT.
	 *
	 * Omitted means `none` (LEGACY) and every incumbent behaviour is
	 * unchanged. This is the trusted activation path: the operator (or the
	 * host's own admission authority) establishes it here, at task admission,
	 * and no model turn can grant it, revoke it or weaken it.
	 */
	readonly qualificationRequirement?: TWLQualificationRequirement
}

export interface TWLRecoveryAttachment {
	/** True only when a TWL binding was actually opened and is attached. */
	readonly attached: boolean
	/**
	 * True when this session is ALREADY a TWL task (a durable snapshot or
	 * initialization marker exists). Such a task must never silently fall back to
	 * the predecessor architecture because loading failed.
	 */
	readonly expected?: boolean
	/**
	 * True when TWL was REQUESTED for a task whose authoritative identity does not
	 * exist yet (a brand-new task). The ledger is attached later, at the identity
	 * boundary, so the predecessor architecture must not be attached in the
	 * meantime — two recovery architectures must never run for one activation.
	 */
	readonly pending?: boolean
}

/**
 * Whether the predecessor R2 bounded-objective recovery may be attached.
 *
 * R2 may be suppressed ONLY when a TWL binding was ACTUALLY opened and attached
 * to this session. An operator opt-in flag is not enough: if the replacement
 * runtime failed to initialize, suppressing R2 would leave the activation with
 * no recovery architecture at all. So:
 *
 *   - `null` / `{ attached: false }`  → R2 stays available (the incumbent path);
 *   - `{ attached: true }`            → R2 is suppressed for this activation;
 *   - `{ pending: true }`             → R2 is suppressed: the ledger will attach
 *     once the session identity exists, and it fails closed if it cannot;
 *   - `{ attached: false, expected: true }` → ALSO suppressed: this is an
 *     already-initialized TWL task whose ledger failed to load. Substituting the
 *     predecessor architecture would silently change the task's engineering
 *     authority, so the activation fails closed instead.
 */
/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, W3) —
 * THE BOUNDED REPAIR SIGNAL FOR A FAILED MANDATORY QUALIFICATION.
 *
 * THE DEFECT THE W2 WITNESS DEMONSTRATED
 * --------------------------------------
 * When every ledger obligation is settled and the host's authorized check FAILS,
 * the work-plane admission denies every work-performing tool with the false
 * instruction to "conclude the run", while the only repair route it names
 * (`propose_breakdown`) is refused by the kernel with `implicit_scope_expansion`
 * for a disposed parent. The agent therefore cannot perform the repair the
 * failure demands, and no lawful allocation can exist.
 *
 * WHAT THIS IS
 * ------------
 * NOT a new authority and NOT a reopening. A failed MANDATORY qualification is
 * outstanding work that the HOST itself owes: the task cannot complete while it
 * stands. This register records exactly that host-established fact, per session,
 * so the admission authority can admit the tools that can repair the subject
 * instead of denying with an untruthful "no work remains".
 *
 * BOUNDS (all enforced by construction):
 *   - it is set ONLY by the host completion seam after a host-executed
 *     authorized check produced no qualification credit;
 *   - it is cleared by a fresh ACCEPTED qualification and by binding disposal;
 *   - it grants NO completion credit: the kernel still decides completion, and
 *     the gate re-executes the check before any completion is authorized;
 *   - it never reopens, renews or re-selects a settled obligation, and it never
 *     creates an item.
 */
const qualificationRepairOwed = new Set<string>()

/** Record that this session owes a bounded qualification repair. */
export function recordQualificationRepairOwed(sessionId: string, owed: boolean): void {
	if (owed) qualificationRepairOwed.add(sessionId)
	else qualificationRepairOwed.delete(sessionId)
}

/** Whether this session owes a bounded qualification repair. */
export function isQualificationRepairOwed(sessionId: string): boolean {
	return qualificationRepairOwed.has(sessionId)
}

/** Release the signal with the session binding. */
export function clearQualificationRepairOwed(sessionId: string): void {
	qualificationRepairOwed.delete(sessionId)
}

export function allowsBoundedObjectiveRecovery(attachment: TWLRecoveryAttachment | null = null): boolean {
	if (attachment === null) return true
	if (attachment.expected === true) return false
	if (attachment.pending === true) return false
	return !attachment.attached
}

export class TaskWorkLedgerSessionBinding {
	constructor(
		readonly coordinator: TaskWorkLedgerCoordinator,
		readonly taskId: string,
	) {}

	get restored(): boolean {
		return this.coordinator.restored
	}

	projection(): TWLProjectionJson {
		return this.coordinator.operatorProjection()
	}

	/**
	 * The bounded, model-facing suffix. Never returned as a replacement for the
	 * existing system prompt — the caller appends it, preserving the cached
	 * prefix (T21).
	 */
	suffix(): string {
		return renderLedgerSuffix(this.projection())
	}

	/**
	 * Derive the host verification contract for an item.
	 *
	 * Delegates to the trusted seam: only a machine-checkable AUTHORIZED
	 * condition (or an explicit `unavailable` semantic claim) can be produced.
	 */
	verificationContractFor(itemId: string): TWLVerificationContract {
		const item = this.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
		if (!item) {
			return { kind: "semantic_claim", claim: `unknown item ${itemId}` }
		}
		return contractForItem(item)
	}

	verifyItem(itemId: string) {
		return this.coordinator.verifyItem(itemId)
	}

	/**
	 * Propose an evidence-backed MODEL ATTESTATION for a semantic obligation.
	 *
	 * This is a PROPOSAL: the host resolves the evidence references and supplies
	 * the committed condition identity, and the Elm kernel decides admissibility
	 * from the committed policy and the item's assurance class.
	 */
	attestSemanticCompletion(input: {
		readonly itemId: string
		readonly attestationId: string
		readonly account: string
		readonly evidenceRefs: readonly string[]
		readonly limitations?: readonly string[]
	}) {
		return this.coordinator.attestSemanticCompletion(input)
	}

	dispose(): void {
		this.coordinator.dispose()
	}
}

/**
 * Open the ledger for a session, or return `null` when TWL is not requested.
 */
export async function openTaskWorkLedgerForSession(
	options: TWLSessionBindingOptions,
): Promise<TaskWorkLedgerSessionBinding | null> {
	// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01: callers that own the activation decision
	// (the identity boundary and the session config builder) pass `enabled` from the
	// EFFECTIVE execution policy. The fallback is the pure ENVIRONMENT answer, which
	// is only correct for a caller with no model identity — a model default is never
	// guessed here.
	const enabled = options.enabled ?? isTaskWorkLedgerEnabled()
	if (!enabled) {
		return null
	}
	const sessionsDir = options.sessionsDir ?? resolveSessionDataDir()
	const store = options.store ?? new SidecarTWLSnapshotStore(sessionsDir)
	const openOptions: TWLOpenOptions = {
		sessionId: options.sessionId,
		taskId: options.taskId,
		objective: options.objective,
		completionCondition: options.completionCondition,
		roundLimit: options.roundLimit ?? 8,
		items: options.items ?? [],
		store,
		verificationDeps:
			options.verificationDeps ??
			defaultVerificationDeps(
				options.workspaceRoots,
				options.observationRoots,
				options.runtimeObservations,
				options.acceptedAnswerOccurrences,
				options.runtimeObservationOwnerSessionId ?? options.sessionId,
			),
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W2):
		// the HOST-OWNED executable verification authority, forwarded verbatim.
		executableVerification: options.executableVerification,
		completionPolicy: options.completionPolicy ?? TWL_POLICY_HOST_VERIFICATION_ONLY,
		rootAssurance: options.rootAssurance ?? TWL_ASSURANCE_HOST_VERIFICATION,
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
		// (EQI-02): the HOST-OWNED task-level executable-qualification
		// requirement. Omitted means LEGACY (`none`), so the incumbent default
		// behaviour is preserved exactly.
		qualificationRequirement: options.qualificationRequirement ?? TWL_QUALIFICATION_NONE,
	}
	const coordinator = await TaskWorkLedgerCoordinator.open(openOptions)
	return new TaskWorkLedgerSessionBinding(coordinator, options.taskId)
}
