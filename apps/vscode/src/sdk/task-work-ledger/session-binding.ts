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
import type { TWLProjectionJson, TWLWorkItemJson } from "./elm-bridge"
import { defaultVerificationDeps, type TWLHostVerificationDeps, type TWLVerificationContract } from "./host-verification"
import { isTaskWorkLedgerEnabled, renderLedgerSuffix } from "./projection"
import { SidecarTWLSnapshotStore, type TWLSnapshotStore } from "./snapshot-store"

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
	readonly enabled?: boolean
}

/**
 * Whether the predecessor R2 bounded-objective recovery may be attached.
 *
 * The two architectures are mutually exclusive per activation: a TWL-enabled
 * session must not also run R2's selection inference and system-prompt
 * objective projection.
 */
export function allowsBoundedObjectiveRecovery(twlEnabled: boolean = isTaskWorkLedgerEnabled()): boolean {
	return !twlEnabled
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
	 * Only machine-checkable observations are offered. Evidence references are
	 * the one thing the host can resolve without interpreting prose, so they are
	 * used when present; otherwise the contract is explicitly a semantic claim,
	 * which the verifier answers `unavailable`.
	 */
	verificationContractFor(itemId: string): TWLVerificationContract {
		const item = this.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
		if (!item) {
			return { kind: "semantic_claim", claim: `unknown item ${itemId}` }
		}
		return contractForItem(item)
	}

	verifyItem(itemId: string) {
		return this.coordinator.verifyItem(itemId, this.verificationContractFor(itemId))
	}

	dispose(): void {
		this.coordinator.dispose()
	}
}

export function contractForItem(item: TWLWorkItemJson): TWLVerificationContract {
	if (item.evidenceRefs.length > 0) {
		return { kind: "evidence_refs_resolve", refs: item.evidenceRefs }
	}
	return {
		kind: "semantic_claim",
		claim: item.verificationCondition ?? `completion of ${item.itemId}`,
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
		verificationDeps: options.verificationDeps ?? defaultVerificationDeps(),
	}
	const coordinator = await TaskWorkLedgerCoordinator.open(openOptions)
	return new TaskWorkLedgerSessionBinding(coordinator, options.taskId)
}
