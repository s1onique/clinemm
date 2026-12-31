/**
 * ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01 (TL01)
 * — REAL PRODUCTION COLLECTOR for the compiled-oracle correspondence.
 *
 * This file does NOT re-state the Dafny model. It DRIVES the REAL production
 * seams (a real attached session, the real compiled Elm kernel transition
 * `record_qualification_evidence`, the real executor/route registration, the
 * real `observeQualificationRecovery` observer and the real
 * `decideCompletionHoldDeadEnd` decision) and emits ONE keyed row per domain
 * tuple, in the SAME key format the compiled oracle harness prints:
 *
 *   TL01P|hold=<b>;req=<required|not_required>;exec=<b>;route=<b>;obs=<tag>;unk=<b>|decision=<tag>|reason=<r>|producer=<b>|pending=<b>|repair=<b>
 *
 * The comparator (twl-tl01.correspondence-check.ts) independently derives the
 * domain, matches keyed rows against the compiled oracle and compares every
 * modeled decisive value.
 *
 * The observation classes are realized through the REAL kernel transition
 * `recordQualificationEvidence({ outcome })`:
 *   - outcome "pass"       → authority.outcome === "pass"       (OPass)
 *   - outcome "fail"       → authority.outcome === "fail"       (OFail)
 *   - outcome "pending"    → evidence.outcome  === "pending"    (OPending)
 *   - outcome "unavailable"→ evidence.outcome  === "unavailable"(OUnavailable)
 *   - outcome "attested" / "stale" / "wrong_subject" / "untrusted" and a fresh
 *     session with NO recorded observation → the production "no matching
 *     observation" branch (ONoObservation / OAttested / OStale / OWrongSubject /
 *     OUntrusted all collapse to it in production).
 *
 * QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import {
	decideCompletionHoldDeadEnd,
	observeQualificationRecovery,
	TWL_QUALIFICATION_HOLD_MARKER,
} from "../task-work-ledger/completion-hold-dead-end"
import { attachTaskWorkLedgerForStartedSession, disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"

/** The observation tags the oracle enumerates, and the kernel outcome realizing each. */
const OBSERVATIONS = [
	["pass", "pass"],
	["fail", "fail"],
	["pending", "pending"],
	["unavailable", "unavailable"],
	["none", undefined],
	["attested", "attested"],
	["stale", "stale"],
	["wrong_subject", "wrong_subject"],
	["untrusted", "untrusted"],
] as const

const KEY_PREFIX = "TL01P"
const PRODUCER_HEADER = "TL01P_ROWS_BEGIN"
const PRODUCER_TOTAL = "TL01P_TOTAL="
const PRODUCER_FOOTER = "TL01P_ROWS_END"

/** The 9 observation classes the oracle enumerates, with the kernel outcome realizing each. */
const OBL_CLASSES = OBSERVATIONS.map(([tag]) => tag)

const REQUIRED = "required"
const NOT_REQUIRED = "not_required"
type ReqTag = typeof REQUIRED | typeof NOT_REQUIRED
type ObsTag = (typeof OBSERVATIONS)[number][0]

/** One realized production state: the real observer's result for a (req, exec, route, obs). */
interface RealizedOb {
	readonly recovery: { producerAvailable: boolean; verificationPending: boolean; repairAvailable: boolean } | undefined
}

let corpusRoot = ""
let corpusSessionsDir = ""
let corpusWorkspace = ""
const corpusAttached = new Set<string>()
const corpusManagers: CommandJobManager[] = []
const corpusEnv = {
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_COMPLETION_HOLD_DEAD_END: process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END,
	CLINEMM_TWL_EXECUTABLE_QUALIFICATION: process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION,
	CLINEMM_TWL_QUALIFICATION_DEMONSTRATION: process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

/** One attached corpus session plus the observer result per observation class. */
interface CorpusSession {
	readonly sessionId: string
	readonly byObs: Map<string, RealizedOb>
}

function resetCorpusEnv(req: ReqTag, route: boolean) {
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	if (req === REQUIRED) process.env[QUALIFICATION_SWITCH] = "1"
	else delete process.env[QUALIFICATION_SWITCH]
	if (route) process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
	else delete process.env[DEMONSTRATION_SWITCH]
}

function evidencePayload(outcome: string) {
	return {
		predicateId: "tl01.correspondence.predicate",
		predicateDefinitionDigest: "tl01-correspondence-definition",
		subjectDigest: "tl01-correspondence-subject",
		oracleDigest: "tl01-correspondence-oracle",
		invocationId: "tl01-correspondence-invocation",
		producerIdentity: "tl01-correspondence-producer",
		outcome,
	}
}

/**
 * Attach ONE real session realizing (requirement, executor, route) and read the
 * REAL observer `observeQualificationRecovery` for each observation class.
 *
 * The observation classes are realized through the REAL kernel transition
 * `recordQualificationEvidence({ outcome })`; "none" is read BEFORE any
 * observation is recorded.
 */
async function correlate(req: ReqTag, exec: boolean, route: boolean): Promise<CorpusSession> {
	resetCorpusEnv(req, route)
	const sessionId = `tl01corr-${req}-${exec ? "e1" : "e0"}-${route ? "r1" : "r0"}`
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
	corpusManagers.push(manager)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "TL01 correspondence collector — read the observer across the closed domain.",
		mode: "act",
		completionCondition: null,
		sessionsDir: corpusSessionsDir,
		workspaceRoots: [corpusWorkspace],
		// exec=true realizes a REGISTERED executor; exec=false realizes NO executor.
		...(exec ? { qualificationExecutor: manager } : {}),
	})
	if (!binding) throw new Error("the collector requires an attached TWL binding")
	corpusAttached.add(sessionId)
	const byObs = new Map<string, RealizedOb>()
	// "none" FIRST: no observation has been recorded yet.
	byObs.set("none", { recovery: observeQualificationRecovery(sessionId) })
	for (const [tag, outcome] of OBSERVATIONS) {
		if (outcome === undefined) continue
		const recorded = await binding.coordinator.recordQualificationEvidence(evidencePayload(outcome))
		if (recorded.kind !== "committed") {
			throw new Error(`the collector requires the kernel to record the "${tag}" observation (${recorded.kind})`)
		}
		byObs.set(tag, { recovery: observeQualificationRecovery(sessionId) })
	}
	return { sessionId, byObs }
}

/** Production decision → the model's decision vocabulary. */
function classify(decision: { terminate: boolean; reason: string }): { tag: string; reason: string } {
	if (decision.terminate) return { tag: "terminate", reason: decision.reason }
	if (decision.reason.startsWith("qualification_")) return { tag: "continue", reason: decision.reason }
	// NOT a qualification decision: the incumbent completion gate keeps its own domain.
	return { tag: "incumbent", reason: "" }
}

function keyOf(hold: boolean, req: ReqTag, exec: boolean, route: boolean, obs: ObsTag, unk: boolean): string {
	return `hold=${hold};req=${req};exec=${exec};route=${route};obs=${obs};unk=${unk}`
}

/**
 * The model's declared REACHABLE domain (its own `WellFormed` predicate),
 * recomputed here from the key alone so the collector never borrows an oracle
 * value. A tuple outside this domain is unreachable in production and is NOT
 * emitted (the comparator independently re-derives the same domain).
 */
function reachable(hold: boolean, req: ReqTag, exec: boolean, route: boolean, obs: ObsTag): boolean {
	const holdOk = !hold || (req === REQUIRED && obs !== "pass")
	const routeOk = !route || exec
	const pendingOk = obs !== "pending" || exec
	return holdOk && routeOk && pendingOk
}

describe("TL01 correspondence — real production collector", () => {
	beforeAll(() => {
		corpusRoot = mkdtempSync(join(tmpdir(), "twl-tl01-correspondence-"))
		corpusSessionsDir = join(corpusRoot, "sessions")
		corpusWorkspace = join(corpusRoot, "workspace")
		mkdirSync(corpusSessionsDir, { recursive: true })
		mkdirSync(corpusWorkspace, { recursive: true })
		process.env.CLINE_DIR = join(corpusRoot, ".cline")
	})

	afterAll(() => {
		for (const sessionId of corpusAttached) {
			try {
				disposeTaskWorkLedgerBinding(sessionId)
			} catch {
				// an already-failed fixture must not mask the assertion
			}
		}
		corpusAttached.clear()
		while (corpusManagers.length > 0) corpusManagers.pop()?.dispose?.()
		if (corpusRoot.length > 0) rmSync(corpusRoot, { recursive: true, force: true })
		for (const [key, value] of Object.entries(corpusEnv)) {
			if (value === undefined) delete process.env[key]
			else process.env[key] = value
		}
	})

	it("emits one keyed row per REACHABLE tuple, computed by the REAL observer and decision", async () => {
		// Realize the production session state for each (requirement, executor, route).
		const corpus = new Map<string, CorpusSession>()
		for (const req of [REQUIRED, NOT_REQUIRED] as const) {
			for (const [exec, route] of [
				[false, false],
				[true, false],
				[true, true],
			] as const) {
				const session = await correlate(req, exec, route)
				corpus.set(`${req}-${exec}-${route}`, session)
			}
		}

		const rows: string[] = []
		let total = 0
		for (const hold of [false, true]) {
			for (const req of [REQUIRED, NOT_REQUIRED] as const) {
				for (const exec of [false, true]) {
					for (const route of [false, true]) {
						for (const obs of OBL_CLASSES as readonly ObsTag[]) {
							for (const unk of [false, true]) {
								// An unreachable tuple is not our domain: production state
								// (route ⇒ executor, pending ⇒ executor, hold ⇒ required &
								// no pass) never establishes it.
								if (!reachable(hold, req, exec, route, obs)) continue
								const session = corpus.get(`${req}-${exec}-${route}`)
								if (!session) throw new Error(`no realized session for ${req}/${exec}/${route}`)
								const realized = session.byObs.get(obs)
								if (!realized) throw new Error(`no realized observation for "${obs}"`)
								const recovery = realized.recovery
								const decision = decideCompletionHoldDeadEnd({
									hold: hold ? "held" : undefined,
									holdReason: hold ? TWL_QUALIFICATION_HOLD_MARKER : undefined,
									deadEnd: null,
									// unk=true is the production UNKNOWN recovery state
									// (`qualificationRecovery === undefined`); never a fabricated value.
									qualificationRecovery: unk ? undefined : recovery,
								})
								const { tag, reason } = classify(decision)
								rows.push(
									`${KEY_PREFIX}|${keyOf(hold, req, exec, route, obs, unk)}|decision=${tag}|reason=${reason}` +
										`|producer=${recovery?.producerAvailable ?? false}` +
										`|pending=${recovery?.verificationPending ?? false}` +
										`|repair=${recovery?.repairAvailable ?? false}`,
								)
								total += 1
							}
						}
					}
				}
			}
		}

		const lines = [PRODUCER_HEADER, ...rows, `${PRODUCER_TOTAL}${total}`, PRODUCER_FOOTER]
		for (const line of lines) console.log(line)
		const out = process.env.TL01P_OUT
		if (out && out.length > 0) writeFileSync(out, `${lines.join("\n")}\n`)
		expect(total).toBeGreaterThan(0)
		expect(total).toBe(rows.length)
	}, 300_000)
})
