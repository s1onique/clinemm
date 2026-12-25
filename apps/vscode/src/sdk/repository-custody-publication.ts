/**
 * ACT-CLINEMM-AA-05-29-C1-BOUNDED-SESSION-EVIDENCE-PUBLICATION-01.
 *
 * THE GAP THIS CLOSES
 * -------------------
 * AA-05-29 delivered the TYPED repository custody FACTS (`inspect_git` returns
 * bounded identity/cleanliness evidence) and proved that the durable EXTERNAL
 * publication of such an observation had no route:
 *
 *   - `inspect_git` is read-only: it returns facts and creates nothing;
 *   - `openTWLEvidenceLocation` yields OBSERVATION roots only — its own notice
 *     says "Observation authority is not mutation authority", and the granted
 *     object carries no write primitive;
 *   - `inspect_task_evidence` is a closed read-only view;
 *   - `scoped_integrity_verify` verifies bytes that ALREADY exist.
 *
 * So an explicitly authorized request could NOT obtain and durably retain a
 * typed host-produced custody observation, bound to its session/task,
 * repository and observed subject, in the host-designated evidence destination
 * outside the audited workspace. That is the single objective this module
 * addresses. It does NOT implement arbitrary file creation, an exact legacy
 * text artifact, raw porcelain text or a count, a second mechanism to
 * circumvent a refusal, or any completion/verification authority.
 *
 * WHAT THIS IS
 * ------------
 * ONE model-facing action, ONE fixed operation:
 *
 *     capture_repository_custody({ operationId })
 *
 * The request can express NOTHING else: no path, filename, root, session, task,
 * subject, command, byte content, template, kind, overwrite/append flag. Any
 * `operationId` is CORRELATION DATA only — it is hashed together with
 * host-owned facts and is NEVER path material.
 *
 * The receipt is produced from the ACTUAL host-owned result of the incumbent
 * repository inspection (`runInspectGit`), never from caller-supplied facts or
 * copied model text, and it is retained in the incumbent session's designated
 * evidence directory through a HOST-OWNED writer capability:
 *
 *   - the observation authority and the publication authority are SEPARATE
 *     capabilities. Read authority, task ALL, `readFiles` approval,
 *     `evidenceLocations` visibility, registration, toolchain readiness, a
 *     model assertion, a prior failed write or a successful observation alone
 *     are NOT publication authority;
 *   - the publication capability is a host-owned object supplied ONLY by the
 *     host seam. It is not derivable from input, and an absent answer fails
 *     closed;
 *   - the destination is the host's own pinned evidence-directory incarnation,
 *     RE-RESOLVED at use and at the commit boundary; a removed, replaced,
 *     retargeted, disposed or unreadable destination authorizes nothing;
 *   - the leaf is created with exclusive-create semantics. An existing entry
 *     is NEVER overwritten: an identical replay is an idempotent success, a
 *     different one is a CONFLICT refusal.
 *
 * WHAT THIS IS NOT
 * ----------------
 * A SUCCESS result means "an observation was PUBLISHED". It does not mean
 * "obligation verified", "subject qualified", "artifact installed", "clean for
 * ever", "native containment proven" or "a historical command was admitted".
 *
 * ASSURANCE: the durable bytes share the filesystem authority of the workload,
 * so the receipt is honestly marked NON-AUTHORITATIVE. Its digest is a
 * HOST-SIDE binding of the bytes this host wrote and read back; a digest is not
 * semantic truth, trust or authenticity. No independent anchor is claimed, and
 * no verification credit, TWL settlement, ledger schema or root attestation is
 * touched.
 *
 * TRUSTED EXTERNAL BOUNDARY: the filesystem/kernel (O_CREAT|O_EXCL semantics,
 * `lstat` mode bits, `nlink`, `device`/`inode` identity, `fsync` durability of
 * bytes to the storage adapter), the host clock and the hash implementation are
 * TRUSTED, not proved here. Dafny does not prove any of them, and this module
 * does NOT claim that the working tree is an atomic snapshot or that a
 * CONCURRENT retarget of an ancestor directory is prevented by the sequential
 * checks it performs. See `REPOSITORY_CUSTODY_TRUSTED_BOUNDARY`.
 */

import { createHash } from "node:crypto"
import { type AgentTool, type AgentToolContext, createTool } from "@cline/shared"
import { z } from "zod"
import { type InspectGitResult, type RepositoryInspectionAuthority, runInspectGit } from "./repository-inspection"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"

/**
 * Resolve the incumbent observation authority AT USE, with exactly the
 * fail-closed discipline the read tools use (an absent revision or an absent
 * snapshot is `authority_unbound`). Local to this producer so the read-tool
 * module's export surface stays unchanged.
 */
function resolveObservationAuthority(
	host: RepositoryInspectionHost,
): { ok: true; authority: RepositoryInspectionAuthority } | { ok: false; reason: "authority_unbound" } {
	const decisionEpoch = host.resolveAuthorityRevision()
	if (decisionEpoch === undefined) return { ok: false, reason: "authority_unbound" }
	const snapshot = host.resolveAuthority(decisionEpoch)
	if (snapshot === undefined) return { ok: false, reason: "authority_unbound" }
	return {
		ok: true,
		authority: {
			authorizedRoot: snapshot.authorizedRoot,
			taskId: snapshot.taskId,
			ownerId: snapshot.ownerId,
			grantEpoch: snapshot.grantEpoch,
			decisionEpoch: snapshot.decisionEpoch,
			valid: snapshot.valid,
			resolvePathAuthority: snapshot.resolvePathAuthority,
		},
	}
}

/** The ONE model-visible action name. */
export const CAPTURE_REPOSITORY_CUSTODY_TOOL_NAME = "capture_repository_custody"

/** Versioned receipt schema identity. Bumping this is a breaking change. */
export const REPOSITORY_CUSTODY_RECEIPT_SCHEMA = "cline.custody-observation.receipt.v1"

/** The single receipt kind this producer may ever mint. */
export const REPOSITORY_CUSTODY_RECEIPT_KIND = "repository_custody_observation"

/**
 * Honest assurance class: the durable bytes live in the session evidence
 * directory, which shares filesystem authority with the workload. Nothing here
 * is independently anchored.
 */
export const REPOSITORY_CUSTODY_ASSURANCE = "non_authoritative_shared_workload_filesystem"

/** Fixed host-produced namespace. Never derived from a request value. */
export const REPOSITORY_CUSTODY_RECEIPT_PREFIX = "custody-observation-"

/** Bounded receipt size. A larger canonical serialization is refused. */
export const REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES = 8_192

/** Bounded publications per destination incarnation (product bound). */
export const REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION = 32

/** Canonicalisation description recorded inside the receipt. */
export const REPOSITORY_CUSTODY_CANONICALISATION = "json.object.insertion-order.v1"

/**
 * ACT-CLINEMM-AA-05-29-C2. The ONE fixed purpose a publication authorization
 * may name. A grant for any other purpose is not authority for this operation.
 */
export const REPOSITORY_CUSTODY_PUBLICATION_PURPOSE = "repository_custody_observation_publication"

/**
 * ACT-CLINEMM-AA-05-29-C2. Whether the host holds a SUPPORTED storage
 * containment boundary: a host-owned protected destination or supported
 * directory-relative handle operations that confine EVERY create/inspect/
 * readback path to the pinned destination even while an out-of-band actor with
 * write access to the session-data directory may retarget an ancestor.
 *
 * `unsupported` is the FAIL-CLOSED answer and is the truthful production answer
 * on this platform: Node exposes no `openat`, the incumbent storage primitives
 * are path-based, and a pre/post pathname check is NOT confinement. An
 * `unsupported` host authorizes NOTHING — neither a new write nor an unsafe
 * replay/read path.
 */
export type RepositoryCustodyStorageContainment = "supported" | "unsupported"

/**
 * The HOST-OWNED, INDEPENDENT publication authorization.
 *
 * It answers ONE question: "may THIS fixed publication write ONE bounded receipt
 * for THIS repository, THIS session/task/owner and THIS destination incarnation,
 * for THIS single purpose". It is NOT derived from read approval, location
 * visibility, task-scope ALL, feature registration, workspace trust, a
 * successful Git observation, a canonical path or the existence of an evidence
 * directory. It carries its OWN monotonic revision, separate from the
 * observation read identity — a read epoch can never stand in for a grant.
 */
export interface RepositoryCustodyPublicationGrantSnapshot {
	/** Opaque, host-minted grant identity. */
	readonly grantId: string
	/** The grant's OWN monotonic revision (never the read identity). */
	readonly revision: number
	readonly sessionId: string
	readonly taskId: string
	readonly ownerId: string
	/** The repository identity this grant authorizes (opaque digest). */
	readonly repositoryId: string
	/** The destination incarnation this grant authorizes. */
	readonly destinationIncarnation: string
	/** Must equal {@link REPOSITORY_CUSTODY_PUBLICATION_PURPOSE}. */
	readonly purpose: string
	/** False once revoked, withdrawn, replaced or stale. */
	readonly valid: boolean
}

/**
 * The explicit trusted external boundary. Nothing in this list is PROVED by the
 * formal model or by the witnesses; it is DECLARED so a reader cannot mistake
 * a sequential-check guarantee for an atomic one.
 */
export const REPOSITORY_CUSTODY_TRUSTED_BOUNDARY = Object.freeze([
	"filesystem_kernel: O_CREAT|O_EXCL refuses an existing entry; lstat mode bits and nlink are truthful",
	"filesystem_kernel: device/inode identity is stable while a descriptor is held",
	"filesystem_kernel: fsyncSync durability of written bytes to the storage adapter",
	"host_clock: the reported observation and publication epochs are the host's own",
	"hash: sha256 is collision-resistant",
	"concurrent_ancestor_retarget: NOT prevented by the sequential checks in this module — an out-of-band actor with write access to the session-data directory can still race a rename between the incarnation check and the write",
] as const)

/** Strict input contract: correlation data ONLY. */
export const CaptureRepositoryCustodyToolInputSchema = z
	.object({
		operationId: z.string().min(1),
	})
	.strict()

const CAPTURE_REPOSITORY_CUSTODY_INPUT_JSON_SCHEMA = {
	type: "object",
	properties: {
		operationId: {
			type: "string",
			description:
				"Caller correlation identity for this publication attempt. It is correlation data ONLY: it is never used as a path, filename or authority, and the host mints every identity in the receipt.",
		},
	},
	required: ["operationId"],
	additionalProperties: false,
} as const

export const CAPTURE_REPOSITORY_CUSTODY_TOOL_DESCRIPTION =
	"Bounded, host-owned PUBLICATION of ONE freshly observed repository custody observation. " +
	"Performs one fixed operation: it re-runs the incumbent read-only Git custody inspection against the task-authorized repository and, " +
	"only when BOTH the live observation authority AND a SEPARATE host-owned publication capability are present, durably retains a typed, " +
	"versioned receipt in the host session's designated evidence directory (outside the audited repository). " +
	"The request accepts ONLY an operationId: there is NO path, filename, root, session/task selector, command, byte content, template, " +
	"kind or overwrite flag, and a hostile operationId never becomes a filename. " +
	"A receipt is NEVER overwritten: an identical replay is an idempotent success, a different one is refused as a conflict. " +
	"Publication is NOT verification, qualification, settlement or authority: a published receipt is an observation at its own observation time, " +
	"it does not imply the working tree is currently clean, it is NOT an atomic snapshot, and its digest is a host-side readback binding, " +
	"not semantic truth. The receipt is honestly marked non-authoritative. " +
	"This tool writes nothing into the audited workspace, changes no ledger and grants no shell, editor or completion authority."

/** Why a publication attempt did not produce a published receipt. */
export type RepositoryCustodyRefusal =
	/** The request was not the closed `{ operationId }` shape. */
	| "request_invalid"
	/** The invocation was cancelled before the commit point. */
	| "cancelled"
	/** No live OBSERVATION authority was resolvable. */
	| "observation_authority_unavailable"
	/** The incumbent inspection did not return an admitted COMPLETE result. */
	| "observation_not_complete"
	/** The returned facts were not a bounded, truthful subject identity. */
	| "observation_subject_invalid"
	/** No live, separately held PUBLICATION capability was resolvable. */
	| "publication_authority_unavailable"
	/** The publication capability's epoch/session moved between entry and use. */
	| "publication_authority_stale"
	/** Observation and publication principals are not the same session/task. */
	| "publication_principal_mismatch"
	/** The host-owned destination incarnation was not resolvable. */
	| "destination_unavailable"
	/** The destination incarnation was gone/replaced at or before the commit. */
	| "destination_incarnation_lost"
	/** A DIFFERENT entry already occupies the receipt name. */
	| "collision"
	/** A symbolic link occupies the receipt name. */
	| "symbolic_link_refused"
	/** A hard link (nlink > 1) occupies the receipt name. */
	| "hard_link_refused"
	/** The bounded receipt size or publication count was exceeded. */
	| "capacity_exceeded"
	/** The adapter could not write the bytes. */
	| "write_failed"
	/** The readback did not reproduce the bytes this host wrote. */
	| "readback_mismatch"
	/** Authority was lost between the entry decision and the commit point. */
	| "authority_lost_at_commit"
	/** No independent, separately granted PUBLICATION authorization was resolvable. */
	| "publication_grant_unavailable"
	/** The independent publication authorization was revoked/replaced or moved. */
	| "publication_grant_stale"
	/** The publication authorization does not cover this principal/repository/destination/purpose. */
	| "publication_grant_scope_mismatch"
	/** The host holds NO supported storage containment boundary: nothing may be written or read. */
	| "destination_containment_unsupported"
	/** A persisted receipt candidate failed strict schema/payload/identity validation. */
	| "receipt_integrity_invalid"

/** What the host-owned persistence adapter reports. */
export type RepositoryCustodyCommitResult =
	| {
			readonly kind: "committed"
			/** Basename actually committed inside the destination. */
			readonly name: string
			/** Bytes this invocation wrote (or the identical existing bytes). */
			readonly sizeBytes: number
			/** sha256 of the bytes this invocation would write. */
			readonly sha256: string
			/** sha256 obtained by READING the committed bytes back. */
			readonly readbackSha256: string
			/** Size obtained by READING the committed bytes back. */
			readbackSizeBytes: number
			/** True when an IDENTICAL receipt already existed (idempotent replay). */
			readonly duplicate: boolean
			/**
			 * ACT-CLINEMM-AA-05-29-C2. On an idempotent replay: the VALIDATED
			 * EXISTING receipt read from disk. The tool binds the replay result to
			 * THIS persisted evidence (its subject and its recorded epochs), never
			 * to a freshly constructed observation presented as prior persisted
			 * evidence.
			 */
			readonly existing?: RepositoryCustodyReceipt
	  }
	| {
			readonly kind: "refused"
			readonly cause:
				| "destination_unavailable"
				| "destination_containment_unsupported"
				| "destination_incarnation_lost"
				| "collision"
				| "symbolic_link_refused"
				| "hard_link_refused"
				| "capacity_exceeded"
				| "receipt_integrity_invalid"
				| "write_failed"
				| "readback_mismatch"
				| "authority_lost_at_commit"
			readonly detail?: string
	  }

/**
 * The HOST-OWNED publication capability.
 *
 * It is a distinct object from the observation grant: the observation grant
 * answers "where may a verifier OBSERVE"; this capability answers "may THIS
 * fixed publication write THESE bounded bytes into THIS pinned incarnation".
 * Only the host constructs it, it is never derived from input, and it carries
 * no general write primitive — one fixed namespace, one bounded commit call,
 * revalidated at the commit boundary.
 */
export interface RepositoryCustodyPublicationCapability {
	/** The session this capability belongs to (host fact). */
	readonly sessionId: string
	/** The task this capability belongs to (host fact). */
	readonly taskId: string
	/** The active owner identity (host fact). */
	readonly ownerId: string
	/** Opaque identity of the pinned destination incarnation. */
	readonly destinationIncarnation: string
	/** Is the capability STILL live at this instant? Fail closed on any doubt. */
	readonly stillLive: () => boolean
	/** Commit bounded bytes. NEVER overwrites an existing entry. */
	readonly commit: (input: {
		readonly name: string
		readonly bytes: Uint8Array
		readonly sha256: string
	}) => Promise<RepositoryCustodyCommitResult>
}

/** Publication-capability facts at USE time. Absent answers fail closed. */
export interface RepositoryCustodyPublicationAuthoritySnapshot {
	readonly sessionId: string
	readonly taskId: string
	readonly ownerId: string
	/** Monotonic publication-capability revision this decision was taken on. */
	readonly publicationEpoch: number
	/** The decision epoch the host answered for. */
	readonly decisionEpoch: number
	readonly valid: boolean
	/** Absent when the host holds no live writer capability. */
	readonly capability: RepositoryCustodyPublicationCapability | undefined
}

/**
 * The host seam for publication. Production wires this to the incumbent session
 * evidence location; tests inject a deterministic double. An absent answer
 * fails closed — there is NO less-protected fallback route.
 */
export interface RepositoryCustodyPublicationHost {
	/** Monotonic publication-capability revision, or undefined when unavailable. */
	resolvePublicationRevision(): number | undefined
	/** Publication facts at USE time for the decision epoch captured at entry. */
	resolvePublicationAuthority(decisionEpoch: number): RepositoryCustodyPublicationAuthoritySnapshot | undefined
	/**
	 * ACT-CLINEMM-AA-05-29-C2. Whether a SUPPORTED storage containment boundary
	 * is available. `unsupported` withholds BOTH the new-write path and the
	 * existing-receipt read/replay path — an unsafe route is never admitted.
	 */
	resolveStorageContainment(): RepositoryCustodyStorageContainment
	/**
	 * ACT-CLINEMM-AA-05-29-C2. The INDEPENDENT publication-authorization
	 * revision (its OWN monotonic counter, never the observation read identity),
	 * or undefined when no such authorization exists.
	 */
	resolvePublicationGrantRevision(): number | undefined
	/** The independent publication authorization at USE time. */
	resolvePublicationGrant(grantDecisionEpoch: number): RepositoryCustodyPublicationGrantSnapshot | undefined
}

/** The truthful observed subject, as the incumbent inspection reported it. */
export interface RepositoryCustodySubject {
	readonly headSha: string
	readonly treeSha: string
	readonly branch: string | null
	readonly detached: boolean
	readonly dirty: boolean
	readonly staged: boolean
	readonly unstaged: boolean
	readonly untracked: boolean
	readonly stashCount: number | "unavailable"
	readonly worktreeCount: number | "unavailable"
	readonly isPrimaryWorktree: boolean | "unavailable"
	readonly markers: {
		readonly indexLock: InspectGitResult["markers"]["indexLock"]
		readonly mergeHead: InspectGitResult["markers"]["mergeHead"]
		readonly cherryPickHead: InspectGitResult["markers"]["cherryPickHead"]
		readonly rebaseInProgress: InspectGitResult["markers"]["rebaseInProgress"]
	}
	readonly unavailableFields: readonly string[]
}

/** The canonical, versioned receipt this producer may mint. */
export interface RepositoryCustodyReceipt {
	readonly schema: string
	readonly receiptKind: string
	readonly assurance: string
	readonly publicationId: string
	readonly observationId: string
	/** sha256 invocation key: correlation + idempotence identity. */
	readonly invocationKey: string
	readonly session: { readonly sessionId: string; readonly taskId: string }
	readonly repository: { readonly repositoryId: string; readonly pathDisclosure: "withheld" }
	readonly subject: RepositoryCustodySubject
	readonly observation: {
		readonly completeness: "complete"
		readonly hostObservationEpochMs: number
		readonly hostDecisionEpoch: number
	}
	/** The digest/size binding of the OBSERVATION payload (not self-referential). */
	readonly payload: {
		readonly canonicalisation: string
		readonly sha256: string
		readonly sizeBytes: number
	}
	readonly publication: {
		readonly hostPublicationEpochMs: number
		readonly result: "published"
		readonly destination: "session_evidence_directory"
	}
}

/** What the tool reports back. */
export interface CaptureRepositoryCustodyResult {
	readonly operationId: string
	readonly status: "published" | "refused" | "failed" | "cancelled"
	readonly reason?: RepositoryCustodyRefusal
	readonly publicationId?: string
	readonly observationId?: string
	readonly receiptName?: string
	readonly sizeBytes?: number
	readonly sha256?: string
	readonly readbackSha256?: string
	readonly duplicate?: boolean
	readonly subject?: RepositoryCustodySubject
	/**
	 * ACT-CLINEMM-AA-05-29-C2. On an idempotent replay: the PERSISTED receipt's
	 * ORIGINAL recorded epochs. The volatile epochs are excluded from the logical
	 * comparison but are preserved and reported, never replaced by a fresh
	 * observation's epochs.
	 */
	readonly recordedEpochs?: { readonly observation: number; readonly publication: number }
	readonly assurance?: string
	readonly note?: string
}

const SHA40 = /^[0-9a-f]{40}$/
const SHA256_HEX = /^[0-9a-f]{64}$/

/** sha256 of a string or byte sequence, as lowercase hex. */
export function sha256Hex(input: string | Uint8Array): string {
	return createHash("sha256").update(input).digest("hex")
}

/**
 * The opaque repository identity: a digest of the task-authorized root. The raw
 * path is NEVER disclosed to the model and never enters the receipt.
 */
export function repositoryIdentityFor(authorizedRoot: string): string {
	return sha256Hex(`cline.repository.root.v1\u0000${authorizedRoot}`)
}

/**
 * Validate the incumbent inspection result as a bounded, truthful SUBJECT.
 *
 * Fail closed: a missing identity, a malformed sha, an absent required boolean
 * or a non-`complete` status is NOT a publishable subject. Optional facts
 * (`branch`) are represented HONESTLY as absent rather than fabricated, and an
 * unknown custody fact stays `unavailable`.
 */
export function subjectFromInspectGitResult(result: InspectGitResult): RepositoryCustodySubject | undefined {
	if (result.status !== "complete") return undefined
	const head = result.headSha
	const tree = result.treeSha
	if (typeof head !== "string" || !SHA40.test(head)) return undefined
	if (typeof tree !== "string" || !SHA40.test(tree)) return undefined
	if (typeof result.dirty !== "boolean") return undefined
	if (typeof result.staged !== "boolean") return undefined
	if (typeof result.unstaged !== "boolean") return undefined
	if (typeof result.untracked !== "boolean") return undefined
	const branch = typeof result.branch === "string" && result.branch.length > 0 ? result.branch : null
	return {
		headSha: head,
		treeSha: tree,
		branch,
		// A detached HEAD is exactly the case the incumbent reports with NO
		// branch while a valid HEAD identity exists. Never fabricate a branch.
		detached: branch === null,
		dirty: result.dirty,
		staged: result.staged,
		unstaged: result.unstaged,
		untracked: result.untracked,
		stashCount: result.stashCount,
		worktreeCount: result.worktreeCount,
		isPrimaryWorktree: result.isPrimaryWorktree,
		markers: {
			indexLock: result.markers.indexLock,
			mergeHead: result.markers.mergeHead,
			cherryPickHead: result.markers.cherryPickHead,
			rebaseInProgress: result.markers.rebaseInProgress,
		},
		unavailableFields: [...result.unavailableFields],
	}
}

/**
 * The invocation key. Host-owned facts plus the correlation id only; the
 * correlation id is HASHED and never used as path material.
 */
export function invocationKeyFor(input: {
	readonly sessionId: string
	readonly taskId: string
	readonly repositoryId: string
	readonly operationId: string
	readonly payloadSha256: string
}): string {
	return sha256Hex(
		[
			"cline.custody-observation.invocation.v1",
			input.sessionId,
			input.taskId,
			input.repositoryId,
			input.operationId,
			input.payloadSha256,
		].join("\u0000"),
	)
}

/**
 * ACT-CLINEMM-AA-05-29-C2. The STABLE LOGICAL invocation / correlation identity:
 * session, task, repository and the caller's correlation id — deliberately
 * WITHOUT the observation payload.
 *
 * THE DEFECT THIS CLOSES. C1 derived the receipt BASENAME from the
 * payload-bound invocation key, so the same logical invocation re-run after the
 * observed subject changed minted a SECOND receipt under a different name. One
 * logical invocation could therefore silently accumulate multiple committed
 * publications.
 *
 * The logical identity is the receipt NAME (so one invocation owns at most one
 * name); the payload-bound `invocationKey` stays the identity + idempotence
 * binding INSIDE the receipt, so a persisted receipt that describes a DIFFERENT
 * observation than the one this invocation just produced is refused as a
 * conflict rather than reported as an exact replay.
 */
export function logicalInvocationKeyFor(input: {
	readonly sessionId: string
	readonly taskId: string
	readonly repositoryId: string
	readonly operationId: string
}): string {
	return sha256Hex(
		[
			"cline.custody-observation.logical-invocation.v1",
			input.sessionId,
			input.taskId,
			input.repositoryId,
			input.operationId,
		].join("\u0000"),
	)
}

/** The fixed, host-produced receipt basename for a LOGICAL invocation identity. */
export function receiptNameFor(logicalInvocationKey: string): string {
	return `${REPOSITORY_CUSTODY_RECEIPT_PREFIX}${logicalInvocationKey.slice(0, 32)}.json`
}

/** Host-minted publication identity derived from the invocation key. */
export function publicationIdFor(invocationKey: string): string {
	return `pub-${sha256Hex(`cline.custody-observation.publication.v1\u0000${invocationKey}`).slice(0, 32)}`
}

/** Host-minted observation identity derived from the invocation key. */
export function observationIdFor(invocationKey: string): string {
	return `obs-${sha256Hex(`cline.custody-observation.observation.v1\u0000${invocationKey}`).slice(0, 32)}`
}

/**
 * Deterministic canonical serialization: object members in INSERTION order,
 * arrays in order, no whitespace. Property order is fixed by the types above,
 * so the same receipt always serializes to the same bytes.
 */
export function canonicalJson(value: unknown): string {
	return JSON.stringify(value)
}

/** The observation payload that the receipt's digest binds. */
export function observationPayload(input: {
	readonly repositoryId: string
	readonly subject: RepositoryCustodySubject
	readonly sessionId: string
	readonly taskId: string
}): Record<string, unknown> {
	return {
		repository: { repositoryId: input.repositoryId, pathDisclosure: "withheld" },
		session: { sessionId: input.sessionId, taskId: input.taskId },
		subject: input.subject,
	}
}

/**
 * Build the canonical receipt and its exact bytes.
 *
 * The `payload.sha256` is the digest of the OBSERVATION payload only — it is
 * NOT self-referential and it is NOT a signature, an anchor or a truth claim.
 * The file-level digest is computed over these exact bytes and checked against
 * the READBACK.
 */
export function buildRepositoryCustodyReceipt(input: {
	readonly invocationKey: string
	readonly sessionId: string
	readonly taskId: string
	readonly repositoryId: string
	readonly subject: RepositoryCustodySubject
	readonly observationEpochMs: number
	readonly decisionEpoch: number
	readonly publicationEpochMs: number
}): { readonly receipt: RepositoryCustodyReceipt; readonly bytes: Uint8Array; readonly sha256: string } {
	const payloadText = canonicalJson(
		observationPayload({
			repositoryId: input.repositoryId,
			subject: input.subject,
			sessionId: input.sessionId,
			taskId: input.taskId,
		}),
	)
	const receipt: RepositoryCustodyReceipt = {
		schema: REPOSITORY_CUSTODY_RECEIPT_SCHEMA,
		receiptKind: REPOSITORY_CUSTODY_RECEIPT_KIND,
		assurance: REPOSITORY_CUSTODY_ASSURANCE,
		publicationId: publicationIdFor(input.invocationKey),
		observationId: observationIdFor(input.invocationKey),
		invocationKey: input.invocationKey,
		session: { sessionId: input.sessionId, taskId: input.taskId },
		repository: { repositoryId: input.repositoryId, pathDisclosure: "withheld" },
		subject: input.subject,
		observation: {
			completeness: "complete",
			hostObservationEpochMs: input.observationEpochMs,
			hostDecisionEpoch: input.decisionEpoch,
		},
		payload: {
			canonicalisation: REPOSITORY_CUSTODY_CANONICALISATION,
			sha256: sha256Hex(payloadText),
			sizeBytes: Buffer.byteLength(payloadText, "utf8"),
		},
		publication: {
			hostPublicationEpochMs: input.publicationEpochMs,
			result: "published",
			destination: "session_evidence_directory",
		},
	}
	const text = canonicalJson(receipt as unknown as Record<string, unknown>)
	const bytes = new Uint8Array(Buffer.from(`${text}\n`, "utf8"))
	return { receipt, bytes, sha256: sha256Hex(bytes) }
}

/** Structural validation of a persisted receipt candidate. */
export interface PersistedReceiptExpectation {
	readonly invocationKey: string
	readonly sessionId: string
	readonly taskId: string
	readonly repositoryId: string
	readonly payloadSha256: string
	readonly payloadSizeBytes: number
}

export type PersistedReceiptValidation =
	| {
			readonly ok: true
			readonly receipt: RepositoryCustodyReceipt
			readonly payloadText: string
			readonly payloadSha256: string
			readonly payloadSizeBytes: number
	  }
	| {
			readonly ok: false
			readonly cause: "malformed" | "oversize" | "schema" | "payload_binding" | "identity" | "canonical"
	  }

const RECEIPT_TOP_LEVEL_KEYS = [
	"schema",
	"receiptKind",
	"assurance",
	"publicationId",
	"observationId",
	"invocationKey",
	"session",
	"repository",
	"subject",
	"observation",
	"payload",
	"publication",
] as const

const SUBJECT_KEYS = [
	"headSha",
	"treeSha",
	"branch",
	"detached",
	"dirty",
	"staged",
	"unstaged",
	"untracked",
	"stashCount",
	"worktreeCount",
	"isPrimaryWorktree",
	"markers",
	"unavailableFields",
] as const

const MARKER_KEYS = ["indexLock", "mergeHead", "cherryPickHead", "rebaseInProgress"] as const

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function hasExactKeySet(record: Record<string, unknown>, keys: readonly string[]): boolean {
	const actual = Object.keys(record)
	if (actual.length !== keys.length) return false
	return keys.every((key) => Object.hasOwn(record, key))
}

function optionalCountOrUnavailable(value: unknown): boolean {
	if (value === "unavailable") return true
	return typeof value === "number" && Number.isInteger(value) && value >= 0
}

function isValidMarkerValue(value: unknown): boolean {
	return typeof value === "boolean" || typeof value === "string"
}

/** Strict schema validation of a persisted SUBJECT candidate. Fail closed. */
function isValidPersistedSubject(value: unknown): value is RepositoryCustodySubject {
	if (!isPlainRecord(value)) return false
	if (!hasExactKeySet(value, SUBJECT_KEYS)) return false
	if (typeof value.headSha !== "string" || !SHA40.test(value.headSha)) return false
	if (typeof value.treeSha !== "string" || !SHA40.test(value.treeSha)) return false
	if (!(value.branch === null || typeof value.branch === "string")) return false
	for (const flag of ["detached", "dirty", "staged", "unstaged", "untracked"] as const) {
		if (typeof value[flag] !== "boolean") return false
	}
	if (!optionalCountOrUnavailable(value.stashCount)) return false
	if (!optionalCountOrUnavailable(value.worktreeCount)) return false
	if (!(value.isPrimaryWorktree === "unavailable" || typeof value.isPrimaryWorktree === "boolean")) return false
	if (!isPlainRecord(value.markers)) return false
	if (!hasExactKeySet(value.markers, MARKER_KEYS)) return false
	for (const key of MARKER_KEYS) {
		if (!isValidMarkerValue(value.markers[key])) return false
	}
	if (!Array.isArray(value.unavailableFields)) return false
	if (!value.unavailableFields.every((entry) => typeof entry === "string")) return false
	return true
}

/**
 * ACT-CLINEMM-AA-05-29-C2. INDEPENDENTLY validate a persisted receipt candidate.
 *
 * THE DEFECT THIS CLOSES. C1 accepted the persisted receipt's embedded
 * `invocationKey` and `payload.sha256` AT FACE VALUE, so bytes that disagreed
 * with their own claimed digest were accepted as an identical idempotent replay.
 *
 * This validator refuses an oversize candidate before parsing, enforces the
 * EXACT key set of every typed object, validates every required type and the
 * derived identities, RECOMPUTES the payload text/digest/size from the validated
 * persisted content and compares them against BOTH the persisted claim and the
 * EXPECTED host-produced payload, requires the candidate to be the canonical
 * serialization of its own validated content, and requires
 * schema/kind/assurance/session/task/repository/invocation identity to equal the
 * expected values. A digest of a file against itself is NOT a semantic receipt
 * check: the expectation comes from the host-produced observation.
 */
export function validatePersistedRepositoryCustodyReceipt(
	bytes: Uint8Array,
	expected: PersistedReceiptExpectation,
): PersistedReceiptValidation {
	if (bytes.byteLength > REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES) return { ok: false, cause: "oversize" }
	let parsed: unknown
	try {
		parsed = JSON.parse(Buffer.from(bytes).toString("utf8"))
	} catch {
		return { ok: false, cause: "malformed" }
	}
	if (!isPlainRecord(parsed)) return { ok: false, cause: "malformed" }
	if (!hasExactKeySet(parsed, RECEIPT_TOP_LEVEL_KEYS)) return { ok: false, cause: "schema" }
	if (parsed.schema !== REPOSITORY_CUSTODY_RECEIPT_SCHEMA) return { ok: false, cause: "schema" }
	if (parsed.receiptKind !== REPOSITORY_CUSTODY_RECEIPT_KIND) return { ok: false, cause: "schema" }
	if (parsed.assurance !== REPOSITORY_CUSTODY_ASSURANCE) return { ok: false, cause: "schema" }
	if (typeof parsed.invocationKey !== "string" || !SHA256_HEX.test(parsed.invocationKey)) {
		return { ok: false, cause: "identity" }
	}
	if (parsed.invocationKey !== expected.invocationKey) return { ok: false, cause: "identity" }
	if (parsed.publicationId !== publicationIdFor(parsed.invocationKey)) return { ok: false, cause: "identity" }
	if (parsed.observationId !== observationIdFor(parsed.invocationKey)) return { ok: false, cause: "identity" }
	if (!isPlainRecord(parsed.session) || !hasExactKeySet(parsed.session, ["sessionId", "taskId"])) {
		return { ok: false, cause: "schema" }
	}
	if (parsed.session.sessionId !== expected.sessionId || parsed.session.taskId !== expected.taskId) {
		return { ok: false, cause: "identity" }
	}
	if (!isPlainRecord(parsed.repository) || !hasExactKeySet(parsed.repository, ["repositoryId", "pathDisclosure"])) {
		return { ok: false, cause: "schema" }
	}
	if (parsed.repository.pathDisclosure !== "withheld") return { ok: false, cause: "schema" }
	if (parsed.repository.repositoryId !== expected.repositoryId) return { ok: false, cause: "identity" }
	if (!isValidPersistedSubject(parsed.subject)) return { ok: false, cause: "schema" }
	if (!isPlainRecord(parsed.observation)) return { ok: false, cause: "schema" }
	if (!hasExactKeySet(parsed.observation, ["completeness", "hostObservationEpochMs", "hostDecisionEpoch"])) {
		return { ok: false, cause: "schema" }
	}
	if (parsed.observation.completeness !== "complete") return { ok: false, cause: "schema" }
	if (typeof parsed.observation.hostObservationEpochMs !== "number") return { ok: false, cause: "schema" }
	if (typeof parsed.observation.hostDecisionEpoch !== "number") return { ok: false, cause: "schema" }
	if (!isPlainRecord(parsed.payload) || !hasExactKeySet(parsed.payload, ["canonicalisation", "sha256", "sizeBytes"])) {
		return { ok: false, cause: "schema" }
	}
	if (parsed.payload.canonicalisation !== REPOSITORY_CUSTODY_CANONICALISATION) {
		return { ok: false, cause: "schema" }
	}
	if (typeof parsed.payload.sha256 !== "string" || !SHA256_HEX.test(parsed.payload.sha256)) {
		return { ok: false, cause: "schema" }
	}
	if (typeof parsed.payload.sizeBytes !== "number" || !Number.isInteger(parsed.payload.sizeBytes)) {
		return { ok: false, cause: "schema" }
	}
	if (!isPlainRecord(parsed.publication)) return { ok: false, cause: "schema" }
	if (!hasExactKeySet(parsed.publication, ["hostPublicationEpochMs", "result", "destination"])) {
		return { ok: false, cause: "schema" }
	}
	if (parsed.publication.result !== "published") return { ok: false, cause: "schema" }
	if (parsed.publication.destination !== "session_evidence_directory") return { ok: false, cause: "schema" }
	if (typeof parsed.publication.hostPublicationEpochMs !== "number") return { ok: false, cause: "schema" }

	// RECOMPUTE the payload binding from the VALIDATED persisted content.
	const payloadText = canonicalJson(
		observationPayload({
			repositoryId: expected.repositoryId,
			subject: parsed.subject,
			sessionId: expected.sessionId,
			taskId: expected.taskId,
		}),
	)
	const payloadSha256 = sha256Hex(payloadText)
	const payloadSizeBytes = Buffer.byteLength(payloadText, "utf8")
	if (parsed.payload.sha256 !== payloadSha256 || parsed.payload.sizeBytes !== payloadSizeBytes) {
		return { ok: false, cause: "payload_binding" }
	}
	if (payloadSha256 !== expected.payloadSha256 || payloadSizeBytes !== expected.payloadSizeBytes) {
		return { ok: false, cause: "payload_binding" }
	}

	const receipt = parsed as unknown as RepositoryCustodyReceipt
	// The candidate must be the CANONICAL serialization of its own validated
	// content: a reserialization that differs is a noncanonical injection.
	const expectedText = canonicalJson(receipt as unknown as Record<string, unknown>)
	if (`${expectedText}\n` !== Buffer.from(bytes).toString("utf8")) {
		return { ok: false, cause: "canonical" }
	}
	return { ok: true, receipt, payloadText, payloadSha256, payloadSizeBytes }
}

function refused(
	operationId: string,
	reason: RepositoryCustodyRefusal,
	status: CaptureRepositoryCustodyResult["status"] = "refused",
	note?: string,
): CaptureRepositoryCustodyResult {
	return {
		operationId,
		status,
		reason,
		assurance: REPOSITORY_CUSTODY_ASSURANCE,
		...(note === undefined ? {} : { note }),
	}
}

/** Host clock seam. Never caller-supplied. */
export interface RepositoryCustodyClock {
	now(): number
}

const DEFAULT_CLOCK: RepositoryCustodyClock = { now: () => Date.now() }

/** Non-authority runtime injection (host clock only). */
export interface CaptureRepositoryCustodyRuntime {
	readonly clock?: RepositoryCustodyClock
}

function isCancelled(context: AgentToolContext): boolean {
	return context.signal?.aborted === true
}

/**
 * The ONE entry point for `capture_repository_custody`.
 *
 * ORDER OF DECISIONS (each one fails closed):
 *   1. closed request shape;
 *   2. cancellation;
 *   3. the live OBSERVATION authority (incumbent repository inspection host);
 *   4. the SEPARATE live PUBLICATION capability, whose principal must be the
 *      SAME session/task as the observation authority;
 *   5. a fresh, admitted, COMPLETE incumbent custody observation — the receipt
 *      is built from ITS result, never from caller text;
 *   6. a bounded canonical receipt;
 *   7. the COMMIT BOUNDARY: cancellation, both authorities and the destination
 *      incarnation are re-checked, then the bytes are committed;
 *   8. the readback must reproduce exactly the bytes this host wrote.
 *
 * Any earlier failure returns BEFORE the commit boundary and mints NOTHING.
 */
export async function runCaptureRepositoryCustodyToolRequest(
	rawInput: unknown,
	context: AgentToolContext,
	inspectionHost: RepositoryInspectionHost,
	publicationHost: RepositoryCustodyPublicationHost,
	runtime?: CaptureRepositoryCustodyRuntime,
): Promise<CaptureRepositoryCustodyResult> {
	const parsed = CaptureRepositoryCustodyToolInputSchema.safeParse(rawInput)
	if (!parsed.success) {
		return refused("", "request_invalid", "refused", "the request must be exactly { operationId }")
	}
	const operationId = parsed.data.operationId
	const clock = runtime?.clock ?? DEFAULT_CLOCK

	if (isCancelled(context)) return refused(operationId, "cancelled", "cancelled")

	// --- (3) THE CONTAINMENT GATE (ACT-CLINEMM-AA-05-29-C2) -----------------
	// Fail-closed and MANDATORY. Without a SUPPORTED storage containment
	// boundary BOTH the new-write path and the existing-receipt read/replay
	// path are unsafe: an out-of-band actor with write access to the session
	// data directory can retarget an ancestor between a pathname check and the
	// path-based open/read. A host that cannot confine the storage primitives
	// authorizes NOTHING — no mutation and no read, and therefore no success of
	// any kind. This refuses BEFORE any authority is resolved or any bytes are
	// produced.
	if (publicationHost.resolveStorageContainment() !== "supported") {
		return refused(
			operationId,
			"destination_containment_unsupported",
			"refused",
			"no supported storage containment boundary: neither publication nor receipt replay is admitted",
		)
	}

	// --- (4) the live observation authority, resolved AT USE -----------------
	const observationResolved = resolveObservationAuthority(inspectionHost)
	if (!observationResolved.ok) {
		return refused(
			operationId,
			"observation_authority_unavailable",
			"refused",
			`observation authority unavailable (${observationResolved.reason})`,
		)
	}
	const observationAuthority: RepositoryInspectionAuthority = observationResolved.authority

	// --- (4) the SEPARATE live publication capability ------------------------
	const publicationDecisionEpoch = publicationHost.resolvePublicationRevision()
	if (typeof publicationDecisionEpoch !== "number") {
		return refused(operationId, "publication_authority_unavailable", "refused")
	}
	const publicationSnapshot = publicationHost.resolvePublicationAuthority(publicationDecisionEpoch)
	if (publicationSnapshot === undefined || !publicationSnapshot.valid) {
		return refused(operationId, "publication_authority_unavailable", "refused")
	}
	const capability = publicationSnapshot.capability
	if (capability === undefined) {
		// A valid principal with NO live writer capability is NOT a writer: the
		// observation grant is necessary for observation, never sufficient for
		// publication.
		return refused(operationId, "destination_unavailable", "refused")
	}
	// The two capabilities must describe the SAME session and task. A writer
	// capability held for another session/task is NOT authority for this one.
	if (
		publicationSnapshot.sessionId !== observationAuthority.ownerId ||
		publicationSnapshot.ownerId !== observationAuthority.ownerId ||
		publicationSnapshot.taskId !== observationAuthority.taskId ||
		capability.sessionId !== publicationSnapshot.sessionId ||
		capability.taskId !== publicationSnapshot.taskId ||
		capability.ownerId !== publicationSnapshot.ownerId
	) {
		return refused(operationId, "publication_principal_mismatch", "refused")
	}

	if (isCancelled(context)) return refused(operationId, "cancelled", "cancelled")

	// --- (4b) THE INDEPENDENT PUBLICATION AUTHORIZATION ---------------------
	// ACT-CLINEMM-AA-05-29-C2. A live observation authority and a pinned
	// evidence location are NOT publication permission. This operation requires
	// a SEPARATE, independently granted, host-owned authorization for THIS one
	// fixed purpose, carrying its OWN revision (a read epoch cannot stand in for
	// a grant). Absent, revoked, replaced or out-of-scope refuses BEFORE any
	// observation payload or byte is produced.
	const publicationGrantRevision = publicationHost.resolvePublicationGrantRevision()
	if (typeof publicationGrantRevision !== "number") {
		return refused(
			operationId,
			"publication_grant_unavailable",
			"refused",
			"no independent publication authorization exists for this operation",
		)
	}
	const publicationGrant = publicationHost.resolvePublicationGrant(publicationGrantRevision)
	if (publicationGrant === undefined || !publicationGrant.valid) {
		return refused(
			operationId,
			"publication_grant_unavailable",
			"refused",
			"publication authorization is absent, revoked, withdrawn or invalid",
		)
	}
	if (publicationGrant.revision !== publicationGrantRevision) {
		return refused(operationId, "publication_grant_stale", "refused", "publication authorization revision moved")
	}
	const repositoryId = repositoryIdentityFor(observationAuthority.authorizedRoot)
	if (
		publicationGrant.sessionId !== publicationSnapshot.sessionId ||
		publicationGrant.taskId !== publicationSnapshot.taskId ||
		publicationGrant.ownerId !== publicationSnapshot.ownerId ||
		publicationGrant.repositoryId !== repositoryId ||
		publicationGrant.destinationIncarnation !== capability.destinationIncarnation ||
		publicationGrant.purpose !== REPOSITORY_CUSTODY_PUBLICATION_PURPOSE
	) {
		return refused(
			operationId,
			"publication_grant_scope_mismatch",
			"refused",
			"publication authorization does not cover this principal, repository, destination or purpose",
		)
	}

	// --- (5) a FRESH, admitted, complete incumbent observation ---------------
	const inspection = await runInspectGit({ operationId }, observationAuthority, () => isCancelled(context))
	if (inspection.status === "cancelled") return refused(operationId, "cancelled", "cancelled")
	const subject = subjectFromInspectGitResult(inspection)
	if (subject === undefined) {
		// Refused / partial / not_found / missing identity / absent required
		// status can NEVER be published as a success observation.
		const reason: RepositoryCustodyRefusal =
			inspection.status === "complete" ? "observation_subject_invalid" : "observation_not_complete"
		return refused(operationId, reason, "refused", `inspection status ${inspection.status}`)
	}

	// --- (6) the bounded canonical receipt -----------------------------------
	const observationEpochMs = clock.now()
	const payloadSha256 = sha256Hex(
		canonicalJson(
			observationPayload({
				repositoryId,
				subject,
				sessionId: publicationSnapshot.sessionId,
				taskId: publicationSnapshot.taskId,
			}),
		),
	)
	const invocationKey = invocationKeyFor({
		sessionId: publicationSnapshot.sessionId,
		taskId: publicationSnapshot.taskId,
		repositoryId,
		operationId,
		payloadSha256,
	})
	// ACT-CLINEMM-AA-05-29-C2: the receipt NAME is the STABLE LOGICAL
	// invocation identity (one invocation ⇒ at most one name), while the
	// payload-bound invocation key stays the identity/idempotence binding inside
	// the receipt. A re-run whose subject changed therefore lands on the SAME
	// name and is refused as a conflict instead of minting a second receipt.
	const logicalInvocationKey = logicalInvocationKeyFor({
		sessionId: publicationSnapshot.sessionId,
		taskId: publicationSnapshot.taskId,
		repositoryId,
		operationId,
	})
	const name = receiptNameFor(logicalInvocationKey)
	const built = buildRepositoryCustodyReceipt({
		invocationKey,
		sessionId: publicationSnapshot.sessionId,
		taskId: publicationSnapshot.taskId,
		repositoryId,
		subject,
		observationEpochMs,
		decisionEpoch: observationAuthority.decisionEpoch,
		publicationEpochMs: clock.now(),
	})
	if (built.bytes.byteLength > REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES) {
		return refused(operationId, "capacity_exceeded", "refused", `receipt ${built.bytes.byteLength} bytes`)
	}

	// --- (7) THE COMMIT BOUNDARY --------------------------------------------
	if (isCancelled(context)) return refused(operationId, "cancelled", "cancelled")
	// ACT-CLINEMM-AA-05-29-C2: the containment boundary AND the independent
	// publication authorization are revalidated AT THE COMMIT BOUNDARY. This
	// check is the LINEARIZATION POINT: a cancellation, revocation or
	// replacement observed BEFORE it refuses with no effect; an effect already
	// committed is never claimed to be rolled back.
	if (publicationHost.resolveStorageContainment() !== "supported") {
		return refused(operationId, "destination_containment_unsupported", "refused")
	}
	if (publicationHost.resolvePublicationGrantRevision() !== publicationGrantRevision) {
		return refused(operationId, "publication_grant_stale", "refused")
	}
	const publicationGrantAtCommit = publicationHost.resolvePublicationGrant(publicationGrantRevision)
	if (
		publicationGrantAtCommit === undefined ||
		!publicationGrantAtCommit.valid ||
		publicationGrantAtCommit.revision !== publicationGrantRevision ||
		publicationGrantAtCommit.grantId !== publicationGrant.grantId ||
		publicationGrantAtCommit.sessionId !== publicationGrant.sessionId ||
		publicationGrantAtCommit.taskId !== publicationGrant.taskId ||
		publicationGrantAtCommit.ownerId !== publicationGrant.ownerId ||
		publicationGrantAtCommit.repositoryId !== repositoryId ||
		publicationGrantAtCommit.destinationIncarnation !== capability.destinationIncarnation ||
		publicationGrantAtCommit.purpose !== REPOSITORY_CUSTODY_PUBLICATION_PURPOSE
	) {
		return refused(operationId, "publication_grant_stale", "refused")
	}
	// The independently admitted observation authority must STILL be the same
	// live authority: a revoke/replace between entry and commit is stale.
	const observationAtCommit = resolveObservationAuthority(inspectionHost)
	if (
		!observationAtCommit.ok ||
		observationAtCommit.authority.ownerId !== observationAuthority.ownerId ||
		observationAtCommit.authority.taskId !== observationAuthority.taskId ||
		observationAtCommit.authority.grantEpoch !== observationAuthority.grantEpoch ||
		observationAtCommit.authority.authorizedRoot !== observationAuthority.authorizedRoot
	) {
		return refused(operationId, "authority_lost_at_commit", "failed")
	}
	// The publication capability must STILL be the same live capability.
	if (publicationHost.resolvePublicationRevision() !== publicationSnapshot.publicationEpoch) {
		return refused(operationId, "publication_authority_stale", "refused")
	}
	const publicationAtCommit = publicationHost.resolvePublicationAuthority(publicationDecisionEpoch)
	if (
		publicationAtCommit === undefined ||
		!publicationAtCommit.valid ||
		publicationAtCommit.capability === undefined ||
		publicationAtCommit.capability.destinationIncarnation !== capability.destinationIncarnation ||
		publicationAtCommit.sessionId !== publicationSnapshot.sessionId ||
		publicationAtCommit.taskId !== publicationSnapshot.taskId ||
		publicationAtCommit.ownerId !== publicationSnapshot.ownerId
	) {
		return refused(operationId, "destination_incarnation_lost", "refused")
	}
	if (!publicationAtCommit.capability.stillLive()) {
		return refused(operationId, "destination_incarnation_lost", "refused")
	}

	const commit = await publicationAtCommit.capability.commit({ name, bytes: built.bytes, sha256: built.sha256 })
	if (commit.kind === "refused") {
		const status: CaptureRepositoryCustodyResult["status"] =
			commit.cause === "write_failed" || commit.cause === "readback_mismatch" ? "failed" : "refused"
		return refused(operationId, commit.cause, status, commit.detail === undefined ? undefined : `adapter: ${commit.detail}`)
	}

	// --- (8) the readback must reproduce EXACTLY what this host wrote --------
	if (commit.duplicate === true) {
		// IDEMPOTENT REPLAY (ACT-CLINEMM-AA-05-29-C2). This invocation wrote
		// NOTHING. The adapter must hand back the VALIDATED EXISTING receipt it
		// read from disk; the tool INDEPENDENTLY revalidates those bytes against
		// THIS host-produced observation (schema, identity, assurance, payload
		// digest/size recomputed from the persisted content) and then binds the
		// result to the PERSISTED evidence — its subject and its ORIGINAL
		// recorded epochs — never to the fresh observation.
		if (commit.existing === undefined) {
			return refused(
				operationId,
				"receipt_integrity_invalid",
				"refused",
				"duplicate result without validated persisted receipt evidence",
			)
		}
		const existingBytes = new Uint8Array(
			Buffer.from(`${canonicalJson(commit.existing as unknown as Record<string, unknown>)}\n`, "utf8"),
		)
		const revalidated = validatePersistedRepositoryCustodyReceipt(existingBytes, {
			invocationKey,
			sessionId: publicationSnapshot.sessionId,
			taskId: publicationSnapshot.taskId,
			repositoryId,
			payloadSha256,
			payloadSizeBytes: Buffer.byteLength(
				canonicalJson(
					observationPayload({
						repositoryId,
						subject,
						sessionId: publicationSnapshot.sessionId,
						taskId: publicationSnapshot.taskId,
					}),
				),
				"utf8",
			),
		})
		if (!revalidated.ok) {
			return refused(
				operationId,
				"receipt_integrity_invalid",
				"refused",
				`persisted receipt rejected (${revalidated.cause})`,
			)
		}
		const readbackSha = sha256Hex(existingBytes)
		if (
			readbackSha !== commit.readbackSha256 ||
			existingBytes.byteLength !== commit.readbackSizeBytes ||
			commit.readbackSha256 !== commit.sha256 ||
			commit.readbackSizeBytes !== commit.sizeBytes ||
			!/^[0-9a-f]{64}$/.test(commit.readbackSha256)
		) {
			return refused(operationId, "readback_mismatch", "failed")
		}
		return {
			operationId,
			status: "published",
			publicationId: revalidated.receipt.publicationId,
			observationId: revalidated.receipt.observationId,
			receiptName: commit.name,
			sizeBytes: commit.readbackSizeBytes,
			sha256: commit.readbackSha256,
			readbackSha256: commit.readbackSha256,
			duplicate: true,
			// The PERSISTED subject, never the fresh observation.
			subject: revalidated.receipt.subject,
			assurance: REPOSITORY_CUSTODY_ASSURANCE,
			recordedEpochs: {
				observation: revalidated.receipt.observation.hostObservationEpochMs,
				publication: revalidated.receipt.publication.hostPublicationEpochMs,
			},
			note:
				"idempotent replay: nothing new was written. The returned subject and epochs are the PERSISTED receipt's own recorded values, not a current-state observation. " +
				"An observed clean at its own observation time is NOT a claim that the working tree is clean now. " +
				"The receipt is non-authoritative shared-filesystem evidence; its digest is a host-side readback binding, not semantic truth or an independent anchor.",
		}
	}
	if (
		commit.readbackSha256 !== built.sha256 ||
		commit.readbackSizeBytes !== built.bytes.byteLength ||
		commit.sha256 !== built.sha256
	) {
		return refused(operationId, "readback_mismatch", "failed")
	}

	return {
		operationId,
		status: "published",
		publicationId: built.receipt.publicationId,
		observationId: built.receipt.observationId,
		receiptName: commit.name,
		sizeBytes: commit.readbackSizeBytes,
		sha256: commit.readbackSha256,
		readbackSha256: commit.readbackSha256,
		duplicate: commit.duplicate,
		subject,
		assurance: REPOSITORY_CUSTODY_ASSURANCE,
		note:
			"published observation only: not verification, not qualification, not settlement, not an atomic snapshot and not a current-clean guarantee. " +
			"The digest is a host-side readback binding of these bytes, not semantic truth or an independent anchor. " +
			"No audited-workspace file was created or changed.",
	}
}

/** Build the model-visible `capture_repository_custody` tool. */
export function createCaptureRepositoryCustodyTool(options: {
	/** The SAME incumbent repository inspection host the read tools use. */
	readonly inspectionHost: RepositoryInspectionHost
	/** The SEPARATE host-owned publication capability seam. */
	readonly publicationHost: RepositoryCustodyPublicationHost
	readonly runtime?: CaptureRepositoryCustodyRuntime
}): AgentTool {
	const tool: AgentTool = createTool({
		name: CAPTURE_REPOSITORY_CUSTODY_TOOL_NAME,
		description: CAPTURE_REPOSITORY_CUSTODY_TOOL_DESCRIPTION,
		inputSchema: CAPTURE_REPOSITORY_CUSTODY_INPUT_JSON_SCHEMA,
		retryable: false,
		maxRetries: 0,
		timeoutMs: 10_000,
		execute: async (input: unknown, context: AgentToolContext) =>
			runCaptureRepositoryCustodyToolRequest(
				input,
				context,
				options.inspectionHost,
				options.publicationHost,
				options.runtime,
			),
	})
	tool.validateInput = (input: unknown) => {
		const parsed = CaptureRepositoryCustodyToolInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${CAPTURE_REPOSITORY_CUSTODY_TOOL_NAME}: invalid arguments`
	}
	return tool
}

/** The digest grammar a receipt digest must satisfy (exported for witnesses). */
export const REPOSITORY_CUSTODY_SHA256_GRAMMAR = SHA256_HEX
