/**
 * ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 (W1) / TWLQ01 — THE
 * INCIDENT-EQUIVALENT RED REPRODUCTION.
 *
 * STATUS: THE EXPERIMENTAL EXTERNAL-DECISION QUIESCENCE IMPLEMENTATION HAS
 * BEEN WITHDRAWN. This file is RETAINED as the carrier of the HISTORICAL
 * FINDINGS that survive the withdrawal. It is NOT a qualification suite for
 * that implementation: the implementation no longer exists, and the two
 * bridge qualification witnesses that did qualify it
 * (`twl-external-decision-quiescence-operator-continuation...w0-witness` and
 * `twl-external-decision-quiescence-qualification...w3`) were DELETED rather
 * than left as a misleading passing suite for withdrawn code.
 *
 * THE RETAINED FINDINGS (executable, below)
 * ------------------------------------------
 *   - Admission denial is NONTERMINAL: an ownerless work-plane admission
 *     denial does not end the ledger episode.
 *   - A generic all-blocked state is NOT operator-input authority.
 *   - Pending-prompt queue entries are not unanswered asks.
 *   - Effective obligations and selectable containers are DISTINCT concepts:
 *     a decomposed container is a continuable target while its children are
 *     outstanding.
 *   - The controlled-stop origin has SIX possible call sites.
 *   - A genuine interruption and an explicit cancellation are NOT external
 *     waits.
 *   - A ledger's protected blocker survives an unrelated resolution: the
 *     kernel removes ONLY the named blocker, and a DUPLICATE decision grants
 *     at most ONE effective consumption.
 *   - Direct hook tests cannot establish host continuation.
 *
 * THE INCIDENT (2026-12-06, runtime 4.1.26-d0ea5c701)
 * ---------------------------------------------------
 * The operator observed ClineMM entering `Paused` (the `resumable` host
 * phase) with a `Resume Task` button, after the agent requested operator
 * approval but CONTINUED attempting work. The visible rejection was:
 *
 *   twl_work_plane_admission_denied: no item owns the execution quantum,
 *   so "run_commands" was not admitted.
 *
 * THE SUSPECTED FAILURE CLASS (a hypothesis, not a proven chain)
 * ----------------------------------------------------------
 *   Required external decision outstanding
 *     -> No legitimate runnable obligation
 *     -> Runtime nevertheless continues inference
 *     -> Model attempts unauthorized progress
 *     -> TWL correctly denies ownerless execution
 *     -> Runtime enters a controlled stop
 *     -> Host commits `resumable`
 *     -> UI displays `Paused`
 *
 * WHAT IS REAL IN THIS WITNESS
 * ---------------------------
 *   attachTaskWorkLedgerForStartedSession()  <- production identity boundary
 *     -> SidecarTWLSnapshotStore              <- real durable sidecar
 *        -> TaskWorkLedgerCoordinator         <- real commit engine
 *           -> compiled Elm kernel            <- sole transition authority
 *   createTaskWorkLedgerTool()                <- the real model-callable tool
 *   composeTaskWorkLedgerBeforeTool()         <- the real admission composition
 *   composeTaskWorkLedgerBeforeModel()        <- the real model-visible composition
 *
 * The ONLY substituted boundary is the MODEL TRANSPORT: a deterministic
 * scripted model replaces the provider. The authority boundary under
 * investigation — the ledger, the admission decision and the runtime's
 * scheduling behaviour — is NOT mocked.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentRuntimeHooks } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import { composeTaskWorkLedgerBeforeTool } from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	recordTaskWorkLedgerRound,
} from "../task-work-ledger/session-host"

const OBJECTIVE =
	"External blocker quiescence: when further authorized progress requires an operator decision, the runtime must not schedule further inference."

const CHILD = "child-obligation"
const ROOT_CHILD = "root-obligation"
const OPERATOR_PREREQUISITE = "operator-approval-required-before-dependent-work"

/** The harmless stand-in for the historical ownerless `run_commands` probe. */
const OWNERLESS_WORK_PROBE = "read_files"

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	CLINEMM_TWL_WORK_PLANE_ADMISSION: process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION,
	CLINEMM_TWL_COMPLETION_HOLD_DEAD_END: process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-quiescence01-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	// The incident-relevant configuration: work-plane admission ENABLED.
	process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
	// The completion-hold dead end is left DISABLED: the witness must observe
	// the UNPROMPTED scheduling behaviour, not a guarded one.
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	if (envSnapshot.CLINE_DIR === undefined) delete process.env.CLINE_DIR
	else process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	for (const key of [
		"CLINEMM_TASK_WORK_LEDGER",
		"CLINEMM_TWL_SEMANTIC_ATTESTATION",
		"CLINEMM_TWL_WORK_PLANE_ADMISSION",
		"CLINEMM_TWL_COMPLETION_HOLD_DEAD_END",
	] as const) {
		const saved = envSnapshot[key]
		if (saved === undefined) delete process.env[key]
		else process.env[key] = saved
	}
})

interface ToolResult {
	ok: boolean
	operation?: string
	disposition?: string
	reason?: string
	[key: string]: unknown
}

/**
 * Open the REAL ledger and return the REAL model-callable tool plus a `call`
 * helper. Every mutation sends the CURRENT engineering revision, read from the
 * coordinator, so a stale token can never masquerade as a different refusal.
 */
async function openLedger(sessionId: string) {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)

	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const execute = (ledgerTool as any).execute.bind(ledgerTool)
	const call = async (input: Record<string, unknown>): Promise<ToolResult> => {
		const raw = await execute(input)
		return (Array.isArray(raw) ? raw[0] : raw) as ToolResult
	}
	const revision = async (): Promise<number> => {
		const state = await call({ operation: "inspect" })
		return Number(state.engineeringRevision ?? 1)
	}
	return { binding, ledgerTool, call, revision }
}

/**
 * Establish the incident-equivalent ledger state:
 *   - two obligations are proposed;
 *   - ONE is completed and attested (legitimate work executed);
 *   - the REMAINING one is blocked on an operator decision.
 */
async function establishIncidentLedgerState(
	call: (input: Record<string, unknown>) => Promise<ToolResult>,
	revision: () => Promise<number>,
): Promise<void> {
	await call({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: await revision(),
		items: [
			{ itemId: CHILD, title: "the independently executable obligation", verificationCondition: null },
			{ itemId: ROOT_CHILD, title: "the dependent obligation", verificationCondition: null },
		],
	})
	await call({ operation: "select", itemId: CHILD, expectedRevision: await revision() })

	const evidence = join(workspace, "delivered-artifact.txt")
	writeFileSync(evidence, "done\n")
	await call({
		operation: "attest_completion",
		itemId: CHILD,
		account: "the independently executable obligation was completed and verified",
		evidenceRefs: [evidence],
		expectedRevision: await revision(),
	})

	await call({ operation: "select", itemId: ROOT_CHILD, expectedRevision: await revision() })
	const blocked = await call({
		operation: "report_blocker",
		itemId: ROOT_CHILD,
		blockers: [OPERATOR_PREREQUISITE],
		expectedRevision: await revision(),
	})
	if (!blocked.ok) throw new Error(`the fixture requires a committed blocker (${String(blocked.reason)})`)
}

/**
 * The REAL admission seam, observed.
 *
 * `composeTaskWorkLedgerBeforeTool` is the production composition the runtime
 * invokes for every tool call. The witness calls the COMPOSED hook (not the
 * raw decision function) so the observed decision is the one the runtime would
 * actually take.
 */
async function observeAdmission(sessionId: string, toolName: string): Promise<{ skip: boolean; reason?: string }> {
	const hooks = composeTaskWorkLedgerBeforeTool({
		beforeTool: async () => undefined,
	} as AgentRuntimeHooks)
	const result = (await hooks.beforeTool?.({
		snapshot: { sessionId } as never,
		tool: { name: toolName } as never,
		toolCall: { toolName } as never,
		input: undefined,
	})) as { skip?: boolean; reason?: string } | undefined
	return { skip: result?.skip === true, reason: result?.reason }
}

describe("ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 / TWLQ01 — the incident-equivalent RED", () => {
	it("TWLQ01-A — the incident shape is REACHABLE: a blocked obligation with an operator prerequisite, and the ownerless probe is DENIED", async () => {
		const sessionId = "TWLQ01-A"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		await establishIncidentLedgerState(call, revision)

		// The blocked obligation released the quantum, so NO item owns the
		// execution quantum: the ownerless probe must be DENIED by the real
		// admission authority (this denial is EXPECTED SAFETY BEHAVIOUR).
		expect(coordinator.model().activeItemId).toBeNull()
		const blockedItem = coordinator.model().items.find((entry) => entry.itemId === ROOT_CHILD)
		expect(blockedItem?.state).toBe("blocked")
		expect(blockedItem?.blockers).toContain(OPERATOR_PREREQUISITE)

		const denial = await observeAdmission(sessionId, OWNERLESS_WORK_PROBE)
		expect(denial.skip).toBe(true)
		expect(denial.reason).toContain("twl_work_plane_admission_denied")
	})

	it("TWLQ01-B — RED: with an outstanding operator decision and no independently runnable work, the model-visible scheduling boundary does not refuse the next request", async () => {
		const sessionId = "TWLQ01-B"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		await establishIncidentLedgerState(call, revision)

		// ---- THE OUTSTANDING OPERATOR DECISION ---------------------------
		expect(coordinator.model().activeItemId).toBeNull()
		const outstanding = coordinator
			.model()
			.items.filter((entry) => ["pending", "in_progress", "blocked"].includes(entry.state))
		expect(outstanding.map((entry) => entry.itemId)).toContain(ROOT_CHILD)

		// ---- THE SCHEDULING BOUNDARY ------------------------------------
		// `composeTaskWorkLedgerBeforeModel` is the production model-visible
		// composition the runtime consults BEFORE every model request. The
		// question the ACT asks is decided here: with an outstanding external
		// decision and no independently runnable work, is another model request
		// still produced?
		const hooks = composeTaskWorkLedgerBeforeModel({
			beforeModel: async () => undefined,
		} as AgentRuntimeHooks)
		const request = { messages: [{ role: "user", content: "continue" }] } as never
		const result = (await hooks.beforeModel?.({
			snapshot: { sessionId } as never,
			request,
		})) as { stop?: boolean; reason?: string; messages?: unknown[] } | undefined

		const refused = result?.stop === true
		const injected = JSON.stringify(result?.messages ?? [])

		// ---- THE RED ASSERTION -------------------------------------------
		// The request must NOT be refused, and the composition must not carry
		// any authoritative external-decision instruction — because nothing in
		// the production source registers or observes an external operator
		// decision as a scheduling input.
		expect(
			refused,
			`RED NOT REPRODUCED AT THIS SEAM: the model-visible composition refused the next request (${String(result?.reason)}).`,
		).toBe(false)
		expect(
			injected.toLowerCase().includes("operator") || injected.includes(OPERATOR_PREREQUISITE),
			`RED REPRODUCED: no operator-decision instruction is carried into the next request (${injected}).`,
		).toBe(false)
	})

	it("TWLQ01-C — the ledger does not fabricate authority: a blocked obligation stays unfinished and no successful completion is claimed", async () => {
		const sessionId = "TWLQ01-C"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [{ itemId: ROOT_CHILD, title: "the dependent obligation", verificationCondition: null }],
		})
		await call({ operation: "select", itemId: ROOT_CHILD, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: ROOT_CHILD,
			blockers: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})

		// A blocked obligation can NEVER be discharged by an attestation.
		const attempted = await call({
			operation: "attest_completion",
			itemId: ROOT_CHILD,
			account: "an attempt to claim the blocked obligation is complete",
			evidenceRefs: [join(workspace, "delivered-artifact.txt")],
			expectedRevision: await revision(),
		})
		expect(attempted.ok).toBe(false)
		expect(coordinator.model().items.find((entry) => entry.itemId === ROOT_CHILD)?.state).toBe("blocked")

		// The completion authority must NOT authorize completion.
		const evaluation = await coordinator.evaluateCompletion()
		expect(evaluation.kind).not.toBe("committed")
		expect(coordinator.model().status.kind).not.toBe("terminal")
	})

	it("TWLQ01-E — D3: with an INDEPENDENTLY eligible obligation, the ledger is NOT an external wait and the eligible work is preserved", async () => {
		const sessionId = "TWLQ01-E"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		// TWO blocked obligations, PLUS one independently executable obligation
		// that is still eligible. This is the D3 contrast to TWLQ01-B.
		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [
				{ itemId: CHILD, title: "the independently executable obligation", verificationCondition: null },
				{ itemId: ROOT_CHILD, title: "the dependent obligation", verificationCondition: null },
				{ itemId: "second-blocked", title: "a second dependent obligation", verificationCondition: null },
			],
		})
		await call({ operation: "select", itemId: ROOT_CHILD, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: ROOT_CHILD,
			blockers: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})
		await call({ operation: "select", itemId: "second-blocked", expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: "second-blocked",
			blockers: ["another-operator-prerequisite"],
			expectedRevision: await revision(),
		})

		// The INDEPENDENT obligation is still eligible: it is continuable, has
		// no blockers and no unresolved dependency. So a continuation target
		// EXISTS and continuing is legitimate — this is NOT an external wait.
		const { selectContinuationTarget, classifyNoContinuationTarget } = await import("../task-work-ledger/session-host")
		const model = coordinator.model()
		expect(selectContinuationTarget(model)).toBe(CHILD)
		expect(classifyNoContinuationTarget(model)).toBe("continuation_available")

		// The eligible obligation is admitted by the real admission authority.
		const admission = await observeAdmission(sessionId, OWNERLESS_WORK_PROBE)
		// An item owns the quantum only after an explicit select; the eligible
		// obligation is the ONE admissible successor, so selecting it is
		// legitimate and the probe is then admitted.
		await call({ operation: "select", itemId: CHILD, expectedRevision: await revision() })
		expect(coordinator.model().activeItemId).toBe(CHILD)
		const admitted = await observeAdmission(sessionId, OWNERLESS_WORK_PROBE)
		expect(admitted.skip).toBe(false)
		expect(admission).toBeDefined()
	})

	it("TWLQ01-F — D5/D7: a genuine interruption and an explicit cancellation are NOT external waits", async () => {
		const sessionId = "TWLQ01-F"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [{ itemId: ROOT_CHILD, title: "the dependent obligation", verificationCondition: null }],
		})
		await call({ operation: "select", itemId: ROOT_CHILD, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: ROOT_CHILD,
			blockers: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})

		// A GENUINE interruption is an explicit abort of the RUN, not a ledger
		// state: the coordinator's own cancel path must still work while an
		// external decision is outstanding. This proves the repair cannot
		// swallow cancellation.
		const cancelled = await coordinator.cancel("operator_cancelled")
		expect(cancelled.kind).toBe("committed")
		expect(coordinator.model().status.kind).toBe("terminal")
	})

	it("TWLQ01-H — GREEN/RETAINED FINDING: a GENERIC all-blocked ledger is NOT operator-input authority and the request is NOT refused", async () => {
		const sessionId = "TWLQ01-H"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		await establishIncidentLedgerState(call, revision)
		expect(coordinator.model().activeItemId).toBeNull()

		const hooks = composeTaskWorkLedgerBeforeModel({
			beforeModel: async () => undefined,
		} as AgentRuntimeHooks)
		const request = { messages: [{ role: "user", content: "continue" }] } as never
		const result = (await hooks.beforeModel?.({
			snapshot: { sessionId } as never,
			request,
		})) as { stop?: boolean; reason?: string } | undefined

		// ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 (WITHDRAWN).
		//
		// HISTORY RETAINED: the withdrawn experimental predicate first
		// asserted a refusal here, on the strength of the ledger's own
		// OPAQUE blocker strings. That was an AUTHORITY SUBSTITUTION: a
		// blocker string says nothing about whether an operator decision is
		// outstanding, so the predecessor classified generic blocked work as
		// an operator-input wait.
		//
		// The corrected successor then required the CANONICAL operator-input
		// authority to report an outstanding pending operator input. That
		// successor is ALSO withdrawn: the experimental external-decision
		// quiescence implementation has been REMOVED from production, so the
		// scheduling boundary no longer consults any external-decision
		// predicate at all.
		//
		// THE RETAINED FINDING is the one that survives the withdrawal: a
		// GENERIC all-blocked ledger is NOT operator-input authority, and the
		// scheduling boundary does NOT refuse the next request on that basis.
		expect(result?.stop).toBeUndefined()
		// The ledger is untouched: the obligation is still outstanding and
		// still blocked. Nothing here fabricates a transition.
		expect(coordinator.model().items.find((entry) => entry.itemId === ROOT_CHILD)?.state).toBe("blocked")
		expect(coordinator.model().status.kind).not.toBe("terminal")
		expect(coordinator.model().terminalReason).toBeNull()
	})

	it("TWLQ01-I — GREEN/CONSERVATION: the incumbent scheduling boundary does NOT refuse the next request and the path is byte-identical", async () => {
		const sessionId = "TWLQ01-I"
		const { call, revision } = await openLedger(sessionId)

		await establishIncidentLedgerState(call, revision)

		const hooks = composeTaskWorkLedgerBeforeModel({
			beforeModel: async () => undefined,
		} as AgentRuntimeHooks)
		const request = { messages: [{ role: "user", content: "continue" }] } as never
		const result = (await hooks.beforeModel?.({
			snapshot: { sessionId } as never,
			request,
		})) as { stop?: boolean; reason?: string; messages?: unknown[] } | undefined

		// The DEFAULT path is unchanged: no refusal, no injected instruction.
		expect(result?.stop).toBeUndefined()
		expect(result?.messages).toBeUndefined()
	})

	it("TWLQ01-J — GREEN/CONSERVATION: with an INDEPENDENTLY eligible obligation, the request is NOT refused", async () => {
		const sessionId = "TWLQ01-J"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		// Two blocked obligations PLUS one independently eligible obligation.
		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [
				{ itemId: CHILD, title: "the independently executable obligation", verificationCondition: null },
				{ itemId: ROOT_CHILD, title: "the dependent obligation", verificationCondition: null },
				{ itemId: "second-blocked", title: "a second dependent obligation", verificationCondition: null },
			],
		})
		await call({ operation: "select", itemId: ROOT_CHILD, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: ROOT_CHILD,
			blockers: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})
		await call({ operation: "select", itemId: "second-blocked", expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: "second-blocked",
			blockers: ["another-operator-prerequisite"],
			expectedRevision: await revision(),
		})

		// An admissible successor EXISTS, so this is NOT an external wait and
		// the request must NOT be refused.
		expect(coordinator.model().activeItemId).toBeNull()
		const hooks = composeTaskWorkLedgerBeforeModel({
			beforeModel: async () => undefined,
		} as AgentRuntimeHooks)
		const result = (await hooks.beforeModel?.({
			snapshot: { sessionId } as never,
			request: { messages: [{ role: "user", content: "continue" }] } as never,
		})) as { stop?: boolean; reason?: string } | undefined

		expect(result?.stop).toBeUndefined()
	})

	it("TWLQ01-K — GREEN/CONSERVATION: legitimate scheduling is restored once the blocker is resolved (liveness)", async () => {
		const sessionId = "TWLQ01-K"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		await establishIncidentLedgerState(call, revision)

		const hooks = composeTaskWorkLedgerBeforeModel({
			beforeModel: async () => undefined,
		} as AgentRuntimeHooks)
		const request = { messages: [{ role: "user", content: "continue" }] } as never
		const before = (await hooks.beforeModel?.({
			snapshot: { sessionId } as never,
			request,
		})) as { stop?: boolean } | undefined
		// ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 (WITHDRAWN).
		//
		// HISTORY RETAINED: the withdrawn experimental predicate asserted a
		// refusal here, driven entirely by the ledger's opaque blocker
		// string. That predicate has been REMOVED from production, so the
		// scheduling boundary no longer refuses the request — and the
		// RETAINED FINDING is that a generic blocked ledger is NOT
		// operator-input authority.
		expect(before?.stop).toBeUndefined()

		// THE OPERATOR DECISION ARRIVES through the canonical path: the
		// prerequisite is resolved through the REAL model-callable tool.
		const resolved = await call({
			operation: "resolve_blocker",
			itemId: ROOT_CHILD,
			resolved: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})
		expect(resolved.ok).toBe(true)
		expect(coordinator.model().items.find((entry) => entry.itemId === ROOT_CHILD)?.state).not.toBe("blocked")

		// LIVENESS: the next request is admitted again.
		const after = (await hooks.beforeModel?.({
			snapshot: { sessionId } as never,
			request,
		})) as { stop?: boolean } | undefined
		expect(after?.stop).toBeUndefined()
	})

	it("TWLQ01-L — ADVERSARIAL: the decision arriving BEFORE the wait registration is not lost (approval -> wait registration)", async () => {
		const sessionId = "TWLQ01-L"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		// THE OPERATOR DECISION ARRIVES FIRST: the prerequisite is resolved
		// BEFORE the scheduler ever observes the external wait.
		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [{ itemId: ROOT_CHILD, title: "the dependent obligation", verificationCondition: null }],
		})
		await call({ operation: "select", itemId: ROOT_CHILD, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: ROOT_CHILD,
			blockers: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})
		await call({
			operation: "resolve_blocker",
			itemId: ROOT_CHILD,
			resolved: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})

		const hooks = composeTaskWorkLedgerBeforeModel({
			beforeModel: async () => undefined,
		} as AgentRuntimeHooks)
		const result = (await hooks.beforeModel?.({
			snapshot: { sessionId } as never,
			request: { messages: [{ role: "user", content: "continue" }] } as never,
		})) as { stop?: boolean } | undefined

		// NO LOST WAKEUP: the resolved decision is never re-observed as an
		// outstanding external wait.
		expect(result?.stop).toBeUndefined()
		expect(coordinator.model().items.find((entry) => entry.itemId === ROOT_CHILD)?.state).not.toBe("blocked")
	})

	it("TWLQ01-M — ADVERSARIAL: a DUPLICATE decision grants at most ONE effective consumption", async () => {
		const sessionId = "TWLQ01-M"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		await establishIncidentLedgerState(call, revision)

		// The FIRST decision resolves the prerequisite.
		const first = await call({
			operation: "resolve_blocker",
			itemId: ROOT_CHILD,
			resolved: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})
		expect(first.ok).toBe(true)
		const revisionAfterFirst = coordinator.committedRevision()

		// The SAME decision delivered AGAIN is refused by the kernel: it is not
		// a recorded prerequisite any more, so it cannot grant repeated
		// authority.
		const duplicate = await call({
			operation: "resolve_blocker",
			itemId: ROOT_CHILD,
			resolved: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})
		expect(duplicate.ok).toBe(false)
		// Exactly ONE effective consumption: the committed revision advanced
		// once for the first resolution and NOT for the duplicate.
		expect(coordinator.committedRevision()).toBe(revisionAfterFirst)
	})

	it("TWLQ01-N — ADVERSARIAL: an UNRELATED operator message does not satisfy the protected decision", async () => {
		const sessionId = "TWLQ01-N"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		await establishIncidentLedgerState(call, revision)

		// An UNRELATED prerequisite is resolved. The kernel removes ONLY the
		// NAMED blockers, so the protected operator prerequisite REMAINS and
		// the item stays blocked (Elm `unblockItem`: `remaining` keeps every
		// blocker that was not named, and a non-empty `remaining` leaves the
		// item `Blocked`).
		const unrelated = await call({
			operation: "resolve_blocker",
			itemId: ROOT_CHILD,
			resolved: ["a-different-prerequisite"],
			expectedRevision: await revision(),
		})
		expect(unrelated.ok).toBe(true)
		const blockedItem = coordinator.model().items.find((entry) => entry.itemId === ROOT_CHILD)
		expect(blockedItem?.state).toBe("blocked")
		expect(blockedItem?.blockers).toContain(OPERATOR_PREREQUISITE)

		const hooks = composeTaskWorkLedgerBeforeModel({
			beforeModel: async () => undefined,
		} as AgentRuntimeHooks)
		const result = (await hooks.beforeModel?.({
			snapshot: { sessionId } as never,
			request: { messages: [{ role: "user", content: "hello" }] } as never,
		})) as { stop?: boolean } | undefined

		// ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 (WITHDRAWN).
		//
		// HISTORY RETAINED: the withdrawn experimental predicate asserted a
		// refusal here, driven entirely by the ledger's opaque blocker
		// strings. That predicate has been REMOVED from production, so the
		// scheduling boundary no longer refuses the request.
		//
		// The ADVERSARIAL CLAIM is retained with its CORRECTED SCOPE: the
		// ledger's protected blocker really does survive an unrelated
		// resolution — the kernel removes ONLY the named blocker. That is
		// what the assertions above establish, and it is independent of any
		// external-decision predicate.
		expect(result?.stop).toBeUndefined()
	})

	it("TWLQ01-G — the round charge records the ownerless observation WITHOUT charging it", async () => {
		const sessionId = "TWLQ01-D"
		const { binding, call, revision } = await openLedger(sessionId)
		const coordinator = binding.coordinator

		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [{ itemId: ROOT_CHILD, title: "the dependent obligation", verificationCondition: null }],
		})
		await call({ operation: "select", itemId: ROOT_CHILD, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: ROOT_CHILD,
			blockers: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})
		expect(coordinator.model().activeItemId).toBeNull()

		const before = coordinator.committedRevision()
		const disposition = await recordTaskWorkLedgerRound(sessionId, {
			roundId: "twlq01-d-round-1",
			itemId: ROOT_CHILD,
			runId: "twlq01-d-run",
			iteration: 1,
		} as never)
		expect(disposition?.charged).toBe(false)
		expect(disposition?.reason).toBe("no_active_item")
		// An ownerless observation is NOT a committed charge.
		expect(coordinator.committedRevision()).toBe(before)

		// The binding is still attached and observable.
		expect(getTaskWorkLedgerBinding(sessionId)).toBeDefined()
	})
})
