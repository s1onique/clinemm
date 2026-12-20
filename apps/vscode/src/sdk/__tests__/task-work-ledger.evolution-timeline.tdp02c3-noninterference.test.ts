/**
 * ACT-CLINEMM-TDP-02-C3 — Q02 timeline-observation NONINTERFERENCE.
 *
 * The same benign real ledger scenario is driven under four observation modes:
 *   normal        — the real `createTwlEvolutionTimelineRecorder`.
 *   disabled      — the diagnostic recorder is replaced (test isolation) with a
 *                   recorder whose observation is unavailable and whose freeze
 *                   returns typed unavailable. AUTHORITY IS UNTOUCHED.
 *   throw_record  — the diagnostic recorder's record* methods throw (the
 *                   coordinator's failure-isolation boundary must absorb it).
 *   throw_freeze  — the diagnostic freeze throws (the coordinator must return
 *                   typed unavailable, never a stale capture).
 *
 * Only the DIAGNOSTIC dependency is replaced; the coordinator, the compiled Elm
 * kernel, the real durable sidecar and the recovery/reconciliation logic are the
 * real production ones. Authority observations are compared independently of
 * the recorder counters.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (synthetic stimulus on the real production seam).
 */
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_FREEZE_FAILED,
	type TwlAllocationEvidence,
} from "@/sdk/task-work-ledger/allocation-evidence"
import { TaskWorkLedgerCoordinator } from "@/sdk/task-work-ledger/coordinator"
import { defaultVerificationDeps } from "@/sdk/task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "@/sdk/task-work-ledger/kernel-path"
import {
	attachTaskWorkLedgerForStartedSession,
	captureTwlAllocationEvidenceForSession,
	disposeTaskWorkLedgerBinding,
	forgetRetainedEvolutionTimelines,
} from "@/sdk/task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "@/sdk/task-work-ledger/snapshot-store"
import { projectTerminalTelemetry } from "@/sdk/task-work-ledger/terminal-telemetry-projection"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const diagnostic = vi.hoisted(() => ({
	mode: "normal" as "normal" | "disabled" | "throw_record" | "throw_freeze",
	created: 0,
}))

vi.mock("@/sdk/task-work-ledger/evolution-timeline", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/sdk/task-work-ledger/evolution-timeline")>()
	type RecorderFactory = typeof actual.createTwlEvolutionTimelineRecorder
	const createTwlEvolutionTimelineRecorder: RecorderFactory = (input) => {
		diagnostic.created += 1
		const real = actual.createTwlEvolutionTimelineRecorder(input)
		const mode = diagnostic.mode
		if (mode === "normal") return real
		if (mode === "disabled") {
			return {
				recordCommitted: () => {},
				recordNonCommitted: () => {},
				recordBaselineLoaded: () => {},
				markObserverFailed: () => {},
				freeze: () => ({
					available: false as const,
					schemaVersion: actual.TWL_EVOLUTION_TIMELINE_SCHEMA_VERSION,
					reason: "observer_disabled",
					scope: { sessionId: input.sessionId, taskId: input.taskId, observationEpoch: "unavailable" },
				}),
			}
		}
		if (mode === "throw_record") {
			return {
				...real,
				recordCommitted: () => {
					throw new Error("diagnostic recorder failure")
				},
				recordNonCommitted: () => {
					throw new Error("diagnostic recorder failure")
				},
				recordBaselineLoaded: () => {
					throw new Error("diagnostic recorder failure")
				},
			}
		}
		return {
			...real,
			freeze: () => {
				throw new Error("diagnostic freeze failure")
			},
		}
	}
	return { ...actual, createTwlEvolutionTimelineRecorder }
})

type Mode = "normal" | "disabled" | "throw_record" | "throw_freeze"

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "tdp02c3-q02-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	diagnostic.mode = "normal"
	diagnostic.created = 0
	forgetRetainedEvolutionTimelines()
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	forgetRetainedEvolutionTimelines()
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

class CountingStore extends SidecarTWLSnapshotStore {
	private armedLoseAck = false
	writeCount = 0
	readCount = 0
	armLoseAck(): void {
		this.armedLoseAck = true
	}
	clearFault(): void {
		this.armedLoseAck = false
	}
	override read(sessionId: string): ReturnType<SidecarTWLSnapshotStore["read"]> {
		this.readCount += 1
		return super.read(sessionId)
	}
	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		this.writeCount += 1
		if (!this.armedLoseAck) return super.write(snapshot)
		this.armedLoseAck = false
		super.write(snapshot)
		return {
			sessionId: "mismatched-session",
			taskId: snapshot.taskId,
			revision: snapshot.revision,
			transitionId: snapshot.lastTransitionId,
		}
	}
}

interface DiagnosticObservation {
	readonly available: boolean
	readonly reason?: string
	readonly coverage?: string
	readonly reasons?: readonly string[]
}

interface AuthorityObservation {
	readonly kinds: string[]
	readonly revision: number
	readonly authorityView: unknown
	readonly canonical: string
	readonly durableRevision: number | null
	readonly writes: number
	readonly reads: number
	readonly needsReconciliation: boolean
	readonly diagnostic: DiagnosticObservation
}

function observeDiagnostic(result: ReturnType<TaskWorkLedgerCoordinator["evolutionTimelineWindow"]>): DiagnosticObservation {
	if (result.available === true) {
		return {
			available: true,
			coverage: result.coverage.timelineObservation,
			reasons: [...result.coverage.reasons],
		}
	}
	return { available: false, reason: result.reason }
}

function authorityView(model: ReturnType<TaskWorkLedgerCoordinator["model"]>) {
	return {
		revision: model.revision,
		status: model.status.kind,
		activeItemId: model.activeItemId,
		items: model.items
			.map((item) => ({
				itemId: item.itemId,
				state: item.state,
				assuranceRequirement: item.assuranceRequirement,
				chargedRoundIds: [...(item.chargedRoundIds ?? [])],
			}))
			.sort((a, b) => a.itemId.localeCompare(b.itemId)),
	}
}

/** The SAME benign real ledger scenario, executed under one observation mode. */
async function runScenario(mode: Mode, sessionId: string): Promise<AuthorityObservation> {
	diagnostic.mode = mode
	const store = new CountingStore(sessionsDir)
	const ledger = await TaskWorkLedgerCoordinator.open({
		sessionId,
		taskId: sessionId,
		objective: "A benign neutral documentation consistency fixture",
		completionCondition: null,
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
		kernelPath: resolveTaskWorkLedgerKernelPath(),
	})
	try {
		const kinds: string[] = []
		kinds.push(
			(
				await ledger.decompose("root", [
					{ itemId: "n-a", title: "n-a" },
					{ itemId: "n-b", title: "n-b" },
				])
			).kind,
		)
		kinds.push((await ledger.selectItem("n-a")).kind)
		kinds.push((await ledger.recordRound("n-a", "round-1")).kind)
		store.armLoseAck()
		kinds.push((await ledger.decompose("root", [{ itemId: "n-c", title: "n-c" }])).kind)
		store.clearFault()
		kinds.push((await ledger.reconcile()).kind)
		kinds.push((await ledger.decompose("root", [{ itemId: "n-d", title: "n-d" }])).kind)

		const model = ledger.model()
		const diag = observeDiagnostic(ledger.evolutionTimelineWindow("live"))
		// Independent authority observations (NOT recorder counters).
		const telemetry = projectTerminalTelemetry(model)
		const canonical = JSON.stringify({ ...telemetry, sessionId: "<normalized>", taskId: "<normalized>" })
		const writes = store.writeCount
		const reads = store.readCount
		const durableRevision = store.read(sessionId)?.revision ?? null
		return {
			kinds,
			revision: model.revision,
			authorityView: authorityView(model),
			canonical,
			durableRevision,
			writes,
			reads,
			needsReconciliation: ledger.needsReconciliation(),
			diagnostic: diag,
		}
	} finally {
		ledger.dispose()
	}
}

describe("ACT-CLINEMM-TDP-02-C3 — Q02 timeline-observation noninterference", () => {
	it("Q02: normal, unavailable and failing diagnostics leave the real authority outcome unchanged", async () => {
		diagnostic.created = 0
		const normal = await runScenario("normal", "tdp02c3-q02-normal")
		const disabled = await runScenario("disabled", "tdp02c3-q02-disabled")
		const throwRecord = await runScenario("throw_record", "tdp02c3-q02-throw-record")
		const throwFreeze = await runScenario("throw_freeze", "tdp02c3-q02-throw-freeze")

		// Positive control: the real authority really ran the operations and the
		// diagnostic dependency was constructed for every scenario.
		expect(diagnostic.created).toBeGreaterThanOrEqual(4)
		expect(normal.kinds).toEqual(["committed", "committed", "committed", "commit_failed", "committed", "committed"])
		expect(normal.revision).toBeGreaterThan(1)
		expect(normal.writes).toBeGreaterThan(0)
		expect(normal.needsReconciliation).toBe(false)

		for (const other of [disabled, throwRecord, throwFreeze]) {
			expect(other.kinds).toEqual(normal.kinds)
			expect(other.revision).toBe(normal.revision)
			expect(other.authorityView).toEqual(normal.authorityView)
			expect(other.canonical).toBe(normal.canonical)
			expect(other.durableRevision).toBe(normal.durableRevision)
			expect(other.writes).toBe(normal.writes)
			expect(other.reads).toBe(normal.reads)
			expect(other.needsReconciliation).toBe(normal.needsReconciliation)
		}

		// Diagnostic expectations: typed unavailable or an explicit gap, never an
		// authority change and never a fabricated window.
		expect(normal.diagnostic.available).toBe(true)
		expect(normal.diagnostic.coverage).toBe("complete_window")

		expect(disabled.diagnostic.available).toBe(false)
		expect(disabled.diagnostic.reason).toBe("observer_disabled")

		expect(throwRecord.diagnostic.available).toBe(true)
		expect(throwRecord.diagnostic.coverage).toBe("observer_failed")
		expect(throwRecord.diagnostic.reasons).toContain("observer_failed")

		expect(throwFreeze.diagnostic.available).toBe(false)
		expect(throwFreeze.diagnostic.reason).toBe("freeze_failed")
	})

	it("Q02: a retained-capture diagnostic failure cannot alter authority or emit a diagnostic union as timeline", async () => {
		const runRetained = async (mode: Mode, sessionId: string) => {
			diagnostic.mode = mode
			sessions.push(sessionId)
			const binding = await attachTaskWorkLedgerForStartedSession({
				sessionId,
				objective: "A benign neutral documentation consistency fixture",
				mode: "act",
				completionCondition: null,
				sessionsDir,
				workspaceRoots: [workspace],
			})
			if (!binding) throw new Error("the witness requires an attached TWL binding")
			const coordinator = binding.coordinator
			const decomposeKind = (await coordinator.decompose("root", [{ itemId: "r-a", title: "r-a" }])).kind
			const revision = coordinator.committedRevision()
			const model = coordinator.model()
			disposeTaskWorkLedgerBinding(sessionId)
			const evidence: TwlAllocationEvidence = captureTwlAllocationEvidenceForSession({
				sessionId,
				taskId: sessionId,
				capturedAt: "2026-12-20T00:00:00.000Z",
			})
			return { decomposeKind, revision, model, evidence }
		}

		const normal = await runRetained("normal", "tdp02c3-q02-retained-normal")
		const failing = await runRetained("throw_freeze", "tdp02c3-q02-retained-fail")

		// Authority unchanged.
		expect(normal.decomposeKind).toBe("committed")
		expect(failing.decomposeKind).toBe("committed")
		expect(failing.revision).toBe(normal.revision)
		expect(authorityView(failing.model)).toEqual(authorityView(normal.model))

		// Normal retained capture carries the window bound to the disposed cut.
		expect(normal.evidence.evolutionTimeline).not.toBeNull()
		expect(normal.evidence.evolutionTimeline?.available).toBe(true)
		expect(normal.evidence.evolutionTimeline?.snapshotOrigin).toBe("retained")
		expect(normal.evidence.evolutionTimeline?.snapshotRevision).toBe(normal.revision)

		// Failing freeze: explicit absent timeline + allowlisted reason, never the
		// diagnostic union in the record.
		expect(failing.evidence.evolutionTimeline).toBeNull()
		expect(failing.evidence.evolutionTimelineUnavailableReason).toBe(
			TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_FREEZE_FAILED,
		)
		expect(JSON.stringify(failing.evidence)).not.toContain('"available":false')
	})
})
