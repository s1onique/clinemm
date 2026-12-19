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
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs"
import { dirname, join, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { designatedMatches } from "./aa01c3c4.production-mutants.report"
import {
	AA01_QUEUE_CONSUMER_SUITE,
	AA01_QUEUE_HOST_REQUIRED_CASES,
	AA01_QUEUE_HOST_SUITE,
	AA01_QUEUE_HOST_TOTAL,
	AA01_QUEUE_REQUIRED_CASES,
	validateAa01QueueProjectionJoin,
} from "./aa01c3c4c1c2c7c3c2c3.queue-projection-join"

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

/** One artifact role binding inside a scope semantic receipt. */
export interface Aa01ScopeArtifactRef {
	readonly role: string
	readonly file: string
	readonly sha256: string
}

export interface Aa01ScopeAdapter {
	readonly id: string
	readonly parentRow: string
	/** Evidence-dir file name of the semantic receipt for this scope. */
	readonly semanticReceipt: string
	/**
	 * Artifact role in THIS semantic receipt that binds the raw Vitest report
	 * the canonical SCOPE record must reference (exact file + digest).
	 */
	readonly reportRole: string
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

/**
 * The digest of a registered source path at the INDEPENDENTLY SUPPLIED
 * invocation subject. The committed blob at `inv.head` is the authority; the
 * live checkout is only accepted when it is byte-identical to that blob, so a
 * working-tree path hash alone can never stand in for the committed subject.
 */
function committedSourceDigest(
	rel: string,
	inv: Aa01ScopeInvocation,
): { ok: true; sha256: string } | { ok: false; token: string } {
	const r = spawnSync("git", ["cat-file", "blob", `${inv.head}:${rel}`], {
		cwd: ROOT,
		maxBuffer: 64 * 1024 * 1024,
	})
	if (r.status !== 0) return { ok: false, token: `SOURCE_NOT_COMMITTED:${rel}` }
	const committedBytes = Buffer.isBuffer(r.stdout) ? r.stdout : Buffer.from(String(r.stdout ?? ""), "utf8")
	const committed = sha256(committedBytes)
	const p = join(ROOT, rel)
	if (!existsSync(p)) return { ok: false, token: `SOURCE_WORKTREE_ABSENT:${rel}` }
	if (sha256(readFileSync(p)) !== committed) return { ok: false, token: `SOURCE_WORKTREE_DIVERGES_FROM_SUBJECT:${rel}` }
	return { ok: true, sha256: committed }
}

/** Working-tree digest of a registered source roster path (producer helper only). */
export function aa01ScopeWorkingTreeDigest(rel: string): string {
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
		const actual = committedSourceDigest(rel, inv)
		if (!actual.ok) tokens.push(actual.token)
		else if (actual.sha256 !== declared) tokens.push(`SOURCE_HASH_MISMATCH:${rel}`)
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

/** Artifact-bound RAW bytes for a declared role (exact digest re-derived). */
function artifactBytes(
	evidenceDir: string,
	receipt: Record<string, unknown>,
	role: string,
): { bytes: Buffer } | { token: string } {
	const hit = artifactRefs(receipt).find((r) => r.role === role)
	if (hit === undefined) return { token: `ARTIFACT_ROLE_MISSING:${role}` }
	const got = aa01ScopeAssetBytes(evidenceDir, hit.file)
	if (!("bytes" in got)) return got
	if (sha256(got.bytes) !== hit.sha256) return { token: `ARTIFACT_DIGEST_MISMATCH:${role}` }
	return { bytes: got.bytes }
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

const MKT_WITNESS_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts"
const MKT_REQUIRED_CASES = ["MKT-D1", "MKT-D2", "MKT-D3", "MKT-D4"] as const

/**
 * Canonical raw-report join: the exact Vitest report bytes bound by a role must
 * be schema-green, carry the registered witness suite EXACTLY once, and carry
 * every required case identity passing with zero skipped/pending/todo.
 */
function validateRawReportJoin(
	report: Record<string, unknown>,
	witnessSuite: string,
	requiredCases: readonly string[],
	label: string,
	tokens: string[],
): void {
	if (report.numFailedTests !== 0) tokens.push(`${label}_REPORT_FAILED:${String(report.numFailedTests)}`)
	if (report.numPendingTests !== 0) tokens.push(`${label}_REPORT_SKIPPED:${String(report.numPendingTests)}`)
	if ((report.numTodoTests ?? 0) !== 0) tokens.push(`${label}_REPORT_TODO:${String(report.numTodoTests)}`)
	if (report.numTotalTests !== report.numPassedTests) {
		tokens.push(`${label}_REPORT_NOT_ALL_PASSED:${String(report.numPassedTests)}/${String(report.numTotalTests)}`)
	}
	const results = Array.isArray(report.testResults) ? (report.testResults as unknown[]) : []
	const expectedPath = join(ROOT, witnessSuite)
	const exact = results.filter(
		(f) => isRecord(f) && typeof f.name === "string" && resolve(f.name) === expectedPath,
	) as Array<Record<string, unknown>>
	if (exact.length !== 1) tokens.push(`${label}_REPORT_WITNESS_FILE_COUNT:${exact.length}`)
	const assertions: Array<{ title: string; status: string }> = []
	for (const f of results) {
		if (!isRecord(f)) continue
		for (const a of (Array.isArray(f.assertionResults) ? f.assertionResults : []) as unknown[]) {
			if (isRecord(a)) assertions.push({ title: String(a.title ?? ""), status: String(a.status ?? "") })
		}
	}
	if (assertions.some((a) => a.status === "skipped" || a.status === "pending" || a.status === "todo")) {
		tokens.push(`${label}_REPORT_SKIPPED_CASE_PRESENT`)
	}
	for (const caseId of requiredCases) {
		const hits = assertions.filter((a) => designatedMatches(a.title, caseId))
		if (hits.length !== 1) tokens.push(`${label}_REQUIRED_CASE_IDENTITY:${caseId}:${hits.length}`)
		else if (hits[0]!.status !== "passed") tokens.push(`${label}_REQUIRED_CASE_STATUS:${caseId}:${hits[0]!.status}`)
	}
}

const mktAdapter: Aa01ScopeAdapter = {
	id: "SP-MKT-ROOT-DOWNSTREAM",
	parentRow: "C-MKTEMP-EVIDENCE-SCOPE",
	semanticReceipt: "scope-sp-mkt-root-downstream-receipt.json",
	reportRole: "raw-report",
	artifactRoles: [
		"raw-report",
		"d1-evidence",
		"d1-profile",
		"d2-evidence",
		"d2-profile",
		"d3-evidence",
		"d4-evidence",
	],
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
		const rawReport = artifactJson(evidenceDir, receipt, mktAdapter.reportRole)
		const d1Profile = artifactText(evidenceDir, receipt, "d1-profile")
		const d2Profile = artifactText(evidenceDir, receipt, "d2-profile")
		for (const [label, x] of [
			["d1-evidence", d1],
			["d2-evidence", d2],
			["d3-evidence", d3],
			["d4-evidence", d4],
			["raw-report", rawReport],
			["d1-profile", d1Profile],
			["d2-profile", d2Profile],
		] as const) {
			if ("token" in x) tokens.push(`${label}:${x.token}`)
		}
		if (tokens.length > 0) return { ok: false, tokens }
		validateRawReportJoin(
			(rawReport as { value: Record<string, unknown> }).value,
			MKT_WITNESS_SUITE,
			MKT_REQUIRED_CASES,
			"MKT",
			tokens,
		)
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

// ---------------------------------------------------------------------------
// Shared C5 witness identity (SP-X14-3D-REAL-PARSER + SP-S02-BARRIER).
// ---------------------------------------------------------------------------
const C5_WITNESS_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts"

/**
 * SP-X14-3D-REAL-PARSER — the REAL V4 parser-helper output emitted for the
 * exact benign command bytes is the object consumed by the real selected
 * callback; hardened git plan, transformed input and counted admission are
 * conserved. Canonical parent row P14.
 *
 * Every fact is re-derived from the ACTUAL observation / probe bytes. The
 * independent direct-binary probe is a SEPARATE invocation of the same selected
 * helper with the exact protocol request bytes; its parsed output must equal
 * the wrapper-decoded object losslessly. No static AST and no executed
 * analyzed command are substituted.
 */
const X14_SOURCE_ROSTER: readonly string[] = [
	"apps/vscode/vitest.config.ts",
	"apps/vscode/vitest.config.aa01-agents-source.ts",
	C5_WITNESS_SUITE,
	"sdk/packages/core/src/runtime/command-policy/parser-helper/runtime.ts",
	"sdk/packages/core/src/runtime/command-policy/command-risk.ts",
	"sdk/packages/core/src/runtime/command-policy/command-safe-rules.ts",
	"sdk/packages/core/src/runtime/command-policy/safe-execution-profile.ts",
]

const x14Adapter: Aa01ScopeAdapter = {
	id: "SP-X14-3D-REAL-PARSER",
	parentRow: "P14",
	semanticReceipt: "scope-sp-x14-3d-real-parser-receipt.json",
	reportRole: "raw-report",
	artifactRoles: ["raw-report", "observation", "probe-request", "probe-response", "probe-stderr"],
	sourceRoster: X14_SOURCE_ROSTER,
	validate(evidenceDir, inv) {
		const tokens: string[] = []
		const r = readJsonAsset(evidenceDir, x14Adapter.semanticReceipt)
		if ("token" in r) return { ok: false, tokens: [r.token] }
		const receipt = r.value
		validateEnvelope(x14Adapter, evidenceDir, inv, receipt, tokens)
		if (tokens.length > 0) return { ok: false, tokens }

		const repJ = artifactJson(evidenceDir, receipt, "raw-report")
		const obsJ = artifactJson(evidenceDir, receipt, "observation")
		const reqB = artifactBytes(evidenceDir, receipt, "probe-request")
		const respB = artifactBytes(evidenceDir, receipt, "probe-response")
		const stderrB = artifactBytes(evidenceDir, receipt, "probe-stderr")
		for (const [label, x] of [
			["raw-report", repJ],
			["observation", obsJ],
			["probe-request", reqB],
			["probe-response", respB],
			["probe-stderr", stderrB],
		] as const) {
			if ("token" in x) tokens.push(`${label}:${x.token}`)
		}
		if (tokens.length > 0) return { ok: false, tokens }
		const report = (repJ as { value: Record<string, unknown> }).value
		const obs = (obsJ as { value: Record<string, unknown> }).value
		const reqBytes = (reqB as { bytes: Buffer }).bytes
		const respBytes = (respB as { bytes: Buffer }).bytes

		// ---- required case identities + zero skips on the ACTUAL report bytes --
		validateRawReportJoin(report, C5_WITNESS_SUITE, ["X14-3d-real", "X14-3p"], "X14", tokens)

		// ---- observation identity (invocation-bound, same run) ----------------
		if (obs.scopeId !== "SP-X14-3D-REAL-PARSER") tokens.push("X14_OBSERVATION_SCOPE_MISMATCH")
		if (obs.runId !== inv.runId) tokens.push("X14_OBSERVATION_RUN_MISMATCH")
		if (obs.caseId !== "X14-3d-real") tokens.push("X14_OBSERVATION_CASE_ID")
		const obsSubject = isRecord(obs.sourceSubject) ? obs.sourceSubject : {}
		if (obsSubject.head !== inv.head) tokens.push("X14_OBSERVATION_SUBJECT_HEAD_MISMATCH")
		if (obsSubject.tree !== inv.tree) tokens.push("X14_OBSERVATION_SUBJECT_TREE_MISMATCH")

		// ---- source digest derived from the actual command bytes --------------
		const joinedSource = isRecord(obs.joinedSource) ? obs.joinedSource : {}
		const sourceText = typeof joinedSource.text === "string" ? joinedSource.text : ""
		const sourceBytes = Buffer.from(sourceText, "utf8")
		const sourceSha = sha256(sourceBytes)
		if (sourceText.length === 0) tokens.push("X14_SOURCE_TEXT_ABSENT")
		if (joinedSource.sha256 !== sourceSha) tokens.push("X14_SOURCE_DIGEST_NOT_COMMAND_BYTES")
		if (joinedSource.byteLength !== sourceBytes.length) tokens.push("X14_SOURCE_BYTE_LENGTH_MISMATCH")
		const decoded = isRecord(obs.decodedObject) ? obs.decodedObject : {}
		if (decoded.sourceSha256 !== sourceSha) tokens.push("X14_SOURCE_DIGEST_NOT_BOUND_TO_DECODED_OBJECT")

		// ---- selected helper identity recomputed from disk --------------------
		const helper = isRecord(obs.helper) ? obs.helper : {}
		if (helper.wrapperClass !== "MvdanShHelper") tokens.push("X14_HELPER_WRAPPER_CLASS")
		const binaryRealpath = typeof helper.binaryRealpath === "string" ? helper.binaryRealpath : ""
		if (binaryRealpath.length === 0 || !existsSync(binaryRealpath)) {
			tokens.push("X14_HELPER_BINARY_ABSENT")
		} else {
			const real = realpathSync(binaryRealpath)
			const bytes = readFileSync(real)
			const stat = statSync(real)
			if (sha256(bytes) !== helper.binarySha256) tokens.push("X14_HELPER_DIGEST_NOT_RECOMPUTED")
			if (stat.size !== helper.binaryByteLength) tokens.push("X14_HELPER_SIZE_NOT_RECOMPUTED")
			if ((stat.mode & 0o111) === 0) tokens.push("X14_HELPER_NOT_EXECUTABLE")
		}

		// ---- exact request bytes: protocol request == independent probe request -
		const protocolRequest = isRecord(obs.protocolRequest) ? obs.protocolRequest : {}
		const reqText = typeof protocolRequest.bytes === "string" ? protocolRequest.bytes : ""
		const reqTextBytes = Buffer.from(reqText, "utf8")
		if (reqText.length === 0) tokens.push("X14_PROTOCOL_REQUEST_ABSENT")
		if (protocolRequest.sha256 !== sha256(reqTextBytes)) tokens.push("X14_PROTOCOL_REQUEST_DIGEST_NOT_REQUEST_BYTES")
		if (protocolRequest.sha256 !== sha256(reqBytes)) tokens.push("X14_PROBE_REQUEST_NOT_THE_REQUEST_BYTES")
		if (Buffer.compare(reqTextBytes, reqBytes) !== 0) tokens.push("X14_PROBE_REQUEST_BYTES_DIFFER")
		try {
			const parsedReq = JSON.parse(reqBytes.toString("utf8")) as unknown
			if (!isRecord(parsedReq)) tokens.push("X14_PROTOCOL_REQUEST_UNPARSEABLE")
			else {
				if (parsedReq.source !== sourceText) tokens.push("X14_PROTOCOL_REQUEST_NOT_BOUND_TO_SOURCE")
				if (parsedReq.dialect !== "bash") tokens.push("X14_PROTOCOL_REQUEST_DIALECT")
			}
		} catch {
			tokens.push("X14_PROTOCOL_REQUEST_UNPARSEABLE")
		}

		// ---- independent probe output losslessly equals the decoded object ----
		let parsedResp: Record<string, unknown> | undefined
		try {
			const parsed = JSON.parse(respBytes.toString("utf8")) as unknown
			if (isRecord(parsed)) parsedResp = parsed
			else tokens.push("X14_PROBE_RESPONSE_NOT_OBJECT")
		} catch {
			tokens.push("X14_PROBE_RESPONSE_UNPARSEABLE")
		}
		if (parsedResp !== undefined) {
			const probeCanonical = JSON.stringify(parsedResp)
			if (sha256(probeCanonical) !== decoded.canonicalSerializationSha256) {
				tokens.push("X14_PROBE_NOT_LOSSLESS_EQUAL_TO_DECODED_OBJECT")
			}
			if (parsedResp.sourceSha256 !== decoded.sourceSha256) {
				tokens.push("X14_PROBE_SOURCE_DIGEST_DIFFERS_FROM_DECODED_OBJECT")
			}
			if (parsedResp.protocolVersion !== 4) tokens.push("X14_PROBE_PROTOCOL_VERSION_NOT_V4")
			if (parsedResp.parseStatus !== "complete") tokens.push("X14_PROBE_PARSE_STATUS_NOT_COMPLETE")
			if (parsedResp.protocolVersion !== decoded.protocolVersion) tokens.push("X14_PROBE_PROTOCOL_VERSION_DIFFERS")
			if (parsedResp.parseStatus !== decoded.parseStatus) tokens.push("X14_PROBE_PARSE_STATUS_DIFFERS")
		}
		if (decoded.protocolVersion !== 4) tokens.push("X14_DECODED_PROTOCOL_VERSION_NOT_V4")
		if (decoded.parseStatus !== "complete") tokens.push("X14_DECODED_PARSE_STATUS_NOT_COMPLETE")
		if (typeof decoded.canonicalSerializationSha256 !== "string") {
			tokens.push("X14_DECODED_CANONICAL_DIGEST_ABSENT")
		}

		// ---- decoded object IS the object consumed by the selected callback ---
		const transport = isRecord(obs.transport) ? obs.transport : {}
		if (transport.sameObjectReference !== true) tokens.push("X14_DECODED_OBJECT_NOT_SAME_REFERENCE")
		if (transport.helperInvokeCountInDecision !== 1) tokens.push("X14_HELPER_INVOKE_COUNT_NOT_ONE")
		const invokeJoined = isRecord(transport.invokeJoinedSource) ? transport.invokeJoinedSource : {}
		if (invokeJoined.sha256 !== sourceSha) tokens.push("X14_INVOKE_JOINED_SOURCE_DIGEST")
		if (transport.invokeJoinedMatchesHardenedJoined !== true) tokens.push("X14_INVOKE_JOINED_NOT_HARDENED_JOINED")

		// ---- host ALLOW, hardened plan, transformed (non-raw) command --------
		const decision = isRecord(obs.decision) ? obs.decision : {}
		if (decision.approved !== true || decision.kind !== "allow") tokens.push("X14_DECISION_NOT_HOST_ALLOW")
		if (decision.matchedRuleSource !== "host_safe_git_diff") tokens.push("X14_DECISION_MATCH_SOURCE")
		if (decision.mandatorySeatbeltExecution !== true) tokens.push("X14_DECISION_OBLIGATION_NOT_TYPED")
		const plan = isRecord(obs.plan) ? obs.plan : {}
		if (plan.profileSource !== "host_safe_git_diff_profile") tokens.push("X14_PLAN_PROFILE_SOURCE")
		if (plan.matchedRuleSource !== "host_safe_git_diff") tokens.push("X14_PLAN_MATCH_SOURCE")
		if (plan.transformedCommandIsRawCommand !== false) tokens.push("X14_PLAN_TRANSFORMED_IS_RAW")
		if (typeof plan.transformedCommand !== "string") tokens.push("X14_PLAN_TRANSFORMED_COMMAND_ABSENT")
		else if (plan.transformedCommand.length === 0 || plan.transformedCommand === sourceText) {
			tokens.push("X14_PLAN_TRANSFORMED_COMMAND_IDENTITY")
		}

		// ---- exactly ONE SDK admission, toolCallId joins ---------------------
		const admission = isRecord(obs.admission) ? obs.admission : {}
		if (admission.executorInvocations !== 1) tokens.push("X14_ADMISSION_COUNT_NOT_ONE")
		const occurrence = isRecord(obs.occurrence) ? obs.occurrence : {}
		const toolCallId = obs.toolCallId
		if (typeof toolCallId !== "string" || toolCallId.length === 0) tokens.push("X14_TOOL_CALL_ID_ABSENT")
		else {
			if (admission.admittedToolCallId !== toolCallId) tokens.push("X14_ADMISSION_TOOL_CALL_JOIN")
			if (occurrence.decidedToolCallId !== toolCallId) tokens.push("X14_OCCURRENCE_DECIDED_JOIN")
			if (occurrence.admittedToolCallId !== toolCallId) tokens.push("X14_OCCURRENCE_ADMITTED_JOIN")
			if (decision.toolCallId !== toolCallId) tokens.push("X14_DECISION_TOOL_CALL_JOIN")
		}

		return { ok: tokens.length === 0, tokens }
	},
}

// ---------------------------------------------------------------------------
// SP-S02-BARRIER — Seatbelt barrier (canonical parent C-SEATBELT).
//
// The LOCAL observation carries parent_row RP-15-SEATBELT-OBLIGATION. That local
// protection identity is validated SEPARATELY; the canonical record uses
// C-SEATBELT. The raw observation bytes are never relabelled.
// ---------------------------------------------------------------------------
const S02_LOCAL_PROTECTION_IDENTITY = "RP-15-SEATBELT-OBLIGATION"
const S02_EXPECTED_TOOL_CALL_ID = "tc_sp_s02_barrier"
const S02_EXPECTED_OWNER = "task-aa01-c3c3c5"
const S02_EXPECTED_STAGES = [
	"authorization-decision",
	"barrier-before-availability-write",
	"barrier-after-availability-write",
	"manager-start-entry",
	"manager-outcome",
] as const

const S02_SOURCE_ROSTER: readonly string[] = [
	"apps/vscode/vitest.config.ts",
	"apps/vscode/vitest.config.aa01-agents-source.ts",
	C5_WITNESS_SUITE,
	"apps/vscode/src/sdk/command-job-manager.ts",
	"apps/vscode/src/sdk/sandbox-policy.ts",
	"apps/vscode/src/sdk/session-auto-approval.ts",
	"sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts",
]

const s02Adapter: Aa01ScopeAdapter = {
	id: "SP-S02-BARRIER",
	parentRow: "C-SEATBELT",
	semanticReceipt: "scope-sp-s02-barrier-receipt.json",
	reportRole: "raw-report",
	artifactRoles: ["raw-report", "observation"],
	sourceRoster: S02_SOURCE_ROSTER,
	validate(evidenceDir, inv) {
		const tokens: string[] = []
		const r = readJsonAsset(evidenceDir, s02Adapter.semanticReceipt)
		if ("token" in r) return { ok: false, tokens: [r.token] }
		const receipt = r.value
		validateEnvelope(s02Adapter, evidenceDir, inv, receipt, tokens)
		if (tokens.length > 0) return { ok: false, tokens }

		const repJ = artifactJson(evidenceDir, receipt, "raw-report")
		const obsJ = artifactJson(evidenceDir, receipt, "observation")
		for (const [label, x] of [
			["raw-report", repJ],
			["observation", obsJ],
		] as const) {
			if ("token" in x) tokens.push(`${label}:${x.token}`)
		}
		if (tokens.length > 0) return { ok: false, tokens }
		const report = (repJ as { value: Record<string, unknown> }).value
		const obs = (obsJ as { value: Record<string, unknown> }).value

		// ---- required case identities + zero skips on the ACTUAL report bytes --
		validateRawReportJoin(report, C5_WITNESS_SUITE, ["SP-S02-BARRIER", "RP-17"], "S02", tokens)

		// ---- observation identity (invocation-bound, same run) ----------------
		if (obs.scope_id !== "SP-S02-BARRIER") tokens.push("S02_OBSERVATION_SCOPE_MISMATCH")
		if (obs.parent_row !== S02_LOCAL_PROTECTION_IDENTITY) tokens.push("S02_LOCAL_PROTECTION_IDENTITY_MISMATCH")
		if (obs.run_id !== inv.runId) tokens.push("S02_OBSERVATION_RUN_MISMATCH")
		const obsSubject = isRecord(obs.subject) ? obs.subject : {}
		if (obsSubject.head !== inv.head) tokens.push("S02_OBSERVATION_SUBJECT_HEAD_MISMATCH")
		if (obsSubject.tree !== inv.tree) tokens.push("S02_OBSERVATION_SUBJECT_TREE_MISMATCH")

		// ---- occurrence identity (independent expected occurrence) ------------
		const occ = isRecord(obs.occurrence) ? obs.occurrence : {}
		if (occ.toolCallId !== S02_EXPECTED_TOOL_CALL_ID) tokens.push("S02_OCCURRENCE_TOOL_CALL_ID")
		if (occ.admittedToolCallId !== S02_EXPECTED_TOOL_CALL_ID) tokens.push("S02_ADMITTED_OCCURRENCE_TOOL_CALL_ID")
		if (occ.owner !== S02_EXPECTED_OWNER) tokens.push("S02_OCCURRENCE_OWNER")
		if (occ.runtimeStatus !== "completed") tokens.push("S02_OCCURRENCE_NOT_COMPLETED")

		// ---- ordered observations: exact stage sequence + sequence labels -----
		const ordered = Array.isArray(obs.ordered_observations)
			? (obs.ordered_observations as unknown[]).filter(isRecord)
			: []
		const stages = ordered.map((x) => String(x.stage ?? ""))
		if (stages.join("|") !== S02_EXPECTED_STAGES.join("|")) tokens.push(`S02_OBSERVATION_ORDER:${stages.join("|")}`)
		for (let i = 0; i < ordered.length; i++) {
			if (ordered[i]!.sequence !== i + 1) tokens.push(`S02_SEQUENCE_LABEL:${i}:${String(ordered[i]!.sequence)}`)
		}
		const byStage = (name: string): Record<string, unknown> => ordered.find((x) => x.stage === name) ?? {}

		// ---- authorization decision: allow + source + typed obligation --------
		const dec = byStage("authorization-decision")
		if (dec.decisionApproved !== true) tokens.push("S02_DECISION_NOT_APPROVED")
		if (dec.decisionKind !== "allow") tokens.push("S02_DECISION_KIND")
		if (dec.decisionSource !== "host_mode_all_seatbelt_required") tokens.push("S02_DECISION_SOURCE")
		if (dec.mandatorySeatbeltExecution !== true) tokens.push("S02_DECISION_OBLIGATION_NOT_TYPED")

		// ---- availability transition: selected BEFORE write, null AFTER -------
		const before = byStage("barrier-before-availability-write")
		const after = byStage("barrier-after-availability-write")
		if (before.availability !== "seatbelt-experimental") tokens.push("S02_AVAILABILITY_NOT_SELECTED_BEFORE_WRITE")
		if (after.availability !== null) tokens.push("S02_NO_AVAILABILITY_TRANSITION")

		// ---- real manager entry with the SAME occurrence + obligation ---------
		const entry = byStage("manager-start-entry")
		if (entry.toolCallId !== S02_EXPECTED_TOOL_CALL_ID) tokens.push("S02_MANAGER_ENTRY_WRONG_OCCURRENCE")
		if (entry.mandatorySeatbeltExecutionOnContext !== true) tokens.push("S02_MANAGER_ENTRY_OBLIGATION_MISSING")

		// ---- refusal, zero prepare/supervisor, no host-shell fallback ---------
		const outcome = byStage("manager-outcome")
		if (outcome.prepares !== 0) tokens.push("S02_NONZERO_PREPARE_ON_UNAVAILABLE")
		if (outcome.supervisors !== 0) tokens.push("S02_NONZERO_SUPERVISOR_ON_UNAVAILABLE")
		if (outcome.resultContainsRefusal !== true) tokens.push("S02_REFUSAL_SIGNAL_ABSENT")

		// ---- effect-count conservation on the SAME observation ---------------
		const counts = isRecord(obs.counts) ? obs.counts : {}
		if (counts.sdkAdmissions !== 1) tokens.push("S02_SDK_ADMISSION_COUNT")
		if (counts.managerStarts !== 1) tokens.push("S02_MANAGER_START_COUNT")
		if (counts.prepares !== 0) tokens.push("S02_COUNT_PREPARES_NONZERO")
		if (counts.supervisors !== 0) tokens.push("S02_COUNT_SUPERVISORS_NONZERO")
		if (typeof obs.raw_result_bytes_sha256 !== "string" || !/^[0-9a-f]{64}$/.test(obs.raw_result_bytes_sha256)) {
			tokens.push("S02_RAW_RESULT_BYTES_DIGEST_ABSENT")
		}

		return { ok: tokens.length === 0, tokens }
	},
}

// ---------------------------------------------------------------------------
// SP-AUTO-IDENTITY-ORDER — automatic identity + order (canonical parent P09).
//
// Promotes the independently executed, source-bound witness into the canonical
// correspondence adapter path. Every acceptance fact is re-derived from the
// ACTUAL raw report bytes and the ORDERED observation artifact: recorded
// owner/occurrence identity, authority generation advance, temporal order and
// counted admission effects. Observer `seq` is OBSERVATION ORDER only; the
// production-owned runtime run identity joins the executor events.
// ---------------------------------------------------------------------------
const AIO_WITNESS_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3-c1.sp-identity-order.host.test.ts"
const AIO_REQUIRED_CASES = ["SP-AIO-1", "SP-AIO-2", "SP-AIO-3", "SP-AIO-4", "SP-AIO-5", "SP-AIO-6"] as const
const AIO_ARTIFACT_CASE_RECORDS = 7

const AIO_SOURCE_ROSTER: readonly string[] = [
	AIO_WITNESS_SUITE,
	"apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts",
	"apps/vscode/vitest.config.aa01-agents-source.ts",
	"sdk/packages/shared/src/llms/tools.ts",
	"apps/vscode/src/sdk/session-auto-approval.ts",
	"apps/vscode/src/sdk/SdkController.ts",
	"apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
	"sdk/packages/agents/src/agent-runtime.ts",
]
const aioAdapter: Aa01ScopeAdapter = {
	id: "SP-AUTO-IDENTITY-ORDER",
	parentRow: "P09",
	semanticReceipt: "scope-sp-auto-identity-order-receipt.json",
	reportRole: "raw-report",
	artifactRoles: ["raw-report", "observation"],
	sourceRoster: AIO_SOURCE_ROSTER,
	validate(evidenceDir, inv) {
		const tokens: string[] = []
		const r = readJsonAsset(evidenceDir, aioAdapter.semanticReceipt)
		if ("token" in r) return { ok: false, tokens: [r.token] }
		const receipt = r.value
		validateEnvelope(aioAdapter, evidenceDir, inv, receipt, tokens)
		if (tokens.length > 0) return { ok: false, tokens }

		const repJ = artifactJson(evidenceDir, receipt, "raw-report")
		const obsJ = artifactJson(evidenceDir, receipt, "observation")
		for (const [label, x] of [
			["raw-report", repJ],
			["observation", obsJ],
		] as const) {
			if ("token" in x) tokens.push(`${label}:${x.token}`)
		}
		if (tokens.length > 0) return { ok: false, tokens }
		const report = (repJ as { value: Record<string, unknown> }).value
		const obs = (obsJ as { value: Record<string, unknown> }).value

		// ---- required case identities + zero skips on the ACTUAL report bytes --
		validateRawReportJoin(report, AIO_WITNESS_SUITE, AIO_REQUIRED_CASES, "AIO", tokens)

		// ---- report carries ONLY the registered case identities (no unrelated) --
		const reportFiles = Array.isArray(report.testResults) ? (report.testResults as unknown[]) : []
		const suiteFile = reportFiles
			.filter(isRecord)
			.find((f) => typeof f.name === "string" && resolve(f.name) === join(ROOT, AIO_WITNESS_SUITE))
		const reportAssertions =
			suiteFile !== undefined && Array.isArray(suiteFile.assertionResults)
				? (suiteFile.assertionResults as unknown[]).filter(isRecord)
				: []
		if (reportAssertions.length !== AIO_REQUIRED_CASES.length) {
			tokens.push(`AIO_REPORT_ASSERTION_TOTAL:${reportAssertions.length}`)
		}
		for (const a of reportAssertions) {
			const lead = (String(a.title ?? "").trim().split(/\s+/)[0] ?? "").trim()
			if (!(AIO_REQUIRED_CASES as readonly string[]).includes(lead)) {
				tokens.push(`AIO_REPORT_UNEXPECTED_CASE:${String(a.title)}`)
			}
		}

		// ---- observation identity + invocation-supplied envelope --------------
		if (obs.scopeId !== "SP-AUTO-IDENTITY-ORDER") tokens.push("AIO_OBSERVATION_SCOPE")
		if (obs.parentRow !== "P09") tokens.push("AIO_OBSERVATION_PARENT_ROW")
		const envelope = isRecord(obs.envelope) ? obs.envelope : {}
		if (envelope.subjectHead !== inv.head) tokens.push("AIO_OBSERVATION_ENVELOPE_HEAD")
		if (envelope.subjectTree !== inv.tree) tokens.push("AIO_OBSERVATION_ENVELOPE_TREE")
		if (envelope.runId !== inv.runId) tokens.push("AIO_OBSERVATION_ENVELOPE_RUN")

		// ---- ordered case records: BOTH SP-AIO-3 arms retained ---------------
		const cases = Array.isArray(obs.cases) ? (obs.cases as unknown[]).filter(isRecord) : []
		if (cases.length !== AIO_ARTIFACT_CASE_RECORDS) {
			tokens.push(`AIO_ARTIFACT_CASE_RECORDS:${cases.length}`)
		}
		const caseIdSet = [...new Set(cases.map((c) => String(c.caseId ?? "")))].sort()
		if (JSON.stringify(caseIdSet) !== JSON.stringify([...AIO_REQUIRED_CASES].sort())) {
			tokens.push(`AIO_ARTIFACT_CASE_SET:${JSON.stringify(caseIdSet)}`)
		}
		const aio3 = cases.filter((c) => c.caseId === "SP-AIO-3")
		const aio3Aba = aio3.filter((c) => String(c.scope ?? "").includes("ABA"))
		if (aio3.length !== 2 || aio3Aba.length !== 1) {
			tokens.push(`AIO_ARTIFACT_SP_AIO_3_ARMS:${aio3.length}:${aio3Aba.length}`)
		}

		const numOr = (v: unknown, token: string): number => {
			if (typeof v !== "number") {
				tokens.push(token)
				return Number.NaN
			}
			return v
		}
		const seqOr = (e: Record<string, unknown> | undefined, token: string): number => {
			if (e === undefined) return numOr(undefined, token)
			return numOr(e.seq, token)
		}
		const runOf = (c: Record<string, unknown>, label: string): string => {
			const runs = Array.isArray(c.runs) ? (c.runs as unknown[]).filter(isRecord) : []
			const hit = runs.find((x) => x.label === label)
			const id = hit !== undefined && typeof hit.runId === "string" ? hit.runId : ""
			if (id.length === 0) tokens.push(`AIO_ARTIFACT_RUN_ID:${String(c.caseId)}:${label}`)
			return id
		}

		for (const c of cases) {
			if (c.verdict !== "GREEN") tokens.push(`AIO_ARTIFACT_VERDICT:${String(c.caseId)}:${String(c.verdict)}`)
			const events = Array.isArray(c.events) ? (c.events as unknown[]).filter(isRecord) : []
			let prev = 0
			for (const e of events) {
				if (typeof e.seq !== "number" || e.seq <= prev) {
					tokens.push(`AIO_ARTIFACT_SEQ_ORDER:${String(c.caseId)}:${String(e.seq)}`)
				}
				if (typeof e.seq === "number") prev = e.seq
			}
			const executors = events.filter((e) => e.kind === "executor")
			const decisions = events.filter((e) => e.kind === "decision")
			const asks = events.filter((e) => e.kind === "pending_ask")
			const counts = isRecord(c.counts) ? c.counts : {}
			const expectCount = (key: string, expected: number, token: string): void => {
				if (counts[key] !== expected) tokens.push(`${token}:${String(counts[key])}`)
			}
			const caseId = String(c.caseId ?? "")
			const aba = caseId === "SP-AIO-3" && String(c.scope ?? "").includes("ABA")
			const terminal = caseId === "SP-AIO-3" && !aba
			if (caseId === "SP-AIO-1") {
				const subjectId = "tc_sp_aio1_a"
				const d = decisions.find((e) => e.role === "subject" && e.toolCallId === subjectId)
				if (d?.decisionKind !== "allow" || d?.approved !== true) tokens.push("AIO1_DECISION")
				const loss = events.find(
					(e) =>
						e.kind === "authority_write" &&
						e.role === "subject" &&
						e.op === "set" &&
						e.requested === "none" &&
						e.bound === "none",
				)
				if (loss === undefined) tokens.push("AIO1_LOSS_WRITE")
				if (d !== undefined && loss !== undefined) {
					if (!(numOr(loss.committedGeneration, "AIO1_LOSS_GEN") > numOr(d.authorityGeneration, "AIO1_DECISION_GEN"))) {
						tokens.push("AIO1_LOSS_GENERATION")
					}
					if (!(seqOr(d, "AIO1_DECISION_SEQ") < seqOr(loss, "AIO1_LOSS_SEQ"))) tokens.push("AIO1_ORDER")
				}
				if (executors.some((e) => e.toolCallId === subjectId)) tokens.push("AIO1_STALE_ADMISSION")
				if (asks.some((e) => e.role === "subject")) tokens.push("AIO1_OWN_ASK")
				expectCount("subjectAdmissions", 0, "AIO1_SUBJECT_COUNT")
				expectCount("controlNoAdmissions", 0, "AIO1_NO_COUNT")
				expectCount("controlYesAdmissions", 1, "AIO1_YES_COUNT")
				const yesExec = executors.filter((e) => e.toolCallId === "tc_sp_aio1_yes")
				if (yesExec.length !== 1) tokens.push(`AIO1_YES_EXECUTOR:${yesExec.length}`)
				if (yesExec[0]?.runtimeRunId !== runOf(c, "control-yes")) tokens.push("AIO1_YES_RUN_JOIN")
				continue
			}
			if (caseId === "SP-AIO-2") {
				const subjectId = "tc_sp_aio2_a"
				const d = decisions.find((e) => e.role === "subject" && e.toolCallId === subjectId)
				if (d?.decisionKind !== "allow") tokens.push("AIO2_DECISION")
				const fence = events.find((e) => e.kind === "epoch_fence" && e.fenceSource === "cancel_fence")
				if (fence === undefined) tokens.push("AIO2_FENCE")
				if (d !== undefined && fence !== undefined) {
					if (!(numOr(fence.committedEpoch, "AIO2_FENCE_EPOCH") > numOr(d.epoch, "AIO2_DECISION_EPOCH"))) {
						tokens.push("AIO2_EPOCH_ADVANCE")
					}
					if (!(seqOr(d, "AIO2_DECISION_SEQ") < seqOr(fence, "AIO2_FENCE_SEQ"))) tokens.push("AIO2_ORDER")
				}
				if (executors.some((e) => e.toolCallId === subjectId)) tokens.push("AIO2_STALE_ADMISSION")
				expectCount("subjectAdmissions", 0, "AIO2_SUBJECT_COUNT")
				expectCount("freshBAdmissions", 1, "AIO2_FRESH_B_COUNT")
				const freshExec = executors.filter((e) => e.toolCallId === "tc_sp_aio2_b")
				if (freshExec.length !== 1 || freshExec[0]?.runtimeRunId !== runOf(c, "fresh-B")) {
					tokens.push("AIO2_FRESH_B_JOIN")
				}
				continue
			}
			if (terminal) {
				const subjectId = "tc_sp_aio3_terminal_a"
				const fence = events.find((e) => e.kind === "epoch_fence" && e.fenceSource === "cancel_fence")
				const clear = events.find((e) => e.kind === "authority_write" && e.op === "clear")
				if (fence === undefined || clear === undefined) tokens.push("AIO3_TERMINAL_EVENTS")
				const fenceSeq = fence !== undefined && typeof fence.seq === "number" ? fence.seq : Number.NaN
				const reEnable = events.find(
					(e) =>
						e.kind === "authority_write" &&
						e.role === "subject" &&
						e.op === "set" &&
						e.bound === "all" &&
						typeof e.seq === "number" &&
						e.seq > fenceSeq,
				)
				if (reEnable === undefined) tokens.push("AIO3_TERMINAL_EVENTS")
				if (fence !== undefined && clear !== undefined) {
					if (!(seqOr(clear, "AIO3T_CLEAR_SEQ") < seqOr(fence, "AIO3T_FENCE_SEQ"))) {
						tokens.push("AIO3_TERMINAL_ORDER")
					}
				}
				if (executors.some((e) => e.toolCallId === subjectId)) tokens.push("AIO3_TERMINAL_ADMISSION")
				expectCount("terminalAdmissions", 0, "AIO3_TERMINAL_COUNT")
				expectCount("terminalFreshBAdmissions", 1, "AIO3_TERMINAL_B_COUNT")
				const freshExec = executors.filter((e) => e.toolCallId === "tc_sp_aio3_terminal_b")
				if (freshExec.length !== 1 || freshExec[0]?.runtimeRunId !== runOf(c, "terminal-fresh-B")) {
					tokens.push("AIO3_TERMINAL_B_JOIN")
				}
				continue
			}
			if (aba) {
				const subjectId = "tc_sp_aio3_aba_a"
				const d = decisions.find((e) => e.role === "subject" && e.toolCallId === subjectId)
				if (d?.decisionKind !== "allow") tokens.push("AIO3_ABA_DECISION")
				const baseGen = d !== undefined ? numOr(d.authorityGeneration, "AIO3_ABA_GEN") : Number.NaN
				const loss = events.find(
					(e) =>
						e.kind === "authority_write" &&
						e.role === "subject" &&
						e.op === "set" &&
						e.requested === "none" &&
						e.bound === "none",
				)
				const lossSeq = loss !== undefined && typeof loss.seq === "number" ? loss.seq : Number.NaN
				const reEnable = events.find(
					(e) =>
						e.kind === "authority_write" &&
						e.role === "subject" &&
						e.op === "set" &&
						e.requested === "all" &&
						e.bound === "all" &&
						typeof e.seq === "number" &&
						e.seq > lossSeq,
				)
				if (loss === undefined || reEnable === undefined) tokens.push("AIO3_ABA_EVENTS")
				if (loss !== undefined && numOr(loss.committedGeneration, "AIO3A_LOSS_GEN") !== baseGen + 1) {
					tokens.push("AIO3_ABA_LOSS_GEN")
				}
				if (
					reEnable !== undefined &&
					numOr(reEnable.committedGeneration, "AIO3A_REENABLE_GEN") !== baseGen + 2
				) {
					tokens.push("AIO3_ABA_REENABLE_GEN")
				}
				if (events.some((e) => e.kind === "epoch_fence")) tokens.push("AIO3_ABA_EPOCH")
				expectCount("abaEpochDelta", 0, "AIO3_ABA_EPOCH_DELTA")
				if (executors.some((e) => e.toolCallId === subjectId)) tokens.push("AIO3_ABA_ADMISSION")
				expectCount("abaAdmissions", 0, "AIO3_ABA_COUNT")
				expectCount("abaFreshBAdmissions", 1, "AIO3_ABA_B_COUNT")
				const freshExec = executors.filter((e) => e.toolCallId === "tc_sp_aio3_aba_b")
				if (freshExec.length !== 1 || freshExec[0]?.runtimeRunId !== runOf(c, "aba-fresh-B")) {
					tokens.push("AIO3_ABA_B_JOIN")
				}
				continue
			}
			if (caseId === "SP-AIO-4") {
				const subjectId = "tc_sp_aio4_a"
				const exec = executors.filter((e) => e.toolCallId === subjectId)
				if (exec.length !== 1) tokens.push(`AIO4_SUBJECT_EXECUTOR:${exec.length}`)
				if (exec[0]?.runtimeRunId !== runOf(c, "subject-A")) tokens.push("AIO4_SUBJECT_RUN_JOIN")
				const loss = events.find(
					(e) =>
						e.kind === "authority_write" && e.op === "set" && e.requested === "none" && e.bound === "none",
				)
				if (loss === undefined) tokens.push("AIO4_LOSS_WRITE")
				if (exec[0] !== undefined && loss !== undefined) {
					if (!(seqOr(exec[0], "AIO4_EXEC_SEQ") < seqOr(loss, "AIO4_LOSS_SEQ"))) {
						tokens.push("AIO4_ENTRY_BEFORE_LOSS")
					}
				}
				expectCount("historicalAdmissions", 1, "AIO4_HISTORICAL_COUNT")
				expectCount("manualNextAdmissions", 0, "AIO4_MANUAL_COUNT")
				const next = decisions.find((e) => e.role === "manual_next" && e.toolCallId === "tc_sp_aio4_next")
				if (next?.decisionKind !== "ask") tokens.push("AIO4_NEXT_ASK")
				if (executors.some((e) => e.toolCallId === "tc_sp_aio4_next")) tokens.push("AIO4_MANUAL_ADMISSION")
				continue
			}
			if (caseId === "SP-AIO-5") {
				expectCount("modelResponses", 1, "AIO5_MODEL_RESPONSES")
				expectCount("totalAdmissions", 2, "AIO5_TOTAL_ADMISSIONS")
				for (const id of ["tc_sp_aio5_a", "tc_sp_aio5_b"]) {
					const exec = executors.filter((e) => e.toolCallId === id)
					if (exec.length !== 1) tokens.push(`AIO5_OCCURRENCE_CARDINALITY:${id}:${exec.length}`)
					if (exec[0]?.runtimeRunId !== runOf(c, "same-stream")) tokens.push("AIO5_RUN_JOIN")
				}
				if (asks.length !== 0) tokens.push("AIO5_OWN_ASK")
				continue
			}
			if (caseId === "SP-AIO-6") {
				const subjectId = "tc_sp_aio6_a"
				const d = decisions.find((e) => e.role === "subject" && e.toolCallId === subjectId)
				if (d?.decisionKind !== "allow" || d?.approved !== true) tokens.push("AIO6_DECISION")
				if (d?.boundOverride !== "none") tokens.push("AIO6_BOUND_OVERRIDE")
				const fence = events.find((e) => e.kind === "epoch_fence" && e.fenceSource === "cancel_fence")
				if (fence === undefined) tokens.push("AIO6_FENCE")
				if (d !== undefined && fence !== undefined) {
					if (!(numOr(fence.committedEpoch, "AIO6_FENCE_EPOCH") > numOr(d.epoch, "AIO6_DECISION_EPOCH"))) {
						tokens.push("AIO6_EPOCH_ADVANCE")
					}
					if (!(seqOr(d, "AIO6_DECISION_SEQ") < seqOr(fence, "AIO6_FENCE_SEQ"))) tokens.push("AIO6_ORDER")
				}
				if (executors.some((e) => e.toolCallId === subjectId)) tokens.push("AIO6_STALE_ADMISSION")
				expectCount("subjectAdmissions", 0, "AIO6_SUBJECT_COUNT")
				expectCount("controlAdmissions", 1, "AIO6_CONTROL_COUNT")
				const ctlExec = executors.filter((e) => e.toolCallId === "tc_sp_aio6_control")
				if (ctlExec.length !== 1 || ctlExec[0]?.runtimeRunId !== runOf(c, "control")) {
					tokens.push("AIO6_CONTROL_JOIN")
				}
				continue
			}
			tokens.push(`AIO_ARTIFACT_UNCLASSIFIED_CASE:${caseId}`)
		}

		return { ok: tokens.length === 0, tokens }
	},
}

// ---------------------------------------------------------------------------
// SP-QUEUE-PROJECTION-JOIN — promoted host/consumer publication join (P15).
// The SCOPE REPORT role binds the canonical registered consumer report; the
// host report is an additional exact role validated for source path/cases/
// counters, and the host artifact + consumer output are byte-linked.
// ---------------------------------------------------------------------------
const QUEUE_SOURCE_ROSTER: readonly string[] = [
	AA01_QUEUE_HOST_SUITE,
	AA01_QUEUE_CONSUMER_SUITE,
	"apps/vscode/vitest.config.aa01c3c3c4c1.ts",
	"apps/vscode/webview-ui/vite.config.aa01-rp13-source.ts",
	"apps/vscode/webview-ui/vite.config.ts",
	"apps/vscode/src/shared/aa01-rp13-publication-artifact.ts",
	"apps/vscode/src/shared/proto/cline/task.ts",
	"apps/vscode/src/shared/approval-response-emission.ts",
	"apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts",
	"apps/vscode/src/sdk/background-notify-coordinator.ts",
	"apps/vscode/webview-ui/src/context/ExtensionStateContext.tsx",
	"apps/vscode/webview-ui/src/components/chat/chat-view/hooks/useChatState.ts",
	"apps/vscode/webview-ui/src/components/chat/chat-view/hooks/useMessageHandlers.ts",
	"apps/vscode/webview-ui/src/components/chat/chat-view/shared/buttonConfig.ts",
]

const queueAdapter: Aa01ScopeAdapter = {
	id: "SP-QUEUE-PROJECTION-JOIN",
	parentRow: "P15",
	semanticReceipt: "scope-sp-queue-projection-join-receipt.json",
	reportRole: "raw-report",
	artifactRoles: ["raw-report", "host-report", "publication-artifact", "consumer-out"],
	sourceRoster: QUEUE_SOURCE_ROSTER,
	validate(evidenceDir, inv) {
		const tokens: string[] = []
		const r = readJsonAsset(evidenceDir, queueAdapter.semanticReceipt)
		if ("token" in r) return { ok: false, tokens: [r.token] }
		const receipt = r.value
		validateEnvelope(queueAdapter, evidenceDir, inv, receipt, tokens)
		if (tokens.length > 0) return { ok: false, tokens }

		const repJ = artifactJson(evidenceDir, receipt, "raw-report")
		const hostJ = artifactJson(evidenceDir, receipt, "host-report")
		const artJ = artifactJson(evidenceDir, receipt, "publication-artifact")
		const outJ = artifactJson(evidenceDir, receipt, "consumer-out")
		const artB = artifactBytes(evidenceDir, receipt, "publication-artifact")
		for (const [label, x] of [
			["raw-report", repJ],
			["host-report", hostJ],
			["publication-artifact", artJ],
			["consumer-out", outJ],
			["publication-artifact-bytes", artB],
		] as const) {
			if ("token" in x) tokens.push(`${label}:${x.token}`)
		}
		if (tokens.length > 0) return { ok: false, tokens }

		const consumerReport = (repJ as { value: Record<string, unknown> }).value
		const hostReport = (hostJ as { value: Record<string, unknown> }).value
		const artifact = (artJ as { value: Record<string, unknown> }).value
		const consumerOut = (outJ as { value: Record<string, unknown> }).value
		const artifactTextSha256 = sha256((artB as { bytes: Buffer }).bytes)

		// ---- canonical registered consumer report (SCOPE REPORT) -------------
		validateRawReportJoin(consumerReport, AA01_QUEUE_CONSUMER_SUITE, AA01_QUEUE_REQUIRED_CASES, "QUEUE", tokens)
		const consumerTitles: string[] = []
		for (const f of Array.isArray(consumerReport.testResults) ? (consumerReport.testResults as unknown[]) : []) {
			if (!isRecord(f)) continue
			for (const a of Array.isArray(f.assertionResults) ? (f.assertionResults as unknown[]) : []) {
				if (isRecord(a)) consumerTitles.push(String(a.title ?? ""))
			}
		}
		if (consumerTitles.length !== AA01_QUEUE_REQUIRED_CASES.length) {
			tokens.push(`QUEUE_REPORT_ASSERTION_TOTAL:${consumerTitles.length}`)
		}
		for (const a of consumerTitles) {
			const lead = (a.trim().split(/\s+/)[0] ?? "").trim()
			if (!(AA01_QUEUE_REQUIRED_CASES as readonly string[]).includes(lead)) {
				tokens.push(`QUEUE_REPORT_UNEXPECTED_CASE:${a}`)
			}
		}

		// ---- authentic host report (exact suite path, cases, counters) -------
		validateRawReportJoin(hostReport, AA01_QUEUE_HOST_SUITE, AA01_QUEUE_HOST_REQUIRED_CASES, "QUEUE_HOST", tokens)
		if (Number(hostReport.numTotalTests ?? 0) !== AA01_QUEUE_HOST_TOTAL) {
			tokens.push(`QUEUE_HOST_REPORT_TOTAL:${String(hostReport.numTotalTests)}`)
		}
		if (tokens.length > 0) return { ok: false, tokens }

		// ---- full semantic join on the ACTUAL bytes ---------------------------
		const joinErrors = validateAa01QueueProjectionJoin({
			expectedHead: inv.head,
			expectedTree: inv.tree,
			expectedRunId: inv.runId,
			artifact,
			artifactTextSha256,
			hostReport,
			consumerOut,
			consumerReport,
		})
		for (const e of joinErrors) tokens.push(`QUEUE_JOIN:${e}`)
		return { ok: tokens.length === 0, tokens }
	},
}

/** Registered adapter map, keyed by the frozen scope id. */
export const AA01_SCOPE_ADAPTERS: ReadonlyMap<string, Aa01ScopeAdapter> = new Map(
	[mktAdapter, x14Adapter, s02Adapter, aioAdapter, queueAdapter].map((a) => [a.id, a] as const),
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

/**
 * Committed source roster digests for a scope receipt at an INDEPENDENTLY
 * SUPPLIED subject head. A path whose blob cannot be resolved at that subject is
 * emitted with an empty digest so the receipt never silently self-approves.
 */
export function aa01ScopeSourceRoster(scopeId: string, subjectHead: string): { path: string; sha256: string }[] {
	const adapter = AA01_SCOPE_ADAPTERS.get(scopeId)
	if (adapter === undefined) return []
	return adapter.sourceRoster.map((path) => {
		const d = committedSourceDigest(path, { head: subjectHead, tree: "", runId: "" })
		return { path, sha256: d.ok ? d.sha256 : "" }
	})
}

/**
 * The exact raw-report file + digest the REGISTERED semantic receipt for a scope
 * binds. The canonical SCOPE record must reference the SAME report file/digest,
 * so an unrelated green report can never ride along with a passing adapter.
 */
export function aa01ScopeSemanticReportRef(
	scopeId: string,
	evidenceDir: string,
): { file: string; sha256: string } | { token: string } {
	const adapter = AA01_SCOPE_ADAPTERS.get(scopeId)
	if (adapter === undefined) return { token: `NO_REGISTERED_ADAPTER:${scopeId}` }
	const r = readJsonAsset(evidenceDir, adapter.semanticReceipt)
	if ("token" in r) return r
	const hit = artifactRefs(r.value).find((x) => x.role === adapter.reportRole)
	if (hit === undefined) return { token: `SEMANTIC_RECEIPT_REPORT_ROLE_MISSING:${adapter.reportRole}` }
	return { file: hit.file, sha256: hit.sha256 }
}

/** The exact file name of the REGISTERED semantic receipt for a scope. */
export function aa01ScopeSemanticReceiptFile(scopeId: string): string | undefined {
	return AA01_SCOPE_ADAPTERS.get(scopeId)?.semanticReceipt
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



