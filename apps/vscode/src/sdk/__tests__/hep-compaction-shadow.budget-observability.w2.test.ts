/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2) — the EVALUATOR
 * BUDGET OBSERVABILITY witness.
 *
 * The defect it closes: the packaged qualification witness raised the
 * evaluator deadline to 20,000 ms per phase, while the PRODUCTION default
 * is 200 ms for the evaluate phase. Neither the receipt nor the Flight
 * Recorder record stated WHICH budget was in force, so a `SHADOW_TIMEOUT`
 * under the production default and a latency measured under the widened
 * witness budget were indistinguishable in the archive.
 *
 * The properties under test:
 *
 *   B1  A receipt produced under the PRODUCTION default reports the
 *       production default budget.
 *   B2  A receipt produced under a NARROWED budget reports that narrowed
 *       budget — the receipt reports the limit that was actually in
 *       force, never a hard-coded one.
 *   B3  The consolidated Flight Recorder record carries the effective
 *       budget alongside the latency it qualifies.
 *   B4  The export's projection carries the budget by name.
 */
import { DEFAULT_LIMITS, type ExecutionLimits, type TrustedPolicyHost } from "@cline/policy-host"
import { beforeEach, describe, expect, it } from "vitest"
import {
	getCompletionIncidentRecords,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "../../shared/completion-incident-flight-recorder"
import {
	type HepCompactionShadowReceipt,
	HepCompactionShadowRuntime,
	publishHepCompactionShadowReceiptToFlightRecorder,
} from "../hep-compaction-shadow"
import { collectEvidenceInventory } from "../incident-evidence-inventory"

/** The identities every receipt carries. */
const IDENTITIES = {
	policySourceSha256: "a".repeat(64),
	evaluatorClosureDigest: "b".repeat(64),
	contractDigest: "c".repeat(64),
	verificationDomain: "compaction_production",
	invariantContract: "mandatory_compaction_invariant",
} as const

/** A real observation, in the shape the production seam publishes. */
const observation = (overrides: Record<string, unknown> = {}) => ({
	sessionId: "session-B",
	iteration: 1,
	decisionId: "session-B#1#4",
	decisionOrdinal: 4,
	effectiveMode: "auto" as const,
	requestInputTokens: 870,
	requestTriggerTokens: 900,
	maxInputTokens: 1000,
	underestimateFactor: 1,
	shouldCompact: false,
	compactionInitiated: false,
	...overrides,
})

/** A host double that observes immediately. */
const createHost = () =>
	({
		observe: async (options: { invocation: unknown }) => ({
			disposition: "CANDIDATE_OBSERVED",
			decision: "NO_COMPACT",
			applied: false,
			candidate: "NO_COMPACT",
			invocation: options.invocation,
			elapsedMs: 1,
			evaluatorMs: 1,
		}),
		dispose: async () => {},
	}) as unknown as TrustedPolicyHost

/** Run ONE observation and return the receipts it produced. */
const observeOnce = async (budget?: { maxCompileMs: number; maxEvaluateMs: number }) => {
	const receipts: HepCompactionShadowReceipt[] = []
	// The execution limits are the FULL production limit set, with only the
	// two deadline fields narrowed. A partial limit object is not a limit
	// set, and the host requires every field.
	const executionLimits: ExecutionLimits | undefined = budget === undefined ? undefined : { ...DEFAULT_LIMITS, ...budget }
	const runtime = new HepCompactionShadowRuntime({
		host: createHost(),
		policySource: "// packaged policy",
		identities: IDENTITIES,
		taskIdProvider: () => "task-B",
		epochProvider: () => 7,
		...(executionLimits === undefined ? {} : { executionLimits }),
		publisher: (receipt) => {
			receipts.push(receipt)
			publishHepCompactionShadowReceiptToFlightRecorder(receipt)
		},
	})
	runtime.observeCompactionDecision(observation() as never)
	await new Promise((resolve) => setTimeout(resolve, 10))
	return receipts
}

describe("HEP compaction shadow — evaluator budget observability (W2)", () => {
	beforeEach(() => {
		resetCompletionIncidentRecorderForTests()
		setCompletionIncidentFlightRecorderEnabled(true)
	})

	it("B1 — a receipt under the PRODUCTION default reports the production default budget", async () => {
		const receipts = await observeOnce()
		expect(receipts.length).toBe(1)
		// The host's production default: 2000 ms to compile, 200 ms to
		// evaluate. These are the deadlines a live dogfood actually runs
		// under, and they are what the archive must show.
		expect(receipts[0].budget.maxCompileMs).toBe(2000)
		expect(receipts[0].budget.maxEvaluateMs).toBe(200)
	})

	it("B2 — a receipt under a NARROWED budget reports THAT budget", async () => {
		const receipts = await observeOnce({ maxCompileMs: 20_000, maxEvaluateMs: 20_000 })
		expect(receipts.length).toBe(1)
		// The receipt reports the limit that was actually in force, so a
		// measurement taken under the widened packaged witness budget is
		// distinguishable from one taken under the production default.
		expect(receipts[0].budget.maxCompileMs).toBe(20_000)
		expect(receipts[0].budget.maxEvaluateMs).toBe(20_000)
	})

	it("B3 — the Flight Recorder record carries the effective budget with the latency", async () => {
		await observeOnce()
		const records = getCompletionIncidentRecords().filter((r) => r.stage === "compaction_shadow")
		expect(records.length).toBe(1)
		const detail = records[0].detail as Record<string, unknown>
		expect(detail.budgetCompileMs).toBe(2000)
		expect(detail.budgetEvaluateMs).toBe(200)
		expect(detail.evaluatorMs).toBe(1)
	})

	it("B4 — the export projects the budget by name", async () => {
		await observeOnce()
		const inventory = collectEvidenceInventory({ taskId: "task-B", sessionId: "session-B", epoch: 7 })
		const entry = inventory.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		const records = (entry?.records ?? []) as Record<string, unknown>[]
		expect(records.length).toBe(1)
		expect(records[0].budgetCompileMs).toBe(2000)
		expect(records[0].budgetEvaluateMs).toBe(200)
	})
})
