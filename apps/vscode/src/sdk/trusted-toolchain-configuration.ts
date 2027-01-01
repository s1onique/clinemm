/**
 * ACT-CLINEMM-TDI-01-C3-PRODUCTION-COMPOSITION-AND-NATIVE-QUALIFICATION-CLOSURE-01.
 *
 * THE HOST-OWNED TRUSTED TOOLCHAIN CONFIGURATION ORIGIN.
 *
 * WHY IT EXISTS
 * -------------
 * ACT-CLINEMM-TDI-01-C1/C2 delivered a fail-closed, identity-pinned resolver
 * (`toolchain-dependency-binding.ts`) plus a host option that accepts a trusted
 * selection (`VscodeSessionHostOptions.trustedToolchainSelection`, forwarded by
 * `SdkSessionLifecycle`). No PRODUCTION caller ever supplied one, so the
 * ordinary admitted managed command launch stayed on the backend's ambient
 * parent-env PATH (RCT-01-C2-C1-C6 / R-C2-01).
 *
 * This module is the smallest EXPLICIT OPERATOR-OWNED host configuration
 * origin. It answers exactly one question and nothing else: "which trusted
 * toolchain selection, if any, has the OPERATOR provisioned for this host?"
 *
 * OPERATOR SETUP (the ONLY way to configure it)
 * ---------------------------------------------
 *   export CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION=/absolute/path/config.json
 *   {
 *     "configurationRevision": "cfg:my-host-1",          // optional
 *     "pathProjection": ["/absolute/admitted/bin"],       // lookup order
 *     "required": [
 *       { "tool": "node", "expectedVersion": "v22.11.0", "expectedIdentity": "<sha256-hex>" }
 *     ]
 *   }
 *
 * The path must be ABSOLUTE. A relative path, a model argument, a repository
 * file, an ambient PATH entry and a readiness status can NEVER define it.
 *
 * THREE DETERMINISTIC OUTCOMES (never a silent ambient fallback)
 * -------------------------------------------------------------
 *   `configured`   the operator provisioned a well-formed selection; the
 *                  selection and its revision are handed to the composition
 *                  root, which passes it to the one authoritative resolver.
 *   `unconfigured` nothing was provisioned (the selector is absent). This is
 *                  the INTENTIONAL legacy ambient lane: no pinned dependency
 *                  injection is claimed there.
 *   `invalid`      a selector was set but the configuration is missing,
 *                  unreadable, malformed or shape-invalid. It is DISTINCT from
 *                  "unconfigured" and must be REFUSED at the receiving seam
 *                  rather than silently treated as absent: it is reported as a
 *                  fail-closed selection whose own resolution is
 *                  deterministically `unavailable`.
 *
 * WHAT IT IS NOT
 * --------------
 * No probe, no subprocess, no PATH scan, no package installation, no network
 * request, no capability grant and no execution authority. It reads ONE
 * operator-provided JSON file and decodes it deterministically.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"

import type { HostToolchainSelection, ToolchainRequirement } from "./toolchain-dependency-binding"

/** The operator-owned selector for the trusted toolchain configuration file. */
export const TRUSTED_TOOLCHAIN_CONFIGURATION_ENV = "CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION"

/** The deterministic outcome of reading the operator configuration. */
export type TrustedToolchainConfigurationResolution =
	| {
			readonly kind: "configured"
			/** The trusted selection the composition root hands to the resolver. */
			readonly selection: HostToolchainSelection
			/** Deterministic revision identity of this configuration content. */
			readonly revision: string
	  }
	| { readonly kind: "unconfigured" }
	| {
			readonly kind: "invalid"
			/** Bounded, non-sensitive reason token. Never a raw path or file bytes. */
			readonly reason: string
			readonly revision: string
			/**
			 * The fail-closed selection for an INVALID configuration: an empty
			 * required inventory can never resolve, so the receiving seam
			 * refuses instead of inheriting ambient lookup.
			 */
			readonly selection: HostToolchainSelection
	  }

function boundedRevisionToken(prefix: string, value: string): string {
	const digest = createHash("sha256").update(value).digest("hex").slice(0, 16)
	return `${prefix}:${digest}`
}

function invalidResolution(reason: string, material: string): TrustedToolchainConfigurationResolution {
	const revision = boundedRevisionToken("cfg-invalid", `${reason}\u0000${material}`)
	return {
		kind: "invalid",
		reason,
		revision,
		selection: Object.freeze({
			configurationRevision: revision,
			pathProjection: Object.freeze([] as string[]),
			required: Object.freeze([] as ToolchainRequirement[]),
		}),
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function nonEmptyString(value: unknown): string | undefined {
	return typeof value === "string" && value.trim().length > 0 ? value : undefined
}

/**
 * Decode ONE operator configuration document deterministically.
 *
 * Exported so the composition root and the qualification witnesses decode
 * through the SAME function (no second decoder, no test-side oracle).
 */
export function decodeTrustedToolchainConfiguration(raw: unknown): TrustedToolchainConfigurationResolution {
	if (!isRecord(raw)) {
		return invalidResolution("configuration_not_an_object", JSON.stringify(raw ?? null))
	}
	const projectionRaw = raw.pathProjection
	if (!Array.isArray(projectionRaw) || projectionRaw.length === 0) {
		return invalidResolution("configuration_projection_invalid", JSON.stringify(projectionRaw ?? null))
	}
	const pathProjection: string[] = []
	for (const entry of projectionRaw) {
		const value = nonEmptyString(entry)
		if (value === undefined || !path.isAbsolute(value)) {
			return invalidResolution("configuration_projection_entry_invalid", JSON.stringify(entry ?? null))
		}
		pathProjection.push(value)
	}
	const requiredRaw = raw.required
	if (!Array.isArray(requiredRaw) || requiredRaw.length === 0) {
		return invalidResolution("configuration_required_invalid", JSON.stringify(requiredRaw ?? null))
	}
	const required: ToolchainRequirement[] = []
	for (const entry of requiredRaw) {
		if (!isRecord(entry)) {
			return invalidResolution("configuration_requirement_invalid", JSON.stringify(entry ?? null))
		}
		const tool = nonEmptyString(entry.tool)
		if (tool === undefined) {
			return invalidResolution("configuration_requirement_tool_invalid", JSON.stringify(entry.tool ?? null))
		}
		// A C2-qualified requirement pins BOTH the exact observable version and
		// the exact executable content identity. A name-only or version-only
		// configuration is refused HERE (fail closed) instead of being handed to
		// the resolver as a declarative-only requirement.
		const expectedVersion = nonEmptyString(entry.expectedVersion)
		const expectedIdentity = nonEmptyString(entry.expectedIdentity)
		if (expectedVersion === undefined || expectedIdentity === undefined) {
			return invalidResolution("configuration_requirement_unpinned", tool)
		}
		required.push({ tool, expectedVersion, expectedIdentity })
	}
	const declaredRevision = nonEmptyString(raw.configurationRevision)
	const canonicalMaterial = JSON.stringify({ pathProjection, required })
	const revision = declaredRevision ?? boundedRevisionToken("cfg", canonicalMaterial)
	const selection: HostToolchainSelection = {
		configurationRevision: revision,
		pathProjection,
		required,
	}
	return { kind: "configured", selection, revision }
}

/**
 * Read the operator-owned configuration file named by the host-owned selector.
 *
 * NO implicit default path is searched: an unset selector is the INTENTIONAL
 * legacy lane, not an invitation to guess a location. A set selector that does
 * not resolve to a well-formed configuration is an explicit `invalid` outcome.
 */
export function resolveTrustedToolchainConfiguration(
	selector: string | undefined = process.env[TRUSTED_TOOLCHAIN_CONFIGURATION_ENV],
): TrustedToolchainConfigurationResolution {
	const configuredPath = nonEmptyString(selector)
	if (configuredPath === undefined) {
		return { kind: "unconfigured" }
	}
	// A relative selector cannot name a host-owned absolute location, so it is
	// refused rather than resolved against an unknown working directory.
	if (!path.isAbsolute(configuredPath)) {
		return invalidResolution("configuration_path_not_absolute", configuredPath)
	}
	let text: string
	try {
		text = fs.readFileSync(configuredPath, "utf8")
	} catch {
		return invalidResolution("configuration_unreadable", configuredPath)
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(text) as unknown
	} catch {
		return invalidResolution("configuration_malformed", text)
	}
	return decodeTrustedToolchainConfiguration(parsed)
}

/**
 * The deterministic revision identity this host is running under for the
 * trusted toolchain configuration.
 *
 * Used to bind readiness observations to the configuration revision so an
 * observation recorded under an OLDER configuration revision cannot qualify a
 * successor. `unconfigured` is a stable, explicit label — never an empty one
 * (an empty revision invalidates every observation, which would silently
 * disable the diagnostic instead of reporting it).
 */
export function resolveTrustedToolchainConfigurationRevision(
	selector: string | undefined = process.env[TRUSTED_TOOLCHAIN_CONFIGURATION_ENV],
): string {
	const resolution = resolveTrustedToolchainConfiguration(selector)
	if (resolution.kind === "configured") return resolution.revision
	if (resolution.kind === "invalid") return resolution.revision
	return "cfg:unconfigured"
}

/**
 * The selection the COMPOSITION ROOT hands to the host.
 *
 * - `configured`: the decoded operator selection (pins, projection, revision).
 * - `invalid`: the FAIL-CLOSED selection (empty required inventory), so the
 *   receiving seam refuses instead of falling back to ambient lookup.
 * - `unconfigured`: `undefined` — the intentional legacy ambient lane.
 *
 * The distinction between `invalid` and `unconfigured` is load-bearing: a
 * malformed operator configuration must NOT silently become the legacy lane.
 */
export function resolveTrustedToolchainSelectionForHost(
	selector: string | undefined = process.env[TRUSTED_TOOLCHAIN_CONFIGURATION_ENV],
): HostToolchainSelection | undefined {
	const resolution = resolveTrustedToolchainConfiguration(selector)
	if (resolution.kind === "unconfigured") return undefined
	return resolution.selection
}

/**
 * ACT-CLINEMM-WTR-01-C1 (R5) — the ASYNCHRONOUS twin of
 * `resolveTrustedToolchainConfiguration`.
 *
 * It is the SAME authority: the SAME selector, the SAME absolute-path rule and
 * the SAME incumbent decoder (`decodeTrustedToolchainConfiguration`). It exists
 * only so a launch-path caller can read the operator configuration without a
 * blocking `readFileSync` on the host event loop. No second trust policy and no
 * second decoder is introduced.
 */
export async function resolveTrustedToolchainConfigurationAsync(
	selector: string | undefined = process.env[TRUSTED_TOOLCHAIN_CONFIGURATION_ENV],
): Promise<TrustedToolchainConfigurationResolution> {
	const configuredPath = nonEmptyString(selector)
	if (configuredPath === undefined) {
		return { kind: "unconfigured" }
	}
	if (!path.isAbsolute(configuredPath)) {
		return invalidResolution("configuration_path_not_absolute", configuredPath)
	}
	let text: string
	try {
		text = await fs.promises.readFile(configuredPath, "utf8")
	} catch {
		return invalidResolution("configuration_unreadable", configuredPath)
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(text) as unknown
	} catch {
		return invalidResolution("configuration_malformed", text)
	}
	return decodeTrustedToolchainConfiguration(parsed)
}
