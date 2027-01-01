// ACT-CLINEMM-OPD-02-C7 W4 — VERSIONED C7 SUCCESSOR SOURCE ADMISSION (A02).
//
// WHY THIS FILE EXISTS
// --------------------
// The incumbent OPD A02 authority (`opd01c5.source-admission.ts`) binds the
// FROZEN C5-C5 manifest. On the current committed subject that admission is
// RED (observed: 9 subject hash mismatches — see
// `.factory/evidence/ACT-CLINEMM-OPD-02-C7-.../w4/a02-mismatch-map.md`), and
// those nine subjects are the ALREADY-COMMITTED integrated OPD-02 / OPD-03
// production deltas, not a defect to repair here.
//
// This module is a THIN ADDITIVE SUCCESSOR. It does NOT touch the incumbent
// authority map (`OPD_SUBJECT_PATHS`) or the frozen C5-C5 manifest, both of
// which stay byte-exact: it EXTENDS the map for the successor target only, and
// reuses the incumbent validator itself rather than restating its logic.
//
// The extension binds the C7 qualification artifacts that the native route must
// actually consume — above all the SHARED W1b trusted dispatcher
// (`opd02c7.trusted-invocation.ts`), so a native run cannot silently execute a
// different or older route.
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { OPD_SUBJECT_PATHS, validateOpdSourceManifest, type OpdManifestVerdict } from "./opd01c5.source-admission.ts"

const C7_HERE = "tools/formal-verification/verification"

/**
 * The C7 qualification artifacts the native successor route must bind — the
 * SHARED W1b trusted dispatcher above all, so a native run cannot silently
 * execute a different or older route.
 *
 * WHY THESE ARE NOT `subjects` KEYS
 * ---------------------------------
 * The incumbent correspondence driver (`opd01c5.formal-verify.ts`) is FROZEN and
 * validates `subjects` with the INCUMBENT authority map, rejecting any key that
 * is not in it. The successor manifest must therefore keep `subjects` to exactly
 * the 56 incumbent keys (recomputed from current bytes) so the frozen driver can
 * admit it. The C7 artifact bindings live in the manifest's `_c7Successor`
 * block, which this successor validator enforces IN ADDITION to the incumbent
 * validation. Nothing is weakened: the incumbent admission runs verbatim.
 */
export const OPD_C7_ARTIFACT_PATHS: Readonly<Record<string, string>> = {
	"c7:dispatcher": `${C7_HERE}/opd02c7.trusted-invocation.ts`,
	"c7:semantic-oracle": `${C7_HERE}/opd02c7.semantic-oracle.ts`,
	"c7:conserved-roster": `${C7_HERE}/opd02c7.conserved-roster.ts`,
	"c7:wrapper-witness": `${C7_HERE}/opd02c7.wrapper-witness.ts`,
	"c7:ctx-identified-delivery": `${C7_HERE}/ctx01c7.identified-delivery.dfy`,
	"c7:ctx-residual-facts": `${C7_HERE}/ctx01c7.residual-facts.dfy`,
	"c7:ctx-residual-binding": `${C7_HERE}/ctx01c7.residual-binding.ts`,
}

/** Required keys of the successor artifact block (sorted, as the incumbent does). */
export const OPD_C7_REQUIRED_ARTIFACT_KEYS: readonly string[] = Object.keys(OPD_C7_ARTIFACT_PATHS).sort()

const SHA256_RE = /^[0-9a-f]{64}$/

function sha256File(path: string): string {
	return createHash("sha256").update(readFileSync(path)).digest("hex")
}

/**
 * REAL successor source admission.
 *
 * 1. The INCUMBENT validation runs VERBATIM over `subjects` (56 authority keys),
 *    so every duplicate/missing/extra/malformed/mismatch rejection is inherited.
 * 2. The `_c7Successor.subjects` block is then enforced exactly: complete key
 *    roster, well-formed digests, files present, digests matching ACTUAL bytes.
 */
export function validateOpdC7SourceManifest(
	manifestText: string,
	repoRoot: string,
): OpdManifestVerdict {
	const incumbent = validateOpdSourceManifest(manifestText, repoRoot)
	const reasons = [...incumbent.reasons]
	const missing = [...incumbent.missing]
	const extra = [...incumbent.extra]
	const duplicateKeys = [...incumbent.duplicateKeys]
	const malformedHashes = [...incumbent.malformedHashes]
	const mismatched = [...incumbent.mismatched]
	const missingFiles = [...incumbent.missingFiles]
	let checked = incumbent.checked

	let block: Record<string, unknown> | null = null
	try {
		const parsed = JSON.parse(manifestText) as { _c7Successor?: unknown }
		const b = parsed?._c7Successor
		if (b !== undefined && typeof b === "object" && b !== null && !Array.isArray(b)) {
			const s = (b as { subjects?: unknown }).subjects
			if (s !== undefined && typeof s === "object" && s !== null && !Array.isArray(s)) {
				block = s as Record<string, unknown>
			}
		}
	} catch (error) {
		reasons.push(`successor manifest is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
	}
	if (block === null) {
		reasons.push("successor manifest lacks the _c7Successor.subjects artifact block")
	} else {
		const present = Object.keys(block)
		for (const key of OPD_C7_REQUIRED_ARTIFACT_KEYS) {
			if (!present.includes(key)) missing.push(key)
		}
		for (const key of present) {
			if (!OPD_C7_REQUIRED_ARTIFACT_KEYS.includes(key)) extra.push(key)
		}
		for (const key of OPD_C7_REQUIRED_ARTIFACT_KEYS) {
			const want = block[key]
			if (typeof want !== "string") {
				reasons.push(`successor artifact '${key}' is not a string digest`)
				continue
			}
			if (!SHA256_RE.test(want)) {
				malformedHashes.push(key)
				continue
			}
			const path = join(repoRoot, OPD_C7_ARTIFACT_PATHS[key] as string)
			if (!existsSync(path)) {
				missingFiles.push(key)
				continue
			}
			if (sha256File(path) !== want) {
				mismatched.push(key)
				continue
			}
			checked += 1
		}
		if (missing.length > 0) reasons.push(`successor artifacts missing from the manifest: ${missing.join(", ")}`)
		if (extra.length > 0) reasons.push(`successor artifacts not in the authority map: ${extra.join(", ")}`)
		if (duplicateKeys.length > 0) reasons.push(`duplicate manifest keys: ${duplicateKeys.join(", ")}`)
		if (malformedHashes.length > 0) reasons.push(`malformed successor digests: ${malformedHashes.join(", ")}`)
		if (missingFiles.length > 0) reasons.push(`successor artifact files missing: ${missingFiles.join(", ")}`)
		if (mismatched.length > 0) reasons.push(`successor artifact hash mismatches: ${mismatched.join(", ")}`)
	}
	return {
		ok: incumbent.ok && reasons.length === 0,
		checked,
		missing,
		extra,
		duplicateKeys,
		malformedHashes,
		mismatched,
		missingFiles,
		reasons,
	}
}

/** The incumbent authority map, re-exported for the successor manifest generator. */
export const OPD_C7_SUBJECT_PATHS: Readonly<Record<string, string>> = OPD_SUBJECT_PATHS

