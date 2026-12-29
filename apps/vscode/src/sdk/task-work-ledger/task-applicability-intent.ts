/**
 * ACT-CLINEMM-TWL-TAC-01-C2 (R01a/R01b) — THE TRUSTED TASK-APPLICABILITY INGRESS
 * AND DURABLE OCCURRENCE BINDING.
 *
 * THE DEFECT THIS CLOSES (C1 review R01a/R01b, P0)
 * ------------------------------------------------
 * C1 introduced the small typed `TWLTaskApplicabilityDecision` and the shared
 * resolver, but NO REAL PRODUCER ever supplied its two host inputs:
 *
 *   - `operatorTaskScope`            — the operator's own per-task choice;
 *   - `hostEngineeringAuthorization` — the host's own positive authorization.
 *
 * The one production attach caller called `resolveTaskApplicability()` with NO
 * input, so the ONLY positive engineering ingress was the process-global
 * environment variable `CLINEMM_TWL_TASK_SCOPE`. An ordinary engineering task
 * could therefore never reach the positive lane without editing the launch
 * environment for EVERY task.
 *
 * And the binding itself (`boundTaskApplicability`) was an in-memory map keyed
 * by session id with NO production caller of `clearTaskApplicability` and NO
 * durable record: a resume/restore in a new process lost the committed decision.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * One host-owned, operator-armed, ONE-SHOT per-task intent store — the SAME
 * discipline the incumbent `SessionAutoApprovalStore` and
 * `AdjudicationTaskContractStore` already use: an explicit operator act ARMS an
 * intent for the NEXT task, the intent is PEEKED before identity allocation and
 * CONSUMED EXACTLY ONCE at the moment the authoritative session id is allocated.
 *
 * The resolved decision is then BOUND to the session id (first binding wins, so
 * a re-attach/restore of the SAME occurrence conserves it) and PERSISTED beside
 * the session's own durable data (a small additive typed record) so a restore
 * after process-local cache loss recovers the COMMITTED decision instead of
 * re-resolving a drifted environment.
 *
 * It grants NOTHING by itself: capability, repository applicability, check
 * selection, ledger carrier enablement and permissions remain independent
 * channels. A malformed/unreadable durable record restores NOTHING (no positive
 * engineering grant is ever fabricated).
 */

import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { resolveSessionDataDir } from "@cline/shared/storage"

import { SidecarTWLSnapshotStore } from "./snapshot-store"
import {
	bindTaskApplicability,
	clearTaskApplicability,
	isLegalTaskApplicabilityKindSource,
	normalizeOperatorTaskScopeToken,
	peekTaskApplicability,
	peekTaskApplicabilityOwnership,
	resolveTaskApplicability,
	type TWLTaskApplicabilityDecision,
	type TWLTaskApplicabilityInput,
	type TWLTaskApplicabilityKind,
	type TWLTaskApplicabilityOwnership,
	type TWLTaskApplicabilitySource,
} from "./task-applicability"

/**
 * THE CAPTURED OWNERSHIP OF ONE BOUND TASK OCCURRENCE.
 *
 * `ownership` is the opaque identity minted by the host when this occurrence's
 * applicability binding was created. A caller that established the binding
 * carries THIS handle to its own disposal seam; an empty session id established
 * no binding and therefore owns nothing (`ownership: undefined`).
 */
export interface TWLTaskApplicabilityOwnedBinding {
	readonly decision: TWLTaskApplicabilityDecision
	readonly ownership: TWLTaskApplicabilityOwnership | undefined
}

/**
 * THE PER-REQUEST TRUSTED SCOPE for ONE task start.
 *
 * ACT-CLINEMM-TWL-TAC-01-C3 (R01a, P0) — THE DEFECT THIS REPLACES.
 *
 * C2 built `resolveAndBindTaskApplicability` to consume a module-global
 * "next task" latch (`armedIntent`) that was armed by
 * `armOperatorTaskScopeForNextTask` / `armHostEngineeringAuthorizationForNextTask`.
 * Those helpers had DEFINITIONS AND TEST CALLERS ONLY: no production surface
 * ever armed the latch, so the real ingress
 * (`SdkTaskStartCoordinator.initTask` -> `resolveAndBindTaskApplicability`)
 * always saw an empty latch and every task resolved to `UNESTABLISHED`. The
 * positive engineering lane was therefore reachable only by editing the launch
 * environment for every task, and a test that armed the latch itself was
 * substituting for a producer that did not exist.
 *
 * An UNCORRELATED latch is also the wrong shape: it is not bound to the exact
 * accepted start request, so a cancelled start, a competing initiation or a
 * delayed/reordered start could consume another task's grant, and a restore
 * could consume a fresh intent that belongs to a different request.
 *
 * The scope therefore TRAVELS WITH THE REQUEST. This interface is the only
 * positive ingress: the trusted task-init surface (`Controller.initTask` ->
 * `SdkTaskStartCoordinator.initTask`) receives the operator's own per-task
 * choice (or an explicitly authorized host engineering/ACT initiation) and
 * hands it to the shared resolver at the authoritative session-id allocation
 * point, for THIS occurrence only. Nothing is stored between requests, so
 * replay, transfer and delayed consumption are impossible by construction.
 */
export type TWLTaskApplicabilityRequest = TWLTaskApplicabilityInput

/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01a) — THE OPERATOR'S PER-TASK SCOPE ON THE REAL
 * TASK-START SURFACE, projected onto the per-request scope that travels with
 * THIS start.
 *
 * The operator's own `NewTaskRequest.task_scope` is reduced through the SAME
 * closed token vocabulary the environment override uses
 * (`normalizeOperatorTaskScopeToken`), so both operator inputs agree by data
 * shape and neither can name a scope the host does not understand.
 *
 * An ABSENT or blank token yields `undefined` — NO per-request scope, so the
 * incumbent behaviour is preserved exactly (the shared resolver then falls to
 * a trusted host engineering authorization or UNESTABLISHED). An
 * unrecognised token yields the explicit `UNESTABLISHED` reading, NEVER a
 * grant.
 *
 * This is a pure projection: it stores nothing, latches nothing and grants
 * nothing.
 */
export function operatorTaskScopeRequest(raw: unknown): TWLTaskApplicabilityRequest | undefined {
	const kind = normalizeOperatorTaskScopeToken(raw)
	return kind === undefined ? undefined : { operatorTaskScope: kind }
}

const TWL_TASK_APPLICABILITY_FILE_SUFFIX = ".task-applicability.json"

/**
 * The durable record schema this host writes.
 *
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2): a record without this exact version is
 * STALE — written by a different record shape — and is refused explicitly
 * instead of being reinterpreted. Adding the version is also what makes the
 * stale-record control possible at all; before it, any object with a plausible
 * `sessionId`/`kind`/`source`/`detail` was accepted.
 */
const TWL_TASK_APPLICABILITY_RECORD_SCHEMA_VERSION = 1

/** The durable record shape. Identity travels with the decision. */
interface TWLTaskApplicabilityRecord {
	readonly schemaVersion: number
	readonly sessionId: string
	readonly kind: TWLTaskApplicabilityKind
	readonly source: TWLTaskApplicabilitySource
	readonly detail: string
}

const VALID_KINDS: readonly TWLTaskApplicabilityKind[] = ["ANSWER_ONLY", "READ_ONLY", "ENGINEERING", "UNESTABLISHED"]
/**
 * The sources a DURABLE record may carry. `committed_scope_unavailable` is the
 * explicit unknown produced in memory for an unestablishable restore and is
 * NEVER persisted, so a tampered record cannot claim it.
 */
const PERSISTABLE_SOURCES: readonly TWLTaskApplicabilitySource[] = [
	"operator_task_scope",
	"host_task_authorization",
	"unestablished_default",
]

/**
 * WHY a committed durable applicability record could not be restored.
 *
 * Every reason is an EXPLICIT failure: none of them is an absence, and none of
 * them permits re-resolving the scope from this process's environment or from a
 * fresh request.
 */
export type TWLTaskApplicabilityRestoreInvalidReason =
	/** The record exists but its bytes cannot be read. */
	| "unreadable"
	/** The record exists but is not a valid record object. */
	| "malformed"
	/** The record is not this host's current record shape (schema version). */
	| "stale_record"
	/** The record names a different session identity. */
	| "foreign_identity"
	/** `kind` or `source` is outside the closed vocabulary. */
	| "unknown_vocabulary"
	/** The `(kind, source)` pair is one no producer can emit. */
	| "illegal_kind_source"
	/** No record exists, but the session's durable ledger proves a committed occurrence. */
	| "missing_for_committed_occurrence"

/**
 * THE TYPED RESTORE READING (tri-state, never a silent absence).
 *
 *   - `absent`   — no record AND no committed durable occurrence: a GENUINE FRESH
 *                  start, which may choose its own scope from this request;
 *   - `restored` — a valid committed record: CONSERVED verbatim;
 *   - `invalid`  — the occurrence has committed durable state whose scope cannot
 *                  be established: an EXPLICIT UNKNOWN, never a fresh resolution.
 */
export type TWLTaskApplicabilityRestoreReading =
	| { readonly status: "absent" }
	| { readonly status: "restored"; readonly decision: TWLTaskApplicabilityDecision }
	| {
			readonly status: "invalid"
			readonly reason: TWLTaskApplicabilityRestoreInvalidReason
			readonly detail: string
	  }

/**
 * Normalise the per-request trusted scope actually supplied for ONE start.
 *
 * A malformed or partial request contributes NOTHING positive: it is projected
 * onto the closed `TWLTaskApplicabilityInput` shape by DATA (the two typed
 * fields), never by trusting a caller-supplied vocabulary. An absent request (no
 * operator choice, no host authorization) yields `{}` and therefore resolves to
 * `UNESTABLISHED` — no engineering grant.
 */
function requestToInput(request: TWLTaskApplicabilityRequest | undefined): TWLTaskApplicabilityInput {
	if (request === undefined) return {}
	return {
		...(request.operatorTaskScope === undefined ? {} : { operatorTaskScope: request.operatorTaskScope }),
		...(request.hostEngineeringAuthorization === undefined
			? {}
			: { hostEngineeringAuthorization: request.hostEngineeringAuthorization }),
	}
}

function recordPath(sessionId: string): string | undefined {
	try {
		const dir = resolveSessionDataDir()
		if (typeof dir !== "string" || dir.trim().length === 0) return undefined
		return join(dir, `${sessionId.trim()}${TWL_TASK_APPLICABILITY_FILE_SUFFIX}`)
	} catch {
		return undefined
	}
}

function persistTaskApplicabilityBinding(sessionId: string, decision: TWLTaskApplicabilityDecision): void {
	const id = sessionId.trim()
	if (id.length === 0) return
	const path = recordPath(id)
	if (path === undefined) return
	const record: TWLTaskApplicabilityRecord = {
		schemaVersion: TWL_TASK_APPLICABILITY_RECORD_SCHEMA_VERSION,
		sessionId: id,
		kind: decision.kind,
		source: decision.source,
		detail: decision.detail,
	}
	try {
		mkdirSync(join(path, ".."), { recursive: true })
		const temporary = `${path}.tmp-${process.pid}`
		writeFileSync(temporary, `${JSON.stringify(record)}\n`, "utf8")
		renameSync(temporary, path)
	} catch {
		// A durable record that cannot be written does not change the in-memory
		// binding in force for THIS activation; a later restore simply has no
		// committed scope and fails closed to no engineering grant.
	}
}

/**
 * Whether this session id has a COMMITTED durable occurrence, read through the
 * incumbent ledger sidecar authority (its snapshot and its initialization
 * marker) — the SAME evidence the attach boundary uses to call a session
 * "restored".
 *
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2): this is the evidence that distinguishes a
 * GENUINE FRESH start (no record, no committed occurrence → the request may
 * choose its own scope) from a RESTORE whose applicability record is MISSING
 * (committed occurrence exists, record does not → explicit unknown).
 *
 * An unreadable durable state is NOT an absence: it fails closed to "committed".
 */
function committedOccurrenceExists(sessionId: string): boolean {
	try {
		const dir = resolveSessionDataDir()
		if (typeof dir !== "string" || dir.trim().length === 0) return false
		const inspector = new SidecarTWLSnapshotStore(dir)
		return inspector.read(sessionId) !== null || inspector.hasInitializationMarker?.(sessionId) === true
	} catch {
		return true
	}
}

function invalidRestore(reason: TWLTaskApplicabilityRestoreInvalidReason, detail: string): TWLTaskApplicabilityRestoreReading {
	return { status: "invalid", reason, detail }
}

/**
 * READ the restore state of a session id (tri-state — see the type).
 *
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2, P0) — THE DEFECT THIS REPLACES.
 *
 * The predecessor returned `undefined` for EVERY failure (missing, unreadable,
 * malformed, foreign identity, unknown vocabulary) and its caller then fell
 * through to FRESH resolution — including the current process environment — so
 * a restored occurrence with a broken record could be RE-DECIDED, and a
 * legal-looking but IMPOSSIBLE `(kind, source)` pair (`ENGINEERING` +
 * `unestablished_default`) was admitted because the two fields were validated
 * independently.
 *
 * Every failure is now a distinct, explicit reason and NOTHING here returns a
 * positive engineering grant.
 */
export function readTaskApplicabilityRestoreState(sessionId: string): TWLTaskApplicabilityRestoreReading {
	const id = sessionId.trim()
	if (id.length === 0) return { status: "absent" }
	const path = recordPath(id)
	if (path === undefined) return { status: "absent" }
	if (!existsSync(path)) {
		return committedOccurrenceExists(id)
			? invalidRestore(
					"missing_for_committed_occurrence",
					"the session has a committed durable ledger occurrence but no durable task-applicability record",
				)
			: { status: "absent" }
	}
	let raw: string
	try {
		raw = readFileSync(path, "utf8")
	} catch (error) {
		return invalidRestore("unreadable", `the durable task-applicability record cannot be read (${describe(error)})`)
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch (error) {
		return invalidRestore("malformed", `the durable task-applicability record is not valid JSON (${describe(error)})`)
	}
	if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
		return invalidRestore("malformed", "the durable task-applicability record is not a record object")
	}
	const record = parsed as Partial<Record<keyof TWLTaskApplicabilityRecord, unknown>>
	if (record.schemaVersion !== TWL_TASK_APPLICABILITY_RECORD_SCHEMA_VERSION) {
		return invalidRestore(
			"stale_record",
			`the durable task-applicability record is not this host's record shape (schema version ${String(record.schemaVersion)})`,
		)
	}
	if (typeof record.sessionId !== "string" || record.sessionId !== id) {
		return invalidRestore("foreign_identity", "the durable task-applicability record names a different session identity")
	}
	if (typeof record.kind !== "string" || !VALID_KINDS.includes(record.kind as TWLTaskApplicabilityKind)) {
		return invalidRestore("unknown_vocabulary", "the durable record's task kind is outside the closed vocabulary")
	}
	if (typeof record.source !== "string" || !PERSISTABLE_SOURCES.includes(record.source as TWLTaskApplicabilitySource)) {
		return invalidRestore("unknown_vocabulary", "the durable record's provenance source is outside the closed vocabulary")
	}
	const kind = record.kind as TWLTaskApplicabilityKind
	const source = record.source as TWLTaskApplicabilitySource
	if (!isLegalTaskApplicabilityKindSource(kind, source)) {
		return invalidRestore(
			"illegal_kind_source",
			`the durable record's (kind, source) pair ${kind} + ${source} is one no producer can emit`,
		)
	}
	if (typeof record.detail !== "string") {
		return invalidRestore("malformed", "the durable task-applicability record carries no disclosure detail")
	}
	return { status: "restored", decision: { kind, source, detail: record.detail } }
}

function describe(error: unknown): string {
	return error instanceof Error ? error.message : String(error)
}

/**
 * Restore a COMMITTED applicability decision for a session id (narrow view of
 * `readTaskApplicabilityRestoreState`): ONLY a valid committed record restores;
 * everything else restores NOTHING.
 */
export function restoreTaskApplicabilityBinding(sessionId: string): TWLTaskApplicabilityDecision | undefined {
	const reading = readTaskApplicabilityRestoreState(sessionId)
	return reading.status === "restored" ? reading.decision : undefined
}

/** Delete the durable record for a session id (terminal ownership release). */
export function forgetTaskApplicabilityBinding(sessionId: string): void {
	const id = sessionId.trim()
	if (id.length === 0) return
	const path = recordPath(id)
	if (path === undefined) return
	try {
		if (existsSync(path)) unlinkSync(path)
	} catch {
		// best effort
	}
}

/**
 * THE REAL TASK-START INGRESS: resolve and bind this task occurrence's
 * applicability decision at the authoritative session-id allocation point.
 *
 * `request` is the trusted per-request scope that travelled WITH this start — the
 * operator's own per-task choice or an explicitly authorized host
 * engineering/ACT initiation. It is used for THIS occurrence only and is never
 * stored between requests, so nothing can be replayed, transferred to a
 * cancelled/competing/delayed start, or consumed by a restore.
 *
 * Precedence (ACT-CLINEMM-TWL-TAC-01-C4, R01b-2 — FRESH START vs RESTORE):
 *   1. an already-bound decision for THIS session id is CONSERVED — a
 *      re-attach/continuation never re-decides it, even after an environment
 *      change;
 *   2. otherwise the RESTORE READING decides:
 *      - `restored` — the COMMITTED durable record is CONSERVED verbatim;
 *      - `invalid`  — the occurrence has committed durable state whose scope
 *                     cannot be established: an EXPLICIT UNKNOWN
 *                     (`UNESTABLISHED` + `committed_scope_unavailable`). The
 *                     request and this process's environment are NOT consulted:
 *                     no fresh scope is resolved and no grant is minted;
 *      - `absent`   — a GENUINE FRESH start (no record and no committed durable
 *                     occurrence): the shared resolver decides from THIS
 *                     request's scope (explicit operator/environment input, else
 *                     UNESTABLISHED — which is NOT an engineering grant).
 */
export function resolveAndBindTaskApplicability(
	sessionId: string,
	request?: TWLTaskApplicabilityRequest,
	env: NodeJS.ProcessEnv = process.env,
): TWLTaskApplicabilityDecision {
	return resolveAndBindTaskApplicabilityOwned(sessionId, request, env).decision
}

/** Preserve the authoritative start caller's explicit history classification.
 * A known restore with lost durable state cannot become a fresh grant. */
export function resolveAndBindTaskApplicabilityForStart(
	sessionId: string,
	mode: "fresh_initiation" | "restore_or_reattach",
	request?: TWLTaskApplicabilityRequest,
	env: NodeJS.ProcessEnv = process.env,
): TWLTaskApplicabilityDecision {
	const id = sessionId.trim()
	if (
		id.length > 0 &&
		peekTaskApplicability(id) === undefined &&
		mode === "restore_or_reattach" &&
		readTaskApplicabilityRestoreState(id).status === "absent"
	) {
		return bindTaskApplicability(
			id,
			committedScopeUnavailableDecision(
				"missing_for_committed_occurrence",
				"the start caller supplied an existing history item",
			),
		)
	}
	return resolveAndBindTaskApplicability(sessionId, request, env)
}

/**
 * THE EXPLICIT UNKNOWN for an occurrence whose committed scope cannot be
 * established.
 *
 * It is NOT `unestablished_default`: presenting a lost committed scope as
 * "nothing was established" would read an unresolved occurrence as a clean
 * default. It is `UNESTABLISHED` so no automatic engineering check may be
 * scheduled from it, and its source names the truth.
 */
function committedScopeUnavailableDecision(
	reason: TWLTaskApplicabilityRestoreInvalidReason,
	detail: string,
): TWLTaskApplicabilityDecision {
	return {
		kind: "UNESTABLISHED",
		source: "committed_scope_unavailable",
		detail: `this task occurrence has committed durable state whose task-applicability scope could not be established (${reason}: ${detail}); the scope is not re-resolved from this process's environment or from a fresh request and no engineering grant is minted`,
	}
}

/**
 * RESOLVE the applicability decision for a session occurrence WITHOUT binding
 * or persisting it — the SAME fresh-vs-restore reading the ingress uses, for a
 * consumer that supplies its own binding (the attach boundary).
 */
export function resolveTaskApplicabilityForOccurrence(
	sessionId: string,
	request?: TWLTaskApplicabilityRequest,
	env: NodeJS.ProcessEnv = process.env,
): TWLTaskApplicabilityDecision {
	const id = sessionId.trim()
	if (id.length === 0) return resolveTaskApplicability(requestToInput(request), env)
	const existing = peekTaskApplicability(id)
	if (existing !== undefined) return existing
	const reading = readTaskApplicabilityRestoreState(id)
	if (reading.status === "restored") return reading.decision
	if (reading.status === "invalid") return committedScopeUnavailableDecision(reading.reason, reading.detail)
	return resolveTaskApplicability(requestToInput(request), env)
}

/**
 * The OWNED form of the ingress.
 *
 * Returns the decision in force AND the occurrence ownership captured when the
 * binding was created (or conserved). ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1): the
 * caller that establishes THIS occurrence's binding carries this handle to its
 * own disposal seam, so a disposal can only ever end the binding it OWNS.
 */
export function resolveAndBindTaskApplicabilityOwned(
	sessionId: string,
	request?: TWLTaskApplicabilityRequest,
	env: NodeJS.ProcessEnv = process.env,
): TWLTaskApplicabilityOwnedBinding {
	const id = sessionId.trim()
	if (id.length === 0) {
		// No id means no binding: there is nothing to own and nothing to release.
		return { decision: resolveTaskApplicability(requestToInput(request), env), ownership: undefined }
	}
	const existing = peekTaskApplicability(id)
	if (existing !== undefined) {
		return { decision: existing, ownership: peekTaskApplicabilityOwnership(id) }
	}
	const reading = readTaskApplicabilityRestoreState(id)
	if (reading.status === "restored") {
		const conserved = bindTaskApplicability(id, reading.decision)
		return { decision: conserved, ownership: peekTaskApplicabilityOwnership(id) }
	}
	if (reading.status === "invalid") {
		// FAIL CLOSED: a committed occurrence whose scope cannot be established is
		// never re-decided from this process's environment or a fresh request, and
		// the broken record is left in place as the evidence it is.
		const denied = bindTaskApplicability(id, committedScopeUnavailableDecision(reading.reason, reading.detail))
		return { decision: denied, ownership: peekTaskApplicabilityOwnership(id) }
	}
	const decision = resolveTaskApplicability(requestToInput(request), env)
	const bound = bindTaskApplicability(id, decision)
	persistTaskApplicabilityBinding(id, bound)
	return { decision: bound, ownership: peekTaskApplicabilityOwnership(id) }
}

/**
 * Release the live binding for a session at a proven terminal/disposal boundary.
 *
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1, P0) — THE FENCED RELEASE IS BY CAPTURED
 * OWNERSHIP IDENTITY, NOT BY DECISION VALUE.
 *
 *  - No captured ownership (an OWNERLESS release) releases NOTHING: the
 *    production disposal used to supply no owned argument at all, so any late or
 *    unrelated cleanup cleared whatever was bound;
 *  - A handle that is not the identity of the LIVE binding (STALE, FOREIGN or
 *    already RELEASED) releases NOTHING: two occurrences can hold EQUAL-VALUED
 *    decisions and are still different owners;
 *  - Only the identity that OWNS the live binding ends it — once. The durable
 *    committed record is conserved, so a restore of the SAME occurrence recovers
 *    its decision.
 */
export function releaseTaskApplicabilityBinding(sessionId: string, owned?: TWLTaskApplicabilityOwnership): void {
	const id = sessionId.trim()
	if (id.length === 0) return
	if (owned === undefined) return
	if (peekTaskApplicabilityOwnership(id) !== owned) return
	clearTaskApplicability(id)
}
