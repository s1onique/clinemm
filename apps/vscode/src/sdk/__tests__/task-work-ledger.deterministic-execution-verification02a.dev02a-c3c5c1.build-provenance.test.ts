/**
 * ACT-CLINEMM-DEV-02A-C3-C5-C1 (W2/B01, B02, B03, B06, B05; W5) — RETAINED
 * BUILD-PROVENANCE CONTROLS.
 *
 * The build (`scripts/kernel-build-inputs.mjs`) and the host
 * (`kernel-integrity.ts`) each implement the material-input fingerprint, and a
 * drift between them would make every development consumer either refuse a fresh
 * kernel or accept a stale one. These witnesses drive BOTH implementations over
 * the same trees, and exercise the build script's own conservation, portability and
 * exclusive-publication contracts as real processes.
 *
 * RETAINED RED WITNESSES
 * ----------------------
 *   P1  the fingerprint was computed only AFTER compilation, so an artifact built
 *       from inputs A could be published with provenance claiming inputs B.
 *   P2  only DIRECT `src/*.elm` files were fingerprinted; a nested Elm module was
 *       an effective build input that the digest could not see.
 *   P3  the direct-invocation guard compared `new URL(import.meta.url).pathname`
 *       against `process.argv[1]`, which never matches in a percent-encoded
 *       directory — `main()` silently never ran and the build still exited 0.
 *   P4  two concurrent builds shared one output path with no exclusion.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { computeBuildInputDigest as hostDigest } from "../task-work-ledger/kernel-integrity"
// The build script is plain ESM with no emitted declaration file. The suppression is
// scoped to THIS import (the REAL module the build runs) rather than loosening a
// project-wide compiler option, and it must sit directly above the import line.
// @ts-expect-error -- the .mjs build script ships no declaration file
import { computeBuildInputDigest as buildDigest, computeCompilerIdentity } from "../../../elm/task-work-ledger/scripts/kernel-build-inputs.mjs"

const PROJECT = fileURLToPath(new URL("../../../elm/task-work-ledger/", import.meta.url))
const COMPILER = fileURLToPath(
	new URL("../../../elm/completion-authority/vendor/elm", import.meta.url),
)
const COMPILER_IDENTITY = computeCompilerIdentity(COMPILER, "0.19.2")
const SCRIPT = path.join(PROJECT, "scripts", "kernel-build-inputs.mjs")

let scratch: string

beforeEach(() => {
	scratch = fs.mkdtempSync(path.join(os.tmpdir(), "kic01-provenance-"))
})

afterEach(() => {
	fs.rmSync(scratch, { recursive: true, force: true })
})

/** A complete copy of the kernel project's TRACKED build inputs. */
function copyProject(target: string): string {
	fs.mkdirSync(target, { recursive: true })
	for (const entry of ["elm.json", "kernel-protocol.txt"]) {
		fs.copyFileSync(path.join(PROJECT, entry), path.join(target, entry))
	}
	for (const sub of ["src", "scripts"]) {
		fs.mkdirSync(path.join(target, sub), { recursive: true })
		for (const name of fs.readdirSync(path.join(PROJECT, sub))) {
			const from = path.join(PROJECT, sub, name)
			if (fs.statSync(from).isFile()) fs.copyFileSync(from, path.join(target, sub, name))
		}
	}
	return target
}

function bothDigests(root: string, compilerIdentity = COMPILER_IDENTITY) {
	return {
		build: buildDigest({ rootDir: root, compilerIdentity }),
		host: hostDigest(root, compilerIdentity),
	}
}

describe("fingerprint parity between the build and the host (B03)", () => {
	it("agrees for identical inputs and conserves every declared material class", () => {
		const baseline = bothDigests(copyProject(path.join(scratch, "pristine")))
		expect(baseline.build).toBe(baseline.host)

		const cases: Array<{ name: string; changed: boolean; mutate: (root: string) => void }> = [
			{
				name: "material elm source",
				changed: true,
				mutate: (root) => fs.appendFileSync(path.join(root, "src", "Codec.elm"), "\n-- mutated\n"),
			},
			{
				name: "build script",
				changed: true,
				mutate: (root) =>
					fs.appendFileSync(path.join(root, "scripts", "build-elm.sh"), "\n# mutated\n"),
			},
			{
				name: "protocol identity",
				changed: true,
				mutate: (root) =>
					fs.writeFileSync(
						path.join(root, "kernel-protocol.txt"),
						"clinemm.task-work-ledger.protocol.v3\n",
					),
			},
			{
				name: "dependency configuration",
				changed: true,
				mutate: (root) => fs.appendFileSync(path.join(root, "elm.json"), "\n"),
			},
			{
				// P2: invisible to the predecessor's direct-only discovery.
				name: "nested elm module",
				changed: true,
				mutate: (root) => {
					fs.mkdirSync(path.join(root, "src", "Nested"))
					fs.writeFileSync(
						path.join(root, "src", "Nested", "Mod.elm"),
						"module Nested.Mod exposing (x)\n\nx = 1\n",
					)
				},
			},
			{
				name: "irrelevant file",
				changed: false,
				mutate: (root) => fs.writeFileSync(path.join(root, "src", "notes.txt"), "irrelevant\n"),
			},
			{
				name: "relocated project path",
				changed: false,
				mutate: () => {},
			},
		]

		for (const [index, testCase] of cases.entries()) {
			const root = copyProject(path.join(scratch, `case-${index}`))
			testCase.mutate(root)
			const observed = bothDigests(root)
			expect(observed.build, `parity: ${testCase.name}`).toBe(observed.host)
			expect(observed.build !== baseline.build, `conservation: ${testCase.name}`).toBe(
				testCase.changed,
			)
		}
	})

	it("conserves the COMPILER identity as a material input (B02)", () => {
		const root = copyProject(path.join(scratch, "compiler"))
		const baseline = bothDigests(root)
		const other = bothDigests(root, computeCompilerIdentity(COMPILER, "0.19.1"))
		expect(other.build).toBe(other.host)
		expect(other.build).not.toBe(baseline.build)
	})
})

function runScript(args: string[], cwd: string): { status: number } {
	try {
		execFileSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: "utf8" })
		return { status: 0 }
	} catch (error) {
		return { status: (error as { status?: number }).status ?? -1 }
	}
}

describe("build publication conservation and portability (B01, B06)", () => {
	function withArtifact(root: string): string {
		const vendor = path.join(root, "vendor")
		fs.mkdirSync(vendor, { recursive: true })
		const artifact = path.join(vendor, "task-work-ledger.js")
		fs.copyFileSync(path.join(PROJECT, "vendor", "task-work-ledger.js"), artifact)
		return artifact
	}

	it("refuses to publish provenance when a material input moves during compilation (B01)", () => {
		const root = copyProject(path.join(scratch, "conservation"))
		const artifact = withArtifact(root)
		const captured = path.join(scratch, "captured.txt")
		// PHASE 1 — the build subject is captured BEFORE the compiler runs.
		expect(
			runScript(
				[
					"--capture-digest",
					captured,
					"--root",
					root,
					"--compiler",
					COMPILER,
					"--compiler-version",
					"0.19.2",
				],
				root,
			).status,
		).toBe(0)
		expect(fs.readFileSync(captured, "utf8").trim()).toMatch(/^sha256:[0-9a-f]{64}$/)

		// The compiler is running and a material input advances.
		fs.appendFileSync(path.join(root, "src", "Main.elm"), "\n-- advanced during compilation\n")

		// PHASE 2 — publication must refuse rather than claim inputs it never saw.
		// P1: at ENTRY the fingerprint was taken here, so this published happily.
		const metadata = path.join(root, "vendor", "refused.build.json")
		const publish = runScript(
			[
				"--write-metadata",
				"--root",
				root,
				"--artifact",
				artifact,
				"--metadata",
				metadata,
				"--compiler",
				COMPILER,
				"--compiler-version",
				"0.19.2",
				"--expect-digest",
				captured,
			],
			root,
		)
		expect(publish.status).toBe(4)
		expect(fs.existsSync(metadata)).toBe(false)
	})

	it("emits metadata when invoked directly from a path containing a space (B06)", () => {
		// A percent-encoded directory name is the case the URL-pathname comparison could
		// never match, so `main()` silently never ran while the exit code stayed 0.
		const spacedRoot = copyProject(path.join(scratch, "space dir", "twl"))
		withArtifact(spacedRoot)
		const metadata = path.join(spacedRoot, "vendor", "portable.build.json")
		const stdout = execFileSync(
			process.execPath,
			[
				path.join(spacedRoot, "scripts", "kernel-build-inputs.mjs"),
				"--write-metadata",
				"--root",
				".",
				"--artifact",
				"vendor/task-work-ledger.js",
				"--metadata",
				"vendor/portable.build.json",
				"--compiler",
				COMPILER,
				"--compiler-version",
				"0.19.2",
			],
			{ cwd: spacedRoot, encoding: "utf8" },
		)
		expect(stdout).toContain("buildInputDigest")
		expect(fs.existsSync(metadata)).toBe(true)
		const document = JSON.parse(fs.readFileSync(metadata, "utf8")) as {
			artifactDigest: string
			protocolCompatibility: string
		}
		expect(document.protocolCompatibility).toBe("clinemm.task-work-ledger.protocol.v2")
		// Metadata genuinely describes the bytes, not merely "a file was written".
		expect(document.artifactDigest).toBe(`sha256:${require("node:crypto").createHash("sha256").update(fs.readFileSync(path.join(spacedRoot, "vendor", "task-work-ledger.js"))).digest("hex")}`)
	})
})
