/**
 * ACT-CLINEMM-FACTORY-ECONOMICS-01 W3 — synthetic witnesses for the economic analyzer.
 *
 * These fixtures verify ACCOUNTING, MISSING-DATA behaviour, CORRELATION and CONSERVATION.
 * They are synthetic and labelled as such; the historical witness is produced by running
 * the CLI against the real captured corpus (see
 * .factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-01/).
 */
import { describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import {
	ATTEMPT_ACTIVITIES,
	analyzeFactoryEconomics,
	classifyToolNames,
	correlateAttempts,
} from "./factory-economics"

interface UsageFixture {
	sessionId: string
	modelRequestId: string
	observedAt: string
	iteration: number
	inputTokens?: number | null
	outputTokens?: number | null
	cacheReadTokens?: number | null
	reasoningTokens?: number
	cost?: number | null
	observedAttemptCount?: number
	/** CORRECTION-01: optional authoritative message identity. */
	assistantMessageId?: string
	/** CORRECTION-01: when true the record carries NO `clineUsage` block at all. */
	withoutClineUsage?: boolean
}

function usageRecord(fixture: UsageFixture): string {
	const withoutUsage = fixture.withoutClineUsage === true
	return JSON.stringify({
		schemaVersion: 1,
		observedAt: fixture.observedAt,
		providerId: "synthetic",
		modelId: "synthetic-model",
		sessionId: fixture.sessionId,
		modelRequestId: fixture.modelRequestId,
		iteration: fixture.iteration,
		rawProviderUsage: [],
		rawUsageScope: "served-attempt",
		...(fixture.assistantMessageId === undefined ? {} : { assistantMessageId: fixture.assistantMessageId }),
		sdkUsage: { inputTokens: fixture.inputTokens ?? 0, outputTokens: fixture.outputTokens ?? 0 },
		clineUsage: withoutUsage
			? null
			: {
					inputTokens: fixture.inputTokens,
					outputTokens: fixture.outputTokens,
					cacheReadTokens: fixture.cacheReadTokens ?? 0,
					cacheWriteTokens: 0,
					reasoningTokenCount: fixture.reasoningTokens ?? 0,
					totalCost: fixture.cost,
				},
		usageScope: "physical-attempt",
		observedAttemptCount: fixture.observedAttemptCount ?? 1,
	})
}

function assistantMessage(input: number, output: number, cost: number, tools: string[], ts: number): string {
	return JSON.stringify({
		id: `msg-${ts}`,
		role: "assistant",
		ts,
		metrics: { inputTokens: input, outputTokens: output, cacheReadTokens: 0, cacheWriteTokens: 0, cost },
		content: [
			{ type: "text", text: "synthetic" },
			...tools.map((name, i) => ({ type: "tool_use", id: `tu-${ts}-${i}`, name, input: {} })),
		],
	})
}

interface SessionFixture {
	sessionId: string
	records: UsageFixture[]
	messages?: string[]
	ledger?: Record<string, unknown>
	meta?: Record<string, unknown>
}

async function makeCorpus(sessions: SessionFixture[]): Promise<string> {
	const root = await mkdtemp(path.join(tmpdir(), "factory-economics-"))
	await mkdir(path.join(root, "usage-observability"), { recursive: true })
	await mkdir(path.join(root, "sessions"), { recursive: true })
	await mkdir(path.join(root, "provider-request-captures"), { recursive: true })
	let n = 0
	for (const session of sessions) {
		for (const record of session.records) {
			n += 1
			const name = `uo_synthetic_${session.sessionId}_model_request_x${n}_${n}.usage-observability.json`
			await writeFile(path.join(root, "usage-observability", name), usageRecord(record))
		}
		const sessionDir = path.join(root, "sessions", session.sessionId)
		await mkdir(sessionDir, { recursive: true })
		await writeFile(
			path.join(sessionDir, `${session.sessionId}.messages.json`),
			JSON.stringify({
				version: 1,
				sessionId: session.sessionId,
				messages: (session.messages ?? []).map((m) => JSON.parse(m)),
				system_prompt: "",
			}),
		)
		await writeFile(
			path.join(sessionDir, `${session.sessionId}.json`),
			JSON.stringify({ sessionId: session.sessionId, status: "completed", ...(session.meta ?? {}) }),
		)
		if (session.ledger) {
			await writeFile(
				path.join(root, "sessions", `${session.sessionId}.work-ledger.json`),
				JSON.stringify(session.ledger),
			)
		}
	}
	return root
}

describe("synthetic accounting witnesses", () => {
	test("cost partition is exclusive, exhaustive and conserved", async () => {
		const root = await makeCorpus([
			{
				sessionId: "s-accounting",
				records: [
					{
						sessionId: "s-accounting",
						modelRequestId: "req-1",
						observedAt: "2026-01-01T00:00:00.000Z",
						iteration: 1,
						inputTokens: 1000,
						outputTokens: 100,
						cacheReadTokens: 400,
						cost: 0.01,
					},
					{
						sessionId: "s-accounting",
						modelRequestId: "req-2",
						observedAt: "2026-01-01T00:00:10.000Z",
						iteration: 2,
						inputTokens: 2000,
						outputTokens: 200,
						cost: 0.02,
					},
					{
						sessionId: "s-accounting",
						modelRequestId: "req-3",
						observedAt: "2026-01-01T00:00:20.000Z",
						iteration: 3,
						inputTokens: 3000,
						outputTokens: 300,
						cost: 0.03,
					},
				],
				messages: [
					assistantMessage(1000, 100, 0.01, ["read_files"], 1),
					assistantMessage(2000, 200, 0.02, ["editor"], 2),
					assistantMessage(3000, 300, 0.03, ["run_commands"], 3),
				],
				ledger: { quantum: { roundsUsed: 3, roundLimit: 8 }, allocationTracking: true, items: [] },
			},
		])
		try {
			const report = await analyzeFactoryEconomics({ clineDataDir: root, limit: 12 })
			expect(report.sessions).toHaveLength(1)
			const session = report.sessions[0]
			expect(session.attempts.physical).toBe(3)
			expect(session.attempts.logical).toBe(3)
			expect(session.cost.estimatedUsd).toBeCloseTo(0.06, 8)
			expect(report.crossCheck.conserved).toBe(true)
			expect(report.crossCheck.sessionCostSumUsd).toBeCloseTo(report.crossCheck.activityCostSumUsd, 8)
			const partitionSum = ATTEMPT_ACTIVITIES.reduce((sum, a) => sum + report.activityTotals[a].costUsd, 0)
			expect(partitionSum).toBeCloseTo(0.06, 8)
			expect(report.activityTotals.discovery.costUsd).toBeCloseTo(0.01, 8)
			expect(report.activityTotals.implementation.costUsd).toBeCloseTo(0.02, 8)
			expect(report.activityTotals.COMMAND_EXECUTION_PROXY.costUsd).toBeCloseTo(0.03, 8)
			// cacheRead is a priced subset of prompt tokens, never additive
			expect(session.tokens.inputTokens).toBe(6000)
			expect(session.tokens.cacheReadTokens).toBe(400)
			expect(session.tokens.billableInputExclCache).toBe(5600)
			expect(session.tokens.billableTotal).toBe(5600 + 600)
			expect(report.crossCheck.cacheReadIsSubsetOfInput).toBe(true)
			// cost is an estimate; no actual invoiced value is claimed
			expect(session.cost.actualUsd).toBeNull()
			expect(report.totals.actualCostAvailable).toBe(false)
			// charged rounds come from the work ledger, and the counter is CURRENT-quantum only
			expect(session.twl.currentQuantumRoundsUsed).toBe(3)
			expect(session.twl.cumulativeChargedRounds).toBeNull()
			expect(session.cost.costPerCurrentQuantumRound).toBeCloseTo(0.02, 8)
			expect(report.totals.cumulativeChargedRounds).toBeNull()
			expect(report.totals.currentQuantumRoundsUsedSum).toBe(3)
			expect(report.crossCheck.attemptsConserved).toBe(true)
			expect(report.correlationTotals.conserved).toBe(true)
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})

	test("retries are charged to recovery and are never double charged", async () => {
		const root = await makeCorpus([
			{
				sessionId: "s-retry",
				records: [
					{
						sessionId: "s-retry",
						modelRequestId: "req-A",
						observedAt: "2026-01-01T00:00:00.000Z",
						iteration: 1,
						inputTokens: 100,
						outputTokens: 10,
						cost: 0.001,
						observedAttemptCount: 1,
					},
					{
						sessionId: "s-retry",
						modelRequestId: "req-A",
						observedAt: "2026-01-01T00:00:05.000Z",
						iteration: 1,
						inputTokens: 100,
						outputTokens: 10,
						cost: 0.002,
						observedAttemptCount: 1,
					},
					{
						sessionId: "s-retry",
						modelRequestId: "req-B",
						observedAt: "2026-01-01T00:00:09.000Z",
						iteration: 2,
						inputTokens: 100,
						outputTokens: 10,
						cost: 0.004,
						observedAttemptCount: 1,
					},
				],
				messages: [
					assistantMessage(100, 10, 0.001, ["read_files"], 1),
					assistantMessage(100, 10, 0.004, ["editor"], 3),
				],
			},
		])
		try {
			const report = await analyzeFactoryEconomics({ clineDataDir: root, limit: 12 })
			const session = report.sessions[0]
			expect(session.attempts.physical).toBe(3)
			expect(session.attempts.logical).toBe(2)
			expect(session.attempts.maxAttemptsPerLogicalRequest).toBe(2)
			expect(session.attempts.retryAttempts).toBe(1)
			// retry overlay is exactly the second attempt of req-A
			expect(session.retryCostUsd).toBeCloseTo(0.002, 8)
			expect(report.activityTotals.recovery.costUsd).toBeCloseTo(0.002, 8)
			// total is still conserved: retry cost is inside the partition, not on top
			expect(report.crossCheck.conserved).toBe(true)
			expect(report.totals.costEstimatedUsd).toBeCloseTo(0.007, 8)
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})

	test("missing messages and missing work ledger degrade explicitly, never silently", async () => {
		const root = await makeCorpus([
			{
				sessionId: "s-missing",
				records: [
					{
						sessionId: "s-missing",
						modelRequestId: "req-orphan",
						observedAt: "2026-01-01T00:00:00.000Z",
						iteration: 1,
						inputTokens: 50,
						outputTokens: 5,
						cost: 0.0005,
					},
				],
				// no messages, no ledger
			},
		])
		try {
			const report = await analyzeFactoryEconomics({ clineDataDir: root, limit: 12 })
			const session = report.sessions[0]
			// the attempt is still charged; it is classified unknown rather than dropped
			expect(session.attempts.physical).toBe(1)
			expect(session.correlation.counts.UNMATCHED).toBe(1)
			expect(session.correlation.counts.HEURISTIC_AMBIGUOUS).toBe(0)
			expect(session.correlation.conserved).toBe(true)
			expect(session.correlationOutcomes.counts.unmatched).toBe(1)
			expect(session.activity.unknown.attempts).toBe(1)
			expect(session.activity.unknown.costUsd).toBeCloseTo(0.0005, 8)
			// unavailable quantities are declared with a reason
			expect(session.twl.currentQuantumRoundsUsed).toBeNull()
			expect(session.twl.cumulativeChargedRounds).toBeNull()
			expect(session.twl.renewalsObservable).toBe(false)
			expect(session.cost.costPerCurrentQuantumRound).toBeNull()
			expect(session.unavailable.map((u) => u.metric)).toContain("twl.cumulativeChargedRounds")
			expect(session.unavailable.map((u) => u.metric)).toContain("cost.actualUsd")
			expect(report.crossCheck.conserved).toBe(true)
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})

	test("a malformed usage record is rejected, not synthesised from its filename", async () => {
		const root = await makeCorpus([])
		try {
			await writeFile(
				path.join(root, "usage-observability", "uo_bad_2026.usage-observability.json"),
				JSON.stringify({ observedAt: "2026-01-01T00:00:00.000Z", clineUsage: { totalCost: 9.99 } }),
			)
			const report = await analyzeFactoryEconomics({ clineDataDir: root, limit: 12 })
			expect(report.inputs.usageRecordFilesSeen).toBe(1)
			expect(report.inputs.usageRecordsParsed).toBe(0)
			expect(report.inputs.usageRecordsRejected).toBe(1)
			expect(report.inputs.reconciliation.reconciles).toBe(true)
			expect(report.sessions).toHaveLength(0)
			// no usage block was ever parsed, so no cost was observed: unavailable, not zero
			expect(report.totals.costEstimatedUsd).toBeNull()
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})

	test("tool classification is deterministic and ties stay explicit", () => {
		expect(classifyToolNames([])).toBe("unknown")
		expect(classifyToolNames(["read_files", "search_codebase"])).toBe("discovery")
		expect(classifyToolNames(["editor"])).toBe("implementation")
		expect(classifyToolNames(["task_work_ledger"])).toBe("governance")
		expect(classifyToolNames(["submit_and_exit"])).toBe("delivery")
		expect(classifyToolNames(["read_files", "editor"])).toBe("mixed")
		expect(classifyToolNames(["not_a_real_tool"])).toBe("unknown")
		// CORRECTION-01 (W0.3): a recorded command call is a PROXY for execution, not verification
		expect(classifyToolNames(["run_commands"])).toBe("COMMAND_EXECUTION_PROXY")
	})

	test("CORRECTION-01: fingerprint collisions are ambiguous on BOTH sides and are never attributed", async () => {
		const collidingAttempts = [
			{ key: "10|1|1000", assistantMessageId: null },
			{ key: "10|1|1000", assistantMessageId: null },
		]
		const collidingMessages = [
			{
				role: "assistant",
				metrics: { inputTokens: 10, outputTokens: 1, cost: 0.001 },
				content: [{ type: "tool_use", name: "editor", input: {} }],
			},
			{
				role: "assistant",
				metrics: { inputTokens: 10, outputTokens: 1, cost: 0.001 },
				content: [{ type: "tool_use", name: "read_files", input: {} }],
			},
		]
		const resolutions = correlateAttempts({ attempts: collidingAttempts, messages: collidingMessages })
		expect(resolutions.map((r) => r.quality)).toEqual(["HEURISTIC_AMBIGUOUS", "HEURISTIC_AMBIGUOUS"])
		expect(resolutions.every((r) => r.messageIndex === null)).toBe(true)

		// The same corpus end to end: both attempts stay in `unknown`, and cost still conserves.
		const root = await makeCorpus([
			{
				sessionId: "s-ambiguous",
				records: [
					{
						sessionId: "s-ambiguous",
						modelRequestId: "req-1",
						observedAt: "2026-01-01T00:00:00.000Z",
						iteration: 1,
						inputTokens: 10,
						outputTokens: 1,
						cost: 0.001,
					},
					{
						sessionId: "s-ambiguous",
						modelRequestId: "req-2",
						observedAt: "2026-01-01T00:00:10.000Z",
						iteration: 2,
						inputTokens: 10,
						outputTokens: 1,
						cost: 0.001,
					},
				],
				// ONE message carries the fingerprint shared by BOTH attempts.
				messages: [assistantMessage(10, 1, 0.001, ["editor"], 1)],
			},
		])
		try {
			const report = await analyzeFactoryEconomics({ clineDataDir: root, limit: 12 })
			const session = report.sessions[0]
			expect(session.correlation.counts.HEURISTIC_AMBIGUOUS).toBe(2)
			expect(session.correlation.counts.HEURISTIC_UNIQUE).toBe(0)
			expect(session.correlation.counts.AUTHORITATIVE).toBe(0)
			expect(session.correlation.conserved).toBe(true)
			// ambiguity must not buy an attribution: neither attempt is charged to implementation
			expect(session.activity.implementation.attempts).toBe(0)
			expect(session.activity.unknown.attempts + session.activity.recovery.attempts).toBe(2)
			expect(report.crossCheck.conserved).toBe(true)
			expect(report.crossCheck.attemptsConserved).toBe(true)
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})

	test("CORRECTION-01: a cancelled session with exit code zero is NOT a verified success", async () => {
		const root = await makeCorpus([
			{
				sessionId: "s-cancelled",
				records: [
					{
						sessionId: "s-cancelled",
						modelRequestId: "req-1",
						observedAt: "2026-01-01T00:00:00.000Z",
						iteration: 1,
						inputTokens: 20,
						outputTokens: 2,
						cost: 0.002,
					},
				],
				messages: [assistantMessage(20, 2, 0.002, ["editor"], 1)],
				// the process was CANCELLED and still exited 0
				meta: { status: "cancelled", exit_code: 0 },
				ledger: {
					quantum: { roundsUsed: 2, roundLimit: 8 },
					allocationTracking: true,
					status: { kind: "active", disposition: "running" },
					items: [],
				},
			},
		])
		try {
			const report = await analyzeFactoryEconomics({ clineDataDir: root, limit: 12 })
			const outcome = report.sessions[0].outcome
			// all four axes preserved independently
			expect(outcome.executionStatus).toBe("cancelled")
			expect(outcome.exitCode).toBe(0)
			expect(outcome.exitCodeZero).toBe(true)
			expect(outcome.ledgerDisposition).toBe("running")
			expect(outcome.verifiedEngineeringOutcome).toBe("UNKNOWN")
			// the composite label reports the EXECUTION status, never "completed"
			expect(outcome.terminalDisposition).toBe("execution:cancelled")
			expect(outcome.terminalDisposition).not.toContain("completed")
			expect(outcome.terminalDisposition).not.toContain("success")
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})

	test("CORRECTION-01: missing usage quantities are counted as missing, never as observed zero", async () => {
		const root = await makeCorpus([
			{
				sessionId: "s-missing-usage",
				records: [
					{
						sessionId: "s-missing-usage",
						modelRequestId: "req-1",
						observedAt: "2026-01-01T00:00:00.000Z",
						iteration: 1,
						inputTokens: 30,
						outputTokens: 3,
						cost: 0.003,
						// authoritative correlation, so the attempt IS classified
						assistantMessageId: "msg-1",
					},
					{
						sessionId: "s-missing-usage",
						modelRequestId: "req-2",
						observedAt: "2026-01-01T00:00:10.000Z",
						iteration: 2,
						// NO clineUsage block at all
						withoutClineUsage: true,
					},
				],
				messages: [assistantMessage(30, 3, 0.003, ["editor"], 1)],
			},
		])
		try {
			const report = await analyzeFactoryEconomics({ clineDataDir: root, limit: 12 })
			const session = report.sessions[0]
			expect(session.attempts.physical).toBe(2)
			expect(session.attempts.conserved).toBe(true)
			// the recorded cost is preserved; the absent one is NOT read as zero
			expect(session.cost.estimatedUsd).toBeCloseTo(0.003, 8)
			expect(session.cost.partial).toBe(true)
			expect(session.cost.attemptsWithObservedCost).toBe(1)
			expect(session.usageCompleteness.missingClineUsage).toBe(1)
			expect(session.usageCompleteness.missingCost).toBe(1)
			expect(session.usageCompleteness.complete).toBe(false)
			// token sums cover observed quantities only
			expect(session.tokens.inputTokens).toBe(30)
			expect(session.tokens.outputTokens).toBe(3)
			// the empty record has no fingerprint, which is DISCLOSED, not called a non-match
			expect(session.correlation.fingerprintUnavailable).toBe(1)
			expect(session.correlation.counts.UNMATCHED).toBe(1)
			expect(session.correlation.counts.AUTHORITATIVE).toBe(1)
			expect(session.correlation.conserved).toBe(true)
			expect(report.crossCheck.conserved).toBe(true)
			expect(report.totals.costComplete).toBe(false)
			expect(report.inputs.reconciliation.reconciles).toBe(true)
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})

	test("CORRECTION-01: genuine mixed activity is reported as mixed, not forced into one class", async () => {
		const root = await makeCorpus([
			{
				sessionId: "s-mixed",
				records: [
					{
						sessionId: "s-mixed",
						modelRequestId: "req-1",
						observedAt: "2026-01-01T00:00:00.000Z",
						iteration: 1,
						inputTokens: 40,
						outputTokens: 4,
						cost: 0.004,
					},
				],
				messages: [assistantMessage(40, 4, 0.004, ["editor", "read_files"], 1)],
			},
		])
		try {
			const report = await analyzeFactoryEconomics({ clineDataDir: root, limit: 12 })
			const session = report.sessions[0]
			expect(session.correlation.counts.HEURISTIC_UNIQUE).toBe(1)
			expect(session.correlationOutcomes.counts.matchedGenuinelyMixed).toBe(1)
			expect(session.activity.mixed.attempts).toBe(1)
			expect(session.activity.mixed.costUsd).toBeCloseTo(0.004, 8)
			expect(session.activity.implementation.attempts).toBe(0)
			expect(session.activity.discovery.attempts).toBe(0)
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})
})

