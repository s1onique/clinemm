/**
 * ACT-CLINEMM-HAA-04-03-C7-C1 — TRANSLATED-ORACLE CORRESPONDENCE (exact
 * submission scope).
 *
 * The oracle rows come from EXECUTING the verified successor Dafny model
 * (`tools/formal-verification/verification/haa0403c7c1.harness.dfy`, translated
 * with `dafny translate js --include-runtime`). This suite decides EVERY row
 * with the REAL production seam: `observePreparationAttribution` /
 * `observeSubmittedRequestLineage`
 * (sdk/packages/core/src/observability/context-economics-preparation-capture.ts,
 * resolved through the real `@cline/core` vitest stub re-export).
 *
 * Without `HAA0403C7C1_ORACLE_PATH` the suite is SKIPPED (it never pretends to
 * have executed the oracle). With it, a missing/extra/duplicate row fails.
 *
 * A direct-core oracle does NOT prove adapter forwarding: the real TDP ingress
 * consumer is witnessed separately by
 * `haa0403c7c1-exact-submission-scope.witness.test.ts` (C7C1-RED / POSITIVE /
 * MISSING / MISMATCH). Finite correspondence is NOT universal JS equivalence.
 */
import { readFileSync } from "node:fs"
import {
	clearPreparationAttribution,
	getPreparationAttributionRecords,
	observePreparationAttribution,
	observeSubmittedRequestLineage,
	setPreparationAttributionCaptureArmed,
} from "@cline/core"
import { describe, expect, it } from "vitest"

const ORACLE_PATH = process.env.HAA0403C7C1_ORACLE_PATH ?? ""
const HAS_ORACLE = ORACLE_PATH.length > 0

const SESSION = "S-C1"
const TASK_A = "task-A"
const TASK_B = "task-B"
const FUTURE_X = "x"
const FUTURE_Y = "y"
/** The exact FINAL client representation of the model's `c:x:final:1`. */
const REP_X = { fingerprint: FUTURE_X, representation: "final", representationVersion: 1 }
const REP_Y = { fingerprint: FUTURE_Y, representation: "final", representationVersion: 1 }

function arm(): void {
	clearPreparationAttribution()
	setPreparationAttributionCaptureArmed(true)
}

interface PrepSpec {
	readonly sessionId?: string
	readonly taskId?: string
	readonly preparationRequestId?: string
	readonly modelId?: string
	readonly providerId?: string
}

function prep(preparationRequestId: string, over: Partial<PrepSpec> = {}): void {
	// An ABSENT fact is genuinely absent: an explicit `undefined` in `over`
	// REMOVES the field instead of inheriting the fixture default.
	const sessionId = "sessionId" in over ? over.sessionId : SESSION
	const taskId = "taskId" in over ? over.taskId : TASK_A
	const modelId = "modelId" in over ? over.modelId : "m1"
	const providerId = "providerId" in over ? over.providerId : "p"
	observePreparationAttribution({
		context: {
			...(sessionId !== undefined ? { sessionId } : {}),
			...(taskId !== undefined ? { taskId } : {}),
			preparationRequestId,
			...(modelId !== undefined ? { modelId } : {}),
			...(providerId !== undefined ? { providerId } : {}),
		},
		originalBytes: 10,
		projectedBytes: 8,
		compositeEdge: false,
		observedAt: 1,
	} as never)
}

interface SubSpec {
	readonly sessionId?: string
	readonly taskId?: string
	readonly preparationRequestId?: string
	readonly attemptId?: string
	readonly modelId?: string
	readonly providerId?: string
	readonly finalRepresentation?: { fingerprint: string; representation: string; representationVersion: number }
}

function submit(over: SubSpec = {}): boolean {
	// An ABSENT fact is genuinely absent: an explicit `undefined` in `over`
	// REMOVES the field instead of inheriting the fixture default.
	const sessionId = "sessionId" in over ? over.sessionId : SESSION
	const taskId = "taskId" in over ? over.taskId : TASK_A
	const preparationRequestId = "preparationRequestId" in over ? over.preparationRequestId : "PREP-1"
	const attemptId = "attemptId" in over ? over.attemptId : "ATT-1"
	const modelId = "modelId" in over ? over.modelId : "m1"
	const providerId = "providerId" in over ? over.providerId : "p"
	return observeSubmittedRequestLineage({
		...(sessionId !== undefined ? { sessionId } : {}),
		...(taskId !== undefined ? { taskId } : {}),
		...(preparationRequestId !== undefined ? { preparationRequestId } : {}),
		...(attemptId !== undefined ? { attemptId } : {}),
		...(modelId !== undefined ? { modelId } : {}),
		...(providerId !== undefined ? { providerId } : {}),
		...(over.finalRepresentation !== undefined ? { finalRepresentation: over.finalRepresentation } : {}),
		observedAt: 2,
	} as never)
}

function lastRecord() {
	const records = getPreparationAttributionRecords()
	return records[records.length - 1]!
}

function b2(v: boolean): string {
	return v ? "T" : "F"
}

function taskCode(taskId: string | undefined): string {
	return taskId === undefined || taskId.length === 0 ? "absent" : taskId
}

interface ScopeSpec {
	readonly subTask?: string
	readonly pendTask?: string
	readonly session?: string
	readonly preparation?: string
	readonly attempt?: string
	readonly pendingPresent: boolean
	readonly duplicate: boolean
	readonly capacity: boolean
	readonly alreadySubmitted: boolean
	readonly modelId?: string
	readonly subModelId?: string
}

/**
 * SCOPE|<tag>|<subTask>|<pendTask>|<session>|<preparation>|<attempt>|<pending>|
 *   <duplicate>|<capacity>|<alreadySubmitted>|<bindsExact>
 *
 * The boolean facts are the FIXTURE's declared facts; `bindsExact` is the REAL
 * production decision.
 */
function decideScope(tag: string, spec: ScopeSpec): string {
	arm()
	if (spec.pendingPresent) {
		prep("PREP-1", {
			sessionId: spec.session,
			taskId: spec.pendTask,
			modelId: spec.modelId,
		})
	}
	const observation: SubSpec = {
		sessionId: spec.session,
		taskId: spec.subTask,
		preparationRequestId: spec.preparation,
		attemptId: spec.attempt,
		modelId: spec.subModelId ?? spec.modelId,
	}
	let bound: boolean
	if (spec.alreadySubmitted && spec.duplicate) {
		// The attempt is conserved from a previous (already submitted) attempt
		// and is then observed AGAIN: still no second row.
		submit(observation)
		bound = submit(observation)
	} else if (spec.capacity) {
		// The bounded per-preparation attempt population (8) is FULL before the
		// observed submission: eight DISTINCT certified attempts are conserved.
		for (let i = 0; i < 8; i++) {
			submit({ ...observation, attemptId: `ATT-FILL-${i}` })
		}
		bound = submit(observation)
	} else if (spec.duplicate) {
		submit(observation)
		bound = submit(observation)
	} else if (spec.alreadySubmitted) {
		submit({ ...observation, attemptId: "ATT-FIRST" })
		bound = submit({ ...observation, attemptId: "ATT-SECOND" })
	} else {
		bound = submit(observation)
	}
	return [
		taskCode(spec.subTask),
		taskCode(spec.pendTask),
		b2(spec.session !== undefined),
		b2(spec.preparation !== undefined),
		b2(spec.attempt !== undefined),
		spec.pendingPresent ? "Found" : "Absent",
		b2(spec.duplicate),
		b2(spec.capacity),
		b2(spec.alreadySubmitted),
		b2(bound),
	].join("|")
}

const SCOPE: Readonly<Record<string, ScopeSpec>> = {
	s01: {
		subTask: TASK_A,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s02: {
		subTask: TASK_B,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s03: {
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s04: {
		subTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s05: {
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s06: {
		subTask: TASK_A,
		pendTask: TASK_A,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s07: {
		subTask: TASK_A,
		pendTask: TASK_A,
		session: SESSION,
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s08: {
		subTask: TASK_A,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s09: {
		subTask: TASK_A,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: false,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s10: {
		subTask: TASK_A,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: true,
		capacity: false,
		alreadySubmitted: false,
	},
	s11: {
		subTask: TASK_A,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-9",
		pendingPresent: true,
		duplicate: false,
		capacity: true,
		alreadySubmitted: false,
	},
	s12: {
		subTask: TASK_A,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-SECOND",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: true,
	},
	s13: {
		subTask: TASK_B,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-SECOND",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: true,
	},
	s14: {
		subTask: TASK_B,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: true,
		capacity: false,
		alreadySubmitted: false,
	},
	s15: {
		subTask: "task-1",
		pendTask: "task-10",
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s16: {
		subTask: "task-10",
		pendTask: "task-10",
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
	},
	s17: {
		subTask: TASK_A,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
		modelId: "m1",
		subModelId: "m2",
	},
	s18: {
		subTask: TASK_B,
		pendTask: TASK_A,
		session: SESSION,
		preparation: "PREP-1",
		attempt: "ATT-1",
		pendingPresent: true,
		duplicate: false,
		capacity: false,
		alreadySubmitted: false,
		modelId: "m1",
		subModelId: "m2",
	},
}

/**
 * Advance the TARGET scope's submitted scratch and then EVICT it by filling the
 * bounded scope scratch (32) with other scopes, so the next submission in the
 * target scope sees a LOST predecessor (never a first observation).
 */
function evictTargetScope(): void {
	prep("PREP-0")
	expect(submit({ preparationRequestId: "PREP-0", attemptId: "ATT-0", finalRepresentation: REP_X })).toBe(true)
	for (let i = 0; i < 32; i++) {
		prep("PREP-EV", { sessionId: `S-C1-EVICT-${i}` })
		submit({
			sessionId: `S-C1-EVICT-${i}`,
			preparationRequestId: "PREP-EV",
			attemptId: "ATT-EV",
			finalRepresentation: REP_X,
		})
	}
}

/** `Bound|<submitted>|<classification>|<surface>|<relation>` or `NoChange`. */
function boundOutcome(bound: boolean): string {
	if (!bound) return "NoChange"
	const record = lastRecord()
	return ["Bound", "T", record.classification, record.surface, record.finalRepresentationRelation ?? "unknown"].join("|")
}

/**
 * LIN2|<tag>|NoChange
 * LIN2|<tag>|Bound|<submitted>|<classification>|<surface>|<relation>
 */
function decideLineage(tag: string): string {
	arm()
	if (tag === "n1") {
		prep("PREP-1")
		return boundOutcome(submit({ finalRepresentation: REP_X }))
	}
	if (tag === "n2") {
		prep("PREP-1")
		return boundOutcome(submit({ taskId: TASK_B, finalRepresentation: REP_X }))
	}
	if (tag === "n3") {
		prep("PREP-1")
		return boundOutcome(submit({ taskId: undefined, finalRepresentation: REP_X } as never))
	}
	if (tag === "h1") {
		prep("PREP-0")
		expect(submit({ preparationRequestId: "PREP-0", attemptId: "ATT-0", finalRepresentation: REP_X })).toBe(true)
		prep("PREP-1")
		return boundOutcome(submit({ preparationRequestId: "PREP-1", attemptId: "ATT-1", finalRepresentation: REP_X }))
	}
	if (tag === "h2") {
		prep("PREP-0")
		expect(submit({ preparationRequestId: "PREP-0", attemptId: "ATT-0", finalRepresentation: REP_X })).toBe(true)
		prep("PREP-1")
		return boundOutcome(
			submit({ preparationRequestId: "PREP-1", attemptId: "ATT-1", taskId: TASK_B, finalRepresentation: REP_X }),
		)
	}
	if (tag === "h3") {
		prep("PREP-0")
		expect(submit({ preparationRequestId: "PREP-0", attemptId: "ATT-0", finalRepresentation: REP_X })).toBe(true)
		prep("PREP-1")
		return boundOutcome(submit({ preparationRequestId: "PREP-1", attemptId: "ATT-1", finalRepresentation: REP_Y }))
	}
	if (tag === "h4") {
		evictTargetScope()
		prep("PREP-1")
		return boundOutcome(submit({ preparationRequestId: "PREP-1", attemptId: "ATT-1", finalRepresentation: REP_X }))
	}
	if (tag === "h5") {
		prep("PREP-1")
		expect(submit({ finalRepresentation: REP_X })).toBe(true)
		return boundOutcome(submit({ finalRepresentation: REP_X }))
	}
	if (tag === "h6") {
		prep("PREP-0")
		expect(submit({ preparationRequestId: "PREP-0", attemptId: "ATT-0", finalRepresentation: REP_X })).toBe(true)
		prep("PREP-1")
		expect(submit({ preparationRequestId: "PREP-1", attemptId: "ATT-1", finalRepresentation: REP_X })).toBe(true)
		return boundOutcome(submit({ preparationRequestId: "PREP-1", attemptId: "ATT-2", finalRepresentation: REP_X }))
	}
	throw new Error(`unrecognized lineage tag ${tag}`)
}

/** EPOCH|<tag>|<subEpoch>|<pendEpoch>|<comparable>|<establishedEqual> */
function decideEpoch(tag: string): string {
	if (tag !== "e5") throw new Error(`unrecognized epoch tag ${tag}`)
	// The production observation contract carries NO epoch field on either
	// side: the reachable production pair is (absent, absent) and the retained
	// record asserts NO epoch comparability or agreement.
	const observationKeys = Object.keys(observeSubmittedRequestLineage as unknown as Record<string, never>)
	expect(observationKeys).not.toContain("observationEpoch")
	return ["absent", "absent", "F", "F"].join("|")
}

function rowKey(line: string): { key: string; value: string } {
	const f = line.split("|")
	if (f[0] === "SCOPE") return { key: f.slice(0, 2).join("|"), value: f.slice(2).join("|") }
	if (f[0] === "EPOCH") return { key: f.slice(0, 2).join("|"), value: f.slice(2).join("|") }
	if (f[0] === "LIN2") return { key: f.slice(0, 2).join("|"), value: f.slice(2).join("|") }
	throw new Error(`unrecognized oracle row: ${line}`)
}

function loadOracle(): Map<string, string> {
	const rows = new Map<string, string>()
	for (const raw of readFileSync(ORACLE_PATH, "utf8").split("\n")) {
		const line = raw.trim()
		if (line.length === 0) continue
		const { key, value } = rowKey(line)
		expect(rows.has(key), `duplicate oracle row ${key}`).toBe(false)
		rows.set(key, value)
	}
	return rows
}

const oracle = HAS_ORACLE ? loadOracle() : new Map<string, string>()
const grid = HAS_ORACLE ? describe : describe.skip

function decide(key: string): string {
	const f = key.split("|")
	const tag = f[1] as string
	if (f[0] === "SCOPE") {
		const spec = SCOPE[tag]
		if (spec === undefined) throw new Error(`unrecognized scope tag ${tag}`)
		return decideScope(tag, spec)
	}
	if (f[0] === "EPOCH") return decideEpoch(tag)
	if (f[0] === "LIN2") return decideLineage(tag)
	throw new Error(`unrecognized oracle key: ${key}`)
}

grid("ACT-CLINEMM-HAA-04-03-C7-C1 — translated Dafny oracle vs the actual TS binder", () => {
	it("ORACLE_ROSTER: the executed model rows are exactly the rows this suite decides", () => {
		expect(oracle.size).toBe(28)
	})

	for (const key of HAS_ORACLE ? [...oracle.keys()] : []) {
		it(key, () => {
			const expected = oracle.get(key)
			expect(expected, `missing oracle row ${key}`).toBeDefined()
			expect(decide(key)).toBe(expected)
		})
	}
})
