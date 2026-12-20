import type { TurnPhase, TurnState } from "@shared/ExtensionMessage"
import {
	classifyPauseCauseFromWriter,
	type PauseCauseResolution,
	type PauseCauseResolver,
	type PauseReasonProjection,
} from "@shared/pause-reason"
import {
	recordTurnStateWriterProvenance,
	type TurnStateWriterIdentity,
	type TurnStateWriterProvenanceRecord,
} from "@shared/turn-state-writer-provenance"
import { recordExtensionHostHotloopPhaseWrite } from "./extension-host-hotloop-diagnostic"
import type { MessageIdMinter } from "./message-id-minter"

// Authoritative UI-mode tracker for the current agent turn.
//
// The backend knows the true phase at every SDK lifecycle point (it drives the session and owns
// every interaction promise), so it sets the phase explicitly here rather than letting the
// webview infer it from the tail of the message array. The webview renders
// footer/buttons/thinking from this.
//
// Each transition stamps a fresh `seq` from the shared minter so the webview keeps only the
// newest TurnState and ignores stale/out-of-order ones (a late "streaming" can never overwrite
// a newer "completed").

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / F5):
 * the phase listener signature.
 *
 * The THIRD argument is the epoch of the committed write — the
 * EXISTING conversation/replica fence (`MessageIdMinter.epoch`) that
 * every production phase writer already stamps through
 * `TurnStateWriterIdentity.epoch`. It is `undefined` when the
 * committed writer supplied no epoch (the legacy untagged path).
 *
 * The parameter is APPENDED, so every existing listener that declares
 * fewer parameters keeps working unchanged (TypeScript allows a
 * listener with fewer parameters to satisfy a wider signature).
 */
export type TurnPhaseListener = (phase: TurnPhase, anchorTs: number | undefined, epoch: number | undefined) => void

export class TurnStateTracker {
	private phase: TurnPhase = "idle"
	private anchorTs: number | undefined
	private seq: number
	private listeners: TurnPhaseListener[] = []
	/**
	 * ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01-PROMPT-ORIGIN01
	 * / B2PO01: the writer identity of the CURRENTLY COMMITTED phase.
	 *
	 * WHY THIS EXISTS:
	 *   A consumer that needs to know "WHICH writer published the phase
	 *   that is committed right now" cannot infer it from the phase VALUE
	 *   alone: several distinct writers legitimately publish `resumable`
	 *   (the BCB hold, the cancel path, the containment-failure hold).
	 *
	 *   The predecessor's `bcbHoldResumablePublished` coordinator flag
	 *   tried to carry that fact in coordinator-private state. That is
	 *   UNSOUND: the production CANCEL path writes the phase DIRECTLY to
	 *   this tracker (`SdkController.cancelTask` ->
	 *   `turnStateTracker.setWithWriter(..., "controller-cancel-task")`),
	 *   bypassing the coordinator entirely, so the coordinator's flag
	 *   survives the cancel and then describes a `resumable` this
	 *   coordinator did NOT publish.
	 *
	 *   Deriving the fact from the COMMITTED WRITER makes it
	 *   self-consistent by construction: the moment ANY writer (the
	 *   cancel path included) replaces the committed phase, the
	 *   committed writer identity changes with it and no stale
	 *   classification can survive.
	 */
	private writerId: TurnStateWriterIdentity["writerId"] = "unknown-legacy-writer"

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / F5):
	 * the epoch of the CURRENTLY COMMITTED phase.
	 *
	 * The epoch is the EXISTING conversation/replica fence
	 * (`MessageIdMinter.epoch`) that every production phase writer
	 * already stamps through `TurnStateWriterIdentity.epoch`. This
	 * tracker does not INVENT an epoch — it records the one its
	 * writers supplied and exposes it so a consumer that must reject
	 * a stale epoch can bind to the SAME authority instead of
	 * maintaining a parallel counter.
	 *
	 * `undefined` means "the committed writer supplied no epoch"
	 * (the legacy untagged `set()` path and the test harnesses). A
	 * consumer MUST treat `undefined` as "no epoch constraint" rather
	 * than as epoch 0.
	 */
	private committedEpoch: number | undefined

	/**
	 * ACT-CLINEMM-OPD-01 — THE AUTHORITATIVE PAUSE REASON of the CURRENTLY
	 * COMMITTED `resumable` phase.
	 *
	 * It is replaced in the SAME mutation as the phase (exactly like the
	 * committed writer identity and the committed epoch), so a consumer can
	 * never observe a `resumable` phase paired with a STALE cause, and ANY
	 * later phase transition clears it.
	 */
	private pauseReason: PauseReasonProjection | undefined

	/**
	 * ACT-CLINEMM-OPD-01-C1 — SOURCE OCCURRENCES already bound to a committed
	 * pause.
	 *
	 * WHY THIS EXISTS
	 * ---------------
	 * A session is NOT an execution occurrence. The applied-stop evidence the
	 * host resolves for a `resumable` transition belongs to a SPECIFIC runtime
	 * execution occurrence (the snapshot's own run). Once that occurrence has
	 * been attributed to a committed pause, the SAME occurrence must never
	 * establish the cause of a DIFFERENT, LATER pause: the runtime interruption
	 * of a second run in the same session must resolve its OWN applied stop (or
	 * degrade to `unavailable`), never inherit the first run's cause.
	 *
	 * Bounded (oldest-first eviction) so a long-lived tracker cannot grow
	 * without bound.
	 */
	private readonly consumedSourceOccurrences = new Set<string>()

	constructor(
		private readonly minter: MessageIdMinter,
		/**
		 * ACT-CLINEMM-OPD-01: the HOST-side applied-stop evidence resolver.
		 *
		 * Consulted ONLY for a writer whose identity alone does not establish
		 * the cause (i.e. a runtime interruption). Absent, or returning
		 * `undefined`, degrades EXPLICITLY to the unavailable cause — never a
		 * guessed category.
		 */
		private readonly resolvePauseCause?: PauseCauseResolver,
	) {
		this.seq = minter.nextSeq()
	}

	/**
	 * Set the phase (and optional anchor message ts), advancing seq. No-op metadata if unchanged.
	 *
	 * Listeners are notified synchronously AFTER the snapshot is updated,
	 * iterating over a snapshot of the listener array so a listener that
	 * unsubscribes itself or another listener does not affect iteration.
	 *
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION03:
	 *
	 * Observer isolation — this method MUST remain authoritative. A
	 * throwing listener cannot:
	 *   - prevent later listeners from running
	 *   - cause `set()` itself to throw (which would unwind the
	 *     production caller: `cancelTask`, `askResponse`,
	 *     `initTask`, the turn coordinator, etc.)
	 *   - leave the tracker's internal state in a partial half-applied
	 *     position
	 *
	 * Throws are swallowed silently (this primitive deliberately does
	 * not couple to a Logger service). Callers that need observability
	 * over their own subscriber should wrap their callback in
	 * try/catch before passing it to `subscribe()`. The
	 * `TaskTelemetryTracker` observer is wrapped that way as well
	 * (defense in depth).
	 *
	 * Subscribers MUST NOT mutate the tracker or rely on synchronous
	 * re-entrant `set()` calls from within a listener — observers are
	 * fire-and-forget projections.
	 *
	 * ACT-CLINEMM-LEGACY-TURNSTATE-WRITER-PROVENANCE01:
	 *
	 * `set()` is a legacy alias for `setWithWriter(phase, anchorTs,
	 * { writerId: "unknown-legacy-writer" })`. New code SHOULD call
	 * `setWithWriter()` directly with a tagged identity from the
	 * closed writerId union. The legacy alias preserves
	 * byte/semantic equivalence for every pre-existing caller when
	 * the diagnostic is disabled (WPROV06).
	 */
	set(phase: TurnPhase, anchorTs?: number): void {
		this.setWithWriter(phase, anchorTs, { writerId: "unknown-legacy-writer" })
	}

	/**
	 * ACT-CLINEMM-LEGACY-TURNSTATE-WRITER-PROVENANCE01:
	 *
	 * Tagged-authority mutation seam. Behaves identically to `set()`
	 * with respect to the snapshot mutation and listener fan-out —
	 * the only addition is stamping one `TurnStateWriterProvenanceRecord`
	 * to the diagnostic ring when the diagnostic is enabled. When the
	 * diagnostic is disabled (the production default), the stamp is
	 * a complete no-op and this method is byte/semantic-equivalent
	 * to `set()` (verified by WPROV06).
	 *
	 * The previous snapshot is read BEFORE the mutation so the
	 * `previous.phase/seq/anchorTs` triple is the authoritative
	 * "what was overwritten" witness. The committed snapshot is read
	 * AFTER the mutation so the `committed` triple reflects the
	 * post-mint seq exactly.
	 *
	 * `taskId` / `epoch` are optional on the identity. SdkController
	 * stamps them when the active session is known; coordinators that
	 * run with a generic callback can pass `undefined`.
	 */
	setWithWriter(phase: TurnPhase, anchorTs: number | undefined, identity: TurnStateWriterIdentity): void {
		const previousPhase = this.phase
		const previousSeq = this.seq
		const previousAnchorTs = this.anchorTs
		const requestedAnchorTs = anchorTs

		this.phase = phase
		this.anchorTs = anchorTs
		this.seq = this.minter.nextSeq()
		// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01-PROMPT-ORIGIN01
		// / B2PO01: the committed writer identity travels WITH the
		// committed phase. Any writer that replaces the phase (including
		// the production CANCEL path, which writes this tracker directly)
		// replaces the identity in the same mutation, so a consumer can
		// never observe a phase paired with a STALE writer.
		this.writerId = identity.writerId
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 /
		// F5): record the committed epoch alongside the committed
		// writer. The identity is replaced in the SAME mutation as the
		// phase, so a consumer can never observe a phase paired with a
		// STALE epoch.
		this.committedEpoch = identity.epoch
		// ACT-CLINEMM-OPD-01 — THE PAUSE CAUSE TRAVELS WITH THE COMMITTED
		// PHASE. It is derived from the accepted/applied authoritative
		// transition and stamped with the SAME committed identity (seq,
		// writerId, taskId, epoch) in the SAME mutation, so:
		//   - a `resumable` phase is never published without its cause
		//     (absent/ambiguous -> explicit `unavailable`);
		//   - ANY later phase transition clears it (resume, completion,
		//     failure, idle, a new execution episode) — no stale pause
		//     explanation can survive;
		//   - the writer identity alone establishes an operator
		//     interruption; every other writer must supply APPLIED stop
		//     evidence or degrade to `unavailable`.
		this.pauseReason = phase === "resumable" ? this.buildPauseReason(identity, previousPhase) : undefined

		// ACT-CLINEMM-EXTENSION-HOST-SESSION-EVENT-HOTLOOP01:
		// Record the EH2 discriminator witness BEFORE the diagnostic
		// stamp and listener fan-out. The diagnostic must capture
		// every attempted write (whether or not the phase actually
		// changed) so the redundancy ratio is honest.
		recordExtensionHostHotloopPhaseWrite({
			changed: previousPhase !== phase,
			writer: identity.writerId,
		})

		const record: TurnStateWriterProvenanceRecord = {
			capturedAt: Date.now(),
			writerId: identity.writerId,
			taskId: identity.taskId,
			epoch: identity.epoch,
			previous: {
				phase: previousPhase,
				seq: previousSeq,
				anchorTs: previousAnchorTs,
			},
			requested: {
				phase,
				anchorTs: requestedAnchorTs,
			},
			committed: {
				phase: this.phase,
				seq: this.seq,
				anchorTs: this.anchorTs,
			},
		}
		// Diagnostic stamp happens AFTER the snapshot mutation so
		// the committed triple always reflects the post-mint state.
		// The stamp is a synchronous in-process ring-buffer append
		// with no I/O and no exceptions thrown out of the module —
		// a stamp failure (e.g. disable-flag race) is a silent skip
		// and cannot unwind the production caller.
		recordTurnStateWriterProvenance(record)

		for (const listener of [...this.listeners]) {
			try {
				// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01
				// (AMENDMENT-01 / F5): the committed epoch travels with
				// the phase so a consumer can reject a stale-epoch
				// write using the EXISTING fence authority.
				listener(phase, anchorTs, this.committedEpoch)
			} catch {
				// Observation must not veto the authoritative transition.
				// Subsequent listeners still run; the phase mutation has
				// already been committed to the snapshot.
			}
		}
	}

	/**
	 * ACT-CLINEMM-OPD-01 — build the authoritative pause reason for ONE
	 * committed `resumable` transition.
	 *
	 * The committed writer identity is the first authority: an
	 * operator-interruption writer establishes the cause on its own. Every
	 * other writer must be resolved from APPLIED stop evidence; an absent or
	 * ambiguous resolution degrades EXPLICITLY to `unavailable`.
	 *
	 * The identity is stamped HERE from the committed mutation, never from a
	 * later read, so the cause can never be attributed to a foreign
	 * transition.
	 */
	private buildPauseReason(identity: TurnStateWriterIdentity, previousPhase: TurnPhase): PauseReasonProjection {
		const fromWriter = classifyPauseCauseFromWriter(identity.writerId)
		let resolution: PauseCauseResolution | undefined =
			fromWriter !== undefined ? { cause: fromWriter } : this.resolvePauseCause?.(identity.writerId)

		// ACT-CLINEMM-OPD-01-C1 — OCCURRENCE BINDING.
		//
		// A cause resolved from APPLIED stop evidence belongs to that evidence's
		// SOURCE execution occurrence (the runtime run the snapshot describes).
		// A session is NOT an execution occurrence, so the SAME source
		// occurrence must never establish the cause of a NEW, LATER pause.
		//
		// A DUPLICATE/late re-commit of the SAME pause (the previously
		// committed phase was already `resumable`) is NOT a new occurrence — it
		// preserves the accepted cause and keeps its identity.
		const isDuplicateOfSamePause = previousPhase === "resumable" && this.pauseReason !== undefined
		let sourceOccurrence: string | undefined
		if (resolution !== undefined && resolution.cause !== "unavailable") {
			sourceOccurrence = resolution.sourceOccurrence
			if (sourceOccurrence !== undefined) {
				const alreadyConsumed = this.consumedSourceOccurrences.has(sourceOccurrence)
				if (alreadyConsumed && !isDuplicateOfSamePause) {
					// Evidence from an occurrence already attributed to a PRIOR
					// committed pause cannot justify a NEW pause: degrade to the
					// explicit `unavailable` cause with no source attribution.
					resolution = { cause: "unavailable" }
					sourceOccurrence = undefined
				} else if (!alreadyConsumed) {
					this.consumeSourceOccurrence(sourceOccurrence)
				}
			}
		}

		return {
			cause: resolution?.cause ?? "unavailable",
			seq: this.seq,
			writerId: identity.writerId,
			...(identity.taskId !== undefined ? { taskId: identity.taskId } : {}),
			...(identity.epoch !== undefined ? { epoch: identity.epoch } : {}),
			...(sourceOccurrence !== undefined ? { sourceOccurrence } : {}),
			...(resolution?.detail !== undefined ? { detail: resolution.detail } : {}),
		}
	}

	/**
	 * ACT-CLINEMM-OPD-01-C1 — record a SOURCE execution occurrence as bound to a
	 * committed pause.
	 *
	 * Bounded: the oldest entry is evicted when the bound is exceeded, so a
	 * long-lived tracker cannot grow without bound. (The retention that
	 * supplies the evidence holds at most `SDK_ABORT_CAUSE_MAX_SNAPSHOTS`
	 * snapshots, so a bound well above that never evicts a still-resolvable
	 * occurrence in practice.)
	 */
	private consumeSourceOccurrence(sourceOccurrence: string): void {
		this.consumedSourceOccurrences.add(sourceOccurrence)
		const MAX_CONSUMED_SOURCE_OCCURRENCES = 64
		while (this.consumedSourceOccurrences.size > MAX_CONSUMED_SOURCE_OCCURRENCES) {
			const oldest = this.consumedSourceOccurrences.values().next()
			if (oldest.done) {
				break
			}
			this.consumedSourceOccurrences.delete(oldest.value)
		}
	}

	/**
	 * Subscribe to phase transitions. The listener is invoked synchronously
	 * after every `set()` call, including no-op transitions (the same
	 * phase value passed twice still notifies). Subscribers should
	 * idempotently project the new phase; this is the canonical seam
	 * for "the visible task just reached a terminal phase" observers.
	 *
	 * Returns an unsubscribe function.
	 *
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION01: the
	 * TaskTelemetryTracker uses this hook to freeze the elapsed clock
	 * on `error` / `resumable` / `completed` transitions without
	 * sprinkling `endTask()` calls through SdkController.
	 *
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION03: observer
	 * isolation (see `set()` JSDoc). Throws from a listener are
	 * swallowed — this seam is observation-only and must never
	 * influence the authoritative task-control path.
	 */
	subscribe(listener: TurnPhaseListener): () => void {
		this.listeners.push(listener)
		return () => {
			const i = this.listeners.indexOf(listener)
			if (i >= 0) {
				this.listeners.splice(i, 1)
			}
		}
	}

	/** Current immutable snapshot for inclusion in the state payload. */
	get(): TurnState {
		return {
			phase: this.phase,
			anchorTs: this.anchorTs,
			seq: this.seq,
			...(this.pauseReason !== undefined ? { pauseReason: this.pauseReason } : {}),
		}
	}

	get currentPhase(): TurnPhase {
		return this.phase
	}

	/**
	 * ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01-PROMPT-ORIGIN01
	 * / B2PO01: the writer identity of the CURRENTLY COMMITTED phase.
	 *
	 * This is the SELF-CONSISTENT replacement for a coordinator-private
	 * "who published the committed phase" flag: because the identity is
	 * replaced in the SAME mutation as the phase, a consumer that reads
	 * it can never see a stale classification.
	 */
	get currentWriterId(): TurnStateWriterIdentity["writerId"] {
		return this.writerId
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / F5):
	 * the epoch of the CURRENTLY COMMITTED phase.
	 *
	 * See `committedEpoch`. `undefined` means the committed writer
	 * supplied no epoch — a consumer MUST treat that as "no epoch
	 * constraint", NOT as epoch 0.
	 */
	get currentEpoch(): number | undefined {
		return this.committedEpoch
	}
}
