#!/usr/bin/env node
/**
 * ACT-CLINEMM-DEV-02A-C3-C5 (W4.1/W4.2/W4.3) — DETERMINISTIC BUILD-INPUT
 * FINGERPRINT AND GENERATED-ARTIFACT PROVENANCE for the Task Work Ledger kernel.
 *
 * WHY THIS EXISTS
 * ---------------
 * The kernel under `vendor/task-work-ledger.js` is GITIGNORED (`vendor/*.js`,
 * `vendor/*.sha256`). A clean Git worktree therefore says nothing about whether
 * that artifact was built from the CURRENT source, and a matching output
 * checksum only says the bytes equal whatever was hashed — not what they were
 * built from. ACT-CLINEMM-DEV-02A-C3 was misdiagnosed exactly that way: a stale
 * gitignored kernel carried an older assurance vocabulary and silently
 * downgraded `executable_verification` to `host_verification`.
 *
 * WHAT IT IS
 * ----------
 * The ONE implementation of the material-build-input fingerprint, shared
 * because two independent implementations of the same digest would be free to
 * drift:
 *
 *   - `scripts/build-elm.sh` invokes it with `--write-metadata` immediately
 *     after a successful `elm make`, so the metadata is produced BY the actual
 *     successful build path and never merely because an artifact is present;
 *   - `src/sdk/task-work-ledger/kernel-integrity.ts` imports it to recompute the
 *     digest from the CURRENT source, which is what makes staleness detectable.
 *
 * MATERIAL INPUTS (declared, not inferred): every `src/*.elm`, `elm.json`,
 * `kernel-protocol.txt`, the build contract (`scripts/build-elm.sh` and this
 * file), the exact build ARGUMENTS, and the COMPILER identity as
 * `elm <version> sha256:<compiler binary digest>`.
 *
 * NOT material: modification timestamps (authoritative source identity may
 * never be an mtime), the Git commit (dirty source is legitimate), `elm-stuff/`
 * (a compiler cache), and any path outside this kernel project.
 *
 * RELOCATION INVARIANCE: every path is relative to the kernel project root.
 *
 * HONEST LIMIT: a deterministic fingerprint over declared inputs. It is NOT an
 * authenticated supply-chain attestation, and it cannot detect a deliberate
 * replacement of BOTH artifact and metadata.
 */

import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

/** The provenance schema this module understands. */
export const TWL_KERNEL_PROVENANCE_SCHEMA_VERSION = 1

/** The canonical build argument line. Changing it changes the fingerprint. */
export const TWL_KERNEL_BUILD_ARGUMENTS = "elm make src/Main.elm --output=vendor/task-work-ledger.js"

/** Fixed material inputs, relative to the kernel project root. */
export const TWL_KERNEL_FIXED_INPUTS = Object.freeze([
	"elm.json",
	"kernel-protocol.txt",
	"scripts/build-elm.sh",
	"scripts/kernel-build-inputs.mjs",
])

/** `sha256:<hex>` of one file's bytes. */
export function digestFile(filePath) {
	return `sha256:${crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex")}`
}

/**
 * Recursive `.elm` discovery under a source directory.
 *
 * ACT-CLINEMM-DEV-02A-C3-C5-C1 (B03): the predecessor collected only DIRECT
 * `src/*.elm` entries, so a nested Elm module — which `elm.json`'s
 * `source-directories` legitimately allows, `src/Foo/Bar.elm` — was an effective
 * build input that the fingerprint could not see. Its digests are computed with
 * the same forward-slash relative form on every platform, and the caller sorts, so
 * both fingerprint implementations agree byte-for-byte.
 */
function collectElmFiles(absoluteDir, relativePrefix) {
	const found = []
	let entries
	try {
		entries = fs.readdirSync(absoluteDir, { withFileTypes: true })
	} catch (error) {
		// ACT-CLINEMM-DEV-02A-C4 (F67) — A FAILED READ IS NOT AN EMPTY DIRECTORY.
		//
		// The predecessor returned `found` (an empty array) when `readdirSync`
		// threw, so an unreadable or non-directory source path silently became
		// "this kernel has no Elm sources". The fingerprint would then be computed
		// over a population that excluded every real input, and the result was
		// indistinguishable from a legitimately empty source tree. Enumeration
		// failure must refuse, not shrink the input set.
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
 * fingerprint: an Elm module there was an effective build input that neither this
 * module nor its TypeScript mirror could see. The population now follows the
 * DECLARED contract in `elm.json`, recursively, so an additional configured
 * directory and the nested modules inside it are fingerprinted.
 *
 * A missing or unparseable `elm.json`, or an empty `source-directories` list, is a
 * resolution failure: the effective population cannot be established, so it
 * REFUSES rather than silently falling back to `src`. `resolveSourceDirectories`
 * in `kernel-integrity.ts` mirrors this exactly.
 */
function normalizeSourceDirectory(declared) {
	let normalized = String(declared).replace(/\\/g, "/").trim()
	while (normalized.startsWith("./")) normalized = normalized.slice(2)
	normalized = normalized.replace(/\/+$/, "")
	return normalized
}

function resolveSourceDirectories(rootDir) {
	const elmJsonPath = path.join(rootDir, "elm.json")
	let parsed
	try {
		parsed = JSON.parse(fs.readFileSync(elmJsonPath, "utf8"))
	} catch (error) {
		throw new Error(
			`HALT_KERNEL_SOURCE_DIRECTORIES_UNRESOLVED: cannot read ${elmJsonPath}: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
	}
	const declared = parsed !== null && typeof parsed === "object" ? parsed["source-directories"] : undefined
	if (!Array.isArray(declared) || declared.length === 0) {
		throw new Error(
			`HALT_KERNEL_SOURCE_DIRECTORIES_UNRESOLVED: ${elmJsonPath} declares no source-directories`,
		)
	}
	const directories = declared
		.filter((entry) => typeof entry === "string")
		.map(normalizeSourceDirectory)
		.filter((entry) => entry.length > 0 && entry !== ".")
	if (directories.length === 0) {
		throw new Error(
			`HALT_KERNEL_SOURCE_DIRECTORIES_UNRESOLVED: ${elmJsonPath} declares no usable source-directories`,
		)
	}
	return directories
}

/** Glob-free material input discovery: every `*.elm` recursively under each
 * declared source directory. */
export function collectMaterialInputPaths(rootDir) {
	const sourceFiles = resolveSourceDirectories(rootDir).flatMap((directory) =>
		collectElmFiles(path.join(rootDir, directory), directory),
	)
	const all = [...TWL_KERNEL_FIXED_INPUTS, ...sourceFiles]
	// Stable ordering is part of the contract: the digest must not depend on
	// directory iteration order.
	return all.sort()
}

/**
 * The canonical compiler identity: the reported version plus the digest of the
 * compiler binary that actually ran. A version string alone would accept a
 * different `elm` binary claiming 0.19.2.
 */
export function computeCompilerIdentity(compilerPath, reportedVersion) {
	return `elm ${reportedVersion} ${digestFile(compilerPath)}`
}

/**
 * The material-input fingerprint. The canonical serialization is line-based
 * with explicit `\t` boundaries, a leading contract banner and a trailing
 * newline, so two different input sets cannot serialize identically by accident.
 */
export function computeBuildInputDigest({ rootDir, compilerIdentity }) {
	const lines = [
		"twl-kernel-build-inputs/v1",
		`arguments\t${TWL_KERNEL_BUILD_ARGUMENTS}`,
		`compiler\t${compilerIdentity}`,
	]
	for (const relativePath of collectMaterialInputPaths(rootDir)) {
		lines.push(`input\t${relativePath}\t${digestFile(path.join(rootDir, relativePath))}`)
	}
	const canonical = `${lines.join("\n")}\n`
	return `sha256:${crypto.createHash("sha256").update(canonical, "utf8").digest("hex")}`
}

/** The declared protocol compatibility identity of this kernel project. */
export function readProtocolCompatibility(rootDir) {
	return fs.readFileSync(path.join(rootDir, "kernel-protocol.txt"), "utf8").trim()
}

/** Produce the provenance document for a SUCCESSFUL build. */
export function buildProvenanceDocument({ rootDir, artifactPath, compilerPath, compilerVersion }) {
	const compilerIdentity = computeCompilerIdentity(compilerPath, compilerVersion)
	return {
		schemaVersion: TWL_KERNEL_PROVENANCE_SCHEMA_VERSION,
		kernel: "task-work-ledger",
		protocolCompatibility: readProtocolCompatibility(rootDir),
		buildInputDigest: computeBuildInputDigest({ rootDir, compilerIdentity }),
		compilerIdentity,
		artifactDigest: digestFile(artifactPath),
		buildArguments: TWL_KERNEL_BUILD_ARGUMENTS,
		materialInputs: collectMaterialInputPaths(rootDir).map((relativePath) => ({
			path: relativePath,
			digest: digestFile(path.join(rootDir, relativePath)),
		})),
	}
}

/**
 * Publish the provenance document. Write-then-rename in the SAME directory, so
 * an interrupted run cannot leave a half-written document a later reader would
 * accept, and a FAILED build never reaches this function (the caller is
 * `set -euo pipefail`).
 */
export function writeProvenanceDocument(metadataPath, document) {
	const temporary = `${metadataPath}.tmp`
	fs.writeFileSync(temporary, `${JSON.stringify(document, null, 2)}\n`, "utf8")
	fs.renameSync(temporary, metadataPath)
}

function parseArgs(argv) {
	const args = {}
	for (let index = 0; index < argv.length; index += 1) {
		const token = argv[index]
		if (!token.startsWith("--")) continue
		const key = token.slice(2)
		const next = argv[index + 1]
		if (next === undefined || next.startsWith("--")) {
			args[key] = true
			continue
		}
		args[key] = next
		index += 1
	}
	return args
}

function main() {
	const args = parseArgs(process.argv.slice(2))
	const capturePath = typeof args["capture-digest"] === "string" ? String(args["capture-digest"]) : null
	if (args["write-metadata"] !== true && capturePath === null) {
		process.stderr.write(
			"usage: kernel-build-inputs.mjs (--write-metadata --artifact <path> --metadata <path> | --capture-digest <path>) --root <dir> --compiler <path> --compiler-version <v>\n",
		)
		process.exit(2)
	}
	const rootDir = String(args.root)
	const compilerIdentity = computeCompilerIdentity(String(args.compiler), String(args["compiler-version"]))

	// PHASE 1 — ACT-CLINEMM-DEV-02A-C3-C5-C1 (F55/B01) — CAPTURE THE INTENDED BUILD
	// SUBJECT BEFORE THE COMPILER RUNS.
	//
	// The predecessor computed the fingerprint only AFTER `elm make` returned, so an
	// artifact compiled from inputs A could be published with provenance claiming
	// inputs B — the publication-time state simply overwrote the truth. The digest is
	// therefore captured first, and publication must prove the inputs have not moved.
	//
	// HONEST LIMIT: this conserves the DECLARED inputs across the compilation
	// window; it is not resistance to an arbitrary transient mutation that is undone
	// before publication.
	if (capturePath !== null) {
		const captured = computeBuildInputDigest({ rootDir, compilerIdentity })
		fs.writeFileSync(capturePath, `${captured}\n`, "utf8")
		process.stdout.write(`${captured}\n`)
		return
	}

	const artifactPath = String(args.artifact)
	if (!fs.existsSync(artifactPath) || fs.statSync(artifactPath).size === 0) {
		process.stderr.write(`HALT_KERNEL_ARTIFACT_MISSING: ${artifactPath}\n`)
		process.exit(1)
	}
	const document = buildProvenanceDocument({
		rootDir,
		artifactPath,
		compilerPath: String(args.compiler),
		compilerVersion: String(args["compiler-version"]),
	})

	// PHASE 2 — CONSERVATION AT PUBLICATION.
	if (typeof args["expect-digest"] === "string") {
		const requested = String(args["expect-digest"])
		const expected = requested.startsWith("sha256:")
			? requested
			: fs.readFileSync(requested, "utf8").trim()
		if (document.buildInputDigest !== expected) {
			process.stderr.write(
				"HALT_KERNEL_BUILD_INPUTS_ADVANCED: the material build inputs moved while the compiler was running\n" +
					`  captured=${expected}\n  current=${document.buildInputDigest}\n` +
					"  refusing to publish provenance that would claim the artifact came from inputs it did not see.\n",
			)
			process.exit(4)
		}
	}

	writeProvenanceDocument(String(args.metadata), document)
	process.stdout.write(`${JSON.stringify(document, null, 2)}\n`)
}

/**
 * ACT-CLINEMM-DEV-02A-C3-C5-C1 (F63/B06) — PORTABLE DIRECT-INVOCATION CHECK.
 *
 * `new URL(import.meta.url).pathname` is a URL PATH, not a filesystem path. In any
 * directory whose name needs percent-encoding (a space becomes `%20`) it never
 * compares equal to `process.argv[1]`, so `main()` silently never ran while the
 * process still exited 0 — no metadata, no error, and a build that looks proven.
 * `fileURLToPath` is the platform-correct conversion (and also yields the Windows
 * drive-letter form rather than `/C:/...`).
 */
function invokedDirectly() {
	if (process.argv[1] === undefined) return false
	const invoked = path.resolve(process.argv[1])
	const modulePath = path.resolve(fileURLToPath(import.meta.url))
	if (invoked === modulePath) return true
	// ACT-CLINEMM-DEV-02C-04-C2 (F129) — SYMLINKED-SPELLING EQUIVALENCE.
	//
	// `fileURLToPath(import.meta.url)` is spelled with every symlink RESOLVED
	// (on macOS `/tmp` is a symlink to `/private/tmp`), while `process.argv[1]`
	// keeps the spelling the caller used. A purely textual comparison therefore
	// reported "not the entry point" for a genuinely DIRECT invocation from any
	// symlinked directory: `main()` never ran and the process still exited 0.
	// That is the same fail-open class as F63/B06 — which the `fileURLToPath`
	// repair did not cover, because it fixed PATH-vs-URL, not real-vs-symlinked
	// SPELLING. Consequence: `--capture-digest` left the capture file empty and
	// `--write-metadata` published no provenance document, while `build-elm.sh`
	// (running under `set -euo pipefail`) saw a zero exit and reported success.
	// Comparing real paths closes it without changing which invocations count as
	// direct. A path that cannot be resolved is not this entry point.
	try {
		return fs.realpathSync(invoked) === fs.realpathSync(modulePath)
	} catch {
		return false
	}
}

if (invokedDirectly()) {
	main()
}
