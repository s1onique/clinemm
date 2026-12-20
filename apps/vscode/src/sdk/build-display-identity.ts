/**
 * ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01
 *
 * The exact installed/running build identity displayed in the composer
 * footer, e.g. `4.1.26-5c056ea5f (Dec 20 00:37)`.
 *
 * SOURCE OF TRUTH
 * ---------------
 *
 * The identity comes ONLY from the EXISTING packaged build-provenance
 * reader/verification in `./automatic-incident-build-identity` (the same
 * `build-provenance.json` that incident export already consumes):
 *
 *   - the installed/running extension version (`ExtensionRegistryInfo.version`,
 *     cross-checked against the installed package manifest), and
 *   - the first nine lowercase hex characters of a VALIDATED full source HEAD;
 *   - optionally, the build start instant recorded in packaged provenance.
 *
 * It is NEVER derived from workspace git HEAD, VS Code version, a model id,
 * a remote origin HEAD, a runtime timestamp, or an arbitrary compiled-in SHA.
 *
 * HONESTY CONTRACT
 * ----------------
 *
 *   - When the packaged source identity cannot be verified, NO SHA is shown:
 *     the display falls back to the real available version with a concise
 *     tooltip ("Build commit unavailable" / "Build provenance mismatch").
 *   - A malformed / partial source HEAD never becomes a displayed SHA.
 *   - When even the version is unavailable the label is omitted (the webview
 *     defers rendering) instead of fabricating a string.
 *
 * BOUNDED RESOLUTION
 * ------------------
 *
 * The identity is resolved ONCE per extension activation (cached promise) that
 * the host obtains at `activate()` time; every state publication awaits the
 * SAME cached promise. There are no per-render file reads, Git processes or
 * bundle hashing.
 */
import { ExtensionRegistryInfo } from "@/registry"
import {
	type BuildProvenance,
	readBuildProvenance,
	readInstalledPackageVersion,
	readOnDiskBundleSha256,
	verifyBuildProvenance,
} from "./automatic-incident-build-identity"

/**
 * The narrow, host-owned build display identity published through the
 * extension-state mechanism. Both fields are optional: an older host / an
 * older snapshot without them is compatible (the webview defers rendering).
 */
export interface BuildDisplayIdentity {
	/** Verified version/SHA, optionally followed by the GMT build start time. */
	readonly label?: string
	/** Full identity with GMT clarification, or a reason verification is unavailable. */
	readonly tooltip?: string
}

/**
 * A valid FULL source hash: 40-hex (SHA-1) or 64-hex (SHA-256), lowercase only,
 * because the displayed suffix is defined as the first nine LOWERCASE hex
 * characters of the validated full hash.
 */
const FULL_SOURCE_HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/

/**
 * Return the nine-character lowercase hex suffix of a VALID full source HEAD,
 * or `undefined` when the value is missing, partial, uppercase or not hex.
 */
export function extractValidatedSourceShort(sourceHead: string | undefined): string | undefined {
	if (typeof sourceHead !== "string") {
		return undefined
	}
	if (!FULL_SOURCE_HASH.test(sourceHead)) {
		return undefined
	}
	return sourceHead.slice(0, 9)
}

/** Avoid re-appending the verified source suffix to an already stamped package version. */
export function formatVerifiedBuildLabel(version: string, sourceShort: string): string {
	const suffix = `-${sourceShort}`
	return version.endsWith(suffix) ? version : `${version}${suffix}`
}

/**
 * Format a canonical UTC build-start timestamp. Reject absent, malformed,
 * non-UTC and impossible dates rather than guess or use the runtime clock.
 */
export function formatBuildStartedAt(value: unknown): string | undefined {
	if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) {
		return undefined
	}
	const date = new Date(value)
	if (!Number.isFinite(date.getTime()) || date.toISOString() !== value.replace(/Z$/, ".000Z")) {
		return undefined
	}
	const month = date.toLocaleString("en-US", { month: "short", timeZone: "UTC" })
	return `${month} ${date.getUTCDate()} ${value.slice(11, 16)}`
}

/**
 * Compute the build display identity from the packaged provenance and manifest
 * at `extensionPath`. Performs the (bounded) file reads; call via the cached
 * activation resolver, not per render.
 */
export async function computeBuildDisplayIdentity(extensionPath: string | undefined): Promise<BuildDisplayIdentity> {
	const runtimeVersion = ExtensionRegistryInfo.version
	const provenance: BuildProvenance | undefined = extensionPath ? await readBuildProvenance(extensionPath) : undefined
	const onDiskBundleSha256 = extensionPath ? await readOnDiskBundleSha256(extensionPath) : undefined
	const installedPackageVersion = extensionPath ? await readInstalledPackageVersion(extensionPath) : undefined

	const { verification } = verifyBuildProvenance(provenance, onDiskBundleSha256, {
		runtimeExtensionVersion: runtimeVersion || undefined,
		installedPackageVersion,
	})

	const version = (runtimeVersion || installedPackageVersion || "").trim()
	if (!version) {
		// Even the version is unavailable: omit the label (the webview defers
		// rendering) rather than fabricate a placeholder that looks real.
		return { tooltip: "Build identity unavailable" }
	}

	if (verification === "VERIFIED") {
		const sourceShort = extractValidatedSourceShort(provenance?.sourceHead)
		if (sourceShort) {
			const baseLabel = formatVerifiedBuildLabel(version, sourceShort)
			const started = formatBuildStartedAt(provenance?.buildStartedAt)
			if (started) {
				const label = `${baseLabel} (${started})`
				return { label, tooltip: `${baseLabel} — build started ${started} GMT` }
			}
			return { label: baseLabel }
		}
		return { label: version, tooltip: "Build commit unavailable" }
	}
	if (verification === "MISMATCH") {
		return { label: version, tooltip: "Build provenance mismatch" }
	}
	// UNOBSERVED
	return { label: version, tooltip: "Build commit unavailable" }
}

let cachedIdentity: Promise<BuildDisplayIdentity> | undefined
let cachedExtensionPath: string | undefined
let initialized = false

/**
 * Resolve (and cache) the installed build identity ONCE per activation.
 * Called from the extension host `activate()` seam.
 */
export function initializeBuildDisplayIdentity(extensionPath: string | undefined): Promise<BuildDisplayIdentity> {
	initialized = true
	cachedExtensionPath = extensionPath
	cachedIdentity = computeBuildDisplayIdentity(extensionPath)
	return cachedIdentity
}

/**
 * Read the activation-cached build display identity.
 *
 * When the activation hook did not run (or has not resolved yet), this does
 * NOT read the filesystem or claim a SHA: it returns the real version with an
 * honest "Build commit unavailable" tooltip. The webview renders it when
 * hydrated and defers otherwise.
 */
export async function getBuildDisplayIdentity(): Promise<BuildDisplayIdentity> {
	if (initialized) {
		if (!cachedIdentity) {
			cachedIdentity = computeBuildDisplayIdentity(cachedExtensionPath)
		}
		return cachedIdentity
	}
	const version = (ExtensionRegistryInfo.version || "").trim()
	if (!version) {
		return { tooltip: "Build identity unavailable" }
	}
	return { label: version, tooltip: "Build commit unavailable" }
}

/** Test-only: drop the cached activation identity so a fixture can be re-read. */
export function resetBuildDisplayIdentityCacheForTests(): void {
	cachedIdentity = undefined
	cachedExtensionPath = undefined
	initialized = false
}
