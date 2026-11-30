/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 AMENDMENT-01 — the ledger's contract
 * surface: wire shapes, predicted-effect classes, snapshot invariants and the
 * coordinator's error taxonomy.
 *
 * Kept separate from the coordinator itself so the commit engine stays inside the
 * 500-line policy and each module owns one responsibility.
 */

import type { TWLEffectJson, TWLProjectionJson, TWLSnapshotJson } from "./elm-bridge"
import type { TWLHostVerificationDeps } from "./host-verification"
import type { TWLSnapshotStore } from "./snapshot-store"

export interface TWLItemSpecInput {
	itemId: string
	parentItemId?: string | null
	title: string
	dependencies?: string[]
	verificationCondition?: string | null
	nextAction?: string | null
}

export interface TWLOpenOptions {
	readonly sessionId: string
	readonly taskId: string
	readonly objective: string
	readonly completionCondition: string | null
	readonly roundLimit?: number
	readonly items?: TWLItemSpecInput[]
	/** Defaults to `resolveTaskWorkLedgerKernelPath()` when omitted. */
	readonly kernelPath?: string
	readonly store: TWLSnapshotStore
	readonly verificationDeps?: TWLHostVerificationDeps
}

export type TWLOpOutcome =
	| {
			readonly kind: "committed"
			readonly model: TWLSnapshotJson
			readonly effect: TWLEffectJson
			readonly projection: TWLProjectionJson
	  }
	| {
			readonly kind: "refused"
			readonly violation: string
			readonly model: TWLSnapshotJson
			readonly projection: TWLProjectionJson
	  }
	| {
			readonly kind: "not_persisted"
			readonly model: TWLSnapshotJson
			readonly effect: TWLEffectJson
			readonly projection: TWLProjectionJson
	  }
	| {
			readonly kind: "commit_failed"
			readonly cause: string
			readonly committedModel: TWLSnapshotJson
			readonly committedRevision: number
			readonly projection: TWLProjectionJson
	  }

export class TWLIdentityError extends Error {
	constructor(message: string) {
		super(`[twl-coordinator] ${message}`)
		this.name = "TWLIdentityError"
	}
}

/**
 * Raised/detected when an operation is attempted while the durable state is
 * ambiguous.
 *
 * Once a persistence acknowledgement has failed, the host does not know whether
 * the candidate reached the disk. The ledger therefore refuses further mutation
 * until `reconcile()` re-reads the durable snapshot and re-establishes which
 * revision is actually committed.
 */
export class TWLReconciliationRequiredError extends Error {
	constructor(message: string) {
		super(`[twl-coordinator] ${message}`)
		this.name = "TWLReconciliationRequiredError"
	}
}

/** Effects that require the candidate to become durable before anything else. */
export function effectRequiresPersistence(effect: TWLEffectJson): boolean {
	return (
		effect.kind === "persist_snapshot" || effect.kind === "yield_to_parent" || effect.kind === "authorize_parent_completion"
	)
}

export function specToWire(spec: TWLItemSpecInput): Record<string, unknown> {
	return {
		itemId: spec.itemId,
		parentItemId: spec.parentItemId ?? null,
		title: spec.title,
		dependencies: spec.dependencies ?? [],
		verificationCondition: spec.verificationCondition ?? null,
		nextAction: spec.nextAction ?? null,
	}
}

/**
 * Structural + semantic invariants a durable snapshot must satisfy before it may
 * become the committed ledger.
 *
 * Shape alone is not enough: a structurally decodable snapshot that carries a
 * non-positive revision, a missing root obligation, a dangling parent/dependency
 * reference, an out-of-range quantum, or an active item that is not executable is
 * corrupt and must fail closed rather than be adopted.
 */
export function snapshotValid(snapshot: TWLSnapshotJson): boolean {
	if (!Number.isInteger(snapshot.revision) || snapshot.revision < 1) return false
	if (!Array.isArray(snapshot.items) || snapshot.items.length === 0) return false
	if (!snapshot.status || typeof snapshot.status.kind !== "string") return false
	if (!snapshot.quantum || !Number.isInteger(snapshot.quantum.roundsUsed) || snapshot.quantum.roundLimit < 1) return false
	if (snapshot.quantum.roundsUsed < 0 || snapshot.quantum.roundsUsed >= snapshot.quantum.roundLimit) return false
	if (typeof snapshot.suspended !== "boolean") return false

	const itemIds = new Set<string>()
	const receiptIds = new Set<string>()
	for (const item of snapshot.items) {
		if (!item.itemId || itemIds.has(item.itemId)) return false
		itemIds.add(item.itemId)
		if (typeof item.state !== "string") return false
		if (!Array.isArray(item.evidenceRefs) || !Array.isArray(item.chargedRoundIds)) return false
		if (!Array.isArray(item.receipts)) return false
		// Load-bearing: a verification receipt must belong to the item that holds
		// it, must be bound to that item's AUTHORIZED condition, and must not be
		// replayed under a second identity.
		for (const receipt of item.receipts) {
			if (!receipt.receiptId || receiptIds.has(receipt.receiptId)) return false
			receiptIds.add(receipt.receiptId)
			if (receipt.itemId !== item.itemId) return false
			if (receipt.conditionId !== item.conditionId) return false
			if (!Number.isInteger(receipt.revision) || receipt.revision > snapshot.revision) return false
		}
		if (!Number.isInteger(item.createdRevision) || item.createdRevision < 1) return false
		if (!Number.isInteger(item.updatedRevision) || item.updatedRevision < item.createdRevision) return false
		if (item.updatedRevision > snapshot.revision) return false
	}
	if (!itemIds.has("root")) return false
	for (const item of snapshot.items) {
		if (item.parentItemId !== null && !itemIds.has(item.parentItemId)) return false
		for (const dependency of item.dependencies) {
			if (!itemIds.has(dependency)) return false
		}
		for (const child of item.childItemIds) {
			const resolved = snapshot.items.find((candidate) => candidate.itemId === child)
			if (!resolved || resolved.parentItemId !== item.itemId) return false
		}
	}
	if (snapshot.activeItemId !== null) {
		const active = snapshot.items.find((item) => item.itemId === snapshot.activeItemId)
		if (!active) return false
		if (active.state !== "in_progress" && active.state !== "pending") return false
		// Execution ownership: an outstanding verification request must be attached
		// to the item that actually owns the quantum.
		if (active.pendingRequestRevision !== null) return false
	}
	return true
}
