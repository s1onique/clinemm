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

import {
	closeSync,
	constants as fsConstants,
	fstatSync,
	fsyncSync,
	opendirSync,
	openSync,
	readSync,
	statSync,
	writeSync,
} from "node:fs"
import { join } from "node:path"
import type { SessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	type PersistedReceiptExpectation,
	REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION,
	REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES,
	REPOSITORY_CUSTODY_PUBLICATION_PURPOSE,
	type RepositoryCustodyCommitResult,
	type RepositoryCustodyPublicationAuthoritySnapshot,
	type RepositoryCustodyPublicationCapability,
	type RepositoryCustodyPublicationGrantSnapshot,
	type RepositoryCustodyPublicationHost,
	type RepositoryCustodyStorageContainment,
	sha256Hex,
	validatePersistedRepositoryCustodyReceipt,
} from "./repository-custody-publication"
import type { TWLEvidenceLocation } from "./task-work-ledger/evidence-location"

/** The fixed basename grammar. Nothing else can reach the filesystem. */
const RECEIPT_NAME_GRAMMAR = /^custody-observation-[0-9a-f]{32}\.json$/

/** Total retained bytes the custody namespace may ever occupy. */
const MAX_TOTAL_RETAINED_BYTES = REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES * REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION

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
	/**
	 * ACT-CLINEMM-AA-05-29-C2. THE INDEPENDENT PUBLICATION AUTHORIZATION.
	 *
	 * This is the ONLY publication-permission ingress. It is NEVER derived from
	 * `resolveEvidenceLocation()` (observation authority), from read liveness,
	 * task-scope ALL, feature registration, workspace trust, a successful Git
	 * observation, a canonical path or the existence of an evidence directory.
	 * Absent → NO publication authorization exists and NOTHING is authorized.
	 */
	resolvePublicationGrant?: () => RepositoryCustodyPublicationGrantSnapshot | undefined
	/**
	 * ACT-CLINEMM-AA-05-29-C2. Whether a SUPPORTED storage containment boundary
	 * holds. DEFAULT and production answer: `unsupported` — fail closed, which
	 * withholds BOTH the new-write path and the existing-receipt read/replay
	 * path. See REPOSITORY_CUSTODY_STORAGE_CONTAINMENT.
	 */
	resolveStorageContainment?: () => RepositoryCustodyStorageContainment
}

/**
 * IN-FLIGHT reservations, keyed by destination + receipt name. This is a
 * CONCURRENCY guard only (at most one in-flight publication per invocation
 * identity); it is NOT the retention budget. Purging it can never widen the
 * retained bound, because retention is derived from ACTUAL disk occupancy.
 */
const inflightReservations = new Set<string>()

/** Test-only reset of the in-flight reservation guard. */
export function resetRepositoryCustodyPublicationBudgetForTesting(): void {
	inflightReservations.clear()
}

/**
 * ACT-CLINEMM-AA-05-29-C2. ACTUAL retained usage of the FIXED custody namespace
 * in one destination.
 *
 * Restart-durable: it is observed from disk on every admission, so a process
 * recreation, a reused pathname or a replaced host cannot reset capacity. It is
 * BOUNDED: at most MAX+1 directory entries are inspected and only entries that
 * match the fixed receipt-name grammar count — no unbounded enumeration and no
 * read of unrelated content.
 *
 * ACT-CLINEMM-AA-05-29-C2-C1. EXACT COMPLETENESS IS REQUIRED FOR ADMISSION.
 *
 * A count/byte summary is a capacity fact ONLY when the END OF THE DIRECTORY was
 * actually OBSERVED inside the bounded scan (`readSync() === null`). Reaching the
 * read budget with entries still pending is an INCOMPLETE inventory, and a
 * partial count is never capacity: directory order is not guaranteed, so a
 * bounded prefix can consume its whole budget on unrelated names and MISS
 * retained receipts entirely. An incomplete or failed inventory is refused
 * BEFORE any mutation, and this function never widens its budget and never
 * filters away retained names to make a scan fit.
 *
 * The scan read count stays bounded at MAX+1 (`inspected` 0..MAX), so witnessing
 * exhaustion costs at most one extra read beyond the entries counted. This is a
 * bounded enumeration of one directory entry set, NOT a snapshot: a concurrent
 * directory change is not detected here, and stability of the destination
 * incarnation remains the SUPPORTED-STORAGE PREMISE, not a proved property.
 */
function retainedUsage(
	destination: string,
):
	| { readonly ok: true; readonly count: number; readonly bytes: number }
	| { readonly ok: false; readonly detail: "retention_unavailable" | "retention_scan_incomplete" } {
	let dir: ReturnType<typeof opendirSync> | undefined
	let count = 0
	let bytes = 0
	let exhausted = false
	try {
		dir = opendirSync(destination)
		for (let inspected = 0; inspected <= REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION; inspected += 1) {
			const entry = dir.readSync()
			if (entry === null) {
				// END OF DIRECTORY actually observed: the inventory is exact.
				exhausted = true
				break
			}
			if (!RECEIPT_NAME_GRAMMAR.test(entry.name)) continue
			count += 1
			try {
				bytes += statSync(join(destination, entry.name)).size
			} catch {
				return { ok: false, detail: "retention_unavailable" }
			}
		}
	} catch {
		return { ok: false, detail: "retention_unavailable" }
	} finally {
		try {
			dir?.closeSync()
		} catch {
			/* best-effort close */
		}
	}
	if (!exhausted) return { ok: false, detail: "retention_scan_incomplete" }
	return { ok: true, count, bytes }
}

function incarnationOf(location: TWLEvidenceLocation): string | undefined {
	// `roots()` returns the entry ONLY while the pinned descriptor still denotes
	// the same directory incarnation. No root → no incarnation → no capability.
	const roots = location.roots()
	if (roots.length !== 1) return undefined
	return roots[0]
}

/**
 * ACT-CLINEMM-AA-05-29-C2. Derive the EXPECTATION that a persisted candidate
 * must satisfy from the HOST-PRODUCED receipt bytes this host just built. The
 * incoming bytes come from `buildRepositoryCustodyReceipt` over the actual
 * observation — they are NOT caller input — so reading the expectation from
 * them is safe; the PERSISTED candidate is the untrusted side.
 */
function hostProducedExpectation(bytes: Uint8Array): PersistedReceiptExpectation | undefined {
	try {
		const parsed = JSON.parse(Buffer.from(bytes).toString("utf8")) as {
			invocationKey?: unknown
			session?: { sessionId?: unknown; taskId?: unknown }
			repository?: { repositoryId?: unknown }
			payload?: { sha256?: unknown; sizeBytes?: unknown }
		}
		const invocationKey = parsed.invocationKey
		const sessionId = parsed.session?.sessionId
		const taskId = parsed.session?.taskId
		const repositoryId = parsed.repository?.repositoryId
		const payloadSha256 = parsed.payload?.sha256
		const payloadSizeBytes = parsed.payload?.sizeBytes
		if (
			typeof invocationKey !== "string" ||
			typeof sessionId !== "string" ||
			typeof taskId !== "string" ||
			typeof repositoryId !== "string" ||
			typeof payloadSha256 !== "string" ||
			typeof payloadSizeBytes !== "number"
		) {
			return undefined
		}
		return { invocationKey, sessionId, taskId, repositoryId, payloadSha256, payloadSizeBytes }
	} catch {
		return undefined
	}
}

function refusedCommit(
	cause: Extract<RepositoryCustodyCommitResult, { kind: "refused" }>["cause"],
	detail?: string,
): RepositoryCustodyCommitResult {
	return { kind: "refused", cause, ...(detail === undefined ? {} : { detail }) }
}

/**
 * ACT-CLINEMM-AA-05-29-C2. Read an EXISTING receipt back through ONE descriptor
 * with a BOUNDED budget, and report what is actually on disk.
 *
 * THE DEFECTS THIS CLOSES: C1 read the leaf with `lstatSync(path)` followed by
 * an UNBOUNDED `readFileSync(path)` — a lstat-then-unbounded-path-read — and
 * parsed the bytes for their claimed identity at face value.
 *
 * Now: the descriptor is opened ONCE (O_NOFOLLOW so a symbolic link refuses at
 * the boundary), its TYPE, link count and SIZE are validated from THAT
 * descriptor (fstat, not a prior pathname stat), the size is refused up front if
 * it exceeds the receipt budget, and at most MAX+1 bytes are read through that
 * SAME descriptor. Nothing here follows a link or modifies anything.
 */
function readExisting(
	path: string,
):
	| { readonly kind: "absent" }
	| { readonly kind: "read"; readonly bytes: Uint8Array }
	| { readonly kind: "refused"; readonly cause: "symbolic_link_refused" | "hard_link_refused" | "write_failed" }
	| { readonly kind: "oversize" } {
	const readFlags = fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0)
	let descriptor: number
	try {
		descriptor = openSync(path, readFlags)
	} catch (error) {
		const code = (error as NodeJS.ErrnoException | undefined)?.code
		if (code === "ENOENT") return { kind: "absent" }
		if (code === "ELOOP") return { kind: "refused", cause: "symbolic_link_refused" }
		return { kind: "refused", cause: "write_failed" }
	}
	try {
		const stat = fstatSync(descriptor)
		if (!stat.isFile()) return { kind: "refused", cause: "write_failed" }
		if (typeof stat.nlink === "number" && stat.nlink > 1) return { kind: "refused", cause: "hard_link_refused" }
		// Refuse an oversize candidate BEFORE reading any of it.
		if (stat.size > REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES) return { kind: "oversize" }
		const buffer = Buffer.alloc(REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES + 1)
		let total = 0
		while (total <= REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES) {
			const chunk = readSync(descriptor, buffer, total, buffer.length - total, total)
			if (chunk <= 0) break
			total += chunk
		}
		if (total > REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES) return { kind: "oversize" }
		return { kind: "read", bytes: new Uint8Array(buffer.subarray(0, total)) }
	} catch {
		return { kind: "refused", cause: "write_failed" }
	} finally {
		try {
			closeSync(descriptor)
		} catch {
			/* best-effort close; the caller compares the bytes it actually read */
		}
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
	// ACT-CLINEMM-AA-05-29-C2. RETENTION is derived from ACTUAL disk occupancy
	// of the fixed custody namespace, not from a process-local counter: a
	// restart, a reused pathname or a replaced host cannot reset capacity. A
	// capacity that cannot be established refuses BEFORE any mutation.
	const retained = retainedUsage(input.destination)
	// ACT-CLINEMM-AA-05-29-C2-C1. An inventory that could not be taken, or that
	// did not reach the end of the directory inside the bounded scan, is NOT a
	// capacity fact: refuse BEFORE anything is created.
	if (!retained.ok) return refusedCommit("capacity_exceeded", retained.detail)
	if (retained.count >= REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION) {
		return refusedCommit("capacity_exceeded", "incarnation_publication_budget")
	}
	if (retained.bytes + input.bytes.byteLength > MAX_TOTAL_RETAINED_BYTES) {
		return refusedCommit("capacity_exceeded", "retained_byte_budget")
	}
	// IN-FLIGHT reservation: at most one in-flight publication per invocation
	// identity, and a reservation always consumes its slot until released.
	const reservationKey = `${input.destination}\u0000${input.name}`
	if (inflightReservations.has(reservationKey)) {
		return refusedCommit("collision", "inflight_reservation_held")
	}
	inflightReservations.add(reservationKey)
	try {
		return await commitReserved(input)
	} finally {
		inflightReservations.delete(reservationKey)
	}
}

/**
 * The commit body, run while this invocation's IN-FLIGHT reservation is held.
 * A failed or interrupted write releases the reservation but leaves whatever
 * bytes it actually created on disk: retained occupancy is derived from disk,
 * so a leftover owned partial consumes capacity like any other artifact and is
 * NEVER cleaned up by mutating an arbitrary target.
 */
async function commitReserved(input: {
	readonly destination: string
	readonly name: string
	readonly bytes: Uint8Array
	readonly sha256: string
}): Promise<RepositoryCustodyCommitResult> {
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
			// The entry already exists: NEVER overwrite.
			const existing = readExisting(target)
			if (existing.kind === "refused") return refusedCommit(existing.cause)
			if (existing.kind === "oversize") {
				return refusedCommit("receipt_integrity_invalid", "persisted_receipt_oversize")
			}
			if (existing.kind === "absent") return refusedCommit("write_failed", "vanished_after_eexist")
			// ACT-CLINEMM-AA-05-29-C2. INDEPENDENTLY validate the persisted
			// candidate against the HOST-PRODUCED observation. Its claimed
			// invocation key and payload digest are RECOMPUTED from the validated
			// persisted content — they are never taken at face value. A candidate
			// whose claimed digest does not match its own content, whose identity/
			// schema/assurance is wrong, that is noncanonical, or that simply
			// describes a DIFFERENT observation is refused.
			const expectation = hostProducedExpectation(input.bytes)
			if (expectation === undefined) {
				return refusedCommit("receipt_integrity_invalid", "host_receipt_unreadable")
			}
			const validated = validatePersistedRepositoryCustodyReceipt(existing.bytes, expectation)
			if (!validated.ok) {
				return refusedCommit("receipt_integrity_invalid", `persisted_receipt_rejected:${validated.cause}`)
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
				existing: validated.receipt,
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
	// A readback candidate larger than the receipt budget is NOT the bytes this
	// host wrote: refuse it without reading further.
	if (readback.kind === "oversize") return refusedCommit("readback_mismatch", "oversize_after_commit")
	const readbackSha256 = sha256Hex(readback.bytes)
	if (readbackSha256 !== input.sha256 || readback.bytes.byteLength !== input.bytes.byteLength) {
		return refusedCommit("readback_mismatch")
	}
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
	readonly grantDestinationIncarnation: string | undefined
}): RepositoryCustodyPublicationCapability | undefined {
	const destination = incarnationOf(input.location)
	if (destination === undefined) return undefined
	// The independent authorization must name THIS EXACT destination
	// incarnation. A grant for a different incarnation authorizes nothing.
	if (input.grantDestinationIncarnation !== destination) return undefined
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
 * ACT-CLINEMM-AA-05-29-C2. Does an INDEPENDENT publication authorization cover
 * this principal AND this one fixed purpose, under a SUPPORTED containment
 * boundary?
 *
 * Every clause is required and none of them can be satisfied by read authority,
 * location visibility, task-scope ALL, feature registration, workspace trust, a
 * successful Git observation, a canonical path or the existence of an evidence
 * directory.
 */
function grantCovers(
	grant: RepositoryCustodyPublicationGrantSnapshot | undefined,
	sessionId: string,
	taskId: string,
	containment: RepositoryCustodyStorageContainment,
): boolean {
	if (containment !== "supported") return false
	if (grant === undefined || !grant.valid) return false
	if (grant.purpose !== REPOSITORY_CUSTODY_PUBLICATION_PURPOSE) return false
	if (grant.sessionId !== sessionId) return false
	if (grant.taskId !== taskId) return false
	if (grant.ownerId !== sessionId) return false
	return true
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
	const containment = (): RepositoryCustodyStorageContainment => options.resolveStorageContainment?.() ?? "unsupported"
	return {
		resolveStorageContainment: containment,
		resolvePublicationGrantRevision: () => {
			const grant = options.resolvePublicationGrant?.()
			return grant === undefined ? undefined : grant.revision
		},
		resolvePublicationGrant: (grantDecisionEpoch: number) => {
			const grant = options.resolvePublicationGrant?.()
			if (grant === undefined) return undefined
			// The grant's OWN revision is its identity; a read epoch can never
			// stand in for it.
			return grant.revision === grantDecisionEpoch ? grant : undefined
		},
		resolvePublicationRevision: () => {
			const authority = options.authority
			if (!authority.isLive()) return undefined
			const owner = options.resolveActiveOwner?.()
			if (owner === undefined) return undefined
			if (typeof owner.sessionId !== "string" || owner.sessionId.trim().length === 0) return undefined
			if (typeof owner.taskId !== "string" || owner.taskId.trim().length === 0) return undefined
			const location = options.resolveEvidenceLocation()
			if (location === undefined || location.sessionId !== owner.sessionId) return undefined
			// ACT-CLINEMM-AA-05-29-C2. A live observation authority plus a pinned
			// evidence location is NOT publication permission. Without an
			// INDEPENDENT, valid publication authorization there is no publication
			// capability at all.
			if (!grantCovers(options.resolvePublicationGrant?.(), owner.sessionId, owner.taskId, containment())) {
				return undefined
			}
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
			// ACT-CLINEMM-AA-05-29-C2. The writer capability exists ONLY when the
			// host holds a SUPPORTED containment boundary AND an INDEPENDENT
			// publication authorization covering THIS principal, THIS pinned
			// incarnation and THIS one fixed purpose. Observation authority alone
			// mints NOTHING.
			const grant = options.resolvePublicationGrant?.()
			const capability =
				location === undefined ||
				location.sessionId !== owner.sessionId ||
				!grantCovers(grant, owner.sessionId, owner.taskId, containment())
					? undefined
					: capabilityFor({
							location,
							sessionId: owner.sessionId,
							taskId: owner.taskId,
							ownerId: owner.sessionId,
							grantDestinationIncarnation: grant?.destinationIncarnation,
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
