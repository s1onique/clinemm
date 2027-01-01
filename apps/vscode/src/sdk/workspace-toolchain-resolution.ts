/**
 * ACT-CLINEMM-WTR-01-DETERMINISTIC-WORKSPACE-TOOLCHAIN-RESOLUTION-01
 *
 * THE WORKSPACE-SCOPED TOOLCHAIN SNAPSHOT.
 *
 * WHY IT EXISTS
 * -------------
 * W1 established the causal seam: `buildShellProcess`
 * (`sdk/packages/core/src/extensions/tools/executors/bash.ts`) hands an ordinary
 * managed child `{ ...stripBashStartupEnvFromParent(process.env), ...config.env }`,
 * so the child's ONLY lookup path is the extension host's own `PATH`. Nothing on
 * that route resolved a WORKSPACE-scoped toolchain, so when the host `PATH`
 * omitted the operator's tool directories every managed command lost the
 * toolchain and the MODEL was forced to become the toolchain resolver.
 *
 * The incumbent TDI-01 resolver (`toolchain-dependency-binding.ts`) is
 * fail-closed and identity-pinned, but it is gated behind a HOST-level,
 * workspace-agnostic selector and its projection never reaches the ordinary
 * overlay lane. This module REUSES the incumbent semantics — explicit trusted
 * selection, absolute-path validation, trust checks, fail-closed typed outcomes,
 * one memoised resolution per context, fail-closed freshness — and adds the two
 * things that were missing: WORKSPACE SCOPING and an explicit receiving
 * environment delta for the launch seam.
 *
 * THE CONTRACT (declarative, machine-local, GIT-IGNORED)
 * ------------------------------------------------------
 * `<workspaceRoot>/.cline-toolchain.local.json`
 *
 *   {
 *     "configurationRevision": "local:my-host-1",           // optional
 *     "required": ["node", "bun"],                          // optional
 *     "tools": [
 *       { "tool": "node", "executable": "/abs/path/node", "expectedVersion": "v26.0.0" }
 *     ]
 *   }
 *
 * Every declared tool MUST name an ABSOLUTE `executable` and an exact
 * `expectedVersion`. There is NO PATH search, NO default location, NO globbing
 * and NO package installation: an undeclared or unvalidated tool is never
 * injected, and a malformed, inaccessible or mismatched selection is an explicit
 * typed failure rather than a silent substitution.
 *
 * WHAT IT IS NOT
 * --------------
 * No execution authority, no sandbox grant, no trust decision, no PATH scan, no
 * download, no ambient `process.env.PATH` mutation and no global state. It
 * states WHICH validated directories a workspace-declared toolchain occupies.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"

/** The workspace-local, machine-specific, git-ignored declaration file. */
export const WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME = ".cline-toolchain.local.json"

/** Bounded, non-sensitive failure codes (the R5 semantic outcomes). */
export type WorkspaceToolchainFailureCode =
	| "CONFIG_INVALID"
	| "AMBIGUOUS"
	| "REQUIRED_TOOL_NOT_CONFIGURED"
	| "NOT_FOUND"
	| "NOT_EXECUTABLE"
	| "VERSION_OR_IDENTITY_MISMATCH"
	| "UNTRUSTED"
	| "STALE"

/** One VALIDATED tool identity. */
export interface ResolvedWorkspaceTool {
	readonly tool: string
	/** The canonical (realpath) executable that was validated. */
	readonly executable: string
	/** The canonical directory this tool occupies — the lookup delta. */
	readonly directory: string
	readonly observedVersion: string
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
	/** Deterministic revision of the configuration content. */
	readonly revision: string
	/**
	 * The ORDERED, de-duplicated canonical tool directories: the lookup delta.
	 * It is a DELTA only — the receiving seam composes it with the authorized
	 * effective lookup path, so unrelated commands keep working.
	 */
	readonly pathProjection: readonly string[]
	readonly tools: readonly ResolvedWorkspaceTool[]
	/** Opaque identity of this snapshot (workspace + revision). */
	readonly snapshot: string
}

export type WorkspaceToolchainResolution =
	| { readonly kind: "not_configured" }
	| WorkspaceToolchainReady
	| WorkspaceToolchainUnavailable

/** Observable resolver work — the Q04 cardinality seam. */
export interface WorkspaceToolchainDiagnostics {
	/** Cold resolutions actually computed (cache misses). */
	readonly resolutions: number
	/** `--version` probes actually executed. */
	readonly versionProbes: number
	/** Resolutions served from the frozen snapshot. */
	readonly cacheHits: number
}

let resolutionCount = 0
let versionProbeCount = 0
let cacheHitCount = 0

/** Snapshot store, keyed by canonical workspace root. */
const snapshotStore = new Map<string, WorkspaceToolchainResolution>()

const REOPEN_BY_CODE: Readonly<Record<WorkspaceToolchainFailureCode, string>> = Object.freeze({
	CONFIG_INVALID: "correct the workspace-local toolchain declaration and refresh the workspace runtime",
	AMBIGUOUS: "declare each tool exactly once with one unambiguous absolute executable",
	REQUIRED_TOOL_NOT_CONFIGURED: "declare the required tool in the workspace-local toolchain declaration",
	NOT_FOUND: "correct the declared absolute executable path (the file does not exist)",
	NOT_EXECUTABLE: "point the declaration at an executable regular file for this user",
	VERSION_OR_IDENTITY_MISMATCH: "select the declared tool version or update the pinned expectedVersion",
	UNTRUSTED: "select a tool that is not world-writable",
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

function isWorldWritable(target: string): boolean {
	try {
		return (fs.statSync(target).mode & 0o002) !== 0
	} catch {
		return true
	}
}

function isExecutableRegularFile(file: string): boolean {
	try {
		const stats = fs.statSync(file)
		if (!stats.isFile()) return false
		fs.accessSync(file, fs.constants.X_OK)
		return true
	} catch {
		return false
	}
}

/** The FIXED version probe, executed ONLY after the candidate passed validation. */
function probeVersion(executable: string): string | undefined {
	versionProbeCount += 1
	try {
		const out = execFileSync(executable, ["--version"], {
			timeout: 5_000,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		})
		const first = `${out}`.split("\n")[0]?.trim() ?? ""
		return first.length > 0 ? first : undefined
	} catch {
		return undefined
	}
}

function executableDigest(file: string): string | undefined {
	try {
		return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
	} catch {
		return undefined
	}
}

/** The canonical workspace identity this snapshot belongs to. */
function canonicalWorkspaceRoot(workspaceRoot: string): string {
	try {
		return fs.realpathSync(workspaceRoot)
	} catch {
		return path.resolve(workspaceRoot)
	}
}

interface DeclaredTool {
	readonly tool: string
	readonly executable: string
	readonly expectedVersion: string
}

/**
 * Resolve ONE workspace context from its declaration. Deterministic, synchronous
 * and free of ambient lookup: the declared absolute paths are the only
 * candidates.
 */
function computeResolution(workspaceRoot: string): WorkspaceToolchainResolution {
	const canonicalRoot = canonicalWorkspaceRoot(workspaceRoot)
	const configPath = path.join(canonicalRoot, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME)

	let text: string
	try {
		text = fs.readFileSync(configPath, "utf8")
	} catch {
		// NO declaration is the intentional legacy lane: nothing is injected and
		// the incumbent ambient behaviour is preserved exactly (Q08).
		return { kind: "not_configured" }
	}

	let parsed: unknown
	try {
		parsed = JSON.parse(text) as unknown
	} catch {
		return unavailable("CONFIG_INVALID", "toolchain_configuration_malformed")
	}
	if (!isRecord(parsed)) {
		return unavailable("CONFIG_INVALID", "toolchain_configuration_not_an_object")
	}

	const toolsRaw = parsed.tools
	if (!Array.isArray(toolsRaw) || toolsRaw.length === 0) {
		return unavailable("CONFIG_INVALID", "toolchain_tools_invalid")
	}

	const declared: DeclaredTool[] = []
	const seenTools = new Set<string>()
	for (const entry of toolsRaw) {
		if (!isRecord(entry)) {
			return unavailable("CONFIG_INVALID", "toolchain_tool_entry_invalid")
		}
		const tool = nonEmptyString(entry.tool)
		if (tool === undefined) {
			return unavailable("CONFIG_INVALID", "toolchain_tool_name_invalid")
		}
		if (seenTools.has(tool)) {
			return unavailable("AMBIGUOUS", `tool_declared_twice:${tool}`, { tool })
		}
		seenTools.add(tool)

		const executable = nonEmptyString(entry.executable)
		if (executable === undefined) {
			return unavailable("CONFIG_INVALID", `tool_executable_invalid:${tool}`, { tool })
		}
		const entryProblem = projectionEntryProblem(executable)
		if (entryProblem !== undefined) {
			return unavailable("CONFIG_INVALID", `tool_executable_${entryProblem}:${tool}`, { tool })
		}
		// FAIL CLOSED: an unpinned declaration is refused rather than handed to
		// the launch as a merely declarative (unverified) requirement.
		const expectedVersion = nonEmptyString(entry.expectedVersion)
		if (expectedVersion === undefined) {
			return unavailable("CONFIG_INVALID", `tool_requirement_unpinned:${tool}`, { tool })
		}
		declared.push({ tool, executable, expectedVersion })
	}

	const requiredRaw = parsed.required
	const requiredTools: string[] = []
	if (requiredRaw !== undefined) {
		if (!Array.isArray(requiredRaw)) {
			return unavailable("CONFIG_INVALID", "toolchain_required_invalid")
		}
		for (const entry of requiredRaw) {
			const tool = nonEmptyString(entry)
			if (tool === undefined) {
				return unavailable("CONFIG_INVALID", "toolchain_required_entry_invalid")
			}
			requiredTools.push(tool)
		}
	}
	for (const tool of requiredTools) {
		if (!seenTools.has(tool)) {
			return unavailable("REQUIRED_TOOL_NOT_CONFIGURED", `required_tool_not_configured:${tool}`, { tool })
		}
	}

	// VALIDATE every declared tool. No candidate substitution is ever attempted.
	const tools: ResolvedWorkspaceTool[] = []
	const seenExecutables = new Set<string>()
	for (const entry of declared) {
		let real: string
		try {
			real = fs.realpathSync(entry.executable)
		} catch {
			return unavailable("NOT_FOUND", `tool_not_found:${entry.tool}`, {
				tool: entry.tool,
				required: entry.expectedVersion,
			})
		}
		if (!isExecutableRegularFile(real)) {
			return unavailable("NOT_EXECUTABLE", `tool_not_executable:${entry.tool}`, {
				tool: entry.tool,
				required: entry.expectedVersion,
			})
		}
		if (isWorldWritable(real)) {
			return unavailable("UNTRUSTED", `tool_untrusted:${entry.tool}`, { tool: entry.tool })
		}
		const directory = path.dirname(real)
		if (isWorldWritable(directory)) {
			return unavailable("UNTRUSTED", `tool_directory_untrusted:${entry.tool}`, { tool: entry.tool })
		}
		if (seenExecutables.has(real)) {
			return unavailable("AMBIGUOUS", `tool_executable_duplicate:${entry.tool}`, { tool: entry.tool })
		}
		seenExecutables.add(real)

		// The FIXED probe, only after the candidate passed every static check.
		const observed = probeVersion(real)
		if (observed === undefined) {
			return unavailable("VERSION_OR_IDENTITY_MISMATCH", `tool_version_unobservable:${entry.tool}`, {
				tool: entry.tool,
				required: entry.expectedVersion,
			})
		}
		if (observed !== entry.expectedVersion) {
			return unavailable("VERSION_OR_IDENTITY_MISMATCH", `tool_identity_mismatch:${entry.tool}`, {
				tool: entry.tool,
				required: entry.expectedVersion,
				observed,
			})
		}
		const digest = executableDigest(real)
		if (digest === undefined) {
			return unavailable("NOT_FOUND", `tool_unreadable:${entry.tool}`, { tool: entry.tool })
		}
		tools.push({ tool: entry.tool, executable: real, directory, observedVersion: observed, digest })
	}

	// DETERMINISTIC, de-duplicated lookup delta in DECLARATION order.
	const projection: string[] = []
	for (const tool of tools) {
		if (!projection.includes(tool.directory)) projection.push(tool.directory)
	}

	const declaredRevision = nonEmptyString(parsed.configurationRevision)
	const material = JSON.stringify({ tools: declared, required: requiredTools })
	const revision = declaredRevision ?? `cfg:${createHash("sha256").update(material).digest("hex").slice(0, 16)}`
	const snapshot = `wtr:${createHash("sha256").update(`${canonicalRoot}\u0000${revision}`).digest("hex").slice(0, 16)}`

	return {
		kind: "ready",
		workspaceRoot: canonicalRoot,
		revision,
		pathProjection: Object.freeze(projection),
		tools: Object.freeze(tools),
		snapshot,
	}
}

/**
 * Bounded freshness (R4). A frozen snapshot stays valid while the declaration
 * revision is unchanged AND every validated executable still exists and is
 * executable at its canonical path. No hashing and no version probe on the warm
 * path — an observed change invalidates the snapshot instead of being silently
 * reused.
 */
function snapshotStillCurrent(entry: WorkspaceToolchainReady): boolean {
	const configPath = path.join(entry.workspaceRoot, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME)
	let text: string
	try {
		text = fs.readFileSync(configPath, "utf8")
	} catch {
		return false
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(text) as unknown
	} catch {
		return false
	}
	if (!isRecord(parsed)) return false
	const declaredRevision = nonEmptyString(parsed.configurationRevision)
	if (declaredRevision !== undefined && declaredRevision !== entry.revision) return false
	return entry.tools.every((tool) => isExecutableRegularFile(tool.executable))
}

/**
 * Resolve the workspace-scoped toolchain for ONE workspace context.
 *
 * ONE resolution per valid context: a frozen snapshot is reused for subsequent
 * calls and is invalidated only by an observable change (declaration revision
 * change or a validated executable disappearing). An invalidated snapshot never
 * falls back to ambient lookup — it yields the typed `STALE` outcome.
 */
export function resolveWorkspaceToolchain(
	workspaceRoot: string | undefined,
	options: { readonly refresh?: boolean } = {},
): WorkspaceToolchainResolution {
	if (workspaceRoot === undefined || workspaceRoot.length === 0) {
		return { kind: "not_configured" }
	}
	const key = canonicalWorkspaceRoot(workspaceRoot)
	const cached = snapshotStore.get(key)
	if (cached !== undefined && options.refresh !== true) {
		if (cached.kind === "unavailable") {
			// A typed failure is NOT re-attempted on every launch: it stays the
			// bounded, actionable outcome until an explicit refresh.
			cacheHitCount += 1
			return cached
		}
		if (cached.kind === "not_configured") {
			cacheHitCount += 1
			return cached
		}
		if (snapshotStillCurrent(cached)) {
			cacheHitCount += 1
			return cached
		}
		// OBSERVABLE invalidation: never reuse a stale validation silently.
		snapshotStore.delete(key)
		return unavailable("STALE", `toolchain_snapshot_stale:${cached.snapshot}`)
	}

	resolutionCount += 1
	const resolution = computeResolution(key)
	snapshotStore.set(key, resolution)
	return resolution
}

/** Explicit refresh for one workspace context (the bounded invalidation path). */
export function refreshWorkspaceToolchain(workspaceRoot: string): WorkspaceToolchainResolution {
	snapshotStore.delete(canonicalWorkspaceRoot(workspaceRoot))
	return resolveWorkspaceToolchain(workspaceRoot, { refresh: true })
}

/** Test/diagnostic reset of the snapshot store. Never used on a launch path. */
export function resetWorkspaceToolchainSnapshots(): void {
	snapshotStore.clear()
}

/** The observable cardinality counters (Q04). */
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
 * The validated workspace delta comes FIRST, in declaration order; the
 * authorized effective lookup path is preserved AFTER it so unrelated commands
 * keep resolving (Q08). Empty inherited entries are dropped — an empty PATH
 * element means "current directory" and is never trusted.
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
