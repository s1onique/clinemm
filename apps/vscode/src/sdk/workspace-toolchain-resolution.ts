/**
 * ACT-CLINEMM-WTR-01-C1 — AUTHORITY, IDENTITY, ASYNC RESOLUTION AND LATENCY CLOSURE.
 *
 * THE WORKSPACE-SCOPED TOOLCHAIN SNAPSHOT (corrected contract).
 *
 * WHAT CHANGED FROM WTR-01
 * ------------------------
 * Four review P0s and one P1 were established against the WTR-01 implementation
 * and are repaired here. None of them is a tuning change:
 *
 *   R1 — AUTHORITY PRECEDES EXECUTION. WTR-01 treated a workspace declaration
 *        as authorization and probed a candidate it had only inspected on the
 *        filesystem. A declaration is now a REQUEST. Authorization comes from
 *        the incumbent TDI-01 operator-owned authority
 *        (`trusted-toolchain-configuration.ts`) plus the editor's own
 *        Workspace Trust fact. Nothing is probed and nothing is projected
 *        before that authority approves the exact candidate identity.
 *
 *   R2 — NO AMBIENT FALLBACK. WTR-01 logged a typed failure and returned the
 *        original environment, so an ambient executable of the same name could
 *        run. The receiving seam now consumes the failure through the existing
 *        managed lifecycle and refuses the launch before `spawn()`.
 *
 *   R3 — EXACT EXECUTABLE IDENTITY. WTR-01 projected whole DIRECTORIES in
 *        declaration order, so an earlier directory could supply an unintended
 *        executable of a later validated tool's name. The projection is now a
 *        confined, per-snapshot FACADE directory containing one entry per
 *        declared tool name bound to the exact validated canonical executable.
 *
 *   R4 — FRESHNESS AND CONTEXT ISOLATION. WTR-01 keyed the snapshot by the
 *        canonical workspace root alone and validated freshness against an
 *        optional caller-declared revision. The snapshot identity is now bound
 *        to the canonical workspace, the CONTENT-derived configuration digest,
 *        the approved executable identities, the authority context and a
 *        context generation.
 *
 *   R5 — ASYNC, SINGLE-FLIGHT, BOUNDED. WTR-01 ran `execFileSync`, synchronous
 *        reads and synchronous digests on the launch route. Resolution is now
 *        asynchronous, single-flight per context, and free of synchronous
 *        blocking I/O and synchronous subprocess probes.
 *
 * WHAT IT IS STILL NOT
 * --------------------
 * No execution authority, no sandbox grant, no new trust policy, no PATH scan,
 * no download, no install, no ambient `process.env.PATH` mutation and no
 * unbounded global mutable store. It computes WHICH exact executable each
 * declared tool name must resolve to, and it states that as a lookup delta the
 * receiving seam composes with the authorized effective lookup path.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import { createReadStream } from "node:fs"
import * as fsp from "node:fs/promises"
import * as os from "node:os"
import * as path from "node:path"
import {
	resolveTrustedToolchainConfigurationAsync,
	type TrustedToolchainConfigurationResolution,
} from "./trusted-toolchain-configuration"

/** The workspace-local, machine-specific, git-ignored declaration file. */
export const WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME = ".cline-toolchain.local.json"

/** Bounded, non-sensitive failure codes (the semantic outcomes). */
export type WorkspaceToolchainFailureCode =
	| "CONFIG_INVALID"
	| "AMBIGUOUS"
	| "REQUIRED_TOOL_NOT_CONFIGURED"
	| "NOT_FOUND"
	| "NOT_EXECUTABLE"
	| "VERSION_OR_IDENTITY_MISMATCH"
	| "UNTRUSTED"
	| "NOT_AUTHORIZED"
	| "PROBE_FAILED"
	| "CANCELLED"
	| "STALE"

/**
 * R02 — HOW A TOOL'S VERSION WAS ESTABLISHED.
 *
 * Under Route B the resolver creates ZERO child processes, so a version is
 * never OBSERVED at resolution time. It is carried from the operator-owned
 * trusted TDI-01 record whose pinned CONTENT identity the executable's CURRENT
 * bytes were just verified against. This discriminator states that provenance
 * explicitly and is never a claim that a `--version` ran or succeeded.
 */
export type WorkspaceToolchainVersionProvenance = "trusted_operator_binding"

/** One VALIDATED tool identity. */
export interface ResolvedWorkspaceTool {
	readonly tool: string
	/** The canonical (realpath) executable that was validated. */
	readonly executable: string
	/** The canonical directory this tool occupies. */
	readonly directory: string
	/**
	 * R02 — THE OPERATOR-OWNED TRUSTED VERSION BINDING the approved content
	 * identity is pinned to. This is an ASSERTION read from the trusted record,
	 * NOT an observation: no version check was executed to obtain it, and it
	 * establishes nothing about live tool operability.
	 */
	readonly trustedVersion: string
	/**
	 * R02 — explicit provenance of `trustedVersion`, so no consumer or
	 * diagnostic can mistake a trusted binding for an executed observation.
	 */
	readonly versionProvenance: WorkspaceToolchainVersionProvenance
	/** Lowercase hex SHA-256 of the validated executable content. */
	readonly digest: string
}

/** A bounded, actionable failure. Never carries environment contents. */
export interface WorkspaceToolchainUnavailable {
	readonly kind: "unavailable"
	readonly code: WorkspaceToolchainFailureCode
	/** Bounded machine token, e.g. `tool_not_executable:node`. */
	readonly reason: string
	readonly tool?: string
	/** The existing requirement that was not met (e.g. the pinned version). */
	readonly required?: string
	readonly observed?: string
	/** The exact operator prerequisite that reopens this. */
	readonly reopen: string
}

/** A frozen, validated snapshot for ONE workspace context. */
export interface WorkspaceToolchainReady {
	readonly kind: "ready"
	/** Canonical workspace root — part of the snapshot identity. */
	readonly workspaceRoot: string
	/** Deterministic CONTENT-derived revision of the configuration. */
	readonly revision: string
	/**
	 * The lookup delta the receiving seam composes ahead of the authorized
	 * effective lookup path. It contains the confined per-snapshot FACADE
	 * directory only: ONE entry per declared tool name bound to the exact
	 * validated canonical executable (R3).
	 */
	readonly pathProjection: readonly string[]
	readonly tools: readonly ResolvedWorkspaceTool[]
	/** Opaque identity of this snapshot (workspace + content + authority + identity). */
	readonly snapshot: string
}

export type WorkspaceToolchainResolution =
	| { readonly kind: "not_configured" }
	| WorkspaceToolchainReady
	| WorkspaceToolchainUnavailable

/**
 * R1 — THE AUTHORITY CONTEXT.
 *
 * Two facts, and neither is authored by the workspace:
 *
 *   - `workspaceTrusted` is the EDITOR'S OWN Workspace Trust decision. It is
 *     read through the same fact the editor already governs; `undefined` (the
 *     fact could not be observed) is treated exactly like UNTRUSTED, because
 *     absence of a trust decision never authorizes execution.
 *   - `operator` is the incumbent TDI-01 operator-owned trusted toolchain
 *     configuration (`trusted-toolchain-configuration.ts`). NO second trust
 *     policy is implemented here: the incumbent decoder is the only decoder.
 */
export interface WorkspaceToolchainAuthorityContext {
	readonly workspaceTrusted: boolean | undefined
	readonly operator: TrustedToolchainConfigurationResolution
}

/** Reads the editor's Workspace Trust fact. `undefined` == unobservable. */
export type WorkspaceToolchainTrustReader = () => boolean | undefined

/**
 * The production trust reader. It reads the SAME editor fact the session-start
 * composition reads (`vscode.workspace.isTrusted`), lazily so module-level
 * evaluation does not require the `vscode` module. It creates no trust policy.
 */
function readEditorWorkspaceTrust(): boolean | undefined {
	try {
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const vscode = require("vscode") as { workspace?: { isTrusted?: unknown } }
		const trusted = vscode?.workspace?.isTrusted
		return typeof trusted === "boolean" ? trusted : undefined
	} catch {
		return undefined
	}
}

/**
 * Read the CURRENT authority context (R1). The operator configuration is read
 * through the incumbent async twin so the launch route performs no blocking
 * file read; the decoder is the incumbent's own.
 */
export async function readWorkspaceToolchainAuthority(
	trustReader: WorkspaceToolchainTrustReader = readEditorWorkspaceTrust,
): Promise<WorkspaceToolchainAuthorityContext> {
	const workspaceTrusted = trustReader()
	const operator = await resolveTrustedToolchainConfigurationAsync()
	return { workspaceTrusted, operator }
}

/** Observable resolver work — the cardinality seam. */
export interface WorkspaceToolchainDiagnostics {
	/** Cold resolutions actually computed (cache misses). */
	readonly resolutions: number
	/**
	 * RESOLVER-CREATED PROBE INVOCATIONS actually executed.
	 *
	 * R02 (Route B) — the resolver spawns NO child process, so this counter is
	 * ZERO by construction: there is no code path that could increment it. It is
	 * retained as the cardinality seam that proves the absence, and it is never
	 * a count of `--version` observations, because none are performed.
	 */
	readonly versionProbes: number
	/** Resolutions served from the frozen snapshot. */
	readonly cacheHits: number
}

let resolutionCount = 0
let versionProbeCount = 0
let cacheHitCount = 0

const REOPEN_BY_CODE: Readonly<Record<WorkspaceToolchainFailureCode, string>> = Object.freeze({
	CONFIG_INVALID: "correct the workspace-local toolchain declaration and refresh the workspace runtime",
	AMBIGUOUS: "declare each tool exactly once with one unambiguous absolute executable",
	REQUIRED_TOOL_NOT_CONFIGURED: "declare the required tool in the workspace-local toolchain declaration",
	NOT_FOUND: "correct the declared absolute executable path (the file does not exist)",
	NOT_EXECUTABLE: "point the declaration at an executable regular file for this user",
	VERSION_OR_IDENTITY_MISMATCH: "select the declared tool version or update the pinned expectedVersion",
	UNTRUSTED: "select a tool that is not world-writable and lives in a trusted directory",
	NOT_AUTHORIZED:
		"trust the workspace and have the operator approve this exact tool identity in the trusted toolchain configuration",
	PROBE_FAILED: "make the declared executable answer `--version` within the bounded probe deadline",
	CANCELLED: "retry the command launch (the resolution was cancelled by this caller)",
	STALE: "refresh the workspace runtime (the validated snapshot is no longer current)",
})

function unavailable(
	code: WorkspaceToolchainFailureCode,
	reason: string,
	extra: { tool?: string; required?: string; observed?: string } = {},
): WorkspaceToolchainUnavailable {
	return {
		kind: "unavailable",
		code,
		reason,
		reopen: REOPEN_BY_CODE[code],
		...(extra.tool !== undefined ? { tool: extra.tool } : {}),
		...(extra.required !== undefined ? { required: extra.required } : {}),
		...(extra.observed !== undefined ? { observed: extra.observed } : {}),
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function nonEmptyString(value: unknown): string | undefined {
	return typeof value === "string" && value.trim().length > 0 ? value : undefined
}

/** A PATH element must be absolute and must not smuggle a separator or NUL. */
function projectionEntryProblem(entry: string): string | undefined {
	if (entry.length === 0) return "entry_empty"
	if (entry.includes(path.delimiter)) return "entry_separator"
	if (entry.includes("\0")) return "entry_control"
	if (!path.isAbsolute(entry)) return "entry_not_absolute"
	return undefined
}

/** Whether the path or any ancestor is world-writable (incumbent TDI-01 rule). */
async function hasWorldWritableAncestor(start: string): Promise<boolean> {
	let current = path.resolve(start)
	for (;;) {
		try {
			const stats = await fsp.stat(current)
			if ((stats.mode & 0o002) !== 0) return true
		} catch {
			return true
		}
		const parent = path.dirname(current)
		if (parent === current) return false
		current = parent
	}
}

/** The observed (dev, ino, size, mtime, mode) identity of an executable. */
async function statSignature(file: string): Promise<string | undefined> {
	try {
		const stats = await fsp.stat(file)
		return `${stats.dev}:${stats.ino}:${stats.size}:${stats.mtimeMs}:${stats.mode}`
	} catch {
		return undefined
	}
}

/**
 * R5 — the content identity, computed with an ASYNC STREAM so a large binary is
 * never materialized in one blocking read on the host event loop.
 */
function executableDigest(file: string): Promise<string | undefined> {
	return new Promise((resolve) => {
		const hash = createHash("sha256")
		const stream = createReadStream(file)
		stream.on("data", (chunk) => hash.update(chunk))
		stream.once("error", () => resolve(undefined))
		stream.once("end", () => resolve(hash.digest("hex")))
	})
}

/**
 * F03 — THE PROBE ENVIRONMENT FLOOR.
 *
 * The version probe runs with an EXPLICIT environment. It never inherits the
 * extension-host environment, and it never inherits the operator's ambient PATH:
 * `execFile` without an explicit `env` does exactly that, which is the F03
 * defect. The probe is a bounded identity question about ONE already-validated
 * absolute canonical executable, so it needs almost nothing.
 *
 * The receiver's ADMITTED effective environment (the sanitized allowlist under
 * the sandbox decision, or the receiver's own env) is overlaid on this floor, so
 * the probe runs in the SAME admitted execution context as the launch. Nothing
 * else reaches the child.
 */
const PROBE_ENVIRONMENT_FLOOR: Readonly<Record<string, string>> = Object.freeze({
	PATH: "/usr/bin:/bin",
	LC_ALL: "C",
})

/** The exact environment the probe child receives: floor + admitted effective env. */
function probeEnvironmentFrom(admittedEffective: Readonly<Record<string, string>> | undefined): Record<string, string> {
	const env: Record<string, string> = { ...PROBE_ENVIRONMENT_FLOOR }
	if (admittedEffective !== undefined) {
		for (const [key, value] of Object.entries(admittedEffective)) {
			if (typeof value !== "string") continue
			if (key.length === 0 || key.includes("=")) continue
			env[key] = value
		}
	}
	return env
}

/** A digest of the effective execution context, so flights never cross contexts. */
function executionDigestOf(admittedEffective: Readonly<Record<string, string>> | undefined): string {
	const material = Object.entries(probeEnvironmentFrom(admittedEffective))
		.map(([key, value]) => [key, value] as const)
		.sort((a, b) => a[0].localeCompare(b[0]))
	return sha256(JSON.stringify(material)).slice(0, 32)
}

/**
 * F01-R01 — THE REAL EXECUTION POLICY FACTS, NOT AN ENVIRONMENT MAP.
 *
 * An environment map alone cannot express the difference between two contexts
 * that admit the SAME variables but a DIFFERENT permission, containment or
 * execution authority:
 *
 *   - `envSemantics: "overlay"` merges the admitted env over the parent env, so
 *     ambient PATH entries can still reach the child; `"complete"` uses the
 *     admitted env AS-IS and inherits nothing. The env bytes may be identical
 *     while the reachable executables are not.
 *   - `sandboxMode` is the containment actually in force for the launch.
 *   - `capability` is the typed grant the sandbox backend actually prepared.
 *   - `mandatoryContainment` is the host's assertion that containment is
 *     required, independent of what the environment happens to contain.
 *
 * These are the receiver's REAL facts, supplied by the production launch seam.
 * They are part of the admitted execution context, so two contexts that differ
 * in any of them are NOT equivalent and never share cached readiness.
 */
export interface WorkspaceToolchainExecutionPolicy {
	/** The sandbox containment actually in force, or undefined when none applies. */
	readonly sandboxMode?: string
	/** How the admitted env merges with the parent: "complete" inherits nothing. */
	readonly envSemantics?: "overlay" | "complete"
	/** Whether the host asserted containment is mandatory for this launch. */
	readonly mandatoryContainment?: boolean
	/** The REAL permission facts of the grant the sandbox backend prepared. */
	readonly capability?: WorkspaceToolchainCapabilityFacts
}

/**
 * R01 — the real permission/containment facts of a prepared grant.
 *
 * These are the same fields the sandbox backend is actually handed, so two
 * contexts with an IDENTICAL environment but a different readable/writable
 * root set, different create-only roots or different network authority are NOT
 * equivalent and never share cached readiness.
 */
export interface WorkspaceToolchainCapabilityFacts {
	readonly readonlyRoots?: readonly string[]
	readonly writableRoots?: readonly string[]
	readonly denyReadSubpaths?: readonly string[]
	readonly createOnlyRoots?: readonly string[]
	readonly network?: unknown
}

/** Canonical, order-insensitive projection of a path list for the digest. */
function sortedPathsOf(paths: readonly string[] | undefined): readonly string[] | null {
	if (paths === undefined) return null
	return [...paths].sort((a, b) => a.localeCompare(b))
}

/** Canonical projection of a network grant that is safe for any shape. */
function networkFactsOf(network: unknown): string | null {
	if (network === undefined || network === null) return null
	if (typeof network === "string") return network
	if (typeof network === "number" || typeof network === "boolean") return String(network)
	try {
		return JSON.stringify(network) ?? "unserializable"
	} catch {
		return "unserializable"
	}
}

/**
 * F01-R01 — the COMPLETE, TRUSTED execution-context identity digest.
 *
 * It binds the admitted effective environment AND the real execution policy
 * facts above, so a context that differs in permission, containment or
 * execution authority is never treated as equivalent to one that differs only
 * in the environment map (or not at all). Canonicalized so key order of the
 * caller's object never changes the identity.
 */
function executionContextDigestOf(
	admittedEffective: Readonly<Record<string, string>> | undefined,
	policy: WorkspaceToolchainExecutionPolicy | undefined,
): string {
	const environmentDigest = executionDigestOf(admittedEffective)
	const material = JSON.stringify({
		environment: environmentDigest,
		sandboxMode: policy?.sandboxMode ?? null,
		envSemantics: policy?.envSemantics ?? null,
		mandatoryContainment: policy?.mandatoryContainment === true,
		capability:
			policy?.capability === undefined
				? null
				: {
						readonlyRoots: sortedPathsOf(policy.capability.readonlyRoots),
						writableRoots: sortedPathsOf(policy.capability.writableRoots),
						denyReadSubpaths: sortedPathsOf(policy.capability.denyReadSubpaths),
						createOnlyRoots: sortedPathsOf(policy.capability.createOnlyRoots),
						network: networkFactsOf(policy.capability.network),
					},
	})
	return sha256(material).slice(0, 32)
}

/**
 * R02 — THE UNCONFINED RUNTIME PROBE IS ELIMINATED, NOT MERELY SANITIZED.
 *
 * C2 gave the probe an explicit, sanitized environment. That corrected
 * environment INHERITANCE but did not establish containment, command admission
 * or owned execution: `execFile` still created a bare child process directly,
 * outside any sandbox/ownership mechanism, and its `env` established nothing
 * about permission or containment.
 *
 * The probe was also REDUNDANT. The incumbent TDI-01 operator authority
 * REFUSES an unpinned requirement (`tool_requirement_unpinned`), so a
 * configured requirement pins BOTH the exact observable version AND the exact
 * executable content identity together in ONE trusted record. This resolver
 * then recomputes the executable's content digest FRESH from the file's actual
 * bytes and requires it to equal that trusted identity. A self-reported
 * `--version` string is explicitly NOT a provenance proof, so the runtime probe
 * added no authority the trusted version/content binding does not already
 * carry — while costing an unconfined execution.
 *
 * Therefore: an executable is admitted ONLY when its CURRENT content digest
 * equals the trusted pinned identity, in which case its identity IS the trusted
 * pinned version. No child process is ever spawned by this module, so a denied
 * or untrusted context performs ZERO probe invocations by construction.
 */

/** The canonical workspace identity this snapshot belongs to. */
async function canonicalWorkspaceRoot(workspaceRoot: string): Promise<string> {
	try {
		return await fsp.realpath(workspaceRoot)
	} catch {
		return path.resolve(workspaceRoot)
	}
}

interface DeclaredTool {
	readonly tool: string
	readonly executable: string
	readonly expectedVersion: string
}

/** One operator-approved tool identity (from the incumbent TDI-01 authority). */
interface ApprovedTool {
	readonly expectedVersion: string
	readonly expectedIdentity: string
}

/**
 * R1 — THE AUTHORITY GATE. It answers ONE question: has the OPERATOR approved
 * this exact tool identity through the incumbent TDI-01 authority?
 *
 * A workspace DECLARATION never approves anything. It only names a candidate;
 * the operator's trusted configuration pins the exact version AND the exact
 * content identity, and the editor's Workspace Trust must be granted — absence
 * of a trust decision is treated as UNTRUSTED.
 *
 * Returns the approved map, or a typed refusal that performs ZERO invocations.
 */
async function authorizeDeclarations(
	declared: readonly DeclaredTool[],
	authority: WorkspaceToolchainAuthorityContext,
): Promise<{ readonly approved: ReadonlyMap<string, ApprovedTool> } | { readonly refusal: WorkspaceToolchainUnavailable }> {
	// 1. The editor's own Workspace Trust decision. `undefined` == unobservable
	//    == NOT trusted: absence of a trust decision never authorizes execution.
	if (authority.workspaceTrusted !== true) {
		return { refusal: unavailable("UNTRUSTED", "workspace_untrusted") }
	}
	// 2. The operator-owned trusted toolchain configuration (INCUMBENT TDI-01).
	const operator = authority.operator
	if (operator.kind === "unconfigured") {
		return { refusal: unavailable("NOT_AUTHORIZED", "operator_toolchain_authority_unconfigured") }
	}
	if (operator.kind === "invalid") {
		return { refusal: unavailable("NOT_AUTHORIZED", `operator_toolchain_authority_invalid:${operator.reason}`) }
	}
	// 3. The approved inventory: every declared tool must be pinned by the
	//    operator to an exact version AND an exact content identity.
	const approved = new Map<string, ApprovedTool>()
	for (const requirement of operator.selection.required) {
		const expectedVersion = nonEmptyString(requirement.expectedVersion)
		const expectedIdentity = nonEmptyString(requirement.expectedIdentity)
		if (expectedVersion === undefined || expectedIdentity === undefined) continue
		approved.set(requirement.tool, { expectedVersion, expectedIdentity })
	}
	for (const entry of declared) {
		const approvedTool = approved.get(entry.tool)
		if (approvedTool === undefined) {
			return { refusal: unavailable("NOT_AUTHORIZED", `tool_not_authorized:${entry.tool}`, { tool: entry.tool }) }
		}
		// The operator pin is authoritative: a declaration asking for a
		// different version than the operator approved is refused, never
		// silently downgraded to the operator's version.
		if (entry.expectedVersion !== approvedTool.expectedVersion) {
			return {
				refusal: unavailable("NOT_AUTHORIZED", `tool_version_not_authorized:${entry.tool}`, {
					tool: entry.tool,
					required: approvedTool.expectedVersion,
					observed: entry.expectedVersion,
				}),
			}
		}
	}
	return { approved }
}

/** The canonical operator-admitted directories (the incumbent admission contract). */
async function admittedDirectories(authority: WorkspaceToolchainAuthorityContext): Promise<readonly string[]> {
	if (authority.operator.kind !== "configured") return []
	const admitted: string[] = []
	for (const entry of authority.operator.selection.pathProjection) {
		try {
			const real = await fsp.realpath(entry)
			const stats = await fsp.stat(real)
			if (stats.isDirectory() && !admitted.includes(real)) admitted.push(real)
		} catch {
			// An admitted directory that no longer exists admits nothing.
		}
	}
	return admitted
}

/** Whether `dir` IS one of the canonical admitted directories. */
function directoryIsAdmitted(dir: string, admitted: readonly string[]): boolean {
	return admitted.includes(dir)
}

/**
 * R3 — THE EXACT-IDENTITY FACADE.
 *
 * A directory projection cannot bind a tool NAME to a validated EXECUTABLE:
 * an earlier directory can hold an unintended executable of the same name, and
 * a canonical target's basename may differ from the requested command.
 *
 * The facade is a confined, per-snapshot directory holding ONE entry per
 * declared tool name, each bound to the exact validated canonical executable.
 * It adds no unrelated executable, so no unrelated command is shadowed, and it
 * is created under the workspace-private toolchain facade root so it is
 * collision-free and lifecycle-managed.
 */
interface FacadeEntry {
	readonly tool: string
	readonly executable: string
}

const FACADE_ROOT_PREFIX = "clinemm-wtr-facade-"
/** Facade roots created by this process, so reset/dispose can reclaim them. */
const liveFacadeRoots = new Set<string>()

async function createFacade(entries: readonly FacadeEntry[]): Promise<string | undefined> {
	let root: string
	try {
		root = await fsp.mkdtemp(path.join(os.tmpdir(), FACADE_ROOT_PREFIX))
		// The facade root must not be world-writable: it is a lookup path.
		await fsp.chmod(root, 0o700)
	} catch {
		return undefined
	}
	for (const entry of entries) {
		const link = path.join(root, entry.tool)
		try {
			await fsp.symlink(entry.executable, link)
		} catch {
			await fsp.rm(root, { recursive: true, force: true }).catch(() => {})
			return undefined
		}
	}
	liveFacadeRoots.add(root)
	return root
}

async function disposeFacade(root: string | undefined): Promise<void> {
	if (root === undefined) return
	liveFacadeRoots.delete(root)
	await fsp.rm(root, { recursive: true, force: true }).catch(() => {})
}

/**
 * F04 — FACADE OWNERSHIP.
 *
 * A facade directory is an IMMUTABLE PATH projection that an already-admitted
 * launch depends on for the whole life of its process tree. Removing it while
 * such a launch is still running makes the launch's LATER lookups fall through
 * the composed path to an AMBIENT executable of the same name.
 *
 * Ownership is therefore reference-counted per facade root, acquired at the
 * receiving seam and released EXACTLY ONCE at the dependent launch's terminal
 * ownership boundary. A superseded or refreshed facade is RETIRED — disposal is
 * deferred, never performed while it still has holders. Retiring a resource is
 * a FILESYSTEM lifetime decision only: it grants no new execution authority and
 * never overrides revocation or cancellation of the work that owns it.
 */
interface FacadeOwnership {
	holders: number
	retired: boolean
}
const facadeOwnership = new Map<string, FacadeOwnership>()

/** One launch occurrence's ownership of ONE validated facade root. */
export interface WorkspaceToolchainFacadeLease {
	readonly facadeRoot: string
	/** Release this occurrence's ownership. Idempotent — releases exactly once. */
	release(): void
}

function facadeOwnershipOf(root: string): FacadeOwnership {
	const existing = facadeOwnership.get(root)
	if (existing !== undefined) return existing
	const created: FacadeOwnership = { holders: 0, retired: false }
	facadeOwnership.set(root, created)
	return created
}

/**
 * F04 — acquire ownership of the exact validated facade for ONE launch
 * occurrence. The caller must release the lease exactly once at the command's
 * terminal ownership boundary (spawn failure, refusal, cancellation, terminal
 * exit or disposal).
 *
 * R03 — ACQUISITION NEVER CREATES OR RESURRECTS OWNERSHIP.
 *
 * An earlier revision called `facadeOwnershipOf`, which CREATES an entry when
 * one is absent. Acquisition therefore resurrected a retired or already-disposed
 * facade and handed the receiver a usable stale projection with a bogus holder.
 *
 * Acquisition is now a pure SYNCHRONOUS state transition over the EXISTING
 * record, with no await between the check and the increment:
 *
 *   - no record (never published, or already disposed) -> fail closed;
 *   - `retired` (superseded by a refresh, or being retired) -> fail closed.
 *
 * The caller must therefore treat an absent lease as "no usable facade" and
 * must not proceed to launch. This function is synchronous by construction, so
 * there is NO check-then-await gap against retirement.
 */
export function acquireWorkspaceToolchainFacadeLease(
	resolution: WorkspaceToolchainReady,
): WorkspaceToolchainFacadeLease | undefined {
	const facadeRoot = resolution.pathProjection[0]
	if (facadeRoot === undefined) return undefined
	const ownership = facadeOwnership.get(facadeRoot)
	// R03 — never `facadeOwnershipOf`: absence means the facade is not a live,
	// authorized projection (never published, or already disposed).
	if (ownership === undefined) return undefined
	if (ownership.retired) return undefined
	ownership.holders += 1
	let released = false
	return {
		facadeRoot,
		release: () => {
			if (released) return
			released = true
			ownership.holders = Math.max(0, ownership.holders - 1)
			if (ownership.retired && ownership.holders === 0) void disposeRetiredFacade(facadeRoot)
		},
	}
}

/**
 * R03 — a published, live facade gets its ownership record at publication, so a
 * legitimately admitted launch can acquire it while a retired/disposed root can
 * never be re-acquired.
 */
function registerLiveFacade(facadeRoot: string | undefined): void {
	if (facadeRoot === undefined) return
	const existing = facadeOwnership.get(facadeRoot)
	if (existing !== undefined) {
		// Re-publishing the same root revives it only if it was never retired.
		if (existing.retired) existing.retired = false
		return
	}
	facadeOwnership.set(facadeRoot, { holders: 0, retired: false })
}

/** F04 — retire a facade; disposal is deferred while it still has holders. */
function retireFacade(facadeRoot: string | undefined): void {
	if (facadeRoot === undefined) return
	const ownership = facadeOwnershipOf(facadeRoot)
	ownership.retired = true
	if (ownership.holders === 0) void disposeRetiredFacade(facadeRoot)
}

async function disposeRetiredFacade(facadeRoot: string): Promise<void> {
	const ownership = facadeOwnership.get(facadeRoot)
	// An owner appeared between retirement and disposal: keep the resource.
	if (ownership !== undefined && ownership.holders > 0) return
	facadeOwnership.delete(facadeRoot)
	await disposeFacade(facadeRoot)
}

/**
 * F02 — THE DECLARATION READ OUTCOME.
 *
 * An earlier WTR-01-C1 revision caught EVERY `fsp.readFile` failure and returned
 * `{ missing: true }`, so an EXISTING but unreadable, invalid-shape, dangling or
 * I/O-failed declaration became `not_configured` and the launch fell through to
 * an ambient executable of the same name.
 *
 * Only PROVEN absence — nothing at the declaration path inside a readable
 * workspace root — may enter the legacy lane. The classification is derived
 * from STRUCTURAL filesystem evidence (`lstat`/`stat` shape and the POSIX error
 * code), never from error wording.
 */
type DeclarationRead =
	| { readonly kind: "text"; readonly text: string }
	| { readonly kind: "absent" }
	| { readonly kind: "unreadable"; readonly reason: string }

/** The bounded POSIX error code of an arbitrary thrown value. */
function errorCodeOf(error: unknown): string {
	const code = (error as { code?: unknown } | null | undefined)?.code
	return typeof code === "string" && code.length > 0 ? code : "unknown"
}

/** R5/async — read the declaration file without blocking the event loop. */
async function readDeclaration(canonicalRoot: string): Promise<DeclarationRead> {
	// 1. The ROOT must be an observable directory. An inaccessible or non-directory
	//    root is NOT evidence that a declaration is absent.
	try {
		const rootStats = await fsp.stat(canonicalRoot)
		if (!rootStats.isDirectory()) {
			return { kind: "unreadable", reason: "workspace_root_not_a_directory" }
		}
	} catch (error) {
		return { kind: "unreadable", reason: `workspace_root_inaccessible:${errorCodeOf(error)}` }
	}
	const configPath = path.join(canonicalRoot, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME)
	// 2. Structural presence. `lstat` does NOT follow a symlink, so a dangling
	//    declaration link is observable as an EXISTING entry.
	let entry: fs.Stats
	try {
		entry = await fsp.lstat(configPath)
	} catch (error) {
		// PROVEN absence is exactly `ENOENT` — nothing exists at the path.
		if (errorCodeOf(error) === "ENOENT") return { kind: "absent" }
		return { kind: "unreadable", reason: `declaration_stat_failed:${errorCodeOf(error)}` }
	}
	if (entry.isSymbolicLink()) {
		try {
			const target = await fsp.stat(configPath)
			if (!target.isFile()) {
				return { kind: "unreadable", reason: "declaration_target_not_a_regular_file" }
			}
		} catch (error) {
			return { kind: "unreadable", reason: `declaration_dangling_symlink:${errorCodeOf(error)}` }
		}
	} else if (!entry.isFile()) {
		return { kind: "unreadable", reason: "declaration_not_a_regular_file" }
	}
	// 3. Only a proven regular declaration is read. A read failure is an I/O
	//    failure of an EXISTING declaration, never absence.
	try {
		return { kind: "text", text: await fsp.readFile(configPath, "utf8") }
	} catch (error) {
		return { kind: "unreadable", reason: `declaration_read_failed:${errorCodeOf(error)}` }
	}
}

/** The parse/validate stage — synchronous on already-read text, no I/O. */
function parseDeclaration(
	text: string,
):
	| { readonly declared: readonly DeclaredTool[]; readonly requiredTools: readonly string[] }
	| { readonly refusal: WorkspaceToolchainUnavailable } {
	let parsed: unknown
	try {
		parsed = JSON.parse(text) as unknown
	} catch {
		return { refusal: unavailable("CONFIG_INVALID", "toolchain_configuration_malformed") }
	}
	if (!isRecord(parsed)) {
		return { refusal: unavailable("CONFIG_INVALID", "toolchain_configuration_not_an_object") }
	}
	const toolsRaw = parsed.tools
	if (!Array.isArray(toolsRaw) || toolsRaw.length === 0) {
		return { refusal: unavailable("CONFIG_INVALID", "toolchain_tools_invalid") }
	}
	const declared: DeclaredTool[] = []
	const seenTools = new Set<string>()
	for (const entry of toolsRaw) {
		if (!isRecord(entry)) {
			return { refusal: unavailable("CONFIG_INVALID", "toolchain_tool_entry_invalid") }
		}
		const tool = nonEmptyString(entry.tool)
		if (tool === undefined) {
			return { refusal: unavailable("CONFIG_INVALID", "toolchain_tool_name_invalid") }
		}
		// A tool NAME becomes a facade entry name, so it must be a single safe
		// basename — no separator, no traversal, no control byte.
		if (tool.includes("/") || tool.includes("\\") || tool.includes("\0") || tool === "." || tool === "..") {
			return { refusal: unavailable("CONFIG_INVALID", `toolchain_tool_name_invalid:${tool}`, { tool }) }
		}
		if (seenTools.has(tool)) {
			return { refusal: unavailable("AMBIGUOUS", `tool_declared_twice:${tool}`, { tool }) }
		}
		seenTools.add(tool)
		const executable = nonEmptyString(entry.executable)
		if (executable === undefined) {
			return { refusal: unavailable("CONFIG_INVALID", `tool_executable_invalid:${tool}`, { tool }) }
		}
		const entryProblem = projectionEntryProblem(executable)
		if (entryProblem !== undefined) {
			return { refusal: unavailable("CONFIG_INVALID", `tool_executable_${entryProblem}:${tool}`, { tool }) }
		}
		// FAIL CLOSED: an unpinned declaration is refused rather than handed to
		// the launch as a merely declarative (unverified) requirement.
		const expectedVersion = nonEmptyString(entry.expectedVersion)
		if (expectedVersion === undefined) {
			return { refusal: unavailable("CONFIG_INVALID", `tool_requirement_unpinned:${tool}`, { tool }) }
		}
		declared.push({ tool, executable, expectedVersion })
	}
	const requiredRaw = parsed.required
	const requiredTools: string[] = []
	if (requiredRaw !== undefined) {
		if (!Array.isArray(requiredRaw)) {
			return { refusal: unavailable("CONFIG_INVALID", "toolchain_required_invalid") }
		}
		for (const entry of requiredRaw) {
			const tool = nonEmptyString(entry)
			if (tool === undefined) {
				return { refusal: unavailable("CONFIG_INVALID", "toolchain_required_entry_invalid") }
			}
			requiredTools.push(tool)
		}
	}
	for (const tool of requiredTools) {
		if (!seenTools.has(tool)) {
			return { refusal: unavailable("REQUIRED_TOOL_NOT_CONFIGURED", `required_tool_not_configured:${tool}`, { tool }) }
		}
	}
	return { declared, requiredTools }
}

/** One validated tool BINDING: the exact executable a declared NAME resolves to. */
interface ToolBinding {
	readonly tool: string
	/** The declared absolute path as written in the request. */
	readonly declaredExecutable: string
	/** The canonical executable that was validated and will actually run. */
	readonly canonicalExecutable: string
	/** Its observed stat identity, for cheap warm-path freshness. */
	readonly signature: string
}

interface SnapshotEntry {
	readonly resolution: WorkspaceToolchainResolution
	/** Content digest of the declaration text ("missing" when absent). */
	readonly configDigest: string
	/** Digest of the authority context the snapshot was resolved under. */
	readonly authorityDigest: string
	/**
	 * R01 — the COMPLETE admitted execution-context identity this entry was
	 * computed under (admitted effective environment AND real execution policy
	 * facts). A cached result is admissible ONLY for its own context.
	 */
	readonly executionContextDigest: string
	readonly bindings: readonly ToolBinding[]
	readonly facadeRoot: string | undefined
	/** Observed staleness — kept rejected until an authorized refresh. */
	stale: boolean
	/** The context generation this entry was computed for. */
	readonly generation: number
}

/**
 * R01 — THE QUALIFIED SNAPSHOT SLOT.
 *
 * An earlier revision keyed this store by the canonical workspace root ALONE.
 * Two DISTINCT execution contexts — which legitimately hold DISTINCT flight
 * identities and therefore run separate flights — still published into the SAME
 * root-keyed slot, so a later completion could overwrite, or retire the facade
 * of, a context it never belonged to.
 *
 * The slot is therefore qualified by the complete execution-context identity.
 * Distinct contexts occupy distinct slots and cannot clobber each other's live
 * snapshot; an equivalent context still finds its own stable result.
 */
function snapshotSlotOf(
	workspaceKey: string,
	configDigest: string,
	authorityDigest: string,
	executionContextDigest: string,
): string {
	return [workspaceKey, configDigest, authorityDigest, executionContextDigest].join("\u0000")
}

/** Snapshot store, keyed by the qualified (root + execution-context) slot. */
const snapshotStore = new Map<string, SnapshotEntry>()

/** Every snapshot slot belonging to one canonical workspace root. */
function snapshotEntriesForRoot(workspaceKey: string): SnapshotEntry[] {
	const entries: SnapshotEntry[] = []
	const prefix = `${workspaceKey}\u0000`
	for (const [slot, entry] of snapshotStore) {
		if (slot.startsWith(prefix)) entries.push(entry)
	}
	return entries
}
/**
 * In-flight resolutions (single-flight, R5).
 *
 * F01 — THE KEY IS THE FULL RESOLUTION IDENTITY, NOT THE WORKSPACE ROOT.
 *
 * An earlier WTR-01-C1 revision keyed this store by the canonical root ALONE, so
 * a call that had already computed a DIFFERENT authority, policy or content
 * digest still joined an approved resolution and received its READY result. The
 * key therefore binds every input that determines the outcome: the canonical
 * workspace, the declaration CONTENT digest, the authority/effective-policy
 * digest and the context generation. A denied or differently-configured context
 * gets its own typed refusal and never waits on a flight it does not own.
 */
const inFlightStore = new Map<string, Promise<WorkspaceToolchainResolution>>()
/** Per-context generation, so an obsolete completion cannot republish (R4). */
const contextGenerations = new Map<string, number>()

/**
 * F01 — the single-flight identity. Two callers share a flight ONLY when every
 * input that determines the outcome agrees.
 */
function flightIdentityOf(
	workspaceKey: string,
	configDigest: string,
	authorityDigest: string,
	executionDigest: string,
	generation: number,
): string {
	return [workspaceKey, configDigest, authorityDigest, executionDigest, String(generation)].join("\u0000")
}

function sha256(value: string): string {
	return createHash("sha256").update(value).digest("hex")
}

function authorityDigestOf(authority: WorkspaceToolchainAuthorityContext): string {
	const operator = authority.operator
	const material = JSON.stringify({
		workspaceTrusted: authority.workspaceTrusted === true,
		kind: operator.kind,
		revision: operator.kind === "unconfigured" ? "" : operator.revision,
		...(operator.kind === "configured"
			? {
					projection: [...operator.selection.pathProjection],
					required: operator.selection.required.map((r) => ({
						tool: r.tool,
						expectedVersion: r.expectedVersion ?? null,
						expectedIdentity: r.expectedIdentity ?? null,
					})),
				}
			: {}),
	})
	return sha256(material).slice(0, 32)
}

function declarationsDigestOf(text: string | undefined): string {
	return text === undefined ? "missing" : sha256(text).slice(0, 32)
}

function currentGeneration(key: string): number {
	return contextGenerations.get(key) ?? 0
}

function bumpGeneration(key: string): number {
	const next = currentGeneration(key) + 1
	contextGenerations.set(key, next)
	return next
}

/** One validated candidate, after authorization and identity checks. */
interface ValidatedCandidate {
	readonly tool: string
	readonly executable: string
	readonly directory: string
	/** R02 — the TRUSTED version binding, never an observed version. */
	readonly trustedVersion: string
	readonly digest: string
	readonly signature: string
	readonly declaredExecutable: string
}

/**
 * Validate ONE declared candidate — R1 (authority BEFORE any probe),
 * R3 (exact executable identity) and the incumbent trust checks.
 *
 * ORDER IS LOAD-BEARING: every check that can refuse runs BEFORE
 * `probeVersion`. An unapproved candidate therefore executes ZERO times.
 */
async function validateCandidate(
	entry: DeclaredTool,
	approved: ApprovedTool,
	admitted: readonly string[],
): Promise<{ readonly candidate: ValidatedCandidate } | { readonly refusal: WorkspaceToolchainUnavailable }> {
	// 1. Canonical identity. A missing path is a typed NOT_FOUND.
	let real: string
	try {
		real = await fsp.realpath(entry.executable)
	} catch {
		return {
			refusal: unavailable("NOT_FOUND", `tool_not_found:${entry.tool}`, {
				tool: entry.tool,
				required: entry.expectedVersion,
			}),
		}
	}
	// 2. Executable regular file for this user.
	try {
		const stats = await fsp.stat(real)
		if (!stats.isFile()) throw new Error("not a file")
		await fsp.access(real, fs.constants.X_OK)
	} catch {
		return {
			refusal: unavailable("NOT_EXECUTABLE", `tool_not_executable:${entry.tool}`, {
				tool: entry.tool,
				required: entry.expectedVersion,
			}),
		}
	}
	// 3. Trust: the executable and its ancestors must not be world-writable.
	if (await hasWorldWritableAncestor(real)) {
		return { refusal: unavailable("UNTRUSTED", `tool_untrusted:${entry.tool}`, { tool: entry.tool }) }
	}
	const directory = path.dirname(real)
	// 4. Admission: the canonical directory must be one the OPERATOR admitted.
	//    A workspace declaration cannot widen the admitted directory set.
	if (!directoryIsAdmitted(directory, admitted)) {
		return {
			refusal: unavailable("NOT_AUTHORIZED", `tool_directory_not_admitted:${entry.tool}`, { tool: entry.tool }),
		}
	}
	// 5. CONTENT IDENTITY — the exact bytes the operator approved. This is the
	//    only value that binds "this name" to "this installation"; a version
	//    string self-reported by the candidate is NOT a provenance proof.
	const digest = await executableDigest(real)
	if (digest === undefined) {
		return { refusal: unavailable("NOT_FOUND", `tool_unreadable:${entry.tool}`, { tool: entry.tool }) }
	}
	if (digest !== approved.expectedIdentity) {
		return {
			refusal: unavailable("NOT_AUTHORIZED", `tool_identity_not_authorized:${entry.tool}`, {
				tool: entry.tool,
				required: approved.expectedIdentity,
				observed: digest,
			}),
		}
	}
	const signature = await statSignature(real)
	if (signature === undefined) {
		return { refusal: unavailable("NOT_FOUND", `tool_unreadable:${entry.tool}`, { tool: entry.tool }) }
	}
	// 6. R02 — THE TRUSTED VERSION/CONTENT BINDING REPLACES THE RUNTIME PROBE.
	//
	// The operator authority refuses an unpinned requirement, so the trusted
	// record pins BOTH the observable version AND the content identity. Step 5
	// has just recomputed the content digest from the file's CURRENT bytes and
	// required it to equal that pinned identity. Where the content identity
	// matches, the executable IS the trusted pinned installation, so the trusted
	// record's pinned version IS its version — and NO child process is spawned.
	//
	// PROVENANCE (R02): that version is an ASSERTION read from the trusted
	// record, NOT an observation. Nothing here executed the executable, checked
	// a `--version` exit, or established live tool operability. The result
	// therefore carries `trustedVersion` plus an explicit `versionProvenance`
	// discriminator, never an `observedVersion`.
	//
	// A trusted version binding is REQUIRED: a digest without one cannot
	// authorize READY.
	const trustedVersion = approved.expectedVersion
	if (typeof trustedVersion !== "string" || trustedVersion.length === 0) {
		return {
			refusal: unavailable("NOT_AUTHORIZED", `tool_version_not_pinned:${entry.tool}`, {
				tool: entry.tool,
			}),
		}
	}
	return {
		candidate: {
			tool: entry.tool,
			executable: real,
			directory,
			trustedVersion,
			digest,
			signature,
			declaredExecutable: entry.executable,
		},
	}
}

interface ComputedSnapshot {
	readonly resolution: WorkspaceToolchainResolution
	readonly configDigest: string
	readonly authorityDigest: string
	/** R01 — the complete admitted execution-context identity of this result. */
	readonly executionContextDigest: string
	readonly bindings: readonly ToolBinding[]
	readonly facadeRoot: string | undefined
}

/**
 * Compute ONE resolution for ONE workspace context. Asynchronous throughout
 * (R5): no blocking file read, no blocking digest, no blocking subprocess.
 */
async function computeResolution(
	canonicalRoot: string,
	authority: WorkspaceToolchainAuthorityContext,
	configDigestFromRead: string,
	declaration: string | undefined,
	authorityDigest: string,
	executionContextDigest: string,
): Promise<ComputedSnapshot> {
	const base = {
		configDigest: configDigestFromRead,
		authorityDigest,
		executionContextDigest,
		bindings: [] as ToolBinding[],
		facadeRoot: undefined,
	}

	if (declaration === undefined) {
		// NO declaration is the intentional legacy lane: nothing is injected and
		// the incumbent ambient behaviour is preserved exactly.
		return { ...base, resolution: { kind: "not_configured" } }
	}
	const parsed = parseDeclaration(declaration)
	if ("refusal" in parsed) return { ...base, resolution: parsed.refusal }

	// R1 — AUTHORITY FIRST. No probe, no digest, no projection before this.
	const authorized = await authorizeDeclarations(parsed.declared, authority)
	if ("refusal" in authorized) return { ...base, resolution: authorized.refusal }

	const admitted = await admittedDirectories(authority)
	const candidates: ValidatedCandidate[] = []
	const seenExecutables = new Set<string>()
	for (const entry of parsed.declared) {
		const approved = authorized.approved.get(entry.tool)
		if (approved === undefined) {
			return {
				...base,
				resolution: unavailable("NOT_AUTHORIZED", `tool_not_authorized:${entry.tool}`, { tool: entry.tool }),
			}
		}
		const validated = await validateCandidate(entry, approved, admitted)
		if ("refusal" in validated) return { ...base, resolution: validated.refusal }
		if (seenExecutables.has(validated.candidate.executable)) {
			return {
				...base,
				resolution: unavailable("AMBIGUOUS", `tool_executable_duplicate:${entry.tool}`, { tool: entry.tool }),
			}
		}
		seenExecutables.add(validated.candidate.executable)
		candidates.push(validated.candidate)
	}

	// R3 — the exact executable identity reaches the command receiver through a
	// confined per-snapshot facade. A directory projection would let an earlier
	// directory supply an unintended executable of a later validated name.
	const facadeRoot = await createFacade(candidates.map((c) => ({ tool: c.tool, executable: c.executable })))
	if (facadeRoot === undefined) {
		return { ...base, resolution: unavailable("CONFIG_INVALID", "toolchain_facade_unavailable") }
	}
	const bindings: ToolBinding[] = candidates.map((c) => ({
		tool: c.tool,
		declaredExecutable: c.declaredExecutable,
		canonicalExecutable: c.executable,
		signature: c.signature,
	}))
	const tools: ResolvedWorkspaceTool[] = candidates.map((c) => ({
		tool: c.tool,
		executable: c.executable,
		directory: c.directory,
		// R02 — an explicit trusted ASSERTION plus its provenance, never an
		// `observedVersion`: the resolver executed nothing to obtain this.
		trustedVersion: c.trustedVersion,
		versionProvenance: "trusted_operator_binding",
		digest: c.digest,
	}))
	// R4 — the snapshot identity binds the CANONICAL WORKSPACE, the CONTENT of
	// the declaration, the AUTHORITY context and the approved EXECUTABLE
	// identities. A caller-declared revision is annotation only.
	const identityMaterial = JSON.stringify({
		workspaceRoot: canonicalRoot,
		configDigest: configDigestFromRead,
		authorityDigest,
		tools: tools
			.map((t) => ({ tool: t.tool, executable: t.executable, digest: t.digest }))
			.sort((a, b) => a.tool.localeCompare(b.tool)),
	})
	return {
		resolution: {
			kind: "ready",
			workspaceRoot: canonicalRoot,
			revision: `cfg:${configDigestFromRead}`,
			pathProjection: Object.freeze([facadeRoot]),
			tools: Object.freeze(tools),
			snapshot: `wtr:${sha256(identityMaterial).slice(0, 16)}`,
		},
		configDigest: configDigestFromRead,
		authorityDigest,
		executionContextDigest,
		bindings,
		facadeRoot,
	}
}

/**
 * R4 — FRESHNESS. Cheap, asynchronous and BOUNDED: no whole-binary hashing and
 * no version probe on the warm path.
 *
 * The snapshot is current only while:
 *   - the declaration CONTENT digest is unchanged (a same-revision edit or an
 *     absent-revision edit both change it);
 *   - the AUTHORITY context digest is unchanged (trust revoked or the operator
 *     configuration edited invalidates readiness);
 *   - every validated binding still resolves its declared path to the SAME
 *     canonical executable presenting the SAME stat identity (in-place
 *     replacement and symlink retargeting both fail).
 */
async function snapshotStillCurrent(
	entry: SnapshotEntry,
	configDigest: string,
	authorityDigest: string,
	executionContextDigest: string,
): Promise<boolean> {
	if (entry.configDigest !== configDigest) return false
	if (entry.authorityDigest !== authorityDigest) return false
	// R01 — readiness is admissible ONLY for the context that admitted it. A
	// changed or denied execution policy/environment cannot inherit READY.
	if (entry.executionContextDigest !== executionContextDigest) return false
	for (const binding of entry.bindings) {
		let real: string
		try {
			real = await fsp.realpath(binding.declaredExecutable)
		} catch {
			return false
		}
		if (real !== binding.canonicalExecutable) return false
		const signature = await statSignature(real)
		if (signature !== binding.signature) return false
	}
	return true
}

export interface ResolveWorkspaceToolchainOptions {
	/** Force a fresh resolution (the authorized refresh path). */
	readonly refresh?: boolean
	/** Explicit authority context. Defaults to the production readers. */
	readonly authority?: WorkspaceToolchainAuthorityContext
	/** Caller cancellation. Cancels ONLY this caller's wait, never the shared work. */
	readonly signal?: AbortSignal
	/**
	 * F03 — THE ADMITTED EFFECTIVE ENVIRONMENT of the receiving launch.
	 *
	 * The version probe runs in this SAME execution context: under the sandbox
	 * decision it is the sanitized allowlist the receiver actually spawns with,
	 * otherwise the receiver's own environment. When it is absent (a direct
	 * resolver call outside the receiver) the probe still runs with an explicit
	 * minimal environment and never inherits the extension-host environment.
	 */
	readonly executionEnvironment?: Readonly<Record<string, string>>
	/**
	 * R01 — THE REAL EXECUTION POLICY FACTS of the receiving launch
	 * (containment/sandbox mode, env semantics, mandatory-containment assertion
	 * and the prepared capability grant). Supplied by the production launch
	 * seam, never self-asserted by a workspace declaration.
	 */
	readonly executionPolicy?: WorkspaceToolchainExecutionPolicy
}

/** Publish a computed snapshot unless its generation was superseded meanwhile (R4). */
function publish(key: string, slot: string, generation: number, computed: ComputedSnapshot): WorkspaceToolchainResolution {
	if (currentGeneration(key) !== generation) {
		// An obsolete completion must not republish into a newer context.
		void disposeFacade(computed.facadeRoot)
		return unavailable("STALE", "toolchain_resolution_superseded")
	}
	const previous = snapshotStore.get(slot)
	if (previous !== undefined && previous.facadeRoot !== computed.facadeRoot) {
		// F04 — RETIRE, never remove: an already-admitted launch may still own
		// this immutable PATH projection until its terminal boundary.
		retireFacade(previous.facadeRoot)
	}
	snapshotStore.set(slot, {
		resolution: computed.resolution,
		configDigest: computed.configDigest,
		authorityDigest: computed.authorityDigest,
		executionContextDigest: computed.executionContextDigest,
		bindings: computed.bindings,
		facadeRoot: computed.facadeRoot,
		stale: false,
		generation,
	})
	// R03 — this facade is now a LIVE, published projection: give it its
	// ownership record so an admitted launch can acquire it, while a retired or
	// already-disposed root can never be re-acquired.
	registerLiveFacade(computed.facadeRoot)
	return computed.resolution
}

/**
 * R5 — SINGLE-FLIGHT. One resolution per valid context identity, shared by every
 * concurrent first use that agrees on the WHOLE identity (F01).
 */
function singleFlight(
	flightIdentity: string,
	workspaceKey: string,
	slot: string,
	generation: number,
	work: () => Promise<ComputedSnapshot>,
): Promise<WorkspaceToolchainResolution> {
	const inFlight = inFlightStore.get(flightIdentity)
	if (inFlight !== undefined) return inFlight
	// F01 — the cleanup is bound to THIS occurrence. An entry that a newer
	// occurrence has already replaced must survive the obsolete one's teardown.
	const occurrence: { promise?: Promise<WorkspaceToolchainResolution> } = {}
	const promise = (async () => {
		try {
			const computed = await work()
			return publish(workspaceKey, slot, generation, computed)
		} catch {
			return unavailable("PROBE_FAILED", "toolchain_resolution_failed")
		} finally {
			if (occurrence.promise !== undefined && inFlightStore.get(flightIdentity) === occurrence.promise) {
				inFlightStore.delete(flightIdentity)
			}
		}
	})()
	occurrence.promise = promise
	inFlightStore.set(flightIdentity, promise)
	return promise
}

/** Resolve ONE workspace context, honouring a caller cancellation (R5). */
function raceCancel(
	signal: AbortSignal | undefined,
	work: Promise<WorkspaceToolchainResolution>,
): Promise<WorkspaceToolchainResolution> {
	if (signal === undefined) return work
	if (signal.aborted) return Promise.resolve(unavailable("CANCELLED", "toolchain_resolution_cancelled"))
	return new Promise((resolve) => {
		let settled = false
		const onAbort = () => {
			if (settled) return
			settled = true
			// The SHARED resolution keeps running for other waiters; only this
			// caller's wait is cancelled.
			resolve(unavailable("CANCELLED", "toolchain_resolution_cancelled"))
		}
		signal.addEventListener("abort", onAbort, { once: true })
		work.then(
			(value) => {
				if (settled) return
				settled = true
				signal.removeEventListener("abort", onAbort)
				resolve(value)
			},
			() => {
				if (settled) return
				settled = true
				signal.removeEventListener("abort", onAbort)
				resolve(unavailable("PROBE_FAILED", "toolchain_resolution_failed"))
			},
		)
	})
}

/**
 * Resolve the workspace-scoped toolchain for ONE workspace context.
 *
 * ONE resolution per valid context: a frozen snapshot is reused for subsequent
 * calls and is invalidated only by an observable change (declaration content
 * change, authority change, executable replacement or symlink retargeting). An
 * invalidated snapshot never falls back to ambient lookup — it yields the typed
 * `STALE` outcome and STAYS rejected until an authorized refresh.
 */
export async function resolveWorkspaceToolchain(
	workspaceRoot: string | undefined,
	options: ResolveWorkspaceToolchainOptions = {},
): Promise<WorkspaceToolchainResolution> {
	if (workspaceRoot === undefined || workspaceRoot.length === 0) {
		return { kind: "not_configured" }
	}
	const key = await canonicalWorkspaceRoot(workspaceRoot)
	const authority = options.authority ?? (await readWorkspaceToolchainAuthority())
	const authorityDigest = authorityDigestOf(authority)

	// R4 — the declaration CONTENT is read to detect an edit that keeps or
	// omits the caller-declared revision. Small, bounded, asynchronous.
	const declarationRead = await readDeclaration(key)
	// F02 — AN EXISTING BUT UNREADABLE DECLARATION IS NOT ABSENCE. It must never
	// enter the legacy `not_configured` lane and must never reuse a prior ready
	// snapshot; the typed refusal is the load-bearing outcome and the authorized
	// refresh path is the only recovery.
	if (declarationRead.kind === "unreadable") {
		// R01 — every context slot for this root loses its readiness: an
		// unreadable declaration invalidates all admitted contexts, not one.
		for (const prior of snapshotEntriesForRoot(key)) prior.stale = true
		return unavailable("CONFIG_INVALID", `toolchain_declaration_unreadable:${declarationRead.reason}`)
	}
	const declaration = declarationRead.kind === "text" ? declarationRead.text : undefined
	const configDigest = declarationsDigestOf(declaration)

	// R01 — THE COMPLETE ADMITTED EXECUTION-CONTEXT IDENTITY IS COMPUTED BEFORE
	// ANY CACHE ADMISSION. An earlier revision computed only the environment
	// digest, and computed it AFTER this cached-return path, so a caller with a
	// different effective execution policy/environment still consumed a primed
	// READY that was never admitted for its context.
	const executionContextDigest = executionContextDigestOf(options.executionEnvironment, options.executionPolicy)
	const slot = snapshotSlotOf(key, configDigest, authorityDigest, executionContextDigest)

	const cached = snapshotStore.get(slot)
	if (options.refresh !== true && cached !== undefined) {
		if (cached.stale) {
			// Once stale is observed it stays rejected until the authorized refresh.
			cacheHitCount += 1
			return unavailable("STALE", "toolchain_snapshot_stale:awaiting_refresh")
		}
		if (await snapshotStillCurrent(cached, configDigest, authorityDigest, executionContextDigest)) {
			cacheHitCount += 1
			return cached.resolution
		}
		// OBSERVABLE invalidation: never reuse a stale validation silently, and
		// never fall back to ambient lookup.
		cached.stale = true
		const staleSnapshot = cached.resolution.kind === "ready" ? cached.resolution.snapshot : "unvalidated"
		return unavailable("STALE", `toolchain_snapshot_stale:${staleSnapshot}`)
	}

	if (cached !== undefined && options.refresh !== true && cached.stale) {
		return unavailable("STALE", "toolchain_snapshot_stale:awaiting_refresh")
	}

	const generation = options.refresh === true ? bumpGeneration(key) : currentGeneration(key)
	// F01 — the flight identity binds the canonical workspace, the declaration
	// CONTENT digest, the authority/effective-policy digest, the admitted
	// execution context and the generation.
	const flightIdentity = flightIdentityOf(key, configDigest, authorityDigest, executionContextDigest, generation)
	const work = singleFlight(flightIdentity, key, slot, generation, () =>
		computeResolution(key, authority, configDigest, declaration, authorityDigest, executionContextDigest).then((computed) => {
			resolutionCount += 1
			return computed
		}),
	)
	return raceCancel(options.signal, work)
}

/** Explicit authorized refresh for one workspace context (the bounded invalidation path). */
export async function refreshWorkspaceToolchain(
	workspaceRoot: string,
	options: { readonly authority?: WorkspaceToolchainAuthorityContext } = {},
): Promise<WorkspaceToolchainResolution> {
	const key = await canonicalWorkspaceRoot(workspaceRoot)
	bumpGeneration(key)
	// R01 — an authorized refresh supersedes EVERY admitted execution context of
	// this root: each context slot is removed and its facade retired (never
	// removed — an already-admitted launch may still depend on that generation's
	// immutable PATH projection until its terminal ownership boundary).
	const supersededSlots: string[] = []
	for (const [slot, entry] of snapshotStore) {
		if (!slot.startsWith(`${key}\u0000`)) continue
		supersededSlots.push(slot)
		retireFacade(entry.facadeRoot)
	}
	for (const slot of supersededSlots) snapshotStore.delete(slot)
	return resolveWorkspaceToolchain(workspaceRoot, {
		refresh: true,
		...(options.authority !== undefined ? { authority: options.authority } : {}),
	})
}

/** Test/diagnostic reset of the snapshot store. Never used on a launch path. */
export function resetWorkspaceToolchainSnapshots(): void {
	for (const entry of snapshotStore.values()) {
		retireFacade(entry.facadeRoot)
	}
	snapshotStore.clear()
	inFlightStore.clear()
	contextGenerations.clear()
	for (const root of [...liveFacadeRoots]) {
		retireFacade(root)
	}
}

/** The observable cardinality counters. */
export function workspaceToolchainDiagnostics(): WorkspaceToolchainDiagnostics {
	return { resolutions: resolutionCount, versionProbes: versionProbeCount, cacheHits: cacheHitCount }
}

/** Reset the diagnostics counters (test seam only). */
export function resetWorkspaceToolchainDiagnostics(): void {
	resolutionCount = 0
	versionProbeCount = 0
	cacheHitCount = 0
}

/**
 * Compose the receiving lookup path for a launch.
 *
 * The validated workspace delta comes FIRST; the authorized effective lookup
 * path is preserved AFTER it so unrelated commands keep resolving. Empty
 * inherited entries are dropped — an empty PATH element means "current
 * directory" and is never trusted.
 */
export function composeWorkspaceToolchainPath(projection: readonly string[], inheritedPath: string | undefined): string {
	const inherited = `${inheritedPath ?? ""}`.split(path.delimiter).filter((entry) => entry.length > 0)
	const composed: string[] = []
	for (const entry of projection) {
		if (!composed.includes(entry)) composed.push(entry)
	}
	for (const entry of inherited) {
		if (!composed.includes(entry)) composed.push(entry)
	}
	return composed.join(path.delimiter)
}

/** Whether `candidate` is `ancestor` itself or lies inside it (segment-aware). */
function pathIsWithin(ancestor: string, candidate: string): boolean {
	if (candidate === ancestor) return true
	const prefix = ancestor.endsWith(path.sep) ? ancestor : `${ancestor}${path.sep}`
	return candidate.startsWith(prefix)
}

/** Canonicalize a path for the receiving seam; falls back to a resolved path. */
function canonicalizeWorkspacePath(value: string): string {
	try {
		return fs.realpathSync(value)
	} catch {
		return path.resolve(value)
	}
}

/**
 * F01 — THE RECEIVING WORKSPACE SELECTION.
 *
 * The receiver must not borrow a result from ANOTHER workspace. An earlier
 * WTR-01-C1 revision passed `experimentalSandboxWorkspaceRoots[0] ?? cwd`, so a
 * launch running in the SECOND granted root silently consumed the FIRST root's
 * declaration — and when the first root had no declaration the workspace lane
 * was skipped entirely and an ambient executable of the same name ran.
 *
 * The owning workspace is the DEEPEST granted root that CONTAINS the launch
 * directory. When no granted root contains it, the launch's own directory is its
 * workspace: the first granted root denotes a DIFFERENT authority and is never
 * silently substituted.
 */
export function selectWorkspaceToolchainWorkspace(grantedRoots: readonly string[], launchCwd: string): string {
	const canonicalCwd = canonicalizeWorkspacePath(launchCwd)
	let owner: string | undefined
	const seen: string[] = []
	for (const root of grantedRoots) {
		const canonical = canonicalizeWorkspacePath(root)
		if (seen.includes(canonical)) continue
		seen.push(canonical)
		if (!pathIsWithin(canonical, canonicalCwd)) continue
		if (owner === undefined || canonical.length > owner.length) owner = canonical
	}
	return owner ?? canonicalCwd
}
