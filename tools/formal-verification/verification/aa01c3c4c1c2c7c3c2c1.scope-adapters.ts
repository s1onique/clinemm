/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C1 — PROMOTED SIX-SCOPE SEMANTIC
 * ADAPTERS.
 *
 * One mandatory adapter per registered SP scope id (AA01_SCOPE_REGISTRY). Each
 * adapter validates the ACTUAL raw semantic receipt + raw artifact bytes of an
 * invocation-bound scope record against independently registered expectations
 * (scope id, parent row, exact artifact role roster, exact committed source
 * roster). A green case-report alone is NEVER acceptance.
 *
 * This module is the ONE authority the canonical gate executes
 * (`validateAa01ScopeAdapter`); the producer reuses the same validators so a
 * producer PASS string can never stand in for re-derivation of the bytes.
 *
 * NOT a generic receipt framework: every expected fact (subject/run from the
 * invocation, source digests from the actual committed working-tree bytes at the
 * qualification subject, artifact role roster from this registry) is
 * independent of the receipt being validated.
 */
import { createHash } from "node:crypto"
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs"
import { dirname, join, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, "../../..")

const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")

export interface Aa01ScopeInvocation {
	readonly head: string
	readonly tree: string
	readonly runId: string
}

export interface Aa01ScopeOutcome {
	readonly ok: boolean
	readonly tokens: readonly string[]
}

export interface Aa01ScopeAdapter {
	readonly id: string
	readonly parentRow: string
	/** Evidence-dir file name of the semantic receipt for this scope. */
	readonly semanticReceipt: string
	/** Exact roles the semantic receipt must bind by byte digest. */
	readonly artifactRoles: readonly string[]
	/** Exact committed source roster bound at the qualification subject. */
	readonly sourceRoster: readonly string[]
	/** Re-derive every semantic acceptance fact from the ACTUAL bytes. */
	validate(evidenceDir: string, inv: Aa01ScopeInvocation): Aa01ScopeOutcome
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

/** Contained, regular, non-symlink evidence-dir file bytes. */
export function aa01ScopeAssetBytes(evidenceDir: string, name: string): { bytes: Buffer } | { token: string } {
	if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) || name.includes("..")) return { token: `UNSAFE_ASSET_NAME:${name}` }
	const p = join(evidenceDir, name)
	if (!existsSync(p)) return { token: `MISSING_ARTIFACT:${name}` }
	const stat = lstatSync(p)
	if (!stat.isFile()) return { token: `ARTIFACT_NOT_REGULAR:${name}` }
	try {
		const real = realpathSync(p)
		if (!real.startsWith(`${realpathSync(evidenceDir)}${sep}`)) return { token: `ARTIFACT_ESCAPES_EVIDENCE:${name}` }
	} catch {
		return { token: `ARTIFACT_UNREADABLE:${name}` }
	}
	return { bytes: readFileSync(p) }
}

function readJsonAsset(evidenceDir: string, name: string): { value: Record<string, unknown> } | { token: string } {
	const got = aa01ScopeAssetBytes(evidenceDir, name)
	if (!("bytes" in got)) return got
	try {
		const parsed = JSON.parse(got.bytes.toString("utf8")) as unknown
		if (!isRecord(parsed)) return { token: `ARTIFACT_NOT_OBJECT:${name}` }
		return { value: parsed as Record<string, unknown> }
	} catch {
		return { token: `ARTIFACT_UNREADABLE:${name}` }
	}
}

/** The actual committed working-tree digest of a registered source roster path. */
function committedSourceDigest(rel: string): string {
	const p = join(ROOT, rel)
	if (!existsSync(p)) return ""
	return sha256(readFileSync(p))
}

/** Extract the declared artifact role refs from a semantic receipt. */
function artifactRefs(receipt: Record<string, unknown>): Array<{ role: string; file: string; sha256: string }> {
	const artifacts = receipt.artifacts
	const refs: Array<{ role: string; file: string; sha256: string }> = []
	if (Array.isArray(artifacts)) {
		for (const a of artifacts as unknown[]) {
			if (isRecord(a)) {
				refs.push({ role: String(a.role ?? ""), file: String(a.file ?? ""), sha256: String(a.sha256 ?? "") })
			}
		}
	} else if (isRecord(artifacts)) {
		for (const [role, a] of Object.entries(artifacts)) {
			if (isRecord(a)) refs.push({ role, file: String(a.file ?? ""), sha256: String(a.sha256 ?? "") })
		}
	}
	return refs
}

/** Shared envelope + artifact-digest + source-roster binding. */
function validateEnvelope(
	adapter: Aa01ScopeAdapter,
	evidenceDir: string,
	inv: Aa01ScopeInvocation,
	receipt: Record<string, unknown>,
	tokens: string[],
): void {
	if (receipt.scope_id !== adapter.id) tokens.push(`WRONG_SCOPE_ID:${String(receipt.scope_id)}`)
	if (receipt.parent_row !== adapter.parentRow) tokens.push(`WRONG_PARENT_ROW:${String(receipt.parent_row)}`)
	const subject = receipt.subject
	if (!isRecord(subject)) tokens.push("RECEIPT_SUBJECT_MISSING")
	else {
		if (subject.head !== inv.head) tokens.push("RECEIPT_SUBJECT_HEAD_MISMATCH")
		if (subject.tree !== inv.tree) tokens.push("RECEIPT_SUBJECT_TREE_MISMATCH")
	}
	if (receipt.run_id !== inv.runId) tokens.push(`RECEIPT_RUN_ID_MISMATCH:${String(receipt.run_id)}`)

	const refs = artifactRefs(receipt)
	if (refs.length === 0) tokens.push("ARTIFACT_ROSTER_MISSING")
	for (const role of adapter.artifactRoles) {
		const hits = refs.filter((r) => r.role === role)
		if (hits.length === 0) tokens.push(`ARTIFACT_ROLE_MISSING:${role}`)
		if (hits.length > 1) tokens.push(`ARTIFACT_ROLE_DUPLICATE:${role}`)
	}
	for (const r of refs) {
		if (!adapter.artifactRoles.includes(r.role)) tokens.push(`ARTIFACT_ROLE_UNEXPECTED:${r.role}`)
		const got = aa01ScopeAssetBytes(evidenceDir, r.file)
		if (!("bytes" in got)) {
			tokens.push(`ARTIFACT_BYTES:${r.role}:${got.token}`)
			continue
		}
		if (sha256(got.bytes) !== r.sha256) tokens.push(`ARTIFACT_DIGEST_MISMATCH:${r.role}`)
	}

	const sources = receipt.sources
	if (!Array.isArray(sources)) {
		tokens.push("SOURCE_ROSTER_MISSING")
		return
	}
	const byPath = new Map<string, string>()
	for (const s of sources as unknown[]) {
		if (!isRecord(s)) continue
		const p = String(s.path ?? "")
		if (byPath.has(p)) tokens.push(`SOURCE_ROSTER_DUPLICATE:${p}`)
		byPath.set(p, String(s.sha256 ?? ""))
	}
	if (byPath.size !== adapter.sourceRoster.length) tokens.push("SOURCE_ROSTER_COUNT_MISMATCH")
	for (const rel of adapter.sourceRoster) {
		const declared = byPath.get(rel)
		if (declared === undefined) {
			tokens.push(`SOURCE_MISSING:${rel}`)
			continue
		}
		const actual = committedSourceDigest(rel)
		if (actual === "") tokens.push(`SOURCE_NOT_COMMITTED:${rel}`)
		else if (actual !== declared) tokens.push(`SOURCE_HASH_MISMATCH:${rel}`)
	}
	for (const p of byPath.keys()) {
		if (!adapter.sourceRoster.includes(p)) tokens.push(`SOURCE_ROSTER_UNEXPECTED:${p}`)
	}
}

/** Artifact-bound JSON content for a declared role. */
function artifactJson(
	evidenceDir: string,
	receipt: Record<string, unknown>,
	role: string,
): { value: Record<string, unknown> } | { token: string } {
	const hit = artifactRefs(receipt).find((r) => r.role === role)
	if (hit === undefined) return { token: `ARTIFACT_ROLE_MISSING:${role}` }
	return readJsonAsset(evidenceDir, hit.file)
}

/** Artifact-bound text content for a declared role. */
function artifactText(
	evidenceDir: string,
	receipt: Record<string, unknown>,
	role: string,
): { text: string } | { token: string } {
	const hit = artifactRefs(receipt).find((r) => r.role === role)
	if (hit === undefined) return { token: `ARTIFACT_ROLE_MISSING:${role}` }
	const got = aa01ScopeAssetBytes(evidenceDir, hit.file)
	if (!("bytes" in got)) return got
	if (sha256(got.bytes) !== hit.sha256) return { token: `ARTIFACT_DIGEST_MISMATCH:${role}` }
	return { text: got.bytes.toString("utf8") }
}

/** Re-extract the create-only rule block from ACTUAL raw seatbelt profile bytes. */
export function aa01ExtractCreateOnlyRule(profileText: string): string | undefined {
	const lines = profileText.split("\n")
	const start = lines.findIndex((l) => l.includes("(allow file-write-create"))
	if (start === -1) return undefined
	const block: string[] = [lines[start]!]
	for (let i = start + 1; i < lines.length; i++) {
		block.push(lines[i]!)
		if (lines[i]!.trim() === ")") break
	}
	return block.join("\n")
}

const absPath = (v: unknown): string => (typeof v === "string" && v.startsWith("/") ? v : "")

// ---------------------------------------------------------------------------
// SP-MKT-ROOT-DOWNSTREAM — real downstream validator + profile generator.
// ---------------------------------------------------------------------------
const MKT_SOURCE_ROSTER: readonly string[] = [
	"apps/vscode/vitest.config.ts",
	"apps/vscode/src/sdk/SdkController.ts",
	"apps/vscode/src/sdk/command-job-manager.ts",
	"apps/vscode/src/sdk/sandbox-policy.ts",
	"apps/vscode/src/sdk/vscode-run-commands-tool.ts",
	"apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts",
	"sdk/packages/core/src/runtime/sandbox/canonical-paths.ts",
	"sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts",
	"sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile.ts",
]

const mktAdapter: Aa01ScopeAdapter = {
	id: "SP-MKT-ROOT-DOWNSTREAM",
	parentRow: "C-MKTEMP-EVIDENCE-SCOPE",
	semanticReceipt: "scope-sp-mkt-root-downstream-receipt.json",
	artifactRoles: ["d1-evidence", "d1-profile", "d2-evidence", "d2-profile", "d3-evidence", "d4-evidence"],
	sourceRoster: MKT_SOURCE_ROSTER,
	validate(evidenceDir, inv) {
		const tokens: string[] = []
		const r = readJsonAsset(evidenceDir, mktAdapter.semanticReceipt)
		if ("token" in r) return { ok: false, tokens: [r.token] }
		const receipt = r.value
		validateEnvelope(mktAdapter, evidenceDir, inv, receipt, tokens)
		if (tokens.length > 0) return { ok: false, tokens }

		const d1 = artifactJson(evidenceDir, receipt, "d1-evidence")
		const d2 = artifactJson(evidenceDir, receipt, "d2-evidence")
		const d3 = artifactJson(evidenceDir, receipt, "d3-evidence")
		const d4 = artifactJson(evidenceDir, receipt, "d4-evidence")
		const d1Profile = artifactText(evidenceDir, receipt, "d1-profile")
		const d2Profile = artifactText(evidenceDir, receipt, "d2-profile")
		for (const [label, x] of [
			["d1-evidence", d1],
			["d2-evidence", d2],
			["d3-evidence", d3],
			["d4-evidence", d4],
			["d1-profile", d1Profile],
			["d2-profile", d2Profile],
		] as const) {
			if ("token" in x) tokens.push(`${label}:${x.token}`)
		}
		if (tokens.length > 0) return { ok: false, tokens }
		const v1 = (d1 as { value: Record<string, unknown> }).value
		const v2 = (d2 as { value: Record<string, unknown> }).value
		const v3 = (d3 as { value: Record<string, unknown> }).value
		const v4 = (d4 as { value: Record<string, unknown> }).value
		const p1 = (d1Profile as { text: string }).text
		const p2 = (d2Profile as { text: string }).text

		// ---- D1 canonical positive: raw profile bytes re-derive the rule ----
		const d1Canonical = absPath(v1.capabilityRoot)
		if (v1.classification !== "CANONICAL_POSITIVE") tokens.push("D1_CLASSIFICATION_MISMATCH")
		if (v1.supervisorCount !== 1) tokens.push("D1_SUPERVISOR_COUNT_MISMATCH")
		if (v1.sandboxExecSpawnCount !== 0) tokens.push("D1_NATIVE_SPAWN_OBSERVED")
		if (d1Canonical === "") tokens.push("D1_CAPABILITY_ROOT_NOT_ABSOLUTE")
		if (v1.profileSha256 !== sha256(p1)) tokens.push("D1_RAW_PROFILE_DIGEST_MISMATCH")
		const rule1 = aa01ExtractCreateOnlyRule(p1)
		if (rule1 === undefined) tokens.push("D1_RAW_PROFILE_RULE_ABSENT")
		if (rule1 !== undefined && v1.profileRule !== rule1) tokens.push("D1_SIDECAR_RULE_NOT_RAW_RULE")
		if (rule1 !== undefined && d1Canonical !== "" && !rule1.includes(`(subpath "${d1Canonical}")`)) {
			tokens.push("D1_CANONICAL_ROOT_NOT_BOUND_IN_RAW_PROFILE")
		}

		// ---- D2 raw host fallback alias -> canonicalized at backend ---------
		if (v2.classification !== "CANONICALIZED_AT_BACKEND") tokens.push("D2_CLASSIFICATION_MISMATCH")
		const d2Raw = absPath(v2.rawHostGetconfRoot)
		const d2Canonical = absPath(v2.independentExpectedCanonical)
		if (d2Raw === "") tokens.push("D2_RAW_ALIAS_NOT_ABSOLUTE")
		if (d2Canonical === "") tokens.push("D2_CANONICAL_NOT_ABSOLUTE")
		if (d2Raw !== "" && d2Raw === d2Canonical) tokens.push("D2_RAW_EQUALS_CANONICAL_NOT_DISTINGUISHED")
		if (v2.collectorRealpathOutcome !== "override-throw") tokens.push("D2_COLLECTOR_FAILURE_NOT_OBSERVED")
		if (v2.sandboxExecSpawnCount !== 0) tokens.push("D2_NATIVE_SPAWN_OBSERVED")
		if (v2.profileSha256 !== sha256(p2)) tokens.push("D2_RAW_PROFILE_DIGEST_MISMATCH")
		const rule2 = aa01ExtractCreateOnlyRule(p2)
		if (rule2 === undefined) tokens.push("D2_RAW_PROFILE_RULE_ABSENT")
		if (rule2 !== undefined && v2.profileRule !== rule2) tokens.push("D2_SIDECAR_RULE_NOT_RAW_RULE")
		if (rule2 !== undefined && d2Canonical !== "" && !rule2.includes(`(subpath "${d2Canonical}")`)) {
			tokens.push("D2_PROFILE_NOT_BOUND_TO_CANONICAL")
		}
		if (rule2 !== undefined && d2Raw !== "" && rule2.includes(`(subpath "${d2Raw}")`)) {
			tokens.push("D2_PROFILE_BOUND_TO_RAW_ALIAS")
		}

		// ---- D3 unresolvable raw root -> refused at backend ------------------
		if (v3.classification !== "REFUSED_AT_BACKEND") tokens.push("D3_CLASSIFICATION_MISMATCH")
		if (v3.supervisorCount !== 0) tokens.push("D3_SUPERVISOR_ON_REFUSAL")
		if (v3.sandboxExecSpawnCount !== 0) tokens.push("D3_NATIVE_SPAWN_ON_REFUSAL")
		if (!JSON.stringify(v3.refusalJobResult ?? []).includes("canonicalization-failed")) {
			tokens.push("D3_REFUSAL_NOT_CANONICALIZATION")
		}
		if (absPath(v3.rawHostGetconfRoot) !== absPath(v3.capabilityRoot)) tokens.push("D3_CAPABILITY_ROOT_MISMATCH")

		// ---- D4 isolation + forged metadata refusal -------------------------
		if (v4.neighborCreateOnlyRule !== null) tokens.push("D4_NEIGHBOR_HAS_CREATE_ONLY_RULE")
		if (v4.laterCreateOnlyRule !== null) tokens.push("D4_LATER_HAS_CREATE_ONLY_RULE")
		if (v4.forgedDecisions !== 0) tokens.push("D4_FORGED_DECISIONS_NONZERO")
		if (v4.sandboxExecSpawnCount !== 0) tokens.push("D4_NATIVE_SPAWN_OBSERVED")
		const caps = Array.isArray(v4.contextCaps) ? (v4.contextCaps as unknown[]) : []
		if (!isRecord(caps[0]) || caps[0]!.kind !== "filesystem-create-only") tokens.push("D4_REVIEWED_CAPABILITY_MISSING")
		if (caps[1] !== null) tokens.push("D4_NEIGHBOR_CAPABILITY_PRESENT")

		return { ok: tokens.length === 0, tokens }
	},
}

/** Registered adapter map, keyed by the frozen scope id. */
export const AA01_SCOPE_ADAPTERS: ReadonlyMap<string, Aa01ScopeAdapter> = new Map(
	[mktAdapter].map((a) => [a.id, a] as const),
)

/**
 * The ONE gate entry point: execute the registered adapter for `scopeId` on the
 * ACTUAL evidence-dir bytes under the invocation identity. Typed outcome, never
 * a producer PASS string.
 */
export function validateAa01ScopeAdapter(
	scopeId: string,
	evidenceDir: string,
	inv: Aa01ScopeInvocation,
): Aa01ScopeOutcome {
	const adapter = AA01_SCOPE_ADAPTERS.get(scopeId)
	if (adapter === undefined) return { ok: false, tokens: [`NO_REGISTERED_ADAPTER:${scopeId}`] }
	return adapter.validate(evidenceDir, inv)
}

/** The digest of a scope's semantic receipt asset (for the SCOPE record line). */
export function aa01ScopeSemanticReceiptDigest(
	scopeId: string,
	evidenceDir: string,
): { file: string; sha256: string } | { token: string } {
	const adapter = AA01_SCOPE_ADAPTERS.get(scopeId)
	if (adapter === undefined) return { token: `NO_REGISTERED_ADAPTER:${scopeId}` }
	const got = aa01ScopeAssetBytes(evidenceDir, adapter.semanticReceipt)
	if (!("bytes" in got)) return got
	return { file: adapter.semanticReceipt, sha256: sha256(got.bytes) }
}

/** Committed working-tree source roster digests for a scope receipt. */
export function aa01ScopeSourceRoster(scopeId: string): { path: string; sha256: string }[] {
	const adapter = AA01_SCOPE_ADAPTERS.get(scopeId)
	if (adapter === undefined) return []
	return adapter.sourceRoster.map((path) => ({ path, sha256: committedSourceDigest(path) }))
}

/** Evidence-dir artifact descriptor for one role, digest re-derived from bytes. */
export function aa01ScopeArtifactDescriptor(
	evidenceDir: string,
	role: string,
	file: string,
): { role: string; file: string; sha256: string } | { token: string } {
	const got = aa01ScopeAssetBytes(evidenceDir, file)
	if (!("bytes" in got)) return got
	return { role, file, sha256: sha256(got.bytes) }
}



