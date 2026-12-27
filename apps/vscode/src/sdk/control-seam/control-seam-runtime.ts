/**
 * ACT-CLINEMM-EMBEDDED-MCP-CONTROL-SEAM-RECON01
 *
 * The controller-side runtime wiring for the embedded MCP control seam.
 *
 * This module owns:
 *
 *   - the `ControlSeamServer` (the AF_UNIX listener),
 *   - the authority closures that read the EXISTING session owner,
 *   - the start/stop lifecycle.
 *
 * It is DEFAULT OFF. When the seam is OFF, `startControlSeam()` does
 * nothing beyond resolving the enablement bit: no listener, no socket
 * file, no token file, and NO change to any task state.
 */

import { basename } from "node:path"
import { Logger } from "@shared/services/Logger"
import type { PublishedTaskState } from "@/sdk/published-task-state"

import type {
	ControlSeamAuthority,
	ControlSeamCancelAuthorityOutcome,
	ControlSeamFeedbackAuthorityOutcome,
	ControlSeamStartActAuthorityOutcome,
} from "./control-seam-authority"
import { ControlSeamEventBuffer } from "./control-seam-event-buffer"
import { type ControlSeamFleetEndpointHandle, startControlSeamFleetEndpoint } from "./control-seam-fleet-endpoint"
import { sanitizeControlSeamFleetLabel } from "./control-seam-fleet-registry"
import type { ControlSeamModelProfile } from "./control-seam-protocol"
import { ControlSeamServer, type ControlSeamServerHandle } from "./control-seam-server"

/**
 * The minimal controller surface the control seam needs.
 *
 * The READ members are reads. The two WRITE members are the EXISTING
 * production seams the first mutation vertical slice routes through:
 *
 *   - `readWorkspaceRoot` — the controller's OWN installed-workspace
 *     owner. The client may only ASSERT a workspace; it can never
 *     select one.
 *   - `startAct` — the controller's EXISTING `initTask()` lifecycle.
 *     It does NOT create a second runtime: it starts a session through
 *     the SAME `ClineCore` / `LocalRuntimeHost` / `SessionRuntime` the
 *     UI uses, and it preserves the native approval authority.
 */
export interface ControlSeamControllerSurface {
	/** The active session id, or `undefined`. */
	readActiveSessionId(): string | undefined
	/** The active task id, or `undefined`. */
	readActiveTaskId(): string | undefined
	/** The host's own "a run is in flight" mirror. */
	readIsRunning(): boolean
	/** The host's own queued-prompt count. */
	readQueuedPromptCount(): number
	/**
	 * The canonical runtime snapshot for the active session, read via
	 * the existing `runtimeSnapshot()` chain
	 * (`VscodeSessionHost` -> `ClineCore` -> `LocalRuntimeHost` ->
	 * `AgentRuntime.snapshot()`).
	 */
	readRuntimeSnapshot(): { readonly status?: string; readonly runId?: string } | undefined
	/**
	 * ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: the controller-owned
	 * bounded record of the last eligible host-submitted TaskHeader
	 * presentation. A READ of an existing record — it never triggers a
	 * publication.
	 */
	readPublishedTaskState(): PublishedTaskState | undefined
	/** The controller's current conversation epoch, or `undefined`. */
	readCurrentEpoch(): number | undefined
	/**
	 * ACT-CLINEMM-MCP-SUPERVISION-V2-01: the controller's CURRENT
	 * authoritative turn phase, or `undefined`.
	 */
	readCurrentTurnPhase(): string | undefined
	/**
	 * ACT-CLINEMM-MCP-EXECUTION-CONTROL-V1-01: the controller's OWN
	 * installed-workspace root.
	 */
	readWorkspaceRoot(): Promise<string>
	/**
	 * ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the CONFIGURED model
	 * profiles, projected as identity + name + model id ONLY. No
	 * credential-bearing configuration reaches this surface.
	 */
	readModelProfiles(): readonly ControlSeamModelProfile[]
	/**
	 * ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the model identity of
	 * the ACTIVE session, read from the controller's own session state.
	 */
	readModelIdentity(): { readonly effectiveModelId?: string; readonly effectiveProviderId?: string }
	/**
	 * ACT-CLINEMM-MCP-EXECUTION-CONTROL-V1-01: start ONE task through
	 * the EXISTING `initTask()` lifecycle.
	 *
	 * ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the OPTIONAL
	 * `modelProfileId` is the RUN-SCOPED model profile the caller
	 * selected. It is pinned to THIS run only.
	 */
	startAct(input: { readonly prompt: string; readonly modelProfileId?: string }): Promise<ControlSeamStartActAuthorityOutcome>
	/**
	 * ACT-CLINEMM-MCP-SUPERVISION-V2-01: send ONE ordinary TEXT feedback
	 * message to the OWNED session through the EXISTING follow-up
	 * authority. See `ControlSeamAuthority.sendFeedback` for the
	 * approval-fence contract.
	 */
	sendFeedback(input: {
		readonly sessionId: string
		readonly expectedEpoch: number
		readonly expectedRunId?: string
		readonly text: string
	}): Promise<ControlSeamFeedbackAuthorityOutcome>
	/**
	 * ACT-CLINEMM-MCP-SUPERVISION-V2-01: cancel the OWNED session through
	 * the EXISTING `cancelTask()` lifecycle.
	 */
	cancelRun(input: {
		readonly sessionId: string
		readonly expectedEpoch: number
		readonly expectedRunId?: string
	}): Promise<ControlSeamCancelAuthorityOutcome>
}

/**
 * Build the READ-ONLY authority from the controller surface.
 *
 * The authority is a thin projection of the surface; it adds no
 * behaviour of its own.
 */
export function createControlSeamAuthority(surface: ControlSeamControllerSurface): ControlSeamAuthority {
	return {
		readActiveSessionId: () => surface.readActiveSessionId(),
		readActiveTaskId: () => surface.readActiveTaskId(),
		readIsRunning: () => surface.readIsRunning(),
		readQueuedPromptCount: () => surface.readQueuedPromptCount(),
		readRuntimeSnapshot: () => surface.readRuntimeSnapshot(),
		readPublishedTaskState: () => surface.readPublishedTaskState(),
		readCurrentEpoch: () => surface.readCurrentEpoch(),
		readCurrentTurnPhase: () => surface.readCurrentTurnPhase(),
		readModelProfiles: () => surface.readModelProfiles(),
		readModelIdentity: () => surface.readModelIdentity(),
		readWorkspaceRoot: () => surface.readWorkspaceRoot(),
		startAct: (input) => surface.startAct(input),
		sendFeedback: (input) => surface.sendFeedback(input),
		cancelRun: (input) => surface.cancelRun(input),
	}
}

/**
 * The controller-owned control-seam runtime.
 *
 * Constructed once per controller. `start()` is idempotent; `dispose()`
 * is idempotent and removes every artifact the seam created.
 */
export class ControlSeamRuntime {
	private readonly server: ControlSeamServer
	private started = false
	/**
	 * ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01: this
	 * host's per-incarnation FLEET endpoint (identity + read credential).
	 *
	 * `undefined` when the fleet capability is not active. It reuses the
	 * incumbent read-only authority and the incumbent event buffer — there
	 * is no second runtime and no second source of truth.
	 */
	private fleetEndpoint: ControlSeamFleetEndpointHandle | undefined
	/**
	 * ACT-CLINEMM-MCP-EXECUTION-CONTROL-V1-01: the bounded buffer that
	 * retains the EXISTING production events for `clinemm_read_events`.
	 *
	 * The controller feeds it from the EXISTING `onSessionEvent`
	 * publication boundary. It is NOT a new event bus.
	 */
	readonly eventBuffer = new ControlSeamEventBuffer()
	/**
	 * The environment the fleet endpoint resolves its activation from.
	 * `undefined` in production (the process environment is used); a test
	 * can supply one.
	 */
	private fleetEnv: NodeJS.ProcessEnv | undefined
	/**
	 * ACT-CLINEMM-LRI-01-C1: incarnation-bound lifecycle generation. Incremented
	 * on every start and dispose; a start captures it and a dispose advances it,
	 * so a stale in-flight startup completion can never publish a late endpoint.
	 */
	private lifecycle = 0

	constructor(server: ControlSeamServer) {
		this.server = server
	}

	/**
	 * Start the seam if it is enabled.
	 *
	 * Returns `undefined` when the seam is OFF or when the start
	 * failed. A start failure is logged (without the token) and never
	 * propagates into the controller's own lifecycle — a broken
	 * diagnostic seam must not take the extension host down.
	 */
	async start(): Promise<ControlSeamServerHandle | undefined> {
		if (this.started) {
			return this.server.activeHandle
		}
		this.started = true
		// ACT-CLINEMM-LRI-01-C1: a start/dispose interleaving is incarnation-
		// bound. If a dispose wins while `startControlSeamFleetEndpoint` is in
		// flight, the stale completion must NOT publish a late endpoint — it
		// disposes what it started and returns without starting the server.
		const generation = ++this.lifecycle
		// ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01:
		// the fleet endpoint is started through the SAME lifecycle, over the
		// SAME read-only authority. When the fleet capability is not active
		// (stable profile, explicit disable, or no one-time enrollment
		// record) this creates NO directory, NO listener and NO descriptor —
		// the disabled path has zero side effects.
		// ACT-CLINEMM-LRI-01-C1 (B5): a safe bounded navigation LABEL from the
		// controller's OWN workspace owner (basename only — never a path or
		// transcript). It is non-authoritative; absence is truthful.
		const label = await this.resolveFleetWorkspaceLabel()
		let endpoint: ControlSeamFleetEndpointHandle | undefined
		try {
			endpoint = await startControlSeamFleetEndpoint({
				authority: this.server.authority,
				extensionVersion: this.server.extensionVersion,
				platform: this.server.platform,
				eventBuffer: this.eventBuffer,
				...(label !== undefined ? { label } : {}),
				...(this.fleetEnv !== undefined ? { env: this.fleetEnv } : {}),
			})
		} catch (error) {
			Logger.error("[ControlSeam] failed to start the fleet endpoint:", error)
			endpoint = undefined
		}
		if (this.lifecycle !== generation) {
			// A dispose won during in-flight startup: never publish/leave a late
			// endpoint, and never start the server afterwards.
			if (endpoint !== undefined) {
				try {
					await endpoint.dispose()
				} catch (error) {
					Logger.error("[ControlSeam] failed to roll back a late fleet endpoint:", error)
				}
			}
			return undefined
		}
		this.fleetEndpoint = endpoint
		try {
			const handle = await this.server.start()
			if (this.lifecycle !== generation) {
				// A dispose won during server.start(): undo the late listener.
				await this.server.dispose()
				return undefined
			}
			return handle
		} catch (error) {
			Logger.error("[ControlSeam] failed to start:", error)
			return undefined
		}
	}

	/** A bounded, path-free workspace LABEL from the controller's own owner. */
	private async resolveFleetWorkspaceLabel(): Promise<string | undefined> {
		try {
			const workspaceRoot = await this.server.authority.readWorkspaceRoot()
			if (typeof workspaceRoot !== "string" || workspaceRoot.length === 0) {
				return undefined
			}
			return sanitizeControlSeamFleetLabel(basename(workspaceRoot))
		} catch {
			return undefined
		}
	}

	/** The active handle, if the seam is running. */
	get activeHandle(): ControlSeamServerHandle | undefined {
		return this.server.activeHandle
	}

	/** The published fleet incarnation handle, when the fleet endpoint is active. */
	get activeFleetEndpoint(): ControlSeamFleetEndpointHandle | undefined {
		return this.fleetEndpoint
	}

	/** Stop the seam and remove every artifact it created. */
	async dispose(): Promise<void> {
		// Invalidate any in-flight start so a stale completion cannot publish a
		// late endpoint or restart the server afterwards.
		this.lifecycle++
		this.started = false
		// Withdraw THIS incarnation's fleet registration first, so a fleet
		// caller stops seeing an instance that is shutting down.
		const fleetEndpoint = this.fleetEndpoint
		this.fleetEndpoint = undefined
		if (fleetEndpoint) {
			try {
				await fleetEndpoint.dispose()
			} catch (error) {
				Logger.error("[ControlSeam] failed to dispose the fleet endpoint:", error)
			}
		}
		await this.server.dispose()
	}
}
