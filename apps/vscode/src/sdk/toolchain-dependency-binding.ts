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

import * as fs from "node:fs"

/** One host-required tool identity. The name is matched exactly, no globbing. */
export interface ToolchainRequirement {
	readonly tool: string
}

/** The HOST-OWNED trusted toolchain selection. Never model-supplied. */
export interface HostToolchainSelection {
	/**
	 * The host-admitted canonical executable directories, in lookup order.
	 * These are the ONLY directories a child lookup resolves through.
	 */
	readonly pathProjection: readonly string[]
	/** The tool identities the host requires to be resolvable. */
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
 * Create the host-owned toolchain binding provider.
 *
 * Resolution is performed ONCE per provider instance and then memoised, so the
 * binding and the launch always describe the same projection. A selection whose
 * required tools do not resolve deterministically is an EXPLICIT `unavailable`
 * outcome — never a silent fallback to the ambient environment.
 */
export function createHostToolchainBindingProvider(selection: HostToolchainSelection): HostToolchainBindingProvider {
	let memo: ToolchainBindingResolution | undefined
	return {
		resolve: () => {
			if (memo !== undefined) return memo
			const projection: string[] = []
			for (const entry of selection.pathProjection) {
				if (typeof entry !== "string" || entry.length === 0) {
					memo = { kind: "unavailable", reason: "toolchain_projection_entry_invalid" }
					return memo
				}
				projection.push(entry)
			}
			// Every required identity must resolve UNIQUELY inside the admitted
			// projection. Zero matches = missing. Two or more matches of the same
			// name in different directories = ambiguous (a shadowing risk, so it
			// is refused rather than silently ordered).
			for (const requirement of selection.required) {
				const matches = projection.filter((dir) => isExecutableFile(`${dir}/${requirement.tool}`))
				if (matches.length === 0) {
					memo = { kind: "unavailable", reason: `tool_missing:${requirement.tool}` }
					return memo
				}
				if (matches.length > 1) {
					memo = { kind: "unavailable", reason: `tool_ambiguous:${requirement.tool}` }
					return memo
				}
			}
			memo = {
				kind: "resolved",
				binding: mintToolchainBinding(),
				pathProjection: Object.freeze(projection),
			}
			return memo
		},
	}
}
