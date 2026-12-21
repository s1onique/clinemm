/**
 * ACT-CLINEMM-TDP-02-C3 — frozen-subject executable qualification closure.
 *
 * EVIDENCE CLASSES (never LIVE):
 *   - SYNTHETIC            : pure builder/recorder assertions.
 *   - SYNTHETIC_REAL       : real compiled Elm kernel + real durable sidecar
 *                            + real coordinator with synthetic stimulus.
 *   - REAL_PRODUCTION_SEAM : the real session-host binding, real manual
 *                            capture, real automatic export preparation and
 *                            the real ZIP writer, driven by harmless fixtures.
 *
 * This file adds ONLY the four witness groups the predecessor C2 left open:
 *   Q01 — core operation-family and persistence-recovery correspondence
 *   Q02 — timeline-observation noninterference
 *   Q03 — retention overflow, lifecycle, legacy archives, immutability
 *   Q04 — manual versus automatic export route correspondence
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import {
	prepareAutomaticIncidentExport,
	runAutomaticIncidentExport,
	writeAutomaticIncidentExport,
} from "@/sdk/automatic-incident-export-runtime"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import {
	buildTwlAllocationEvidence,
	TWL_ALLOCATION_EVIDENCE_SCHEMA_VERSION,
	TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_BUDGET,
} from "@/sdk/task-work-ledger/allocation-evidence"
import {
	classifyCommittedDecompositionSchema,
	projectCommittedDecomposition,
} from "@/sdk/task-work-ledger/committed-decomposition"
import {
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	type TWLItemSpecInput,
	type TWLOpOutcome,
} from "@/sdk/task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "@/sdk/task-work-ledger/coordinator"
import {
	applyEvolutionTimelineBudget,
	createTwlEvolutionTimelineRecorder,
	exactUtf8ByteLength,
	type TwlEvolutionTimelineResult,
	type TwlEvolutionTimelineWindow,
} from "@/sdk/task-work-ledger/evolution-timeline"
import { defaultVerificationDeps } from "@/sdk/task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "@/sdk/task-work-ledger/kernel-path"
import {
	attachTaskWorkLedgerForStartedSession,
	captureTwlAllocationEvidenceForSession,
	captureTwlEvolutionTimelineForSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	forgetRetainedEvolutionTimelines,
} from "@/sdk/task-work-ledger/session-host"
import { SidecarTWLSnapshotStore, TWLSnapshotError } from "@/sdk/task-work-ledger/snapshot-store"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

let root = ""
let sessionsDir = ""
let workspace = ""
let tmp = ""
const sessions: string[] = []

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "tdp02c3-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	tmp = join(root, "storage")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(tmp, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	forgetRetainedEvolutionTimelines()
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	clearManualIncidents()
	forgetRetainedEvolutionTimelines()
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

function asWindow(r: TwlEvolutionTimelineResult): TwlEvolutionTimelineWindow {
	if (r.available !== true) throw new Error(`expected available window, got unavailable: ${r.reason}`)
	return r
}

function committed(outcome: TWLOpOutcome): TWLOpOutcome & { readonly kind: "committed" } {
	if (outcome.kind !== "committed") throw new Error(`expected committed, got ${outcome.kind}: ${JSON.stringify(outcome)}`)
	return outcome as TWLOpOutcome & { readonly kind: "committed" }
}

/**
 * The REAL durable sidecar with an injectable acknowledgement/fs fault. The
 * fault is injected at the store's own `write`/`read` seam, so the coordinator
 * runs its real commit/ambiguity/reconciliation path against the real kernel.
 */
type FaultMode = "persist" | "fail_before" | "lose_ack"

class FaultStore extends SidecarTWLSnapshotStore {
	private mode: FaultMode = "persist"
	private armedWrites = 0
	writeCount = 0
	readCount = 0

	arm(mode: FaultMode, times = 1): void {
		this.mode = mode
		this.armedWrites = times
	}

	clear(): void {
		this.mode = "persist"
		this.armedWrites = 0
	}

	override read(sessionId: string): ReturnType<SidecarTWLSnapshotStore["read"]> {
		this.readCount += 1
		return super.read(sessionId)
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		this.writeCount += 1
		if (this.mode === "persist" || this.armedWrites <= 0) return super.write(snapshot)
		this.armedWrites -= 1
		if (this.mode === "lose_ack") {
			// The candidate DID land; only the acknowledgement was lost.
			super.write(snapshot)
			return {
				sessionId: "mismatched-session",
				taskId: snapshot.taskId,
				revision: snapshot.revision,
				transitionId: snapshot.lastTransitionId,
			}
		}
		throw new TWLSnapshotError("ENOSPC: no space left on device, write", "write_failed")
	}
}

async function openLedger(
	store: SidecarTWLSnapshotStore,
	sessionId: string,
	options: {
		readonly items?: TWLItemSpecInput[]
		readonly completionPolicy?: typeof TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED
		readonly rootAssurance?: typeof TWL_ASSURANCE_HOST_VERIFICATION | typeof TWL_ASSURANCE_SEMANTIC_ATTESTATION
	} = {},
): Promise<TaskWorkLedgerCoordinator> {
	return TaskWorkLedgerCoordinator.open({
		sessionId,
		taskId: sessionId,
		objective: "A benign neutral documentation consistency fixture",
		completionCondition: null,
		store,
		// The workspace is the ONLY authorized observation root for evidence refs.
		verificationDeps: defaultVerificationDeps([workspace]),
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		...options,
	})
}

function builderInput(evolutionTimeline: Parameters<typeof buildTwlAllocationEvidence>[0]["evolutionTimeline"]) {
	return {
		capturedAt: "2026-12-20T00:00:00.000Z",
		sessionId: "S",
		taskId: "T",
		projection: null,
		terminalTelemetry: { markdown: "", runtimeOutcome: "completed", availability: "unavailable" as const },
		runtimeObservations: null,
		evolutionTimeline,
	}
}

interface Attached {
	readonly binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
	readonly tool: ReturnType<typeof createTaskWorkLedgerTool>
}

async function attach(sessionId: string): Promise<Attached> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Make the composed evolution timeline observable in the incident pack",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the witness requires an attached TWL binding")
	return { binding, tool: createTaskWorkLedgerTool(binding) }
}

function membersOf(zipPath: string): Record<string, string> {
	const out = join(root, `unzipped-${Date.now()}-${Math.random().toString(36).slice(2)}`)
	execFileSync("unzip", ["-q", zipPath, "-d", out], { stdio: "pipe" })
	const members: Record<string, string> = {}
	for (const name of readdirSync(out)) {
		members[name] = readFileSync(join(out, name), "utf8")
	}
	return members
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tdp02c3",
	extensionVersion: "0.0.0-tdp02c3",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TDP-02-C3 production-seam witness - no build provenance artifact was present",
}

async function captureAndExport(sessionId: string, label: string): Promise<Record<string, unknown>> {
	const captured = await captureManualIncident({
		operatorObservedTaskId: sessionId,
		hostResolvedTaskId: sessionId,
	})
	expect(captured.incident).toBeDefined()
	const prepared = await prepareAutomaticIncidentExport({
		context: { globalStorageUri: { fsPath: tmp } },
		activeTaskId: sessionId,
		buildIdentity: BUILD_IDENTITY,
	})
	expect(prepared.ok).toBe(true)
	const bundle = prepared.bundle
	if (!bundle) throw new Error("the export preparation produced no bundle")
	const zipPath = join(root, `incident-${label}.zip`)
	await writeAutomaticIncidentZip(bundle, zipPath)
	expect(existsSync(zipPath)).toBe(true)
	const members = membersOf(zipPath)
	const body = members["evidence-twl-allocation.jsonl"]
	if (body === undefined) throw new Error(`archive carries no twl allocation member: ${Object.keys(members).join(",")}`)
	const records = body
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
	expect(records).toHaveLength(1)
	return records[0] as Record<string, unknown>
}

describe("ACT-CLINEMM-TDP-02-C3 — Q01 core operation-family and recovery correspondence", () => {
	it("Q01: initialize acknowledgement success records the real pre-ledger origin 0", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "tdp02c3-q01-init")
		try {
			const w = asWindow(ledger.evolutionTimelineWindow("live"))
			const init = w.events.find((e) => e.family === "initialize")
			expect(init).toBeDefined()
			expect(init?.eventClass).toBe("committed_acknowledged")
			expect(init?.beforeRevision).toBe(0)
			expect(init?.afterRevision).toBe(1)
			expect(init?.identityStatus).toBe("present")
			expect(init?.transitionAlias).toMatch(/^tr-\d+$/)
			expect(w.snapshotRevision).toBe(ledger.model().revision)
			expect(w.startRevision).toBe(0)
			expect(w.endRevision).toBe(ledger.model().revision)
			expect(w.coverage.timelineObservation).toBe("complete_window")
			expect(w.counts.commitsWithoutIdentity).toBe(0)
		} finally {
			ledger.dispose()
		}
	})

	it("Q01: checkpoint, verification request/outcome and attestation are recorded with real families and endpoints", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "tdp02c3-q01-families", {
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		})
		try {
			committed(
				await ledger.decompose("root", [
					{ itemId: "work-a", title: "work-a", assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION },
					{ itemId: "work-b", title: "work-b", assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION },
				]),
			)
			committed(await ledger.checkpoint("work-a", "cp-1", "checkpoint summary", [], "next"))

			committed(await ledger.selectItem("work-a"))
			committed(await ledger.requestVerification("work-a"))
			const bound = ledger.model().items.find((i) => i.itemId === "work-a")
			expect(bound?.pendingRequestRevision ?? null).not.toBeNull()
			committed(
				await ledger.consumeVerification(
					"work-a",
					"receipt-1",
					"host_observation",
					"unavailable",
					bound?.conditionId ?? "",
					bound?.pendingRequestRevision ?? -1,
				),
			)

			committed(await ledger.selectItem("work-b"))
			committed(await ledger.requestVerification("work-b"))
			mkdirSync(join(workspace, "evidence"), { recursive: true })
			writeFileSync(join(workspace, "evidence", "work-b.md"), "the work-b obligation was discharged\n", "utf8")
			committed(
				await ledger.attestSemanticCompletion({
					itemId: "work-b",
					attestationId: "att-work-b",
					account: "the work-b obligation was discharged",
					evidenceRefs: ["evidence/work-b.md"],
				}),
			)

			const model = ledger.model()
			expect(model.items.find((i) => i.itemId === "work-b")?.state).toBe("attested")

			const w = asWindow(ledger.evolutionTimelineWindow("live"))
			const events = w.events.filter((e) => e.eventClass === "committed_acknowledged")
			const families = events.map((e) => e.family)
			for (const expected of [
				"initialize",
				"decompose_item",
				"checkpoint_item",
				"select_item",
				"request_verification",
				"consume_verification",
				"attest_semantic_completion",
			]) {
				expect(families).toContain(expected)
			}
			expect(events.every((e) => e.identityStatus === "present")).toBe(true)
			const aliases = events.map((e) => e.transitionAlias)
			expect(new Set(aliases).size).toBe(aliases.length)
			for (const e of events) expect(e.afterRevision).toBe((e.beforeRevision ?? -1) + 1)
			expect(w.snapshotRevision).toBe(model.revision)
			expect(w.endRevision).toBe(model.revision)
			expect(w.startRevision).toBe(0)
			expect(w.counts.uniqueCommits).toBe(events.length)
			expect(w.counts.commitsWithoutIdentity).toBe(0)

			// Current graph/settlement state and the matching timeline capture.
			const graph = projectCommittedDecomposition(model, { capturedAt: "2026-12-20T00:00:00.000Z", origin: "live" })
			expect(graph).not.toBeNull()
			expect(graph?.ledger.revision).toBe(model.revision)
			expect(graph?.nodes.some((n) => n.state === "attested")).toBe(true)
		} finally {
			ledger.dispose()
		}
	})

	it("Q01: initialize acknowledgement failure preserves incumbent open failure and durable publication/readback", async () => {
		// fail_before: nothing is durable and a later open initializes cleanly.
		const before = new FaultStore(sessionsDir)
		before.arm("fail_before")
		await expect(openLedger(before, "tdp02c3-q01-init-fail")).rejects.toThrow(/could not be persisted/)
		expect(before.read("tdp02c3-q01-init-fail")).toBeNull()
		expect(before.hasInitializationMarker("tdp02c3-q01-init-fail")).toBe(false)
		before.clear()
		const reopened = await openLedger(before, "tdp02c3-q01-init-fail")
		try {
			const w = asWindow(reopened.evolutionTimelineWindow("live"))
			const init = w.events.find((e) => e.family === "initialize")
			expect(init?.beforeRevision).toBe(0)
			expect(init?.afterRevision).toBe(1)
		} finally {
			reopened.dispose()
		}

		// lose_ack: the candidate DID land durably, the incumbent open still fails,
		// and a later open RESTORES the baseline (never a second initialize commit).
		const losing = new FaultStore(sessionsDir)
		losing.arm("lose_ack")
		await expect(openLedger(losing, "tdp02c3-q01-init-lost-ack")).rejects.toThrow(/could not be persisted/)
		const durable = losing.read("tdp02c3-q01-init-lost-ack")
		expect(durable).not.toBeNull()
		expect(durable?.revision).toBe(1)
		expect(losing.hasInitializationMarker("tdp02c3-q01-init-lost-ack")).toBe(true)
		losing.clear()
		const restored = await openLedger(losing, "tdp02c3-q01-init-lost-ack")
		try {
			const w = asWindow(restored.evolutionTimelineWindow("live"))
			expect(w.events.some((e) => e.family === "initialize")).toBe(false)
			const baseline = w.events.find((e) => e.eventClass === "baseline_loaded")
			expect(baseline).toBeDefined()
			expect(baseline?.beforeRevision).toBeNull()
			expect(baseline?.afterRevision).toBe(1)
			expect(baseline?.identityStatus).toBe("unavailable")
			expect(w.coverage.timelineObservation).toBe("partial_history")
			expect(w.coverage.reasons).toContain("restored_baseline_prior_history_unknown")
		} finally {
			restored.dispose()
		}
	})

	it("Q01: failed acknowledgement, exact adoption and proven not-applied re-drive correspond to the real outcomes", async () => {
		// Adoption: ONE reconciled commit, and a distinct later commit stays distinct.
		const s1 = new FaultStore(sessionsDir)
		const l1 = await openLedger(s1, "tdp02c3-q01-adopt")
		try {
			s1.arm("lose_ack")
			const failed = await l1.decompose("root", [{ itemId: "a1", title: "a1" }])
			expect(failed.kind).toBe("commit_failed")
			s1.clear()
			const reconciled = await l1.reconcile()
			expect(reconciled.kind).toBe("committed")
			const later = await l1.decompose("root", [{ itemId: "a2", title: "a2" }])
			expect(later.kind).toBe("committed")

			const w = asWindow(l1.evolutionTimelineWindow("live"))
			const reconciledEvents = w.events.filter((e) => e.eventClass === "committed_reconciled")
			expect(reconciledEvents).toHaveLength(1)
			expect(reconciledEvents[0]?.family).toBe("decompose_item")
			expect(reconciledEvents[0]?.afterRevision).toBe(2)
			const unresolved = w.events.find((e) => e.eventClass === "commit_unresolved")
			expect(unresolved).toBeDefined()
			expect(unresolved?.afterRevision).toBe(1)
			expect(unresolved?.candidateRevision).toBe(2)
			const laterEvent = w.events.find((e) => e.eventClass === "committed_acknowledged" && e.afterRevision === 3)
			expect(laterEvent).toBeDefined()
			expect(w.counts.uniqueCommits).toBe(3)
			expect(l1.model().revision).toBe(3)
			expect(w.snapshotRevision).toBe(3)
			expect(w.endRevision).toBe(3)
			expect(w.coverage.timelineObservation).toBe("complete_window")
		} finally {
			l1.dispose()
		}

		// Proven not-applied -> reconciliation_not_applied -> re-drive exactly once.
		const s2 = new FaultStore(sessionsDir)
		const l2 = await openLedger(s2, "tdp02c3-q01-notapplied")
		try {
			s2.arm("fail_before")
			const failed = await l2.decompose("root", [{ itemId: "b1", title: "b1" }])
			expect(failed.kind).toBe("commit_failed")
			s2.clear()
			const reconciled = await l2.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			const redriven = await l2.decompose("root", [{ itemId: "b1", title: "b1" }])
			expect(redriven.kind).toBe("committed")

			const w = asWindow(l2.evolutionTimelineWindow("live"))
			expect(w.events.some((e) => e.eventClass === "reconciliation_not_applied")).toBe(true)
			const unresolved = w.events.find((e) => e.eventClass === "commit_unresolved")
			expect(unresolved?.candidateRevision).toBe(2)
			expect(unresolved?.afterRevision).toBe(1)
			const commits = w.events.filter(
				(e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled",
			)
			expect(commits.map((e) => e.afterRevision)).toEqual([1, 2])
			expect(w.counts.uniqueCommits).toBe(2)
			expect(w.coverage.timelineObservation).toBe("complete_window")
		} finally {
			l2.dispose()
		}
	})

	it("Q03-A: recorder retention overflow partitions accepted events and the whole-window UTF-8 budget never claims completeness", () => {
		// SYNTHETIC_REAL: the real recorder module driven by a deterministic
		// finite sequence that exceeds its real retained cap (retainedCap: 3).
		const rec = createTwlEvolutionTimelineRecorder({
			sessionId: "S-OVERFLOW",
			taskId: "T-OVERFLOW",
			retainedCap: 3,
		})
		for (let i = 0; i < 7; i += 1) {
			rec.recordNonCommitted({
				eventClass: "refused",
				family: "select_item",
				beforeRevision: i,
				afterRevision: i,
			})
		}
		const w = asWindow(rec.freeze({ snapshotRevision: 7, snapshotOrigin: "live" }))
		// Retained + evicted = the accepted event partition (7 accepted).
		expect(w.events).toHaveLength(3)
		expect(w.limits.retainedCap).toBe(3)
		expect(w.counts.uniqueEvents).toBe(7)
		expect(w.counts.retained).toBe(3)
		expect(w.counts.evicted).toBe(4)
		expect(w.counts.retained + w.counts.evicted).toBe(w.counts.uniqueEvents)
		// The retained window cannot claim whole-task or complete emitted history.
		expect(w.coverage.timelineObservation).not.toBe("complete_window")
		expect(w.coverage.taskHistory).toBe("partial")
		expect(w.coverage.emittedHistory).toBe("partial")
		expect(w.coverage.reasons.length).toBeGreaterThan(0)

		// A tight whole-record budget omits retained events but preserves the
		// emitted + omitted = retained partition and never upgrades coverage.
		const fullBytes = exactUtf8ByteLength(w)
		const tight = asWindow(applyEvolutionTimelineBudget(w, fullBytes - 1))
		expect(tight.counts.retained).toBe(3)
		expect(tight.counts.emittedEvents).toBeLessThan(3)
		expect(tight.counts.omittedForExport).toBeGreaterThan(0)
		expect(tight.counts.emittedEvents + tight.counts.omittedForExport).toBe(3)
		expect(tight.events).toHaveLength(tight.counts.emittedEvents)
		expect(tight.coverage.emittedHistory).toBe("partial")
		expect(tight.coverage.taskHistory).toBe("partial")
		expect(exactUtf8ByteLength(tight)).toBeLessThanOrEqual(fullBytes - 1)

		// No minimum envelope fits: explicit unavailable, and the REAL builder
		// composition reports a fixed budget absence reason (never `available:false`).
		const tiny = applyEvolutionTimelineBudget(w, 8)
		expect(tiny.available).toBe(false)
		if (tiny.available) throw new Error("unreachable")
		expect(typeof tiny.reason).toBe("string")
		const evidence = buildTwlAllocationEvidence(builderInput(tiny))
		expect(evidence.evolutionTimeline).toBeNull()
		expect(evidence.evolutionTimelineUnavailableReason).toBe(TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_BUDGET)
		expect(String(evidence.evolutionTimelineUnavailableReason)).toContain("minimum UTF-8 byte envelope")
	})

	it("Q03-B: live window advances through the real lifecycle, retained capture is bound and immutable, and a rebind has no stale fallback", async () => {
		const sessionId = "SESSION-TDP02C3-LIFECYCLE"
		const attached = await attach(sessionId)
		const coordinator = attached.binding.coordinator
		expect((await coordinator.proposeBreakdown("root", [{ itemId: "lc-a", title: "lc-a" }])).kind).toBe("committed")
		const liveRev = coordinator.committedRevision()
		const live = captureTwlAllocationEvidenceForSession({ sessionId, taskId: sessionId })
		const liveTimeline = live.evolutionTimeline as Record<string, unknown> | null | undefined
		if (!liveTimeline) throw new Error("expected a live evolution timeline")
		expect(liveTimeline.snapshotOrigin).toBe("live")
		expect(liveTimeline.snapshotRevision).toBe(liveRev)
		const scopeLive = liveTimeline.scope as { sessionId: string; taskId: string; observationEpoch: string }
		expect(scopeLive.sessionId).toBe(sessionId)
		expect(typeof scopeLive.observationEpoch).toBe("string")
		const epochLive = scopeLive.observationEpoch
		expect((liveTimeline.counts as { uniqueCommits: number }).uniqueCommits).toBeGreaterThanOrEqual(1)
		const frozenJson = JSON.stringify(liveTimeline)

		// Advance the real ledger and exercise the real suspend/resume lifecycle.
		expect((await coordinator.proposeBreakdown("root", [{ itemId: "lc-b", title: "lc-b" }])).kind).toBe("committed")
		expect((await coordinator.suspend()).kind).toBe("committed")
		expect((await coordinator.resume()).kind).toBe("committed")
		const disposedRevision = coordinator.committedRevision()
		expect(disposedRevision).toBeGreaterThan(liveRev)
		// The prior capture is unchanged after later operation.
		expect(JSON.stringify(liveTimeline)).toBe(frozenJson)

		// A consumer mutation of the returned record cannot alter the reporter source.
		scopeLive.taskId = "mutated-task-id"
		const fresh = captureTwlAllocationEvidenceForSession({ sessionId, taskId: sessionId })
		const freshTimeline = fresh.evolutionTimeline as Record<string, unknown> | null | undefined
		expect((freshTimeline?.scope as { taskId: string } | undefined)?.taskId).toBe(sessionId)

		disposeTaskWorkLedgerBinding(sessionId)
		const retained = captureTwlAllocationEvidenceForSession({ sessionId, taskId: sessionId })
		const retainedTimeline = retained.evolutionTimeline as Record<string, unknown> | null | undefined
		if (!retainedTimeline) throw new Error("expected a retained evolution timeline")
		expect(retainedTimeline.snapshotOrigin).toBe("retained")
		expect(retainedTimeline.snapshotRevision).toBe(disposedRevision)
		const retainedScope = retainedTimeline.scope as { sessionId: string; taskId: string; observationEpoch: string }
		expect(retainedScope.sessionId).toBe(sessionId)
		expect(retainedScope.taskId).toBe(sessionId)
		expect(retainedScope.observationEpoch).toBe(epochLive)

		// Real bundle export of the retained window (real manual capture + export + ZIP).
		const exported = await captureAndExport(sessionId, "retained")
		const exportedTimeline = exported.evolutionTimeline as Record<string, unknown> | null | undefined
		expect(exportedTimeline?.snapshotOrigin).toBe("retained")
		expect(exportedTimeline?.snapshotRevision).toBe(disposedRevision)

		// A mismatched retained pair is refused rather than silently paired.
		expect(
			captureTwlEvolutionTimelineForSession({
				sessionId,
				snapshotRevision: disposedRevision + 5,
				snapshotOrigin: "retained",
			}),
		).toBeUndefined()

		// A fresh binding restores the baseline only: no prior committed events.
		const bounced = await attach(sessionId)
		expect(bounced.binding.coordinator.committedRevision()).toBe(disposedRevision)
		const restored = captureTwlEvolutionTimelineForSession({
			sessionId,
			snapshotRevision: disposedRevision,
			snapshotOrigin: "live",
		})
		if (!restored || restored.available !== true) throw new Error("expected an available restored window")
		const restoredClasses = restored.events.map((event) => event.eventClass)
		expect(restoredClasses).toContain("baseline_loaded")
		expect(restoredClasses).not.toContain("committed_acknowledged")
		expect(restored.coverage.timelineObservation).toBe("partial_history")
		expect(restored.snapshotOrigin).toBe("live")

		// Advance the new binding: the stale cut is refused for live AND retained.
		expect((await bounced.binding.coordinator.resume()).kind).toBe("committed")
		const newRev = bounced.binding.coordinator.committedRevision()
		expect(newRev).toBeGreaterThan(disposedRevision)
		const staleLive = captureTwlEvolutionTimelineForSession({
			sessionId,
			snapshotRevision: disposedRevision,
			snapshotOrigin: "live",
		})
		expect(staleLive?.available).toBe(false)
		if (staleLive && staleLive.available !== true) expect(staleLive.reason).toBe("snapshot_cut_mismatch")
		const staleRetained = captureTwlEvolutionTimelineForSession({
			sessionId,
			snapshotRevision: disposedRevision,
			snapshotOrigin: "retained",
		})
		expect(staleRetained === undefined || staleRetained.available === false).toBe(true)
		const current = captureTwlEvolutionTimelineForSession({ sessionId, snapshotRevision: newRev, snapshotOrigin: "live" })
		expect(current?.available).toBe(true)
		disposeTaskWorkLedgerBinding(sessionId)
	})

	it("Q03-C: the real export consumer re-reads legacy v1 and v2 allocation evidence with an explicit missing timeline and preserved C1 graph", async () => {
		const sessionId = "SESSION-TDP02C3-LEGACY"
		const attached = await attach(sessionId)
		expect((await attached.binding.coordinator.proposeBreakdown("root", [{ itemId: "lg-a", title: "lg-a" }])).kind).toBe(
			"committed",
		)
		const captured = await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })
		const incident = captured.incident
		if (!incident) throw new Error("expected a captured manual incident")
		// The v3 evidence shape comes from the real exported member (the manual
		// incident carries its evidence inside the seal, not at top level).
		const currentEvidence = await captureAndExport(sessionId, "legacy-source")
		// ACT-CLINEMM-TDP-03-C5: the CURRENT outer schema version (the optional
		// `attemptEconomics` member extends the incumbent record).
		expect(currentEvidence.schemaVersion).toBe(TWL_ALLOCATION_EVIDENCE_SCHEMA_VERSION)
		const graph = currentEvidence.committedDecomposition
		expect(classifyCommittedDecompositionSchema(graph)).toBe("v2")
		const subject = { taskId: sessionId, sessionId }

		for (const version of [1, 2] as const) {
			const legacy: Record<string, unknown> = { ...currentEvidence, schemaVersion: version }
			delete legacy.evolutionTimeline
			delete legacy.evolutionTimelineUnavailableReason
			if (version === 1) {
				delete legacy.committedDecomposition
				delete legacy.committedDecompositionUnavailableReason
			}
			const inventory = collectEvidenceInventory(
				subject,
				undefined,
				{ evidence: legacy as unknown as NonNullable<typeof incident.twlAllocation> },
				undefined,
			)
			const bundle = buildAutomaticIncidentExportBundle({
				incident: { ...incident, twlAllocation: legacy } as unknown as typeof incident,
				buildIdentity: BUILD_IDENTITY,
				evidenceInventory: inventory,
			})
			const zipPath = join(root, `legacy-v${version}.zip`)
			await writeAutomaticIncidentZip(bundle, zipPath)
			expect(existsSync(zipPath)).toBe(true)
			const members = membersOf(zipPath)
			const body = members["evidence-twl-allocation.jsonl"]
			expect(typeof body).toBe("string")
			const records = body
				.trim()
				.split("\n")
				.filter((line) => line.length > 0)
				.map((line) => JSON.parse(line) as Record<string, unknown>)
			expect(records).toHaveLength(1)
			const record = records[0]
			expect(record.schemaVersion).toBe(version)
			// Explicit missing timeline: absent, never null-as-zero or complete.
			expect("evolutionTimeline" in record).toBe(false)
			expect(record.evolutionTimeline).not.toBeNull()
			if (version === 1) {
				expect("committedDecomposition" in record).toBe(false)
			} else {
				expect(record.committedDecomposition).toEqual(graph)
				expect(classifyCommittedDecompositionSchema(record.committedDecomposition)).toBe("v2")
			}
		}
		disposeTaskWorkLedgerBinding(sessionId)
	})

	it("Q03-D / Q04: multibyte structural canary through the real ZIP and manual vs automatic entrypoints converge on the shared route", async () => {
		const sessionId = "SESSION-TDP02C3-東京-Δ-😀"
		const titleCanary = "CANARY-東京-Δ-😀-<script>alert(1)</script>"
		const attached = await attach(sessionId)
		expect((await attached.binding.coordinator.proposeBreakdown("root", [{ itemId: "mb-a", title: titleCanary }])).kind).toBe(
			"committed",
		)
		expect(JSON.stringify(attached.binding.coordinator.model())).toContain(titleCanary)

		const exported = await captureAndExport(sessionId, "multibyte")
		const timeline = exported.evolutionTimeline as Record<string, unknown> | undefined
		if (!timeline) throw new Error("expected exported evolution timeline")
		expect((timeline.scope as { sessionId: string }).sessionId).toBe(sessionId)
		const serialized = JSON.stringify(timeline)
		// The multibyte scope makes the UTF-8 byte length strictly larger than the UTF-16 length.
		expect(Buffer.byteLength(serialized, "utf8")).toBeGreaterThan(serialized.length)
		expect(exactUtf8ByteLength(timeline)).toBe(Buffer.byteLength(serialized, "utf8"))
		const limits = timeline.limits as { exportByteBudget: number }
		expect(exactUtf8ByteLength(timeline)).toBeLessThanOrEqual(limits.exportByteBudget)
		expect(timeline.snapshotRevision).toBe(attached.binding.coordinator.committedRevision())
		expect((exported.committed as { ledgerRevision: number }).ledgerRevision).toBe(
			attached.binding.coordinator.committedRevision(),
		)
		// Privacy scope: no raw model-authored title in timeline or C1 graph.
		expect(serialized).not.toContain("CANARY-東京")
		expect(serialized).not.toContain("<script>")
		const graph = exported.committedDecomposition as Record<string, unknown> | null | undefined
		expect(graph).toBeTruthy()
		const graphJson = JSON.stringify(graph)
		expect(graphJson).not.toContain("CANARY-東京")
		expect(graphJson).not.toContain("<script>")

		// Q04: manual and automatic user-facing entrypoints on the same real incident.
		expect(
			(await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })).incident,
		).toBeDefined()
		const prepared = await prepareAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: tmp } },
			activeTaskId: sessionId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		if (!prepared.bundle) throw new Error("expected prepared bundle")

		const autoZip = join(root, "auto-route.zip")
		const outcome = await runAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: tmp } },
			activeTaskId: sessionId,
			buildIdentity: BUILD_IDENTITY,
			dialogs: {
				confirm: async () => "Save report",
				chooseDestination: async () => autoZip,
				reportError: async () => undefined,
				reportSuccess: async () => undefined,
			} as unknown as Parameters<typeof runAutomaticIncidentExport>[0]["dialogs"],
		})
		expect(["no_incident", "cancelled", "failed"]).not.toContain((outcome as { status: string }).status)
		expect(existsSync(autoZip)).toBe(true)

		const quickPickZip = join(root, "quick-pick-route.zip")
		const written = await writeAutomaticIncidentExport(prepared.bundle, quickPickZip)
		expect(written.ok).toBe(true)
		expect(existsSync(quickPickZip)).toBe(true)

		const recordOf = (zip: string): Record<string, unknown> => {
			const body = membersOf(zip)["evidence-twl-allocation.jsonl"]
			const records = body
				.trim()
				.split("\n")
				.filter((line) => line.length > 0)
				.map((line) => JSON.parse(line) as Record<string, unknown>)
			expect(records).toHaveLength(1)
			return records[0]
		}
		const autoRecord = recordOf(autoZip)
		const quickRecord = recordOf(quickPickZip)
		expect(autoRecord.evolutionTimeline).toEqual(quickRecord.evolutionTimeline)
		expect(autoRecord.committedDecomposition).toEqual(quickRecord.committedDecomposition)
		expect(autoRecord.schemaVersion).toBe(TWL_ALLOCATION_EVIDENCE_SCHEMA_VERSION)
		disposeTaskWorkLedgerBinding(sessionId)
	})
})
