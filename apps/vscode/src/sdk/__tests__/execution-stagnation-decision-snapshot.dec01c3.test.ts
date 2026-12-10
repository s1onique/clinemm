/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
 *
 * THE CAPTURE-TIME MANUAL-INCIDENT SNAPSHOT WITNESS.
 *
 * WHAT THIS WITNESS ESTABLISHES
 * ------------------------------
 * That a MANUALLY TRIGGERED incident dump, taken while the task is still
 * EXECUTING and BEFORE any terminal stop, carries the ACTUAL CURRENT
 * BOUNDED DEC-01 history and accounting — the same facts the runtime held
 * at the capture boundary, with no filter, no cursor and no staleness.
 *
 * The trajectory is:
 *
 *   REAL AgentRuntime
 *   -> ordinary execution rounds (REAL stagnation accounting)
 *   -> an EARLIER recovery/progress decision
 *   -> ordinary UNPRODUCTIVE rounds with NO further material recovery
 *      decision
 *   -> the REAL runtime read surface
 *      (`AgentRuntime.executionStagnationDecisionSnapshot()`)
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
 *   - the REAL runtime decision-snapshot read surface;
 *   - the REAL manual incident capture boundary and its seal;
 *   - the REAL incident export bundle builder and archive writer;
 *   - the REAL ZIP artifact, read back with the system `unzip`.
 *
 * The model transport and the tool handler are synthetic and labelled.
 *
 * THE RED THIS WITNESS REPLACES
 * -----------------------------
 *
 * The predecessor published a snapshot on the ordinary
 * `model_request_start` boundary. That design had three defects the
 * manual-snapshot contract does not allow:
 *
 *   1. its MATERIALITY GATE suppressed ordinary accounting changes, so
 *      the latest exported counters could be STALE;
 *   2. its RECORD-KIND FILTER excluded the ordinary round observations,
 *      the accounting transitions and the recovery evaluations;
 *   3. its PUBLICATION CURSOR advanced ACROSS the omitted records, so
 *      the archive could not reconstruct the complete retained sequence.
 *
 * The witness therefore executes the trajectory the correction names: an
 * earlier published recovery/progress decision, then ordinary
 * unproductive rounds with NO another material recovery decision, and a
 * manual dump BEFORE termination. Under the predecessor design the
 * exported counters would be stale and the retained records would be
 * missing; under the correction the exported counters equal the captured
 * counters and the exported records exactly conserve the authoritative
 * retained sequence.
 */

import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, ExecutionStagnationDecisionRecord } from "@cline/shared"
import { decideExecutionStagnationTermination } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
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
		// THE EXPLICIT `this` PARAMETER.
		//
		// The generator body reads the instance's pause state and its
		// pause release, and it is invoked with `.call(this)`. The
		// parameter types that `this` explicitly, so the generator's
		// captured context is typed rather than implicitly `any`.
		return async function* (this: PausableScriptedModel) {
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
 *
 * It is the INCUMBENT production record type, so the witness reads the
 * REAL exported accounting and evaluation fields — the round-observation
 * streak transition (`unproductiveRoundsBefore`/`unproductiveRoundsAfter`)
 * and the recovery evaluation reason (`evaluationReason`) — instead of a
 * hand-maintained projection that silently omits them.
 */
type ExportedRecord = ExecutionStagnationDecisionRecord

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
 *
 * THE ARCHIVE MEMBER IS THE CAPTURE-TIME ONE.
 *
 * The snapshot is carried by its OWN canonical member
 * (`evidence-execution-stagnation-decision.jsonl`), because it is now
 * acquired ONCE at the capture boundary and sealed with the incident
 * evidence. It is NOT published on the model-behavior trace channel
 * anymore, so nothing is read from that channel here.
 *
 * THE RAW EXPORTED CARDINALITY IS ASSERTED BEFORE RECONSTRUCTION.
 *
 * The returned `records` array is the RAW list as it appears in the
 * archive — NOT a deduplicating Map and NOT a join. A consumer that
 * deduplicates would hide a duplicated export, so the witness asserts the
 * raw cardinality and the raw sequence list directly.
 */
function readSnapshotFromArchive(zipPath: string): {
	readonly snapshot: ExportedSnapshot | undefined
	readonly records: ExportedRecord[]
	readonly member: string
	readonly rawRecordCount: number
} {
	const member = readArchiveMember(zipPath, "evidence-execution-stagnation-decision.jsonl")
	const lines = member
		.trim()
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
	// THE SNAPSHOT IS THE FIRST (AND, AT THIS BOUNDARY, ONLY) RECORD.
	const snapshot = lines[0] as ExportedSnapshot | undefined
	// THE RAW RECORDS, exactly as exported.
	//
	// No Map, no join, no deduplication: the raw array IS the exported
	// evidence, so its cardinality is observable.
	const records = (snapshot?.records ?? []) as ExportedRecord[]
	return { snapshot, records, member, rawRecordCount: records.length }
}

describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3) — the capture-time manual-incident snapshot witness", () => {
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

	it("carries the ACTUAL CURRENTLY RETAINED DEC-01 history and accounting into a manual incident taken while the task is STILL EXECUTING", async () => {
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
		//   - MORE UNPRODUCTIVE ROUNDS, with NO further material recovery
		//     decision, so the accounting MOVES after the last material
		//     decision.
		//
		// That last part is the RED the correction names: under the
		// predecessor's materiality gate, the ordinary unproductive rounds
		// that follow the last material decision would NOT be published,
		// so the latest exported counters would be STALE and the retained
		// round observations would be MISSING.
		//
		// The transport PAUSES after those ordinary unproductive rounds, at
		// a deterministic NONTERMINAL boundary, so the runtime is still
		// EXECUTING when the manual snapshot is taken.
		//
		// The step layout mirrors the incumbent DEC-01 composition witness,
		// which is the PROVEN shape for reaching a real recovery charge:
		// six inspections, then the productive round, then more
		// inspections. The pause sits in the trailing inspections, so the
		// snapshot boundary is reached with the streak ALREADY MOVED past
		// the last material decision.
		const model = new PausableScriptedModel(16, 13, 6)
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
			maxIterations: 24,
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

		// THE AUTHORITATIVE RUNTIME READ AT THE CAPTURE BOUNDARY.
		//
		// This is the REAL runtime's own read surface, so it is the
		// authority the exported archive must agree with. The witness
		// compares the ARCHIVE against THIS value — not against a
		// re-derived expectation.
		const runtimeSnapshot = runtime.executionStagnationDecisionSnapshot()
		expect(runtimeSnapshot).toBeDefined()
		const authoritative = runtimeSnapshot as NonNullable<typeof runtimeSnapshot>

		// THE ACTUAL MANUAL INCIDENT CAPTURE BOUNDARY.
		//
		// The reader is the REAL runtime read surface, reached exactly as
		// the production host reaches it.
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_ID,
			hostResolvedTaskId: TASK_ID,
			operatorObservedSessionId: SESSION_ID,
			hostResolvedSessionId: SESSION_ID,
			readExecutionStagnationDecisionSnapshot: () => runtime.executionStagnationDecisionSnapshot(),
		})
		expect(captured.incident).toBeDefined()
		const incident = captured.incident as NonNullable<typeof captured.incident>

		// BUILD AND WRITE THE REAL ARCHIVE THROUGH THE INCUMBENT WRITER.
		//
		// The inventory is derived from the incident's OWN SEAL, exactly
		// as the production export runtime does
		// (`automatic-incident-export-runtime.ts`:
		// `collectEvidenceInventory(subject, incident.sealedEvidence, ...)`).
		//
		// That is the load-bearing production fact: the capture-time
		// decision evidence travels in the SEAL, so the export serializes
		// the CAPTURED evidence rather than re-reading the live runtime.
		const inventory = collectEvidenceInventory(
			{
				taskId: TASK_ID,
				sessionId: SESSION_ID,
				epoch: EPOCH,
			} as never,
			incident.sealedEvidence,
		)
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident as never,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventory,
		})
		const zipPath = join(workDir, "manual-incident.zip")
		await writeAutomaticIncidentZip(bundle, zipPath)

		// READ THE ACTUAL DECOMPRESSED ARTIFACT.
		const { snapshot, records, member, rawRecordCount } = readSnapshotFromArchive(zipPath)
		expect(snapshot).toBeDefined()

		// (1) DEC-01 ACTIVATION IS DISCLOSED.
		expect(snapshot?.availability).toBeDefined()
		expect(snapshot?.policyActive).toBe(true)

		// (2) THE EFFECTIVE POLICY MATCHES THE RUNTIME'S ACTUAL POLICY.
		expect(snapshot?.effectiveUnproductiveRoundThreshold).toBe(PRODUCTION_POLICY.unproductiveRoundThreshold)
		expect(snapshot?.effectiveMaxRecoveryInstructions).toBe(PRODUCTION_POLICY.maxRecoveryInstructions)
		expect(snapshot?.effectiveMaxTotalRecoveryInstructions).toBe(PRODUCTION_POLICY.maxTotalRecoveryInstructions)

		// (3) THE EXPORTED RECORDS EXACTLY CONSERVE THE AUTHORITATIVE
		// RETAINED SEQUENCE.
		//
		// This is the load-bearing conservation claim, and it is asserted
		// on the RAW exported array — before any reconstruction. A
		// deduplicating Map would hide a duplicated export, and a
		// field-presence or sorted-order check would pass on an
		// INCOMPLETE export, so neither is used here.
		//
		// The authority is the runtime's OWN read at the capture
		// boundary: the runtime held exactly these records.
		expect(rawRecordCount).toBeGreaterThan(0)
		const authoritativeRecords = authoritative.records ?? []
		expect(authoritativeRecords.length).toBeGreaterThan(0)

		// (3a) THE RAW CARDINALITY IS EQUAL. The export carries EXACTLY
		// the retained records — no more (no duplication) and no fewer
		// (no omission).
		expect(rawRecordCount).toBe(authoritativeRecords.length)

		// (3b) THE SEQUENCE IDENTITIES ARE EXACTLY EQUAL, IN ORDER.
		//
		// This is an EXACT conservation of the authoritative sequence
		// identities — not an inequality, not a sorted-order check and
		// not a set comparison.
		const exportedSeqs = records.map((record) => record.seq)
		const authoritativeSeqs = authoritativeRecords.map((record) => record.seq)
		expect(exportedSeqs).toEqual(authoritativeSeqs)

		// (3c) EVERY EXPORTED RECORD IS A REAL DECISION-HISTORY RECORD.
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

		// (4) THE CAPTURED ACCOUNTING EQUALS THE ACTUAL RUNTIME ACCOUNTING.
		//
		// This is the STALENESS claim the correction names. Under the
		// predecessor's materiality gate, the ordinary unproductive rounds
		// that follow the last material decision were NOT published, so
		// the exported counters lagged the runtime's real counters. The
		// exported counters must now EQUAL the runtime's captured
		// counters exactly.
		expect(snapshot?.unproductiveRounds).toBe(authoritative.unproductiveRounds)
		expect(snapshot?.episodeRecoveryInstructions).toBe(authoritative.episodeRecoveryInstructions)
		expect(snapshot?.runRecoveryInstructions).toBe(authoritative.runRecoveryInstructions)
		// The counters are PRESENT and carry REAL values: a recovery was
		// charged during the trajectory, and the ordinary unproductive
		// rounds after it moved the streak.
		expect(snapshot?.runRecoveryInstructions ?? 0).toBeGreaterThan(0)
		expect(snapshot?.episodeRecoveryInstructions ?? 0).toBeLessThanOrEqual(snapshot?.runRecoveryInstructions ?? 0)
		// THE ACCOUNTING REALLY DID MOVE AFTER THE LAST MATERIAL
		// DECISION. This is what makes the staleness claim decisive: if
		// the trajectory ended on the last material decision, a stale
		// export would still agree, and the RED would be vacuous.
		expect(authoritative.unproductiveRounds ?? 0).toBeGreaterThan(0)

		// (5) THE ORDINARY ROUND OBSERVATIONS AND THE RECOVERY
		// EVALUATIONS SURVIVE.
		//
		// The predecessor's record-kind filter excluded these kinds from
		// every publication after the first, so the archive could not
		// carry them at all.
		const observations = records.filter((record) => record.kind === "round_observation")
		expect(observations.length).toBeGreaterThan(0)
		const evaluations = records.filter((record) => record.kind === "recovery_evaluation")
		expect(evaluations.length).toBeGreaterThan(0)
		// The retained round observations carry the REAL streak
		// transitions, so the accounting is reconstructible from them.
		expect(
			observations.some((record) => (record.unproductiveRoundsAfter ?? 0) > (record.unproductiveRoundsBefore ?? 0)),
		).toBe(true)
		// And the recovery evaluations carry the REAL evaluation reason.
		for (const evaluation of evaluations) {
			expect(typeof evaluation.evaluationReason).toBe("string")
		}
		// A REAL recovery charge happened, so the episode allowance moved
		// and the run allowance is preserved.
		const charges = records.filter((record) => record.kind === "recovery_charge")
		expect(charges.length).toBeGreaterThan(0)
		for (const charge of charges) {
			expect(typeof charge.recoveryAttemptRef).toBe("string")
		}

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

		// (6) RETENTION LOSS IS DISCLOSED.
		//
		// The retained extent and the loss are reported truthfully: the
		// count, the first and last retained sequence, the limits and the
		// eviction disclosure. When nothing was evicted, the truncation
		// facts say so explicitly.
		expect(snapshot?.retainedCount).toBe(authoritative.retainedCount)
		expect(snapshot?.retainedFromSeq).toBe(authoritative.retainedFromSeq)
		expect(snapshot?.retainedToSeq).toBe(authoritative.retainedToSeq)
		expect(snapshot?.maxRecords).toBeGreaterThan(0)
		expect(snapshot?.maxBytes).toBeGreaterThan(0)
		expect(snapshot?.retainedBytesIsEstimate).toBe(true)
		expect(typeof snapshot?.retainedBytes).toBe("number")
		expect(snapshot?.appendFailureCount).toBe(0)
		expect(snapshot?.observedAt).toBeDefined()
		// THE RETENTION DISCLOSURE IS CONSISTENT WITH THE EXPORT: the
		// exported extent matches the retained extent exactly.
		expect(snapshot?.retainedCount).toBe(rawRecordCount)
		expect(snapshot?.retainedFromSeq).toBe(exportedSeqs[0])
		expect(snapshot?.retainedToSeq).toBe(exportedSeqs[exportedSeqs.length - 1])
		// The loss, if any, is disclosed rather than silent.
		if (snapshot?.truncated === true) {
			expect(snapshot?.droppedCount ?? 0).toBeGreaterThan(0)
			expect(snapshot?.droppedFromSeq).toBeDefined()
			expect(snapshot?.droppedToSeq).toBeDefined()
		}

		// (7) THE RUN IDENTITY IS CONSERVED.
		expect(snapshot?.sessionId).toBe(SESSION_ID)

		// (8) NO SYNTHETIC ABORT OR TERMINATION EVENT WAS INTRODUCED.
		//
		// The manual capture is an OBSERVATION: it never stops the run and
		// never records a terminal decision.
		expect(traceBeforeCapture.filter((record) => record.event === "run_abort_requested").length).toBe(0)
		expect(traceBeforeCapture.filter((record) => record.event === "run_terminated").length).toBe(0)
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
			readExecutionStagnationDecisionSnapshot: () => runtime.executionStagnationDecisionSnapshot(),
		})
		expect(second.incident).toBeDefined()
		const secondInventory = collectEvidenceInventory(
			{
				taskId: TASK_ID,
				sessionId: SESSION_ID,
				epoch: EPOCH,
			} as never,
			(second.incident as NonNullable<typeof second.incident>).sealedEvidence,
		)
		const secondBundle = buildAutomaticIncidentExportBundle({
			incident: second.incident as never,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: secondInventory,
		})
		const secondZipPath = join(workDir, "manual-incident-2.zip")
		await writeAutomaticIncidentZip(secondBundle, secondZipPath)
		const {
			snapshot: secondSnapshot,
			records: secondRecords,
			rawRecordCount: secondRawCount,
		} = readSnapshotFromArchive(secondZipPath)
		expect(secondSnapshot).toBeDefined()
		// THE SECOND CAPTURE ALLOCATED NO ADDITIONAL HISTORY RECORDS: the
		// retained count is IDENTICAL, because the runtime did not execute
		// in between and the capture itself allocates nothing.
		expect(secondSnapshot?.retainedCount).toBe(snapshot?.retainedCount)
		// AND THE RAW EXPORTED CARDINALITY IS IDENTICAL — the capture
		// neither duplicated nor dropped a record.
		expect(secondRawCount).toBe(rawRecordCount)
		// AND IT ADVANCED NO COUNTER.
		expect(secondSnapshot?.unproductiveRounds).toBe(snapshot?.unproductiveRounds)
		expect(secondSnapshot?.episodeRecoveryInstructions).toBe(snapshot?.episodeRecoveryInstructions)
		expect(secondSnapshot?.runRecoveryInstructions).toBe(snapshot?.runRecoveryInstructions)
		// AND THE SECOND CAPTURE CONSERVES THE SAME SEQUENCE IDENTITIES.
		expect(secondRecords.map((record) => record.seq)).toEqual(exportedSeqs)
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
		//
		// The history is only written when a round is OBSERVED, so the
		// runtime must NOT have executed a round. The incumbent
		// composition witness reaches that state by starting the run and
		// reading the snapshot BEFORE the first round is folded, which is
		// exactly the state a manual capture taken at the very start of a
		// task observes.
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
		// The runtime is created but has NOT run a round yet, so the
		// decision history is genuinely EMPTY at this boundary.
		const activeSnapshot = activeNoRecords.executionStagnationDecisionSnapshot()
		expect(activeSnapshot).toBeDefined()

		// THE SNAPSHOTS COME FROM THE RUNTIME READ SURFACE, taken at the
		// capture boundary. The predecessor read them from the
		// `model_request_start` publications, which no longer exist.
		const disabledSnapshot = disabled.executionStagnationDecisionSnapshot()
		expect(disabledSnapshot).toBeDefined()

		// THE DISABLED RUNTIME IS DISCLOSED AS DISABLED.
		//
		// An empty history must NEVER be interpreted as disabled capture,
		// and a disabled policy must NEVER be presented as active.
		expect(disabledSnapshot?.policyActive).toBe(false)
		expect(disabledSnapshot?.availability).toBe("policy_absent_or_disabled")

		// THE ACTIVE RUNTIME WITH AN EMPTY HISTORY IS DISCLOSED AS ACTIVE
		// AND EMPTY — a DISTINCT state.
		expect(activeSnapshot?.policyActive).toBe(true)
		expect(activeSnapshot?.availability).toBe("active_no_records_yet")
		expect(activeSnapshot?.availability).not.toBe("policy_absent_or_disabled")
		expect((activeSnapshot?.records ?? []).length).toBe(0)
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
