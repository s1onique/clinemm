/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 — host verification for TWL items (W6).
 *
 * This module binds the ONE existing host verification authority to per-item
 * verdicts. It is not an independent verifier: it produces the
 * `host_observation` receipt that the Elm kernel's `ConsumeVerification`
 * operation accepts, and the kernel decides whether the item becomes
 * `Verified`.
 *
 * What it will and will not establish
 * -----------------------------------
 * Supported (machine-checkable, evidence-bound):
 *
 *   - `artifact_exists`      — the referenced artifact is present;
 *   - `artifact_structure`   — the artifact contains N occurrences of each
 *                              declared structural marker;
 *   - `evidence_refs_resolve`— every referenced evidence handle resolves.
 *
 * NOT supported — and answered `unavailable`, never `verified`:
 *
 *   - whether the artifact's CLAIMS are semantically correct.
 *
 * The first three do not imply the fourth. There is deliberately no structural
 * fallback: an unknown contract, an unreadable artifact or an unresolvable
 * evidence reference yields `unverified`/`unavailable`, and the item stays
 * outstanding.
 */

import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import {
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
} from "./contracts"

export type TWLVerificationContract =
	| { kind: "artifact_exists"; path: string }
	| { kind: "artifact_structure"; path: string; requiredMarkers: string[]; minMatchesPerMarker?: number }
	| { kind: "evidence_refs_resolve"; refs: string[] }
	| { kind: "semantic_claim"; claim: string }

export type TWLVerificationVerdict = "verified" | "unverified" | "unavailable"

export interface TWLHostVerdict {
	readonly verdict: TWLVerificationVerdict
	readonly cause: string
	/** Stable, content-addressed receipt identity (source = host_observation). */
	readonly receiptId: string
}

export interface TWLHostVerificationDeps {
	exists(path: string): boolean
	readText(path: string): string | null
	resolveEvidenceRef(ref: string): boolean
	/**
	 * Authorized roots for filesystem observation.
	 *
	 * A condition such as `exists:/etc/passwd` is a MODEL PROPOSAL about what
	 * would verify its own work. Without this bound the default verifier would
	 * happily stat any path the process can reach, which is an unrestricted
	 * filesystem capability handed to a proposal (V3).
	 *
	 * An ABSENT or EMPTY authority is NOT an unrestricted authority: it authorizes
	 * nothing. A caller that genuinely needs observation must declare the roots it
	 * is allowed to observe.
	 */
	readonly allowedRoots?: readonly string[]
}

/**
 * Resolve `candidate` to its REAL path, following symbolic links.
 *
 * `path.resolve` is lexical and therefore NOT containment: an in-workspace
 * symlink pointing outside the workspace still has a lexically-inside name. The
 * existing host-locking/ownership machinery already relies on real path
 * identity, so this reuses it rather than inventing a second scheme.
 *
 * Non-existent trailing segments are appended to the real path of the nearest
 * existing ancestor, so a not-yet-created artifact is still classified by the
 * directory that would contain it.
 */
export function resolveRealPath(candidate: string): string | null {
	let current = path.resolve(candidate)
	const remainder: string[] = []
	for (let depth = 0; depth < 64; depth += 1) {
		try {
			const real = fs.realpathSync(current)
			return remainder.length === 0 ? real : path.join(real, ...remainder)
		} catch {
			const parent = path.dirname(current)
			if (parent === current) return null
			remainder.unshift(path.basename(current))
			current = parent
		}
	}
	return null
}

function isStrictDescendant(relative: string): boolean {
	if (relative.length === 0) return false
	if (path.isAbsolute(relative)) return false
	const first = relative.split(path.sep)[0]
	return first !== ".."
}

/**
 * Whether `candidate` REALLY resolves inside one of `roots`.
 *
 * A sibling whose name merely shares a prefix (`/ws/app` vs `/ws/app-secret`) is
 * NOT inside, and neither is a symlink that resolves outside. Containment is
 * decided on resolved path segments after following links, never on a string
 * prefix and never on the lexical path alone.
 *
 * An empty (or absent) root set authorizes NOTHING.
 */
export function pathWithinRoots(candidate: string, roots: readonly string[]): boolean {
	if (roots.length === 0) return false
	const resolved = resolveRealPath(candidate)
	if (resolved === null) return false
	for (const root of roots) {
		const resolvedRoot = resolveRealPath(root)
		if (resolvedRoot === null) continue
		if (resolved === resolvedRoot) return true
		if (isStrictDescendant(path.relative(resolvedRoot, resolved))) return true
	}
	return false
}

/**
 * ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01-AMENDMENT-01 (W2) — ARTIFACT
 * RESOLUTION, SHARED BY MACHINE VERIFICATION AND SEMANTIC EVIDENCE.
 *
 * The previous amendment routed `exists`, `readText` AND `resolveEvidenceRef`
 * through one whitespace-rejecting, anchor-stripping parser. That silently
 * changed MACHINE-VERIFICATION semantics: an existing absolute artifact whose
 * path contains a space stopped verifying, and a relative reference that existed
 * under two authorized roots resolved to whichever root came first.
 *
 * The repair separates the two questions:
 *
 *   1. WHICH ARTIFACT does this name?  -> `resolveArtifactPath`.
 *      Shared, because the authority boundary is the same for both: containment
 *      in an authorized root, decided on the REAL path after following links.
 *      The name is used as given, so no character is silently removed.
 *
 *   2. IS THE NAME A PATH AT ALL?  -> `parseEvidenceReference`, used ONLY for
 *      semantic evidence references, where an optional trailing line anchor is
 *      accepted as a CITATION of where the model looked.
 *
 * Resolution rules, in order:
 *
 *   - an absolute name is used verbatim;
 *   - a relative name is resolved against each authorized root (how the ordinary
 *     read-only tooling names artifacts), because the extension host's own cwd is
 *     not the workspace;
 *   - candidates are REAL-path de-duplicated; when two DISTINCT real artifacts
 *     answer the same name the reference is AMBIGUOUS and is refused, never
 *     resolved by picking a root;
 *   - a name that resolves to no existing artifact resolves to nothing.
 *
 * Containment, traversal and symlink escape are unchanged: an empty root set
 * authorizes nothing, `..` is not a descendant, and a link pointing outside the
 * roots is outside.
 */
export type TWLArtifactResolution =
	| { readonly kind: "resolved"; readonly path: string }
	| { readonly kind: "ambiguous"; readonly paths: readonly string[] }
	| { readonly kind: "none" }

/**
 * A line anchor is a CITATION, never a verified fact.
 *
 * Nothing in this module reads the cited range, so an anchor can never
 * contribute to a verdict. `verified: false` makes that structural rather than a
 * comment: a caller that displays the range must display it as an unverified
 * citation annotation.
 */
export interface TWLEvidenceAnchor {
	readonly start: number
	readonly end: number
	readonly verified: false
}

const EVIDENCE_ANCHOR_PATTERN = /#L(\d+)(?:-L?(\d+))?$/
/**
 * Split an evidence reference into its artifact name and its optional anchor.
 *
 * Returns `null` when the reference is unusable (empty) or the anchor is
 * structurally impossible (`#L0`, `#L20-L12`). A reference without an anchor is
 * returned verbatim, so path characters are never dropped.
 */
export function parseEvidenceReference(ref: string): { readonly path: string; readonly anchor: TWLEvidenceAnchor | null } | null {
	const trimmed = ref.trim()
	if (trimmed.length === 0) return null
	const match = EVIDENCE_ANCHOR_PATTERN.exec(trimmed)
	if (match === null) return { path: trimmed, anchor: null }
	const start = Number.parseInt(match[1], 10)
	const end = match[2] === undefined ? start : Number.parseInt(match[2], 10)
	if (!Number.isInteger(start) || !Number.isInteger(end)) return null
	if (start < 1 || end < start) return null
	const head = trimmed.slice(0, match.index)
	if (head.length === 0) return null
	return { path: head, anchor: { start, end, verified: false } }
}

function candidateNames(pathPart: string, roots: readonly string[]): string[] {
	if (path.isAbsolute(pathPart)) {
		return pathWithinRoots(pathPart, roots) ? [pathPart] : []
	}
	const candidates: string[] = []
	for (const root of roots) {
		const candidate = path.resolve(root, pathPart)
		if (pathWithinRoots(candidate, roots)) candidates.push(candidate)
	}
	return candidates
}

/** Resolve a NAME to the one existing artifact it identifies, or explain why not. */
export function resolveArtifactPath(candidate: string, roots: readonly string[]): TWLArtifactResolution {
	if (roots.length === 0) return { kind: "none" }
	const trimmed = candidate.trim()
	if (trimmed.length === 0) return { kind: "none" }
	const existing: string[] = []
	const realPaths = new Set<string>()
	for (const name of candidateNames(trimmed, roots)) {
		if (!fs.existsSync(name)) continue
		const real = resolveRealPath(name)
		if (real === null) continue
		if (realPaths.has(real)) continue
		realPaths.add(real)
		existing.push(name)
	}
	if (existing.length === 0) return { kind: "none" }
	if (existing.length > 1) return { kind: "ambiguous", paths: existing }
	return { kind: "resolved", path: existing[0] }
}

/**
 * The full resolution of an EVIDENCE REFERENCE (artifact plus its unverified
 * anchor, when present).
 *
 * The literal reference is tried FIRST, so an artifact whose name genuinely
 * contains `#L12` is never reinterpreted. Only when the literal name identifies
 * nothing is the trailing anchor treated as a citation and the artifact resolved
 * from its head. An ambiguous name stays ambiguous.
 */
export function resolveEvidenceArtifact(
	ref: string,
	roots: readonly string[],
): TWLArtifactResolution & { readonly anchor?: TWLEvidenceAnchor } {
	const literal = resolveArtifactPath(ref, roots)
	if (literal.kind !== "none") return literal
	const parsed = parseEvidenceReference(ref)
	if (parsed === null || parsed.anchor === null) return literal
	const anchored = resolveArtifactPath(parsed.path, roots)
	if (anchored.kind === "resolved") return { ...anchored, anchor: parsed.anchor }
	return anchored
}

/** Resolve an EVIDENCE REFERENCE to the one artifact it cites (or `null`). */
export function resolveEvidencePath(ref: string, roots: readonly string[]): string | null {
	const resolution = resolveEvidenceArtifact(ref, roots)
	return resolution.kind === "resolved" ? resolution.path : null
}

export function defaultVerificationDeps(allowedRoots?: readonly string[]): TWLHostVerificationDeps {
	const roots = Object.freeze([...(allowedRoots ?? [])])
	return {
		allowedRoots: roots,
		// MACHINE VERIFICATION: the accepted contract is presence of the named
		// artifact inside an authorized root. The name is used as given (spaces and
		// `#` survive) and it is never guessed when two artifacts answer to it.
		exists: (candidate) => resolveArtifactPath(candidate, roots).kind === "resolved",
		readText: (candidate) => {
			const resolution = resolveArtifactPath(candidate, roots)
			if (resolution.kind !== "resolved") return null
			try {
				return fs.readFileSync(resolution.path, "utf8")
			} catch {
				return null
			}
		},
		// SEMANTIC EVIDENCE REFERENCES: the same authority boundary, plus the
		// optional line anchor treated as an unverified citation.
		resolveEvidenceRef: (ref) => resolveEvidenceArtifact(ref, roots).kind === "resolved",
	}
}

export function contractDigest(contract: TWLVerificationContract): string {
	return createHash("sha256").update(JSON.stringify(contract)).digest("hex").slice(0, 24)
}

/**
 * Derive the host verification contract for an item from its AUTHORIZED
 * verification condition.
 *
 * This lives in the TRUSTED verification seam on purpose. The evaluated
 * predicate must be derived here from committed state — not supplied by a
 * caller — so a host caller cannot attach a verdict about condition A to an item
 * whose condition is B (V2).
 *
 * The original completion condition is immutable and is the ONLY thing that may
 * define what verifies the item:
 *
 *   1. a machine-checkable authorized condition (`exists:<path>`,
 *      `structure:<path>:<markers>`) is evaluated against exactly that condition;
 *   2. any other authorized condition is a SEMANTIC claim, answered
 *      `unavailable` — never `verified`;
 *   3. an item with NO authorized condition is also `unavailable`. Evidence
 *      references are an observation of what the item mentions, NOT a completion
 *      condition, so attaching an unrelated existing artifact can never turn an
 *      undeclared condition into a passing verification (V1).
 */
export function contractForItem(item: {
	readonly itemId: string
	readonly verificationCondition: string | null
}): TWLVerificationContract {
	const condition = item.verificationCondition
	if (condition === null) {
		return { kind: "semantic_claim", claim: `no authorized completion condition for ${item.itemId}` }
	}
	const parsed = parseMachineCheckableCondition(condition)
	return parsed ?? { kind: "semantic_claim", claim: condition }
}

/**
 * Parse the small, closed grammar of machine-checkable authorized conditions.
 *
 * Anything that does not match is NOT machine-checkable — there is deliberately
 * no heuristic interpretation of prose.
 */
export function parseMachineCheckableCondition(condition: string): TWLVerificationContract | null {
	const trimmed = condition.trim()
	const exists = /^exists:\s*(.+)$/i.exec(trimmed)
	if (exists) {
		return { kind: "artifact_exists", path: exists[1].trim() }
	}
	const structure = /^structure:\s*(.+?)\s*:\s*(.+)$/is.exec(trimmed)
	if (structure) {
		const markers = structure[2]
			.split("|")
			.map((marker) => marker.trim())
			.filter((marker) => marker.length > 0)
		if (markers.length === 0) {
			return null
		}
		return { kind: "artifact_structure", path: structure[1].trim(), requiredMarkers: markers }
	}
	return null
}

/**
 * Evaluate one contract against real host observations.
 *
 * `attempt` disambiguates honest re-verification of the same contract; the
 * kernel refuses a replayed receipt identity, so the attempt ordinal is part of
 * the receipt identity and never silently reuses one.
 */
export function verifyItemContract(
	itemId: string,
	contract: TWLVerificationContract,
	deps: TWLHostVerificationDeps,
	attempt = 1,
): TWLHostVerdict {
	const receiptId = `host:${itemId}:${contract.kind}:${contractDigest(contract)}:${attempt}`
	const verdict = (value: TWLVerificationVerdict, cause: string): TWLHostVerdict => ({
		verdict: value,
		cause,
		receiptId,
	})

	switch (contract.kind) {
		case "artifact_exists": {
			if (!deps.exists(contract.path)) {
				return verdict("unverified", `artifact missing: ${contract.path}`)
			}
			return verdict("verified", `artifact present: ${contract.path}`)
		}
		case "artifact_structure": {
			const text = deps.readText(contract.path)
			if (text === null) {
				return verdict("unverified", `artifact unreadable: ${contract.path}`)
			}
			const required = Math.max(1, contract.minMatchesPerMarker ?? 1)
			for (const marker of contract.requiredMarkers) {
				const occurrences = countOccurrences(text, marker)
				if (occurrences < required) {
					return verdict(
						"unverified",
						`structure marker ${JSON.stringify(marker)} found ${occurrences}/${required} time(s) in ${contract.path}`,
					)
				}
			}
			return verdict("verified", `structure present in ${contract.path}: ${contract.requiredMarkers.join(", ")}`)
		}
		case "evidence_refs_resolve": {
			const unresolved = contract.refs.filter((ref) => !deps.resolveEvidenceRef(ref))
			if (unresolved.length > 0) {
				return verdict("unverified", `evidence references unresolved: ${unresolved.join(", ")}`)
			}
			// A resolved reference proves the ARTIFACT exists inside an authorized
			// root. A `#L..` anchor is a citation of where the model looked and is
			// never checked against the file, so it cannot establish the truth of
			// the cited range — the cause says so instead of implying it.
			return verdict(
				"verified",
				`evidence references resolve (${contract.refs.length}); line anchors, if any, are unverified citations`,
			)
		}
		case "semantic_claim": {
			// Structural success must never stand in for semantic correctness.
			return verdict(
				"unavailable",
				`no host authority establishes semantic correctness of ${JSON.stringify(contract.claim)}`,
			)
		}
		default: {
			return verdict("unavailable", "unsupported verification contract")
		}
	}
}

function countOccurrences(haystack: string, needle: string): number {
	if (needle.length === 0) return 0
	let count = 0
	let index = haystack.indexOf(needle)
	while (index !== -1) {
		count += 1
		index = haystack.indexOf(needle, index + needle.length)
	}
	return count
}

/**
 * The verdict the kernel must receive when the host has no verifier at all.
 * `unavailable` — never `verified`, never a structural fallback.
 */
export function unavailableVerdict(itemId: string, cause: string): TWLHostVerdict {
	return {
		verdict: "unavailable",
		cause,
		receiptId: `host:${itemId}:unavailable:${createHash("sha256").update(cause).digest("hex").slice(0, 24)}`,
	}
}

/**
 * ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01 (W1.B) — HOST-OWNED ASSURANCE.
 *
 * The model proposes a CONDITION. The host derives the EFFECTIVE assurance class
 * of the resulting obligation from that condition and from the effective host
 * policy. A model-supplied `assuranceRequirement` is only ever a STRENGTHENING
 * request: it may demand host verification of a semantic claim, and it can never
 * turn a recognized machine-verifiable obligation into something a prose
 * attestation can dispose of.
 *
 * Derivation, in order:
 *
 *   1. a machine-checkable authorized condition (`exists:` / `structure:` with at
 *      least one marker) is ALWAYS `host_verification` — the host can decide it,
 *      so nothing else may decide it;
 *   2. a semantic claim (prose, a malformed machine-looking condition, or no
 *      condition at all) is attestation-ELIGIBLE, but only the host policy can
 *      grant that eligibility: under `host_verification_only` it stays strict;
 *   3. under an authorizing policy, an explicit request for host verification is
 *      honoured, so an item the model wants to keep strict remains strict.
 *
 * An item with no authorized condition is `semantic_claim` and therefore never
 * machine-verified (see `contractForItem`), so it can never be classified as a
 * host-verification obligation by this function — its eligibility is policy
 * derived, exactly like any other prose obligation.
 */
export function deriveEffectiveAssurance(
	item: {
		readonly itemId: string
		readonly verificationCondition: string | null
	},
	policy: string,
	requested?: TWLAssuranceClass,
): TWLAssuranceClass {
	if (contractForItem(item).kind !== "semantic_claim") {
		return TWL_ASSURANCE_HOST_VERIFICATION
	}
	if (policy !== TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED) {
		return TWL_ASSURANCE_HOST_VERIFICATION
	}
	return requested === TWL_ASSURANCE_HOST_VERIFICATION ? TWL_ASSURANCE_HOST_VERIFICATION : TWL_ASSURANCE_SEMANTIC_ATTESTATION
}

export type TWLAssuranceClass = typeof TWL_ASSURANCE_HOST_VERIFICATION | typeof TWL_ASSURANCE_SEMANTIC_ATTESTATION

/**
 * Map a host verdict onto the kernel's wire vocabulary. */
export function verdictToKernelVerdict(verdict: TWLVerificationVerdict): "verified" | "unverified" | "unavailable" {
	return verdict
}
