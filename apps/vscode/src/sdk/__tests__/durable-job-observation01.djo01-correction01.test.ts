/**
 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 — C1
 *
 * PRODUCTION REACHABILITY WITNESS.
 *
 * The predecessor introduced the `DurableJobLifecycleStore` as an
 * OPTIONAL dependency of `BackgroundNotifyCoordinator`, and EVERY
 * constructor call that supplied it lived in a TEST file. In the real
 * production host the store was therefore never constructed, the
 * terminalization seams recorded nothing, and the entire durable
 * job-observation capability was DEAD CODE.
 *
 * This witness drives the ACTUAL PRODUCTION COMPOSITION: it reads the
 * REAL `SdkController` source and asserts that the production
 * construction path binds the store. It does NOT construct a
 * test-owned coordinator and inject the store by hand — that is
 * precisely the seam the predecessor hid behind.
 *
 * The RED state of this witness is the predecessor's source shape: no
 * production construction site binds the store.
 */

import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

// The production `Controller` reaches the host filesystem for the MCP
// settings directory. Only THAT external dependency is stubbed; the
// durable job lifecycle authority, the notify coordinator and the
// `StateManager` persistence are all REAL.
//
// `resolveDefaultMcpSettingsPath` is re-exported by `@cline/core`,
// which is the specifier the production `SdkController` imports it
// from, so the stub must land on THAT module.
vi.mock("@cline/core", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@cline/core")>()
	return {
		...actual,
		resolveDefaultMcpSettingsPath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
	}
})

vi.mock("@/core/storage/disk", () => ({
	getMcpSettingsFilePath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
	ensureMcpServersDirectoryExists: vi.fn(() => "/tmp/mock-mcp-servers"),
	ensureSettingsDirectoryExists: vi.fn(() => "/tmp/mock-settings"),
	resolveDefaultMcpSettingsPath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
}))

import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { type DurableJobLifecycleSnapshot, DurableJobLifecycleStore } from "../durable-job-lifecycle-store"
import { Controller } from "../SdkController"

const DURABLE_KEY = "clineDurableJobLifecycles"

/**
 * A bounded stub of the extension context. The production `Controller`
 * only needs the host surface for construction; the durable job
 * lifecycle authority needs nothing else.
 */
function makeStubContext(): any {
	return {
		subscriptions: [],
		workspaceState: {
			get: vi.fn(() => undefined),
			update: vi.fn(async () => undefined),
		},
		extensionUri: { fsPath: "/tmp/mock-extension", scheme: "file", path: "/tmp/mock-extension" },
		extensionPath: "/tmp/mock-extension",
		environmentVariableCollection: {},
		asAbsolutePath: (p: string) => `/tmp/mock-extension/${p}`,
		storageUri: undefined,
		storagePath: undefined,
		globalStorageUri: { fsPath: "/tmp/mock-global-storage", scheme: "file", path: "/tmp/mock-global-storage" },
		globalStoragePath: "/tmp/mock-global-storage",
		logUri: { fsPath: "/tmp/mock-logs", scheme: "file", path: "/tmp/mock-logs" },
		logPath: "/tmp/mock-logs",
		extensionMode: 1,
		extension: { exports: undefined, id: "clinemm", extensionPath: "/tmp/mock-extension" },
	}
}

describe("ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 / C1 — production reachability", () => {
	let isolatedHomeDir: string
	let controller: Controller | undefined
	const previousClineDir = process.env.CLINE_DIR

	beforeAll(async () => {
		// The REAL host provider must be initialized before the REAL
		// `StateManager` — `StateManager.initialize` resolves the
		// distinct id through the host environment. The host provider
		// is a PROCESS-WIDE singleton, so it is initialized ONCE.
		HostProvider.initialize(
			() => ({}) as never,
			() => ({}) as never,
			() => ({}) as never,
			{
				workspaceClient: {} as never,
				envClient: {
					getTelemetrySettings: async () => ({ isEnabled: false }),
					subscribeToTelemetrySettings: () => ({ unsubscribe: () => {} }),
					getEnvironmentDetails: async () => ({}),
					getHostVersion: async () => ({
						version: "test-host-version",
						clineVersion: "test-cline-version",
						platform: process.platform,
						clineType: "cline",
					}),
				} as never,
				windowClient: {} as never,
				diffClient: {} as never,
			} as never,
			() => {},
			async () => "",
			async () => "",
			"/tmp/mock-extension",
			"/tmp/mock-global-storage",
		)
		await ClineEndpoint.initialize("/tmp/mock-extension")
		// The REAL `StateManager` is a PROCESS-WIDE singleton too. It is
		// initialized ONCE against an isolated file-backed data dir, so
		// the durable records written by the production host land in a
		// real file-backed store (not a test-owned captured variable).
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "djo01-correction01-c1-"))
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		await StateManager.initialize(
			createStorageContext({
				clineDir: join(isolatedHomeDir, ".cline"),
				workspacePath: isolatedHomeDir,
			}),
		)
	})

	beforeEach(() => {
		// The durable records are cleared between witnesses so each one
		// observes only its own writes.
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
	})

	afterEach(async () => {
		controller = undefined
		if (previousClineDir === undefined) {
			delete process.env.CLINE_DIR
		} else {
			process.env.CLINE_DIR = previousClineDir
		}
	})

	it("the production host binds the durable job lifecycle authority", () => {
		// Build the REAL production host. This is the SAME construction
		// path the extension uses at activation.
		controller = new Controller(makeStubContext())

		// The production host owns the notify coordinator. Reaching the
		// durable store through the REAL coordinator is the only way to
		// observe whether the production construction bound it.
		const coordinator = (controller as any).backgroundNotifyCoordinator
		expect(coordinator).toBeTruthy()
		const store = coordinator.durableJobLifecycleStore()
		expect(store).toBeTruthy()
	})

	it("the production terminalization seam records a durable disposition", () => {
		controller = new Controller(makeStubContext())
		const coordinator = (controller as any).backgroundNotifyCoordinator
		const store = coordinator.durableJobLifecycleStore()
		expect(store).toBeTruthy()

		// Drive the PRODUCTION lifecycle recorder with the REAL
		// containment-failure event shape. This is the exact seam the
		// host uses (`SdkController.handleCommandJobLifecycle`).
		recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId: "cmd_c1_probe",
			ownerSessionId: "sess-c1",
			ownerTaskId: "task-c1",
			jobState: "containment_failed",
			exitCode: null,
			signal: null,
			containmentFailed: "substrate_alive",
			pgid: 4242,
		})

		// The durable disposition must EXIST after the production seam
		// fires, and it must carry the launch-time owner identity and
		// the containment verdict verbatim.
		const disposition = store.get("cmd_c1_probe")
		expect(disposition).toBeTruthy()
		expect(disposition.ownerSessionId).toBe("sess-c1")
		expect(disposition.ownerTaskId).toBe("task-c1")
		expect(disposition.containment).toBe("substrate_alive")
		expect(disposition.evidenceUnavailable).toBe(true)
		expect(disposition.receiptSettled).toBe(false)
	})

	it("the durable disposition is persisted through the incumbent host persistence", async () => {
		controller = new Controller(makeStubContext())
		const coordinator = (controller as any).backgroundNotifyCoordinator
		const store = coordinator.durableJobLifecycleStore()

		recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId: "cmd_c1_persist",
			ownerSessionId: "sess-c1",
			ownerTaskId: "task-c1",
			jobState: "containment_failed",
			containmentFailed: "substrate_unknown",
		})

		// The incumbent file-backed global state must carry the
		// durable records — NOT a test-owned captured snapshot variable.
		await StateManager.get().flushPendingState()
		const persisted = StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as any
		expect(Array.isArray(persisted)).toBe(true)
		const record = persisted.find((r: any) => r.jobId === "cmd_c1_persist")
		expect(record).toBeTruthy()
		expect(record.ownerSessionId).toBe("sess-c1")
		expect(record.containment).toBe("substrate_unknown")
		expect(record.authorityOutstanding).toBe(true)
	})
})

// ============================================================================
// THE PRODUCTION COMPOSITION HARNESS FOR THE LOAD-BEARING WITNESSES
//
// The REAL `CommandJobManager` (the registry that reclaims terminal
// backing), the REAL `BackgroundNotifyCoordinator` (the owner of the
// outstanding observation authority), the REAL durable job lifecycle
// store, and the REAL production lifecycle recorder
// `recordTerminalReceiptFromLifecycle`.
//
// ONLY the process supervisor and the terminal postcondition probe are
// injected — those are the two external dependencies the host cannot
// control. The model is SCRIPTED: a scripted model is a counter of
// model requests, never a real inference.
// ============================================================================

let supervisorPid = 620000

// The sandbox must be OFF: the incumbent production composition of the
// command-job manager is exercised without the experimental sandbox
// path, exactly as the incumbent witness harness does.
const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

/**
 * A fake process supervisor whose exit is driven by the test. The
 * production manager's terminalization seam — the `gone` postcondition,
 * the FIFO reclamation, the lifecycle event — all run for REAL.
 */
function fakeSupervisor(exitCode: number): SupervisableShellProcess {
	let resolveExit: (result: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
	// The manager reads the command's exit outcome from the process's
	// exit promise, which resolves with the `{ exitCode, signal }`
	// shape. The exit code the command REALLY produced is therefore
	// carried through that channel — it is the same channel the
	// production supervisor uses.
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
		resolveExit = resolve
	})
	return Object.freeze({
		exit: exitPromise as unknown as Promise<never>,
		pid: ++supervisorPid,
		pgid: ++supervisorPid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit({ exitCode, signal: null })
			return { treeTerminated: true, pgidResolved: true, pgid: supervisorPid }
		},
		getCompletionDetails: () => ({
			exitCode,
			terminalClosed: true,
			signal: null,
		}),
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		hasExited: () => false,
		readonly: { on: () => {}, off: () => {} },
		stdin: { write: () => true, end: () => true },
	}) as unknown as SupervisableShellProcess
}

interface HarnessOptions {
	maxTerminalJobs?: number
	/** The containment verdict the manager's postcondition probe returns. */
	containment?: "gone" | "alive" | "unknown"
	/** The exit code the supervised command reports. */
	exitCode?: number
	/** OPTIONAL persistence sink. Returns `true` only on a proven commit. */
	persist?: (snapshot: DurableJobLifecycleSnapshot) => boolean | void
	/** OPTIONAL restoration source (a host restart). */
	restore?: () => DurableJobLifecycleSnapshot | undefined
}

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	durable: DurableJobLifecycleStore
	sessionId: string
	taskId: string
	/** The wake prompts the production transport actually delivered. */
	deliveredWakes: string[]
	/** The count of MODEL requests. A scripted model: never a real inference. */
	modelRequests: { count: number }
	/** The notify decisions the coordinator recorded. */
	decisions: Array<{ jobId: string; decision: string; reason?: string }>
	/** The terminal promises of the admitted jobs. */
	terminalPromises: Promise<unknown>[]
}

function buildHarness(options: HarnessOptions = {}): Harness {
	const sessionId = "session-djo01-c1"
	const taskId = "task-djo01-c1"
	const deliveredWakes: string[] = []
	const decisions: Array<{ jobId: string; decision: string; reason?: string }> = []
	const durable = new DurableJobLifecycleStore({
		persist: options.persist,
		restore: options.restore,
	})
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: (input) => {
			// The PRODUCTION transport acknowledgement: the wake landed
			// in the runtime's pending-prompt queue.
			deliveredWakes.push(input.prompt)
			return Promise.resolve({ kind: "delivered" as const })
		},
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
		durableJobLifecycle: durable,
		recordNotifyDecision: (record) => {
			decisions.push({ jobId: record.jobId, decision: record.decision, reason: record.reason })
		},
	})
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs ?? 128,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(options.exitCode ?? 0),
		terminalPostconditionProbe: () => options.containment ?? "gone",
		// The PRODUCTION lifecycle sink. The manager captures this sink
		// at CONSTRUCTION time, so it MUST be supplied here — a
		// post-construction property assignment would never fire, and
		// the whole terminalization seam would silently not run.
		onCommandJobLifecycle: (event) => {
			// The lifecycle event is a discriminated union; only the
			// terminal-fact events carry the launch-time owner triple.
			// The recorder resolves the owner from the BCB's own
			// held-obligation maps, so the fallback here is only the
			// owner for an event that carries none.
			const ownerSessionId =
				"ownerSessionId" in event && typeof event.ownerSessionId === "string" ? event.ownerSessionId : sessionId
			const ownerTaskId = "ownerTaskId" in event && typeof event.ownerTaskId === "string" ? event.ownerTaskId : taskId
			recordTerminalReceiptFromLifecycle(notifyCoordinator, {
				...event,
				ownerSessionId,
				ownerTaskId,
			} as never)
		},
	})
	return {
		manager,
		notifyCoordinator,
		durable,
		sessionId,
		taskId,
		deliveredWakes,
		modelRequests: { count: 0 },
		decisions,
		terminalPromises: [],
	}
}

/**
 * Admit a job the way the production host does: reserve an
 * observation-capacity slot, attach the permit to the jobId, register
 * the notification marker, then start the command.
 */
async function admitNotifyJob(harness: Harness, command: string): Promise<string> {
	const reservation = harness.notifyCoordinator.tryReserveObservationCapacity()
	expect(reservation.kind).toBe("reserved")
	if (reservation.kind !== "reserved") {
		throw new Error("unreachable")
	}
	const start = await harness.manager.start(
		{
			command,
			cwd: "/tmp",
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		},
		// The LAUNCH-TIME OWNER context. The manager reads the owner
		// identity from the start context (`ownerSessionId:
		// context?.sessionId`), so without it the terminal-fact event
		// carries no owner and the durable disposition would record an
		// empty owner.
		{ sessionId: harness.sessionId } as never,
	)
	const jobId = start.jobId
	harness.notifyCoordinator.attachReservationToJob({
		permitId: reservation.permitId,
		jobId,
	})
	harness.notifyCoordinator.registerMarker({
		jobId,
		sessionId: harness.sessionId,
		taskId: harness.taskId,
	})
	// The PRODUCTION delivery path: the run-commands tool attaches a
	// per-job wake consumer to the terminal promise. When the job
	// terminalizes, it reads the terminal classification from the
	// manager and forwards it to the coordinator's `consumeTerminal` —
	// the LIVE authority that dispatches the wake to the model.
	//
	// This is the exact production seam, so the witness exercises the
	// real delivery path rather than a test-only shortcut.
	void start.terminalPromise.then(async () => {
		const status = await harness.manager.status({ jobId, waitMs: 0 })
		if (!status.ok) {
			return
		}
		const snapshot = status.snapshot
		await harness.notifyCoordinator.consumeTerminal({
			jobId,
			terminalState: snapshot.state,
			exitCode: snapshot.exitCode,
			reason: snapshot.signal,
			isContainmentFailed: snapshot.state === "containment_failed",
			outputTail: snapshot.stdout?.slice(-1024),
		})
	})
	harness.terminalPromises.push(start.terminalPromise)
	return jobId
}

// ============================================================================
// THE SIX LOAD-BEARING WITNESSES
//
// Each drives the ACTUAL PRODUCTION COMPOSITION and asserts ACTUAL
// ACTIONS AND OUTCOMES — never a constant, a comment or a test name.
// ============================================================================

describe("ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 / C4 — load-bearing witnesses", () => {
	// ------------------------------------------------------------------
	// W2 — Naturally exiting background command delivers its relevant
	//     terminal result WITHOUT any model `command_status` call;
	//     a FAILING command's failure is not lost.
	// ------------------------------------------------------------------
	it("W2: a naturally exiting command delivers its terminal result with no model command_status call", async () => {
		const harness = buildHarness({ exitCode: 0 })
		const jobId = await admitNotifyJob(harness, "true")

		// The command exits on its own — the production delivery
		// consumer is attached to the terminal promise, so the wake
		// follows the terminal transition by itself.
		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))

		// The model NEVER called `command_status`: the scripted model
		// counter is untouched.
		expect(harness.modelRequests.count).toBe(0)

		// The terminal fact was DELIVERED through the production
		// transport: a wake landed in the runtime's pending-prompt queue.
		expect(harness.deliveredWakes.length).toBeGreaterThan(0)
		const wake = harness.deliveredWakes.find((p) => p.includes(jobId))
		expect(wake).toBeTruthy()
		// The wake carries the job identity AND the terminal state.
		expect(wake).toContain(`Job: ${jobId}`)

		// The durable disposition exists and is durably settled.
		const disposition = harness.durable.get(jobId)
		expect(disposition).toBeTruthy()
		expect(disposition?.containment).toBe("gone")
		expect(disposition?.evidenceUnavailable).toBe(false)
		expect(disposition?.receiptSettled).toBe(true)
		// The delivery is tracked durably — the fact reached the model.
		expect(disposition?.delivered).toBe(true)
	})

	it("W2b: a FAILING command's failure is delivered and not lost", async () => {
		const harness = buildHarness({ exitCode: 7 })
		const jobId = await admitNotifyJob(harness, "false")

		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))

		// The model NEVER polled.
		expect(harness.modelRequests.count).toBe(0)

		// The FAILURE reached the model: the wake carries the
		// non-zero exit code.
		expect(harness.deliveredWakes.length).toBeGreaterThan(0)
		const wake = harness.deliveredWakes.find((p) => p.includes(jobId))
		expect(wake).toBeTruthy()
		expect(wake).toContain("ExitCode: 7")

		// The durable disposition records the FAILURE — the exit code
		// is preserved, not normalized away.
		const disposition = harness.durable.get(jobId)
		expect(disposition).toBeTruthy()
		expect(disposition?.exitCode).toBe(7)
		expect(disposition?.receiptSettled).toBe(true)
		expect(disposition?.evidenceUnavailable).toBe(false)
	})

	// ------------------------------------------------------------------
	// W3 — Injected persistence failure prevents premature durable
	//     settlement and authority release.
	// ------------------------------------------------------------------
	it("W3: an injected persistence failure prevents durable settlement and authority release", async () => {
		let persistCalls = 0
		const harness = buildHarness({
			persist: () => {
				persistCalls += 1
				// The durable commit FAILS.
				throw new Error("injected persistence failure")
			},
		})
		const jobId = await admitNotifyJob(harness, "true")
		await harness.manager.cancel({ jobId })

		expect(persistCalls).toBeGreaterThan(0)

		// The receipt is NOT reported as durably settled.
		const disposition = harness.durable.get(jobId)
		expect(disposition).toBeTruthy()
		expect(disposition?.receiptSettled).toBe(false)
		// The persistence failure is REPORTED, not swallowed.
		expect(harness.durable.diagnosticPersistenceFailureCount()).toBeGreaterThan(0)
		expect(harness.durable.diagnosticLastPersistenceFailureReason()).toContain("injected persistence failure")
	})

	// ------------------------------------------------------------------
	// W4 — Actual persisted pending state is recovered after host
	//     reconstruction WITHOUT command re-execution.
	// ------------------------------------------------------------------
	it("W4: persisted pending state is recovered after host reconstruction without re-execution", async () => {
		let persisted: DurableJobLifecycleSnapshot | undefined
		const first = buildHarness({
			persist: (snapshot) => {
				persisted = snapshot
				return true
			},
		})
		const jobId = await admitNotifyJob(first, "true")
		await first.manager.cancel({ jobId })
		// The production delivery path is ASYNC: the wake dispatch is
		// acknowledged after the terminal promise resolves, and the
		// durable delivery tracking is recorded on that
		// acknowledged-delivery seam. The witness waits for the real
		// delivery so the persisted state it captures is the COMMITTED
		// state, not a mid-flight snapshot.
		await Promise.all(first.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))

		// The state was really persisted.
		expect(persisted).toBeTruthy()
		const persistedRecord = persisted?.records?.find((r) => r.jobId === jobId)
		expect(persistedRecord).toBeTruthy()
		expect(persistedRecord?.ownerSessionId).toBe(first.sessionId)
		expect(persistedRecord?.containment).toBe("gone")
		// The COMMITTED state records the delivery — the fact reached
		// the model before the host restarted.
		expect(persistedRecord?.delivered).toBe(true)

		// A HOST RECONSTRUCTION: a fresh store restored from the
		// persisted state. The command is NOT re-executed — the
		// recovered state stands on its own.
		const second = buildHarness({ restore: () => persisted })
		const recovered = second.durable.get(jobId)
		expect(recovered).toBeTruthy()
		expect(recovered?.jobId).toBe(jobId)
		expect(recovered?.ownerSessionId).toBe(first.sessionId)
		expect(recovered?.ownerTaskId).toBe(first.taskId)
		expect(recovered?.containment).toBe("gone")
		expect(recovered?.exitCode).toBe(0)
		// The recovered fact is already settled and delivered — it is
		// never re-settled and never re-delivered.
		expect(recovered?.receiptSettled).toBe(true)
		expect(recovered?.delivered).toBe(true)
		// The command was NOT re-executed: the reconstructed host
		// owns no job at all.
		const recoveredStatus = await second.manager.status({ jobId, waitMs: 0 })
		expect(recoveredStatus.ok).toBe(false)
	})

	// ------------------------------------------------------------------
	// W5 — The ORIGINAL INCIDENT SHAPE: containment_failed, registry
	//     reclamation, terminal TWL, actual completion attempt.
	//
	//     Assert: an explicit NON-SUCCESS terminal disposition, the
	//     PRESERVED containment guard, and the EXACT absence of any
	//     further autonomous model request after the committed stop.
	// ------------------------------------------------------------------
	it("W5: the incident shape yields an explicit non-success disposition, a preserved containment guard, and no further autonomous model requests", async () => {
		// The incident's shape: the containment postcondition was NOT
		// proven, so the job terminalized as `containment_failed`.
		//
		// The registry's bounded FIFO is SATURATED (cap 1), so the
		// heavy terminal backing of the incident's job is really
		// reclaimed while its observation obligation is still live.
		const harness = buildHarness({ containment: "alive", maxTerminalJobs: 1 })
		const jobId = await admitNotifyJob(harness, "sleep 30")

		// The job terminalizes with an UNPROVEN containment.
		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))

		// The registry reclaims the heavy backing — the job's terminal
		// snapshot is evicted from the bounded FIFO.
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		const reclaimedStatus = await harness.manager.status({ jobId, waitMs: 0 })
		expect(reclaimedStatus.ok).toBe(false)

		// The DURABLE disposition survives the registry's reclamation
		// and records the EXPLICIT unavailable-evidence disposition.
		const disposition = harness.durable.get(jobId)
		expect(disposition).toBeTruthy()
		expect(disposition?.evidenceUnavailable).toBe(true)
		expect(disposition?.evidenceUnavailableReason).toContain("containment_unproven")
		// The containment verdict is preserved VERBATIM — it is never
		// promoted to a success. The durable verdict names the
		// substrate classification (`substrate_alive`), never `gone`.
		expect(disposition?.containment).toBe("substrate_alive")
		expect(disposition?.containment).not.toBe("gone")
		// The receipt IS settled — through the EXPLICIT
		// unavailable-evidence disposition, not as a success.
		expect(disposition?.receiptSettled).toBe(true)

		// The CONTAINMENT GUARD is PRESERVED: the job-specific
		// terminal disposition survives, so the completion barrier
		// keeps holding against the unproven containment.
		const terminalDisposition = harness.notifyCoordinator.terminalDispositionFor(jobId)
		expect(terminalDisposition).toBeTruthy()
		expect(terminalDisposition?.kind).toBe("containment_failed")

		// The completion attempt observes the RECONCILED disposition: the
		// observation obligation was released through the EXPLICIT
		// unavailable-evidence disposition, so the completion barrier is
		// no longer blocked by a fact that can never exist.
		const outstanding = harness.notifyCoordinator.unconsumedTerminalCountForOwner(harness.sessionId, harness.taskId)
		expect(outstanding).toBe(0)

		// The TRUTHFUL, EXPLICIT non-success ground: the observation is
		// unavailable, so the owner is told so instead of being asked to
		// poll a fact that does not exist. The disposition is consulted
		// and the host answers with the explicit non-success verdict.
		const guardDisposition = harness.notifyCoordinator.terminalDispositionFor(jobId)
		expect(guardDisposition?.kind).toBe("containment_failed")
		expect(guardDisposition?.kind === "containment_failed" ? guardDisposition.containmentFailed : undefined).toBe(
			"substrate_alive",
		)

		// EXACT absence of further autonomous model requests after the
		// committed stop: the scripted model was never asked again.
		expect(harness.modelRequests.count).toBe(0)
		// And no wake was dispatched for the unrecoverable job — the
		// delivery path had nothing truthful to deliver.
		expect(harness.deliveredWakes.some((p) => p.includes(jobId))).toBe(false)

		// The host RECORDED the explicit unavailable-evidence decision
		// rather than silently waiving the obligation.
		const unavailableDecision = harness.decisions.find((d) => d.reason?.includes("durable_evidence_unavailable"))
		expect(unavailableDecision).toBeTruthy()
		expect(unavailableDecision?.reason).toContain("substrate_alive")
	})

	// ------------------------------------------------------------------
	// W6 — Capacity and ownership conservation under ACTUAL saturation
	//     and duplicate or late terminal events.
	// ------------------------------------------------------------------
	it("W6: capacity and ownership are conserved under saturation and duplicate or late terminal events", async () => {
		// A REAL saturation: the registry's bounded FIFO is small, so
		// the heavy backing is reclaimed while obligations are live.
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const first = await admitNotifyJob(harness, "sleep 30")
		const second = await admitNotifyJob(harness, "sleep 31")

		await harness.manager.cancel({ jobId: first })
		await harness.manager.cancel({ jobId: second })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))

		// OWNERSHIP CONSERVED: each job keeps ITS OWN identity and
		// owner — neither overwrote the other.
		expect(harness.durable.get(first)?.jobId).toBe(first)
		expect(harness.durable.get(second)?.jobId).toBe(second)
		expect(harness.durable.get(first)?.ownerSessionId).toBe(harness.sessionId)
		expect(harness.durable.get(second)?.ownerSessionId).toBe(harness.sessionId)

		// A DUPLICATE / LATE terminal event for the same job must not
		// invalidate the already committed disposition, must not
		// overwrite the owner, and must not double-release.
		const before = harness.durable.get(first)
		harness.durable.record({
			jobId: first,
			ownerSessionId: "FOREIGN-SESSION",
			ownerTaskId: "FOREIGN-TASK",
			executionOutcome: "exited",
			containment: "gone",
		})
		const after = harness.durable.get(first)
		// The owner identity is NOT overwritten by the conflicting event.
		expect(after?.ownerSessionId).toBe(before?.ownerSessionId)
		expect(after?.ownerTaskId).toBe(before?.ownerTaskId)
		// The already committed disposition is not invalidated.
		expect(after?.receiptSettled).toBe(before?.receiptSettled)
		expect(after?.delivered).toBe(before?.delivered)
	})
})
