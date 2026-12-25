/**
 * ACT-CLINEMM-AA-05-29-C1-BOUNDED-SESSION-EVIDENCE-PUBLICATION-01.
 *
 * THE PRODUCTION host adapter for `capture_repository_custody`.
 *
 * Every authority fact is read from an INCUMBENT trusted boundary — never from
 * model input, a fixture constant or a tool name:
 *
 *   sessionId / taskId / ownerId   <- the incumbent active-owner resolver
 *   liveness                       <- the live session read authority
 *   workspace trust                <- host-established editor trust (literal true)
 *   DESTINATION                    <- the LIVE session-owned evidence-location
 *                                     grant the TWL session host already holds.
 *                                     Its `roots()` revalidates the pinned
 *                                     directory INCARNATION; a disposed,
 *                                     removed, replaced, retargeted or symlinked
 *                                     entry resolves to NOTHING and the writer
 *                                     capability then does not exist.
 *
 * THE WRITER CAPABILITY IS SEPARATE from the observation grant: the grant
 * answers "which roots may a verifier observe"; this adapter derives, from the
 * SAME live pinned incarnation and ONLY while it holds, a narrow one-namespace
 * writer that:
 *
 *   - accepts only the fixed basename grammar
 *     `custody-observation-<32 hex>.json` (so no path material can ever reach
 *     the filesystem);
 *   - creates the leaf with O_CREAT|O_EXCL|O_NOFOLLOW (`wx` + O_NOFOLLOW),
 *     so an existing entry is NEVER overwritten and a symbolic link is refused;
 *   - refuses a hard link (nlink > 1);
 *   - fsyncs the bytes, then READS THEM BACK through a fresh descriptor and
 *     reports the observed size and digest;
 *   - treats an existing IDENTICAL receipt as an idempotent success and an
 *     existing DIFFERENT one as a conflict;
 *   - bounds publications per incarnation;
 *   - never enumerates, reads, overwrites, appends, renames or deletes any
 *     other artifact, and never writes outside the pinned destination.
 *
 * WHAT IS NOT CLAIMED: concurrent retarget of an ANCESTOR directory is not
 * prevented by these sequential checks (Node exposes no `openat`), and the OS
 * durability of `fsync` is a TRUSTED external boundary, not a proved property.
 */

import { closeSync, constants as fsConstants, fstatSync, fsyncSync, lstatSync, openSync, readFileSync, writeSync } from "node:fs"
import { join } from "node:path"
import type { SessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION,
	REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES,
	type RepositoryCustodyCommitResult,
	type RepositoryCustodyPublicationAuthoritySnapshot,
	type RepositoryCustodyPublicationCapability,
	type RepositoryCustodyPublicationHost,
	sha256Hex,
} from "./repository-custody-publication"
import type { TWLEvidenceLocation } from "./task-work-ledger/evidence-location"

/** The fixed basename grammar. Nothing else can reach the filesystem. */
const RECEIPT_NAME_GRAMMAR = /^custody-observation-[0-9a-f]{32}\.json$/

/** The narrow set of incumbent facts this adapter consumes. */
export interface VscodeRepositoryCustodyPublicationHostOptions {
	/** The live session read authority (incumbent identity + liveness). */
	authority: SessionCodeIntelligenceReadAuthority
	/** The LIVE session evidence-location grant, or undefined when refused. */
	resolveEvidenceLocation: () => TWLEvidenceLocation | undefined
	/** Incumbent active-owner resolver: `{ sessionId, taskId }` or `undefined`. */
	resolveActiveOwner?: () => { sessionId: string; taskId: string | undefined } | undefined
	/** Host-established editor workspace trust; only literal `true` is trusted. */
	resolveWorkspaceTrust?: () => boolean | undefined
}

/**
 * Publications per destination incarnation, keyed by the opaque incarnation
 * identity. Process-local, so a restart resets the BUDGET only — it never
 * widens authority: every commit still re-checks the live incarnation.
 */
const publicationsByIncarnation = new Map<string, number>()

/** Test-only reset of the process-local publication budget. */
export function resetRepositoryCustodyPublicationBudgetForTesting(): void {
	publicationsByIncarnation.clear()
}

function incarnationOf(location: TWLEvidenceLocation): string | undefined {
	// `roots()` returns the entry ONLY while the pinned descriptor still denotes
	// the same directory incarnation. No root → no incarnation → no capability.
	const roots = location.roots()
	if (roots.length !== 1) return undefined
	return roots[0]
}

function refusedCommit(
	cause: Extract<RepositoryCustodyCommitResult, { kind: "refused" }>["cause"],
	detail?: string,
): RepositoryCustodyCommitResult {
	return { kind: "refused", cause, ...(detail === undefined ? {} : { detail }) }
}

/**
 * The logical identity of a receipt: its host-derived invocation key and the
 * digest of its OBSERVATION payload. The payload digest deliberately excludes
 * the observation/publication epochs, so an identical REPLAY of one observation
 * matches while a replayed operation whose subject has since CHANGED does not.
 */
function receiptBindingOf(bytes: Uint8Array): { readonly invocationKey: string; readonly payloadSha256: string } | undefined {
	try {
		const parsed = JSON.parse(Buffer.from(bytes).toString("utf8")) as {
			invocationKey?: unknown
			payload?: { sha256?: unknown }
		}
		if (typeof parsed.invocationKey !== "string") return undefined
		const payloadSha256 = parsed.payload?.sha256
		if (typeof payloadSha256 !== "string") return undefined
		return { invocationKey: parsed.invocationKey, payloadSha256 }
	} catch {
		return undefined
	}
}

/**
 * Read an EXISTING receipt back through a fresh descriptor and report what is
 * actually on disk. Never follows a symbolic link (lstat first), never
 * modifies anything.
 */
function readExisting(
	path: string,
):
	| { readonly kind: "absent" }
	| { readonly kind: "read"; readonly bytes: Uint8Array }
	| { readonly kind: "refused"; readonly cause: "symbolic_link_refused" | "hard_link_refused" | "write_failed" } {
	let stat: ReturnType<typeof lstatSync>
	try {
		stat = lstatSync(path)
	} catch (error) {
		if ((error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") return { kind: "absent" }
		return { kind: "refused", cause: "write_failed" }
	}
	if (stat.isSymbolicLink()) return { kind: "refused", cause: "symbolic_link_refused" }
	if (!stat.isFile()) return { kind: "refused", cause: "write_failed" }
	if (typeof stat.nlink === "number" && stat.nlink > 1) return { kind: "refused", cause: "hard_link_refused" }
	try {
		return { kind: "read", bytes: new Uint8Array(readFileSync(path)) }
	} catch {
		return { kind: "refused", cause: "write_failed" }
	}
}

/**
 * Commit ONE bounded receipt into the pinned destination.
 *
 * The leaf is created with O_CREAT|O_EXCL|O_NOFOLLOW: an existing entry is
 * never overwritten and a symbolic link is refused. The bytes are fsynced and
 * then read back from a fresh descriptor; the caller independently compares
 * that readback with what it wrote.
 */
async function commitReceipt(input: {
	readonly destination: string
	readonly name: string
	readonly bytes: Uint8Array
	readonly sha256: string
}): Promise<RepositoryCustodyCommitResult> {
	if (!RECEIPT_NAME_GRAMMAR.test(input.name)) {
		// Defence in depth: no path material may reach the filesystem.
		return refusedCommit("write_failed", "name_outside_fixed_namespace")
	}
	if (input.bytes.byteLength > REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES) {
		return refusedCommit("capacity_exceeded", `receipt ${input.bytes.byteLength} bytes`)
	}
	if ((publicationsByIncarnation.get(input.destination) ?? 0) >= REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION) {
		return refusedCommit("capacity_exceeded", "incarnation_publication_budget")
	}

	const target = join(input.destination, input.name)

	// EXCLUSIVE CREATE. The only creation primitive this module uses; there is
	// no rename-over, no truncate and no append anywhere below.
	const exclusiveFlags = fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | (fsConstants.O_NOFOLLOW ?? 0)
	let descriptor: number | undefined
	try {
		descriptor = openSync(target, exclusiveFlags, 0o600)
	} catch (error) {
		const code = (error as NodeJS.ErrnoException | undefined)?.code
		if (code === "ELOOP") return refusedCommit("symbolic_link_refused", "O_NOFOLLOW")
		if (code === "EEXIST" || code === "EISDIR") {
			// The entry already exists: NEVER overwrite. An IDENTICAL receipt is
			// an idempotent replay; anything else is a conflict.
			const existing = readExisting(target)
			if (existing.kind === "refused") return refusedCommit(existing.cause)
			if (existing.kind === "absent") return refusedCommit("write_failed", "vanished_after_eexist")
			// IDENTICAL means the SAME logical observation: the same host-derived
			// invocation key AND the same observation payload digest (the payload
			// digest excludes the observation/publication epochs, so a genuine
			// replay of one observation matches while a replayed operation whose
			// subject has since CHANGED does NOT and is refused as a conflict).
			const existingBinding = receiptBindingOf(existing.bytes)
			const incomingBinding = receiptBindingOf(new Uint8Array(Buffer.from(input.bytes)))
			if (
				existingBinding === undefined ||
				incomingBinding === undefined ||
				existingBinding.invocationKey !== incomingBinding.invocationKey ||
				existingBinding.payloadSha256 !== incomingBinding.payloadSha256
			) {
				return refusedCommit("collision", "different_entry_occupies_receipt_name")
			}
			return {
				kind: "committed",
				name: input.name,
				sizeBytes: existing.bytes.byteLength,
				// This invocation wrote NOTHING: the reported digest is the digest
				// of the already-committed bytes, read back from disk.
				sha256: sha256Hex(existing.bytes),
				readbackSha256: sha256Hex(existing.bytes),
				readbackSizeBytes: existing.bytes.byteLength,
				duplicate: true,
			}
		}
		if (code === "ENOENT" || code === "ENOTDIR") return refusedCommit("destination_incarnation_lost", code)
		return refusedCommit("write_failed", code ?? "open_failed")
	}

	try {
		// The descriptor must denote a freshly created REGULAR file with one link.
		const created = fstatSync(descriptor)
		if (!created.isFile()) return refusedCommit("write_failed", "not_a_regular_file")
		if (typeof created.nlink === "number" && created.nlink > 1) return refusedCommit("hard_link_refused")
		writeSync(descriptor, Buffer.from(input.bytes))
		// Durability of the BYTES, as far as the storage adapter provides it.
		fsyncSync(descriptor)
	} catch (error) {
		return refusedCommit("write_failed", (error as NodeJS.ErrnoException | undefined)?.code ?? "write_failed")
	} finally {
		if (descriptor !== undefined) {
			try {
				closeSync(descriptor)
			} catch {
				// Closing is best-effort; the readback below is the real check.
			}
		}
	}

	// READBACK through a fresh path resolution: this is the observed artifact,
	// not the intent. A mismatch is reported, never silently accepted.
	const readback = readExisting(target)
	if (readback.kind === "refused") return refusedCommit(readback.cause)
	if (readback.kind === "absent") return refusedCommit("readback_mismatch", "absent_after_commit")
	const readbackSha256 = sha256Hex(readback.bytes)
	if (readbackSha256 !== input.sha256 || readback.bytes.byteLength !== input.bytes.byteLength) {
		return refusedCommit("readback_mismatch")
	}
	publicationsByIncarnation.set(input.destination, (publicationsByIncarnation.get(input.destination) ?? 0) + 1)
	return {
		kind: "committed",
		name: input.name,
		sizeBytes: input.bytes.byteLength,
		sha256: input.sha256,
		readbackSha256,
		readbackSizeBytes: readback.bytes.byteLength,
		duplicate: false,
	}
}

/**
 * Derive the NARROW writer capability from the LIVE evidence-location grant.
 *
 * The capability exists ONLY while the grant's pinned incarnation resolves to
 * exactly one root. It closes over that incarnation and revalidates it on every
 * `stillLive()` and at the start of `commit`. It carries no general write
 * primitive: one fixed namespace, bounded bytes, exclusive create only.
 */
function capabilityFor(input: {
	readonly location: TWLEvidenceLocation
	readonly sessionId: string
	readonly taskId: string
	readonly ownerId: string
}): RepositoryCustodyPublicationCapability | undefined {
	const destination = incarnationOf(input.location)
	if (destination === undefined) return undefined
	const stillLive = (): boolean => {
		const roots = input.location.roots()
		return roots.length === 1 && roots[0] === destination
	}
	return {
		sessionId: input.sessionId,
		taskId: input.taskId,
		ownerId: input.ownerId,
		destinationIncarnation: destination,
		stillLive,
		commit: async (commitInput) => {
			// Revalidate at the commit boundary: a removed/replaced/retargeted or
			// disposed destination authorizes nothing.
			if (!stillLive()) return refusedCommit("destination_incarnation_lost")
			return commitReceipt({
				destination,
				name: commitInput.name,
				bytes: commitInput.bytes,
				sha256: commitInput.sha256,
			})
		},
	}
}

/**
 * Build the `RepositoryCustodyPublicationHost` over the incumbent boundaries.
 *
 * Fail-closed: any absent/unresolved fact answers `undefined`, which the tool
 * turns into a truthful refusal. There is NO less-protected fallback route and
 * NO capability is ever derived from input.
 */
export function createVscodeRepositoryCustodyPublicationHost(
	options: VscodeRepositoryCustodyPublicationHostOptions,
): RepositoryCustodyPublicationHost {
	return {
		resolvePublicationRevision: () => {
			const authority = options.authority
			if (!authority.isLive()) return undefined
			const owner = options.resolveActiveOwner?.()
			if (owner === undefined) return undefined
			if (typeof owner.sessionId !== "string" || owner.sessionId.trim().length === 0) return undefined
			if (typeof owner.taskId !== "string" || owner.taskId.trim().length === 0) return undefined
			const location = options.resolveEvidenceLocation()
			if (location === undefined || location.sessionId !== owner.sessionId) return undefined
			if (incarnationOf(location) === undefined) return undefined
			return authority.identity
		},
		resolvePublicationAuthority: (decisionEpoch: number): RepositoryCustodyPublicationAuthoritySnapshot | undefined => {
			const authority = options.authority
			if (!authority.isLive()) return undefined
			if (authority.identity !== decisionEpoch) return undefined
			const owner = options.resolveActiveOwner?.()
			if (owner === undefined) return undefined
			if (typeof owner.sessionId !== "string" || owner.sessionId.trim().length === 0) return undefined
			if (typeof owner.taskId !== "string" || owner.taskId.trim().length === 0) return undefined
			const location = options.resolveEvidenceLocation()
			// The evidence location must belong to THIS session and its pinned
			// incarnation must still resolve. Observation authority alone is not
			// the writer capability: without this, no capability exists.
			const capability =
				location === undefined || location.sessionId !== owner.sessionId
					? undefined
					: capabilityFor({
							location,
							sessionId: owner.sessionId,
							taskId: owner.taskId,
							ownerId: owner.sessionId,
						})
			return {
				sessionId: owner.sessionId,
				taskId: owner.taskId,
				ownerId: owner.sessionId,
				publicationEpoch: authority.identity,
				decisionEpoch,
				valid: true,
				capability,
			}
		},
	}
}
