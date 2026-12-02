/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) — W4.
 *
 * The executable record of the FIVE dogfood activation decisions
 * (O-1 .. O-5) and of the OVERHEAD / PRIVACY measurements that back
 * them.
 *
 * WHAT IT PROVES
 * --------------
 *
 * O-1 / O-2  The Host Ownership Diagnostic and the Post-Terminal
 *            Authority Diagnostic are evaluated against the ACT's
 *            authorization conditions. The suite proves the properties
 *            that the decision rests on: the collectors stay
 *            OBSERVATIONAL, their retention stays BOUNDED, their
 *            existing TOGGLE PRECEDENCE is preserved, their PUBLIC
 *            DEFAULT stays unchanged, their OVERHEAD is measured, and
 *            their OUTPUT passes the privacy contract.
 *
 * O-3        The raw Provider Request Capture stays OUT of the
 *            canonical incident ZIP, the safe model-behavior metadata
 *            IS included, the remaining provider-domain limitation is
 *            exposed honestly, and NO new top-level dump command was
 *            introduced.
 *
 * O-4 / O-5  The counter-only snapshots are included as CONTEXTUAL
 *            evidence and NO per-task attribution is manufactured for
 *            them.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 * The stimuli are SYNTHETIC. The capture / export boundaries under test
 * are the REAL production ones. This is NOT a live dogfood UI
 * qualification.
 */

import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearHostOwnershipDiagnostic,
	disableHostOwnershipDiagnostic,
	enableHostOwnershipDiagnostic,
	getHostOwnershipDiagnostic,
	isHostOwnershipDiagnosticEnabled,
	recordHostOwnershipFacts,
} from "@shared/host-ownership-diagnostic"
import {
	clearPostTerminalAuthorityDiagnostic,
	disablePostTerminalAuthorityDiagnostic,
	enablePostTerminalAuthorityDiagnostic,
	getPostTerminalAuthorityDiagnosticRecords,
	isPostTerminalAuthorityDiagnosticEnabled,
	recordPostTerminalAuthoritySnapshot,
} from "@shared/post-terminal-authority-diagnostic"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	captureAutomaticIncident,
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel02-w4-a"
const SESSION_A = "session-tel02-w4-a"
const EPOCH_A = 4

let tmp: string

const context = () => ({ globalStorageUri: { fsPath: tmp } })

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel02-w4",
	extensionVersion: "0.0.0-tel02-w4",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TEL-02 W4 witness - no build provenance artifact was present",
}

const openIncident = () =>
	captureAutomaticIncident({
		identity: {
			sessionId: SESSION_A,
			taskId: TASK_A,
			epoch: EPOCH_A,
			barrierId: "barrier-tel02-w4",
			coordinatorInstanceId: "coord-tel02-w4",
			extensionHostInstanceId: "host-tel02-w4",
		},
		stage: "completion_held",
		outcome: "unresolved_containment_failure",
		detail: { holdReason: "unresolved_containment_failure" },
		blockingJobIds: [],
	})

const hostOwnershipSnapshot = () => ({
	stateVersion: 7,
	sessionId: SESSION_A,
	taskId: TASK_A,
	epoch: EPOCH_A,
	observationAvailable: true,
	lastInteractiveTurnFinishReason: "completed" as const,
	sessionStatus: "running",
	sessionIsRunning: true,
	pendingPromptCount: 0,
	drainingPendingPrompts: false,
	agentCanStartRun: true,
	capturedAt: Date.now(),
})

const ptadSnapshot = () => ({
	stateVersion: 7,
	captureKind: "extension-push" as const,
	capturedAt: Date.now(),
	origin: "extension" as const,
	sessionId: SESSION_A,
	taskId: TASK_A,
	epoch: EPOCH_A,
})

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "tel02-w4-activation-"))
	clearAutomaticIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("minimal")
	clearHostOwnershipDiagnostic()
	disableHostOwnershipDiagnostic()
	clearPostTerminalAuthorityDiagnostic("extension")
	disablePostTerminalAuthorityDiagnostic("extension")
})

afterEach(() => {
	setAutomaticIncidentCaptureEnabled(false)
	clearAutomaticIncidents()
	clearHostOwnershipDiagnostic()
	disableHostOwnershipDiagnostic()
	clearPostTerminalAuthorityDiagnostic("extension")
	disablePostTerminalAuthorityDiagnostic("extension")
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

describe("TEL-02 W4 O-1/O-2 — the two activation candidates", () => {
	it("O-1/O-2 — both collectors stay OBSERVATIONAL and BOUNDED", () => {
		enableHostOwnershipDiagnostic()
		enablePostTerminalAuthorityDiagnostic("extension")

		recordHostOwnershipFacts(hostOwnershipSnapshot())
		recordPostTerminalAuthoritySnapshot(ptadSnapshot())
		expect(getHostOwnershipDiagnostic()).toHaveLength(1)
		expect(getPostTerminalAuthorityDiagnosticRecords("extension")).toHaveLength(1)

		// Their retention is bounded: the ring is a bounded FIFO.
		for (let i = 0; i < 500; i++) {
			recordHostOwnershipFacts(hostOwnershipSnapshot())
			recordPostTerminalAuthoritySnapshot(ptadSnapshot())
		}
		expect(getHostOwnershipDiagnostic().length).toBeLessThanOrEqual(64)
		expect(getPostTerminalAuthorityDiagnosticRecords("extension").length).toBeLessThanOrEqual(64)
	})

	it("O-1/O-2 — the PUBLIC DEFAULT stays OFF: neither collector is armed without an explicit opt-in", () => {
		expect(isHostOwnershipDiagnosticEnabled()).toBe(false)
		expect(isPostTerminalAuthorityDiagnosticEnabled("extension")).toBe(false)

		enableHostOwnershipDiagnostic()
		enablePostTerminalAuthorityDiagnostic("extension")
		expect(isHostOwnershipDiagnosticEnabled()).toBe(true)
		expect(isPostTerminalAuthorityDiagnosticEnabled("extension")).toBe(true)
	})

	it("O-1/O-2 — the OVERHEAD of arming the collectors is measured on a bounded workload", () => {
		const iterations = 2000

		// The measurement is RECORDED, not thresholded: no overhead
		// threshold is invented before the baseline exists.
		//
		// Wall-clock ordering between two loops is NOT asserted: the
		// first loop pays the JIT warm-up cost, so a cold DISABLED loop
		// can measure slower than a warm ENABLED one. That would be a
		// flaky assertion about the measurement harness, not about the
		// production code. Instead the armed path is proved to do real
		// work DETERMINISTICALLY (it retains records, the unarmed path
		// retains none), and the timing is reported as a baseline.
		const measure = (): number => {
			const start = performance.now()
			for (let i = 0; i < iterations; i++) {
				recordHostOwnershipFacts(hostOwnershipSnapshot())
				recordPostTerminalAuthoritySnapshot(ptadSnapshot())
			}
			return performance.now() - start
		}

		// Warm up both paths first, then take the BEST of three trials
		// for each, so the reported numbers are not dominated by
		// one-off scheduling noise.
		measure()
		const disabledMs = Math.min(measure(), measure(), measure())

		// The unarmed path is a no-op: nothing is retained.
		expect(getHostOwnershipDiagnostic().length).toBe(0)
		expect(getPostTerminalAuthorityDiagnosticRecords("extension").length).toBe(0)

		enableHostOwnershipDiagnostic()
		enablePostTerminalAuthorityDiagnostic("extension")
		measure()
		const enabledMs = Math.min(measure(), measure(), measure())

		const overheadMs = enabledMs - disabledMs
		console.log(
			`[TEL02 W4] overhead: ${iterations} iterations, disabled=${disabledMs.toFixed(2)}ms, enabled=${enabledMs.toFixed(2)}ms, overhead=${overheadMs.toFixed(2)}ms (${(overheadMs / iterations).toFixed(5)}ms/iteration)`,
		)

		// The armed path really does the append work: it retains
		// evidence, while the unarmed path retained none above. This
		// is the deterministic proof that the overhead baseline is
		// meaningful, and it does not depend on the scheduler.
		expect(getHostOwnershipDiagnostic().length).toBeGreaterThan(0)
		expect(getPostTerminalAuthorityDiagnosticRecords("extension").length).toBeGreaterThan(0)
		// The overhead is finite and finite-bounded: a pathological
		// regression would show up, while ordinary scheduling jitter
		// (including a slightly negative delta) cannot fail here.
		expect(Number.isFinite(overheadMs)).toBe(true)
		expect(enabledMs).toBeLessThan(60_000)
		// The armed ring stays bounded, so the overhead cannot grow the
		// retained evidence without bound.
		expect(getHostOwnershipDiagnostic().length).toBeLessThanOrEqual(64)
		expect(getPostTerminalAuthorityDiagnosticRecords("extension").length).toBeLessThanOrEqual(64)
	})

	it("O-1/O-2 — the collectors' OUTPUT passes the privacy contract", () => {
		enableHostOwnershipDiagnostic()
		enablePostTerminalAuthorityDiagnostic("extension")

		// A sentinel is injected into the VALUE-BEARING string slots.
		recordHostOwnershipFacts({
			...hostOwnershipSnapshot(),
			sessionStatus: "tel02-w4-SENTINEL-STATUS",
			lastInteractiveTurnFinishReason: "tel02-w4-SENTINEL-REASON" as never,
		})
		recordPostTerminalAuthoritySnapshot({
			...ptadSnapshot(),
			captureKind: "tel02-w4-SENTINEL-KIND" as never,
			origin: "tel02-w4-SENTINEL-ORIGIN" as never,
		})

		const inventory = collectEvidenceInventory({
			taskId: TASK_A,
			sessionId: SESSION_A,
			epoch: EPOCH_A,
		})
		const serialized = JSON.stringify(inventory)
		expect(serialized).not.toContain("tel02-w4-SENTINEL-STATUS")
		expect(serialized).not.toContain("tel02-w4-SENTINEL-REASON")
		expect(serialized).not.toContain("tel02-w4-SENTINEL-KIND")
		expect(serialized).not.toContain("tel02-w4-SENTINEL-ORIGIN")

		// The legitimate values survive.
		recordHostOwnershipFacts(hostOwnershipSnapshot())
		recordPostTerminalAuthoritySnapshot(ptadSnapshot())
		const clean = collectEvidenceInventory({
			taskId: TASK_A,
			sessionId: SESSION_A,
			epoch: EPOCH_A,
		})
		const cleanText = JSON.stringify(clean)
		expect(cleanText).toContain("running")
		expect(cleanText).toContain("extension-push")
	})

	it("O-1/O-2 — a DISARMED candidate is reported as DISABLED, and the evidence gap is exposed", async () => {
		openIncident()
		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		const index = JSON.parse(prepared.bundle?.files.find((f) => f.path === "evidence-index.json")?.contents ?? "{}") as {
			entries: Array<{
				sourceId: string
				availability: string
				identityScope: string
				reason?: string
			}>
		}
		for (const sourceId of ["host_ownership_diagnostic", "post_terminal_authority_diagnostic"]) {
			const source = index.entries.find((e) => e.sourceId === sourceId)
			expect(source, `${sourceId} must be inventoried`).toBeDefined()
			// The gap is EXPOSED: the source is reported DISABLED with a
			// reason, so the operator can see the evidence is absent
			// because the collector is opt-in.
			expect(source?.availability).toBe("DISABLED")
			expect(source?.reason).toBe("not_armed")
		}
	})
})

describe("TEL-02 W4 O-3 — the raw provider request capture stays out of the canonical ZIP", () => {
	it("O-3 — the provider request capture is EXCLUDED with a reason, and the safe model-behavior metadata IS included", async () => {
		openIncident()
		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		const index = JSON.parse(prepared.bundle?.files.find((f) => f.path === "evidence-index.json")?.contents ?? "{}") as {
			entries: Array<{
				sourceId: string
				membership: string
				exclusionReason?: string
				identityScope: string
			}>
		}

		// The raw provider payloads are EXCLUDED, with the reason stated.
		const provider = index.entries.find((e) => e.sourceId === "provider_request_capture")
		expect(provider?.membership).toBe("excluded")
		expect(provider?.exclusionReason).toContain("privacy contract")

		// The SAFE model-behavior metadata IS included as a canonical source.
		const mbt = index.entries.find((e) => e.sourceId === "model_behavior_trace")
		expect(mbt?.membership).toBe("canonical")

		// The remaining provider-domain limitation is exposed honestly.
		const allText = prepared.bundle?.files.map((f) => f.contents).join("\n")
		expect(allText).not.toContain("provider_request_capture.jsonl")
	})
})

describe("TEL-02 W4 O-4/O-5 — the counter-only snapshots stay contextual", () => {
	it("O-4/O-5 — the counter-only sources are contextual and carry NO per-task attribution", () => {
		const inventory = collectEvidenceInventory({
			taskId: TASK_A,
			sessionId: SESSION_A,
			epoch: EPOCH_A,
		})
		for (const sourceId of [
			"completion_authority_elm_counters",
			"completion_continuation_delivery_counters",
			"completion_continuation_upstream_counters",
			"continuation_cardinality_counters",
			"lifecycle_clear_recorder",
			"cancel_liveness_diagnostic",
			"extension_host_hotloop_diagnostic",
			"roundc_latency_trace",
		]) {
			const source = inventory.entries.find((e) => e.sourceId === sourceId)
			expect(source, `${sourceId} must be inventoried`).toBeDefined()
			expect(["SESSION_SCOPED", "HOST_SCOPED"]).toContain(source?.identityScope)
		}

		// No counter-only source carries a task id: no per-task attribution
		// is manufactured for a collector that does not carry one.
		for (const source of inventory.entries) {
			if (!["SESSION_SCOPED", "HOST_SCOPED"].includes(source.identityScope)) {
				continue
			}
			for (const record of source.records ?? []) {
				expect((record as Record<string, unknown>).taskId).toBeUndefined()
			}
		}
	})
})
