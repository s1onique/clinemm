/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 — TWL coordinator (production seam).
 *
 * The coordinator is the ONLY place that turns a kernel prediction into a
 * durable engineering fact. The ordering it enforces is the contract:
 *
 *   transition requested
 *     → candidate evaluated          (Elm kernel, pure)
 *       → snapshot persisted         (sidecar write + fsync + rename)
 *         → acknowledgement bound    (session + task + revision + transition)
 *           → committed projection   (what the rest of the extension sees)
 *
 * A failed or mismatched persistence acknowledgement returns a `commit_failed`
 * outcome with the PREVIOUS committed model: the candidate is never published,
 * no dependent work is authorized, and the next operation still starts from the
 * last durable revision.
 *
 * A refused transition leaves the committed model untouched (the kernel returns
 * the input model unchanged) and reports the kernel's violation label.
 */

import {
	loadTaskWorkLedgerKernel,
	type TaskWorkLedgerKernel,
	type TWLEffectJson,
	type TWLProjectionJson,
	type TWLSnapshotJson,
	type TWLStepResult,
} from "./elm-bridge"
import {
	defaultVerificationDeps,
	type TWLHostVerificationDeps,
	type TWLVerificationContract,
	verifyItemContract,
} from "./host-verification"
import { resolveTaskWorkLedgerKernelPath } from "./kernel-path"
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

/** Effects that require the candidate to become durable before anything else. */
function effectRequiresPersistence(effect: TWLEffectJson): boolean {
	return (
		effect.kind === "persist_snapshot" || effect.kind === "yield_to_parent" || effect.kind === "authorize_parent_completion"
	)
}

function specToWire(spec: TWLItemSpecInput): Record<string, unknown> {
	return {
		itemId: spec.itemId,
		parentItemId: spec.parentItemId ?? null,
		title: spec.title,
		dependencies: spec.dependencies ?? [],
		verificationCondition: spec.verificationCondition ?? null,
		nextAction: spec.nextAction ?? null,
	}
}

export class TaskWorkLedgerCoordinator {
	private constructor(
		private readonly kernel: TaskWorkLedgerKernel,
		private readonly store: TWLSnapshotStore,
		private readonly verificationDeps: TWLHostVerificationDeps,
		private committed: TWLSnapshotJson,
		private projection: TWLProjectionJson,
		/** True when the ledger was restored from a durable snapshot. */
		readonly restored: boolean,
	) {}

	/**
	 * Open the ledger for a task: restore the committed snapshot when one
	 * exists, otherwise initialize from the task contract.
	 *
	 * A restored ledger is `suspended` (the kernel decides that); resumption is
	 * an explicit `resume()`. This is what makes an interrupted execution
	 * resumable unfinished work instead of silently-completed work.
	 */
	static async open(options: TWLOpenOptions): Promise<TaskWorkLedgerCoordinator> {
		const kernel = loadTaskWorkLedgerKernel(options.kernelPath ?? resolveTaskWorkLedgerKernelPath())
		const deps = options.verificationDeps ?? defaultVerificationDeps()
		const snapshot = options.store.read(options.sessionId)

		if (snapshot) {
			if (snapshot.sessionId !== options.sessionId) {
				throw new TWLIdentityError(`durable ledger belongs to session ${snapshot.sessionId}, not ${options.sessionId}`)
			}
			if (snapshot.taskId !== options.taskId) {
				throw new TWLIdentityError(`durable ledger belongs to task ${snapshot.taskId}, not ${options.taskId}`)
			}
			const step = await kernel.apply({ tag: "restore_snapshot", snapshot }, 0)
			if (step.effect.kind === "refuse_transition") {
				throw new TWLIdentityError(`kernel refused snapshot restore: ${step.effect.violation}`)
			}
			return new TaskWorkLedgerCoordinator(kernel, options.store, deps, step.model, step.projection, true)
		}

		const step = await kernel.apply(
			{
				tag: "initialize",
				sessionId: options.sessionId,
				taskId: options.taskId,
				objective: options.objective,
				completionCondition: options.completionCondition,
				roundLimit: options.roundLimit ?? 8,
				items: (options.items ?? []).map(specToWire),
			},
			0,
		)
		if (step.effect.kind === "refuse_transition") {
			throw new TWLIdentityError(`kernel refused initialization: ${step.effect.violation}`)
		}
		const coordinator = new TaskWorkLedgerCoordinator(kernel, options.store, deps, step.model, step.projection, false)
		// Initialization itself is a persistence obligation.
		const committed = coordinator.commitCandidate(step)
		if (committed) {
			return coordinator
		}
		throw new TWLIdentityError("ledger initialization could not be persisted")
	}

	model(): TWLSnapshotJson {
		return this.committed
	}

	committedRevision(): number {
		return this.committed.revision
	}

	operatorProjection(): TWLProjectionJson {
		return this.projection
	}

	dispose(): void {
		this.kernel.dispose()
	}

	// -- operations ---------------------------------------------------------

	proposeBreakdown(parentItemId: string, items: TWLItemSpecInput[]): Promise<TWLOpOutcome> {
		return this.run({ tag: "propose_breakdown", parentItemId, items: items.map(specToWire) })
	}

	decompose(itemId: string, items: TWLItemSpecInput[]): Promise<TWLOpOutcome> {
		return this.run({ tag: "decompose_item", itemId, items: items.map(specToWire) })
	}

	selectItem(itemId: string): Promise<TWLOpOutcome> {
		return this.run({ tag: "select_item", itemId })
	}

	observeProgress(itemId: string, evidenceRefs: string[], evidenceBearing: boolean): Promise<TWLOpOutcome> {
		return this.run({ tag: "observe_progress", itemId, evidenceRefs, evidenceBearing })
	}

	checkpoint(
		itemId: string,
		checkpointId: string,
		summary: string,
		evidenceRefs: string[],
		nextAction: string | null,
	): Promise<TWLOpOutcome> {
		return this.run({ tag: "checkpoint_item", itemId, checkpointId, summary, evidenceRefs, nextAction })
	}

	yieldQuantum(itemId: string, disposition: "continue" | "yield" | "block" | "refine", reason?: string): Promise<TWLOpOutcome> {
		return this.run({
			tag: "yield_quantum",
			itemId,
			disposition,
			...(reason === undefined ? {} : { reason }),
		})
	}

	block(itemId: string, blockers: string[]): Promise<TWLOpOutcome> {
		return this.run({ tag: "block_item", itemId, blockers })
	}

	unblock(itemId: string, resolved: string[]): Promise<TWLOpOutcome> {
		return this.run({ tag: "unblock_item", itemId, resolved })
	}

	requestVerification(itemId: string): Promise<TWLOpOutcome> {
		return this.run({ tag: "request_verification", itemId })
	}

	consumeVerification(
		itemId: string,
		receiptId: string,
		source: "host_observation" | "model_assertion" | "command_exit" | "structure",
		verdict: "verified" | "unverified" | "unavailable",
	): Promise<TWLOpOutcome> {
		return this.run({ tag: "consume_verification", itemId, receiptId, source, verdict })
	}

	withdraw(itemId: string, reason: string): Promise<TWLOpOutcome> {
		return this.run({ tag: "withdraw_item", itemId, reason })
	}

	suspend(): Promise<TWLOpOutcome> {
		return this.run({ tag: "suspend" })
	}

	resume(): Promise<TWLOpOutcome> {
		return this.run({ tag: "resume" })
	}

	evaluateCompletion(): Promise<TWLOpOutcome> {
		return this.run({ tag: "evaluate_completion" })
	}

	cancel(reason: string): Promise<TWLOpOutcome> {
		return this.run({ tag: "cancel", reason })
	}

	/**
	 * Bind a host verification contract to per-item verification.
	 *
	 * The request is a kernel transition; the verdict is a real host observation;
	 * only the kernel may promote the item. When the contract cannot be
	 * evaluated the verdict is `unavailable` and the item stays outstanding.
	 */
	async verifyItem(itemId: string, contract: TWLVerificationContract): Promise<TWLOpOutcome> {
		const current = this.committed.items.find((item) => item.itemId === itemId)
		const attempt = (current?.receipts.length ?? 0) + 1
		const requested = await this.requestVerification(itemId)
		if (requested.kind === "refused" || requested.kind === "commit_failed") {
			return requested
		}
		const verdict = verifyItemContract(itemId, contract, this.verificationDeps, attempt)
		return this.consumeVerification(itemId, verdict.receiptId, "host_observation", verdict.verdict)
	}

	// -- internals ----------------------------------------------------------

	/**
	 * Apply one operation with the commit ordering.
	 *
	 * `expectRevision` is ALWAYS the committed revision, so the kernel's own
	 * stale-revision guard is exercised on every call.
	 */
	private async run(operation: Record<string, unknown>): Promise<TWLOpOutcome> {
		const previous = this.committed
		let step: TWLStepResult
		try {
			step = await this.kernel.apply({ ...operation, expectRevision: previous.revision }, previous.revision)
		} catch (error) {
			return {
				kind: "commit_failed",
				cause: error instanceof Error ? error.message : String(error),
				committedModel: previous,
				committedRevision: previous.revision,
				projection: this.projection,
			}
		}

		if (step.refused !== undefined || step.effect.kind === "refuse_transition") {
			return {
				kind: "refused",
				violation: step.refused ?? (step.effect.kind === "refuse_transition" ? step.effect.violation : "unknown"),
				model: step.model,
				projection: step.projection,
			}
		}

		if (!effectRequiresPersistence(step.effect)) {
			return {
				kind: "not_persisted",
				model: step.model,
				effect: step.effect,
				projection: step.projection,
			}
		}

		if (step.model.revision === previous.revision) {
			return {
				kind: "commit_failed",
				cause: `kernel predicted persistence without advancing revision ${previous.revision}`,
				committedModel: previous,
				committedRevision: previous.revision,
				projection: this.projection,
			}
		}

		if (!this.commitCandidate(step)) {
			return {
				kind: "commit_failed",
				cause: "persistence acknowledgement did not match the candidate",
				committedModel: previous,
				committedRevision: previous.revision,
				projection: this.projection,
			}
		}

		return {
			kind: "committed",
			model: step.model,
			effect: step.effect,
			projection: step.projection,
		}
	}

	/**
	 * Persist a candidate and bind the acknowledgement to it. Returns false (and
	 * leaves the committed state untouched) on any failure or mismatch.
	 */
	private commitCandidate(step: TWLStepResult): boolean {
		const candidate = step.model
		const expectedTransitionId =
			step.effect.kind === "persist_snapshot"
				? step.effect.transitionId
				: step.effect.kind === "yield_to_parent" || step.effect.kind === "authorize_parent_completion"
					? candidate.lastTransitionId
					: null
		try {
			const ack = this.store.write(candidate)
			if (ack.sessionId !== candidate.sessionId || ack.taskId !== candidate.taskId || ack.revision !== candidate.revision) {
				return false
			}
			if (expectedTransitionId !== null && ack.transitionId !== expectedTransitionId) {
				return false
			}
		} catch {
			return false
		}
		this.committed = candidate
		this.projection = step.projection
		return true
	}
}
