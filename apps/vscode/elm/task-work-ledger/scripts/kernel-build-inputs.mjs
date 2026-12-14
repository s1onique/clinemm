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

/** Glob-free material input discovery: every `*.elm` directly under `src/`. */
export function collectMaterialInputPaths(rootDir) {
	const sourceDir = path.join(rootDir, "src")
	const sourceFiles = fs
		.readdirSync(sourceDir)
		.filter((name) => name.endsWith(".elm"))
		.map((name) => `src/${name}`)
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
	if (args["write-metadata"] !== true) {
		process.stderr.write("usage: kernel-build-inputs.mjs --write-metadata --root <dir> --artifact <path> --metadata <path> --compiler <path> --compiler-version <v>\n")
		process.exit(2)
	}
	const artifactPath = String(args.artifact)
	if (!fs.existsSync(artifactPath) || fs.statSync(artifactPath).size === 0) {
		process.stderr.write(`HALT_KERNEL_ARTIFACT_MISSING: ${artifactPath}\n`)
		process.exit(1)
	}
	const document = buildProvenanceDocument({
		rootDir: String(args.root),
		artifactPath,
		compilerPath: String(args.compiler),
		compilerVersion: String(args["compiler-version"]),
	})
	writeProvenanceDocument(String(args.metadata), document)
	process.stdout.write(`${JSON.stringify(document, null, 2)}\n`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
	main()
}
