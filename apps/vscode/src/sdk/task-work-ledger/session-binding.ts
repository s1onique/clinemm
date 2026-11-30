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
import { TaskWorkLedgerCoordinator, type TWLItemSpecInput, type TWLOpenOptions } from "./coordinator"
import type { TWLProjectionJson } from "./elm-bridge"
import {
	contractForItem,
	defaultVerificationDeps,
	parseMachineCheckableCondition,
	type TWLHostVerificationDeps,
	type TWLVerificationContract,
} from "./host-verification"
import { isTaskWorkLedgerEnabled, renderLedgerSuffix } from "./projection"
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
	 * Authorized roots for host verification (the workspace). When supplied, a
	 * model-proposed `exists:`/`structure:` condition can only observe files
	 * inside them (V3).
	 */
	readonly workspaceRoots?: readonly string[]
	readonly enabled?: boolean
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

	dispose(): void {
		this.coordinator.dispose()
	}
}

/**
 * Open the ledger for a session, or return `null` when TWL is not opted in.
 */
export async function openTaskWorkLedgerForSession(
	options: TWLSessionBindingOptions,
): Promise<TaskWorkLedgerSessionBinding | null> {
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
		verificationDeps: options.verificationDeps ?? defaultVerificationDeps(options.workspaceRoots),
	}
	const coordinator = await TaskWorkLedgerCoordinator.open(openOptions)
	return new TaskWorkLedgerSessionBinding(coordinator, options.taskId)
}
