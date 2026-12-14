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

/**
 * ACT-CLINEMM-DEV-02A-C4-C1 (W3.5/F71) — THE AUTHORITY-SEMANTIC CAPABILITIES THE
 * HOST REQUIRES OF A GENERATED KERNEL BEFORE IT RECEIVES TASK AUTHORITY.
 *
 * WHY A SEPARATE REQUIREMENT EXISTS AT ALL
 * ---------------------------------------
 * Integrity, checksum and `protocolCompatibility` are all satisfied by a
 * self-consistent artifact, and they say NOTHING about the SEMANTICS compiled
 * into it. A kernel built from a source tree whose assurance decoder silently
 * downgrades `executable_verification` to `host_verification` presents:
 *
 *   ARTIFACT_DIGEST_MATCH=true, CHECKSUM_MATCH=true,
 *   PROVENANCE_SCHEMA_SUPPORTED=true, DECLARED_PROTOCOL_MATCH=true
 *
 * and was MEASURED as ADMITTED by the real loader, after which it committed a
 * genuine executable obligation as `host_verification`.
 *
 * The kernel therefore DECLARES the vocabulary its own compiled decoder
 * implements (see `Codec.assuranceVocabulary`), and the host requires this set.
 * The check is a bounded capability probe, not a claim of exhaustive semantic
 * equivalence: it establishes exactly the authority-bearing behaviour that must
 * be compatible before real task authority is granted.
 */
export const TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES: readonly string[] = [
	"host_verification",
	"executable_verification",
	"semantic_attestation",
]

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
	/**
	 * ACT-CLINEMM-DEV-02A-C4-C1 (W3.5/F71) — the artifact is internally
	 * consistent and declares this host's protocol, but its COMPILED decoder does
	 * not implement a required authority-semantic capability. This is the
	 * refusal that a declared-protocol label alone could never produce.
	 */
	| "authority_capability_mismatch"
	| "build_input_digest_mismatch"
	/**
	 * ACT-CLINEMM-DEV-02A-C3-C5-C1 (F54) — a DEVELOPMENT consumer whose Elm source
	 * layout could not be resolved. It must be refused, not silently downgraded to
	 * an installed consumer that skips freshness.
	 */
	| "freshness_context_unresolved"
	/** A declared material build input could not be read while recomputing freshness. */
	| "build_input_unreadable"

/**
 * The trusted consumer context an admission runs under.
 *
 * `development` asserts freshness against the current material inputs and FAILS
 * CLOSED when the source layout is not resolvable; `installed` validates only the
 * integrity and compatibility of what release preparation staged, because a
 * packaged distribution legitimately has no Elm source and no compiler.
 */
export type TWLKernelConsumerContext = "development" | "installed"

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
	/**
	 * ACT-CLINEMM-DEV-02A-C3-C5-C1 (F56) — THE VALIDATED BYTES.
	 *
	 * Integrity is established against bytes actually read here. Returning them
	 * lets the loader EVALUATE the same bytes instead of re-reading the pathname,
	 * which would leave a window in which a replacement between validation and
	 * consumption is evaluated without ever having been validated.
	 */
	readonly artifactBytes?: Buffer
}

function sha256(bytes: Buffer): string {
	return crypto.createHash("sha256").update(bytes).digest("hex")
}

/** `sha256:<hex>` of one file's bytes. */
export function digestFile(filePath: string): string {
	return `sha256:${sha256(fs.readFileSync(filePath))}`
}

/**
 * Recursive `.elm` discovery — the MIRROR of `collectElmFiles` in
 * `scripts/kernel-build-inputs.mjs`.
 *
 * ACT-CLINEMM-DEV-02A-C3-C5-C1 (B03): only DIRECT `src/*.elm` entries were
 * collected before, so a nested module (`src/Foo/Bar.elm`, permitted by
 * `elm.json`'s `source-directories`) was an effective build input the fingerprint
 * could not see. Both implementations now walk the tree and emit the same
 * forward-slash relative paths, and the retained parity witness asserts they
 * produce the same digest for the same tree.
 */
function collectElmFiles(absoluteDir: string, relativePrefix: string): string[] {
	const found: string[] = []
	let entries: fs.Dirent[]
	try {
		entries = fs.readdirSync(absoluteDir, { withFileTypes: true })
	} catch {
		return found
	}
	for (const entry of entries) {
		const relative = `${relativePrefix}/${entry.name}`
		if (entry.isDirectory()) {
			found.push(...collectElmFiles(path.join(absoluteDir, entry.name), relative))
		} else if (entry.isFile() && entry.name.endsWith(".elm")) {
			found.push(relative)
		}
	}
	return found
}

/** Glob-free material input discovery: every `*.elm` recursively under `src/`. */
export function collectMaterialInputPaths(rootDir: string): string[] {
	const sourceFiles = collectElmFiles(path.join(rootDir, "src"), "src")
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

/**
 * Is this artifact inside a RELEASE layout?
 *
 * ACT-CLINEMM-DEV-02A-C3-C5-C1 (F54). `runtime-assets/` is the directory release
 * preparation stages into (`scripts/build_dogfood_vsix_lib.py`), and the packaged
 * extension pins exactly that path. This is a declaration about WHERE the artifact
 * was published, not a probe for whether a source file happens to exist — which is
 * what made the predecessor's inference unsafe.
 */
function isReleaseLayoutPath(kernelPath: string): boolean {
	return path.resolve(kernelPath).split(path.sep).includes("runtime-assets")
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
	options: { readonly requireFreshness?: boolean; readonly consumer?: TWLKernelConsumerContext } = {},
): TWLKernelIntegrityResult {
	const projectRoot = resolveKernelProjectRoot(kernelPath)
	// ACT-CLINEMM-DEV-02A-C3-C5-C1 (F54) — THE CONSUMER CONTEXT IS EXPLICIT, NEVER
	// ACCIDENTAL.
	//
	// The predecessor inferred `installed` from the mere ABSENCE of `src/Main.elm`
	// or `elm.json`. That silently downgrades a DEVELOPMENT consumer to installed
	// validation whenever a source file is missing, renamed or unreadable — the
	// freshness check then disappears without anyone deciding it should. The
	// context is therefore declared by the caller when it is known, and otherwise
	// derived from the artifact's RELEASE LAYOUT (a staged `runtime-assets/`
	// distribution), never from whether a probe file happens to exist. A
	// development consumer that cannot resolve its source layout is REFUSED rather
	// than quietly promoted to installed.
	const mode: TWLKernelConsumerContext =
		options.consumer ?? (projectRoot === null && isReleaseLayoutPath(kernelPath) ? "installed" : "development")

	if (mode === "development" && projectRoot === null) {
		return {
			ok: false,
			mode,
			refusal: "freshness_context_unresolved",
			detail: `development consumer cannot resolve the Elm project for ${kernelPath} (missing src/Main.elm or elm.json) — refusing rather than downgrading to installed validation`,
		}
	}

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

	// 3. FRESHNESS — asserted by every development consumer.
	if (mode === "development" && options.requireFreshness !== false && projectRoot !== null) {
		let current: string
		try {
			current = computeBuildInputDigest(projectRoot, provenance.compilerIdentity)
		} catch (error) {
			// A declared material input that cannot be read is NOT freshness: refusing
			// keeps an unexpected filesystem error from being mistaken for admission.
			return {
				ok: false,
				mode,
				refusal: "build_input_unreadable",
				detail: `cannot recompute the material-input fingerprint: ${String(error)}`,
				artifactSha256,
				provenance,
			}
		}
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

	return { ok: true, mode, artifactSha256, provenance, artifactBytes }
}
