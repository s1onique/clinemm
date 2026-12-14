/**
 * ACT-CLINEMM-DEV-02A-C3-C5 (W3/W4/W5/W6) — GENERATED-ARTIFACT INTEGRITY AND
 * HOST/KERNEL PROTOCOL COMPATIBILITY ADMISSION.
 *
 * WHY THIS SEAM EXISTS
 * --------------------
 * The compiled kernel is GITIGNORED, so a clean worktree proves nothing about
 * it, and an output checksum proves only that the bytes equal whatever was
 * hashed. ACT-CLINEMM-DEV-02A-C3 was misdiagnosed for exactly this reason: a
 * STALE bundle carried an older assurance vocabulary and silently downgraded
 * `executable_verification` to `host_verification`.
 *
 * This module is the admission gate in front of the ACTUAL loader
 * (`elm-bridge.ts:loadTaskWorkLedgerKernel`), which is the single seam both the
 * vitest source-qualification suites and the packaged extension use. It answers
 * three separate questions, and refuses on any of them:
 *
 *   1. INTEGRITY — do the loaded bytes equal the bytes the build described?
 *      (`artifactDigest`, plus the incumbent `.sha256` sidecar when present)
 *   2. COMPATIBILITY — was the artifact built for THIS host protocol?
 *      (`protocolCompatibility`)
 *   3. FRESHNESS — when the Elm source is present (a development checkout),
 *      do the CURRENT material build inputs still fingerprint to the recorded
 *      `buildInputDigest`? A stale artifact must be rebuilt, not consumed.
 *
 * An INSTALLED distribution deliberately has no Elm source and no compiler, so
 * freshness is not asserted there — only integrity and compatibility of what
 * release preparation staged. That distinction is explicit in `mode`.
 *
 * HONEST LIMIT: this validates self-consistent local metadata. It does NOT
 * authenticate an artifact against a malicious replacement of BOTH the artifact
 * and its metadata; release signing is out of scope for this ACT.
 */

import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

/** The host-side protocol identity this extension host speaks. */
export const TWL_KERNEL_PROTOCOL_COMPATIBILITY = "clinemm.task-work-ledger.protocol.v2"

/** The provenance schema this module understands. */
export const TWL_KERNEL_PROVENANCE_SCHEMA_VERSION = 1

/** The canonical build argument line — must match `kernel-build-inputs.mjs`. */
const TWL_KERNEL_BUILD_ARGUMENTS = "elm make src/Main.elm --output=vendor/task-work-ledger.js"

/** Fixed material inputs, relative to the kernel project root. */
const TWL_KERNEL_FIXED_INPUTS = ["elm.json", "kernel-protocol.txt", "scripts/build-elm.sh", "scripts/kernel-build-inputs.mjs"]

/** Every way admission can truthfully fail. */
export type TWLKernelIntegrityRefusal =
	| "artifact_missing"
	| "artifact_unreadable"
	| "metadata_missing"
	| "metadata_unreadable"
	| "metadata_malformed"
	| "metadata_schema_unsupported"
	| "artifact_digest_mismatch"
	| "sidecar_digest_mismatch"
	| "protocol_compatibility_mismatch"
	| "build_input_digest_mismatch"

/** The generated-artifact provenance document emitted by the build. */
export interface TWLKernelProvenance {
	readonly schemaVersion: number
	readonly protocolCompatibility: string
	readonly buildInputDigest: string
	readonly compilerIdentity: string
	readonly artifactDigest: string
}

export interface TWLKernelIntegrityResult {
	readonly ok: boolean
	/** `development` when the Elm source is present; `installed` otherwise. */
	readonly mode: "development" | "installed"
	readonly refusal?: TWLKernelIntegrityRefusal
	readonly detail?: string
	readonly artifactSha256?: string
	readonly provenance?: TWLKernelProvenance
}

function sha256(bytes: Buffer): string {
	return crypto.createHash("sha256").update(bytes).digest("hex")
}

/** `sha256:<hex>` of one file's bytes. */
export function digestFile(filePath: string): string {
	return `sha256:${sha256(fs.readFileSync(filePath))}`
}

/** Glob-free material input discovery: every `*.elm` directly under `src/`. */
export function collectMaterialInputPaths(rootDir: string): string[] {
	const sourceFiles = fs
		.readdirSync(path.join(rootDir, "src"))
		.filter((name) => name.endsWith(".elm"))
		.map((name) => `src/${name}`)
	return [...TWL_KERNEL_FIXED_INPUTS, ...sourceFiles].sort()
}

/**
 * The material-input fingerprint.
 *
 * This mirrors `apps/vscode/elm/task-work-ledger/scripts/kernel-build-inputs.mjs`
 * EXACTLY, and `task-work-ledger.kernel-protocol-integrity.dev02a-c3c5.test.ts`
 * asserts that both implementations produce the same digest for the same tree,
 * so the two copies cannot drift silently.
 */
export function computeBuildInputDigest(rootDir: string, compilerIdentity: string): string {
	const lines = ["twl-kernel-build-inputs/v1", `arguments\t${TWL_KERNEL_BUILD_ARGUMENTS}`, `compiler\t${compilerIdentity}`]
	for (const relativePath of collectMaterialInputPaths(rootDir)) {
		lines.push(`input\t${relativePath}\t${digestFile(path.join(rootDir, relativePath))}`)
	}
	return `sha256:${sha256(Buffer.from(`${lines.join("\n")}\n`, "utf8"))}`
}

/** The provenance sidecar for a kernel bundle. */
export function kernelProvenancePath(kernelPath: string): string {
	return `${kernelPath}.build.json`
}

/**
 * The Elm project root a kernel bundle belongs to, when the source is present.
 *
 * A packaged distribution stages `runtime-assets/<kernel>.js` next to no
 * sources at all, which is why this returns `null` there rather than guessing.
 */
export function resolveKernelProjectRoot(kernelPath: string): string | null {
	const candidate = path.dirname(path.dirname(kernelPath))
	if (fs.existsSync(path.join(candidate, "src", "Main.elm")) && fs.existsSync(path.join(candidate, "elm.json"))) {
		return candidate
	}
	return null
}

function readProvenance(kernelPath: string): {
	provenance?: TWLKernelProvenance
	refusal?: TWLKernelIntegrityRefusal
	detail?: string
} {
	const provenancePath = kernelProvenancePath(kernelPath)
	if (!fs.existsSync(provenancePath)) {
		return {
			refusal: "metadata_missing",
			detail: `no generated-artifact provenance at ${provenancePath} — rebuild with scripts/build-elm.sh`,
		}
	}
	let raw: string
	try {
		raw = fs.readFileSync(provenancePath, "utf8")
	} catch (error) {
		return { refusal: "metadata_unreadable", detail: String(error) }
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch (error) {
		return { refusal: "metadata_malformed", detail: String(error) }
	}
	if (parsed === null || typeof parsed !== "object") {
		return { refusal: "metadata_malformed", detail: "provenance is not an object" }
	}
	const candidate = parsed as Record<string, unknown>
	if (candidate.schemaVersion !== TWL_KERNEL_PROVENANCE_SCHEMA_VERSION) {
		return { refusal: "metadata_schema_unsupported", detail: `schemaVersion ${String(candidate.schemaVersion)}` }
	}
	for (const key of ["protocolCompatibility", "buildInputDigest", "compilerIdentity", "artifactDigest"] as const) {
		if (typeof candidate[key] !== "string" || (candidate[key] as string).length === 0) {
			return { refusal: "metadata_malformed", detail: `missing or empty ${key}` }
		}
	}
	return { provenance: candidate as unknown as TWLKernelProvenance }
}

/**
 * Admit — or truthfully refuse — a generated kernel bundle.
 *
 * `requireFreshness` defaults to `true` and is only meaningful when the Elm
 * source is present; a packaged distribution validates integrity and
 * compatibility of the staged artifact instead.
 */
export function validateTaskWorkLedgerKernelIntegrity(
	kernelPath: string,
	options: { readonly requireFreshness?: boolean } = {},
): TWLKernelIntegrityResult {
	const projectRoot = resolveKernelProjectRoot(kernelPath)
	const mode: "development" | "installed" = projectRoot === null ? "installed" : "development"

	if (!fs.existsSync(kernelPath)) {
		return { ok: false, mode, refusal: "artifact_missing", detail: kernelPath }
	}
	let artifactBytes: Buffer
	try {
		artifactBytes = fs.readFileSync(kernelPath)
	} catch (error) {
		return { ok: false, mode, refusal: "artifact_unreadable", detail: String(error) }
	}
	if (artifactBytes.length === 0) {
		return { ok: false, mode, refusal: "artifact_unreadable", detail: "kernel bundle is empty" }
	}
	const artifactSha256 = sha256(artifactBytes)

	const { provenance, refusal, detail } = readProvenance(kernelPath)
	if (provenance === undefined) {
		return { ok: false, mode, refusal, detail, artifactSha256 }
	}

	// 1. INTEGRITY — the loaded bytes must be the bytes the build described.
	if (provenance.artifactDigest !== `sha256:${artifactSha256}`) {
		return {
			ok: false,
			mode,
			refusal: "artifact_digest_mismatch",
			detail: `provenance=${provenance.artifactDigest.slice(0, 19)} actual=sha256:${artifactSha256.slice(0, 16)}`,
			artifactSha256,
			provenance,
		}
	}
	// The incumbent sidecar is conserved as a second, independent witness.
	const sidecarPath = `${kernelPath}.sha256`
	if (fs.existsSync(sidecarPath)) {
		const sidecar = fs.readFileSync(sidecarPath, "utf8").trim()
		if (sidecar !== artifactSha256) {
			return {
				ok: false,
				mode,
				refusal: "sidecar_digest_mismatch",
				detail: `sidecar=${sidecar.slice(0, 16)} actual=${artifactSha256.slice(0, 16)}`,
				artifactSha256,
				provenance,
			}
		}
	}

	// 2. COMPATIBILITY — the artifact must speak this host's protocol.
	if (provenance.protocolCompatibility !== TWL_KERNEL_PROTOCOL_COMPATIBILITY) {
		return {
			ok: false,
			mode,
			refusal: "protocol_compatibility_mismatch",
			detail: `kernel=${provenance.protocolCompatibility} host=${TWL_KERNEL_PROTOCOL_COMPATIBILITY}`,
			artifactSha256,
			provenance,
		}
	}

	// 3. FRESHNESS — only where the source and a compiler identity exist.
	if (mode === "development" && options.requireFreshness !== false && projectRoot !== null) {
		const current = computeBuildInputDigest(projectRoot, provenance.compilerIdentity)
		if (current !== provenance.buildInputDigest) {
			return {
				ok: false,
				mode,
				refusal: "build_input_digest_mismatch",
				detail: `recorded=${provenance.buildInputDigest} current=${current}`,
				artifactSha256,
				provenance,
			}
		}
	}

	return { ok: true, mode, artifactSha256, provenance }
}
