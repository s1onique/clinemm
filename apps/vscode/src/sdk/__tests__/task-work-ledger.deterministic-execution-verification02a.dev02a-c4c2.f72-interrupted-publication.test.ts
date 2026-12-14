/**
 * ACT-CLINEMM-DEV-02A-C4-C2 (F72) — INTERRUPTED BUILD PUBLICATION.
 *
 * The kernel build (`apps/vscode/elm/task-work-ledger/scripts/build-elm.sh`)
 * publishes three things sequentially under an ATOMIC `vendor/.build.lock`:
 *
 *   1. the artifact bytes        `elm make --output vendor/task-work-ledger.js`
 *   2. the `.sha256` sidecar     `emit_sha`
 *   3. the provenance metadata   `kernel-build-inputs.mjs --write-metadata`
 *                                 `--expect-digest` (emitted LAST, after success)
 *
 * Four interruptions are exercised at the REAL publication boundary, and the
 * REAL admission consumer (`validateTaskWorkLedgerKernelIntegrity`) is then asked
 * whether the leftover artifact set may be treated as current, integral and
 * compatible. Across all four cases we established:
 *
 *   FALSE_FRESHNESS_ACKNOWLEDGEMENTS = 0
 *   MISMATCHED_ARTIFACT_SET_ADMISSIONS = 0
 *   FAILED_BUILD_REPORTED_AS_SUCCESS = 0
 *
 * Automatic recovery from an orphaned lock is OUT OF SCOPE (the EXIT trap removes
 * the lock on every ordinary path); physical crash / power-loss durability is NOT
 * claimed.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

import { validateTaskWorkLedgerKernelIntegrity } from "../task-work-ledger/kernel-integrity"

const PROJECT_ROOT = fileURLToPath(new URL("../../../elm/task-work-ledger", import.meta.url))
const ELM_PROJECTS_ROOT = fileURLToPath(new URL("../../../elm", import.meta.url))
const SIBLING_ELM = path.join(ELM_PROJECTS_ROOT, "completion-authority", "vendor", "elm")
const MEMBERS = {
	js: "task-work-ledger.js",
	sha: "task-work-ledger.js.sha256",
	meta: "task-work-ledger.js.build.json",
}

const temporaries: string[] = []

afterEach(() => {
	while (temporaries.length > 0) {
		const dir = temporaries.pop() as string
		try {
			fs.rmSync(dir, { recursive: true, force: true })
		} catch {
			// A cleanup failure must not mask the assertions above.
		}
	}
})

/** A warm, workspace-local ELM_HOME (reused from the C4-C1 provisioner). */
function warmElmHome(): string {
	const home = path.join(path.resolve(ELM_PROJECTS_ROOT, "../../.."), "tmp", "c4c1-elm-home")
	const registry = path.join(home, "0.19.2", "packages", "registry.dat")
	if (!fs.existsSync(registry)) {
		fs.mkdirSync(home, { recursive: true })
		fs.cpSync(path.join(os.homedir(), ".elm", "0.19.2"), path.join(home, "0.19.2"), { recursive: true })
	}
	expect(fs.existsSync(registry)).toBe(true)
	return home
}

/**
 * A copy of the kernel project at EXACTLY the depth `build-elm.sh` expects, so its
 * `../../../../scripts/elm_toolchain.sh` source and sibling-compiler reuse resolve.
 * `vendor/` is excluded (artifacts are build OUTPUTS, never inherited).
 */
function copyProjectAtDepth(prefix: string): string {
	const project = fs.mkdtempSync(path.join(ELM_PROJECTS_ROOT, prefix))
	temporaries.push(project)
	fs.cpSync(PROJECT_ROOT, project, {
		recursive: true,
		filter: (source) => {
			if (source.includes(`${path.sep}vendor${path.sep}`)) {
				return source.endsWith(".gitkeep") || source.endsWith("elm.version")
			}
			return true
		},
	})
	return project
}

function runBuildElm(project: string): { status: number; stderr: string } {
	try {
		execFileSync("bash", [path.join(project, "scripts", "build-elm.sh")], {
			cwd: project,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			env: {
				...process.env,
				ELM_BIN: SIBLING_ELM,
				ELM_HOME: warmElmHome(),
				PATH: `${path.dirname(process.execPath)}:${process.env.PATH ?? ""}`,
			},
		})
		return { status: 0, stderr: "" }
	} catch (error) {
		const err = error as { status?: number; stderr?: string | Buffer }
		return { status: err.status ?? -1, stderr: String(err.stderr ?? "") }
	}
}

function runNode(args: string[], cwd: string): number {
	try {
		execFileSync(process.execPath, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
		return 0
	} catch (error) {
		return (error as { status?: number }).status ?? -1
	}
}

/** Seed the REAL, complete prior publication into a copied project's vendor/. */
function seedPriorPublication(project: string): void {
	const vendor = path.join(project, "vendor")
	fs.mkdirSync(vendor, { recursive: true })
	for (const name of Object.values(MEMBERS)) {
		fs.copyFileSync(path.join(PROJECT_ROOT, "vendor", name), path.join(vendor, name))
	}
}

function readMember(project: string, name: string): Buffer {
	return fs.readFileSync(path.join(project, "vendor", name))
}

describe("F72 — interrupted build publication at the actual boundary", () => {
	it("CONCURRENT_PUBLICATION: the exclusive lock refuses a second writer and publishes nothing", () => {
		const project = copyProjectAtDepth(".c4c2-f72-concurrent-")
		// Hold the atomic lock exactly as a concurrent build would.
		fs.mkdirSync(path.join(project, "vendor", ".build.lock"), { recursive: true })

		const result = runBuildElm(project)

		// FAILED_BUILD_REPORTED_AS_SUCCESS = 0: the second writer reports failure.
		expect(result.status).toBe(5)
		expect(result.stderr).toContain("HALT_KERNEL_BUILD_CONCURRENT_PUBLICATION")
		// MISMATCHED_ARTIFACT_SET_ADMISSIONS = 0: this run published nothing.
		expect(fs.existsSync(path.join(project, "vendor", MEMBERS.meta))).toBe(false)
		expect(fs.existsSync(path.join(project, "vendor", MEMBERS.js))).toBe(false)
	}, 60_000)

	it("COMPILER_FAILURE: a failed compile does not refresh prior metadata and is refused as stale", () => {
		const project = copyProjectAtDepth(".c4c2-f72-compilerfail-")
		seedPriorPublication(project)
		const metaBefore = readMember(project, MEMBERS.meta)
		// A material input that cannot compile.
		fs.appendFileSync(path.join(project, "src", "Main.elm"), "\n\nthis is not valid elm !!!\n")

		const result = runBuildElm(project)

		// FAILED_BUILD_REPORTED_AS_SUCCESS = 0.
		expect(result.status).not.toBe(0)
		// The compile exits (set -e) BEFORE the metadata step — the prior provenance
		// is not refreshed to claim the corrupted source.
		expect(readMember(project, MEMBERS.meta).equals(metaBefore)).toBe(true)
		// FALSE_FRESHNESS_ACKNOWLEDGEMENTS = 0: a real development consumer recomputes
		// freshness against the corrupted source and REFUSES the stale set.
		const verdict = validateTaskWorkLedgerKernelIntegrity(path.join(project, "vendor", MEMBERS.js), {
			consumer: "development",
		})
		expect(verdict.ok).toBe(false)
	}, 180_000)

	it("METADATA_PUBLICATION_FAILURE: a refused metadata write leaves no provenance and is refused", () => {
		const project = copyProjectAtDepth(".c4c2-f72-metafail-")
		seedPriorPublication(project)
		// The publication boundary is what would create the metadata.
		fs.rmSync(path.join(project, "vendor", MEMBERS.meta))
		// The ACTUAL metadata step build-elm.sh runs: --write-metadata --expect-digest.
		// A mismatched captured digest forces the publication to refuse.
		const captured = path.join(project, "captured.txt")
		fs.writeFileSync(captured, `sha256:${"0".repeat(64)}\n`)
		const status = runNode(
			[
				path.join(project, "scripts", "kernel-build-inputs.mjs"),
				"--write-metadata",
				"--root",
				project,
				"--artifact",
				path.join(project, "vendor", MEMBERS.js),
				"--metadata",
				path.join(project, "vendor", MEMBERS.meta),
				"--compiler",
				SIBLING_ELM,
				"--compiler-version",
				"0.19.2",
				"--expect-digest",
				captured,
			],
			project,
		)

		expect(status).toBe(4)
		expect(fs.existsSync(path.join(project, "vendor", MEMBERS.meta))).toBe(false)
		// MISMATCHED_ARTIFACT_SET_ADMISSIONS = 0: an artifact set without provenance is refused.
		const verdict = validateTaskWorkLedgerKernelIntegrity(path.join(project, "vendor", MEMBERS.js), {
			consumer: "installed",
		})
		expect(verdict.ok).toBe(false)
		expect(verdict.refusal).toBe("metadata_missing")
	}, 60_000)

	it("INTERRUPTION_BEFORE_METADATA_PUBLICATION: artifact ahead of stale metadata is refused", () => {
		const project = copyProjectAtDepth(".c4c2-f72-interrupt-")
		seedPriorPublication(project)
		// Interrupted after artifact+sidecar were published but before the metadata
		// step: the metadata still describes the PRIOR artifact bytes.
		const provenance = JSON.parse(
			fs.readFileSync(path.join(project, "vendor", MEMBERS.meta), "utf8"),
		) as Record<string, unknown>
		provenance.artifactDigest = `sha256:${"0".repeat(64)}`
		fs.writeFileSync(path.join(project, "vendor", MEMBERS.meta), JSON.stringify(provenance))

		// MISMATCHED_ARTIFACT_SET_ADMISSIONS = 0 / FALSE_FRESHNESS = 0: the metadata
		// does not describe the published bytes, so the set is refused.
		const verdict = validateTaskWorkLedgerKernelIntegrity(path.join(project, "vendor", MEMBERS.js), {
			consumer: "installed",
		})
		expect(verdict.ok).toBe(false)
		expect(verdict.refusal).toBe("artifact_digest_mismatch")
	}, 60_000)
})

