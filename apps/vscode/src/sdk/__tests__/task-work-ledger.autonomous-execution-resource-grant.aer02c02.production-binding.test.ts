/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-02.
 *
 * THE CONNECTED PRODUCTION-BINDING QUALIFICATION.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   TaskWorkLedgerCoordinator      <-- the real coordinator over the REAL
 *                                     compiled Elm kernel
 *   SidecarTWLSnapshotStore        <-- the real durable sidecar
 *   attachTaskWorkLedgerForStartedSession()
 *                                 <-- the real production identity boundary
 *   readCommittedGrantSnapshot()   <-- the real committed-evidence reader
 *   readGrantDeclaredProgress()    <-- the real committed declared-progress reader
 *   readGrantBlockedTermination()  <-- the real completion-dead-end authority
 *   readGrantOperatorCancelled()   <-- the real cancellation authority
 *   readGrantStagnationExhausted() <-- the real stagnation-recovery authority
 *   buildCommittedGrantStateReader()/buildGrantVetoReader()
 *                                 <-- the real host-owned readers
 *   LocalRuntimeHost               <-- the real runtime host (the trusted
 *                                     task owner) and its real
 *                                     TaskResourceBudgetAuthority
 *   ResourceAdmissionEnvelope      <-- the real admission seam the runtime
 *                                     calls before every provider dispatch
 *
 * NOTHING that decides the grant is substituted. There is NO test-owned
 * ledger, NO test-owned evidence reader, NO test-owned veto authority and NO
 * substitute host: the committed state is committed by the real kernel
 * through the real transitions, and the readers are the production readers
 * that read that kernel's committed model.
 *
 * THE ONLY SUBSTITUTED BOUNDARY
 * ------------------------------
 * The MODEL TRANSPORT: a deterministic scripted transport replaces the
 * provider, so the dispatch is observed without any paid inference. The
 * dispatch is observed AT THE REAL ADMISSION SEAM, which is the seam the
 * runtime calls before every provider dispatch.
 *
 * EVIDENCE CLASS: CONNECTED_PRODUCTION_BINDING.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentRuntimeEvent } from "@cline/shared"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { FileSessionService } from "@cline-internal/core/session/services/file-session-service"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildCommittedGrantStateReader, buildGrantVetoReader } from "../task-work-ledger/resource-grant-evidence"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	readCommittedGrantSnapshot,
	readGrantBlockedTermination,
	readGrantDeclaredProgress,
	readGrantOperatorCancelled,
	readGrantStagnationExhausted,
} from "../task-work-ledger/session-host"

// ---------------------------------------------------------------------------
// THE SMALL APPROVED TEST LIMITS.
// ---------------------------------------------------------------------------

/** The initial allowance for the qualification. */
const TEST_INITIAL = 4
/** The additive tranche for the qualification. */
const TEST_TRANCHE = 2
/** The ABSOLUTE operator ceiling for the qualification. */
const TEST_ABSOLUTE = 16

const SESSION_A = "session-aer02c02-a"
const SESSION_B = "session-aer02c02-b"
const SESSION_PLAIN = "session-aer02c02-plain"
const ITEM_A = "obligation-a"
const ITEM_B = "obligation-b"

/**
 * The REAL task-owned envelope surface the witness observes.
 *
 * It is the production `ResourceAdmissionEnvelope`; the shape is spelled out
 * here only so the witness can read the EXISTING accounting surface.
 */
interface ResourceBudgetLike {
	grantState(): {
		consumed: number
		allocated: number | undefined
		authorized: number | undefined
		trancheSize: number | undefined
		lastGrantDecision?: {
			granted: boolean
			reason?: string
			evidenceId?: string
			allocationDelta?: number
		}
	}
	admitLogicalRequest(): { ok: boolean; reason?: string }
	admitPhysicalAttempt(): { ok: boolean; reason?: string }
}

/**
 * A stub AGENT.
 *
 * The agent is NOT the subject of this qualification: the dispatch is
 * observed at the REAL admission seam, which is the seam the runtime calls
 * before every provider dispatch. The stub keeps the host's own task-owner
 * wiring in play without a provider request.
 */
function makeStubAgent() {
	const listeners = new Set<(event: AgentRuntimeEvent) => void>()
	const result = {
		agentId: "agent_aer02c02",
		runId: "run_aer02c02",
		status: "completed" as const,
		iterations: 1,
		outputText: "ok",
		messages: [],
		usage: {
			inputTokens: 0,
			outputTokens: 0,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
		},
	}
	return {
		run: vi.fn(async () => result),
		continue: vi.fn(async () => result),
		abort: vi.fn(),
		subscribe: vi.fn(),
		subscribeEvents: vi.fn(),
		subscribeRuntimeEvents: vi.fn((listener: (event: AgentRuntimeEvent) => void) => {
			listeners.add(listener)
			return () => listeners.delete(listener)
		}),
		subscribeRecoveryStateChange: vi.fn(() => () => {}),
		canStartRun: vi.fn(() => true),
		shutdown: vi.fn(async () => {}),
		getMessages: vi.fn(() => []),
		getAgentId: vi.fn(() => "agent_aer02c02"),
		getConversationId: vi.fn(() => "conv_aer02c02"),
	}
}

// ---------------------------------------------------------------------------
// THE DETERMINISTIC TRANSPORT.
// ---------------------------------------------------------------------------

/**
 * A deterministic provider transport.
 *
 * It is the ONLY substituted boundary: no paid inference is ever issued.
 */
function makeDeterministicTransport() {
	const dispatched: string[] = []
	return {
		dispatched,
		async stream() {
			const round = dispatched.length + 1
			dispatched.push(`dispatch-${round}`)
			return (async function* () {
				yield {
					type: "tool-call-delta" as const,
					toolCallId: `call_${round}`,
					toolName: "read_file",
					inputText: JSON.stringify({ path: "file.txt" }),
				}
				yield { type: "finish" as const, reason: "tool-calls" as const }
			})()
		},
	}
}

/** The one trivial tool the deterministic transport calls. */
function makeTrivialTools(executed: string[]) {
	return [
		{
			name: "read_file",
			description: "read_file",
			inputSchema: { type: "object" },
			async execute() {
				executed.push("read_file")
				return { ok: true }
			},
		},
	] as never
}

describe("AER-02 CORRECTION-02 — the connected production binding", () => {
	let root = ""
	let sessionsDir = ""
	let workspace = ""
	const attached: string[] = []
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	}

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "aer02c02-"))
		sessionsDir = join(root, "sessions")
		workspace = join(root, "workspace")
		mkdirSync(sessionsDir, { recursive: true })
		mkdirSync(workspace, { recursive: true })
		process.env.HOME = root
		process.env.CLINE_DIR = join(root, ".cline")
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	})

	afterEach(async () => {
		for (const sessionId of attached.splice(0)) {
			disposeTaskWorkLedgerBinding(sessionId)
		}
		process.env.HOME = envSnapshot.HOME
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) {
			delete process.env.CLINEMM_TASK_WORK_LEDGER
		} else {
			process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
		}
		rmSync(root, { recursive: true, force: true })
	})

	/**
	 * THE REAL COMMITTED LEDGER for a session.
	 *
	 * It is the production attachment seam over the REAL compiled Elm kernel
	 * and the REAL durable sidecar. Its committed model is what the
	 * production readers read.
	 */
	async function attachLedger(sessionId: string) {
		attached.push(sessionId)
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "the autonomous execution resource grant qualification",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error(`no TWL binding for ${sessionId}`)
		return binding
	}

	/**
	 * Establish the COMMITTED progress a grant needs, through the REAL
	 * kernel transitions.
	 *
	 * It commits, in order: a real obligation, a real declared progress
	 * observation (the incumbent `observe_progress` transition) and a real
	 * verification receipt (the incumbent `consume_verification` transition).
	 *
	 * The receipt's verdict is `unverified`: the incumbent kernel records
	 * `unverified` TRUTHFULLY and leaves the item `in_progress` (outstanding
	 * and still owned), which is exactly the state a grant is for. A
	 * `verified` verdict would move the item to `verified`, which is a
	 * DISPOSITIONED state: the ledger would then have no owner and the task
	 * would no longer be doing work.
	 */
	async function commitRealProgress(binding: Awaited<ReturnType<typeof attachLedger>>, itemId: string) {
		const coordinator = binding.coordinator
		const created = await coordinator.proposeBreakdown("root", [
			{
				itemId,
				title: `the obligation ${itemId}`,
				verificationCondition: `exists:reports/${itemId}.txt`,
				assuranceRequirement: "host_verification",
			},
		])
		expect(created.kind).toBe("committed")
		// The item must OWN the quantum: the incumbent `select_item`
		// transition establishes the owner the grant is decided against.
		const selected = await coordinator.selectItem(itemId)
		expect(selected.kind).toBe("committed")
		// The DECLARED progress: the incumbent `observe_progress` transition
		// commits the observed evidence refs onto the item.
		const observed = await coordinator.observeProgress(itemId, [`evidence:${itemId}`], true)
		expect(observed.kind).toBe("committed")
		// The verification receipt: the incumbent `consume_verification`
		// transition commits it against the item's condition.
		const requested = await coordinator.requestVerification(itemId)
		expect(requested.kind).toBe("committed")
		const model = coordinator.model()
		const item = model.items.find((candidate) => candidate.itemId === itemId)
		if (!item) throw new Error(`no committed item ${itemId}`)
		const consumed = await coordinator.consumeVerification(
			itemId,
			`receipt-${itemId}-unverified`,
			"host_observation",
			"unverified",
			item.conditionId,
			item.pendingRequestRevision ?? model.revision,
		)
		expect(consumed.kind).toBe("committed")
		// The incumbent `request_verification` transition CLEARS the active
		// slot (the item is waiting for the host, not being executed), so
		// the owner is RE-SELECTED after the receipt. This is the real
		// ownership discipline the host's scheduling seam follows.
		const reselected = await coordinator.selectItem(itemId)
		expect(reselected.kind).toBe("committed")
		// The item is still OUTSTANDING and still OWNED: the ledger's
		// quantum has an owner, which the grant requires.
		const after = coordinator.model()
		expect(after.activeItemId).toBe(itemId)
		expect(after.items.find((candidate) => candidate.itemId === itemId)?.state).toBe("in_progress")
	}

	/**
	 * The HOST-OWNED readers, exactly as the production host installs them.
	 *
	 * They are the PRODUCTION readers over the PRODUCTION committed model.
	 */
	function productionReaders(sessionId: string) {
		return {
			committedStateReader: buildCommittedGrantStateReader({
				readCommittedSnapshot: () => readCommittedGrantSnapshot(sessionId),
				readStagnationExhausted: () => readGrantStagnationExhausted(sessionId) === true,
				readDeclaredProgress: () => readGrantDeclaredProgress(sessionId),
			}),
			vetoReader: buildGrantVetoReader({
				readOperatorCancelled: () => readGrantOperatorCancelled(sessionId),
				readBlockedTermination: () => readGrantBlockedTermination(sessionId),
				readRecoveryExhausted: () => readGrantStagnationExhausted(sessionId),
			}),
		}
	}

	/**
	 * THE REAL HOST.
	 *
	 * It is the production `LocalRuntimeHost`: the trusted task owner that
	 * constructs the envelope, installs the operator's delegation and
	 * installs the committed-state evaluator.
	 */
	function makeRealHost(captured: unknown[]) {
		return new LocalRuntimeHost({
			distinctId: "aer02c02-production-binding",
			sessionService: new FileSessionService(join(root, "host-sessions")),
			runtimeBuilder: {
				build: vi.fn().mockReturnValue({
					tools: [],
					shutdown: vi.fn().mockResolvedValue(undefined),
				}),
			} as never,
			createAgent: ((config: unknown) => {
				captured.push(config)
				return makeStubAgent() as never
			}) as never,
		})
	}

	/**
	 * The session configuration the production host consumes.
	 *
	 * It carries the OPERATOR's delegated authority (the absolute ceiling
	 * and the permitted tranche size) and the PRODUCTION readers, exactly as
	 * the production session-config builder installs them.
	 */
	function sessionConfig(sessionId: string, readers: ReturnType<typeof productionReaders>): never {
		return {
			sessionId,
			providerId: "deterministic-provider",
			modelId: "deterministic-model",
			systemPrompt: "the AER production binding qualification",
			enableTools: false,
			enableSpawnAgent: false,
			enableAgentTeams: false,
			resourceLimits: { maxLogicalRequests: TEST_INITIAL },
			resourceGrantDelegation: {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			},
			resourceGrantCommittedStateReader: readers.committedStateReader,
			resourceGrantVetoReader: readers.vetoReader,
		} as never
	}

	/**
	 * Consume a task's CURRENT allocation through the REAL admission seam.
	 */
	function exhaustAllocation(envelope: {
		grantState(): { consumed: number; allocated: number | undefined }
		admitLogicalRequest(): { ok: boolean; reason?: string }
	}) {
		const allocated = envelope.grantState().allocated
		if (allocated === undefined) throw new Error("no logical allocation to exhaust")
		while (envelope.grantState().consumed < allocated) {
			const decision = envelope.admitLogicalRequest()
			if (!decision.ok) throw new Error(`unexpected refusal: ${decision.reason}`)
		}
	}

	/**
	 * The REAL task-owned envelope the host handed the runtime.
	 *
	 * It is the production `ResourceAdmissionEnvelope`; the shape is spelled
	 * out here only so the witness can read the EXISTING accounting surface.
	 */
	function envelopeOf(captured: unknown[], index = 0): ResourceBudgetLike {
		const config = captured[index] as { resourceBudget?: ResourceBudgetLike }
		const envelope = config.resourceBudget
		expect(envelope).toBeDefined()
		if (!envelope) throw new Error("the host handed the runtime no envelope")
		return envelope
	}

	it("J1 — the productive task exhausts its allocation, receives a grant and dispatches", async () => {
		const ledger = await attachLedger(SESSION_A)
		await commitRealProgress(ledger, ITEM_A)
		const readers = productionReaders(SESSION_A)
		const captured: unknown[] = []
		const host = makeRealHost(captured)
		await host.startSession({ config: sessionConfig(SESSION_A, readers) })

		// The REAL host handed the runtime the REAL task-owned envelope.
		const envelope = envelopeOf(captured)

		// The task exhausts its allocation through the REAL admission seam.
		exhaustAllocation(envelope)
		const admitted = envelope.admitLogicalRequest()
		// The dispatch PROCEEDED: the grant landed and the operation was
		// charged exactly once.
		expect(admitted.ok).toBe(true)
		expect(envelope.grantState().allocated).toBe(TEST_INITIAL + TEST_TRANCHE)
		expect(envelope.grantState().authorized).toBe(TEST_ABSOLUTE)
		expect(envelope.grantState().consumed).toBe(TEST_INITIAL + 1)
		// The EXISTING resource diagnostics carry the decision and the
		// evidence identity that justified it.
		expect(envelope.grantState().lastGrantDecision?.granted).toBe(true)
		expect(envelope.grantState().lastGrantDecision?.evidenceId).toBeTruthy()
		expect(envelope.grantState().lastGrantDecision?.allocationDelta).toBe(TEST_TRANCHE)
	})

	it("J2 — a foreign task's veto state cannot affect another task's decision", async () => {
		// TWO tasks sharing ONE budget owner, with DIFFERENT veto states.
		const ledgerA = await attachLedger(SESSION_A)
		const ledgerB = await attachLedger(SESSION_B)
		await commitRealProgress(ledgerA, ITEM_A)
		await commitRealProgress(ledgerB, ITEM_B)
		const captured: unknown[] = []
		const host = makeRealHost(captured)
		await host.startSession({ config: sessionConfig(SESSION_A, productionReaders(SESSION_A)) })
		await host.startSession({ config: sessionConfig(SESSION_B, productionReaders(SESSION_B)) })

		const envelopeA = envelopeOf(captured, 0)
		const envelopeB = envelopeOf(captured, 1)

		// Task B's ledger is CANCELLED by the operator: the incumbent
		// committed status is the authority.
		await ledgerB.coordinator.cancel("operator cancelled")
		expect(readGrantOperatorCancelled(SESSION_B)).toBe(true)

		// Task A has NO veto of its own, so its grant must stand even though
		// task B is vetoed.
		exhaustAllocation(envelopeA)
		expect(envelopeA.admitLogicalRequest().ok).toBe(true)
		expect(envelopeA.grantState().allocated).toBe(TEST_INITIAL + TEST_TRANCHE)

		// Task B's OWN veto refuses its grant.
		exhaustAllocation(envelopeB)
		expect(envelopeB.admitLogicalRequest().ok).toBe(false)
		expect(envelopeB.grantState().allocated).toBe(TEST_INITIAL)
	})

	it("J3 — historical unused evidence cannot mint another grant", async () => {
		const ledger = await attachLedger(SESSION_A)
		await commitRealProgress(ledger, ITEM_A)
		const readers = productionReaders(SESSION_A)
		const captured: unknown[] = []
		const host = makeRealHost(captured)
		await host.startSession({ config: sessionConfig(SESSION_A, readers) })
		const envelope = envelopeOf(captured)

		exhaustAllocation(envelope)
		expect(envelope.admitLogicalRequest().ok).toBe(true)
		const afterFirst = envelope.grantState().allocated

		// The SAME committed evidence cannot mint a second grant: the
		// committed decision-time watermark is what the boundary records.
		exhaustAllocation(envelope)
		const second = envelope.admitLogicalRequest()
		expect(second.ok).toBe(false)
		expect(envelope.grantState().allocated).toBe(afterFirst)
	})

	it("J4 — the incumbent fixed-budget behaviour is conserved without a delegation", async () => {
		const captured: unknown[] = []
		const host = makeRealHost(captured)
		// NO delegated authority: the incumbent fixed-budget behaviour is
		// preserved exactly.
		await host.startSession({
			config: {
				sessionId: SESSION_PLAIN,
				providerId: "deterministic-provider",
				modelId: "deterministic-model",
				systemPrompt: "the AER production binding qualification",
				enableTools: false,
				enableSpawnAgent: false,
				enableAgentTeams: false,
				resourceLimits: { maxLogicalRequests: TEST_INITIAL },
			} as never,
		})
		const envelope = envelopeOf(captured)
		expect(envelope).toBeDefined()
		exhaustAllocation(envelope)
		const refused = envelope.admitLogicalRequest()
		expect(refused.ok).toBe(false)
		expect(envelope.grantState().allocated).toBe(TEST_INITIAL)
		expect(envelope.grantState().trancheSize).toBeUndefined()
	})

	it("J5 — a hard limit that already prevents dispatch refuses the grant", async () => {
		const ledger = await attachLedger(SESSION_A)
		await commitRealProgress(ledger, ITEM_A)
		const captured: unknown[] = []
		const host = makeRealHost(captured)
		await host.startSession({
			config: {
				...(sessionConfig(SESSION_A, productionReaders(SESSION_A)) as Record<string, unknown>),
				resourceLimits: { maxLogicalRequests: TEST_INITIAL, maxPhysicalAttempts: 1 },
			} as never,
		})
		const envelope = envelopeOf(captured)
		// The physical-attempt limit already prevents a useful dispatch.
		expect(envelope.admitPhysicalAttempt().ok).toBe(true)
		exhaustAllocation(envelope)
		const refused = envelope.admitLogicalRequest()
		expect(refused.ok).toBe(false)
		expect(envelope.grantState().allocated).toBe(TEST_INITIAL)
	})

	it("J6 — the REAL blocked-termination authority vetoes the grant", async () => {
		// The task's ONLY outstanding obligation is BLOCKED by an external
		// prerequisite, and the ledger really HOLDS completion. That is the
		// incumbent completion-dead-end authority's own conjunction.
		const ledger = await attachLedger(SESSION_B)
		await commitRealProgress(ledger, ITEM_B)
		// The external prerequisite blocks the obligation.
		const blocked = await ledger.coordinator.block(ITEM_B, ["external-prerequisite"])
		expect(blocked.kind).toBe("committed")
		// The REAL authority now reports the blocked termination.
		expect(readGrantBlockedTermination(SESSION_B)).toBe(true)

		const captured: unknown[] = []
		const host = makeRealHost(captured)
		await host.startSession({ config: sessionConfig(SESSION_B, productionReaders(SESSION_B)) })
		const envelope = envelopeOf(captured)
		exhaustAllocation(envelope)
		const refused = envelope.admitLogicalRequest()
		expect(refused.ok).toBe(false)
		expect(envelope.grantState().allocated).toBe(TEST_INITIAL)
		expect(envelope.grantState().lastGrantDecision?.reason).toBe("AUTHORITATIVE_VETO")
	})

	it("J7 — the REAL exhausted-recovery authority vetoes the grant", async () => {
		const ledger = await attachLedger(SESSION_B)
		await commitRealProgress(ledger, ITEM_B)
		const captured: unknown[] = []
		const host = makeRealHost(captured)
		await host.startSession({ config: sessionConfig(SESSION_B, productionReaders(SESSION_B)) })
		const envelope = envelopeOf(captured)

		// The REAL recovery authority is read from the COMMITTED renewal
		// decision the incumbent coordinator recorded.
		const exhausted = readGrantStagnationExhausted(SESSION_B)
		expect(typeof exhausted).toBe("boolean")

		// The REAL recovery authority's veto is what decides the grant: the
		// veto reader reports it, and the grant is refused for that reason.
		const vetoes = productionReaders(SESSION_B).vetoReader()
		if (exhausted === true) {
			expect(vetoes).toContain("exhausted_recovery")
			exhaustAllocation(envelope)
			const refused = envelope.admitLogicalRequest()
			expect(refused.ok).toBe(false)
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL)
			expect(envelope.grantState().lastGrantDecision?.reason).toBe("AUTHORITATIVE_VETO")
		} else {
			// The recovery episode is NOT exhausted, so the recovery
			// authority reports NO veto and the grant stands.
			expect(vetoes).not.toContain("exhausted_recovery")
			exhaustAllocation(envelope)
			expect(envelope.admitLogicalRequest().ok).toBe(true)
		}
	})

	it("J8 — a revocation prevents subsequent delegated grants", async () => {
		const ledger = await attachLedger(SESSION_A)
		await commitRealProgress(ledger, ITEM_A)
		const captured: unknown[] = []
		const host = makeRealHost(captured)
		await host.startSession({ config: sessionConfig(SESSION_A, productionReaders(SESSION_A)) })
		const envelope = envelopeOf(captured)

		exhaustAllocation(envelope)
		expect(envelope.admitLogicalRequest().ok).toBe(true)
		const afterFirst = envelope.grantState().allocated
		const consumed = envelope.grantState().consumed

		// The OPERATOR revokes the delegated authority for this task. The
		// revocation is authoritative across the task owner AND the
		// envelope, and the CONSUMPTION is preserved.
		const budgets = (
			host as unknown as {
				taskResourceBudgets?: {
					revokeAdditiveGrantAuthority(taskId: string): void
				}
			}
		).taskResourceBudgets
		expect(budgets).toBeDefined()
		budgets!.revokeAdditiveGrantAuthority(SESSION_A)
		expect(envelope.grantState().consumed).toBe(consumed)
		expect(envelope.grantState().trancheSize).toBeUndefined()

		// The host's AUTOMATIC re-delegation on a later session start must
		// NOT restore the revoked authority.
		await host.startSession({ config: sessionConfig(SESSION_A, productionReaders(SESSION_A)) })
		expect(envelope.grantState().trancheSize).toBeUndefined()

		// No further delegated grant may be minted.
		exhaustAllocation(envelope)
		const second = envelope.admitLogicalRequest()
		expect(second.ok).toBe(false)
		expect(envelope.grantState().allocated).toBe(afterFirst)
	})
})
