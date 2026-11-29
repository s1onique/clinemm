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
}

export function defaultVerificationDeps(): TWLHostVerificationDeps {
	return {
		exists: (path) => fs.existsSync(path),
		readText: (path) => {
			try {
				return fs.readFileSync(path, "utf8")
			} catch {
				return null
			}
		},
		resolveEvidenceRef: (ref) => fs.existsSync(ref),
	}
}

export function contractDigest(contract: TWLVerificationContract): string {
	return createHash("sha256").update(JSON.stringify(contract)).digest("hex").slice(0, 24)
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

/** Map a host verdict onto the kernel's wire vocabulary. */
export function verdictToKernelVerdict(verdict: TWLVerificationVerdict): "verified" | "unverified" | "unavailable" {
	return verdict
}
