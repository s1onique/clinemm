/**
 * ACT-CLINEMM-OPD-01-C5 — REAL SOURCE ADMISSION (A02) for the canonical OPD
 * gate integration.
 *
 * WHY THIS REPLACES THE C9 "detection-only" A02. The C9 driver computed
 * `tamperedDetected = sha256(file) !== tamperedHash` and compared that boolean,
 * but it never executed the real rejection path: a tampered manifest could not
 * actually fail the gate. This module is the ONE validator the native gate and
 * the driver both call. It performs a REAL fail-closed admission:
 *   - malformed manifest / malformed JSON is refused;
 *   - a duplicate/ambiguous subject key in the raw manifest text is refused
 *     (JSON.parse silently collapses duplicate keys, so the raw text is scanned);
 *   - a MISSING required subject key is refused;
 *   - an EXTRA subject key not in the authority map is refused (schema disallows);
 *   - a non-64-hex expected identity is refused (malformed);
 *   - a recomputed source hash that differs from the expectation is refused.
 * A manifest that passes returns `ok: true`. There is NO detection-only branch
 * and NO hardwired compiled-dist hash: source identity is bound here; compiled
 * artifact identity is bound separately by the fresh AFV receipt.
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

export const OPD_C5_REPO_ROOT = resolve(import.meta.dir, "../../..")

const HERE = "tools/formal-verification/verification"
const MUTANT_DIR = `${HERE}/mutants`

const MUTANT_FILES: Readonly<Record<string, string>> = {
	"mutant:c3c3_m1": "opd01c3c3_m1.session_only_lookup.dfy",
	"mutant:c3c3_m2": "opd01c3c3_m2.request_treated_as_applied.dfy",
	"mutant:c3c3_m3": "opd01c3c3_m3.false_detail_linkage.dfy",
	"mutant:c3c3_m4": "opd01c3c3_m4.skip_selection_coherence.dfy",
	"mutant:c3c3_m5": "opd01c3c3_m5.always_unavailable.dfy",
	"mutant:c3c3_m6": "opd01c3c3_m6.diagnostic_changes_lifecycle.dfy",
	"mutant:c3c3_m7": "opd01c3c3_m7.consumed_run_rejection.dfy",
	"mutant:c3c3_m8": "opd01c3c3_m8.stale_owner_acceptance.dfy",
	"mutant:c3c3_m9": "opd01c3c3_m9.owner_expected_unbound.dfy",
	"mutant:c3c3_m10": "opd01c3c3_m10.invalid_scalar_discards_siblings.dfy",
	"mutant:c8_m1": "opd01c3c8_m1.late_filter_after_translation.dfy",
	"mutant:c8_m2": "opd01c3c8_m2.wrong_generation_marker.dfy",
	"mutant:c8_m3": "opd01c3c8_m3.single_predecessor_start_adoption.dfy",
}

const BASE_SUBJECT_PATHS: Readonly<Record<string, string>> = {
	"model:c3c3": `${HERE}/opd01c3c3.terminal-application-authority.dfy`,
	"model:c8": `${HERE}/opd01c3c8.terminal-admission-atomicity.dfy`,
	"oracle:c3c3": `${HERE}/opd01c3c3.oracle.ts`,
	"driver:c5": `${HERE}/opd01c5.formal-verify.ts`,
	"roster:c5": `${HERE}/opd01c5.witness.roster.ts`,
	"admission:c5": `${HERE}/opd01c5.source-admission.ts`,
	// ACT-CLINEMM-OPD-01-C5-C1 — the pure (dist-free) shared identity-set module the
	// native gate CONSUMER and the driver both bind to (exact CORP/SEAM rosters).
	"identity-sets:c5": `${HERE}/opd01c5.identity-sets.ts`,
	"production:agent-runtime": "sdk/packages/agents/src/agent-runtime.ts",
	"production:pending-prompt-service": "sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts",
	"production:runtime-event-adapter": "sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
	"production:SdkController": "apps/vscode/src/sdk/SdkController.ts",
	"production:sdk-session-event-coordinator": "apps/vscode/src/sdk/sdk-session-event-coordinator.ts",
	"production:shared-event-types": "sdk/packages/core/src/types/events.ts",
	"production:message-translator": "apps/vscode/src/sdk/message-translator.ts",
	"production:turn-state-tracker": "apps/vscode/src/sdk/turn-state-tracker.ts",
	"production:turn-abort-origin": "apps/vscode/src/sdk/turn-abort-origin.ts",
	"production:abort-cause-retention": "sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention.ts",
	"production:pause-reason": "apps/vscode/src/shared/pause-reason.ts",
	"production:turn-state-writer-provenance": "apps/vscode/src/shared/turn-state-writer-provenance.ts",
	"test:c3c5": "apps/vscode/src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts",
	"test:c3c7": "apps/vscode/src/sdk/__tests__/opd01c3c7.owner-adoption-terminal-admission.test.ts",
	"test:c3c8": "apps/vscode/src/sdk/__tests__/opd01c3c8.terminal-admission-atomicity.test.ts",
	"test:c3c9": "apps/vscode/src/sdk/__tests__/opd01c3c9.frozen-subject-correspondence.test.ts",
	"route:c8": "apps/vscode/vitest.config.opd01c3c8.ts",
	"route:c9": "apps/vscode/vitest.config.opd01c3c9.ts",
	"gate:vtk-qualify": "tools/formal-verification/gate/vtk-qualify.ts",
	"gate:kernels": "tools/formal-verification/gate/kernels.ts",
}

/** The EXACT authority map (key -> repo-relative path) the manifest must carry. */
export const OPD_SUBJECT_PATHS: Readonly<Record<string, string>> = {
	...BASE_SUBJECT_PATHS,
	...Object.fromEntries(Object.entries(MUTANT_FILES).map(([k, f]) => [k, `${MUTANT_DIR}/${f}`])),
}

export const OPD_REQUIRED_SUBJECT_KEYS: readonly string[] = Object.keys(OPD_SUBJECT_PATHS).sort()

/** Mutant id (`c3c3_m1`, `c8_m3`, …) → repo-relative mutant `.dfy` path. */
export const OPD_MUTANT_FILE_BY_ID: Readonly<Record<string, string>> = Object.fromEntries(
	Object.entries(MUTANT_FILES).map(([k, f]) => [k.replace(/^mutant:/, ""), `${MUTANT_DIR}/${f}`]),
)

export interface OpdManifestVerdict {
	readonly ok: boolean
	readonly checked: number
	readonly missing: readonly string[]
	readonly extra: readonly string[]
	readonly duplicateKeys: readonly string[]
	readonly malformedHashes: readonly string[]
	readonly mismatched: readonly string[]
	readonly missingFiles: readonly string[]
	readonly reasons: readonly string[]
}

export function sha256Hex(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex")
}

/** Extract the raw text of the top-level `subjects` object (no nested braces). */
function rawSubjectsBlock(manifestText: string): string | null {
	const marker = /"subjects"\s*:\s*\{/.exec(manifestText)
	if (!marker) return null
	const start = marker.index + marker[0].length
	const end = manifestText.indexOf("}", start)
	if (end < 0) return null
	return manifestText.slice(start, end)
}

/** Detect duplicate/ambiguous subject keys in the RAW manifest text. */
function duplicateSubjectKeys(manifestText: string): string[] {
	const block = rawSubjectsBlock(manifestText)
	if (block === null) return []
	const seen = new Map<string, number>()
	const re = /"([^"]+)"\s*:/g
	let m: RegExpExecArray | null
	while ((m = re.exec(block)) !== null) {
		const key = m[1]!
		seen.set(key, (seen.get(key) ?? 0) + 1)
	}
	const dups: string[] = []
	for (const [key, count] of seen) if (count > 1) dups.push(key)
	return dups.sort()
}

/**
 * REAL source admission. Recomputes every required source hash on `repoRoot`
 * and compares it with the manifest expectation. Any absent/extra/duplicate/
 * malformed/mismatched identity fails admission.
 */
export function validateOpdSourceManifest(
	manifestText: string,
	repoRoot: string = OPD_C5_REPO_ROOT,
	subjectPaths: Readonly<Record<string, string>> = OPD_SUBJECT_PATHS,
): OpdManifestVerdict {
	const reasons: string[] = []
	let subjects: Record<string, unknown> | null = null
	try {
		const parsed = JSON.parse(manifestText) as { subjects?: unknown }
		if (
			parsed &&
			typeof parsed.subjects === "object" &&
			parsed.subjects !== null &&
			!Array.isArray(parsed.subjects)
		) {
			subjects = parsed.subjects as Record<string, unknown>
		}
	} catch (error) {
		reasons.push(`manifest is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
	}

	if (subjects === null) {
		if (reasons.length === 0) reasons.push("manifest lacks a subjects object")
		return {
			ok: false,
			checked: 0,
			missing: [],
			extra: [],
			duplicateKeys: [],
			malformedHashes: [],
			mismatched: [],
			missingFiles: [],
			reasons,
		}
	}

	const required = Object.keys(subjectPaths).sort()
	const duplicateKeys = duplicateSubjectKeys(manifestText)
	if (duplicateKeys.length > 0) reasons.push(`duplicate/ambiguous subject keys: ${duplicateKeys.join(", ")}`)

	const present = Object.keys(subjects)
	const missing = required.filter((k) => !(k in subjects))
	const extra = present.filter((k) => !(k in subjectPaths))
	if (missing.length > 0) reasons.push(`missing required subject keys: ${missing.join(", ")}`)
	if (extra.length > 0) reasons.push(`extra subject keys not in the authority map: ${extra.join(", ")}`)

	const malformedHashes: string[] = []
	const mismatched: string[] = []
	const missingFiles: string[] = []
	let checked = 0
	for (const key of required) {
		const expected = subjects[key]
		if (typeof expected !== "string" || !/^[0-9a-f]{64}$/.test(expected)) {
			malformedHashes.push(key)
			reasons.push(`subject '${key}' carries a malformed/non-sha256 expectation`)
			continue
		}
		const relPath = subjectPaths[key]!
		const abs = join(repoRoot, relPath)
		if (!existsSync(abs)) {
			missingFiles.push(key)
			reasons.push(`subject '${key}' file is missing: ${relPath}`)
			continue
		}
		const actual = sha256Hex(readFileSync(abs))
		checked += 1
		if (actual !== expected) {
			mismatched.push(key)
			reasons.push(`subject '${key}' hash mismatch: expected ${expected.slice(0, 16)}… actual ${actual.slice(0, 16)}…`)
		}
	}

	return {
		ok: reasons.length === 0,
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