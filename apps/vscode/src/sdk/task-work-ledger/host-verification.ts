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
import { isCompoundMachineCondition, TWL_RESERVED_MACHINE_CONDITION_PREFIX } from "./machine-condition-grammar"
import {
	isRuntimeEvidenceReference,
	resolveRuntimeEvidenceReference,
	type TWLRuntimeObservationAuthority,
} from "./runtime-evidence-reference"

export type TWLVerificationContract =
	| { kind: "artifact_exists"; path: string }
	| { kind: "artifact_structure"; path: string; requiredMarkers: string[]; minMatchesPerMarker?: number }
	| { kind: "evidence_refs_resolve"; refs: string[] }
	| { kind: "semantic_claim"; claim: string }
	/**
	 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W2).
	 *
	 * A condition that OPENS with reserved machine-verification syntax but does
	 * not satisfy the grammar. This is NOT a semantic claim: the model declared
	 * machine intent, so treating the string as prose would silently downgrade a
	 * host-verification obligation into an attestable one.
	 *
	 * New proposals carrying this shape are refused at admission and never
	 * commit. The variant exists so an ALREADY-COMMITTED obligation of this shape
	 * (dogfood 08) is conserved rather than rewritten: its immutable condition
	 * stays exactly as committed, and its verdict is `unavailable` — never
	 * `verified`, and never attestable.
	 */
	| { kind: "malformed_machine_condition"; condition: string }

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
	/**
	 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W4) — LIVE, REVOCABLE
	 * observation grants.
	 *
	 * Some host facilities authorize a bounded external location for a LIMITED
	 * time (the temporary external path authority). Such a grant must never be
	 * frozen into permanent verifier authority: it is resolved HERE, at each
	 * observation, so a revoked or expired grant cannot authorize a new
	 * observation and a grant that is still in force is honoured without the
	 * verifier being handed a static, immortal root set.
	 *
	 * Failures are treated as "no additional authority" — an unreadable or
	 * throwing resolver never widens observation.
	 */
	readonly observationRoots?: () => readonly string[]
}

/**
 * Validate ONE root name.
 *
 * A root names a LOCATION, so it must be a non-empty string that is ABSOLUTE.
 * The containment test resolves both sides against the process cwd, so a
 * RELATIVE root would silently slide the authority to wherever the extension
 * host happens to be started — a name that does not denote a fixed location is
 * not a location.
 */
function isUsableObservationRoot(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0 && path.isAbsolute(value.trim())
}

/**
 * Validate a LIVE observation grant as a WHOLE.
 *
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W1).
 *
 * The resolved value is a GRANT OF AUTHORITY, so it is validated as a
 * COLLECTION, not element by element:
 *
 *   - not an array (a bare string, an object, a number …) → NO authority. A
 *     string used to be iterated CHARACTER BY CHARACTER, which injected `/`
 *     into the root set and therefore authorized the entire filesystem;
 *   - an array with ANY unusable element → NO authority. Silently keeping the
 *     valid-looking elements of an invalid collection would let a partially
 *     corrupt grant widen observation by the shape of its corruption;
 *   - an array of usable roots → exactly those roots.
 *
 * All-or-nothing is the only disposition that cannot be widened by accident:
 * a malformed grant is a defect at the granting seam, and "no authority" is a
 * refusal the model can see, while a silently repaired root set is authority it
 * was never given.
 */
function validatedObservationGrant(value: unknown): readonly string[] {
	if (!Array.isArray(value)) return []
	const roots: string[] = []
	for (const root of value) {
		if (!isUsableObservationRoot(root)) return []
		roots.push(root)
	}
	return roots
}

/**
 * Validate the STATICALLY declared roots (`allowedRoots`), which the host — not
 * a live resolver — supplies.
 *
 * A non-array is not a root collection, so it authorizes nothing. Individual
 * unusable entries are dropped (this is host configuration, and dropping a
 * broken entry cannot invent a location), while a non-array is refused whole
 * because iterating it is what produced the character-wise grant defect.
 */
function validatedDeclaredRoots(value: unknown): readonly string[] {
	if (!Array.isArray(value)) return []
	const roots: string[] = []
	for (const root of value) {
		if (isUsableObservationRoot(root)) roots.push(root)
	}
	return roots
}

/**
 * The authority in force for ONE observation: the caller-declared roots plus the
 * live grants resolved right now.
 *
 * A throwing or malformed resolver contributes NOTHING (V3: observation never
 * widens by accident). Duplicates are harmless — containment is a set test.
 *
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W1): the
 * resolver's return value is validated as a COMPLETE collection and the call is
 * fully inside the guard, so neither a malformed value nor a non-iterable one
 * can throw out of this function or contribute a partial authority.
 */
export function effectiveObservationRoots(deps: {
	readonly allowedRoots?: readonly string[]
	readonly observationRoots?: () => readonly string[]
}): readonly string[] {
	const roots: string[] = [...validatedDeclaredRoots(deps.allowedRoots)]
	let live: unknown
	try {
		live = deps.observationRoots?.()
	} catch {
		// A throwing resolver grants nothing. It must never widen observation,
		// and it must never fail the observation with an exception either.
		live = []
	}
	for (const root of validatedObservationGrant(live)) roots.push(root)
	return roots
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

export function defaultVerificationDeps(
	allowedRoots?: readonly string[],
	/**
	 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W4): live, revocable
	 * observation grants. Resolved at EVERY observation, never captured once, so
	 * expiry and revocation are honoured and no grant becomes permanent verifier
	 * authority.
	 */
	observationRoots?: () => readonly string[],
	/**
	 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01).
	 *
	 * The authority that owns RUNTIME OBSERVATIONS (a command's terminal
	 * result). Resolved at EVERY observation, like the filesystem roots, so an
	 * evicted or released observation stops authorizing immediately.
	 *
	 * `ownerSessionId` is the SESSION that owns the observation being cited;
	 * it is what keeps one session's runtime facts out of another session's
	 * reach.
	 *
	 * A host that supplies NO authority resolves runtime references to nothing,
	 * exactly as it does today — the incumbent filesystem-only behaviour is
	 * preserved exactly.
	 */
	runtimeObservations?: TWLRuntimeObservationAuthority | undefined,
	ownerSessionId?: string | undefined,
): TWLHostVerificationDeps {
	const roots = Object.freeze(validatedDeclaredRoots(allowedRoots))
	const scope = { allowedRoots: roots, ...(observationRoots === undefined ? {} : { observationRoots }) }
	// The authority in force RIGHT NOW. Every observation re-resolves it.
	const live = () => effectiveObservationRoots(scope)
	return {
		...scope,
		// MACHINE VERIFICATION: the accepted contract is presence of the named
		// artifact inside an authorized root. The name is used as given (spaces and
		// `#` survive) and it is never guessed when two artifacts answer to it.
		exists: (candidate) => resolveArtifactPath(candidate, live()).kind === "resolved",
		readText: (candidate) => {
			const resolution = resolveArtifactPath(candidate, live())
			if (resolution.kind !== "resolved") return null
			try {
				return fs.readFileSync(resolution.path, "utf8")
			} catch {
				return null
			}
		},
		// SEMANTIC EVIDENCE REFERENCES: the same authority boundary, plus the
		// optional line anchor treated as an unverified citation.
		//
		// ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01): a RUNTIME
		// reference is resolved against the RUNTIME authority, and NEVER
		// against the filesystem. The two reference kinds are disjoint, so an
		// invalid runtime reference cannot be re-interpreted as a path (which
		// would create ambiguity and could bypass the existing validation), and
		// an invalid filesystem reference cannot be re-interpreted as a runtime
		// observation. A runtime reference that the runtime authority does not
		// hold resolves to NOTHING — it is never reported as valid merely
		// because its identifier once existed.
		resolveEvidenceRef: (ref) => {
			if (isRuntimeEvidenceReference(ref)) {
				return resolveRuntimeEvidenceReference(ref, runtimeObservations, ownerSessionId) !== null
			}
			return resolveEvidenceArtifact(ref, live()).kind === "resolved"
		},
	}
}

/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W3) — CONDITION ADMISSIBILITY.
 *
 * A machine-checkable condition is a HOST-VERIFICATION obligation from the
 * moment it is committed. Committing one whose artifact the host cannot observe
 * creates an obligation that is unsatisfiable by construction: the model can
 * keep requesting verification forever and the ledger will keep answering
 * `unverified`. That is exactly what the frozen live session did with
 * `structure:/tmp/roundc/phase0.txt:...` while the effective authority was the
 * configured working directory.
 *
 * This classification answers ONE question, using the EXISTING parser and the
 * EXISTING containment authority (no second grammar, no heuristic):
 *
 *   - the artifact exists inside the authority in force  → `admissible` (existing);
 *   - the artifact does not exist yet, but the canonical directory that WOULD
 *     contain it is inside the authority → `admissible` (future). Work must be
 *     allowed to produce what it promises, so existence is NOT required;
 *   - the name identifies two distinct authorized artifacts → `artifact_ambiguous`
 *     (refused, never resolved by picking a root);
 *   - the name resolves outside every authorized root (including `..`, a symlink
 *     escape, and a `/tmp` alias of a path outside the roots) → outside authority;
 *   - the host holds NO observation authority at all → `observation_authority_unavailable`,
 *     which is a different fact from "your artifact is in the wrong place": no
 *     condition could be verified, so saying "outside the roots" would be a lie.
 *
 * Nothing here reads artifact CONTENTS, and nothing here invents an authority.
 */
export type TWLArtifactAdmissibilityCause =
	| "admissible_existing_artifact"
	| "admissible_future_artifact"
	| "artifact_outside_observation_authority"
	| "artifact_ambiguous"
	| "observation_authority_unavailable"

export type TWLArtifactAdmissibility =
	| {
			readonly kind: "admissible"
			readonly cause: "admissible_existing_artifact" | "admissible_future_artifact"
			/** The path the verifier would actually observe. */
			readonly path: string
			readonly existing: boolean
	  }
	| {
			readonly kind: "inadmissible"
			readonly cause: Exclude<TWLArtifactAdmissibilityCause, "admissible_existing_artifact" | "admissible_future_artifact">
			/** The name as proposed (never rewritten). */
			readonly path: string
			/** The distinct authorized artifacts an ambiguous name identifies. */
			readonly paths?: readonly string[]
	  }

export function classifyArtifactAdmissibility(
	artifactPath: string,
	deps: {
		readonly allowedRoots?: readonly string[]
		readonly observationRoots?: () => readonly string[]
	},
): TWLArtifactAdmissibility {
	const name = artifactPath.trim()
	const roots = effectiveObservationRoots(deps)
	if (roots.length === 0) {
		return { kind: "inadmissible", cause: "observation_authority_unavailable", path: name }
	}
	const resolution = resolveArtifactPath(name, roots)
	if (resolution.kind === "resolved") {
		return { kind: "admissible", cause: "admissible_existing_artifact", path: resolution.path, existing: true }
	}
	if (resolution.kind === "ambiguous") {
		return { kind: "inadmissible", cause: "artifact_ambiguous", path: name, paths: resolution.paths }
	}
	// Not an existing artifact: classify it by the canonical ancestor that WOULD
	// contain it. `candidateNames` applies the same containment test the verifier
	// uses, so a future artifact is admissible exactly when the artifact it will
	// become would be observable.
	const candidates = candidateNames(name, roots)
	if (candidates.length === 0) {
		return { kind: "inadmissible", cause: "artifact_outside_observation_authority", path: name }
	}
	return { kind: "admissible", cause: "admissible_future_artifact", path: candidates[0], existing: false }
}

/**
 * A machine-checkable condition that the host REFUSED to admit, named in the
 * tool result so the model can see exactly which proposal was impossible and why.
 */
export interface TWLInadmissibleCondition {
	readonly itemId: string
	/** The proposed condition, verbatim (never rewritten). */
	readonly condition: string
	readonly cause: Exclude<TWLArtifactAdmissibilityCause, "admissible_existing_artifact" | "admissible_future_artifact">
	readonly artifactPath: string
	readonly paths?: readonly string[]
}

/**
 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W2/W3).
 *
 * A condition that OPENS with reserved machine syntax but does not satisfy the
 * grammar, named in the tool result so the model can see exactly which proposal
 * was malformed, why, and what the accepted syntax is.
 *
 * This is a REFUSAL, not a repair: nothing here guesses the intended artifact,
 * the intended markers, or the intended separator.
 */
export interface TWLMalformedCondition {
	readonly itemId: string
	/** The proposed condition, verbatim (never rewritten). */
	readonly condition: string
	/** The reserved prefix that declared machine intent (`exists:` / `structure:`). */
	readonly reservedPrefix: string
}

/**
 * The ONE admission scan, shared by every path that can commit an obligation:
 * root initialization, host-supplied initial children, `propose_breakdown`,
 * `decompose_item` and any direct coordinator caller.
 *
 * The two refusal classes are kept DISTINCT because they call for different
 * repairs: `malformed` is a syntax error in a reserved string, `inadmissible` is
 * a well-formed condition whose artifact the host cannot observe.
 */
export interface TWLAdmissionScan {
	readonly malformed: readonly TWLMalformedCondition[]
	readonly inadmissible: readonly TWLInadmissibleCondition[]
}

export function contractDigest(contract: TWLVerificationContract): string {
	return createHash("sha256").update(JSON.stringify(contract)).digest("hex").slice(0, 24)
}

/**
 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W2) — RESERVED SYNTAX.
 *
 * The machine-verification grammar is RESERVED, not merely "recognized when
 * perfect". A condition that OPENS with one of the reserved prefixes has declared
 * MACHINE intent, so a string that opens with one and fails the grammar is
 * MALFORMED RESERVED SYNTAX — never prose.
 *
 * The reserved token, its boundaries and its case handling live in the ONE
 * authority module (`machine-condition-grammar.ts`); this file re-exports the
 * prefix so the existing import sites keep working, and the classifier and the
 * parser both read the SAME token list, so they cannot drift apart.
 *
 * This is ANCHORED at the start. Arbitrary prose that merely CONTAINS a reserved
 * word ("the audit records which files exist: all of them") is not reserved
 * syntax and keeps its semantic policy semantics.
 */
export {
	isCompoundMachineCondition,
	TWL_RESERVED_MACHINE_CONDITION_PREFIX,
	TWL_RESERVED_MACHINE_CONDITION_TOKEN,
} from "./machine-condition-grammar"

/**
 * The accepted machine-verification syntax, stated ONCE.
 *
 * Shared by the tool schema and by the refusal guidance so the model is never
 * given two different accounts of the same grammar.
 */
export const TWL_MACHINE_CONDITION_SYNTAX =
	"Accepted machine-checkable syntax (the PATH/MARKER separator is a COLON; PIPES separate MARKERS): " +
	"'exists:/authorized/path/evidence.txt' — the artifact is present; " +
	"'structure:/authorized/path/evidence.txt:HEAD|expected-sha' — the artifact contains each marker at least once. " +
	"A path may be workspace-relative ('exists:reports/phase0.txt') or absolute. " +
	"ONE machine predicate per condition: a condition must not chain machine predicates " +
	"('exists:A|exists:B', 'exists:A&exists:B', 'exists:exists:A' are REFUSED as malformed). " +
	"To require several artifacts, submit SEPARATE mandatory child obligations, each with its own single predicate. " +
	"Any text that does NOT open with 'exists:' or 'structure:' is a SEMANTIC condition."

/**
 * The ONE authoritative condition classification (W2).
 *
 * A. `machine_checkable`            — reserved syntax that satisfies the grammar;
 * B. `malformed_machine_condition`  — reserved syntax that does NOT;
 * C. `semantic_claim`              — genuine semantic prose (no reserved prefix);
 *    `absent`                      — no condition at all.
 *
 * B exists because the previous fallback (`null` → `semantic_claim`) collapsed
 * A-failure into C, which let a malformed obligation bypass machine-artifact
 * admission and become attestable. There is deliberately no fourth branch and no
 * heuristic: this is built from the existing grammar and nothing else.
 */
export type TWLConditionClassification =
	| { readonly kind: "machine_checkable"; readonly contract: TWLVerificationContract }
	| { readonly kind: "malformed_machine_condition"; readonly condition: string; readonly reservedPrefix: string }
	| { readonly kind: "semantic_claim"; readonly condition: string }
	| { readonly kind: "absent" }

export function classifyVerificationCondition(condition: string | null): TWLConditionClassification {
	if (condition === null) return { kind: "absent" }
	const trimmed = condition.trim()
	if (trimmed.length === 0) return { kind: "absent" }
	const reserved = TWL_RESERVED_MACHINE_CONDITION_PREFIX.exec(trimmed)
	if (reserved) {
		// ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W2.2). The grammar is atomic:
		// ONE machine predicate per condition. A compound-shaped condition
		// (`exists:A|exists:B`, `exists:A&exists:B`, `exists:exists:A`) — an
		// unsupported form the former permissive parser read as ONE literal path
		// — is MALFORMED reserved syntax: never prose, never a literal operand.
		// `parseMachineCheckableCondition` is the single authority that decides
		// this, so the classifier cannot drift from the parser.
		const parsed = parseMachineCheckableCondition(trimmed)
		if (parsed === null) {
			return {
				kind: "malformed_machine_condition",
				condition,
				// The reserved prefix is derived from the MATCHED TEXT, so the
				// classifier never depends on a capture-group index.
				reservedPrefix: `${reserved[0].trim().replace(/:\s*$/, "").toLowerCase()}:`,
			}
		}
		return { kind: "machine_checkable", contract: parsed }
	}
	return { kind: "semantic_claim", condition }
}

/**
 * ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W3.2) — INVALIDLY SETTLED ITEMS.
 *
 * A LEGACY obligation that was verified under a condition the corrected
 * grammar now REFUSES is a defect that is already COMMITTED: its receipt is a
 * historical fact and is preserved exactly as committed (nothing is rewritten,
 * and no completed historical session is reopened). But it must not contribute
 * NEW completion authority to the ledger.
 *
 * ONLY a `verified` item can be in this position: the compound-shaped forms
 * were accepted as machine-checkable before the repair, so they could carry a
 * receipt. A malformed condition that was never verifiable could not.
 *
 * The HOST decides this, because the canonical classifier is the host's
 * authority over the verification contract — the same authority that refuses
 * these conditions at admission and at verification.
 */
export function findInvalidlySettledItems(
	items: readonly {
		readonly itemId: string
		readonly state: string
		readonly verificationCondition: string | null
	}[],
): string[] {
	const invalidlySettled: string[] = []
	for (const item of items) {
		if (item.state !== "verified") continue
		if (classifyVerificationCondition(item.verificationCondition).kind !== "malformed_machine_condition") continue
		invalidlySettled.push(item.itemId)
	}
	return invalidlySettled
}

/**
 * ACT-CLINEMM-FACTORY-LEAN-ADHERENCE-02 (FLA-02) — THE BEHAVIOURAL-CONDITION
 * CLASSIFIER.
 *
 * WHY THIS EXISTS
 * ---------------
 * The completion contract must distinguish two kinds of PROSE condition, because
 * the evidence that discharges them is not the same:
 *
 *   - an ARTIFACT-PROPERTY condition ("the docs explain why two decimals are
 *     required", "the report records which files exist"). The cited artifact's
 *     CONTENT is the evidence, and reading that file is exactly what the model
 *     did. File evidence is the RIGHT evidence here, and the incumbent
 *     attestation semantics for it are conserved unchanged.
 *
 *   - a BEHAVIOURAL condition ("the widget is wired into the production host so
 *     that it renders", "the parser is connected to the caller"). The claim is
 *     about something OCCURRING. No file's presence establishes it, so an
 *     artifact's mere EXISTENCE cannot discharge it — that is the demonstrated
 *     CE-01 gap, where file-existence child obligations silently replaced a
 *     behavioural root condition.
 *
 * HOW THE DISTINCTION IS MADE
 * ---------------------------
 * By the SHAPE OF THE CLAIM, not by a keyword list and not by a new policy
 * language. The classifier is deliberately narrow and CONSERVATIVE:
 *
 *   - it applies ONLY to a condition the host classifies as `semantic_claim`
 *     (a machine-checkable condition is decided by the host and never reaches
 *     the attestation path, so artifact-existence requirements are untouched);
 *   - it recognises the SUBJECT of the claim: a BEHAVIOURAL condition names a
 *     SYSTEM-LEVEL ACT of the delivered work (it is connected, wired,
 *     integrated, rendered, invoked, reaches, produces, works). A condition
 *     about a document's or a report's CONTENT does not, and is untouched;
 *   - anything it cannot classify with confidence is left ALONE. A false
 *     positive would refuse legitimate work; a false negative merely leaves
 *     the pre-existing behaviour in place. The default is therefore
 *     "not behavioural", and the limitation is PRESERVED rather than pretended
 *     away: this is not a semantic theorem prover, and it never decides whether
 *     an account is TRUE.
 *
 * The classifier never reads artifact contents and never invents authority.
 *
 * THE TOKEN LIST IS DELIBERATELY NARROW
 * ------------------------------------
 * Only words that name a SYSTEM-LEVEL ACT OF THE DELIVERED WORK appear here.
 * Words that also occur in ordinary artifact-property claims are ABSENT, and
 * their absence is load-bearing:
 *
 *   - "run" / "running" is ABSENT: "the obligation was settled by this run" is
 *     a claim about a PROCESS ARTIFACT (the run's report), and the run's report
 *     file IS the evidence for it. (The incumbent mode-matrix witness settles
 *     exactly such an obligation against `settled-report.txt`, and it must keep
 *     working.)
 *   - "work" / "live" / "active" / "operate" are ABSENT: they occur in claims
 *     about a document's or a report's content.
 *   - "execut(ed|es|ing)" alone is ABSENT for the same reason; the
 *     behaviourally decisive form is "executing the required behaviour", which
 *     the EXERCIS/INVOKE/REACH/RENDER forms already cover.
 *
 * A word that is genuinely ambiguous between the two kinds of claim is left
 * out, so the classifier errs toward CONSERVING the incumbent behaviour: a
 * false positive would refuse legitimate work, while a false negative merely
 * leaves the pre-existing behaviour in place.
 */
const BEHAVIOURAL_SUBJECT_PATTERN =
	/\b(wired|wiring|connect(?:ed|ion|ing)?|integrat(?:ed|ion|ing|e)|render(?:ed|ing|s)?|invok(?:ed|es|ing)|reach(?:ed|es|ing)|produc(?:ed|es|ing)|exercis(?:ed|es|ing)|end[- ]to[- ]end|deploy(?:ed|ment)?|hook(?:ed|ing)?|attach(?:ed|ment)?|regist(?:ered|ration))\b/i

/**
 * True when a PROSE condition states a behavioural requirement about the
 * delivered work, rather than a property of an artifact's content.
 *
 * The condition text is the operator's OWN acceptance requirement, so this reads
 * the requirement the operator wrote. An absent or empty condition is never
 * behavioural: with no declared requirement there is nothing to weaken.
 */
export function isBehaviouralCondition(condition: string | null): boolean {
	if (condition === null) return false
	const trimmed = condition.trim()
	if (trimmed.length === 0) return false
	return BEHAVIOURAL_SUBJECT_PATTERN.test(trimmed)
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
 *   2. reserved syntax that FAILS the grammar is `malformed_machine_condition`,
 *      answered `unavailable` — it is never reinterpreted as a semantic claim
 *      (ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 W2);
 *   3. any other authorized condition is a SEMANTIC claim, answered
 *      `unavailable` — never `verified`;
 *   4. an item with NO authorized condition is also `unavailable`. Evidence
 *      references are an observation of what the item mentions, NOT a completion
 *      condition, so attaching an unrelated existing artifact can never turn an
 *      undeclared condition into a passing verification (V1).
 */
export function contractForItem(item: {
	readonly itemId: string
	readonly verificationCondition: string | null
}): TWLVerificationContract {
	const classification = classifyVerificationCondition(item.verificationCondition)
	switch (classification.kind) {
		case "machine_checkable":
			return classification.contract
		case "malformed_machine_condition":
			return { kind: "malformed_machine_condition", condition: classification.condition }
		case "semantic_claim":
			return { kind: "semantic_claim", claim: classification.condition }
		case "absent":
			return { kind: "semantic_claim", claim: `no authorized completion condition for ${item.itemId}` }
	}
}

/**
 * Parse the small, closed grammar of machine-checkable authorized conditions.
 *
 * Anything that does not match is NOT machine-checkable — there is deliberately
 * no heuristic interpretation of prose.
 */
export function parseMachineCheckableCondition(condition: string): TWLVerificationContract | null {
	const trimmed = condition.trim()
	// ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W2.2). The grammar is ATOMIC:
	// one machine predicate per condition. A compound-shaped condition
	// (`exists:A|exists:B`, `exists:A&exists:B`, `exists:exists:A`) is NOT a
	// literal path — the former permissive parser read it as one, which let an
	// unsupported form obtain host verification through a literal composite
	// artifact. Such a condition is not machine-checkable at all.
	if (isCompoundMachineCondition(trimmed)) return null
	const exists = /^exists:\s*(.+)$/i.exec(trimmed)
	if (exists) {
		const candidatePath = exists[1].trim()
		// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01 (W3).
		// A condition must name an ARTIFACT. The `(.+)` group is satisfied by a
		// whitespace-only remainder, and trimming that remainder produced the
		// EMPTY path — a name that is not a name. `candidateNames("")` resolves
		// the empty name against every authorized root (`path.resolve(root, "")`
		// IS the root), so an empty path was even ADMISSIBLE as a "future
		// artifact" pointing at the observation ROOT DIRECTORY, while
		// `resolveArtifactPath("")` refuses it — an obligation that can never be
		// observed and can never be discharged. Non-empty normalized paths are
		// therefore required; the refusal is a grammar failure, so the
		// classifier reports malformed reserved syntax rather than prose.
		if (candidatePath.length === 0) return null
		return { kind: "artifact_exists", path: candidatePath }
	}
	const structure = /^structure:\s*(.+?)\s*:\s*(.+)$/is.exec(trimmed)
	if (structure) {
		const candidatePath = structure[1].trim()
		const markers = structure[2]
			.split("|")
			.map((marker) => marker.trim())
			.filter((marker) => marker.length > 0)
		// Non-empty markers are the EXISTING semantics (unchanged here); a
		// non-empty normalized path is the same requirement stated above.
		if (candidatePath.length === 0 || markers.length === 0) {
			return null
		}
		return { kind: "artifact_structure", path: candidatePath, requiredMarkers: markers }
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
				return verdict("unverified", observationRefusal(`artifact missing: ${contract.path}`, contract.path, deps))
			}
			return verdict("verified", `artifact present: ${contract.path}`)
		}
		case "artifact_structure": {
			const text = deps.readText(contract.path)
			if (text === null) {
				return verdict("unverified", observationRefusal(`artifact unreadable: ${contract.path}`, contract.path, deps))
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
		case "malformed_machine_condition": {
			// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W2).
			//
			// Reserved syntax that does not satisfy the grammar states MACHINE
			// intent. The host can establish NOTHING about it — not presence, not
			// structure — so the honest answer is `unavailable`. It is deliberately
			// not `unverified` (which would imply "the artifact is missing") and
			// never `verified`.
			return verdict(
				"unavailable",
				`malformed machine-verification condition: ${JSON.stringify(contract.condition)} does not satisfy the accepted grammar, so no host observation can decide it`,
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

/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W4) — ACTIONABLE VERDICT CAUSE.
 *
 * The frozen live session received `artifact unreadable: /tmp/roundc/phase0.txt`
 * while the artifact was present and readable BY THE OPERATOR. That message made
 * a false implication (the file is broken) and hid the real fact (the host has no
 * authority to observe that location). A refusal must name the boundary that
 * actually decided it.
 *
 * The classification only ever resolves names INSIDE the authority in force
 * (`candidateNames` filters by containment first), so this never stats or reads
 * an unauthorized path to sharpen the message: an out-of-authority name is
 * refused from its shape and its canonical ancestor alone.
 */
function observationRefusal(defaultCause: string, artifactPath: string, deps: TWLHostVerificationDeps): string {
	const admission = classifyArtifactAdmissibility(artifactPath, deps)
	if (admission.kind === "admissible") return defaultCause
	switch (admission.cause) {
		case "observation_authority_unavailable":
			return `no host observation authority is configured, so ${artifactPath} cannot be observed by any condition`
		case "artifact_ambiguous":
			return `artifact ambiguous: ${artifactPath} identifies ${admission.paths?.join(", ") ?? "more than one artifact"}`
		default:
			return `artifact outside host observation authority: ${artifactPath} is not inside any authorized observation root`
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
 *   2. reserved machine syntax that FAILS the grammar is ALSO `host_verification`.
 *      The model declared machine intent, so the obligation stays a
 *      host-verification obligation — it is never made attestable
 *      (ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 W2). Such a proposal is
 *      refused at admission before it can commit, so this branch is what conserves
 *      an obligation already committed in that shape;
 *   3. a semantic claim (genuine prose with no reserved prefix, or no condition at
 *      all) is attestation-ELIGIBLE, but only the host policy can grant that
 *      eligibility: under `host_verification_only` it stays strict;
 *   4. under an authorizing policy, an explicit request for host verification is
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
