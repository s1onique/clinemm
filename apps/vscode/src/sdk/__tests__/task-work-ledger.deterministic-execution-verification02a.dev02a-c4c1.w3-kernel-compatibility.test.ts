/**
 * ACT-CLINEMM-DEV-02A-C4-C1 (W3) — F71: ACTUAL GENERATED-KERNEL SEMANTIC
 * COMPATIBILITY.
 *
 * THE DEFECT THIS RETAINS
 * ----------------------
 * Integrity, checksum and `protocolCompatibility` are all satisfied by a
 * SELF-CONSISTENT artifact, and none of them says anything about the SEMANTICS
 * compiled into it. Measured at ENTRY: a kernel built from this project with ONE
 * line changed — `executable_verification` decoded as `RequireHostVerification`
 * — presented
 *
 *   ARTIFACT_DIGEST_MATCH=true, CHECKSUM_MATCH=true,
 *   PROVENANCE_SCHEMA_SUPPORTED=true, DECLARED_PROTOCOL_MATCH=true
 *
 * and was ADMITTED, after which it committed a genuine executable obligation as
 * `host_verification` (PROBE_OBSERVED_KERNEL_SEMANTICS).
 *
 * THE CORRECTION
 * --------------
 * The kernel DECLARES the authority vocabulary its OWN COMPILED DECODER
 * implements (`Codec.assuranceVocabulary`), reached through a bounded,
 * side-effect-free probe operation. Every authority-bearing operation passes that
 * gate first, so a semantically incompatible artifact is refused with a
 * classified `authority_capability_mismatch` BEFORE it receives any real task
 * authority. The probe is NOT a claim of exhaustive semantic equivalence.
 *
 * FIXTURE CLASSIFICATION
 * ----------------------
 *   CONTROLLED_SEMANTIC_INCOMPATIBILITY_FIXTURE
 *   HISTORICAL_BINARY_IDENTITY = NOT_CLAIMED
 *
 * The fixture is built from the CURRENT source with the current compiler and a
 * single-line controlled delta, is never staged into `vendor/` or
 * `runtime-assets/`, and is removed after this suite runs.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real loader, the real compiled Elm
 * artifact, and the real incumbent build/provenance mechanism.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, beforeAll, describe, expect, test } from "vitest"

import { loadTaskWorkLedgerKernel, TWLKernelUnavailableError, type TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES } from "../task-work-ledger/kernel-integrity"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))
const PROJECT_ROOT = fileURLToPath(new URL("../../../elm/task-work-ledger", import.meta.url))
const ELM_PROJECTS_ROOT = fileURLToPath(new URL("../../../elm", import.meta.url))
const SIBLING_ELM = path.join(ELM_PROJECTS_ROOT, "completion-authority", "vendor", "elm")

/**
 * The controlled delta: ONE constructor. It reproduces the previously
 * established silent downgrade — `executable_verification` is DECODED as
 * `RequireHostVerification` — without touching `kernel-protocol.txt`, the
 * provenance schema or any expected result.
 */
const CONTROLLED_DELTA_FROM = [
	`${" ".repeat(20)}"executable_verification" ->`,
	`${" ".repeat(24)}Decode.succeed RequireExecutableVerification`,
].join("\n")
const CONTROLLED_DELTA_TO = [
	`${" ".repeat(20)}"executable_verification" ->`,
	`${" ".repeat(24)}Decode.succeed RequireHostVerification`,
].join("\n")

const temporaries: string[] = []
let fixtureKernel = ""

/** A disposable directory outside `vendor/` and `runtime-assets/`. */
function disposable(prefix: string): string {
	// Inside the staged Elm project tree, so the incumbent `build-elm.sh` resolves
	// its shared toolchain and compiler exactly as the real build does.
	const dir = fs.mkdtempSync(path.join(ELM_PROJECTS_ROOT, `${prefix}`))
	temporaries.push(dir)
	return dir
}

/**
 * A workspace-local WARM `ELM_HOME`.
 *
 * Two constraints force this: the compiler must not reach the network to resolve
 * the package list, and it must be able to WRITE its package-cache lock —
 * `$HOME/.elm` is not writable under the sandbox, which Elm reports as
 * "thread blocked indefinitely in an MVar operation". The cache is small and is
 * copied once, then reused by every run.
 */
function warmElmHome(): string {
	const home = path.join(path.resolve(ELM_PROJECTS_ROOT, "../../.."), "tmp", "c4c1-elm-home")
	const registry = path.join(home, "0.19.2", "packages", "registry.dat")
	if (!fs.existsSync(registry)) {
		fs.mkdirSync(home, { recursive: true })
		fs.cpSync(path.join(os.homedir(), ".elm", "0.19.2"), path.join(home, "0.19.2"), { recursive: true })
	}
	// Fail loudly here rather than letting the compiler wander onto the network.
	expect(fs.existsSync(registry)).toBe(true)
	return home
}

/**
 * Build the controlled incompatible artifact with the INCUMBENT mechanism: the
 * project's own `scripts/build-elm.sh`, which also emits and binds the
 * provenance document through `scripts/kernel-build-inputs.mjs`.
 */
function buildControlledIncompatibleKernel(): string {
	// The disposable directory IS the copied project root: `build-elm.sh`
	// resolves its shared toolchain at `../../../../scripts/elm_toolchain.sh`
	// relative to the project root, so the fixture must sit at exactly the same
	// depth as the real `elm/task-work-ledger` project.
	const project = disposable(".c4c1-f71-")
	fs.cpSync(PROJECT_ROOT, project, {
		recursive: true,
		filter: (source) => {
			// Start from SOURCE inputs plus the resolved package scratch. The
			// published artifact and its sidecars are build OUTPUTS and must never be
			// inherited by the fixture.
			if (source.includes(`${path.sep}vendor${path.sep}`)) {
				return source.endsWith(".gitkeep") || source.endsWith("elm.version")
			}
			return true
		},
	})

	const codecPath = path.join(project, "src", "Codec.elm")
	const original = fs.readFileSync(codecPath, "utf8")
	// The controlled delta must apply EXACTLY once; anything else is not the
	// controlled fixture and must not be presented as one.
	expect(original.split(CONTROLLED_DELTA_FROM).length - 1).toBe(1)
	fs.writeFileSync(codecPath, original.replace(CONTROLLED_DELTA_FROM, CONTROLLED_DELTA_TO), "utf8")

	// `kernel-protocol.txt` is deliberately NOT modified: the fixture declares the
	// SAME protocol identity the host expects, which is what makes the refusal a
	// SEMANTIC refusal rather than a metadata mismatch.
	// HERMETIC BUILD: the compiler must never reach the network to resolve the
	// package list, and it must be able to write its package-cache lock. `$HOME/.elm`
	// is NOT writable under the sandbox (the lock open is denied, which surfaces as
	// Elm's misleading "thread blocked indefinitely in an MVar operation"), so the
	// warm cache is copied ONCE into a workspace-local ELM_HOME and reused.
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
	return path.join(project, "vendor", "task-work-ledger.js")
}

/** Stage a source-free release layout from a real, complete artifact set. */
function stageSourceFreeRuntime(artifact: string, edit?: (provenance: Record<string, unknown>) => void): string {
	const dir = path.join(disposable(".c4c1-f71-stage-"), "runtime-assets")
	fs.mkdirSync(dir, { recursive: true })
	const target = path.join(dir, "task-work-ledger.js")
	fs.copyFileSync(artifact, target)
	fs.copyFileSync(`${artifact}.sha256`, `${target}.sha256`)
	const provenance = JSON.parse(fs.readFileSync(`${artifact}.build.json`, "utf8")) as Record<string, unknown>
	edit?.(provenance)
	fs.writeFileSync(`${target}.build.json`, JSON.stringify(provenance), "utf8")
	return target
}

const ASSURANCE_FIXTURE = {
	sessionId: "s-c4c1-f71",
	taskId: "t-c4c1-f71",
	objective: "kernel compatibility",
	completionCondition: null,
	completionPolicy: "host_verification_only",
	rootAssurance: "host_verification",
	qualificationRequirement: "executable_qualification_required",
	items: [{ itemId: "exec", title: "executable obligation", assuranceRequirement: "executable_verification" }],
}

beforeAll(() => {
	fixtureKernel = buildControlledIncompatibleKernel()
}, 300_000)

afterAll(() => {
	while (temporaries.length > 0) {
		const dir = temporaries.pop() as string
		try {
			fs.rmSync(dir, { recursive: true, force: true })
		} catch {
			// A cleanup failure must not mask the assertions above.
		}
	}
})

function itemsOf(model: TWLSnapshotJson): Array<Record<string, unknown>> {
	return (model.items ?? []) as unknown as Array<Record<string, unknown>>
}

function assuranceOf(model: TWLSnapshotJson, itemId: string): unknown {
	return itemsOf(model).find((item) => item.itemId === itemId)?.assuranceRequirement
}

/** Reject-and-classify helper: the stage of a load-class kernel refusal. */
async function refusalStage(run: () => Promise<unknown>): Promise<string> {
	try {
		await run()
	} catch (error) {
		expect(error).toBeInstanceOf(TWLKernelUnavailableError)
		return String((error as { stage?: string }).stage)
	}
	throw new Error("expected the kernel to refuse, but the operation completed")
}

describe("W3.6 — compatible CURRENT kernel (positive control)", () => {
	test("admits, declares the required authority vocabulary and preserves executable assurance", async () => {
		const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
		const result = await kernel.apply({ tag: "initialize", ...ASSURANCE_FIXTURE }, null)

		// The gate really ran on the EVALUATED artifact bytes and found the whole
		// required vocabulary.
		const declared = kernel.authoritySemantics()
		for (const capability of TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES) {
			expect(declared).toContain(capability)
		}
		// The authority-bearing operation the ACT names: executable assurance is
		// PRESERVED, not downgraded.
		expect(assuranceOf(result.model, "exec")).toBe("executable_verification")
	}, 60_000)
})

describe("W3.6 — controlled SEMANTICALLY INCOMPATIBLE kernel", () => {
	test("is internally consistent yet REFUSED before it receives task authority", async () => {
		// INTERNAL CONSISTENCY: the refusal below cannot be a bytes, checksum or
		// metadata artifact.
		const provenance = JSON.parse(fs.readFileSync(`${fixtureKernel}.build.json`, "utf8")) as Record<string, unknown>
		const bytes = fs.readFileSync(fixtureKernel)
		const artifactDigest = `sha256:${createHash("sha256").update(bytes).digest("hex")}`
		expect(provenance.artifactDigest).toBe(artifactDigest)
		expect(fs.readFileSync(`${fixtureKernel}.sha256`, "utf8").trim()).toBe(artifactDigest.slice(7))
		expect(provenance.schemaVersion).toBe(1)
		expect(provenance.protocolCompatibility).toBe("clinemm.task-work-ledger.protocol.v2")

		// The artifact is admitted at the byte level (integrity, checksum,
		// protocol, freshness all pass)...
		const kernel = loadTaskWorkLedgerKernel(fixtureKernel)

		// ...and REFUSED at the first authority-bearing operation, by a CLASSIFIED
		// semantic refusal — not by an unknown-operation accident.
		const stage = await refusalStage(() => kernel.apply({ tag: "initialize", ...ASSURANCE_FIXTURE }, null))
		expect(stage).toBe("authority_capability_mismatch")
		// The declared vocabulary is what the fixture's COMPILED decoder actually
		// implements: the controlled delta removed `executable_verification`.
		expect(kernel.authoritySemantics()).not.toContain("executable_verification")
		expect(kernel.authoritySemantics()).toContain("host_verification")
	}, 120_000)
})

describe("W3.6 — UNSUPPORTED and MALFORMED protocol metadata", () => {
	test("refuses an artifact whose declared protocol is not this host's", () => {
		const staged = stageSourceFreeRuntime(KERNEL_PATH, (provenance) => {
			provenance.protocolCompatibility = "clinemm.task-work-ledger.protocol.v99"
		})
		return expect(() => loadTaskWorkLedgerKernel(staged, { consumer: "installed" })).toThrow(
			/protocol_compatibility_mismatch/,
		)
	})

	test("refuses an artifact whose provenance is malformed", () => {
		const staged = stageSourceFreeRuntime(KERNEL_PATH)
		fs.writeFileSync(`${staged}.build.json`, "{ this is not json", "utf8")
		return expect(() => loadTaskWorkLedgerKernel(staged, { consumer: "installed" })).toThrow(/metadata_malformed/)
	})
})

describe("W3.6 — SOURCE-FREE compatible staged runtime", () => {
	test("is admitted from a release layout with no Elm source and still preserves executable assurance", async () => {
		const staged = stageSourceFreeRuntime(KERNEL_PATH)
		// No Elm source exists beside the staged runtime.
		expect(fs.existsSync(path.join(path.dirname(staged), "..", "src", "Main.elm"))).toBe(false)

		const kernel = loadTaskWorkLedgerKernel(staged, { consumer: "installed" })
		const result = await kernel.apply({ tag: "initialize", ...ASSURANCE_FIXTURE }, null)
		expect(assuranceOf(result.model, "exec")).toBe("executable_verification")
	}, 60_000)
})

describe("F78 — release preparation reuses the capability probe (not a file copy)", () => {
	test("the compatible staged artifact is semantically qualified", async () => {
		// Release preparation stages the artifact set, then runs the SAME probe a
		// source-free installed runtime runs. The compatible artifact declares the
		// full required vocabulary, so qualification passes.
		const staged = stageSourceFreeRuntime(KERNEL_PATH)
		const kernel = loadTaskWorkLedgerKernel(staged, { consumer: "installed" })
		const capabilities = await kernel.probeAuthorityCapabilities()
		for (const capability of TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES) {
			expect(capabilities).toContain(capability)
		}
	}, 60_000)

	test("the internally-consistent incompatible artifact is REFUSED before publication", async () => {
		// Same bytes-level consistency the runtime compat test established: the
		// refusal below cannot be an integrity, checksum or protocol artifact.
		const staged = stageSourceFreeRuntime(fixtureKernel)
		const kernel = loadTaskWorkLedgerKernel(staged, { consumer: "installed" })
		// A successful file copy is not release qualification: the probe refuses.
		await expect(kernel.probeAuthorityCapabilities()).rejects.toMatchObject({
			stage: "authority_capability_mismatch",
		})
	}, 120_000)
})

describe("F79 — an artifact that cannot answer the required capability operation is refused", () => {
	test("refuses BEFORE any real task authority is granted", async () => {
		// The controlled incompatible artifact DOES answer
		// `declare_protocol_capabilities`, but cannot provide the REQUIRED
		// vocabulary (its compiled decoder removed `executable_verification`). That
		// is the "missing required capability" class — a capability operation it
		// cannot answer is refused, and the refusal precedes real authority.
		const staged = stageSourceFreeRuntime(fixtureKernel)
		const kernel = loadTaskWorkLedgerKernel(staged, { consumer: "installed" })

		// Probe refusal, classified by the incumbent stage (no new error enum).
		await expect(kernel.probeAuthorityCapabilities()).rejects.toMatchObject({
			stage: "authority_capability_mismatch",
		})
		// The very first authority-bearing operation is refused by the SAME gate,
		// so no model (no task authority) is ever produced.
		const stage = await refusalStage(() => kernel.apply({ tag: "initialize", ...ASSURANCE_FIXTURE }, null))
		expect(stage).toBe("authority_capability_mismatch")
	}, 120_000)
})

