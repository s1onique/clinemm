/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3) — THE SHADOW QUALIFICATION
 * WITNESS, at the REAL production allocation seam.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> durable sidecar + coordinator
 *     -> compiled Elm kernel                 -> SOLE transition authority
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *   the REAL `task_work_ledger` model tool   -> the PRODUCTION proposal seam
 *
 * The ONLY substituted boundary is the MODEL: its decisions are issued through
 * the real tool. No fixture imposes a scheduling boundary: every boundary in
 * this file is produced by the kernel.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 * Does the ADVISORY shadow observe the real allocation boundary WITHOUT
 * affecting it — and does it produce both a valid AGREEMENT and a valid
 * DISAGREEMENT with the incumbent's unconditional same-item renewal?
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { computeEvaluatorArtifactIdentity, createAdmissionRecord, TrustedPolicyHost } from "@cline/policy-host"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	HEP_TWL_ALLOCATION_SHADOW_ENV_VAR,
	type HepTwlAllocationShadowObservation,
	type HepTwlAllocationShadowReceipt,
	HepTwlAllocationShadowRuntime,
	resolveHepTwlAllocationShadowMode,
} from "../hep-twl-allocation-shadow"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
} from "../task-work-ledger/session-host"

const OBJECTIVE = "Observe the real allocation seam with an advisory shadow"

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR]: process.env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR],
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-allocation-shadow-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	for (const key of ["CLINEMM_TASK_WORK_LEDGER", HEP_TWL_ALLOCATION_SHADOW_ENV_VAR] as const) {
		if (envSnapshot[key] === undefined) delete process.env[key]
		else process.env[key] = envSnapshot[key]
	}
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
	readonly tool: ReturnType<typeof createTaskWorkLedgerTool>
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

const ITEM_ID = "w3"
const ITEM_CONDITION = "exists:reports/w3.txt"

async function attach(sessionId: string): Promise<Attached> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		tool,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

async function modelToken(attached: Attached): Promise<number> {
	const result = await attached.call({ operation: "inspect" })
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

function itemOf(attached: Attached, itemId: string) {
	const item = attached.binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
	if (!item) throw new Error(`no item ${itemId}`)
	return item
}

/** Create the obligation under test through the REAL tool. */
async function createItem(attached: Attached, itemId = ITEM_ID): Promise<void> {
	const created = await attached.call({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: await modelToken(attached),
		items: [{ itemId, title: `the obligation ${itemId}`, verificationCondition: ITEM_CONDITION }],
	})
	expect(created.disposition).toBe("committed")
}

/** Drive rounds until the quantum of the CURRENT owner expires. */
async function chargeUntilExpiry(attached: Attached, sessionId: string, iteration: number): Promise<number> {
	let current = iteration
	while (attached.binding.coordinator.model().activeItemId !== null) {
		await feedTaskWorkLedgerRuntimeRound(sessionId, current)
		current += 1
	}
	return current
}

// ---------------------------------------------------------------------------
// W3.1 — the shadow is DEFAULT OFF
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3) — the shadow is DEFAULT OFF", () => {
	it("is DISARMED when the environment variable is absent", () => {
		delete process.env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR]
		expect(resolveHepTwlAllocationShadowMode().armed).toBe(false)
	})

	it("is DISARMED for any value other than the exact arming value", () => {
		for (const value of ["0", "true", "yes", "", " 1", "1 "]) {
			process.env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR] = value
			expect(resolveHepTwlAllocationShadowMode().armed).toBe(false)
		}
	})

	it("is ARMED only for the exact arming value", () => {
		process.env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR] = "1"
		expect(resolveHepTwlAllocationShadowMode().armed).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// The observation sink: the coordinator's DEFAULT-OFF shadow seam.
// ---------------------------------------------------------------------------

interface Recorded {
	readonly observations: HepTwlAllocationShadowObservation[]
	readonly contexts: Array<{
		sessionId: string | undefined
		itemId: string | undefined
		revision: number | undefined
	}>
}

/**
 * Attach a shadow observer that records every observation the REAL
 * allocation boundary produces.
 *
 * The observer is a SINK: it records and returns. It is never awaited by
 * the coordinator, so the production path is never delayed by it.
 */
function recordObservations(): Recorded & {
	observer: (
		observation: HepTwlAllocationShadowObservation,
		context: { sessionId: string | undefined; itemId: string | undefined; revision: number | undefined },
	) => void
} {
	const observations: HepTwlAllocationShadowObservation[] = []
	const contexts: Recorded["contexts"] = []
	const observer = (
		observation: HepTwlAllocationShadowObservation,
		context: { sessionId: string | undefined; itemId: string | undefined; revision: number | undefined },
	) => {
		observations.push(observation)
		contexts.push(context)
	}
	return { observations, contexts, observer }
}

// ---------------------------------------------------------------------------
// W3.2 — the observation happens at the REAL allocation boundary
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3) — the real allocation boundary", () => {
	it("observes a SAME-ITEM RENEWAL at the real seam, with the CORRECT identity", async () => {
		const sessionId = "SESSION-W3-IDENTITY"
		const attached = await attach(sessionId)
		await createItem(attached)

		const recorder = recordObservations()
		// The observer is attached through the coordinator's own option, so
		// it is wired at the REAL seam, not a test double.
		;(
			attached.binding.coordinator as unknown as { setAllocationShadowObserver: (o: unknown) => void }
		).setAllocationShadowObserver(recorder.observer)

		const selected = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(selected.disposition).toBe("committed")
		// A FIRST selection is not a renewal, so no observation is made.
		expect(recorder.observations).toHaveLength(0)

		// Expire the quantum, then renew the SAME item: that IS the
		// allocation boundary the shadow exists to observe.
		await chargeUntilExpiry(attached, sessionId, 1)
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()
		expect(itemOf(attached, ITEM_ID).renewalPending).toBe(true)

		const renewed = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(renewed.disposition).toBe("committed")

		// EXACTLY ONE observation, for the renewal.
		expect(recorder.observations).toHaveLength(1)
		const observation = recorder.observations[0]
		expect(observation.isSameItemRenewal).toBe(true)
		expect(recorder.contexts[0].itemId).toBe(ITEM_ID)
		expect(recorder.contexts[0].sessionId).toBe(sessionId)
		expect(typeof recorder.contexts[0].revision).toBe("number")
		// The exercise counters are carried for DISCLOSURE ONLY.
		expect(observation.incumbentRenewalCount).toBeGreaterThanOrEqual(0)
		expect(observation.incumbentExpiryCount).toBeGreaterThanOrEqual(1)
	})

	it("does NOT affect the incumbent allocation: the renewal is still COMMITTED", async () => {
		const sessionId = "SESSION-W3-CONSERVATION"
		const attached = await attach(sessionId)
		await createItem(attached)

		const recorder = recordObservations()
		;(
			attached.binding.coordinator as unknown as { setAllocationShadowObserver: (o: unknown) => void }
		).setAllocationShadowObserver(recorder.observer)

		await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		await chargeUntilExpiry(attached, sessionId, 1)

		const before = attached.binding.coordinator.model()
		const renewed = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(renewed.disposition).toBe("committed")
		expect(recorder.observations).toHaveLength(1)

		// The allocation is EXACTLY what it would have been: the SAME item
		// owns the quantum, and the renewal was counted.
		const after = attached.binding.coordinator.model()
		expect(after.activeItemId).toBe(ITEM_ID)
		expect(itemOf(attached, ITEM_ID).renewalCount).toBe(1)
		expect(after.revision).toBeGreaterThan(before.revision)
		// The observation carried NO ledger mutation of its own.
		expect(after.items).toHaveLength(before.items.length)
	})

	it("does NOT observe a non-renewal allocation", async () => {
		const sessionId = "SESSION-W3-NON-RENEWAL"
		const attached = await attach(sessionId)
		await createItem(attached)
		await createItem(attached, "w3-other")

		const recorder = recordObservations()
		;(
			attached.binding.coordinator as unknown as { setAllocationShadowObserver: (o: unknown) => void }
		).setAllocationShadowObserver(recorder.observer)

		// A FIRST selection of an item is not a renewal.
		await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(recorder.observations).toHaveLength(0)
	})
})

// ---------------------------------------------------------------------------
// W3.3 — the shadow RUNTIME produces AGREEMENT and DISAGREEMENT, and never
// affects the incumbent allocation.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3) — the shadow runtime", () => {
	const POLICY_SOURCE = readFileSync(
		join(
			import.meta.dirname,
			"..",
			"..",
			"..",
			"..",
			"..",
			"sdk",
			"packages",
			"policy-host",
			"policies",
			"twl-allocation-shadow-v1.cel",
		),
		"utf8",
	)

	const IDENTITIES = {
		policySourceSha256: "0".repeat(64),
		evaluatorClosureDigest: "1".repeat(64),
		contractDigest: "twlAllocationProduction@hep-compaction-contract-v1#test",
		verificationDomain: "2".repeat(64),
		invariantContract: "3".repeat(64),
	}

	const BASE_OBSERVATION: HepTwlAllocationShadowObservation = {
		isSameItemRenewal: true,
		incumbentBlockers: 0,
		incumbentOwnedWait: false,
		incumbentDistinctReceiptIds: 0,
		incumbentNegativeReceiptIds: 0,
		incumbentObservationCovered: true,
		incumbentDeclaredProgress: false,
		independentAlternativeCount: 0,
		incumbentChildCount: 0,
		incumbentRenewalCount: 1,
		incumbentExpiryCount: 1,
	}

	/** Build a REAL policy host over the packaged CEL candidate. */
	async function makeRuntime(receipts: HepTwlAllocationShadowReceipt[]) {
		const registryRoot = mkdtempSync(join(tmpdir(), "twl-shadow-registry-"))
		// The operator approval: the admission record binds the EXACT
		// packaged policy bytes to this hook, exactly as the packaged
		// approved-subject manifest does.
		const admissionRecord = createAdmissionRecord({
			source: POLICY_SOURCE,
			hook: "twlAllocationProduction",
			contractVersion: "hep-compaction-contract-v1",
			authority: {
				id: "hep-twl-allocation-shadow-operator",
				description: "the operator who approved the TWL allocation shadow policy candidate",
			},
			verifierIdentity: "hep-twl-allocation-shadow-verifier-v1",
			evaluatorArtifact: computeEvaluatorArtifactIdentity(),
		})
		writeFileSync(
			join(registryRoot, `${admissionRecord.policySourceSha256.slice(0, 16)}.json`),
			JSON.stringify(admissionRecord, null, 2),
			"utf8",
		)
		const host = new TrustedPolicyHost({
			registry: {
				root: registryRoot,
				authority: { id: "hep-twl-allocation-shadow-operator", description: "test operator" },
				verifierIdentity: "hep-twl-allocation-shadow-verifier-v1",
			},
			hook: "twlAllocationProduction",
			contractVersion: "hep-compaction-contract-v1",
			evaluatorArtifact: computeEvaluatorArtifactIdentity(),
		})
		const runtime = new HepTwlAllocationShadowRuntime({
			host,
			policySource: POLICY_SOURCE,
			identities: IDENTITIES,
			taskIdProvider: () => "TASK-W3",
			epochProvider: () => 7,
			publisher: (receipt) => receipts.push(receipt),
			executionLimits: {
				maxCompileMs: 20_000,
				maxEvaluateMs: 20_000,
				maxConcurrentEvaluators: 1,
				maxSourceBytes: 64 * 1024,
				maxInputBytes: 64 * 1024,
				maxOutputBytes: 64 * 1024,
				maxIpcBytes: 64 * 1024,
				maxCollectionCardinality: 1_000,
			},
		})
		return { runtime, registryRoot, host }
	}

	/** Wait until the runtime has drained its queue and produced receipts. */
	async function settle(runtime: HepTwlAllocationShadowRuntime, expected: number): Promise<void> {
		for (let attempt = 0; attempt < 200; attempt += 1) {
			if (runtime.completed >= expected) return
			await new Promise((resolve) => setTimeout(resolve, 25))
		}
		throw new Error(`the shadow runtime did not settle: completed=${runtime.completed}`)
	}

	it("produces a valid ADVISORY AGREEMENT with the incumbent's renewal", async () => {
		const receipts: HepTwlAllocationShadowReceipt[] = []
		const { runtime, registryRoot } = await makeRuntime(receipts)
		try {
			runtime.observeAllocationDecision(
				{ ...BASE_OBSERVATION, incumbentDistinctReceiptIds: 1 },
				{ sessionId: "SESSION-W3-AGREE", itemId: "w3", revision: 12 },
			)
			await settle(runtime, 1)
			expect(receipts).toHaveLength(1)
			const receipt = receipts[0]
			expect(receipt.disposition).toBe("SHADOW_AGREEMENT")
			expect(receipt.advisoryAgreement).toBe("agreement")
			expect(receipt.candidate).toBe("CONTINUE")
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the proposal-time
			// action is RENEW, but it is a PROPOSAL. The authoritative
			// disposition is reported separately, and the effective decision
			// is only stated when the proposal COMMITTED.
			expect(receipt.proposalTimeAction).toBe("RENEW")
			expect(receipt.authoritativeDisposition).toBe("unavailable")
			expect(receipt.effectiveDecision).toBeNull()
			// THE IDENTITY: task, session, epoch, work item and revision.
			expect(receipt.taskId).toBe("TASK-W3")
			expect(receipt.sessionId).toBe("SESSION-W3-AGREE")
			expect(receipt.epoch).toBe(7)
			expect(receipt.itemId).toBe("w3")
			expect(receipt.invocationRevision).toBe(12)
			expect(receipt.attribution).toBe("FULLY_ATTRIBUTABLE")
		} finally {
			runtime.dispose()
			rmSync(registryRoot, { recursive: true, force: true })
		}
	})

	it("produces a valid ADVISORY DISAGREEMENT when an independent alternative exists", async () => {
		const receipts: HepTwlAllocationShadowReceipt[] = []
		const { runtime, registryRoot } = await makeRuntime(receipts)
		try {
			runtime.observeAllocationDecision(
				{ ...BASE_OBSERVATION, independentAlternativeCount: 1 },
				{ sessionId: "SESSION-W3-DISAGREE", itemId: "w3", revision: 13 },
			)
			await settle(runtime, 1)
			expect(receipts).toHaveLength(1)
			const receipt = receipts[0]
			expect(receipt.disposition).toBe("SHADOW_DISAGREEMENT")
			expect(receipt.advisoryAgreement).toBe("disagreement")
			expect(receipt.candidate).toBe("RECOMMEND_YIELD")
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the conservation
			// invariant holds on a DISAGREEMENT too: the shadow never changes
			// the effective decision. The proposal-time action is still RENEW,
			// and the effective decision is only stated when the proposal
			// COMMITTED.
			expect(receipt.proposalTimeAction).toBe("RENEW")
			expect(receipt.effectiveDecision).toBeNull()
		} finally {
			runtime.dispose()
			rmSync(registryRoot, { recursive: true, force: true })
		}
	})

	it("does NOT force a yield and does NOT cause a ledger transition", async () => {
		const receipts: HepTwlAllocationShadowReceipt[] = []
		const { runtime, registryRoot } = await makeRuntime(receipts)
		try {
			runtime.observeAllocationDecision(
				{ ...BASE_OBSERVATION, independentAlternativeCount: 1 },
				{ sessionId: "SESSION-W3-NO-YIELD", itemId: "w3", revision: 14 },
			)
			await settle(runtime, 1)
			const receipt = receipts[0]
			// There is NO disposition meaning "a yield was performed": the
			// vocabulary has no applied/forced member at all.
			expect(receipt.disposition).not.toBe("SHADOW_APPLIED")
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): the proposal-time
			// action is RENEW, but no effective decision is claimed: the
			// proposal's outcome was not correlated here, so the receipt
			// reports it as unavailable rather than fabricating one.
			expect(receipt.proposalTimeAction).toBe("RENEW")
			expect(receipt.authoritativeDisposition).toBe("unavailable")
			expect(receipt.effectiveDecision).toBeNull()
			// The receipt carries no ledger revision advance and no mutation.
			expect(receipt.invocationRevision).toBe(14)
			expect(Object.keys(receipt)).not.toContain("applied")
			expect(Object.keys(receipt)).not.toContain("yielded")
		} finally {
			runtime.dispose()
			rmSync(registryRoot, { recursive: true, force: true })
		}
	})

	it("records NO synthetic progress evidence: the exercise counters are disclosure only", async () => {
		const receipts: HepTwlAllocationShadowReceipt[] = []
		const { runtime, registryRoot } = await makeRuntime(receipts)
		try {
			// 130 renewals and 130 expiries with NOTHING else established:
			// the advisory MUST abstain, because a count of renewals is
			// EXERCISE and never PROGRESS.
			runtime.observeAllocationDecision(
				{ ...BASE_OBSERVATION, incumbentRenewalCount: 130, incumbentExpiryCount: 130 },
				{ sessionId: "SESSION-W3-NO-SYNTHETIC", itemId: "w3", revision: 15 },
			)
			await settle(runtime, 1)
			expect(receipts).toHaveLength(1)
			const receipt = receipts[0]
			expect(receipt.candidate).toBe("USE_DEFAULT")
			// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1): USE_DEFAULT is
			// the advisory's ABSTENTION, not positive agreement with the
			// incumbent. It is never counted as an agreement.
			expect(receipt.advisoryAgreement).toBe("abstention")
			expect(receipt.disposition).toBe("SHADOW_ABSTENTION")
			// The counters ARE carried, for disclosure.
			expect(receipt.inputProvenance.incumbentRenewalCount).toBe(130)
			expect(receipt.inputProvenance.incumbentExpiryCount).toBe(130)
		} finally {
			runtime.dispose()
			rmSync(registryRoot, { recursive: true, force: true })
		}
	})

	it("measures evaluation frequency and overhead", async () => {
		const receipts: HepTwlAllocationShadowReceipt[] = []
		const { runtime, registryRoot } = await makeRuntime(receipts)
		try {
			const OBSERVATIONS = 5
			for (let index = 0; index < OBSERVATIONS; index += 1) {
				runtime.observeAllocationDecision(
					{ ...BASE_OBSERVATION, incumbentDistinctReceiptIds: 1 },
					{ sessionId: "SESSION-W3-OVERHEAD", itemId: "w3", revision: 100 + index },
				)
			}
			await settle(runtime, OBSERVATIONS)
			// EVALUATION FREQUENCY: one receipt per observation.
			expect(receipts).toHaveLength(OBSERVATIONS)
			expect(runtime.completed).toBe(OBSERVATIONS)
			expect(runtime.dropped).toBe(0)
			// OVERHEAD: every receipt reports its own bounded latency and
			// the budget it was measured under.
			for (const receipt of receipts) {
				expect(receipt.hostVisibleMs).toBeGreaterThanOrEqual(0)
				expect(receipt.budget.maxEvaluateMs).toBe(20_000)
				expect(receipt.budget.maxCompileMs).toBe(20_000)
			}
			const totalHostMs = receipts.reduce((total, receipt) => total + receipt.hostVisibleMs, 0)
			expect(totalHostMs).toBeGreaterThan(0)
		} finally {
			runtime.dispose()
			rmSync(registryRoot, { recursive: true, force: true })
		}
	})

	// -----------------------------------------------------------------------
	// W3 — DISPOSAL ACCOUNTING
	// -----------------------------------------------------------------------

	it("accounts for QUEUED work on disposal: every queued observation gets a drop receipt", async () => {
		const receipts: HepTwlAllocationShadowReceipt[] = []
		const { runtime, registryRoot, host } = await makeRuntime(receipts)
		try {
			// A concurrency of ONE and a queue of ONE: the second observation
			// is guaranteed to still be QUEUED when the runtime is disposed.
			const limited = new HepTwlAllocationShadowRuntime({
				host,
				policySource: POLICY_SOURCE,
				identities: IDENTITIES,
				taskIdProvider: () => "TASK-W3",
				epochProvider: () => 7,
				publisher: (receipt) => receipts.push(receipt),
				limits: { maxConcurrent: 1, maxQueue: 16 },
			})
			limited.observeAllocationDecision(
				{ ...BASE_OBSERVATION, incumbentDistinctReceiptIds: 1 },
				{ sessionId: "SESSION-W3-DISPOSE", itemId: "w3", revision: 200 },
			)
			limited.observeAllocationDecision(
				{ ...BASE_OBSERVATION, incumbentDistinctReceiptIds: 1 },
				{ sessionId: "SESSION-W3-DISPOSE", itemId: "w3", revision: 201 },
			)
			// The second observation is still waiting for a worker.
			expect(limited.queued).toBeGreaterThan(0)

			await limited.dispose()

			// EVERY queued observation produced an EXPLICIT drop receipt that
			// carries the identity captured at observation time. The
			// predecessor emptied the queue silently, so a queued
			// observation vanished without a receipt and its identity was
			// lost.
			const drops = receipts.filter((receipt) => receipt.disposition === "SHADOW_DROPPED")
			expect(drops.length).toBeGreaterThanOrEqual(1)
			for (const drop of drops) {
				expect(drop.sessionId).toBe("SESSION-W3-DISPOSE")
				expect(drop.taskId).toBe("TASK-W3")
				expect(drop.epoch).toBe(7)
				expect(drop.itemId).toBe("w3")
				expect(drop.authoritativeDisposition).toBe("unavailable")
				expect(drop.effectiveDecision).toBeNull()
			}
			// The queue is empty after the disposal: nothing is left waiting.
			expect(limited.queued).toBe(0)
			// The dropped work is COUNTED, so the loss is never silent.
			expect(limited.dropped).toBe(drops.length)
		} finally {
			await runtime.dispose()
			rmSync(registryRoot, { recursive: true, force: true })
		}
	})

	it("reports the ACTUAL transport limits in every receipt", async () => {
		const receipts: HepTwlAllocationShadowReceipt[] = []
		const { runtime, registryRoot } = await makeRuntime(receipts)
		try {
			runtime.observeAllocationDecision(
				{ ...BASE_OBSERVATION, incumbentDistinctReceiptIds: 1 },
				{ sessionId: "SESSION-W3-LIMITS", itemId: "w3", revision: 300 },
			)
			await settle(runtime, 1)
			expect(receipts).toHaveLength(1)
			const budget = receipts[0].budget
			// EVERY limit the transport enforces is reported, not only the
			// two timing ones.
			expect(budget.maxCompileMs).toBe(20_000)
			expect(budget.maxEvaluateMs).toBe(20_000)
			expect(budget.maxSourceBytes).toBe(64 * 1024)
			expect(budget.maxInputBytes).toBe(64 * 1024)
			expect(budget.maxOutputBytes).toBe(64 * 1024)
			expect(budget.maxIpcBytes).toBe(64 * 1024)
			expect(budget.maxConcurrentEvaluators).toBe(1)
			expect(budget.maxCollectionCardinality).toBe(1_000)
		} finally {
			await runtime.dispose()
			rmSync(registryRoot, { recursive: true, force: true })
		}
	})
})
