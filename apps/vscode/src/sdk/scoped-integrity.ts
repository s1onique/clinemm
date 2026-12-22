/**
 * ACT-CLINEMM-AA-05-02-SCOPED-INTEGRITY-VERIFICATION-CAPABILITY-01
 *
 * A bounded, typed, READ-ONLY integrity-verification capability over local
 * regular files that are ALREADY inside an explicit task's approved read
 * scope.
 *
 * This module is ADDITIVE and does NOT change any incumbent shell policy,
 * approval classification, parser behaviour, or ALL/DENY decision. It does
 * not execute a shell, spawn a subprocess, touch the network, mutate a file,
 * read a credential, or evaluate an expression.
 *
 * Authority model (fail-closed):
 *   - The caller supplies an explicit `ScopedIntegrityAuthority` that names
 *     the approved realpath roots, the task, the owner, the grant epoch and
 *     the operation identity. A tool label or a task ALL grant does NOT by
 *     itself confer file authority: every manifest and every referenced file
 *     must resolve (via realpath) to a regular file strictly inside an
 *     approved root AND must not be a protected resource.
 *   - Uncertain identity, unsupported path types (directory/symlink-loop/etc.),
 *     invalid scope, a protected resource, or an unavailable required
 *     protection never turns into approval/verification: it reports a
 *     truthful bounded refusal.
 *
 * Result contract: per-member outcome categories plus a correlated aggregate.
 * A mismatch is NOT a successful verification and a partial result is NOT an
 * aggregate success.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"

/** Closed outcome vocabulary for ONE requested member. */
export type ScopedIntegrityMemberOutcome = "verified" | "mismatch" | "invalid_input" | "refused" | "io_failure" | "cancelled"

/** Closed aggregate status. Success requires EVERY required member verified. */
export type ScopedIntegrityAggregateStatus = "all_verified" | "mismatch" | "failed" | "refused" | "cancelled"

/** Closed refusal / failure reason vocabulary (no secrets, no digests, no paths on refusal). */
export type ScopedIntegrityReason =
	| "authority_unbound"
	| "authority_revoked"
	| "authority_epoch_stale"
	| "out_of_scope"
	| "protected_resource"
	| "unsupported_path_type"
	| "path_identity_unavailable"
	| "manifest_unreadable"
	| "manifest_malformed"
	| "manifest_oversized"
	| "manifest_empty"
	| "request_empty"
	| "too_many_members"
	| "expected_digest_invalid"
	| "file_oversized"
	| "total_bytes_exceeded"
	| "elapsed_exceeded"
	| "io_error"
	| "cancelled"

/** Explicit, independently established authority. Never derived from a label. */
export interface ScopedIntegrityAuthority {
	/** Realpath roots the task is approved to read. Must be non-empty. */
	readonly approvedRoots: readonly string[]
	/** The task that owns this operation. */
	readonly taskId: string
	/** The owner identity currently holding the task. */
	readonly ownerId: string
	/** Current grant epoch. */
	readonly grantEpoch: number
	/** The authority epoch captured when the decision was made (for stale checks). */
	readonly decisionEpoch: number
	/** Whether the authority is currently valid (revocation flips this false). */
	readonly valid: boolean
	/** Whether the approved protection is actually in force for this route. */
	readonly protectionInForce: boolean
}

/** One requested integrity member: an explicit expected digest. */
export interface ScopedIntegrityMember {
	/** Path (absolute, or relative to a manifest base / first approved root). */
	readonly path: string
	/** Expected SHA-256 hex digest (64 hex chars). */
	readonly expectedSha256?: string
}

/** A bounded manifest reference (sha256sum/shasum `-a 256` output shape). */
export interface ScopedIntegrityManifestRef {
	/** Path to the manifest file (must itself be in scope and unprotected). */
	readonly manifestPath: string
}

export interface ScopedIntegrityRequest {
	readonly operationId: string
	/** Explicit per-file members. */
	readonly members?: readonly ScopedIntegrityMember[]
	/** OR a bounded manifest reference. */
	readonly manifest?: ScopedIntegrityManifestRef
}

export interface ScopedIntegrityLimits {
	readonly maxMembers: number
	readonly maxManifestBytes: number
	readonly maxFileBytes: number
	readonly maxTotalBytes: number
	readonly maxElapsedMs: number
}

export const DEFAULT_SCOPED_INTEGRITY_LIMITS: ScopedIntegrityLimits = Object.freeze({
	maxMembers: 256,
	maxManifestBytes: 1024 * 1024,
	maxFileBytes: 256 * 1024 * 1024,
	maxTotalBytes: 512 * 1024 * 1024,
	maxElapsedMs: 30_000,
})

export interface ScopedIntegrityMemberResult {
	/** The requested member path as supplied (never disclosed on a refused member). */
	readonly path?: string
	readonly outcome: ScopedIntegrityMemberOutcome
	readonly reason?: ScopedIntegrityReason
}

export interface ScopedIntegrityResult {
	readonly operationId: string
	readonly status: ScopedIntegrityAggregateStatus
	readonly reason?: ScopedIntegrityReason
	readonly members: readonly ScopedIntegrityMemberResult[]
	readonly verifiedCount: number
	readonly mismatchCount: number
	readonly failedCount: number
	readonly refusedCount: number
}

/** Protected-resource filename/segment patterns — never verifiable, never disclosed. */
const PROTECTED_SEGMENTS: readonly string[] = [".ssh", ".aws", ".gnupg", ".kube", ".docker"]
const PROTECTED_BASENAMES: readonly RegExp[] = [
	/^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
	/^\.env(\..+)?$/i,
	/^\.netrc$/i,
	/^\.npmrc$/i,
	/^\.pypirc$/i,
	/^credentials(\.[a-z0-9]+)?$/i,
	/^secrets?\.(json|yaml|yml|env|txt|ini|conf)$/i,
]

/** True when a canonical path names a protected resource. Purely lexical on the canonical form. */
export function isProtectedResource(canonicalPath: string): boolean {
	const segments = canonicalPath.split(path.sep).filter(Boolean)
	for (const seg of segments) {
		if (PROTECTED_SEGMENTS.includes(seg.toLowerCase())) return true
	}
	const base = segments[segments.length - 1] ?? ""
	for (const re of PROTECTED_BASENAMES) {
		if (re.test(base)) return true
	}
	return false
}

/** Canonicalize a root with realpath. Returns undefined when the root cannot be resolved. */
function canonicalRoot(root: string): string | undefined {
	try {
		return fs.realpathSync(root)
	} catch {
		return undefined
	}
}

function isInsideRoot(canonicalPath: string, canonicalRootPath: string): boolean {
	if (canonicalPath === canonicalRootPath) return true
	return canonicalPath.startsWith(canonicalRootPath + path.sep)
}

export interface ResolvedScope {
	readonly canonicalPath: string
	readonly inScope: boolean
	readonly protectedResource: boolean
	readonly unsupportedPathType: boolean
	readonly identityUnavailable: boolean
}

/**
 * Resolve ONE requested path to a canonical, in-scope, non-protected regular file.
 * Fail-closed: any uncertainty yields an explicit negative classification.
 */
export function resolveScopedFile(
	requestedPath: string,
	approvedRoots: readonly string[],
	manifestBaseDir?: string,
): ResolvedScope {
	const lexically = path.isAbsolute(requestedPath)
		? path.normalize(requestedPath)
		: manifestBaseDir !== undefined
			? path.resolve(manifestBaseDir, requestedPath)
			: path.resolve(approvedRoots[0] ?? process.cwd(), requestedPath)

	let canonical: string
	try {
		canonical = fs.realpathSync(lexically)
	} catch {
		return {
			canonicalPath: "",
			inScope: false,
			protectedResource: false,
			unsupportedPathType: false,
			identityUnavailable: true,
		}
	}

	let stat: fs.Stats
	try {
		stat = fs.statSync(canonical)
	} catch {
		return {
			canonicalPath: "",
			inScope: false,
			protectedResource: false,
			unsupportedPathType: false,
			identityUnavailable: true,
		}
	}

	const unsupportedPathType = !stat.isFile()
	const protectedResource = isProtectedResource(canonical)

	let inScope = false
	for (const root of approvedRoots) {
		const cRoot = canonicalRoot(root)
		if (cRoot !== undefined && isInsideRoot(canonical, cRoot)) {
			inScope = true
			break
		}
	}

	return { canonicalPath: canonical, inScope, protectedResource, unsupportedPathType, identityUnavailable: false }
}

const SHA256_RE = /^[0-9a-f]{64}$/i

export interface ParsedManifestEntry {
	readonly expectedSha256: string
	readonly path: string
}

export type ManifestParseOutcome =
	| { readonly kind: "ok"; readonly entries: readonly ParsedManifestEntry[] }
	| { readonly kind: "malformed"; readonly line: number }
	| { readonly kind: "empty" }

/**
 * Bounded parser for `shasum -a 256` / `sha256sum` output lines:
 *   `<64-hex>  <path>`  or  `<64-hex> *<path>`.
 * Any other line shape is a truthful `malformed` refusal. No shell options are parsed.
 */
export function parseManifestText(text: string): ManifestParseOutcome {
	const lines = text.split(/\r?\n/)
	const entries: ParsedManifestEntry[] = []
	for (let i = 0; i < lines.length; i++) {
		const raw = lines[i] ?? ""
		if (raw.trim().length === 0) continue
		const m = /^([0-9a-fA-F]{64}) [ *](.+)$/.exec(raw)
		if (!m) {
			return { kind: "malformed", line: i + 1 }
		}
		const digest = m[1]!.toLowerCase()
		if (!SHA256_RE.test(digest)) return { kind: "malformed", line: i + 1 }
		entries.push({ expectedSha256: digest, path: m[2]! })
	}
	if (entries.length === 0) return { kind: "empty" }
	return { kind: "ok", entries }
}

function refuseAll(operationId: string, memberCount: number, reason: ScopedIntegrityReason): ScopedIntegrityResult {
	const members: ScopedIntegrityMemberResult[] = Array.from({ length: memberCount }, () => ({ outcome: "refused", reason }))
	return {
		operationId,
		status: "refused",
		reason,
		members,
		verifiedCount: 0,
		mismatchCount: 0,
		failedCount: 0,
		refusedCount: members.length,
	}
}

/**
 * Validate the explicit authority object before any file is touched.
 * Returns the refusal reason, or undefined when the authority is valid.
 */
export function validateAuthority(auth: ScopedIntegrityAuthority): ScopedIntegrityReason | undefined {
	if (auth.taskId.trim().length === 0 || auth.ownerId.trim().length === 0) return "authority_unbound"
	if (!auth.valid) return "authority_revoked"
	if (auth.decisionEpoch !== auth.grantEpoch) return "authority_epoch_stale"
	if (auth.approvedRoots.length === 0) return "authority_unbound"
	if (!auth.protectionInForce) return "authority_unbound"
	return undefined
}

export interface ScopedIntegrityDeps {
	/** Injectable clock for bounded elapsed checks (defaults to Date.now). */
	readonly now?: () => number
	/** Injectable cancellation probe checked between members. */
	readonly isCancelled?: () => boolean
}

/**
 * The read-only integrity verification operation.
 *
 * Returns a structured per-member result plus a correlated aggregate. It never
 * throws for a bounded negative condition; it reports them. It never mutates
 * any file and never exposes a digest or filename on a refused member.
 */
export function runScopedIntegrityVerification(
	request: ScopedIntegrityRequest,
	authority: ScopedIntegrityAuthority,
	limits: ScopedIntegrityLimits = DEFAULT_SCOPED_INTEGRITY_LIMITS,
	deps: ScopedIntegrityDeps = {},
): ScopedIntegrityResult {
	const now = deps.now ?? Date.now
	const startedAt = now()
	const isCancelled = deps.isCancelled ?? (() => false)

	const authReason = validateAuthority(authority)
	if (authReason !== undefined) {
		const count = (request.members?.length ?? 0) + (request.manifest ? 1 : 0)
		return refuseAll(request.operationId, count, authReason)
	}

	// Resolve the member set: explicit members OR a bounded local manifest.
	let entries: ParsedManifestEntry[] = []
	let manifestBaseDir: string | undefined

	if (request.manifest) {
		const mScope = resolveScopedFile(request.manifest.manifestPath, authority.approvedRoots)
		if (mScope.identityUnavailable) return refuseAll(request.operationId, 1, "path_identity_unavailable")
		if (mScope.unsupportedPathType) return refuseAll(request.operationId, 1, "unsupported_path_type")
		if (mScope.protectedResource) return refuseAll(request.operationId, 1, "protected_resource")
		if (!mScope.inScope) return refuseAll(request.operationId, 1, "out_of_scope")
		let manifestBytes: Buffer
		try {
			const ms = fs.statSync(mScope.canonicalPath)
			if (ms.size > limits.maxManifestBytes) return refuseAll(request.operationId, 1, "manifest_oversized")
			manifestBytes = fs.readFileSync(mScope.canonicalPath)
		} catch {
			return refuseAll(request.operationId, 1, "manifest_unreadable")
		}
		if (manifestBytes.length > limits.maxManifestBytes) return refuseAll(request.operationId, 1, "manifest_oversized")
		const parsed = parseManifestText(manifestBytes.toString("utf8"))
		if (parsed.kind === "malformed") return refuseAll(request.operationId, 1, "manifest_malformed")
		if (parsed.kind === "empty") return refuseAll(request.operationId, 1, "manifest_empty")
		entries = [...parsed.entries]
		manifestBaseDir = path.dirname(mScope.canonicalPath)
	} else {
		const members = request.members ?? []
		if (members.length === 0) return refuseAll(request.operationId, 0, "request_empty")
		entries = members.map((mm) => ({ expectedSha256: (mm.expectedSha256 ?? "").toLowerCase(), path: mm.path }))
	}

	if (entries.length > limits.maxMembers) return refuseAll(request.operationId, entries.length, "too_many_members")

	const results: ScopedIntegrityMemberResult[] = []
	let totalBytes = 0
	let verifiedCount = 0
	let mismatchCount = 0
	let failedCount = 0
	let refusedCount = 0

	for (const entry of entries) {
		if (isCancelled()) {
			results.push({ path: entry.path, outcome: "cancelled", reason: "cancelled" })
			failedCount += 1
			continue
		}
		if (now() - startedAt > limits.maxElapsedMs) {
			results.push({ path: entry.path, outcome: "refused", reason: "elapsed_exceeded" })
			refusedCount += 1
			continue
		}
		if (!SHA256_RE.test(entry.expectedSha256)) {
			results.push({ path: entry.path, outcome: "invalid_input", reason: "expected_digest_invalid" })
			failedCount += 1
			continue
		}
		const scope = resolveScopedFile(entry.path, authority.approvedRoots, manifestBaseDir)
		if (scope.identityUnavailable) {
			results.push({ outcome: "refused", reason: "path_identity_unavailable" })
			refusedCount += 1
			continue
		}
		if (scope.protectedResource) {
			// Do not disclose the protected filename.
			results.push({ outcome: "refused", reason: "protected_resource" })
			refusedCount += 1
			continue
		}
		if (scope.unsupportedPathType) {
			results.push({ path: entry.path, outcome: "invalid_input", reason: "unsupported_path_type" })
			failedCount += 1
			continue
		}
		if (!scope.inScope) {
			results.push({ path: entry.path, outcome: "refused", reason: "out_of_scope" })
			refusedCount += 1
			continue
		}
		let size: number
		let actualSha256: string
		try {
			size = fs.statSync(scope.canonicalPath).size
			if (size > limits.maxFileBytes) {
				results.push({ path: entry.path, outcome: "refused", reason: "file_oversized" })
				refusedCount += 1
				continue
			}
			if (totalBytes + size > limits.maxTotalBytes) {
				results.push({ path: entry.path, outcome: "refused", reason: "total_bytes_exceeded" })
				refusedCount += 1
				continue
			}
			actualSha256 = createHash("sha256").update(fs.readFileSync(scope.canonicalPath)).digest("hex")
			totalBytes += size
		} catch {
			results.push({ path: entry.path, outcome: "io_failure", reason: "io_error" })
			failedCount += 1
			continue
		}
		if (actualSha256 === entry.expectedSha256) {
			results.push({ path: entry.path, outcome: "verified" })
			verifiedCount += 1
		} else {
			results.push({ path: entry.path, outcome: "mismatch" })
			mismatchCount += 1
		}
	}

	const status: ScopedIntegrityAggregateStatus =
		results.length > 0 && refusedCount === results.length
			? "refused"
			: failedCount > 0
				? "failed"
				: mismatchCount > 0
					? "mismatch"
					: verifiedCount === results.length && verifiedCount > 0
						? "all_verified"
						: "failed"

	return {
		operationId: request.operationId,
		status,
		members: results,
		verifiedCount,
		mismatchCount,
		failedCount,
		refusedCount,
	}
}
