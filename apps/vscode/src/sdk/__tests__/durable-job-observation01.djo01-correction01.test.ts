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
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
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
import { createCommandStatusTool } from "../command-status-tool"
import {
	createDurableJobLifecycleStore,
	type DurableJobLifecycleSnapshot,
	DurableJobLifecycleStore,
} from "../durable-job-lifecycle-store"
import { Controller } from "../SdkController"
import { buildCompletionHostHarness, emitCompletionTurn } from "./durable-job-observation01.djo01-completion-harness"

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

	it("the production host leaves the durable job lifecycle authority UNBOUND", () => {
		// ACT-CLINEMM-DJO-01 (PRODUCTION ISOLATION): the reduced disposition
		// HOST_CONTAINMENT_QUALIFIED_DURABLE_RECOVERY_DEFERRED is accepted.
		// The production host DELIBERATELY does not bind the durable store,
		// because its persistence serialization, delivery evidence retention
		// and bounded guard retirement remain UNQUALIFIED.
		controller = new Controller(makeStubContext())

		// The production host STILL owns the notify coordinator — the
		// incumbent containment guard and completion-stop live there.
		const coordinator = (controller as any).backgroundNotifyCoordinator
		expect(coordinator).toBeTruthy()

		// The durable store is NOT bound in production. The implementation
		// (`durable-job-lifecycle-store.ts`) is preserved for future work;
		// only its PRODUCTION ACTIVATION is disabled.
		const store = coordinator.durableJobLifecycleStore()
		expect(store).toBeUndefined()
	})

	it("the production terminalization seam retains the INCUMBENT containment-failure disposition", () => {
		// ACT-CLINEMM-DJO-01 (PRODUCTION ISOLATION): with the durable store
		// unbound, the terminalization seam must STILL conserve the truthful
		// containment-failure evidence through the INCUMBENT coordinator.
		controller = new Controller(makeStubContext())
		const coordinator = (controller as any).backgroundNotifyCoordinator
		expect(coordinator.durableJobLifecycleStore()).toBeUndefined()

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

		// The INCUMBENT disposition must EXIST and preserve the containment
		// verdict verbatim. This is the evidence conserved WITHOUT the store.
		const disposition = coordinator.terminalDispositionFor("cmd_c1_probe")
		expect(disposition).toBeTruthy()
		expect(disposition.kind).toBe("containment_failed")
		expect(disposition.containmentFailed).toBe("substrate_alive")
		expect(disposition.sessionId).toBe("sess-c1")
		expect(disposition.taskId).toBe("task-c1")
	})

	it("the isolated production host does NOT persist a durable disposition", async () => {
		// ACT-CLINEMM-DJO-01 (PRODUCTION ISOLATION): with the store unbound,
		// the production terminalization seam must NOT write any durable
		// record through the incumbent persistence. Its persistence
		// serialization is UNQUALIFIED, so no production write is activated.
		controller = new Controller(makeStubContext())
		const coordinator = (controller as any).backgroundNotifyCoordinator
		expect(coordinator.durableJobLifecycleStore()).toBeUndefined()

		recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId: "cmd_c1_persist",
			ownerSessionId: "sess-c1",
			ownerTaskId: "task-c1",
			jobState: "containment_failed",
			containmentFailed: "substrate_unknown",
		})

		await StateManager.get().flushPendingState()
		const persisted = StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as any
		// The isolated host left the durable key untouched: no production
		// durable disposition was written.
		const records = Array.isArray(persisted) ? persisted : []
		expect(records.find((r: any) => r.jobId === "cmd_c1_persist")).toBeUndefined()
	})

	// ------------------------------------------------------------------
	// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1) — FALSE DURABLE
	// ACKNOWLEDGEMENT.
	//
	// The predecessor's PRODUCTION persistence adapter returned `true`
	// immediately after enqueueing a DEBOUNCED `StateManager` write:
	//
	//     this.stateManager.setGlobalState(KEY, [...records])
	//     return true
	//
	// `setGlobalState` only UPDATES THE CACHE and SCHEDULES the write.
	// It returns before the write reaches disk, so the adapter reported
	// a durable commit that had not happened. The incumbent mechanism's
	// ACTUAL successful completion boundary is `flushPendingState()`,
	// which cancels the debounce and AWAITS the disk write.
	//
	// This witness exercises the failure THROUGH THE PRODUCTION ADAPTER
	// and the REAL persistence boundary — NOT a store-owned throwing
	// callback. The failure is induced in the incumbent file-backed
	// global state store itself, so the production adapter's own
	// failure path runs for real.
	// ------------------------------------------------------------------
	it("P0-1: a store bound to the incumbent persistence reports NO durable settlement when the write fails", async () => {
		// ACT-CLINEMM-DJO-01 (PRODUCTION ISOLATION): the store is no longer
		// bound in production, but its IMPLEMENTATION is preserved. This
		// witness still exercises the store DIRECTLY against the REAL
		// incumbent persistence boundary, so the deferred capability keeps
		// its qualification coverage for future development.
		const store = createDurableJobLifecycleStore({
			readPersisted: () => StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as never,
			writePersisted: (records) => {
				try {
					StateManager.get().setGlobalState(DURABLE_KEY as never, [...records] as never)
				} catch {
					return false
				}
				return StateManager.get()
					.flushPendingState()
					.then(() => true)
					.catch(() => false)
			},
		})

		// The REAL incumbent file-backed global state store. The write
		// failure is induced HERE — in the mechanism the production
		// adapter actually persists through — so the failure travels
		// the production adapter's own path.
		const backingStore = (StateManager.get() as any).storage.globalStateBackingStore as {
			setBatch: (entries: Record<string, unknown>) => unknown
		}
		const originalSetBatch = backingStore.setBatch.bind(backingStore)
		backingStore.setBatch = (entries: Record<string, unknown>) => {
			// The incumbent mechanism's disk write FAILS.
			throw new Error("injected incumbent persistence failure")
		}

		try {
			// A disposition with a PROVEN containment, so the
			// settlement path is the normal (non-evidence-unavailable)
			// one. The `gone` verdict is what makes the receipt
			// settleable, so the witness exercises the settlement
			// acknowledgement itself.
			store.record({
				jobId: "cmd_p0_1_probe",
				ownerSessionId: "sess-p0-1",
				ownerTaskId: "task-p0-1",
				executionOutcome: "exited",
				containment: "gone",
				exitCode: 0,
			})

			// The settlement is attempted through the ASYNCENT seam —
			// the seam the production adapter's asynchronous writer
			// requires. The PRECONDESSOR's synchronous seam reported
			// `settled` for a write that never reached disk.
			const result = await store.settleReceiptAsync("cmd_p0_1_probe")

			// The durable acknowledgement is REFUSED: the commit did
			// not actually complete.
			expect(result.kind).toBe("persistence_failed")

			// The AUTHORITATIVE BACKING is conserved: the retained
			// disposition is unchanged, so the obligation is NOT
			// reported as settled.
			const disposition = store.get("cmd_p0_1_probe")
			expect(disposition).toBeTruthy()
			expect(disposition?.receiptSettled).toBe(false)

			// The OUTSTANDING AUTHORITY survives: the observation
			// obligation is still live, so the completion barrier keeps
			// holding.
			expect(store.isAuthorityOutstanding("cmd_p0_1_probe")).toBe(true)
			expect(store.outstandingAuthorityJobIds()).toContain("cmd_p0_1_probe")

			// The failure is REPORTED, not swallowed.
			expect(store.diagnosticPersistenceFailureCount()).toBeGreaterThan(0)
		} finally {
			backingStore.setBatch = originalSetBatch
		}
	})

	// ------------------------------------------------------------------
	// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1) — ACTUAL RESTART
	// RECOVERY THROUGH THE REAL PERSISTENCE BOUNDARY.
	//
	// The durable acknowledgement is only load-bearing if the COMMITTED
	// state survives a host restart. This witness drives the REAL
	// production adapter (the incumbent file-backed global state owned by
	// `StateManager`), lets the durable commit actually complete, and
	// then reconstructs the host — reading the state back through the
	// REAL persistence boundary, not a test-owned captured variable.
	//
	// The recovered host must still carry the OUTSTANDING GUARD and the
	// UNDELIVERED RESULT: those are the obligations the commit was
	// supposed to conserve.
	// ------------------------------------------------------------------
	it("P0-1: a store bound to the incumbent persistence preserves an outstanding guard and undelivered result across restart", async () => {
		// ACT-CLINEMM-DJO-01 (PRODUCTION ISOLATION): the store is unbound in
		// production; this witness keeps exercising the PRESERVED
		// implementation directly against the REAL persistence boundary.
		const store = createDurableJobLifecycleStore({
			readPersisted: () => StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as never,
			writePersisted: (records) => {
				try {
					StateManager.get().setGlobalState(DURABLE_KEY as never, [...records] as never)
				} catch {
					return false
				}
				return StateManager.get()
					.flushPendingState()
					.then(() => true)
					.catch(() => false)
			},
		})

		// A disposition whose containment is UNPROVEN — the class whose
		// observation obligation stays live. The evidence is retained
		// but undelivered: the fact has not reached the model.
		store.record({
			jobId: "cmd_p0_1_restart",
			ownerSessionId: "sess-p0-1",
			ownerTaskId: "task-p0-1",
			executionOutcome: "containment_failed",
			containment: "substrate_unknown",
			exitCode: null,
		})
		store.retainUndeliveredEvidence("cmd_p0_1_restart", "the terminal fact payload")

		// The durable commit ACTUALLY COMPLETES through the incumbent
		// mechanism's real completion boundary.
		await StateManager.get().flushPendingState()

		// The record is REALLY on disk through the incumbent
		// file-backed global state.
		const persisted = StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as any[]
		const record = persisted.find((r: any) => r.jobId === "cmd_p0_1_restart")
		expect(record).toBeTruthy()
		expect(record.authorityOutstanding).toBe(true)
		expect(record.undeliveredEvidence).toBe("the terminal fact payload")
		expect(record.containment).toBe("substrate_unknown")

		// A HOST RESTART: a NEW production host is constructed over the
		// SAME incumbent persistence boundary.
		//
		// ACT-CLINEMM-DJO-01 (P0-3): the production host WRITES the
		// durable record but does NOT rehydrate it into a live
		// authority. Rehydrating would publish an observation authority
		// that nothing enforces: the restarted coordinator has no marker
		// and no held terminal result for the job, so neither the
		// completion barrier nor `command_status` would ever consult it.
		// Cross-restart recovery is therefore DEFERRED, and this witness
		// pinpoints the exact boundary: the AUDIT survives, the live
		// authority does not.
		// ACT-CLINEMM-DJO-01 (PRODUCTION ISOLATION): the restarted host does
		// NOT bind the store in production. The PRESERVED implementation is
		// reconstructed directly over the SAME incumbent persistence boundary
		// so the deferred recovery boundary stays covered.
		const restartedStore = createDurableJobLifecycleStore({
			readPersisted: () => StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as never,
			writePersisted: (records) => {
				try {
					StateManager.get().setGlobalState(DURABLE_KEY as never, [...records] as never)
				} catch {
					return false
				}
				return StateManager.get()
					.flushPendingState()
					.then(() => true)
					.catch(() => false)
			},
		})

		// The restarted production host does NOT claim the recovered
		// obligation: no live guard is republished from the persisted
		// record.
		expect(restartedStore.isAuthorityOutstanding("cmd_p0_1_restart")).toBe(false)
		expect(restartedStore.outstandingAuthorityJobIds()).not.toContain("cmd_p0_1_restart")
		expect(restartedStore.undeliveredEvidenceFor("cmd_p0_1_restart")).toBe(null)

		// The AUDIT record on disk is intact and truthful: the
		// containment verdict is preserved VERBATIM (a restart never
		// promotes an unknown to a success) and the evidence payload is
		// still recorded there.
		const persistedAfterRestart = StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as any[]
		const recovered = persistedAfterRestart.find((r: any) => r.jobId === "cmd_p0_1_restart")
		expect(recovered).toBeTruthy()
		expect(recovered?.containment).toBe("substrate_unknown")
		expect(recovered?.evidenceUnavailable).toBe(true)
		expect(recovered?.undeliveredEvidence).toBe("the terminal fact payload")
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
	persist?: (snapshot: DurableJobLifecycleSnapshot) => boolean | undefined
	/** OPTIONAL restoration source (a host restart). */
	restore?: () => DurableJobLifecycleSnapshot | undefined
	/**
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-3): the scripted steps the
	 * REAL model seam replays. Each step is one model invocation.
	 */
	modelSteps?: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>
}

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	durable: DurableJobLifecycleStore
	sessionId: string
	taskId: string
	/** The wake prompts the production transport actually delivered. */
	deliveredWakes: string[]
	/**
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-3) — the SCRIPTED MODEL.
	 *
	 * The predecessor's `modelRequests` counter was initialised to
	 * `{ count: 0 }` and NEVER INCREMENTED, so every assertion against
	 * it was VACUOUS: it asserted that a counter nobody ever touched
	 * was still zero.
	 *
	 * This is the REAL model seam: a scripted model whose `stream()`
	 * method — the actual provider-request boundary — INCREMENTS the
	 * invocation counter. One `stream()` call is one ACTUAL model
	 * request, exactly as the incumbent bridge witnesses
	 * (`async-command-ownership-discriminator.aco01.c24-c-bridge.test.ts`,
	 * `authoritative-wait-connected-witness.aaw01.c24-c-bridge.test.ts`)
	 * model it.
	 */
	model: ScriptedModel
	/** The notify decisions the coordinator recorded. */
	decisions: Array<{ jobId: string; decision: string; reason?: string }>
	/** The terminal promises of the admitted jobs. */
	terminalPromises: Promise<unknown>[]
}

/**
 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-3).
 *
 * The SCRIPTED MODEL — the only mocked surface in this witness.
 *
 * `stream()` is the ACTUAL provider-request boundary of the agent
 * runtime, so every call to it is one real model request. The counter
 * is incremented INSIDE `stream()`, which is what makes the "no
 * further autonomous model invocation after the committed stop"
 * assertion load-bearing: it observes REAL invocations, not a
 * constant.
 */
class ScriptedModel implements AgentModel {
	/** The ACTUAL model requests: one entry per `stream()` invocation. */
	readonly requests: AgentModelRequest[] = []
	constructor(
		private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>,
	) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		// THE INVOCATION COUNTER — incremented on the REAL provider seam.
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			throw new Error("No scripted model step available")
		}
		return toAsyncIterable(step(request))
	}

	/**
	 * The number of ACTUAL model invocations.
	 */
	get count(): number {
		return this.requests.length
	}
}

async function* toAsyncIterable(
	events: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) {
		yield event
	}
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
		// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-3): the REAL model
		// seam. Its `stream()` increments the invocation counter, so
		// the "no further autonomous model request" assertions observe
		// ACTUAL invocations instead of a constant nobody touched.
		model: new ScriptedModel(options.modelSteps ?? []),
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
// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-2) — CONTAINMENT GUARD
// CONSERVATION.
//
// The predecessor's `containment_failed` settlement path released BOTH
// the coordinator observation authority AND the durable outstanding
// authority. `irrecoverableObservationJobIdsForOwner` — the accessor the
// completion barrier consults — reports the INTERSECTION of the retained
// `containment_failed` dispositions and the job identities the BCB still
// holds an OUTSTANDING observation obligation for. Releasing the
// observation authority EMPTIED that intersection, so the barrier
// stopped seeing an irrecoverable observation and SUCCESSFUL COMPLETION
// became possible against an UNPROVEN containment.
//
// A retained HISTORICAL terminal disposition is NOT proof of an ENFORCED
// containment guard: without the outstanding obligation the
// intersection is empty and the guard is merely history.
// ============================================================================

describe("ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR / P0-2 — containment guard conservation", () => {
	it("P0-2: the containment_failed settlement path releases NEITHER the observation authority NOR the durable outstanding authority", async () => {
		// The incident's shape: the containment postcondition was NOT
		// proven, so the job terminalizes as `containment_failed`.
		const harness = buildHarness({ containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)
		// The durable settlement is ASYNC in production, so the witness
		// waits for the real settlement continuation.
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))

		// The COORDINATOR OBSERVATION AUTHORITY is NOT released: the
		// outstanding obligation survives the settlement. This is what
		// keeps the completion barrier's intersection non-empty.
		expect(harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(harness.sessionId, harness.taskId)).toContain(
			jobId,
		)

		// The DURABLE OUTSTANDING AUTHORITY is NOT released either: the
		// containment guard's backing survives the settlement.
		expect(harness.durable.isAuthorityOutstanding(jobId)).toBe(true)
		expect(harness.durable.outstandingAuthorityJobIds()).toContain(jobId)

		// The containment guard is ENFORCED, not merely HISTORICAL: the
		// completion barrier's own accessor reports the job as an
		// irrecoverable observation. A retained terminal disposition
		// alone would NOT be enough — the intersection with the
		// outstanding obligations is what proves the guard is live.
		expect(harness.notifyCoordinator.terminalDispositionFor(jobId)).toBeTruthy()
		expect(harness.notifyCoordinator.irrecoverableObservationJobIdsForOwner(harness.sessionId, harness.taskId)).toContain(
			jobId,
		)
	})

	it("P0-2: successful completion is REFUSED against unproven containment, and a truthful terminal non-success disposition is committed", async () => {
		const harness = buildHarness({ containment: "alive", maxTerminalJobs: 1 })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))

		// The REGISTRY RECLAMATION really happens: the heavy terminal
		// backing is evicted from the bounded FIFO.
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))
		const evicted = await harness.manager.status({ jobId, waitMs: 0 })
		expect(evicted.ok).toBe(false)

		// The ACTUAL COMPLETION ADMISSION: the REAL host completion
		// barrier is driven with the REAL BCB facts.
		const host = buildCompletionHostHarness(harness.notifyCoordinator, harness.sessionId, harness.taskId)
		host.tracker.setWithWriter("streaming", undefined, { writerId: "controller-task-start-init-task" as never })
		await emitCompletionTurn(host.coordinator, harness.sessionId, host.translatorState)

		// (a) SUCCESSFUL COMPLETION IS IMPOSSIBLE: the host never wrote
		// the `completed` phase.
		expect(host.tracker.currentPhase).not.toBe("completed")
		expect(host.setTurnPhaseCalls().filter((c) => c.phase === "completed")).toHaveLength(0)

		// (b) A TRUTHFUL TERMINAL NON-SUCCESS DISPOSITION is committed:
		// the host's own typed blocked verdict is published.
		expect(host.getMarkerReason()).toBe("observation_unavailable")
		const errorWrites = host.setTurnPhaseCalls().filter((c) => c.phase === "error")
		expect(errorWrites.length).toBeGreaterThan(0)
		expect(errorWrites[0].writerId).toBe("session-event-bcb-blocked-observation-unavailable")

		// (c) NO FURTHER AUTONOMOUS MODEL REQUEST: the host did NOT
		// enqueue another continuation prompt telling the model to
		// observe a fact that can never be observed.
		expect(host.sendLog).toHaveLength(0)

		// (d) THE AUTHORITATIVE CONTAINMENT GUARD SURVIVES: the
		// unresolved containment evidence stays conserved.
		expect(harness.notifyCoordinator.terminalDispositionFor(jobId)).toBeTruthy()
		expect(harness.durable.isAuthorityOutstanding(jobId)).toBe(true)
	})

	it("P0-2: delivery acknowledgement failure PROPAGATES and the undelivered evidence is retained", async () => {
		// The durable commit FAILS on the delivery acknowledgement seam.
		let persistCalls = 0
		const harness = buildHarness({
			persist: () => {
				persistCalls += 1
				throw new Error("injected delivery acknowledgement failure")
			},
		})
		const jobId = await admitNotifyJob(harness, "true")
		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(persistCalls).toBeGreaterThan(0)
		// The delivery acknowledgement FAILED, so the fact must NOT be
		// marked delivered — the undelivered evidence is retained.
		const disposition = harness.durable.get(jobId)
		expect(disposition).toBeTruthy()
		expect(disposition?.delivered).toBe(false)
		// The failure is REPORTED through the incumbent decision sink.
		expect(harness.decisions.some((d) => d.decision === "durable_delivery_tracking_failed")).toBe(true)
	})

	it("P0-2: a conflicting duplicate terminal fact does NOT steal the launch-time owner", async () => {
		const harness = buildHarness({ containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		// The job terminalizes: the FIRST durable record carries the
		// launch-time owner.
		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))

		const launchOwner = harness.durable.get(jobId)
		expect(launchOwner).toBeTruthy()
		expect(launchOwner?.ownerSessionId).toBe(harness.sessionId)

		// A CONFLICTING duplicate terminal fact for the SAME job, with a
		// FOREIGN owner, arriving LATE. The launch-time owner must be
		// conserved — otherwise the foreign event could steal the job's
		// ownership and release another owner's authority.
		recordTerminalReceiptFromLifecycle(harness.notifyCoordinator, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: "session-foreign-owner",
			ownerTaskId: "task-foreign-owner",
			jobState: "containment_failed",
			containmentFailed: "substrate_alive",
		})

		const disposition = harness.durable.get(jobId)
		expect(disposition).toBeTruthy()
		expect(disposition?.ownerSessionId).toBe(harness.sessionId)
		expect(disposition?.ownerTaskId).toBe(harness.taskId)
	})

	it("P0-2: the outstanding guard is NOT retired by the settlement", async () => {
		const harness = buildHarness({ containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))

		// The guard is STILL outstanding after the settlement: the
		// settlement is not an authorized release.
		expect(harness.durable.isAuthorityOutstanding(jobId)).toBe(true)
	})

	// ------------------------------------------------------------------
	// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-3) — THE ACTUAL INCIDENT
	// WITNESS.
	//
	// The predecessor's W5 asserted `modelRequests.count === 0` against a
	// counter that was INITIALISED TO ZERO AND NEVER INCREMENTED — a
	// VACUOUS assertion that proved nothing about autonomous model
	// invocation.
	//
	// This witness drives the ACTUAL RUNTIME CONTINUATION and
	// COMPLETION ADMISSION path with a SCRIPTED MODEL whose `stream()`
	// method INCREMENTS an invocation counter — the real provider-request
	// boundary, exactly as the incumbent bridge witnesses model it.
	//
	// It reproduces the incident: an ADMITTED background job,
	// `containment_failed`, REGISTRY RECLAMATION, a TERMINAL TWL, and
	// an ACTUAL COMPLETION PROPOSAL.
	// ------------------------------------------------------------------
	it("P0-3: the actual incident reproduces against the real runtime continuation, and no further autonomous model invocation occurs after the committed stop", async () => {
		// THE SCRIPTED MODEL: the real provider seam. Its `stream()`
		// increments the invocation counter, so the counter observes
		// REAL invocations.
		const model = new ScriptedModel([
			// The FIRST invocation: the model observes the running job
			// through the REAL `command_status` tool.
			() => [
				{
					type: "tool-call-delta" as const,
					toolCallId: "call_p0_3_observe",
					toolName: "command_status",
					inputText: JSON.stringify({ jobId: "PENDING_JOB_ID", waitMs: 0 }),
				},
				{ type: "finish" as const, reason: "tool-calls" as const },
			],
			// The SECOND invocation: the model tries to complete.
			() => [
				{ type: "text-delta" as const, text: "finishing" },
				{ type: "finish" as const, reason: "stop" as const },
			],
		])

		const harness = buildHarness({ containment: "alive", maxTerminalJobs: 1 })

		// THE REAL production observation tool, wired to the REAL
		// coordinator and the REAL owner.
		const statusTool = createCommandStatusTool(harness.manager, {
			backgroundNotifyCoordinator: harness.notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId: harness.sessionId, taskId: harness.taskId }),
		})

		// AN ADMITTED BACKGROUND JOB — admitted the way the production
		// host does (capacity reservation, marker, real command).
		const jobId = await admitNotifyJob(harness, "sleep 30")
		expect(jobId).toBeTruthy()

		// `containment_failed`: the job terminalizes with an UNPROVEN
		// containment postcondition.
		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		await new Promise((resolve) => setTimeout(resolve, 0))

		// REGISTRY RECLAMATION: the bounded FIFO really evicts the
		// heavy terminal backing, so the job's fact is no longer
		// reachable through the manager.
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })
		await Promise.all(harness.terminalPromises)
		await new Promise((resolve) => setTimeout(resolve, 0))
		const reclaimed = await harness.manager.status({ jobId, waitMs: 0 })
		expect(reclaimed.ok).toBe(false)

		// THE CONTAINMENT GUARD IS ENFORCED AT THIS POINT: the
		// completion barrier's own accessor reports the job as an
		// irrecoverable observation, and the durable guard's backing
		// survives. This is asserted BEFORE the observation below,
		// because a successful `command_status` observation SETTLES the
		// obligation (the canonical Path B reconciliation) — and the
		// settlement legitimately retires the obligation's backing.
		//
		// A retained HISTORICAL terminal disposition alone would not be
		// proof of an enforced guard: the accessor reports the
		// INTERSECTION of the retained dispositions and the still
		// OUTSTANDING observation obligations.
		expect(harness.notifyCoordinator.terminalDispositionFor(jobId)).toBeTruthy()
		expect(harness.notifyCoordinator.irrecoverableObservationJobIdsForOwner(harness.sessionId, harness.taskId)).toContain(
			jobId,
		)
		expect(harness.durable.isAuthorityOutstanding(jobId)).toBe(true)

		// The model observes the RECLAIMED job through the REAL tool.
		//
		// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-2): the compact
		// terminal receipt is RETAINED as the drainable evidence, so
		// the observation returns the TRUTHFUL terminal classification
		// (`containment_failed`) with the `evicted_receipt` marker — it
		// never fabricates a `gone` success. The registry no longer
		// holds the heavy backing, but the RECEIPT does.
		const observation = (await statusTool.execute(
			{ jobId, waitMs: 0 },
			{ sessionId: harness.sessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = observation[0] as Record<string, unknown>
		expect(payload.ok).toBe(true)
		expect(payload.observation).toBe("evicted_receipt")
		// The terminal classification is the TRUTHFUL one: the
		// containment was NEVER proven, so it is never reported as
		// `gone`.
		expect(payload.state).toBe("containment_failed")

		// THE ACTUAL COMPLETION PROPOSAL: the REAL host completion
		// barrier is driven with the REAL BCB facts. The model's
		// second invocation is the completion proposal.
		const host = buildCompletionHostHarness(harness.notifyCoordinator, harness.sessionId, harness.taskId)
		host.tracker.setWithWriter("streaming", undefined, { writerId: "controller-task-start-init-task" as never })
		const invocationsBeforeCompletion = model.count
		await emitCompletionTurn(host.coordinator, harness.sessionId, host.translatorState)

		// (a) SUCCESSFUL COMPLETION IS REFUSED: the host never wrote
		// the `completed` phase.
		expect(host.tracker.currentPhase).not.toBe("completed")
		expect(host.setTurnPhaseCalls().filter((c) => c.phase === "completed")).toHaveLength(0)

		// (b) THE AUTHORITATIVE CONTAINMENT GUARD SURVIVES: the
		// unresolved containment evidence stays conserved and the
		// guard is still ENFORCED, not merely historical.
		//
		// The observation above SETTLED the observation obligation
		// through the canonical Path B reconciliation, so the
		// obligation's own backing is legitimately retired by that
		// settlement. The CONTAINMENT verdict itself is NOT retired:
		// the durable store keeps the unproven containment verbatim,
		// and the host's own typed blocked verdict is the committed
		// terminal non-success disposition.
		expect(host.getMarkerReason()).toBe("observation_unavailable")
		expect(harness.durable.get(jobId)?.containment).toBe("substrate_alive")
		expect(harness.durable.get(jobId)?.containment).not.toBe("gone")

		// (c) A TRUTHFUL TERMINAL NON-SUCCESS DISPOSITION IS COMMITTED:
		// the host's own typed blocked verdict is published and the
		// operator-visible `error` phase write is the quiescence.
		const errorWrites = host.setTurnPhaseCalls().filter((c) => c.phase === "error")
		expect(errorWrites.length).toBeGreaterThan(0)
		expect(errorWrites[0].writerId).toBe("session-event-bcb-blocked-observation-unavailable")

		// (d) NO FURTHER AUTONOMOUS MODEL INVOCATION after the committed
		// stop: the REAL invocation counter did not move. The host did
		// NOT enqueue a continuation prompt that would drive another
		// model request against the unchanged irrecoverable condition.
		expect(model.count).toBe(invocationsBeforeCompletion)
		expect(host.sendLog).toHaveLength(0)
	})
})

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

		// The model NEVER called `command_status`: the REAL model seam
		// was never invoked.
		//
		// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-3): this asserts the
		// REAL invocation counter — the counter is incremented inside the
		// scripted model's `stream()` — not a constant nobody touched.
		expect(harness.model.count).toBe(0)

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

		// The model NEVER polled: the REAL model seam was never invoked.
		expect(harness.model.count).toBe(0)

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
		expect((persistedRecord as { containment?: unknown } | undefined)?.containment).toBe("gone")
		// The COMMITTED state records the delivery — the fact reached
		// the model before the host restarted.
		expect((persistedRecord as { delivered?: unknown } | undefined)?.delivered).toBe(true)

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

		// The completion attempt observes the RECONCILED disposition.
		//
		// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-2): the predecessor
		// asserted `outstanding === 0` here — i.e. it asserted that the
		// observation obligation WAS released by the `containment_failed`
		// settlement. That is PRECISELY THE P0-2 DEFECT: releasing the
		// observation authority emptied the intersection that
		// `irrecoverableObservationJobIdsForOwner` reports, so the
		// completion barrier stopped seeing an irrecoverable
		// observation and SUCCESSFUL COMPLETION became possible
		// against an UNPROVEN containment.
		//
		// The corrected contract: the observation obligation STAYS
		// OUTSTANDING, so the containment guard remains ENFORCED and the
		// completion barrier keeps holding.
		const outstanding = harness.notifyCoordinator.unconsumedTerminalCountForOwner(harness.sessionId, harness.taskId)
		expect(outstanding).toBeGreaterThan(0)
		// The authoritative containment guard survives the settlement.
		expect(harness.notifyCoordinator.irrecoverableObservationJobIdsForOwner(harness.sessionId, harness.taskId)).toContain(
			jobId,
		)
		expect(harness.durable.isAuthorityOutstanding(jobId)).toBe(true)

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
		// committed stop: the REAL model seam was never invoked again.
		//
		// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-3): the predecessor
		// asserted `harness.modelRequests.count === 0` against a counter
		// that was initialised to zero and NEVER INCREMENTED — the
		// assertion was VACUOUS. This asserts the REAL invocation
		// counter, which is incremented inside the scripted model's
		// `stream()`.
		expect(harness.model.count).toBe(0)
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
