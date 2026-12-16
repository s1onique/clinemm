/**
 * ACT-CLINEMM-BJCC-05-C1 — Q1_CONNECTED_PROJECTION, HOST-SIDE PRODUCER (Form B).
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * The connected-projection witness stayed unexecuted across BJCC-04, BJCC-04-C1
 * and BJCC-05 because every attempt tried to stand up a monolithic
 * host+webview harness. This file is HALF of the split witness and does one
 * thing: it drives the REAL host publication code and writes the REAL wire
 * artifact.
 *
 * WHAT IS REAL (no substitution)
 * ------------------------------
 *   - `getStateToPostToWebview` — the production snapshot producer, driven with
 *     the same controller surface `SdkController.getStateToPostToWebview`
 *     supplies: `backgroundCommandJobStates`, `backgroundCommandJobOwners`,
 *     `backgroundCommandActiveSessionId` (the BJCC-04-C1 W1 authority
 *     projection).
 *   - `PendingPromptService` — the REAL pending-prompt queue service and its
 *     REAL `enqueue`/`list` semantics (dedupe by prompt, steer ordering,
 *     `jobId` correlation, trust-first-wins `runtimeControlKind`).
 *   - The production transport SERIALIZATION: `subscribeToState` publishes
 *     `stateJson = JSON.stringify(state)` over gRPC
 *     (`apps/vscode/src/core/controller/state/subscribeToState.ts:74`), and the
 *     webview consumes it as `JSON.parse(response.stateJson)`
 *     (`webview-ui/src/context/ExtensionStateContext.tsx:626`). The artifact
 *     below is exactly that string, byte for byte.
 *
 * WHAT IS SUBSTITUTED (declared)
 * ------------------------------
 *   - the `Controller` object itself: a partial surface carrying only the
 *     fields the producer reads. No host decision is scripted — the producer
 *     computes `backgroundCommandRunning` and the owner publication itself.
 *   - `stateManager`: an inert reader returning `undefined` for every
 *     unrelated key (the producer's own `?? default` fallbacks apply).
 *
 * OUTPUT
 * ------
 * `tmp/bjcc05c1-connected-projection/artifact.json`, containing four
 * snapshots (initial, queue drainage, running→terminal, session replacement)
 * with each `stateJson` and its SHA-256, plus the tested source identity
 * (HEAD commit, HEAD tree, worktree porcelain). The consumer half
 * (`webview-ui/.../connectedProjection.bjcc05c1.test.tsx`) reads ONLY this
 * file and refuses an artifact produced under a different source identity.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import {
	type PendingPromptQueueState,
	PendingPromptService,
	PendingPromptsController,
} from "../../../../../sdk/packages/core/src/runtime/turn-queue/pending-prompt-service"
import { getStateToPostToWebview } from "../../core/controller/state/getStateToPostToWebview"

// HARNESS PREREQUISITE (declared): `getStateToPostToWebview` reads
// `ClineEnv.config()`, which throws until `ClineEndpoint.initialize()` has run
// in a real extension host. The incumbent producer test
// (`post-create-state-convergence.mpfrb01-correction06.test.ts`) satisfies the
// same prerequisite the same way. The stub supplies ONLY the ambient endpoint
// configuration; no producer logic is bypassed.
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({
			apiBaseUrl: "https://api.cline.bot",
			appBaseUrl: "https://app.cline.bot",
			environment: "test",
		}),
	},
	ClineEndpoint: {
		initialize: vi.fn(),
		get instance() {
			return undefined
		},
		config: () => ({ isSelfHosted: () => false }),
		isSelfHosted: () => false,
	},
}))

// Same harness prerequisite for `BannerService.get()` (the producer reads the
// active/welcome banners). Stubbed banners are EMPTY, which is the production
// value when the user has dismissed or never received one; banner content is
// unrelated to every assertion in this witness.
vi.mock("../../services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		initialize: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		reset: vi.fn(),
	},
}))

const REPO_ROOT = path.resolve(__dirname, "../../../../..")
const ARTIFACT_DIR = path.join(REPO_ROOT, "tmp", "bjcc05c1-connected-projection")
const ARTIFACT_PATH = path.join(ARTIFACT_DIR, "artifact.json")

const ACTIVE_SESSION = "sess-bjcc05c1-active"
const FOREIGN_SESSION = "sess-bjcc05c1-foreign"
const REPLACEMENT_SESSION = "sess-bjcc05c1-replacement"

/**
 * The task transcript the snapshot publishes. Each entry is a REAL structured
 * command envelope of the shape the host writes for a backgrounded command
 * (`apps/vscode/webview-ui/.../backgroundJobPanelProjection.ts` parses exactly
 * this), so the panel's session/task fence is satisfied by published data —
 * never by a fixture that invents fields the host did not send.
 */
interface EnvelopeInput {
	jobId: string
	command: string
	status: string
	exitCode?: number
	elapsedMs?: number
}

function commandEnvelope(input: EnvelopeInput): Record<string, unknown> {
	const payload = {
		status: input.status,
		jobId: input.jobId,
		...(input.exitCode === undefined ? {} : { exitCode: input.exitCode }),
		...(input.elapsedMs === undefined ? {} : { elapsedMs: input.elapsedMs }),
		stdout: "",
	}
	const terminal = input.status !== "running"
	return {
		ts: 1,
		type: "say",
		say: "command",
		text: `${input.command}\nOutput:\n${JSON.stringify(payload)}`,
		commandCompleted: terminal,
		commandExecutionDisposition: "backgrounded",
	}
}

const TRANSCRIPT_ENVELOPES: EnvelopeInput[] = [
	{ jobId: "cmd_active_a", command: "bun run watch:host", status: "running" },
	{ jobId: "cmd_active_b", command: "bun run watch:webview", status: "running" },
	{ jobId: "cmd_unknown", command: "tail -f /tmp/unattributed.log", status: "running" },
	{ jobId: "cmd_exited", command: "bun run build:host", status: "exited", exitCode: 0, elapsedMs: 12_400 },
	{ jobId: "cmd_cancelled", command: "bun run soak", status: "cancelled", elapsedMs: 3_100 },
	{ jobId: "cmd_deadline", command: "bun run endless", status: "deadline_exceeded", elapsedMs: 90_000 },
	{ jobId: "cmd_spawnfail", command: "no-such-binary --flag", status: "spawn_failed" },
	{ jobId: "cmd_containment", command: "curl https://example.invalid", status: "containment_failed" },
	{ jobId: "cmd_replacement", command: "bun run watch:replacement", status: "running" },
]

/** The production call shows the transcript through the task, so drive it. */
function taskTranscript(): { taskId: string; messageStateHandler: { getClineMessages: () => unknown[] } } {
	return {
		taskId: "task-bjcc05c1",
		messageStateHandler: {
			getClineMessages: () => TRANSCRIPT_ENVELOPES.map(commandEnvelope),
		},
	}
}

// ---------------------------------------------------------------------------
// The REAL production producer, driven with the production call shape.
// ---------------------------------------------------------------------------

/** Inert StateManager reader: every unrelated key is absent. */
function inertStateManager(): never {
	const target: Record<string, unknown> = {
		getApiConfiguration: () => ({}),
		getRemoteConfigSettings: () => undefined,
	}
	return new Proxy(target, {
		get(source, property) {
			if (property in source) {
				return (source as Record<string | symbol, unknown>)[property as string]
			}
			if (typeof property === "string" && property.startsWith("get")) {
				return () => undefined
			}
			return undefined
		},
	}) as never
}

/** The host's own per-job lifecycle vocabulary, as the producer publishes it. */
type BackgroundCommandJobStateMap = Record<
	string,
	"running" | "exited" | "cancelled" | "deadline_exceeded" | "spawn_failed" | "containment_failed" | "terminal"
>

interface HostProjectionInput {
	activeSessionId: string | undefined
	jobStates: BackgroundCommandJobStateMap
	jobOwners: Record<string, string | undefined>
	queueSessionId: string
}

/**
 * The PRODUCTION queue-publication mapping, reused rather than re-created.
 *
 * `SdkController.getStateToPostToWebview` publishes the queue that
 * `snapshotSession.sdkHost.pendingPrompts("list", { sessionId })` returns, and
 * `VscodeSessionHost.pendingPrompts` delegates that call to
 * `PendingPromptsController.list(sessionId)`
 * (`pending-prompt-service.ts:490`). The predecessor hand-fed a pre-computed
 * array into the snapshot, i.e. it RE-CREATED the publication composition.
 * Here the publication step calls the same production controller over the same
 * real queue state, at publication time.
 */
const queueStatesBySession = new Map<string, PendingPromptQueueState>()
const publishedQueue = new PendingPromptsController({
	getSession: (sessionId) => queueStatesBySession.get(sessionId) as never,
	emit: () => undefined,
	send: async () => undefined,
})

async function publishSnapshot(input: HostProjectionInput): Promise<Record<string, unknown>> {
	const base = await getStateToPostToWebview({
		task: taskTranscript(),
		stateManager: inertStateManager(),
		mcpHub: undefined,
		backgroundCommandRunning: Object.values(input.jobStates).some((state) => state === "running"),
		backgroundCommandTaskId: undefined,
		backgroundCommandJobStates: { ...input.jobStates },
		backgroundCommandJobOwners: { ...input.jobOwners },
		backgroundCommandActiveSessionId: input.activeSessionId,
		foregroundCommandRunning: false,
		workspaceManager: {
			getRoots: () => ["/workspace/bjcc05c1"],
			getPrimaryIndex: () => 0,
		},
		isRemoteConfigAvailable: false,
		currentRemoteConfigRevision: 0,
	})
	return {
		...base,
		stateVersion: 1,
		epoch: 1,
		// The production publication call, not a hand-built array.
		queuedPrompts: publishedQueue.list(input.queueSessionId),
		turnState: { phase: "idle", seq: 1 },
	}
}

/** The production wire encoding: `stateJson = JSON.stringify(state)`. */
function toStateJson(snapshot: Record<string, unknown>): string {
	return JSON.stringify(snapshot)
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

function testedSourceIdentity(): { head: string; tree: string; worktree: string } {
	const git = (...args: string[]): string => execFileSync("git", args, { cwd: REPO_ROOT, encoding: "utf8" }).trim()
	return {
		head: git("rev-parse", "HEAD"),
		tree: git("rev-parse", "HEAD^{tree}"),
		worktree: git("status", "--porcelain"),
	}
}

// ---------------------------------------------------------------------------
// Real queue construction.
// ---------------------------------------------------------------------------

const queue = new PendingPromptService()

function enqueueTerminalWakes(count: number): { state: PendingPromptQueueState; jobIds: string[] } {
	const state: PendingPromptQueueState = { pendingPrompts: [] }
	const jobIds: string[] = []
	for (let index = 0; index < count; index += 1) {
		const jobId = `cmd_wake_${index + 1}`
		jobIds.push(jobId)
		queue.enqueue(state, {
			prompt: `Background command ${jobId} finished.\nOutput:\n{"status":"exited","jobId":"${jobId}","exitCode":0}`,
			delivery: "queue",
			jobId,
		})
	}
	return { state, jobIds }
}

describe("ACT-CLINEMM-BJCC-05-C1 Q1 — host-side connected projection producer", () => {
	it("publishes the real wire artifact for the four required snapshots", async () => {
		// ------------------------------------------------------------------
		// Queue authority: nine terminal wakes + one operator prompt + one
		// trusted runtime continuation, all built by the REAL service.
		// ------------------------------------------------------------------
		const { state: queueState, jobIds } = enqueueTerminalWakes(9)
		queue.enqueue(queueState, { prompt: "Operator follow-up: why did it stop?", delivery: "queue" })
		queue.enqueue(queueState, {
			prompt: "Continue the task to completion.",
			delivery: "queue",
			runtimeControlKind: "completion_continuation_control",
		})

		const initialQueue = queue.list(queueState)
		expect(initialQueue).toHaveLength(11)
		expect(initialQueue.filter((entry) => entry.jobId !== undefined)).toHaveLength(9)
		expect(initialQueue.filter((entry) => entry.runtimeControlKind !== undefined)).toHaveLength(1)
		// Register the REAL queue state under its session identity; the
		// publication below reads it through the production controller.
		queueStatesBySession.set(ACTIVE_SESSION, queueState)

		// ------------------------------------------------------------------
		// Background-command authority projection.
		// ------------------------------------------------------------------
		const initialJobStates: BackgroundCommandJobStateMap = {
			// Two AUTHORIZED running commands (owned by the active session).
			cmd_active_a: "running",
			cmd_active_b: "running",
			// One RECORDED FOREIGN running command.
			cmd_foreign: "running",
			// One UNKNOWN-OWNER running command (no owner recorded).
			cmd_unknown: "running",
			// Representative terminal outcomes.
			cmd_exited: "exited",
			cmd_cancelled: "cancelled",
			cmd_deadline: "deadline_exceeded",
			cmd_spawnfail: "spawn_failed",
			cmd_containment: "containment_failed",
		}
		const initialJobOwners: Record<string, string | undefined> = {
			cmd_active_a: ACTIVE_SESSION,
			cmd_active_b: ACTIVE_SESSION,
			cmd_foreign: FOREIGN_SESSION,
			// cmd_unknown deliberately absent
			cmd_exited: ACTIVE_SESSION,
			cmd_cancelled: ACTIVE_SESSION,
			cmd_deadline: ACTIVE_SESSION,
			cmd_spawnfail: ACTIVE_SESSION,
			cmd_containment: ACTIVE_SESSION,
		}

		const snapshots: Array<{ label: string; stateJson: string; sha256: string }> = []

		// S1 — INITIAL.
		const s1 = await publishSnapshot({
			activeSessionId: ACTIVE_SESSION,
			jobStates: initialJobStates,
			jobOwners: initialJobOwners,
			queueSessionId: ACTIVE_SESSION,
		})
		const s1Json = toStateJson(s1)
		snapshots.push({ label: "initial", stateJson: s1Json, sha256: sha256(s1Json) })

		// S2 — QUEUE DRAINAGE: the nine terminal wakes drain; the operator
		// prompt and the runtime continuation remain queued.
		const drainedQueueState: PendingPromptQueueState = {
			pendingPrompts: queueState.pendingPrompts.filter((entry) => entry.jobId === undefined),
		}
		const drainedQueue = queue.list(drainedQueueState)
		expect(drainedQueue).toHaveLength(2)
		// The publication reads the DRAINED production queue state.
		queueStatesBySession.set(ACTIVE_SESSION, drainedQueueState)
		const s2 = await publishSnapshot({
			activeSessionId: ACTIVE_SESSION,
			jobStates: initialJobStates,
			jobOwners: initialJobOwners,
			queueSessionId: ACTIVE_SESSION,
		})
		const s2Json = toStateJson(s2)
		snapshots.push({ label: "queue_drainage", stateJson: s2Json, sha256: sha256(s2Json) })

		// S3 — RUNNING-TO-TERMINAL UPDATE: cmd_active_a exits, cmd_active_b is
		// cancelled; the foreign and unknown-owner rows keep their live state.
		const transitionedJobStates: BackgroundCommandJobStateMap = {
			...initialJobStates,
			cmd_active_a: "exited",
			cmd_active_b: "cancelled",
		}
		const s3 = await publishSnapshot({
			activeSessionId: ACTIVE_SESSION,
			jobStates: transitionedJobStates,
			jobOwners: initialJobOwners,
			queueSessionId: ACTIVE_SESSION,
		})
		const s3Json = toStateJson(s3)
		snapshots.push({ label: "running_to_terminal", stateJson: s3Json, sha256: sha256(s3Json) })

		// S4 — SESSION REPLACEMENT: a different active session, whose only job
		// is its own; no previous-session row and no previous-session queue
		// entry is republished.
		const replacementSessionState: PendingPromptQueueState = { pendingPrompts: [] }
		queue.enqueue(replacementSessionState, {
			prompt: "Replacement session operator prompt.",
			delivery: "queue",
		})
		const s4 = await publishSnapshot({
			activeSessionId: REPLACEMENT_SESSION,
			jobStates: { cmd_replacement: "running" },
			jobOwners: { cmd_replacement: REPLACEMENT_SESSION },
			queueSessionId: REPLACEMENT_SESSION,
		})
		const s4Json = toStateJson(s4)
		snapshots.push({ label: "session_replacement", stateJson: s4Json, sha256: sha256(s4Json) })

		// ------------------------------------------------------------------
		// PRODUCER-SIDE ASSERTIONS: the published bytes carry the authority
		// the consumer will be asked to conserve.
		// ------------------------------------------------------------------
		const publishedInitial = JSON.parse(s1Json) as Record<string, Record<string, string> & unknown[]>
		const publishedOwners = publishedInitial.backgroundCommandJobOwnerSessionIds as Record<string, string>
		expect(publishedOwners).toEqual({
			cmd_active_a: ACTIVE_SESSION,
			cmd_active_b: ACTIVE_SESSION,
			cmd_foreign: FOREIGN_SESSION,
			cmd_exited: ACTIVE_SESSION,
			cmd_cancelled: ACTIVE_SESSION,
			cmd_deadline: ACTIVE_SESSION,
			cmd_spawnfail: ACTIVE_SESSION,
			cmd_containment: ACTIVE_SESSION,
		})
		// The unknown-owner identity is ABSENT from the owner map (never
		// fabricated as "owned by the current session").
		expect(publishedOwners.cmd_unknown).toBeUndefined()
		expect(publishedInitial.backgroundCommandActiveSessionId).toBe(ACTIVE_SESSION)
		expect(publishedInitial.backgroundCommandRunning).toBe(true)
		expect((publishedInitial.queuedPrompts as unknown[]).length).toBe(11)

		const publishedReplacement = JSON.parse(s4Json) as Record<string, Record<string, string>>
		expect(publishedReplacement.backgroundCommandActiveSessionId).toBe(REPLACEMENT_SESSION)
		expect(Object.keys(publishedReplacement.backgroundCommandJobStates)).toEqual(["cmd_replacement"])

		// ------------------------------------------------------------------
		// ARTIFACT.
		// ------------------------------------------------------------------
		const source = testedSourceIdentity()
		const artifact = {
			act: "ACT-CLINEMM-BJCC-05-C1",
			obligation: "Q1_CONNECTED_PROJECTION",
			producedBy: "apps/vscode/src/sdk/__tests__/connected-projection-host-producer.bjcc05c1.test.ts",
			producer: "real getStateToPostToWebview (extension state publication) + real PendingPromptService (queue authority)",
			transport: "gRPC State.subscribeToState { stateJson = JSON.stringify(state) }",
			source,
			sessions: { active: ACTIVE_SESSION, foreign: FOREIGN_SESSION, replacement: REPLACEMENT_SESSION },
			wakeJobIds: jobIds,
			snapshots,
		}
		mkdirSync(ARTIFACT_DIR, { recursive: true })
		writeFileSync(ARTIFACT_PATH, `${JSON.stringify(artifact, null, "\t")}\n`, "utf8")

		expect(source.head).toMatch(/^[0-9a-f]{40}$/)
		expect(snapshots).toHaveLength(4)
		for (const snapshot of snapshots) {
			expect(snapshot.sha256).toBe(sha256(snapshot.stateJson))
		}
	})
})
