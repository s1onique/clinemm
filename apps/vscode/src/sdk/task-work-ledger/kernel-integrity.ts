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

/**
 * ACT-CLINEMM-VE-BRQ-04-C2 — THE HOST-OWNED RELATIVE-ADMISSION CAPABILITY.
 *
 * A SEPARATE declaration from the authority vocabulary above. The compiled
 * kernel reports it (`Codec.admissionVocabulary`) ONLY when its own compiled
 * decoder accepts the `admit_relative_obligation` operation and yields the
 * `AdmitRelativeObligation` message carrying a `BaselineRelativeCriterion`
 * item. A stale or unrelated artifact — one built from a source tree without
 * that operation — cannot report it.
 *
 * It is deliberately NOT added to `TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES`:
 * requiring it of EVERY operation would change incumbent behaviour for
 * ordinary absolute work. It is required ONLY by the relative-admission path,
 * where the host refuses an artifact that cannot declare it (fail closed).
 */
export const TWL_KERNEL_REQUIRED_RELATIVE_ADMISSION_CAPABILITY = "baseline_relative_admission"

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
	} catch (error) {
		// ACT-CLINEMM-DEV-02A-C4-C2 (F67) — A FAILED READ IS NOT AN EMPTY DIRECTORY.
		//
		// The C4 correction fixed this in the build-side JavaScript module but the
		// MIRRORED TypeScript source enumeration still returned `found` (an empty
		// array) when `readdirSync` threw, so an unreadable or non-directory source
		// path silently became "this kernel has no Elm sources". Host freshness
		// validation would then recompute a fingerprint over a population that
		// excluded every real input and could not tell that apart from a
		// legitimately empty tree. Enumeration failure must REFUSE, not shrink the
		// input set. The message is identical to the build-side module so both
		// consumers classify the failure the same way.
		throw new Error(
			`HALT_KERNEL_SOURCE_ENUMERATION_FAILED: cannot enumerate ${relativePrefix} at ${absoluteDir}: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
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

/**
 * ACT-CLINEMM-DEV-02A-C4-C2 (F66.2) — EVERY EFFECTIVE SOURCE DIRECTORY.
 *
 * The predecessor hard-coded `src`, so a material source directory configured in
 * `elm.json` (`source-directories`) other than `src` was invisible to the
 * fingerprint: an Elm module there was an effective build input that neither the
 * build-side module nor this mirror could see. The population now follows the
 * DECLARED contract in `elm.json`, recursively, so an additional configured
 * directory and the nested modules inside it are fingerprinted.
 *
 * A missing or unparseable `elm.json`, or an empty `source-directories` list, is a
 * resolution failure: the effective population cannot be established, so it
 * REFUSES rather than silently falling back to `src`. This mirrors
 * `resolveSourceDirectories` in `scripts/kernel-build-inputs.mjs` exactly.
 */
function normalizeSourceDirectory(declared: string): string {
	let normalized = declared.replace(/\\/g, "/").trim()
	while (normalized.startsWith("./")) normalized = normalized.slice(2)
	normalized = normalized.replace(/\/+$/, "")
	return normalized
}

function resolveSourceDirectories(rootDir: string): string[] {
	const elmJsonPath = path.join(rootDir, "elm.json")
	let parsed: unknown
	try {
		parsed = JSON.parse(fs.readFileSync(elmJsonPath, "utf8"))
	} catch (error) {
		throw new Error(
			`HALT_KERNEL_SOURCE_DIRECTORIES_UNRESOLVED: cannot read ${elmJsonPath}: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
	}
	const declared =
		parsed !== null && typeof parsed === "object" ? (parsed as Record<string, unknown>)["source-directories"] : undefined
	if (!Array.isArray(declared) || declared.length === 0) {
		throw new Error(`HALT_KERNEL_SOURCE_DIRECTORIES_UNRESOLVED: ${elmJsonPath} declares no source-directories`)
	}
	const directories = declared
		.filter((entry): entry is string => typeof entry === "string")
		.map(normalizeSourceDirectory)
		.filter((entry) => entry.length > 0 && entry !== ".")
	if (directories.length === 0) {
		throw new Error(`HALT_KERNEL_SOURCE_DIRECTORIES_UNRESOLVED: ${elmJsonPath} declares no usable source-directories`)
	}
	return directories
}

/** Glob-free material input discovery: every `*.elm` recursively under each
 * declared source directory. */
export function collectMaterialInputPaths(rootDir: string): string[] {
	const sourceFiles = resolveSourceDirectories(rootDir).flatMap((directory) =>
		collectElmFiles(path.join(rootDir, directory), directory),
	)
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
	options: { readonly requireFreshness?: boolean; readonly consumer?: TWLKernelConsumerContext } = {},
): TWLKernelIntegrityResult {
	const projectRoot = resolveKernelProjectRoot(kernelPath)
	// ACT-CLINEMM-DEV-02A-C3-C5-C1 (F54) — THE CONSUMER CONTEXT IS EXPLICIT, NEVER
	// ACCIDENTAL.
	//
	// The predecessor inferred `installed` from the mere ABSENCE of `src/Main.elm`
	// or `elm.json`. That silently downgrades a DEVELOPMENT consumer to installed
	// validation whenever a source file is missing, renamed or unreadable — the
	// freshness check then disappears without anyone deciding it should.
	//
	// ACT-CLINEMM-DEV-02A-C4-C2 (F68) — A PATHNAME MUST NOT GRANT THE RIDE.
	//
	// The intermediate correction still inferred `installed` from a `runtime-assets`
	// PATHNAME COMPONENT. A pathname is a property of wherever a file happens to sit,
	// so a development artifact relocated under such a directory was granted the
	// source-free ride and skipped the freshness validation a development consumer
	// must supply. The mode is now derived SOLELY from the caller's explicit trusted
	// context; when none is given we FAIL CLOSED to `development`, which asserts
	// freshness and REFUSES rather than quietly downgrading when its source layout
	// cannot be resolved. A genuine installed consumer (the packaged runtime, driven
	// by the pinned production path via `resolveTaskWorkLedgerConsumerContext`)
	// declares `installed` explicitly.
	const mode: TWLKernelConsumerContext = options.consumer ?? "development"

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
