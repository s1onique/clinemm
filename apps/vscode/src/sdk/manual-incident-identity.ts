/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 (W1).
 *
 * The EXECUTION IDENTITY of a manually captured incident subject.
 *
 * WHAT THIS FIXES
 * ---------------
 *
 * A manual incident capture used to bind its subject by TASK ID alone:
 * every other identity dimension (`sessionId`, `epoch`,
 * `coordinatorInstanceId`) was hard-coded to `UNOBSERVED`, because the
 * capture request carried only a task id and the live execution may have
 * been cleared already.
 *
 * That had concrete consequences at the production boundary:
 *
 *   1. The LEGACY export join could not attribute ANY phase-writer or
 *      continuation record: both joins require an epoch / session id
 *      that the manual incident never carried, so the exported
 *      `phase-writers.jsonl` and `continuation-summary.json` were
 *      reported as `no_identity` even when the host held the very
 *      records that belonged to that task.
 *   2. The canonical inventory could only ever be TASK_SCOPED for such a
 *      subject, so a capture of a task whose execution epoch IS known
 *      was reported with weaker authority than the host actually had.
 *   3. The manifest reported `sessionId: UNOBSERVED`, `epoch:
 *      UNOBSERVED`, `barrierId: UNOBSERVED` and `coordinatorInstanceId:
 *      UNOBSERVED` — indistinguishable from "the host never knew".
 *
 * WHAT IT DOES NOT DO
 * -------------------
 *
 * The identity is NEVER invented, and it is NEVER bound by chronology:
 *
 *   - I03 — no "nearest timestamp", no "latest record", no "greatest
 *     epoch", no "first/last matching record", no cached coordinator.
 *     The binding is established ONLY when the retained authoritative
 *     evidence names EXACTLY ONE execution of the subject task.
 *   - I01 — task identity, session identity, epoch, barrier, coordinator
 *     and host identity are DISTINCT dimensions. Task-id equality alone
 *     never establishes an execution instance.
 *   - I02 — a HISTORICAL identity is bound for HISTORICAL attribution.
 *     It is never presented as the current live coordinator or the
 *     current execution authority.
 *   - I06 — an unavailable / ambiguous identity is CLASSIFIED, never
 *     silently upgraded and never reported as a loss.
 *
 * THE BARRIER
 * -----------
 *
 * A barrier id identifies ONE completion-barrier lifecycle. A task
 * normally has SEVERAL barriers (one per completion attempt) and the
 * retained records of one epoch therefore carry MORE THAN ONE barrier
 * id. A manual report must never pick one of them arbitrarily, so the
 * barrier id is NEVER bound from historical evidence: it stays
 * `UNOBSERVED` unless the CALLER supplies a live, single barrier.
 */

import { getCompletionIncidentCapsuleForTask, isMissingIdentitySentinel } from "@shared/completion-incident-flight-recorder"

/**
 * One candidate execution identity, as observed by an AUTHORITATIVE
 * source (the live execution authority, or a retained causal record
 * that names its own execution).
 */
export interface ManualIncidentIdentityCandidate {
	/** The session that owned the execution. */
	readonly sessionId: string
	/** The execution epoch. */
	readonly epoch: number
	/** The diagnostic-only coordinator instance that owned the execution. */
	readonly coordinatorInstanceId?: string
	/** The diagnostic-only barrier of ONE completion attempt. */
	readonly barrierId?: string
}

/**
 * Collect the HISTORICAL execution candidates the RETAINED causal
 * records of one task name.
 *
 * The source is the completion-incident flight recorder's PER-TASK
 * capsule: every record of it names the execution it was recorded in
 * (`sessionId` + `epoch` + the coordinator that owned it). The records
 * are therefore an IDENTITY ASSERTION about their own execution — they
 * are never ordered, filtered or chosen by recency.
 *
 * A task that ran SEVERAL epochs yields SEVERAL candidates. The
 * resolver then classifies the subject as AMBIGUOUS and keeps its
 * task-scoped scope: one of the epochs is never picked arbitrarily.
 *
 * The capsule is looked up BY the subject task id, so a record of a
 * foreign task can never become a candidate.
 */
export function collectRetainedIdentityCandidates(taskId: string | undefined): ManualIncidentIdentityCandidate[] {
	if (!taskId) {
		return []
	}
	const capsule = getCompletionIncidentCapsuleForTask(taskId)
	if (!capsule) {
		return []
	}
	const candidates: ManualIncidentIdentityCandidate[] = []
	for (const record of capsule.records) {
		if (typeof record.sessionId !== "string" || record.sessionId.length === 0) {
			continue
		}
		// MC-01A: a record that stamps the MISSING-IDENTITY SENTINEL has an
		// INCOMPLETE identity. It names no session, so it can never name a
		// concrete execution of this task — it is retained as contextual
		// evidence in the capsule, but it must not become a candidate.
		if (isMissingIdentitySentinel(record.sessionId)) {
			continue
		}
		if (typeof record.epoch !== "number" || !Number.isFinite(record.epoch)) {
			continue
		}
		candidates.push({
			sessionId: record.sessionId,
			epoch: record.epoch,
			...(record.coordinatorInstanceId ? { coordinatorInstanceId: record.coordinatorInstanceId } : {}),
			...(record.barrierId ? { barrierId: record.barrierId } : {}),
		})
	}
	return candidates
}

/**
 * How the subject's execution identity was established.
 *
 *   `live`        — the host's CURRENT execution authority named it.
 *   `historical`  — retained authoritative evidence named EXACTLY ONE
 *                   execution of the subject task.
 *   `ambiguous`   — retained authoritative evidence named MORE THAN ONE
 *                   execution of the subject task. No selection is made.
 *   `unavailable` — no authoritative evidence named an execution at all.
 */
export type ManualIncidentIdentityKind = "live" | "historical" | "ambiguous" | "unavailable"

/**
 * The scope the bound identity may be used for.
 *
 *   `CURRENT_EXECUTION`     — the live execution authority.
 *   `HISTORICAL_EXECUTION`  — a past execution of the subject task.
 *                              NEVER the current execution authority.
 *   `TASK_SCOPED`           — only the task identity is established.
 *   `UNBOUND`               — not even the task identity is established.
 */
export type ManualIncidentIdentityScope = "CURRENT_EXECUTION" | "HISTORICAL_EXECUTION" | "TASK_SCOPED" | "UNBOUND"

/**
 * The resolution of the subject's execution identity.
 */
export interface ManualIncidentIdentityResolution {
	/** How the identity was established. */
	readonly kind: ManualIncidentIdentityKind
	/** The scope the identity may be used for. */
	readonly scope: ManualIncidentIdentityScope
	/** The subject task. */
	readonly taskId: string | undefined
	/** The session that owned the execution, when established. */
	readonly sessionId: string | undefined
	/** The execution epoch, when established. */
	readonly epoch: number | undefined
	/** The coordinator instance, when established. */
	readonly coordinatorInstanceId: string | undefined
	/**
	 * The barrier id.
	 *
	 * It is `undefined` unless the CALLER supplied a LIVE, single
	 * barrier: a historical task normally has several barriers and one
	 * of them must never be picked arbitrarily.
	 */
	readonly barrierId: string | undefined
	/** The extension-host instance that owned the execution. */
	readonly extensionHostInstanceId: string | undefined
	/** A truthful, operator-facing explanation of the resolution. */
	readonly reason: string
	/**
	 * The SECONDARY identity dimensions the retained evidence
	 * CONTRADICTED. Such a dimension is left unresolved rather than
	 * filled with an arbitrary candidate, and the contradiction is
	 * reported here so a reader never mistakes the resolution for a
	 * complete identity.
	 */
	readonly contradictions: readonly string[]
	/** Every execution epoch the retained evidence named. */
	readonly candidateEpochs: readonly number[]
}

/**
 * The input of the resolution.
 */
export interface ManualIncidentIdentityInput {
	/** The subject the operator observed at click time. */
	readonly observedTaskId?: string | undefined
	/** The subject the host resolved when the request was processed. */
	readonly hostResolvedTaskId?: string | undefined
	/**
	 * The LIVE execution authority, when the host has one.
	 *
	 * It is only honoured when its `taskId` IS the subject task: the
	 * live authority of ANOTHER task must never be attributed to the
	 * subject.
	 */
	readonly live?:
		| {
				readonly taskId: string | undefined
				readonly sessionId: string | undefined
				readonly epoch: number | undefined
				readonly coordinatorInstanceId?: string | undefined
				readonly barrierId?: string | undefined
				readonly extensionHostInstanceId?: string | undefined
		  }
		| undefined
	/**
	 * The HISTORICAL candidates the retained authoritative evidence
	 * named for the subject task.
	 *
	 * Every candidate MUST already be scoped to the subject task: the
	 * resolver never searches, filters or guesses.
	 */
	readonly historicalCandidates?: readonly ManualIncidentIdentityCandidate[] | undefined
}

/**
 * One DISTINCT execution of the subject task, aggregated across every
 * retained candidate that named it.
 *
 * The execution identity is the (session, epoch) PAIR. The SECONDARY
 * dimensions (coordinator, barrier) are aggregated as SETS, so a
 * contradiction is visible instead of being flattened to whichever
 * candidate happened to arrive first.
 */
interface AggregatedExecution {
	readonly sessionId: string
	readonly epoch: number
	readonly coordinators: ReadonlySet<string>
	readonly barriers: ReadonlySet<string>
}

/**
 * Group the candidates by DISTINCT execution.
 *
 * The key is the (sessionId, epoch) PAIR: two records of the same task
 * with the same epoch but different sessions are TWO executions and are
 * NOT collapsed.
 *
 * The aggregation is ORDER-INDEPENDENT by construction: the sets of
 * secondary identities do not depend on the order the candidates were
 * supplied in, so reversing them cannot change the outcome.
 */
function distinctExecutions(candidates: readonly ManualIncidentIdentityCandidate[]): Map<string, AggregatedExecution> {
	const byExecution = new Map<string, AggregatedExecution>()
	for (const candidate of candidates) {
		if (typeof candidate.sessionId !== "string" || candidate.sessionId.length === 0) {
			continue
		}
		// MC-01A: `resolveManualIncidentIdentity` is a PUBLIC authority that
		// accepts caller-supplied candidates, so the sentinel is rejected here
		// too. An incomplete identity must never manufacture a concrete
		// execution candidate, whichever seam supplies it.
		if (isMissingIdentitySentinel(candidate.sessionId)) {
			continue
		}
		if (typeof candidate.epoch !== "number" || !Number.isFinite(candidate.epoch)) {
			continue
		}
		const key = `${candidate.sessionId}|${candidate.epoch}`
		const existing = byExecution.get(key)
		const coordinators = new Set(existing?.coordinators ?? [])
		const barriers = new Set(existing?.barriers ?? [])
		if (typeof candidate.coordinatorInstanceId === "string" && candidate.coordinatorInstanceId.length > 0) {
			coordinators.add(candidate.coordinatorInstanceId)
		}
		if (typeof candidate.barrierId === "string" && candidate.barrierId.length > 0) {
			barriers.add(candidate.barrierId)
		}
		byExecution.set(key, {
			sessionId: candidate.sessionId,
			epoch: candidate.epoch,
			coordinators,
			barriers,
		})
	}
	return byExecution
}

/**
 * Resolve the EXECUTION IDENTITY of a manual incident subject.
 *
 * The resolution is a pure function of the AUTHORITATIVE inputs. It
 * never consults the clock, never orders candidates by recency and never
 * picks "the latest" / "the greatest" / "the first matching" record.
 *
 * The precedence is:
 *
 *   1. The LIVE execution authority, when it owns the SUBJECT task.
 *      Its identity is the current execution authority.
 *   2. The retained HISTORICAL evidence, when it names EXACTLY ONE
 *      execution of the subject task. The binding is historical: it
 *      attributes HISTORICAL evidence and is never the current
 *      execution authority.
 *   3. Otherwise the subject keeps its TASK-scoped subject only, and
 *      the reason states exactly why.
 */
export function resolveManualIncidentIdentity(input: ManualIncidentIdentityInput): ManualIncidentIdentityResolution {
	const observed = input.observedTaskId?.trim() ? input.observedTaskId.trim() : undefined
	const hostResolved = input.hostResolvedTaskId?.trim() ? input.hostResolvedTaskId.trim() : undefined
	// The OPERATOR-OBSERVED subject wins, exactly as the capture already
	// established: the host's active task may have changed between the
	// click and the processing of the request.
	const taskId = observed ?? hostResolved
	const candidates = input.historicalCandidates ?? []
	const candidateEpochs = [
		...new Set(candidates.map((c) => c.epoch).filter((e) => typeof e === "number" && Number.isFinite(e))),
	].sort((a, b) => a - b)

	if (taskId === undefined) {
		return {
			kind: "unavailable",
			scope: "UNBOUND",
			taskId: undefined,
			sessionId: undefined,
			epoch: undefined,
			coordinatorInstanceId: undefined,
			barrierId: undefined,
			extensionHostInstanceId: undefined,
			reason: "no subject task was established: the operator-observed and the host-resolved task ids were both absent, so no execution identity could be bound",
			contradictions: [],
			candidateEpochs,
		}
	}

	// --- 1. THE LIVE EXECUTION AUTHORITY ------------------------------
	//
	// It is honoured ONLY when it owns the SUBJECT task. The live
	// authority of another task is never attributed to the subject.
	const live = input.live
	if (
		live &&
		live.taskId === taskId &&
		typeof live.sessionId === "string" &&
		live.sessionId.length > 0 &&
		typeof live.epoch === "number" &&
		Number.isFinite(live.epoch)
	) {
		return {
			kind: "live",
			scope: "CURRENT_EXECUTION",
			taskId,
			sessionId: live.sessionId,
			epoch: live.epoch,
			coordinatorInstanceId: live.coordinatorInstanceId,
			barrierId: live.barrierId,
			extensionHostInstanceId: live.extensionHostInstanceId,
			reason: "the subject's execution identity was established by the host's current execution authority",
			contradictions: [],
			candidateEpochs,
		}
	}

	// --- 2. THE RETAINED HISTORICAL EVIDENCE --------------------------
	const executions = distinctExecutions(candidates)
	if (executions.size === 1) {
		const only = [...executions.values()][0]
		// A SECONDARY dimension is preserved ONLY when the retained
		// evidence agrees on it. A contradiction is CLASSIFIED: the
		// established (session, epoch) pair stays bound, and the
		// contradicted dimension is left unresolved instead of being
		// filled with whichever candidate was supplied first.
		const coordinators = [...only.coordinators].sort()
		const coordinatorInstanceId = coordinators.length === 1 ? coordinators[0] : undefined
		const contradictions: string[] = []
		if (coordinators.length > 1) {
			contradictions.push(
				`the retained evidence contradicted itself on the coordinator instance (${coordinators.join(", ")}), so that secondary dimension remains unresolved`,
			)
		}
		// A historical task normally has SEVERAL completion barriers and
		// NONE of them may be picked: the barrier is never bound from
		// historical evidence, even when the retained evidence agrees.
		if (only.barriers.size > 0) {
			contradictions.push(
				`the retained evidence named ${only.barriers.size} completion barrier(s), so no barrier is bound from historical evidence`,
			)
		}
		return {
			kind: "historical",
			scope: "HISTORICAL_EXECUTION",
			taskId,
			sessionId: only.sessionId,
			epoch: only.epoch,
			coordinatorInstanceId,
			// A historical task normally has SEVERAL completion barriers.
			// One of them is never picked arbitrarily.
			barrierId: undefined,
			extensionHostInstanceId: undefined,
			reason: [
				"the subject's execution identity was established from retained authoritative evidence that named exactly one execution of this task; it is a historical identity, not the current execution authority",
				...contradictions,
			].join("; "),
			candidateEpochs,
			contradictions,
		}
	}
	if (executions.size > 1) {
		const named = [...executions.values()].map((execution) => `${execution.sessionId}@epoch ${execution.epoch}`).sort()
		return {
			kind: "ambiguous",
			scope: "TASK_SCOPED",
			taskId,
			sessionId: undefined,
			epoch: undefined,
			coordinatorInstanceId: undefined,
			barrierId: undefined,
			extensionHostInstanceId: undefined,
			reason: `the retained authoritative evidence named ${executions.size} distinct executions of this task (${named.join(", ")}), so no execution identity was selected: the subject keeps its task-scoped scope`,
			candidateEpochs,
			contradictions: [],
		}
	}

	// --- 3. NO EXECUTION WAS ESTABLISHED ------------------------------
	return {
		kind: "unavailable",
		scope: "TASK_SCOPED",
		taskId,
		sessionId: undefined,
		epoch: undefined,
		coordinatorInstanceId: undefined,
		barrierId: undefined,
		extensionHostInstanceId: undefined,
		reason: "no authoritative evidence named an execution of this task, so only the task identity is established: the subject keeps its task-scoped scope",
		contradictions: [],
		candidateEpochs,
	}
}
