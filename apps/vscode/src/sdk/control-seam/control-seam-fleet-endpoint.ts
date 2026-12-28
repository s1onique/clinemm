/**
 * ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01
 *
 * The PER-INCARNATION FLEET ENDPOINT published by a ClineMM host.
 *
 * It is NOT a second runtime and NOT a second source of truth: it is the
 * INCUMBENT `ControlSeamServer` (same NDJSON transport, same strict
 * decoding, same constant-time bearer check, same read-only authority
 * closures) bound to an incarnation-scoped, derived endpoint inside the
 * private fleet root, with the mutation grant FORCED OFF.
 *
 * Lifecycle:
 *
 *   start()   - resolve the activation (reachability AND permission);
 *               when disabled: NO directory, NO listener, NO descriptor —
 *               zero side effects;
 *               when enabled: create the incarnation directory (0700),
 *               start the listener, and ONLY THEN publish the descriptor
 *               atomically. A failed start publishes nothing.
 *   dispose() - withdraw THIS incarnation's descriptor (ownership-proven),
 *               dispose the listener (which removes its socket/token and
 *               releases ownership), and prune the now-empty directory.
 *
 * The fleet endpoint is READ-ONLY by construction: `forceMutationEnabled`
 * is `false`, so no mutation grant is ever minted for it and every write
 * operation is refused by the server with `mutation_not_authorized`. The
 * incumbent fixed-endpoint listener (which may hold a mutation grant) is
 * a DIFFERENT listener and is not touched by this module.
 */

import { chmodSync, mkdirSync } from "node:fs"
import { join } from "node:path"

import { Logger } from "@shared/services/Logger"

import type { ControlSeamAuthority } from "./control-seam-authority"
import type { ControlSeamEventBuffer } from "./control-seam-event-buffer"
import { type ControlSeamFleetActivation, resolveControlSeamFleetActivation } from "./control-seam-fleet-enrollment"
import {
	admitControlSeamFleetRoots,
	createControlSeamFleetTransportInstanceDir,
	ensureControlSeamFleetRoot,
	ensureControlSeamFleetTransportRoot,
	isControlSeamFleetSocketPathUsable,
	pruneControlSeamFleetTransportInstanceDir,
	resolveControlSeamFleetInstanceDir,
	resolveControlSeamFleetSocketPath,
	resolveControlSeamFleetTokenPath,
	resolveControlSeamFleetTransportRoot,
	resolveControlSeamFleetTransportSocketPath,
	verifyControlSeamFleetIncarnationDir,
} from "./control-seam-fleet-paths"
import {
	CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
	CONTROL_SEAM_FLEET_DOMAINS,
	type ControlSeamFleetDescriptor,
	pruneControlSeamFleetInstanceDir,
	publishControlSeamFleetDescriptor,
	removeControlSeamFleetInstanceDir,
	sanitizeControlSeamFleetLabel,
	withdrawControlSeamFleetDescriptor,
} from "./control-seam-fleet-registry"
import { createControlSeamInstanceId } from "./control-seam-ownership"
import { CONTROL_SEAM_DIR_MODE } from "./control-seam-paths"
import { CONTROL_SEAM_PROTOCOL_VERSION } from "./control-seam-protocol"
import { ControlSeamServer, type ControlSeamServerHandle } from "./control-seam-server"

/** The options for one host's fleet endpoint. */
export interface ControlSeamFleetEndpointOptions {
	/** The incumbent READ-ONLY authority seam (the existing session owner). */
	readonly authority: ControlSeamAuthority
	/** The extension version reported in the descriptor. */
	readonly extensionVersion: string
	/** The platform reported in the descriptor. */
	readonly platform: string
	/** Optional workspace LABEL — navigation metadata only. */
	readonly label?: string
	/** Environment used for path/activation resolution (tests). */
	readonly env?: NodeJS.ProcessEnv
	/** Override the fleet root (tests). */
	readonly root?: string
	/**
	 * Force the activation decision (tests only). When `undefined` the
	 * real resolver decides (reachability AND one-time enrollment).
	 */
	readonly forceActivation?: ControlSeamFleetActivation
	/**
	 * The shared event buffer, so the fleet listener reads the SAME retained
	 * production events as the incumbent listener. The fleet surface does
	 * NOT expose `clinemm_read_events`, but sharing the buffer keeps one
	 * only event owner.
	 */
	readonly eventBuffer?: ControlSeamEventBuffer
}

/** The handle of a running fleet endpoint. */
export interface ControlSeamFleetEndpointHandle {
	/** The incarnation identity published by this endpoint. */
	readonly instanceId: string
	/**
	 * The PUBLIC published alias pathname of this incarnation
	 * (`<discoveryRoot>/x-<h24>/s.sock`) — the derived discovery route a
	 * caller resolves. It is a validated symlink alias to `bindPath`.
	 */
	readonly socketPath: string
	/**
	 * ACT-CLINEMM-LRI-01-C1-C6: the PHYSICAL bind pathname the runtime's
	 * listener is actually bound to, inside its own independent private
	 * transport namespace. Never published, never supplied by a descriptor.
	 */
	readonly bindPath: string
	/** The publication descriptor. */
	readonly descriptor: ControlSeamFleetDescriptor
	/** The incumbent listener handle. */
	readonly server: ControlSeamServerHandle
	/** Withdraw this incarnation's registration and stop the listener. */
	dispose(): Promise<void>
}

/**
 * Start this host's fleet endpoint.
 *
 * Returns `undefined` when the capability is NOT active (all three of
 * reachability, permission and the explicit override are respected) — in
 * that case NO directory, NO socket, NO token and NO descriptor exist.
 *
 * A start failure is logged (never with a credential), publishes nothing
 * and returns `undefined`: a broken diagnostic endpoint must never take
 * the extension host down.
 */
export async function startControlSeamFleetEndpoint(
	options: ControlSeamFleetEndpointOptions,
): Promise<ControlSeamFleetEndpointHandle | undefined> {
	const env = options.env ?? process.env
	const activation = options.forceActivation ?? resolveControlSeamFleetActivation(env, { root: options.root })
	if (!activation.enabled) {
		if (activation.guidance) {
			Logger.log(`[ControlSeamFleet] not active (source=${activation.source})\n${activation.guidance}`)
		} else {
			Logger.log(`[ControlSeamFleet] not active (source=${activation.source}); no endpoint created`)
		}
		return undefined
	}
	const root = options.root ?? activation.root
	let instanceId: string | undefined
	// Declared OUTSIDE the try so a failure AFTER `listen()` can dispose the
	// live listener instead of leaking a reachable orphan with no owner.
	let fleetServer: ControlSeamServer | undefined
	let startedHandle: ControlSeamServerHandle | undefined
	let transportRoot: string | undefined
	try {
		ensureControlSeamFleetRoot(root)
		// ACT-CLINEMM-LRI-01-C1-C6: the runtime's listener is BOUND in its own
		// independent private TRANSPORT namespace. The discovery root stays
		// the PUBLICATION namespace, and a layout where the two are (or are
		// canonically nested in) one tree is refused: a substitution of the
		// discovery tree could otherwise redirect the pathname the runtime
		// remembers and unlinks on close.
		//
		// ACT-CLINEMM-LRI-01-C1-C7: the separation decision is made against the
		// CANONICAL identities of the two roots, and the admitted CANONICAL
		// transport root is CARRIED FORWARD from here. Every physical transport
		// path below — the exclusive per-incarnation directory, the bind
		// pathname the runtime remembers, the publication alias target, the
		// transport boundary verifier and both prune paths — is derived from
		// THAT identity, never from the configured spelling. A configured root
		// that reaches an independent private tree through an alias (the
		// platform `/tmp` alias, or an intermediate symlink bridge inside the
		// mutable discovery namespace) therefore cannot leave the runtime
		// holding a pathname that traverses the discovery tree.
		const configuredTransportRoot = resolveControlSeamFleetTransportRoot(env)
		ensureControlSeamFleetTransportRoot(configuredTransportRoot)
		const admittedRoots = admitControlSeamFleetRoots(root, configuredTransportRoot)
		transportRoot = admittedRoots.canonicalTransportRoot
		instanceId = createControlSeamInstanceId()
		// The PUBLIC derived discovery route (a validated alias to the bind
		// pathname) and the PHYSICAL bind pathname, which is derived from the
		// SAME validated instance identity inside the transport namespace. No
		// descriptor field and no caller input can select either path.
		const socketPath = resolveControlSeamFleetSocketPath(root, instanceId)
		const bindPath = resolveControlSeamFleetTransportSocketPath(transportRoot, instanceId)
		for (const candidate of [socketPath, bindPath]) {
			if (!isControlSeamFleetSocketPathUsable(candidate)) {
				throw new Error(
					`[ControlSeamFleet] a derived socket path is too long for an AF_UNIX listener (${Buffer.byteLength(candidate, "utf8")} bytes)`,
				)
			}
		}
		const dirPath = resolveControlSeamFleetInstanceDir(root, instanceId)
		mkdirSync(dirPath, { recursive: true, mode: CONTROL_SEAM_DIR_MODE })
		chmodSync(dirPath, CONTROL_SEAM_DIR_MODE)
		// EXCLUSIVE creation of this incarnation's transport directory: an
		// already-present entry is never overwritten or reclaimed.
		createControlSeamFleetTransportInstanceDir(transportRoot, instanceId)
		const tokenPath = resolveControlSeamFleetTokenPath(root, instanceId)
		// ACT-CLINEMM-LRI-01-C1-C3 (O2): the DISPOSAL BOUNDARY of this
		// incarnation is the WHOLE chain its paths were derived from — the
		// fleet root AND the derived incarnation directory — not only the
		// leaf. The leaf-only incumbent check cannot see a symlinked ROOT,
		// because the derived directory inside a substituted root is still a
		// real private directory. Revalidating the chain at disposal is what
		// keeps a refused withdrawal from becoming an unverified deletion.
		const incarnationInstanceId: string = instanceId

		const server = new ControlSeamServer({
			authority: options.authority,
			extensionVersion: options.extensionVersion,
			platform: options.platform,
			// ACT-CLINEMM-LRI-01-C1-C6: the runtime BINDS `bindPath` in the
			// private transport namespace; `socketPath` is only the validated
			// public ALIAS published after the listener is accepting.
			socketPath: bindPath,
			publishedSocketPath: socketPath,
			tokenPath,
			dirPath,
			// The fleet endpoint is a SEPARATE, READ-ONLY listener: the
			// activation decision was made above, and the mutation grant is
			// forced OFF so no write credential can ever be minted here.
			forceEnabled: true,
			forceMutationEnabled: false,
			// Point every incumbent side-file at a path that does NOT exist,
			// so the fleet listener can never read or write the legacy
			// data-dir seam records.
			optInPath: join(dirPath, "fleet-read-only.opt-in-unused"),
			mutationOptInPath: join(dirPath, "fleet-mutation-unused.json"),
			writeTokenPath: join(dirPath, "fleet-write-token-unused"),
			...(options.eventBuffer !== undefined ? { eventBuffer: options.eventBuffer } : {}),
			instanceId,
			env,
			// ACT-CLINEMM-LRI-01-C1-C3 (O2): the disposal boundary verifier is
			// the SAME chain the paths were derived from. A throw refuses every
			// pathname effect; "absent" is a genuine absence, not a refusal.
			verifyDisposalBoundary: () => verifyControlSeamFleetIncarnationDir(root, incarnationInstanceId),
			// ACT-CLINEMM-LRI-01-C1-C6: the LISTENER's own boundary is the
			// private TRANSPORT chain the bind pathname was derived from. A
			// substitution of the discovery tree therefore no longer decides
			// whether the runtime's supported close may run.
			verifyTransportBoundary: () => verifyControlSeamFleetIncarnationDir(transportRoot as string, incarnationInstanceId),
		})
		fleetServer = server
		const handle = await server.start()
		startedHandle = handle
		if (!handle) {
			pruneControlSeamFleetTransportInstanceDir(transportRoot, instanceId)
			pruneControlSeamFleetInstanceDir(root, instanceId)
			return undefined
		}
		const label = sanitizeControlSeamFleetLabel(options.label)
		const descriptor: ControlSeamFleetDescriptor = {
			v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
			instanceId,
			pid: process.pid,
			startedAt: Date.now(),
			extensionVersion: options.extensionVersion,
			platform: options.platform,
			protocolVersion: CONTROL_SEAM_PROTOCOL_VERSION,
			domains: [...CONTROL_SEAM_FLEET_DOMAINS],
			...(label !== undefined ? { label } : {}),
		}
		// PUBLISH LAST: the listener is already listening, so an advertised
		// incarnation is a reachable one.
		publishControlSeamFleetDescriptor(root, descriptor)
		const publishedInstanceId = instanceId
		const publishedTransportRoot = transportRoot
		let disposed = false
		Logger.log(`[ControlSeamFleet] published incarnation ${publishedInstanceId} under ${root}`)
		return {
			instanceId: publishedInstanceId,
			socketPath,
			bindPath,
			descriptor,
			server: handle,
			dispose: async () => {
				if (disposed) {
					return
				}
				disposed = true
				// 1. Withdraw ONLY this incarnation's registration.
				withdrawControlSeamFleetDescriptor(root, publishedInstanceId)
				// 2. Stop the listener: the supported runtime close on the
				//    PHYSICAL bind pathname, then the owned public alias, the
				//    token and the ownership record.
				await server.dispose()
				// 3. Prune the now-empty derived directories — the public
				//    incarnation directory and this incarnation's transport
				//    directory (removed only when empty).
				pruneControlSeamFleetInstanceDir(root, publishedInstanceId)
				pruneControlSeamFleetTransportInstanceDir(publishedTransportRoot, publishedInstanceId)
			},
		}
	} catch (error) {
		// ROLL BACK ONLY what THIS attempt created. A failure AFTER `listen()`
		// (e.g. a descriptor publication throw) must NOT leave a reachable
		// orphan listener: dispose the live server first (removes its socket/
		// token and releases ownership), withdraw any partially published
		// descriptor, then prune/remove the owned incarnation directory.
		if (fleetServer !== undefined) {
			try {
				await fleetServer.dispose()
			} catch {
				// Best effort: a dispose failure must not mask the rollback.
			}
		}
		if (startedHandle !== undefined && instanceId !== undefined) {
			try {
				withdrawControlSeamFleetDescriptor(root, instanceId)
			} catch {
				// Best effort: withdraw only removes this incarnation's record.
			}
		}
		if (instanceId !== undefined) {
			try {
				// Remove the derived directory only when it is empty; a leftover
				// inert directory is harmless and never another owner's.
				pruneControlSeamFleetInstanceDir(root, instanceId)
				removeControlSeamFleetInstanceDir(root, instanceId)
			} catch {
				// Best effort.
			}
			try {
				// ACT-CLINEMM-LRI-01-C1-C6: this incarnation's transport
				// directory is ours alone and is pruned only when empty. A
				// leftover inert directory is never reclaimed.
				if (transportRoot !== undefined) {
					pruneControlSeamFleetTransportInstanceDir(transportRoot, instanceId)
				}
			} catch {
				// Best effort.
			}
		}
		Logger.error("[ControlSeamFleet] failed to start the fleet endpoint:", error)
		return undefined
	}
}
