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
	effectRequiresPersistence,
	snapshotValid,
	specToWire,
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_POLICY_HOST_VERIFICATION_ONLY,
	TWLIdentityError,
	type TWLItemSpecInput,
	type TWLOpenOptions,
	type TWLOpOutcome,
} from "./contracts"
import {
	loadTaskWorkLedgerKernel,
	type TaskWorkLedgerKernel,
	type TWLProjectionJson,
	type TWLSnapshotJson,
	type TWLStepResult,
} from "./elm-bridge"
import {
	contractForItem,
	defaultVerificationDeps,
	deriveEffectiveAssurance,
	type TWLHostVerificationDeps,
	verifyItemContract,
} from "./host-verification"
import { resolveTaskWorkLedgerKernelPath } from "./kernel-path"
import type { TWLSnapshotStore } from "./snapshot-store"

export type { TWLItemSpecInput, TWLOpenOptions, TWLOpOutcome } from "./contracts"
export { snapshotValid, TWLIdentityError, TWLReconciliationRequiredError } from "./contracts"

/**
 * Exact identity of a committed snapshot.
 *
 * The Elm codec emits a stable field order, so a canonical string comparison is
 * an exact comparison. Used to distinguish "the write did not land" (identical
 * state at the same revision) from "a DIFFERENT state exists at that revision"
 * (conflicting durable state).
 */
function sameSnapshot(a: TWLSnapshotJson, b: TWLSnapshotJson): boolean {
	return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01 (W1.B) — the HOST, not the
 * model, classifies every proposed obligation.
 *
 * The model proposes a CONDITION. This seam derives the effective assurance
 * class from that condition and from the effective host policy, and lets a model
 * request only STRENGTHEN the requirement (ask for host verification of a
 * semantic claim). A recognized machine-verifiable condition is therefore always
 * a host-verification obligation, no matter what the proposal asked for.
 */
function wireSpecForHost(spec: TWLItemSpecInput, policy: string): Record<string, unknown> {
	return specToWire({
		...spec,
		assuranceRequirement: deriveEffectiveAssurance(
			{ itemId: spec.itemId, verificationCondition: spec.verificationCondition ?? null },
			policy,
			spec.assuranceRequirement,
		),
	})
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

	/** Serializes operations: exactly one may be in flight at a time. */
	private tail: Promise<unknown> = Promise.resolve()

	/** Non-null while the durable state is ambiguous. */
	private ambiguousCause: string | null = null

	/**
	 * The EXACT candidate whose persistence acknowledgement was not established.
	 *
	 * Reconciliation must be able to recognize that candidate on disk. Revision
	 * arithmetic alone (`durable.revision === committed.revision + 1`) would
	 * accept a DIFFERENT durable state that merely happens to occupy the next
	 * revision, publishing changed canonical state as if it were our write.
	 */
	private ambiguousCandidate: TWLSnapshotJson | null = null

	/** Whether the ambiguous candidate was an ENGINEERING (not accounting) transition. */
	private ambiguousAdvancesEngineering = false

	/**
	 * The last revision at which the ENGINEERING state (items, selection,
	 * dispositions) actually changed.
	 *
	 * Round charging is an ACCOUNTING observation: it commits a durable snapshot
	 * and therefore advances `revision`, but it does not change what the task
	 * owes. A model can only observe revisions through tool results, and a round
	 * is charged in the same turn BEFORE its tool call runs — so if proposals were
	 * checked against `revision`, every proposal would be stale by construction.
	 *
	 * Proposals are therefore checked against this value. It is a projection of
	 * the committed snapshot history (no second reducer, no new authority): it
	 * advances exactly when an engineering transition commits, and never for a
	 * round charge. A proposal formed against an older ENGINEERING state is still
	 * refused, so nothing is silently rebased.
	 */
	private engineeringRevision: number = 0

	/** The revision of the last engineering (non-accounting) transition. */
	engineeringRevisionValue(): number {
		return this.engineeringRevision
	}

	/**
	 * Open the ledger for a task: restore the committed snapshot when one
	 * exists, otherwise initialize from the task contract.
	 *
	 * A restored ledger is `suspended` (the kernel decides that); resumption is
	 * an explicit `resume()`. This is what makes an interrupted execution
	 * resumable unfinished work instead of silently-completed work.
	 *
	 * Initialization requires BOTH the absence of a durable snapshot AND the
	 * absence of the durable initialization marker. A marker without a snapshot
	 * means a previously initialized ledger lost its state; that is a closed
	 * failure, never permission to start a fresh ledger over lost work.
	 */
	static async open(options: TWLOpenOptions): Promise<TaskWorkLedgerCoordinator> {
		const kernel = loadTaskWorkLedgerKernel(options.kernelPath ?? resolveTaskWorkLedgerKernelPath())
		const deps = options.verificationDeps ?? defaultVerificationDeps()
		// Single-writer authority is acquired BEFORE the first read, so two
		// coordinators cannot both observe the same committed revision and then
		// interleave writes (A5, A4). Stores that model no lock simply omit it.
		options.store.claim?.(options.sessionId)
		try {
			return await TaskWorkLedgerCoordinator.openClaimed(options, kernel, deps)
		} catch (error) {
			options.store.release?.(options.sessionId)
			throw error
		}
	}

	private static async openClaimed(
		options: TWLOpenOptions,
		kernel: TaskWorkLedgerKernel,
		deps: TWLHostVerificationDeps,
	): Promise<TaskWorkLedgerCoordinator> {
		const snapshot = options.store.read(options.sessionId)

		if (snapshot) {
			if (snapshot.sessionId !== options.sessionId) {
				throw new TWLIdentityError(`durable ledger belongs to session ${snapshot.sessionId}, not ${options.sessionId}`)
			}
			if (snapshot.taskId !== options.taskId) {
				throw new TWLIdentityError(`durable ledger belongs to task ${snapshot.taskId}, not ${options.taskId}`)
			}
			if (!snapshotValid(snapshot)) {
				throw new TWLIdentityError("durable ledger snapshot does not satisfy the snapshot invariants")
			}
			const step = await kernel.apply({ tag: "restore_snapshot", snapshot }, null)
			if (step.effect.kind === "refuse_transition") {
				throw new TWLIdentityError(`kernel refused snapshot restore: ${step.effect.violation}`)
			}
			const restored = new TaskWorkLedgerCoordinator(kernel, options.store, deps, step.model, step.projection, true)
			// Adopting durable state establishes the engineering baseline.
			restored.engineeringRevision = step.model.revision
			return restored
		}

		// No snapshot. If the durable marker says this session was already
		// initialized, the state was lost and we MUST fail closed.
		if (options.store.hasInitializationMarker?.(options.sessionId) === true) {
			throw new TWLIdentityError(
				`session ${options.sessionId} has a durable initialization marker but no durable ledger snapshot; refusing to initialize over lost work`,
			)
		}

		const step = await kernel.apply(
			{
				tag: "initialize",
				sessionId: options.sessionId,
				taskId: options.taskId,
				objective: options.objective,
				completionCondition: options.completionCondition,
				roundLimit: options.roundLimit ?? 8,
				// Initial items are classified by the HOST against the EFFECTIVE
				// policy — the same derivation every later proposal goes through.
				items: (options.items ?? []).map((spec) =>
					wireSpecForHost(spec, options.completionPolicy ?? TWL_POLICY_HOST_VERIFICATION_ONLY),
				),
				// TRUSTED host inputs: the effective policy and the assurance class
				// of the root obligation are established here, before any model
				// turn. A model proposal can never supply either.
				completionPolicy: options.completionPolicy ?? TWL_POLICY_HOST_VERIFICATION_ONLY,
				rootAssurance: options.rootAssurance ?? TWL_ASSURANCE_HOST_VERIFICATION,
			},
			null,
		)
		if (step.effect.kind === "refuse_transition") {
			throw new TWLIdentityError(`kernel refused initialization: ${step.effect.violation}`)
		}
		const coordinator = new TaskWorkLedgerCoordinator(kernel, options.store, deps, step.model, step.projection, false)
		// Initialization itself is a persistence obligation.
		const committed = coordinator.commitCandidate(step, true)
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
		try {
			this.store.release?.(this.committed.sessionId)
		} finally {
			this.kernel.dispose()
		}
	}

	// -- operations ---------------------------------------------------------

	proposeBreakdown(parentItemId: string, items: TWLItemSpecInput[]): Promise<TWLOpOutcome> {
		return this.run({ tag: "propose_breakdown", parentItemId, items: this.wireSpecs(items) })
	}

	decompose(itemId: string, items: TWLItemSpecInput[]): Promise<TWLOpOutcome> {
		return this.run({ tag: "decompose_item", itemId, items: this.wireSpecs(items) })
	}

	/** Every proposal is classified by the HOST against the committed policy. */
	private wireSpecs(items: TWLItemSpecInput[]): Record<string, unknown>[] {
		const policy = this.committed.completionPolicy ?? TWL_POLICY_HOST_VERIFICATION_ONLY
		return items.map((spec) => wireSpecForHost(spec, policy))
	}

	/**
	 * Select one item as the active execution target.
	 *
	 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W2). The HOST also selects,
	 * as bounded continuation of outstanding eligible work after the model has
	 * had the scheduling grace to choose. That act is RUNTIME-OWNED SCHEDULING,
	 * not a model engineering decision: it advances the durable revision (the
	 * assignment must be persisted and acknowledged like any other transition)
	 * but it must NOT consume the model's mutation authority, because the model
	 * can never observe a host act that commits between its own request
	 * preparation and dispatch. `runtimeOwnedScheduling` states that ownership
	 * explicitly; a model proposal keeps using the token it was given.
	 */
	selectItem(itemId: string, options?: { readonly runtimeOwnedScheduling?: boolean }): Promise<TWLOpOutcome> {
		return this.run({ tag: "select_item", itemId }, options?.runtimeOwnedScheduling === true)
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
		conditionId: string,
		requestRevision: number,
	): Promise<TWLOpOutcome> {
		return this.run({ tag: "consume_verification", itemId, receiptId, source, verdict, conditionId, requestRevision })
	}

	/**
	 * Charge one REAL runtime round to the active item.
	 *
	 * `roundId` is the exact identity of the observation. A duplicated or replayed
	 * identity is not charged twice. Reaching the quantum limit is a scheduling
	 * boundary (a `yield_to_parent` effect), never an engineering verdict.
	 */
	recordRound(itemId: string, roundId: string): Promise<TWLOpOutcome> {
		return this.run({ tag: "record_round", itemId, roundId })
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
	 * Request and evaluate verification for an item.
	 *
	 * The evaluated predicate is DERIVED INSIDE this seam from the committed
	 * item's authorized condition; there is no caller-supplied contract, so a
	 * host caller cannot attach a verdict about one condition to an item whose
	 * condition is different (V2).
	 *
	 * The request is a kernel transition; the verdict is a real host observation;
	 * only the kernel may promote the item. When the contract cannot be
	 * evaluated the verdict is `unavailable` and the item stays outstanding.
	 *
	 * Both the authorized condition identity and the exact request identity come
	 * from the COMMITTED model, so a receipt can never be retargeted at a
	 * different condition or a different request.
	 */
	async verifyItem(itemId: string): Promise<TWLOpOutcome> {
		const current = this.committed.items.find((item) => item.itemId === itemId)
		if (!current) {
			return {
				kind: "refused",
				violation: `unknown_item:${itemId}`,
				model: this.committed,
				projection: this.projection,
			}
		}
		const contract = contractForItem(current)
		const attempt = current.receipts.length + 1
		const requested = await this.requestVerification(itemId)
		if (requested.kind === "refused" || requested.kind === "commit_failed") {
			return requested
		}
		// The committed model now carries the exact request identity.
		const bound = this.committed.items.find((item) => item.itemId === itemId)
		if (!bound || bound.pendingRequestRevision === null) {
			return {
				kind: "refused",
				violation: `verification_request_identity_missing:${itemId}`,
				model: this.committed,
				projection: this.projection,
			}
		}
		const verdict = verifyItemContract(itemId, contract, this.verificationDeps, attempt)
		return this.consumeVerification(
			itemId,
			verdict.receiptId,
			"host_observation",
			verdict.verdict,
			bound.conditionId,
			bound.pendingRequestRevision,
		)
	}

	// -- internals ----------------------------------------------------------

	/**
	 * Propose an evidence-backed MODEL ATTESTATION for a semantic obligation.
	 *
	 * The host supplies the two trusted inputs and nothing else:
	 *
	 *   - the ACTUAL evidence-reference resolution (a reference that does not
	 *     resolve makes the attestation inadmissible, and resolution is validity
	 *     of the reference, NOT semantic correctness);
	 *   - the item's authorized `conditionId`, taken from committed state so the
	 *     attestation cannot be retargeted at a different condition.
	 *
	 * The effective policy and the item's assurance class are read by the KERNEL
	 * from the committed snapshot: the model cannot grant itself either, and a
	 * host-verification requirement can never be attenuated into an attestation.
	 */
	async attestSemanticCompletion(input: {
		readonly itemId: string
		readonly attestationId: string
		readonly account: string
		readonly evidenceRefs: readonly string[]
		readonly limitations?: readonly string[]
	}): Promise<TWLOpOutcome> {
		const current = this.committed.items.find((item) => item.itemId === input.itemId)
		if (!current) {
			return {
				kind: "refused",
				violation: `unknown_item:${input.itemId}`,
				model: this.committed,
				projection: this.projection,
			}
		}
		const resolved: string[] = []
		const unresolved: string[] = []
		for (const ref of input.evidenceRefs) {
			let ok = false
			try {
				ok = this.verificationDeps.resolveEvidenceRef(ref)
			} catch {
				ok = false
			}
			if (ok) resolved.push(ref)
			else unresolved.push(ref)
		}
		const outcome = await this.run({
			tag: "attest_semantic_completion",
			itemId: input.itemId,
			attestationId: input.attestationId,
			conditionId: current.conditionId,
			requestRevision: current.pendingRequestRevision ?? -1,
			account: input.account,
			evidence: { resolved, unresolved },
			limitations: [...(input.limitations ?? [])],
		})
		// The kernel owns admissibility. When it refuses because a reference did
		// not resolve, the refusal NAMES the references so the model can obtain
		// admissible evidence instead of guessing; no verdict is added here.
		if (outcome.kind === "refused" && unresolved.length > 0) {
			return { ...outcome, unresolvedEvidenceRefs: unresolved }
		}
		return outcome
	}

	/**
	 * Apply one operation with the commit ordering.
	 *
	 * The kernel is handed the EXACT committed snapshot, so the candidate is
	 * always evaluated from durable state and the worker can never run ahead of
	 * it. `expectRevision` is the committed revision, so the kernel's own
	 * stale-revision guard is exercised on every call.
	 *
	 * Operations are serialized: a second operation cannot observe a half-applied
	 * first one.
	 */
	private run(operation: Record<string, unknown>, runtimeOwnedScheduling = false): Promise<TWLOpOutcome> {
		const result = this.tail.then(() => this.runExclusive(operation, runtimeOwnedScheduling))
		// Keep the chain alive even when the operation rejects.
		this.tail = result.then(
			() => undefined,
			() => undefined,
		)
		return result
	}

	private async runExclusive(operation: Record<string, unknown>, runtimeOwnedScheduling: boolean): Promise<TWLOpOutcome> {
		const previous = this.committed

		if (this.ambiguousCause !== null) {
			return {
				kind: "commit_failed",
				cause: `durable state is ambiguous (${this.ambiguousCause}); reconcile() before mutating`,
				committedModel: previous,
				committedRevision: previous.revision,
				projection: this.projection,
			}
		}

		let step: TWLStepResult
		try {
			step = await this.kernel.apply({ ...operation, expectRevision: previous.revision }, previous)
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

		// Round charging is an accounting observation and host-owned continuation
		// of outstanding work is runtime-owned scheduling: neither is a MODEL
		// engineering decision, so neither may advance the token the model forms
		// its proposals against. Every other transition is engineering intent.
		const advancesEngineering = String(operation.tag) !== "record_round" && !runtimeOwnedScheduling
		if (!this.commitCandidate(step, advancesEngineering)) {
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
	 *
	 * A failure marks the durable state AMBIGUOUS: the candidate is not published,
	 * no dependent effect runs, and further mutation is refused until
	 * `reconcile()` re-reads the store.
	 */
	private commitCandidate(step: TWLStepResult, advancesEngineering: boolean): boolean {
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
				this.markAmbiguous(`acknowledgement mismatch at revision ${candidate.revision}`, candidate, advancesEngineering)
				return false
			}
			if (expectedTransitionId !== null && ack.transitionId !== expectedTransitionId) {
				this.markAmbiguous(
					`acknowledgement transition mismatch at revision ${candidate.revision}`,
					candidate,
					advancesEngineering,
				)
				return false
			}
		} catch (error) {
			this.markAmbiguous(error instanceof Error ? error.message : String(error), candidate, advancesEngineering)
			return false
		}
		this.committed = candidate
		this.projection = step.projection
		if (advancesEngineering) this.engineeringRevision = candidate.revision
		return true
	}

	/**
	 * Record an ambiguous acknowledgement together with the EXACT candidate that
	 * may or may not have landed, so reconciliation can recognise it.
	 */
	private markAmbiguous(cause: string, candidate: TWLSnapshotJson, advancesEngineering: boolean): void {
		this.ambiguousCause = cause
		this.ambiguousCandidate = candidate
		this.ambiguousAdvancesEngineering = advancesEngineering
	}

	private clearAmbiguous(): void {
		this.ambiguousCause = null
		this.ambiguousCandidate = null
		this.ambiguousAdvancesEngineering = false
	}

	/** True while the durable state is ambiguous and further mutation is refused. */
	needsReconciliation(): boolean {
		return this.ambiguousCause !== null
	}

	/**
	 * Re-establish which revision is actually durable, after an ambiguous write.
	 *
	 * The durable snapshot is re-read and re-validated:
	 *
	 *   - equal to the committed revision → nothing landed; the ledger resumes
	 *     from that revision and the ambiguity is cleared;
	 *   - exactly one ahead → the write DID land; the kernel restores it and the
	 *     ledger adopts it as durable state (restoration is distinguished from any
	 *     subsequent recovery transition);
	 *   - anything else is unreconcilable and stays closed.
	 */
	reconcile(): Promise<TWLOpOutcome> {
		const result = this.tail.then(() => this.reconcileExclusive())
		this.tail = result.then(
			() => undefined,
			() => undefined,
		)
		return result
	}

	private async reconcileExclusive(): Promise<TWLOpOutcome> {
		const previous = this.committed
		const fail = (cause: string): TWLOpOutcome => ({
			kind: "commit_failed",
			cause,
			committedModel: previous,
			committedRevision: previous.revision,
			projection: this.projection,
		})

		if (this.ambiguousCause === null) {
			return fail("no reconciliation is pending")
		}

		let durable: TWLSnapshotJson | null
		try {
			durable = this.store.read(previous.sessionId)
		} catch (error) {
			return fail(`durable ledger unreadable (${error instanceof Error ? error.message : String(error)})`)
		}
		if (durable === null) {
			return fail("durable ledger disappeared during reconciliation")
		}
		if (!snapshotValid(durable)) {
			return fail("durable ledger snapshot does not satisfy the snapshot invariants")
		}
		if (durable.revision === previous.revision) {
			// Revision equality is NOT enough: the durable state must be the EXACT
			// previously committed snapshot. A different snapshot at the same
			// revision is conflicting durable state, and adopting it would silently
			// manufacture a different committed state under one revision.
			if (!sameSnapshot(durable, previous)) {
				return fail(`durable revision ${durable.revision} conflicts with the committed snapshot at that revision`)
			}
			this.clearAmbiguous()
			return {
				kind: "not_persisted",
				model: previous,
				effect: { kind: "no_effect" },
				projection: this.projection,
			}
		}
		if (durable.revision !== previous.revision + 1) {
			return fail(`durable revision ${durable.revision} is not reconcilable from committed revision ${previous.revision}`)
		}
		// Revision arithmetic is NOT identity. The durable state must be the EXACT
		// candidate whose acknowledgement failed; anything else is a conflicting
		// durable write and mutation stays blocked.
		if (this.ambiguousCandidate === null || !sameSnapshot(durable, this.ambiguousCandidate)) {
			return fail(
				`durable revision ${durable.revision} is not the exact attempted candidate; conflicting durable state, mutation remains blocked`,
			)
		}
		const step = await this.kernel.apply({ tag: "restore_snapshot", snapshot: durable }, null)
		if (step.effect.kind === "refuse_transition") {
			return fail(`kernel refused reconciliation restore: ${step.effect.violation}`)
		}
		// ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W4.A).
		//
		// ADOPT THE EXACT CANDIDATE.
		//
		// `restore_snapshot` is the LOAD-TIME transition: it clears
		// `activeItemId`, sets `suspended = true` and stamps a new
		// `lastTransitionId`, all WITHOUT advancing the durable revision. Using
		// its model here would mean the committed snapshot differs from the
		// durable candidate at the same revision — silently changing canonical
		// engineering state (who owns the quantum, whether the ledger is
		// suspended, the transition identity) and then writing that divergence
		// under the candidate's revision.
		//
		// Reconciliation is not a load. The durable candidate is the exact state
		// whose acknowledgement was lost, so it is adopted verbatim. The
		// suspension/`activeItemId` cleanup that `restore_snapshot` performs is a
		// NON-AUTHORITATIVE EXECUTION VIEW here (the kernel returns it as the
		// projection); it is not persisted, and any real suspension or
		// interrupted-execution recovery must be its own persisted transition.
		this.committed = durable
		this.projection = step.projection
		// Keep the engineering baseline consistent with what was actually adopted:
		// an accounting-only candidate must not move it.
		if (this.ambiguousAdvancesEngineering) this.engineeringRevision = step.model.revision
		this.clearAmbiguous()
		return {
			kind: "committed",
			model: step.model,
			effect: { kind: "no_effect" },
			projection: step.projection,
		}
	}
}
