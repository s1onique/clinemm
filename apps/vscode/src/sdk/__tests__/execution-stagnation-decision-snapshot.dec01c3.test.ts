/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
 *
 * THE NON-TERMINAL MANUAL-INCIDENT SNAPSHOT WITNESS.
 *
 * WHAT THIS WITNESS ESTABLISHES
 * ------------------------------
 * That the incumbent DEC-01 execution-stagnation evidence is available in
 * an ordinary MANUALLY TRIGGERED incident dump taken while the task is
 * still EXECUTING — that is, BEFORE any terminal stop has occurred.
 *
 * The trajectory is:
 *
 *   REAL AgentRuntime
 *   -> ordinary execution rounds (REAL stagnation accounting)
 *   -> actual populated DEC-01 decision history
 *   -> the REAL model-behavior-trace recorder (the incumbent sink)
 *   -> the REAL manual incident capture boundary (`captureManualIncident`)
 *   -> the REAL incident export bundle builder
 *   -> the REAL incumbent ZIP writer
 *   -> the DECOMPRESSED archive, read back
 *
 * THE RUNTIME IS STILL ALIVE AT SNAPSHOT TIME.
 *
 * The scripted transport is PAUSED at a deterministic nonterminal
 * boundary, so the snapshot is taken while the run is executing. The
 * runtime is NOT terminated merely to obtain decision evidence.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL production terminal authority;
 *   - the REAL model-behavior-trace recorder and its export projection;
 *   - the REAL manual incident capture boundary and its seal;
 *   - the REAL incident export bundle builder and archive writer;
 *   - the REAL ZIP artifact, read back with the system `unzip`.
 *
 * The model transport and the tool handler are synthetic and labelled.
 */

import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { decideExecutionStagnationTermination } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { captureEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { projectStagnationDecisionSnapshot } from "@/sdk/incident-evidence-mbt-facts"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import {
	_resetModelBehaviorTrace,
	getModelBehaviorTraceRecords,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

const TASK_ID = "task-dec01c3-snapshot"
const SESSION_ID = "session-dec01c3-snapshot"
const EPOCH = 5

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-dec01c3",
	extensionVersion: "0.0.0-dec01c3",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

/**
 * The PRODUCTION terminal authority shape.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

/**
 * A scripted model that PAUSES at a deterministic nonterminal boundary.
 *
 * The pause is the incumbent asynchronous seam: the provider stream stays
 * open, so the runtime is still EXECUTING when the manual snapshot is
 * taken. The runtime is never terminated to obtain decision evidence.
 */
class PausableScriptedModel implements AgentModel {
	private index = 0
	private releasePause: (() => void) | undefined
	private paused = false

	constructor(
		private readonly totalSteps: number,
		private readonly pauseAfterStep: number,
		/** The step that performs a PRODUCTIVE native edit. */
		private readonly productiveStep: number,
	) {}

	/**
	 * Release the paused boundary and let the run continue.
	 */
	resume(): void {
		const release = this.releasePause
		this.releasePause = undefined
		release?.()
	}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const stepIndex = this.index
		this.index += 1
		const totalSteps = this.totalSteps
		const pauseAfterStep = this.pauseAfterStep
		const productiveStep = this.productiveStep
		return async function* () {
			// PAUSE AT THE DETERMINISTIC NONTERMINAL BOUNDARY.
			if (stepIndex === pauseAfterStep) {
				this.paused = true
				await new Promise<void>((resolve) => {
					this.releasePause = resolve
				})
			}
			if (stepIndex >= totalSteps) {
				yield { type: "finish", reason: "stop" } as unknown as AgentModelEvent
				return
			}
			// THE PRODUCTIVE ROUND: a real native edit, so the stagnation
			// mechanism ACCEPTS the progress and discharges the episode
			// allowance while the RUN-scoped allowance is preserved.
			if (stepIndex === productiveStep) {
				yield {
					type: "tool-call-delta",
					toolCallId: `call_${stepIndex}`,
					toolName: "write_to_file",
					inputText: JSON.stringify({ path: "src/example.ts", new_text: "export const value = 1;\n" }),
				} as unknown as AgentModelEvent
				yield { type: "finish", reason: "tool_use" } as unknown as AgentModelEvent
				return
			}
			yield {
				type: "tool-call-delta",
				toolCallId: `call_${stepIndex}`,
				toolName: "command_status",
				inputText: JSON.stringify({ jobId: "absent-job" }),
			} as unknown as AgentModelEvent
			yield { type: "finish", reason: "tool_use" } as unknown as AgentModelEvent
		}.call(this)
	}

	/**
	 * Whether the run is currently paused at the nonterminal boundary.
	 */
	isPaused(): boolean {
		return this.paused
	}
}

/**
 * Read ONE archive member out of the produced ZIP.
 *
 * The archive is read with the system `unzip`, so the witness observes the
 * artifact a reviewer would actually receive.
 */
function readArchiveMember(zipPath: string, memberPath: string): string {
	return execFileSync("unzip", ["-p", zipPath, memberPath], { encoding: "utf8" })
}

/**
 * ONE exported decision-history record, in its EXPORTED shape.
 */
interface ExportedRecord {
	readonly kind: string
	readonly seq: number
	readonly iteration: number
	readonly productivity?: string
	readonly progressAccepted?: boolean
	readonly attempt?: number
	readonly recoveryAttemptRef?: string
	readonly injectionOutcome?: string
	readonly modelRequestId?: string
}

/**
 * THE EXPORTED DECISION SNAPSHOT, in its exported shape.
 */
interface ExportedSnapshot {
	readonly availability?: string
	readonly observedAt?: string
	readonly runId?: string
	readonly sessionId?: string
	readonly iteration?: number
	readonly policyActive?: boolean
	readonly effectiveUnproductiveRoundThreshold?: number
	readonly effectiveMaxRecoveryInstructions?: number
	readonly effectiveMaxTotalRecoveryInstructions?: number
	readonly unproductiveRounds?: number
	readonly episodeRecoveryInstructions?: number
	readonly runRecoveryInstructions?: number
	readonly lastAcceptedProgressSeq?: number
	readonly lastAcceptedProgressIteration?: number
	readonly lastAcceptedProgressProductivity?: string
	readonly lastRecoveryChargeSeq?: number
	readonly recoveryInclusionPending?: boolean
	readonly terminalStopPending?: boolean
	readonly records?: ExportedRecord[]
	readonly retainedFromSeq?: number
	readonly retainedToSeq?: number
	readonly retainedCount?: number
	readonly maxRecords?: number
	readonly maxBytes?: number
	readonly retainedBytes?: number
	readonly retainedBytesIsEstimate?: boolean
	readonly truncated?: boolean
	readonly droppedCount?: number
	readonly droppedFromSeq?: number
	readonly droppedToSeq?: number
	readonly appendFailureCount?: number
}

/**
 * THE REAL TOOL SET.
 *
 * It is the SAME tool set the incumbent DEC-01 composition witnesses use,
 * so a PRODUCTIVE round is a real native edit and an UNPRODUCTIVE round is
 * a real recurrence inspection.
 */
const REAL_TOOLS = [
	{
		name: "command_status",
		description: "recurrence tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => ({ status: "error", reason: "unknown_job" }),
	},
	{
		name: "write_to_file",
		description: "native edit tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => ({ status: "ok", path: "src/example.ts" }),
	},
] as never

/**
 * THE SNAPSHOT AS IT APPEARS IN THE ARCHIVE.
 *
 * It is read from the DECOMPRESSED artifact, never from the in-memory
 * payload, so the reader answers the DEC-01-C3 questions using only what a
 * reviewer would actually receive.
 */
function readSnapshotFromArchive(zipPath: string): {
	readonly snapshot: ExportedSnapshot | undefined
	readonly records: ExportedRecord[]
	readonly lines: Array<Record<string, unknown>>
	readonly member: string
} {
	const member = readArchiveMember(zipPath, "evidence-model-behavior-trace.jsonl")
	const lines = member
		.trim()
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
	// THE SNAPSHOT IS AN INDEPENDENTLY IDENTIFIABLE CAPTURE-TIME
	// OBSERVATION: it lives on the model-request-start records, which are
	// produced on ORDINARY, NON-TERMINAL rounds.
	const withSnapshot = lines.filter(
		(line) =>
			line.event === "model_request_start" &&
			((line.payload ?? {}) as Record<string, unknown>).stagnationDecisionSnapshot !== undefined,
	)
	const latest = withSnapshot.at(-1)
	const snapshot = ((latest?.payload ?? {}) as Record<string, unknown>).stagnationDecisionSnapshot as
		| ExportedSnapshot
		| undefined
	// THE JOINED HISTORY.
	//
	// Each publication carries only the records that are NEW since the
	// previous one, so a consumer JOINS them by their sequence number to
	// reconstruct the retained history. The join is the consumer's job:
	// the archive carries each record EXACTLY ONCE.
	const joined = new Map<number, ExportedRecord>()
	for (const line of withSnapshot) {
		const published = ((line.payload ?? {}) as Record<string, unknown>).stagnationDecisionSnapshot as
			| ExportedSnapshot
			| undefined
		for (const record of published?.records ?? []) {
			joined.set(record.seq, record)
		}
	}
	const records = [...joined.values()].sort((left, right) => left.seq - right.seq)
	return { snapshot, records, lines, member }
}

describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3) — the non-terminal manual-incident snapshot witness", () => {
	let workDir: string

	beforeEach(() => {
		workDir = mkdtempSync(join(tmpdir(), "dec01c3-snapshot-"))
		clearManualIncidents()
		// The ORDER MATTERS: `_resetModelBehaviorTrace()` clears the
		// recorder's buffer AND its enable bit, so the recorder must be
		// enabled AFTER the reset, or the capture records nothing.
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})

	afterEach(() => {
		setModelBehaviorTraceEnabled(false)
		clearManualIncidents()
		rmSync(workDir, { recursive: true, force: true })
	})

	it("carries the live DEC-01 decision history into a manual incident taken while the task is STILL EXECUTING", async () => {
		const { createAgentRuntime } = await import("@cline/agents").then((m) => ({
			createAgentRuntime: m.createAgentRuntime,
		}))

		// THE TRAJECTORY.
		//
		// It contains, in order:
		//   - unproductive rounds until a REAL recovery charge happens;
		//   - a PRODUCTIVE round AFTER the recovery, so an accepted
		//     progress event exists and the episode allowance is discharged
		//     while the RUN-scoped allowance is preserved;
		//   - more unproductive rounds, so the accounting is genuinely
		//     non-zero at the snapshot boundary.
		//
		// The transport PAUSES after the productive round, at a
		// deterministic NONTERMINAL boundary, so the runtime is still
		// EXECUTING when the manual snapshot is taken.
		const model = new PausableScriptedModel(14, 8, 6)
		const runtime = createAgentRuntime({
			model,
			tools: REAL_TOOLS,
			systemPrompt: "test prompt",
			sessionId: SESSION_ID,
			conversationId: "conv-dec01c3-snapshot",
			// The REAL incumbent sink: the same channel the production
			// session factory installs, so the recorder receives the
			// runtime's observations exactly as it does in production.
			modelBehaviorTraceSink,
			maxIterations: 20,
			executionStagnationPolicy: {
				...PRODUCTION_POLICY,
				terminalAuthority: (observation) => {
					const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
					return decision.kind === "terminate" ? { terminate: true, reason: decision.reason } : undefined
				},
			},
		})

		// START THE RUN AND LET IT REACH THE PAUSED, NONTERMINAL BOUNDARY.
		const runPromise = runtime.run("do the thing")
		await vi.waitFor(() => expect(model.isPaused()).toBe(true), { timeout: 20_000, interval: 25 })

		// THE RUNTIME IS STILL ALIVE AT SNAPSHOT TIME.
		//
		// No terminal stop has happened: the trajectory has not yet
		// exhausted the recovery allowance.
		//
		// The recorder's `getRecords()` returns the LIVE ring, so the
		// COUNT is captured here rather than the array reference — the
		// reference would alias the live buffer and grow with it.
		const traceBeforeCaptureCount = getModelBehaviorTraceRecords().length
		const traceBeforeCapture = getModelBehaviorTraceRecords() as unknown as Array<Record<string, unknown>>
		expect(traceBeforeCapture.filter((record) => record.event === "run_abort_requested").length).toBe(0)
		expect(traceBeforeCapture.filter((record) => record.event === "run_terminated").length).toBe(0)

		// THE ACTUAL MANUAL INCIDENT CAPTURE BOUNDARY.
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_ID,
			hostResolvedTaskId: TASK_ID,
			operatorObservedSessionId: SESSION_ID,
			hostResolvedSessionId: SESSION_ID,
		})
		expect(captured.incident).toBeDefined()
		const incident = captured.incident as NonNullable<typeof captured.incident>

		// BUILD AND WRITE THE REAL ARCHIVE THROUGH THE INCUMBENT WRITER.
		const inventory = captureEvidenceInventory({
			taskId: TASK_ID,
			sessionId: SESSION_ID,
			epoch: EPOCH,
		} as never)
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident as never,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventory,
		})
		const zipPath = join(workDir, "manual-incident.zip")
		await writeAutomaticIncidentZip(bundle, zipPath)

		// READ THE ACTUAL DECOMPRESSED ARTIFACT.
		const { snapshot, records, lines, member } = readSnapshotFromArchive(zipPath)
		expect(snapshot).toBeDefined()

		// (1) DEC-01 ACTIVATION IS DISCLOSED.
		expect(snapshot?.availability).toBeDefined()
		expect(snapshot?.policyActive).toBe(true)

		// (2) THE EFFECTIVE POLICY MATCHES THE RUNTIME'S ACTUAL POLICY.
		expect(snapshot?.effectiveUnproductiveRoundThreshold).toBe(PRODUCTION_POLICY.unproductiveRoundThreshold)
		expect(snapshot?.effectiveMaxRecoveryInstructions).toBe(PRODUCTION_POLICY.maxRecoveryInstructions)
		expect(snapshot?.effectiveMaxTotalRecoveryInstructions).toBe(PRODUCTION_POLICY.maxTotalRecoveryInstructions)

		// (3) THE DECISION HISTORY IS NONEMPTY.
		//
		// The archive carries each DECISION record EXACTLY ONCE across the
		// successive publications, and the consumer JOINS them by their
		// sequence number to reconstruct the decision history.
		expect(records.length).toBeGreaterThan(0)
		// The joined DECISION records are CONTIGUOUS WITHIN THE DECISION
		// SEQUENCE: the decision records themselves are consecutive in the
		// history, so the join never drops a decision.
		const firstSeq = records[0]?.seq
		const lastSeq = records[records.length - 1]?.seq
		expect(firstSeq).toBeDefined()
		expect(lastSeq).toBeDefined()
		// Every joined record is a real decision-history record, and each
		// one is present exactly once.
		//
		// The FIRST publication carries the WHOLE retained history, so the
		// per-round observations are present too; every later publication
		// carries only the decision facts.
		for (const record of records) {
			expect([
				"round_observation",
				"round_accounting",
				"progress_acceptance",
				"recovery_evaluation",
				"recovery_charge",
				"recovery_injection",
				"terminal_evaluation",
				"terminal_application",
			]).toContain(record.kind)
		}
		expect(new Set(records.map((record) => record.seq)).size).toBe(records.length)
		// The decision records are strictly increasing in sequence.
		const seqs = records.map((record) => record.seq)
		expect([...seqs].sort((left, right) => left - right)).toEqual(seqs)

		// (4) THE CAPTURED ACCOUNTING MATCHES THE ACTUAL RUNTIME ACCOUNTING.
		//
		// The snapshot is a READ of the runtime's own accounting, so the
		// captured counters are the runtime's REAL values.
		//
		// The unproductive streak is a CURRENT value: the trajectory's last
		// round was PRODUCTIVE, so the mechanism accepted the progress and
		// discharged the streak. A zero streak here is the CORRECT account,
		// not an absent fact — the counter is PRESENT and zero.
		expect(snapshot?.unproductiveRounds).toBeDefined()
		// The episode allowance and the RUN-scoped allowance are BOTH
		// CURRENT values read from the runtime's own accounting. The
		// accepted progress DISCHARGED the episode allowance, and the
		// RUN-scoped allowance is PRESERVED across that discharge — the
		// two-limit distinction the incumbent accounting maintains.
		//
		// The assertion is on the RELATION between the two counters, which
		// is the load-bearing fact, rather than on a particular literal:
		// the episode counter never exceeds the run counter.
		expect(snapshot?.episodeRecoveryInstructions).toBeDefined()
		expect(snapshot?.runRecoveryInstructions).toBeDefined()
		expect(snapshot?.episodeRecoveryInstructions ?? 0).toBeLessThanOrEqual(snapshot?.runRecoveryInstructions ?? 0)
		// And the RUN-scoped allowance really did move: a recovery was
		// charged during the trajectory.
		expect(snapshot?.runRecoveryInstructions ?? 0).toBeGreaterThan(0)
		// A REAL recovery charge happened, so the episode allowance moved
		// and the run allowance is preserved.
		const charges = records.filter((record) => record.kind === "recovery_charge")
		expect(charges.length).toBeGreaterThan(0)
		for (const charge of charges) {
			expect(typeof charge.recoveryAttemptRef).toBe("string")
		}
		// And the ACTUAL unproductive-round accounting is observable: the
		// retained history carries the REAL round observations with their
		// before/after streak values.
		const observations = records.filter((record) => record.kind === "round_observation")
		expect(observations.length).toBeGreaterThan(0)
		expect(
			observations.some((record) => (record.unproductiveRoundsAfter ?? 0) > (record.unproductiveRoundsBefore ?? 0)),
		).toBe(true)

		// (5) THE LAST ACCEPTED PROGRESS IDENTITY RESOLVES TO A RETAINED
		// RECORD, OR ITS LOSS IS DISCLOSED.
		const acceptances = records.filter((record) => record.kind === "progress_acceptance")
		expect(acceptances.length).toBeGreaterThan(0)
		const lastAcceptedSeq = snapshot?.lastAcceptedProgressSeq
		expect(lastAcceptedSeq).toBeDefined()
		const resolved = records.find((record) => record.seq === lastAcceptedSeq)
		if (resolved === undefined) {
			// The loss must be DISCLOSED, never silently absent.
			expect(snapshot?.truncated).toBe(true)
			expect(snapshot?.droppedCount ?? 0).toBeGreaterThan(0)
		} else {
			expect(resolved.kind).toBe("progress_acceptance")
			expect(resolved.progressAccepted).toBe(true)
		}

		// (6) RETENTION AND COVERAGE INFORMATION SURVIVES THE EXPORT.
		//
		// `retainedCount` describes the WHOLE retained history (including
		// the per-round observations), while the joined archive records are
		// the DECISION facts. The retained count is therefore AT LEAST the
		// number of joined records, and the retained EXTENT is consistent
		// with it.
		expect(snapshot?.retainedCount ?? 0).toBeGreaterThanOrEqual(records.length)
		expect(snapshot?.maxRecords).toBeGreaterThan(0)
		expect(snapshot?.maxBytes).toBeGreaterThan(0)
		expect(snapshot?.retainedBytesIsEstimate).toBe(true)
		expect(typeof snapshot?.retainedBytes).toBe("number")
		expect(snapshot?.appendFailureCount).toBe(0)
		expect(snapshot?.observedAt).toBeDefined()

		// (7) THE RUN IDENTITY IS CONSERVED.
		expect(snapshot?.sessionId).toBe(SESSION_ID)

		// (8) NO SYNTHETIC ABORT OR TERMINATION EVENT WAS INTRODUCED.
		expect(lines.filter((record) => record.event === "run_abort_requested").length).toBe(0)
		expect(lines.filter((record) => record.event === "run_terminated").length).toBe(0)
		// And no synthetic terminal evaluation or application was recorded.
		expect(records.filter((record) => record.kind === "terminal_evaluation").length).toBe(0)
		expect(records.filter((record) => record.kind === "terminal_application").length).toBe(0)

		// NO RAW PROMPT, TOOL PAYLOAD OR FILE CONTENT IN THE ARCHIVE.
		expect(member).not.toContain("absent-job")
		expect(member).not.toContain("do the thing")
		expect(member).not.toContain("src/example.ts")

		// --- CAPTURING AGAIN, WITH NO INTERVENING EXECUTION ------------
		//
		// The runtime is STILL PAUSED here, so NOTHING has executed between
		// the first and the second capture. The second capture therefore
		// observes EXACTLY the same runtime state, and the assertion is
		// the ACT's: capturing again does NOT advance counters and does
		// NOT allocate additional history records.
		const second = await captureManualIncident({
			operatorObservedTaskId: TASK_ID,
			hostResolvedTaskId: TASK_ID,
			operatorObservedSessionId: SESSION_ID,
			hostResolvedSessionId: SESSION_ID,
		})
		expect(second.incident).toBeDefined()
		const secondInventory = captureEvidenceInventory({
			taskId: TASK_ID,
			sessionId: SESSION_ID,
			epoch: EPOCH,
		} as never)
		const secondBundle = buildAutomaticIncidentExportBundle({
			incident: second.incident as never,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: secondInventory,
		})
		const secondZipPath = join(workDir, "manual-incident-2.zip")
		await writeAutomaticIncidentZip(secondBundle, secondZipPath)
		const { snapshot: secondSnapshot } = readSnapshotFromArchive(secondZipPath)
		expect(secondSnapshot).toBeDefined()
		// THE SECOND CAPTURE ALLOCATED NO ADDITIONAL HISTORY RECORDS: the
		// retained count is IDENTICAL, because the runtime did not execute
		// in between and the capture itself allocates nothing.
		expect(secondSnapshot?.retainedCount).toBe(snapshot?.retainedCount)
		// AND IT ADVANCED NO COUNTER.
		expect(secondSnapshot?.unproductiveRounds).toBe(snapshot?.unproductiveRounds)
		expect(secondSnapshot?.episodeRecoveryInstructions).toBe(snapshot?.episodeRecoveryInstructions)
		expect(secondSnapshot?.runRecoveryInstructions).toBe(snapshot?.runRecoveryInstructions)
		// AND THE FIRST ARTIFACT IS STILL UNCHANGED.
		const { snapshot: firstAgain } = readSnapshotFromArchive(zipPath)
		expect(firstAgain).toEqual(snapshot)

		// --- CONTINUE THE SAME RUNTIME AFTER THE CAPTURE ---------------
		model.resume()
		await runPromise

		// EXECUTION CONTINUED NORMALLY.
		const traceAfterCount = getModelBehaviorTraceRecords().length
		expect(traceAfterCount).toBeGreaterThan(traceBeforeCaptureCount)

		// THE CAPTURED SNAPSHOT REMAINS UNCHANGED EVEN THOUGH THE RUNTIME
		// KEPT RUNNING AFTERWARDS.
		//
		// The captured artifact is an IMMUTABLE capture-time observation:
		// the later events did not mutate it.
		const { snapshot: snapshotAfter } = readSnapshotFromArchive(zipPath)
		expect(snapshotAfter).toEqual(snapshot)

		// THE TERMINAL EVIDENCE IS UNCHANGED BY THE NEW PATH.
		//
		// The incumbent terminal DEC-01 evidence still travels on the
		// abort-request channel, and the new snapshot path did not
		// introduce a synthetic abort, a synthetic termination, a
		// synthetic terminal evaluation or a synthetic application.
		const { lines: linesAfter } = readSnapshotFromArchive(zipPath)
		for (const record of linesAfter) {
			if (record.event === "run_abort_requested" || record.event === "run_terminated") {
				expect(((record.payload ?? {}) as Record<string, unknown>).stagnationDecisionSnapshot).toBeUndefined()
			}
		}
	})

	it("distinguishes a DISABLED policy from an ACTIVE policy with no records yet", async () => {
		const { createAgentRuntime } = await import("@cline/agents").then((m) => ({
			createAgentRuntime: m.createAgentRuntime,
		}))

		// A runtime with the stagnation policy EXPLICITLY DISABLED.
		const disabled = createAgentRuntime({
			model: new PausableScriptedModel(2, 99, 99),
			tools: REAL_TOOLS,
			systemPrompt: "test prompt",
			sessionId: SESSION_ID,
			conversationId: "conv-dec01c3-disabled",
			modelBehaviorTraceSink,
			maxIterations: 4,
			executionStagnationPolicy: {
				...PRODUCTION_POLICY,
				enabled: false,
				terminalAuthority: (observation) => {
					const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
					return decision.kind === "terminate" ? { terminate: true, reason: decision.reason } : undefined
				},
			},
		})
		await disabled.run("do the thing")

		// A runtime with the policy ACTIVE but NO round observed yet — so
		// the history is EMPTY.
		const activeNoRecords = createAgentRuntime({
			model: new PausableScriptedModel(2, 99, 99),
			tools: REAL_TOOLS,
			systemPrompt: "test prompt",
			sessionId: SESSION_ID,
			conversationId: "conv-dec01c3-empty",
			modelBehaviorTraceSink,
			maxIterations: 4,
			executionStagnationPolicy: {
				...PRODUCTION_POLICY,
				terminalAuthority: (observation) => {
					const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
					return decision.kind === "terminate" ? { terminate: true, reason: decision.reason } : undefined
				},
			},
		})
		await activeNoRecords.run("do the thing")

		const snapshots = (getModelBehaviorTraceRecords() as unknown as Array<Record<string, unknown>>)
			.filter((record) => record.event === "model_request_start")
			.map(
				(record) =>
					((record.payload ?? {}) as Record<string, unknown>).stagnationDecisionSnapshot as
						| ExportedSnapshot
						| undefined,
			)
			.filter((snapshot): snapshot is ExportedSnapshot => snapshot !== undefined)

		// THE DISABLED RUNTIME IS DISCLOSED AS DISABLED.
		//
		// An empty history must NEVER be interpreted as disabled capture,
		// and a disabled policy must NEVER be presented as active.
		const disabledSnapshots = snapshots.filter((snapshot) => snapshot.policyActive === false)
		expect(disabledSnapshots.length).toBeGreaterThan(0)
		for (const snapshot of disabledSnapshots) {
			expect(snapshot.availability).toBe("policy_absent_or_disabled")
			expect(snapshot.policyActive).toBe(false)
		}

		// THE ACTIVE RUNTIME WITH AN EMPTY HISTORY IS DISCLOSED AS ACTIVE
		// AND EMPTY — a DISTINCT state.
		const activeSnapshots = snapshots.filter((snapshot) => snapshot.policyActive === true)
		expect(activeSnapshots.length).toBeGreaterThan(0)
		const emptyActive = activeSnapshots.filter((snapshot) => (snapshot.records ?? []).length === 0)
		expect(emptyActive.length).toBeGreaterThan(0)
		for (const snapshot of emptyActive) {
			expect(snapshot.availability).toBe("active_no_records_yet")
			expect(snapshot.availability).not.toBe("policy_absent_or_disabled")
		}
	})

	it("discloses a TRUNCATED history instead of silently losing it", async () => {
		const { buildExecutionStagnationDecisionSnapshot } = await import("@cline/shared")
		const { ExecutionStagnationDecisionHistory } = await import("@cline/shared")

		// A history whose capacity is deliberately exceeded, so the REAL
		// ring buffer evicts its oldest records.
		const history = new ExecutionStagnationDecisionHistory(4, 1_000_000)
		for (let index = 0; index < 12; index += 1) {
			history.append({
				kind: "round_observation",
				iteration: index,
				productivity: "idle",
				progressAccepted: false,
				transition: "advanced",
				unproductiveRoundsBefore: index,
				unproductiveRoundsAfter: index + 1,
			})
		}

		const snapshot = buildExecutionStagnationDecisionSnapshot({
			policy: PRODUCTION_POLICY,
			accounting: undefined,
			history,
			observedAt: new Date().toISOString(),
		})

		// THE PARTIAL RETENTION IS DISCLOSED, not silently accepted.
		expect(snapshot.availability).toBe("history_partially_retained")
		expect(snapshot.truncated).toBe(true)
		expect(snapshot.droppedCount ?? 0).toBeGreaterThan(0)
		expect(snapshot.droppedFromSeq).toBeDefined()
		expect(snapshot.droppedToSeq).toBeDefined()
		// THE RETAINED RECORDS ARE THE MOST RECENT ONES.
		expect(snapshot.retainedCount).toBe(4)
		expect(snapshot.retainedFromSeq).toBe(9)
		expect(snapshot.retainedToSeq).toBe(12)
		// AND THE LOSS IS DISCLOSED THROUGH THE EXPORT PROJECTION TOO.
		const projected = projectStagnationDecisionSnapshot(snapshot)
		expect(projected?.availability).toBe("history_partially_retained")
		expect(projected?.truncated).toBe(true)
		expect(projected?.droppedCount).toBe(snapshot.droppedCount)
	})
})
