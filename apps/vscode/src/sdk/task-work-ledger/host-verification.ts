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
 * ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01 (W2) — the EVIDENCE REFERENCE
 * FORM.
 *
 * The accepted form is a PATH that a read-only engineering tool actually
 * produced, optionally carrying a line anchor:
 *
 *   `src/app.ts`                 workspace-relative (how `read_files` names it)
 *   `/ws/src/app.ts`             absolute, inside an authorized root
 *   `src/app.ts#L12-L20`         the same path plus the observed line range
 *
 * Why relative resolution is part of the AUTHORITY BOUNDARY and not a
 * convenience: the ordinary read-only tooling (`read_files`, `run_commands`)
 * names artifacts relative to the workspace root, while `path.resolve` inside
 * the extension host resolves against the HOST process cwd. Resolving evidence
 * references only as absolute paths therefore made every reference an ordinary
 * read-only audit could obtain unresolvable — a missing production connection,
 * not a model error. Resolution stays bounded by the SAME authorized roots, and
 * the real-path containment check is unchanged, so nothing outside the
 * workspace becomes admissible.
 *
 * What stays INADMISSIBLE:
 *
 *   - prose ("git rev-parse HEAD = 42de65…; git status empty"),
 *   - tool names, claims and narrative summaries,
 *   - anything resolving outside the authorized roots.
 *
 * A reference is NAMED or it is not evidence. Whitespace is the discriminator:
 * a described observation is never a path, so it is refused rather than
 * heuristically interpreted.
 */
export function resolveEvidencePath(ref: string, roots: readonly string[]): string | null {
	if (roots.length === 0) return null
	const trimmed = ref.trim()
	if (trimmed.length === 0) return null
	if (/\s/.test(trimmed)) return null
	const anchor = /#L\d+(?:-L?\d+)?$/.exec(trimmed)
	const raw = anchor === null ? trimmed : trimmed.slice(0, anchor.index)
	if (raw.length === 0) return null
	if (path.isAbsolute(raw)) {
		return pathWithinRoots(raw, roots) ? raw : null
	}
	for (const root of roots) {
		const candidate = path.resolve(root, raw)
		if (pathWithinRoots(candidate, roots)) return candidate
	}
	return null
}

export function defaultVerificationDeps(allowedRoots?: readonly string[]): TWLHostVerificationDeps {
	const roots = Object.freeze([...(allowedRoots ?? [])])
	return {
		allowedRoots: roots,
		exists: (candidate) => {
			const resolved = resolveEvidencePath(candidate, roots)
			return resolved !== null && fs.existsSync(resolved)
		},
		readText: (candidate) => {
			const resolved = resolveEvidencePath(candidate, roots)
			if (resolved === null) return null
			try {
				return fs.readFileSync(resolved, "utf8")
			} catch {
				return null
			}
		},
		resolveEvidenceRef: (ref) => {
			const resolved = resolveEvidencePath(ref, roots)
			return resolved !== null && fs.existsSync(resolved)
		},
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
			return verdict("verified", `evidence references resolve (${contract.refs.length})`)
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
