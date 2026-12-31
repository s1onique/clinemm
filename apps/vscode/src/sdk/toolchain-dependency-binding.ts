/**
 * ACT-CLINEMM-TDI-01-DETERMINISTIC-TOOLCHAIN-INJECTION-AND-EXECUTION-CONTEXT-PARITY-01
 *
 * THE HOST-OWNED TOOLCHAIN DEPENDENCY BINDING.
 *
 * WHY IT EXISTS
 * -------------
 * `execution-context-binding.ts` gives an effective launch ENVIRONMENT an
 * opaque identity, but it never delivered anything to the managed command
 * launch: the Seatbelt backend materialized the child env from its OWN parent
 * env view, so a toolchain the host gate resolved was invisible to the
 * ordinary admitted child (RCT-01-C2-C1-C6).
 *
 * This module is the smallest host-owned seam that binds a CONFIGURED
 * TOOLCHAIN SELECTION to a resolved projection the backend can consume:
 *
 *   - ONE resolution per provider instance, frozen and memoised;
 *   - DETERMINISTIC outcomes: `resolved` or an explicit `unavailable` with a
 *     bounded reason token (`tool_missing`, `tool_ambiguous`,
 *     `tool_not_executable`) — never a silent ambient fallback;
 *   - LOOKUP ONLY: the resolution confers no execution, filesystem, network or
 *     network authority. It states WHICH admitted directories a child lookup
 *     must resolve through.
 *
 * WHAT IT IS NOT
 * --------------
 * No diagnostic, no command registry, no package manager, no downloader, no
 * PATH scan and no arbitrary executable path. The selection is supplied by the
 * HOST; nothing here is model-controlled.
 */

import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as path from "node:path"

/**
 * One host-required tool identity. The name is matched exactly, no globbing.
 *
 * ACT-CLINEMM-TDI-01-C1 (P0.2): a NAME is not an identity. `expectedVersion`
 * pins the EXACT observable version the host requires. When it is present the
 * candidate must match it exactly or the requirement is refused with
 * `tool_identity_mismatch`. When it is ABSENT the requirement is an explicitly
 * UNPINNED name-only lookup (the legacy shape) — reported as such in the
 * binding evidence rather than silently treated as verified identity.
 */
export interface ToolchainRequirement {
	readonly tool: string
	/** Exact required version identity (e.g. "v22.11.0", "1.4.2"). */
	readonly expectedVersion?: string
}

/** The HOST-OWNED trusted toolchain selection. Never model-supplied. */
export interface HostToolchainSelection {
	/**
	 * Stable identity/revision of THIS trusted configuration. When the host
	 * supplies it, a change of revision invalidates any previously bound
	 * snapshot. When absent, a deterministic revision is derived from the
	 * frozen selection content so the binding still has a stable identity.
	 */
	readonly configurationRevision?: string
	/**
	 * The host-admitted canonical executable directories, in lookup order.
	 * These are the ONLY directories a child lookup resolves through.
	 */
	readonly pathProjection: readonly string[]
	/** The tool identities the host requires to be resolvable. NONEMPTY. */
	readonly required: readonly ToolchainRequirement[]
}

/** A resolved, frozen toolchain binding. */
export interface ResolvedToolchainBinding {
	readonly kind: "resolved"
	/** Opaque, non-secret-bearing identity of this binding. */
	readonly binding: string
	/** The FROZEN projection consumed by the launch as-is. */
	readonly pathProjection: readonly string[]
}

/** An explicit resolution failure. Never usable. */
export interface UnavailableToolchainBinding {
	readonly kind: "unavailable"
	/** Bounded, non-sensitive reason token. Never a raw path. */
	readonly reason: string
}

export type ToolchainBindingResolution = ResolvedToolchainBinding | UnavailableToolchainBinding

/** The host-owned provider the command launch consumes. */
export interface HostToolchainBindingProvider {
	/** Resolve (once) the toolchain binding for this provider. */
	readonly resolve: () => ToolchainBindingResolution
}

let nextBindingId = 0

function mintToolchainBinding(): string {
	nextBindingId += 1
	return `tb:${nextBindingId}`
}

/** Whether a path is an existing executable regular file. */
function isExecutableFile(file: string): boolean {
	try {
		const stats = fs.statSync(file)
		if (!stats.isFile()) return false
		fs.accessSync(file, fs.constants.X_OK)
		return true
	} catch {
		return false
	}
}

/**
 * A POSIX PATH element must be a nonempty ABSOLUTE path that contains no
 * separator inside itself (a colon would inject an extra lookup directory).
 */
function projectionEntryProblem(entry: unknown): string | undefined {
	if (typeof entry !== "string" || entry.length === 0) return "toolchain_projection_entry_invalid"
	if (entry.includes(":")) return "toolchain_projection_entry_separator"
	if (entry.includes("\0")) return "toolchain_projection_entry_control"
	if (!path.isAbsolute(entry)) return "toolchain_projection_entry_not_absolute"
	return undefined
}

/**
 * BOUNDED trust observation for a path the managed subject could replace.
 *
 * A world-writable bit is a BOUNDED check, not proof of immutability: the
 * central case (a directory owned by the managed subject but not
 * world-writable) is out of scope for this observation and is reported as an
 * explicit external premise rather than claimed as established.
 */
function isWorldWritable(target: string): boolean {
	try {
		const stats = fs.statSync(target)
		return (stats.mode & 0o002) !== 0
	} catch {
		return true
	}
}

/** Whether the path or any ancestor of it is world-writable. */
function hasWorldWritableAncestor(target: string): boolean {
	let current = path.resolve(target)
	for (;;) {
		if (isWorldWritable(current)) return true
		const parent = path.dirname(current)
		if (parent === current) return false
		current = parent
	}
}

/**
 * A FIXED, ADMITTED version probe. It is executed ONLY after the candidate has
 * passed the identity/trust checks — never on an untrusted path.
 */
function probeVersion(executable: string): string | undefined {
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

/** The observed (dev, ino, size, mtime, mode) identity of an executable. */
function statSignature(file: string): string | undefined {
	try {
		const stats = fs.statSync(file)
		return `${stats.dev}:${stats.ino}:${stats.size}:${stats.mtimeMs}:${stats.mode}`
	} catch {
		return undefined
	}
}

interface BoundTool {
	readonly tool: string
	readonly executable: string
	readonly observedVersion: string | undefined
	readonly pinned: boolean
	readonly signature: string
}

/**
 * Create the host-owned toolchain binding provider.
 *
 * ACT-CLINEMM-TDI-01-C1 (P0.2) — THE FAIL-CLOSED CONTRACT.
 *
 * The host's selection is SNAPSHOT at admission and never re-read. A binding
 * qualifies ONLY when: the required inventory is NONEMPTY; the projection is
 * NONEMPTY, canonical and trusted; every required tool resolves to exactly ONE
 * trusted executable identity; and every pinned expected version matches the
 * observed version. Anything else is an EXPLICIT `unavailable` with a bounded
 * reason token — never a silent fallback to ambient lookup, and never a
 * defaulted success.
 *
 * FRESHNESS: a previously bound snapshot is reused only for the SAME
 * configuration revision AND while every bound executable still presents its
 * recorded stat identity. An observed change or a missing executable invalidates
 * the snapshot and forces a re-resolution (which fails closed).
 */
export function createHostToolchainBindingProvider(selection: HostToolchainSelection): HostToolchainBindingProvider {
	// SNAPSHOT (freeze) the host's selection at admission.
	const frozenProjection: readonly string[] = Array.isArray(selection.pathProjection) ? [...selection.pathProjection] : []
	const frozenRequired: readonly ToolchainRequirement[] = Array.isArray(selection.required)
		? selection.required.map((r) => ({ ...r }))
		: []
	const declaredRevision =
		typeof selection.configurationRevision === "string" && selection.configurationRevision.length > 0
			? selection.configurationRevision
			: undefined
	const revision =
		declaredRevision ??
		`derived:${frozenProjection.join("|")}#${frozenRequired.map((r) => `${r.tool}@${r.expectedVersion ?? "*"}`).join(",")}`

	let cached:
		| { readonly binding: ResolvedToolchainBinding; readonly tools: readonly BoundTool[]; readonly revision: string }
		| undefined

	const compute = (): {
		readonly resolution: ToolchainBindingResolution
		readonly tools?: readonly BoundTool[]
	} => {
		// 1. NONEMPTY required inventory. An empty inventory can never qualify.
		if (frozenRequired.length === 0) {
			return { resolution: { kind: "unavailable", reason: "toolchain_required_inventory_empty" } }
		}
		// 2. NONEMPTY, canonical, separator-free projection.
		if (frozenProjection.length === 0) {
			return { resolution: { kind: "unavailable", reason: "toolchain_projection_empty" } }
		}
		const canonical: string[] = []
		for (const entry of frozenProjection) {
			const problem = projectionEntryProblem(entry)
			if (problem !== undefined) return { resolution: { kind: "unavailable", reason: problem } }
			let real: string
			try {
				real = fs.realpathSync(entry)
			} catch {
				return { resolution: { kind: "unavailable", reason: "toolchain_projection_entry_missing" } }
			}
			if (!fs.statSync(real).isDirectory()) {
				return { resolution: { kind: "unavailable", reason: "toolchain_projection_entry_not_directory" } }
			}
			if (canonical.includes(real)) {
				return { resolution: { kind: "unavailable", reason: "toolchain_projection_entry_duplicate" } }
			}
			canonical.push(real)
		}
		// 3. TRUST of the admitted lookup directories.
		for (const dir of canonical) {
			if (hasWorldWritableAncestor(dir)) {
				return { resolution: { kind: "unavailable", reason: "toolchain_projection_directory_untrusted" } }
			}
		}
		// 4. Exactly ONE trusted executable identity per required tool.
		const tools: BoundTool[] = []
		for (const requirement of frozenRequired) {
			const matches = canonical.filter((dir) => isExecutableFile(path.join(dir, requirement.tool)))
			if (matches.length === 0) {
				return { resolution: { kind: "unavailable", reason: `tool_missing:${requirement.tool}` } }
			}
			if (matches.length > 1) {
				return { resolution: { kind: "unavailable", reason: `tool_ambiguous:${requirement.tool}` } }
			}
			let real: string
			try {
				real = fs.realpathSync(path.join(matches[0], requirement.tool))
			} catch {
				return { resolution: { kind: "unavailable", reason: `tool_missing:${requirement.tool}` } }
			}
			if (isWorldWritable(real)) {
				return { resolution: { kind: "unavailable", reason: `tool_untrusted:${requirement.tool}` } }
			}
			// 5. The fixed, admitted version probe — ONLY after identity/trust.
			const observed = probeVersion(real)
			const pinned = typeof requirement.expectedVersion === "string" && requirement.expectedVersion.length > 0
			if (pinned) {
				if (observed === undefined) {
					return {
						resolution: { kind: "unavailable", reason: `tool_version_unobservable:${requirement.tool}` },
					}
				}
				if (observed !== requirement.expectedVersion) {
					return { resolution: { kind: "unavailable", reason: `tool_identity_mismatch:${requirement.tool}` } }
				}
			}
			const signature = statSignature(real)
			if (signature === undefined) {
				return { resolution: { kind: "unavailable", reason: `tool_missing:${requirement.tool}` } }
			}
			tools.push({ tool: requirement.tool, executable: real, observedVersion: observed, pinned, signature })
		}
		return {
			resolution: {
				kind: "resolved",
				binding: mintToolchainBinding(),
				pathProjection: Object.freeze(canonical),
			},
			tools,
		}
	}

	return {
		resolve: () => {
			// FAIL-CLOSED FRESHNESS: reuse the bound snapshot only for the SAME
			// revision AND while every bound executable still presents its
			// recorded stat identity. Any observed change (or a missing
			// executable) invalidates the snapshot and the selection is
			// re-resolved — which fails closed rather than reusing stale
			// authority.
			if (cached !== undefined && cached.revision === revision) {
				const stillCurrent = cached.tools.every((tool) => statSignature(tool.executable) === tool.signature)
				if (stillCurrent) return cached.binding
				cached = undefined
			}
			const computed = compute()
			if (computed.resolution.kind === "resolved" && computed.tools !== undefined) {
				cached = { binding: computed.resolution, tools: computed.tools, revision }
			}
			return computed.resolution
		},
	}
}
