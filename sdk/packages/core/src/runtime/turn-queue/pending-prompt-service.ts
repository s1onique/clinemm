import { type AgentMode, normalizeUserInput } from "@cline/shared";
import { nanoid } from "nanoid";
import type {
	CoreSessionEvent,
	SessionPendingPrompt,
} from "../../types/events";
import type { ActiveSession } from "../../types/session";
import type {
	PendingPromptMutationResult,
	PendingPromptsDeleteInput,
	PendingPromptsUpdateInput,
} from "../host/runtime-host";

export type PendingPromptDelivery = "queue" | "steer";

/**
 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
 *
 * Narrow runtime-control discriminator that survives the queue round-trip.
 * The host sets this ONLY for continuations emitted by the trusted host
 * (e.g. the completion-continuation BCB01 turn). When set, the runtime
 * stamps the corresponding AgentMessage with `runtimeAuthority =
 * "host_runtime_control"` and `kind = "runtime_completion_continuation"`
 * on the persisted transcript — a STRUCTURAL provenance tag NOT user-writable.
 *
 * Why this exists: the predecessor used a textual `[runtime-control: ...]`
 * suffix as the only trust discriminator, which collapsed at the model
 * boundary because identical text could be forged. The structural fix
 * requires a host-only provenance bit carried outside the prompt string
 * that survives enqueue → drain → deps.send → AgentRuntime →
 * state.messages → model request.
 *
 * Closed enum: only host-internal seams may emit these values. Tests that
 * need to assert "this came from the host" must consult this field; the
 * prompt text alone is no longer evidence of authority.
 */
export type RuntimeControlKind = "completion_continuation_control";

export interface PendingPromptEntry {
	id: string;
	prompt: string;
	mode?: AgentMode;
	delivery: PendingPromptDelivery;
	userImages?: string[];
	userFiles?: string[];
	/**
	 * ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P1 fix):
	 * Optional job correlation token. The host (terminal wake path)
	 * supplies it when the enqueue was driven by a background command
	 * completion; the explicit user path leaves it undefined. Used
	 * only by the optional CCARD capture hooks (drain + dispatch) so
	 * the JSONL can correlate one logical job through C4 → C5 → C6.
	 */
	jobId?: string;
	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
	 *
	 * Optional host-runtime-control provenance discriminator. Set ONLY by
	 * trusted host seams (the SdkController continuation factory). When
	 * present, the runtime tags the resulting AgentMessage with structural
	 * metadata so the model boundary sees authority distinct from a
	 * user-typed prompt. Survives the queue round-trip
	 * (enqueue → drain → deps.send).
	 */
	runtimeControlKind?: RuntimeControlKind;
	/**
	 * ACT-CLINEMM-BJCC-03-C3 (NTSC01) / BJCC-03-C3-C1 (W2) — BATCH PROVENANCE.
	 *
	 * Present ONLY on an entry returned by `shiftCoalescedTerminalWakes` when
	 * MORE THAN ONE queued entry was consolidated into it, and it holds exactly
	 * the QUEUE-ENTRY identities (`PendingPromptEntry.id`, the first merged
	 * entry first).
	 *
	 * It deliberately carries NO job identities and NO observation identities:
	 * a queue entry's `jobId` is the terminal-wake correlation token of the
	 * FIRST merged entry only, and the terminal identities are carried by the
	 * prompt text itself (every wake block is concatenated verbatim). A consumer
	 * that needs per-job provenance must read the prompt it actually delivers —
	 * this field is the queue-entry set, nothing more.
	 */
	coalescedPromptIds?: readonly string[];
}

/**
 * ACT-CLINEMM-BJCC-03-C3 (NTSC01) — byte ceiling for ONE coalesced
 * terminal-wake continuation prompt.
 *
 * Each individual terminal-wake prompt is already bounded
 * (`NOTIFY_WAKE_PROMPT_MAX_BYTES`). Coalescing concatenates them VERBATIM (so
 * every job identity, terminal state, exit code, reason and retained output
 * block survives), and this cap keeps the single delivered continuation
 * inside a conservative context budget: once the next entry would exceed it,
 * that entry (and every entry behind it) is left queued and drains on the next
 * admission boundary.
 */
export const COALESCED_TERMINAL_WAKE_MAX_BYTES = 32_768

export interface PendingPromptQueueState {
	pendingPrompts: PendingPromptEntry[];
}

export interface PendingPromptsControllerDeps {
	getSession(sessionId: string): ActiveSession | undefined;
	emit(event: CoreSessionEvent): void;
	send(input: {
		sessionId: string;
		prompt: string;
		mode?: AgentMode;
		userImages?: string[];
		userFiles?: string[];
		/**
		 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
		 * Optional forward of the structural authority discriminator.
		 * The host-side `runTurn` reads this and tags the
		 * AgentMessage produced by the resumed model turn with the
		 * matching `runtimeAuthority = "host_runtime_control"` +
		 * `kind = "runtime_completion_continuation"` metadata.
		 */
		runtimeControlKind?: RuntimeControlKind;
	}): Promise<unknown>;
	/**
	 * ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01:
	 *
	 * Optional callback fired AFTER a successful queue enqueue.
	 * The callback receives the entry id that was actually pushed
	 * (or the previously-existing entry that survived the
	 * dedupe-by-prompt match). When undefined the controller is a
	 * no-op (default — keeps the SDK package independent of the
	 * apps/vscode capture module).
	 *
	 * `jobId` is supplied when the host caller knew it (terminal
	 * wake path); undefined otherwise (explicit user follow-up).
	 */
	onEnqueue?: (input: {
		sessionId: string;
		delivery: PendingPromptDelivery;
		promptId: string;
		jobId?: string;
		/**
		 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
		 * Optional structural authority discriminator surfaced at C4
		 * so the optional CCARD-style JSONL can correlate
		 * host-runtime continuations without scanning prompt text.
		 */
		runtimeControlKind?: RuntimeControlKind;
	}) => void;
	/**
	 * ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P0+P1 fix):
	 *
	 * Optional callback fired AFTER the destructive shift but BEFORE
	 * the controller schedules the actual send. The callback receives
	 * the dequeued entry (so C5 `pending_prompt_dequeued` is
	 * observed once and only once per shift, even if the subsequent
	 * dispatch retries). Carries `jobId` so the JSONL can correlate
	 * one logical job through C4 → C5 → C6.
	 *
	 * This hook is the C5 OBSERVATION SEAM; C6 is the distinct
	 * `onBeforeDispatch` hook (see below) so the diagnostic can
	 * distinguish a successful shift (C5=1) from a subsequently
	 * scheduled dispatch (C6=1) versus a duplicate dispatch
	 * (C6=2 with a single C5).
	 *
	 * When undefined the controller is a no-op.
	 */
	onBeforeDrain?: (input: {
		sessionId: string;
		promptId: string;
		delivery: PendingPromptDelivery;
		jobId?: string;
		/**
		 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
		 * Surfaces the entry's structural authority at C5.
		 */
		runtimeControlKind?: RuntimeControlKind;
	}) => void;
	/**
	 * ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P0 fix):
	 *
	 * Optional callback fired IMMEDIATELY BEFORE the actual
	 * `deps.send(...)` invocation in the drain loop. This is the
	 * distinct C6 `continuation_scheduled` seam — independent of
	 * the C5 dequeue so a duplicate dispatch (two sends for one
	 * drain) is observable as C6=2 with C5=1.
	 *
	 * Without this hook a re-entry into the dispatch path could be
	 * invisible because the queue has already been drained.
	 *
	 * When undefined the controller is a no-op.
	 */
	onBeforeDispatch?: (input: {
		sessionId: string;
		promptId: string;
		delivery: PendingPromptDelivery;
		jobId?: string;
		/**
		 * ACT-CLINEMM-BJCC-08 (W4) — BATCH PROVENANCE AT DISPATCH.
		 *
		 * Present ONLY when `shiftCoalescedTerminalWakes` retired MORE THAN ONE
		 * queued entry with this single drain. It carries exactly the retired
		 * queue-entry identities (the aggregate entry's id first) — the same set
		 * `PendingPromptEntry.coalescedPromptIds` carries.
		 *
		 * It exists because the OBSERVATION cardinality must stay ONE per drain
		 * (C5/C6 are per-shift seams and the accepted NTSC01 scheduler
		 * cardinality is defined on them), while the completion authority must
		 * still learn that EVERY retired entry is being started by this one run.
		 * A consumer that ignores this field keeps the incumbent behaviour.
		 */
		retiredPromptIds?: readonly string[];
		/**
		 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
		 * Surfaces the entry's structural authority at C6 (the
		 * load-bearing seam before `deps.send` actually fires).
		 */
		runtimeControlKind?: RuntimeControlKind;
	}) => void;
	/**
	 * ACT-CLINEMM-BJCC-09 — QUEUE-ENTRY RETIREMENT.
	 *
	 * Optional callback fired AFTER a queue entry has been legitimately
	 * REMOVED and BEFORE `scheduleDrain`, once per retired identity (an
	 * aggregate entry reports every identity it stood for). The completion
	 * authority consumes it to withdraw the scheduling authority of an
	 * attempt that never started a run; without it a refused attempt's
	 * identity stayed scheduled forever and withheld completion on
	 * `pending_prompt` with an EMPTY physical queue.
	 *
	 * When undefined the controller is a complete no-op (the SDK stays
	 * independent of any apps/vscode capture module).
	 */
	onRetire?: (input: {
		sessionId: string;
		promptId: string;
		delivery: PendingPromptDelivery;
		jobId?: string;
	}) => void;
}

export interface PendingPromptEnqueueInput {
	prompt: string;
	mode?: AgentMode;
	delivery: PendingPromptDelivery;
	userImages?: string[];
	userFiles?: string[];
	/**
	 * ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P1 fix):
	 * Optional job correlation token. Threaded through to the
	 * `PendingPromptEntry.jobId` field so the optional
	 * `onBeforeDrain` + dispatch hooks can observe which background
	 * job a queued wake belongs to. When undefined (explicit user
	 * path) the entry simply carries no correlation.
	 */
	jobId?: string;
	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
	 * Optional host-runtime-control provenance discriminator. Same
	 * closed enum as `PendingPromptEntry.runtimeControlKind` — the
	 * trusted host may stamp this on continuations it owns so the
	 * queue round-trip preserves the authority signal.
	 */
	runtimeControlKind?: RuntimeControlKind;
}

export interface PendingPromptConsumeResult {
	entry?: PendingPromptEntry;
	prompts: SessionPendingPrompt[];
}

export class PendingPromptService {
	list(state: PendingPromptQueueState | undefined): SessionPendingPrompt[] {
		return state ? snapshotPrompts(state) : [];
	}

	update(
		state: PendingPromptQueueState | undefined,
		input: PendingPromptsUpdateInput,
	): PendingPromptMutationResult {
		if (!state) {
			return { sessionId: input.sessionId, prompts: [], updated: false };
		}
		const promptId = input.promptId.trim();
		const index = state.pendingPrompts.findIndex(
			(entry) => entry.id === promptId,
		);
		if (index < 0) {
			return {
				sessionId: input.sessionId,
				prompts: snapshotPrompts(state),
				updated: false,
			};
		}

		const existing = state.pendingPrompts[index];
		if (!existing) {
			return {
				sessionId: input.sessionId,
				prompts: snapshotPrompts(state),
				updated: false,
			};
		}
		const prompt =
			input.prompt === undefined
				? existing.prompt
				: normalizeUserInput(input.prompt).trim();
		if (!prompt) {
			throw new Error("prompt cannot be empty");
		}
		const delivery = input.delivery ?? existing.delivery;
		const next: PendingPromptEntry = {
			...existing,
			prompt,
			mode: input.mode ?? existing.mode,
			delivery,
		};
		state.pendingPrompts.splice(index, 1);
		insertUpdatedPrompt(state, next, index, existing.delivery);
		return {
			sessionId: input.sessionId,
			prompts: snapshotPrompts(state),
			prompt: snapshotPrompt(next),
			updated: true,
		};
	}

	delete(
		state: PendingPromptQueueState | undefined,
		input: PendingPromptsDeleteInput,
	): PendingPromptMutationResult {
		if (!state) {
			return { sessionId: input.sessionId, prompts: [], removed: false };
		}
		const promptId = input.promptId.trim();
		const index = state.pendingPrompts.findIndex(
			(entry) => entry.id === promptId,
		);
		if (index < 0) {
			return {
				sessionId: input.sessionId,
				prompts: snapshotPrompts(state),
				removed: false,
			};
		}
		const [removed] = state.pendingPrompts.splice(index, 1);
		return {
			sessionId: input.sessionId,
			prompts: snapshotPrompts(state),
			prompt: removed ? snapshotPrompt(removed) : undefined,
			removed: true,
		};
	}

	enqueue(
		state: PendingPromptQueueState,
		input: PendingPromptEnqueueInput,
	): SessionPendingPrompt[] {
		const {
			prompt,
			mode,
			delivery,
			userImages,
			userFiles,
			jobId,
			runtimeControlKind,
		} = input;
		const existingIndex = state.pendingPrompts.findIndex(
			(queued) => queued.prompt === prompt,
		);
		if (existingIndex >= 0) {
			const [existing] = state.pendingPrompts.splice(existingIndex, 1);
			const next: PendingPromptEntry = {
				...existing,
				prompt,
				mode: mode ?? existing.mode,
				userImages: userImages ?? existing.userImages,
				userFiles: userFiles ?? existing.userFiles,
				// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P1):
				// A re-enqueue of the same prompt retains its first jobId
				// unless a fresher jobId is explicitly supplied; this
				// matches the foreground dedupe semantics (the entry is
				// the same logical continuation).
				jobId: jobId ?? existing.jobId,
				// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
				// Trust first-wins: a fresher runtime-control-kind on a
				// re-enqueue upgrades an existing ordinary entry to a
				// runtime-control entry; an undefined fresher
				// runtime-control-kind does NOT downgrade a previously
				// stamped runtime-control entry. This matches the
				// security semantics — the host is the only authority
				// for the discriminator and a missing re-stamp is
				// indistinguishable from no host action.
				runtimeControlKind: runtimeControlKind ?? existing.runtimeControlKind,
			};
			if (delivery === "steer" || existing.delivery === "steer") {
				state.pendingPrompts.unshift({ ...next, delivery: "steer" });
			} else {
				state.pendingPrompts.push(next);
			}
		} else {
			const newEntry: PendingPromptEntry = {
				id: `pending_${Date.now()}_${nanoid(5)}`,
				prompt,
				mode,
				delivery,
				userImages,
				userFiles,
				// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P1):
				// jobId is preserved verbatim (may be undefined for
				// explicit user turns).
				jobId,
				// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
				runtimeControlKind,
			};
			if (delivery === "steer") {
				state.pendingPrompts.unshift(newEntry);
			} else {
				state.pendingPrompts.push(newEntry);
			}
		}
		return snapshotPrompts(state);
	}

	/**
	 * ACT-CLINEMM-BJCC-09 — RETIRED IDENTITY SET of ONE queue entry.
	 *
	 * An aggregate entry produced by `shiftCoalescedTerminalWakes` stands for
	 * every identity merged into it, so retiring the entry retires exactly
	 * that set (its own id when no coalescing happened). Read BEFORE the
	 * destructive removal, because the snapshot the removal returns is the
	 * wire projection and deliberately carries no batch provenance.
	 */
	retiredIdsFor(state: PendingPromptQueueState | undefined, promptId: string): string[] {
		if (!state) return [];
		const entry = state.pendingPrompts.find((queued) => queued.id === promptId.trim());
		if (!entry) return [];
		return entry.coalescedPromptIds ? [...entry.coalescedPromptIds] : [entry.id];
	}

	consumeSteer(state: PendingPromptQueueState): PendingPromptConsumeResult {
		const steerIndex = state.pendingPrompts.findIndex(
			(entry) => entry.delivery === "steer",
		);
		if (steerIndex < 0) {
			return { prompts: snapshotPrompts(state) };
		}
		const [entry] = state.pendingPrompts.splice(steerIndex, 1);
		return { entry, prompts: snapshotPrompts(state) };
	}

	/**
	 * ACT-CLINEMM-BJCC-03-C3 (NTSC01) — CONSOLIDATE COMPATIBLE TERMINAL WAKES AT
	 * THE EXISTING DELIVERY BOUNDARY.
	 *
	 * When N background jobs reach terminal state while ONE provider request is
	 * still in flight, N terminal wakes accumulate in this queue. Draining them
	 * one-by-one costs N provider continuations even though every required
	 * result is ALREADY available and the same observation work can be done in
	 * one turn.
	 *
	 * The consolidation is deliberately narrow and structural:
	 *
	 *  - the discriminator is `jobId`, which the HOST sets ONLY on the
	 *    background terminal-wake path (an explicit user prompt leaves it
	 *    undefined), so the rule applies by DATA SHAPE — never by provider,
	 *    prompt wording or string matching;
	 *  - only `delivery === "queue"` entries are eligible (`steer` is a user
	 *    gesture and is never merged);
	 *  - only entries ALREADY QUEUED at this boundary are merged: nothing waits
	 *    for a future result, so a terminal dependency that has not arrived yet
	 *    keeps its own immediate continuation and a staggered workload still
	 *    produces multiple continuations;
	 *  - prompts are concatenated VERBATIM, so every job identity, terminal
	 *    state, exit code, reason and retained output block survives, and the
	 *    result is bounded by COALESCED_TERMINAL_WAKE_MAX_BYTES.
	 *
	 * The returned entry carries `coalescedPromptIds` so a drained
	 * consolidation is identifiable for diagnostics.
	 */
	shiftCoalescedTerminalWakes(state: PendingPromptQueueState): PendingPromptConsumeResult {
		const entry = state.pendingPrompts.shift();
		if (!entry || entry.jobId === undefined || entry.delivery !== "queue") {
			return { entry, prompts: snapshotPrompts(state) };
		}
		const parts = [entry.prompt];
		// ACT-CLINEMM-BJCC-05-C1 (Q3.1) — BATCH-PROVENANCE CONSERVATION.
		//
		// RED (reproduced by `src/sdk/__tests__/queue-recoalesced-retry.bjcc05c1
		// .test.ts`): seeding this with `[entry.id]` substituted the AGGREGATE
		// identity for the entries it stands for. After a rejected dispatch the
		// aggregate entry is requeued and merged again, so `[A,B,C] + D` reported
		// only `[aggregate, D]` and B/C stopped being individually identifiable
		// even though their payloads were still present verbatim.
		//
		// An entry that already carries `coalescedPromptIds` keeps that original
		// set; only an entry coalesced for the first time is seeded with its own
		// id.
		const mergedPromptIds = entry.coalescedPromptIds ? [...entry.coalescedPromptIds] : [entry.id];
		let bytes = Buffer.byteLength(entry.prompt, "utf8");
		while (state.pendingPrompts.length > 0) {
			const next = state.pendingPrompts[0];
			if (!next || next.jobId === undefined || next.delivery !== "queue") break;
			const nextBytes = Buffer.byteLength(next.prompt, "utf8") + 2;
			if (bytes + nextBytes > COALESCED_TERMINAL_WAKE_MAX_BYTES) break;
			state.pendingPrompts.shift();
			parts.push(next.prompt);
			mergedPromptIds.push(next.id);
			bytes += nextBytes;
		}
		if (mergedPromptIds.length === 1) {
			return { entry, prompts: snapshotPrompts(state) };
		}
		return {
			entry: { ...entry, prompt: parts.join("\n\n"), coalescedPromptIds: mergedPromptIds },
			prompts: snapshotPrompts(state),
		};
	}

	shiftNext(state: PendingPromptQueueState): PendingPromptConsumeResult {
		const entry = state.pendingPrompts.shift();
		return { entry, prompts: snapshotPrompts(state) };
	}

	requeueFront(
		state: PendingPromptQueueState,
		entry: PendingPromptEntry,
	): SessionPendingPrompt[] {
		state.pendingPrompts.unshift(entry);
		return snapshotPrompts(state);
	}

	clear(state: PendingPromptQueueState): SessionPendingPrompt[] {
		state.pendingPrompts.length = 0;
		return [];
	}
}

export class PendingPromptsController {
	private readonly service = new PendingPromptService();

	constructor(private readonly deps: PendingPromptsControllerDeps) {}

	list(sessionId: string): SessionPendingPrompt[] {
		return this.service.list(this.deps.getSession(sessionId));
	}

	steerFirst(sessionId: string): PendingPromptMutationResult {
		// Selection and promotion share one synchronous runtime operation. No
		// client snapshot or asynchronous request can intervene between them.
		const session = this.deps.getSession(sessionId);
		const first = session?.pendingPrompts[0];
		if (!first || first.delivery === "steer") {
			return { sessionId, prompts: this.service.list(session), updated: false };
		}
		return this.update({ sessionId, promptId: first.id, delivery: "steer" });
	}

	update(input: PendingPromptsUpdateInput): PendingPromptMutationResult {
		const session = this.deps.getSession(input.sessionId);
		if (!session) {
			return { sessionId: input.sessionId, prompts: [], updated: false };
		}
		const result = this.service.update(session, input);
		this.emitPrompts(session);
		if (
			result.updated &&
			result.prompt?.delivery === "steer" &&
			!session.aborting
		) {
			session.agent.notifyPendingUserMessage();
		}
		this.scheduleDrain(input.sessionId, session);
		return result;
	}

	delete(input: PendingPromptsDeleteInput): PendingPromptMutationResult {
		const session = this.deps.getSession(input.sessionId);
		if (!session) {
			return { sessionId: input.sessionId, prompts: [], removed: false };
		}
		// ACT-CLINEMM-BJCC-09: an AGGREGATE entry stands for every identity the
		// incumbent coalescing (BJCC-05-C1 / NTSC01) merged into it, so
		// removing the entry retires exactly that set — never more.
		const retiredPromptIds = this.service.retiredIdsFor(session, input.promptId);
		const result = this.service.delete(session, input);
		this.emitPrompts(session);
		// ACT-CLINEMM-BJCC-09 — QUEUE-ENTRY RETIREMENT.
		//
		// A REMOVED entry never started a run in this attempt: the queue is
		// the authority for "this work was never admitted". Without reporting
		// the retirement, a scheduling attempt that was refused before
		// `run-started` (and whose entry is now gone) kept its scheduling
		// authority forever, withholding completion on `pending_prompt` with
		// an EMPTY physical queue. Reporting it lets the completion authority
		// withdraw exactly that obsolete attempt — never a started run (a
		// requeued-but-deleted entry cannot be running: `drain` shifts it off
		// the queue before dispatch) and never an unrelated prompt.
		if (result.removed && result.prompt) {
			const ids = retiredPromptIds.length > 0 ? retiredPromptIds : [result.prompt.id];
			for (const promptId of ids) {
				this.deps.onRetire?.({
					sessionId: input.sessionId,
					promptId,
					delivery: result.prompt.delivery,
					...(result.prompt.jobId !== undefined ? { jobId: result.prompt.jobId } : {}),
				});
			}
		}
		this.scheduleDrain(input.sessionId, session);
		return result;
	}

	enqueue(
		sessionId: string,
		entry: {
			prompt: string;
			mode?: AgentMode;
			delivery: "queue" | "steer";
			userImages?: string[];
			userFiles?: string[];
			/**
			 * ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01:
			 * Optional callback-supplied jobId correlation. Forwarded
			 * to the onEnqueue hook (C4 capture) when supplied so the
			 * host can correlate pending_prompt_enqueued records with
			 * the originating jobId (terminal wake path).
			 */
			jobId?: string;
			/**
			 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
			 * Optional host-runtime-control provenance discriminator.
			 * Threaded through to `PendingPromptEntry.runtimeControlKind`
			 * so the queue round-trip preserves the trust signal. Only
			 * the trusted host may set this; the controller MUST NOT
			 * invent a value.
			 */
			runtimeControlKind?: RuntimeControlKind;
		},
	): void {
		const session = this.deps.getSession(sessionId);
		if (!session) return;
		// The queue survives aborts and is visible while one settles, so
		// queue operations must keep working during the abort window: a
		// prompt typed right after Escape joins the queue instead of being
		// silently dropped, and queued prompts stay editable/deletable before
		// they auto-run. scheduleDrain/drain still refuse to run while the
		// abort is settling.
		const snapshots = this.service.enqueue(session, entry);
		this.emitPrompts(session);
		// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01:
		// C4 hook — fire the optional onEnqueue capture callback AFTER
		// the queue mutation, BEFORE scheduleDrain. The snapshot tail
		// identifies the entry actually pushed (or the
		// previously-existing entry that survived the dedupe-by-prompt
		// match). When no callback is supplied the host has no capture
		// seam installed (the production default).
		if (this.deps.onEnqueue) {
			const tail = snapshots[snapshots.length - 1];
			if (tail) {
				this.deps.onEnqueue({
					sessionId,
					delivery: entry.delivery,
					promptId: tail.id,
					...(entry.jobId !== undefined ? { jobId: entry.jobId } : {}),
					// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
					// Surface the structural authority bit at the C4
					// capture seam so the optional CCARD-style
					// diagnostic JSONL can correlate host-runtime
					// continuations by their trust class without
					// scanning prompt text.
					...(entry.runtimeControlKind !== undefined
						? { runtimeControlKind: entry.runtimeControlKind }
						: {}),
				});
			}
	}
		if (entry.delivery === "steer" && !session.aborting) {
			session.agent.notifyPendingUserMessage();
		}
		this.scheduleDrain(sessionId, session);
	}

	consumeSteer(sessionId: string): PendingPromptEntry | undefined {
		const session = this.deps.getSession(sessionId);
		if (!session) return undefined;
		const { entry: steer } = this.service.consumeSteer(session);
		if (!steer) return undefined;
		this.emitPrompts(session);
		this.emitSubmitted(session, steer);
		return steer;
	}

	/**
	 * Drops every queued prompt. Only called when the user aborts a
	 * queue-initiated turn — that gesture means "stop the queued work", not
	 * just "stop this response", so the remainder must not auto-run.
	 */
	discardQueue(session: ActiveSession): void {
		if (session.pendingPrompts.length === 0) return;
		this.service.clear(session);
		this.emitPrompts(session);
	}

	emitPrompts(session: ActiveSession): void {
		this.deps.emit({
			type: "pending_prompts",
			payload: {
				sessionId: session.sessionId,
				prompts: snapshotPrompts(session),
			},
		});
	}

	scheduleDrain(sessionId: string, session: ActiveSession): void {
		if (
			session.pendingPrompts.length === 0 ||
			session.aborting ||
			session.drainingPendingPrompts ||
			!session.agent.canStartRun()
		) {
			return;
		}
		queueMicrotask(() => {
			void this.drain(sessionId);
		});
	}

	async drain(sessionId: string): Promise<void> {
		const session = this.deps.getSession(sessionId);
		if (!session) return;
		if (session.aborting || session.drainingPendingPrompts) {
			return;
		}
		if (!session.agent.canStartRun()) {
			return;
		}
		const { entry: next } = this.service.shiftCoalescedTerminalWakes(session);
		if (!next) return;
		// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P0+P1 fix):
		// C5 hook — fire the optional onBeforeDrain capture callback
		// AFTER the destructive shift (the entry has actually been
		// claimed off the queue) but BEFORE the controller schedules
		// the actual send. The callback carries `next.jobId` so
		// terminal-wake-bound entries can be correlated through
		// C4 → C5 → C6.
		//
		// NOTE: this fires ONCE per shift. If `send` fails the entry
		// is requeued (via requeueFront); no second C5 fires for the
		// retry — that is the load-bearing distinction from C6.
		if (this.deps.onBeforeDrain) {
			this.deps.onBeforeDrain({
				sessionId,
				promptId: next.id,
				delivery: next.delivery,
				...(next.jobId !== undefined ? { jobId: next.jobId } : {}),
				// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
				// Surface the structural authority bit at C5.
				...(next.runtimeControlKind !== undefined
					? { runtimeControlKind: next.runtimeControlKind }
					: {}),
			});
		}
		this.emitPrompts(session);
		this.emitSubmitted(session, next);
		session.drainingPendingPrompts = true;
		let continueDrain = true;
		try {
			// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P0 fix):
			// C6 hook — fire the optional onBeforeDispatch capture
			// callback IMMEDIATELY BEFORE the actual `deps.send(...)`
			// call. This is the distinct "continuation scheduled"
			// seam: each retry of an inner async send (e.g. a duplicate
			// dispatch path) crosses C6 again, while C5 still fires
			// exactly once per shift. The diagnostic can therefore
			// observe "C6=2 with C5=1" as a duplicate-dispatch
			// fingerprint.
			// ACT-CLINEMM-BJCC-08 (W4): the retired-entry set travels on the SAME
			// single C6 observation. `shiftCoalescedTerminalWakes` may retire
			// SEVERAL queued entries with THIS one shift; the completion
			// authority must learn that every one of them is started by this
			// run, otherwise the members stay `PromptQueued` forever and
			// withhold the authoritative completed phase on `pending_prompt`
			// with an EMPTY host queue (ACT-CLINEMM-BJCC-08 RED). The
			// observation CARDINALITY stays one per shift, which is what the
			// accepted scheduler cardinality is defined on.
			if (this.deps.onBeforeDispatch) {
				this.deps.onBeforeDispatch({
					sessionId,
					promptId: next.id,
					delivery: next.delivery,
					...(next.jobId !== undefined ? { jobId: next.jobId } : {}),
					// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
					// Surface the structural authority bit at C6
					// (the load-bearing seam before `deps.send`
					// actually fires).
					...(next.runtimeControlKind !== undefined
						? { runtimeControlKind: next.runtimeControlKind }
						: {}),
					// Present ONLY for a genuine multi-entry shift, so a single
					// shift keeps the incumbent payload byte-for-byte.
					...(next.coalescedPromptIds !== undefined && next.coalescedPromptIds.length > 1
						? { retiredPromptIds: next.coalescedPromptIds }
						: {}),
				});
			}
			session.replayingQueuedPrompt = true;
			const result = await this.deps.send({
				sessionId,
				prompt: next.prompt,
				...(next.mode ? { mode: next.mode } : {}),
				userImages: next.userImages,
				userFiles: next.userFiles,
				// ACT-CLINEMM-EXTENSION-HOST-OOM-DELIVERY-SEMANTICS-REPAIR01:
				//
				// Forwarding `next.delivery` from an already-draining
				// pending prompt back into `runTurn` re-applies
				// queue/steer execution semantics at the wrong
				// lifecycle boundary — `LocalRuntimeHost.runTurn`
				// line 1204 re-enqueues the just-dequeued prompt via
				// the queue/steer branch. That semantic
				// re-application is the bounded mechanism that causes
				// pathological cardinality growth leading to the
				// native Extension Host OOM observed at
				// BAD_ARTIFACT=99006fbcc. The drained prompt's
				// `delivery` is captured at C4/C5/C6 via the
				// `onEnqueue` / `onBeforeDrain` / `onBeforeDispatch`
				// hooks (which read `delivery` from the entry, not
				// the `deps.send` payload) — those hooks are
				// unaffected. C7/C8 derive origin from `jobId`
				// presence instead (see
				// `apps/vscode/src/sdk/vscode-session-host.ts`
				// `deriveOrigin(delivery, jobId)`).
				//
				// The `delivery` field is NOT forwarded. `jobId` IS.
				...(next.jobId !== undefined ? { jobId: next.jobId } : {}),
				// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
				// Forward the structural authority discriminator to
				// the host-side `runTurn` so the model-boundary
				// AgentMessage produced by the resumed model turn
				// receives `runtimeAuthority = "host_runtime_control"`
				// + `kind = "runtime_completion_continuation"` on the
				// persisted transcript. This is the structural
				// discriminator that survives all the way to the
				// model request.
				...(next.runtimeControlKind !== undefined
					? { runtimeControlKind: next.runtimeControlKind }
					: {}),
			});
			// A turn that resolves with an error finish ran (the prompt is in
			// the conversation and the error is surfaced), so the entry is not
			// requeued — but stop draining instead of firing the remaining
			// queue into a failing provider. The rest stays queued and drains
			// on the next enqueue/update or successful turn.
			if (isErrorFinish(result)) {
				continueDrain = false;
			}
		} catch {
			continueDrain = false;
			this.service.requeueFront(session, next);
			this.emitPrompts(session);
		} finally {
			session.drainingPendingPrompts = false;
			if (
				continueDrain &&
				session.pendingPrompts.length > 0 &&
				session.status !== "failed" &&
				session.status !== "cancelled"
			) {
				queueMicrotask(() => {
					void this.drain(sessionId);
				});
			}
		}
	}

	/**
	 * ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01-PROMPT-ORIGIN01
	 * / B2PO01: the parameter type is `PendingPromptEntry` (NOT the narrower
	 * `PendingPrompt`) because the QUEUE stores `PendingPromptEntry` values
	 * and ONLY that type carries the `runtimeControlKind` origin
	 * discriminator this method must forward. Both call sites
	 * (`consumeSteer` and `shiftNext`) already pass a `PendingPromptEntry`.
	 */
	private emitSubmitted(
		session: ActiveSession,
		entry: PendingPromptEntry,
	): void {
		const prompt = snapshotPrompt(entry);
		this.deps.emit({
			type: "pending_prompt_submitted",
			payload: {
				sessionId: session.sessionId,
				id: prompt.id,
				prompt: prompt.prompt,
				delivery: prompt.delivery,
				attachmentCount: prompt.attachmentCount,
				userImages: prompt.userImages,
				userFiles: prompt.userFiles,
				// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01-PROMPT-ORIGIN01
				// / B2PO01: forward the STRUCTURAL ORIGIN discriminator.
				//
				// WITHOUT THIS FIELD the extension host cannot tell the
				// host-owned BCB continuation apart from an INDEPENDENT
				// user-typed follow-up: BOTH travel through this SAME
				// queue with `delivery: "queue"`, and the entry's
				// `runtimeControlKind` (which the trusted host already
				// stamps on the BCB continuation and NEVER on a user
				// prompt) was dropped here — exactly at the boundary the
				// host reads. The B2 BCB-hold guard then suppressed the
				// `streaming` phase re-assertion for an independent user
				// prompt as well, leaving the runtime genuinely running
				// while the committed phase stayed `resumable`.
				//
				// The field is OPTIONAL and is present ONLY for the
				// host-runtime-control continuation; an ordinary user
				// prompt leaves it undefined.
				...(entry.runtimeControlKind !== undefined
					? { runtimeControlKind: entry.runtimeControlKind }
					: {}),
			},
		});
	}
}

function isErrorFinish(result: unknown): boolean {
	return (
		typeof result === "object" &&
		result !== null &&
		"finishReason" in result &&
		(result as { finishReason?: unknown }).finishReason === "error"
	);
}

function snapshotPrompt(entry: PendingPromptEntry): SessionPendingPrompt {
	return {
		id: entry.id,
		prompt: entry.prompt,
		delivery: entry.delivery,
		attachmentCount:
			(entry.userImages?.length ?? 0) + (entry.userFiles?.length ?? 0),
		userImages: entry.userImages,
		userFiles: entry.userFiles,
		// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01-PROMPT-ORIGIN01
		// / B2PO01: preserve the STRUCTURAL ORIGIN discriminator through
		// the snapshot so the hub transport can forward it to the extension
		// host. The trusted host stamps this ONLY on the host-owned
		// continuation; an ordinary user prompt leaves it undefined.
		...(entry.runtimeControlKind !== undefined
			? { runtimeControlKind: entry.runtimeControlKind }
			: {}),
		// ACT-CLINEMM-BJCC-04 (W5): forward the job correlation token the host
		// already attached at enqueue time. A terminal wake carries it; an
		// operator prompt does not. This is a READ-ONLY projection of an identity
		// the host already owns — it grants no delivery or settlement authority,
		// and consumers must treat its absence as "not a terminal wake".
		...(entry.jobId !== undefined ? { jobId: entry.jobId } : {}),
	};
}

function snapshotPrompts(
	state: PendingPromptQueueState,
): SessionPendingPrompt[] {
	return state.pendingPrompts.map(snapshotPrompt);
}

function insertUpdatedPrompt(
	state: PendingPromptQueueState,
	next: PendingPromptEntry,
	previousIndex: number,
	previousDelivery: PendingPromptDelivery,
): void {
	if (next.delivery === "steer") {
		state.pendingPrompts.unshift(next);
	} else if (previousDelivery === "steer") {
		state.pendingPrompts.push(next);
	} else {
		state.pendingPrompts.splice(previousIndex, 0, next);
	}
}
