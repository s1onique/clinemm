/**
 * ACT-CLINEMM-DEV-02A-C3-C5-C1 (W1/P01-P05, W2/L01-L03, W5) — KERNEL ADMISSION,
 * RELEASE-PREPARATION INTEGRATION AND VALIDATED-BYTE CONSERVATION.
 *
 * WHY THIS SUITE EXISTS
 * ---------------------
 * The predecessor's provenance gate (`kernel-integrity.ts`) was correct about the
 * bytes but was never wired into the consumer that actually ships them, so the
 * installed runtime refused the kernel it shipped with. These witnesses drive the
 * REAL seams:
 *
 *   - `scripts/build_dogfood_vsix_lib.py:stage_elm_kernel_runtime_asset` (the
 *     release-preparation staging consumer), invoked as a real process;
 *   - `elm-bridge.ts:loadTaskWorkLedgerKernel` (the SINGLE real loader);
 *   - `TaskWorkLedgerCoordinator` over that loader, for an authority-bearing
 *     transition against a SOURCE-FREE staged runtime;
 *   - `vitest` never once writes `verified` itself: the kernel decides.
 *
 * RED WITNESSES THESE CONTROLS RETAIN (executed at ENTRY before the corrections)
 * -----------------------------------------------------------------------------
 *   R1  staging emitted 12 files for six kernels and NO `.build.json`, and the
 *       loader refused the staged runtime with `metadata_missing`.
 *   R2  a development consumer whose Elm project could not be resolved was
 *       silently reclassified `installed`, losing freshness entirely.
 *   R3  the loader validated one read of the artifact and evaluated a SECOND
 *       unvalidated read of the same pathname.
 *   R4  an artifact whose own checksum matched itself could be published as
 *       current after a material source advanced.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { loadTaskWorkLedgerKernel, type TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const PROJECT = fileURLToPath(new URL("../../../elm/task-work-ledger/", import.meta.url))
const REPO = fileURLToPath(new URL("../../../../../", import.meta.url))
const VENDOR = path.join(PROJECT, "vendor")
const MEMBERS = {
	js: "task-work-ledger.js",
	sha: "task-work-ledger.js.sha256",
	meta: "task-work-ledger.js.build.json",
}

/**
 * ACT-CLINEMM-DEV-02A-C4-C2 (F68) — EXPLICIT TRUSTED CONSUMER CONTEXT.
 *
 * Every witness that exercises a SOURCE-FREE release-layout artifact (the shape the
 * packaged runtime consumes — `runtime-assets/` with no Elm source and no compiler)
 * declares `installed` explicitly instead of relying on the `runtime-assets`
 * pathname to imply it. A pathname must not grant the source-free ride.
 */
const INSTALLED: { consumer: "installed" } = { consumer: "installed" }

let scratch: string

beforeEach(() => {
	scratch = fs.mkdtempSync(path.join(os.tmpdir(), "kic01-admission-"))
})

afterEach(() => {
	fs.rmSync(scratch, { recursive: true, force: true })
})

/**
 * A SOURCE-FREE release layout: `runtime-assets/` holds only the released artifact
 * set — no Elm source, no `elm.json`, no compiler. This is what the packaged
 * extension evaluates.
 */
function releaseLayout(label: string): string {
	const dir = path.join(scratch, label, "runtime-assets")
	fs.mkdirSync(dir, { recursive: true })
	for (const name of Object.values(MEMBERS)) {
		fs.copyFileSync(path.join(VENDOR, name), path.join(dir, name))
	}
	return dir
}

const STAGING_PROGRAM = `
import json, shutil, sys
from pathlib import Path

repo = Path(sys.argv[1]).resolve()
out = Path(sys.argv[2]).resolve()
mode = sys.argv[3] if len(sys.argv) > 3 else "stage"
sys.path.insert(0, str(repo / "scripts"))
import build_dogfood_vsix_lib as lib

stage = out / "apps" / "vscode"
for kernel in lib._ELM_KERNELS:
    for key in ("source_js", "source_sha"):
        src = repo / "apps" / "vscode" / kernel[key]
        dst = stage / kernel[key]
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
    if kernel.get("source_metadata"):
        src = repo / "apps" / "vscode" / kernel["source_metadata"]
        dst = stage / kernel["source_metadata"]
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)

project = repo / "apps" / "vscode" / "elm" / "task-work-ledger"
target = stage / "elm" / "task-work-ledger"
for relative in ("elm.json", "kernel-protocol.txt", "scripts/build-elm.sh",
                 "scripts/kernel-build-inputs.mjs"):
    dst = target / relative
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(project / relative, dst)
for source in (project / "src").glob("*.elm"):
    dst = target / "src" / source.name
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, dst)

if mode == "stale":
    # Advance a MATERIAL input AFTER the build; artifact and provenance untouched,
    # so the artifact's own checksum still matches itself.
    advanced = target / "src" / "Main.elm"
    advanced.write_text(advanced.read_text() + "\\n-- advanced material input\\n")

# ACT-CLINEMM-DEV-02A-C4-C2 (F78) — semantic qualification is orthogonal to this
# F53 admission witness, and the synthetic stage tree is not a runnable Elm
# kernel, so the F78 gate is stubbed here. F78 itself is qualified by
# scripts/tests/test_release_capability_probe_agreement.py.
lib._probe_staged_kernel_capabilities = lambda **_: ("host_verification", "executable_verification")
try:
    lib.stage_elm_kernel_runtime_asset(stage)
    staged = stage / "runtime-assets"
    print(json.dumps({"outcome": "staged", "members": sorted(p.name for p in staged.iterdir())}))
    shutil.copytree(staged, out / "runtime-assets")
except lib.BuildError as exc:
    print(json.dumps({"outcome": "refused", "message": str(exc)}))
`

function runStaging(mode: "stage" | "stale"): { outcome: string; members?: string[]; message?: string } {
	const out = path.join(scratch, `staging-${mode}`)
	fs.mkdirSync(out, { recursive: true })
	const stdout = execFileSync("python3", ["-c", STAGING_PROGRAM, REPO, out, mode], {
		encoding: "utf8",
		env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
	})
	return JSON.parse(stdout.trim().split("\n").at(-1) ?? "{}")
}

describe("release preparation stages the complete, validated artifact set (F53)", () => {
	it("P03 the REAL staging consumer emits bytes, checksum AND the mandatory provenance", () => {
		const result = runStaging("stage")
		expect(result.outcome).toBe("staged")
		expect(result.members).toContain(MEMBERS.js)
		expect(result.members).toContain(MEMBERS.sha)
		// R1: at ENTRY this member was ABSENT and the loader refused the staged
		// runtime, so the installed extension could not admit its own kernel.
		expect(result.members).toContain(MEMBERS.meta)
		expect(
			(result.members ?? []).filter((name) => name.startsWith("task-work-ledger.js")).sort(),
		).toEqual([MEMBERS.meta, MEMBERS.js, MEMBERS.sha].sort())
	})

	it("P05 a stale release input is REFUSED even though the artifact's own checksum matches", () => {
		const result = runStaging("stale")
		expect(result.outcome).toBe("refused")
		expect(result.message).toContain("STALE_RELEASE_INPUT_REFUSED")
		expect(result.message).toContain("src/Main.elm")
	})
})

describe("admission of a source-free staged runtime (P04, L01, L03)", () => {
	function stagedKernel(): string {
		return path.join(scratch, "staging-stage", "runtime-assets", MEMBERS.js)
	}

	it("P04 the real loader admits the staged runtime with NO Elm source and NO compiler", () => {
		expect(runStaging("stage").outcome).toBe("staged")
		const dir = path.dirname(stagedKernel())
		expect(fs.existsSync(path.join(dir, "src", "Main.elm"))).toBe(false)
		expect(fs.existsSync(path.join(dir, "..", "elm.json"))).toBe(false)
		const kernel = loadTaskWorkLedgerKernel(stagedKernel(), INSTALLED)
		expect(typeof kernel.apply).toBe("function")
	})

	it("L01 a DECLARED development consumer refuses a relocated artifact instead of downgrading", () => {
		expect(runStaging("stage").outcome).toBe("staged")
		// R2: at ENTRY this silently became an `installed` consumer, losing freshness.
		expect(() => loadTaskWorkLedgerKernel(stagedKernel(), { consumer: "development" })).toThrow(
			/freshness_context_unresolved/,
		)
	})

	it("L03 the loader reads the artifact path exactly ONCE (validated bytes are evaluated)", () => {
		expect(runStaging("stage").outcome).toBe("staged")
		const target = stagedKernel()
		const original = fs.readFileSync
		let reads = 0
		const instrumented = fs as unknown as { readFileSync: typeof fs.readFileSync }
		instrumented.readFileSync = ((...args: Parameters<typeof fs.readFileSync>) => {
			if (String(args[0]) === target) reads += 1
			return original(...args)
		}) as typeof fs.readFileSync
		try {
			loadTaskWorkLedgerKernel(target, INSTALLED)
		} finally {
			instrumented.readFileSync = original
		}
		// R3: at ENTRY this was 2 — validate one read, evaluate a second.
		expect(reads).toBe(1)
	})

	it("P04 an authority-bearing transition is decided by the kernel of the STAGED artifact", async () => {
		expect(runStaging("stage").outcome).toBe("staged")
		const sessionsDir = path.join(scratch, "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const ledger = await TaskWorkLedgerCoordinator.open({
			sessionId: "session-kic01",
			taskId: "task-kic01",
			objective: "qualify the staged kernel",
			completionCondition: "the staged kernel decides an authoritative transition",
			roundLimit: 8,
			items: [{ itemId: "i1", title: "stage the artifact set" }],
			kernelPath: stagedKernel(),
			// ACT-CLINEMM-DEV-02A-C4-C2 (F68): the trusted consumer context is now
			// EXPLICIT. This test models the INSTALLED runtime consuming a genuine
			// source-free staged artifact, so it declares that context instead of
			// relying on the `runtime-assets` pathname to imply it. The pathname no
			// longer grants the source-free ride by itself.
			consumer: "installed",
			store: new SidecarTWLSnapshotStore(sessionsDir),
			verificationDeps: defaultVerificationDeps([sessionsDir]),
		})
		try {
			const selected = await ledger.selectItem("i1")
			expect(selected.kind).toBe("committed")
			if (selected.kind !== "committed") return
			expect((selected.model as TWLSnapshotJson).activeItemId).toBe("i1")
			expect(ledger.committedRevision()).toBeGreaterThan(0)
		} finally {
			ledger.dispose()
		}
	})
})

describe("the real loader's integrity and compatibility negative matrix (L02)", () => {
	function layout(label: string): string {
		return releaseLayout(label)
	}

	function reclassify(dir: string, mutate: (document: Record<string, unknown>) => void): void {
		const metaPath = path.join(dir, MEMBERS.meta)
		const document = JSON.parse(fs.readFileSync(metaPath, "utf8")) as Record<string, unknown>
		mutate(document)
		fs.writeFileSync(metaPath, `${JSON.stringify(document, null, 2)}\n`)
	}

	function refusalOf(fn: () => unknown): string {
		try {
			fn()
			return "admitted"
		} catch (error) {
			const message = (error as Error).message ?? String(error)
			return /refused \(([a-z_]+)\)/.exec(message)?.[1] ?? message.slice(0, 60)
		}
	}

	it("refuses every reproducible integrity/compatibility defect with its OWN classification", () => {
		const missing = layout("m-missing")
		fs.rmSync(path.join(missing, MEMBERS.js))
		expect(refusalOf(() => loadTaskWorkLedgerKernel(path.join(missing, MEMBERS.js), INSTALLED))).toBe(
			"artifact_missing",
		)

		const empty = layout("m-empty")
		fs.writeFileSync(path.join(empty, MEMBERS.js), "")
		expect(refusalOf(() => loadTaskWorkLedgerKernel(path.join(empty, MEMBERS.js), INSTALLED))).toBe(
			"artifact_unreadable",
		)

		const unreadable = layout("m-unreadable")
		const target = path.join(unreadable, MEMBERS.js)
		fs.chmodSync(target, 0o000)
		expect(refusalOf(() => loadTaskWorkLedgerKernel(target, INSTALLED))).toBe("artifact_unreadable")
		fs.chmodSync(target, 0o644)

		const noMeta = layout("m-nometa")
		fs.rmSync(path.join(noMeta, MEMBERS.meta))
		expect(refusalOf(() => loadTaskWorkLedgerKernel(path.join(noMeta, MEMBERS.js), INSTALLED))).toBe(
			"metadata_missing",
		)

		const malformed = layout("m-malformed")
		fs.writeFileSync(path.join(malformed, MEMBERS.meta), "{not json")
		expect(refusalOf(() => loadTaskWorkLedgerKernel(path.join(malformed, MEMBERS.js), INSTALLED))).toBe(
			"metadata_malformed",
		)

		const schema = layout("m-schema")
		reclassify(schema, (document) => {
			document.schemaVersion = 99
		})
		expect(refusalOf(() => loadTaskWorkLedgerKernel(path.join(schema, MEMBERS.js), INSTALLED))).toBe(
			"metadata_schema_unsupported",
		)

		const digest = layout("m-digest")
		fs.appendFileSync(path.join(digest, MEMBERS.js), "\n// replaced after the build\n")
		expect(refusalOf(() => loadTaskWorkLedgerKernel(path.join(digest, MEMBERS.js), INSTALLED))).toBe(
			"artifact_digest_mismatch",
		)

		const sidecar = layout("m-sidecar")
		fs.writeFileSync(path.join(sidecar, MEMBERS.sha), `${"0".repeat(64)}\n`)
		expect(refusalOf(() => loadTaskWorkLedgerKernel(path.join(sidecar, MEMBERS.js), INSTALLED))).toBe(
			"sidecar_digest_mismatch",
		)

		const protocol = layout("m-protocol")
		reclassify(protocol, (document) => {
			document.protocolCompatibility = "clinemm.task-work-ledger.protocol.v1"
		})
		expect(refusalOf(() => loadTaskWorkLedgerKernel(path.join(protocol, MEMBERS.js), INSTALLED))).toBe(
			"protocol_compatibility_mismatch",
		)
	})

	it("refuses an advanced material input in DEVELOPMENT mode (freshness, not integrity)", () => {
		const project = path.join(scratch, "dev-copy")
		fs.mkdirSync(path.join(project, "src"), { recursive: true })
		fs.mkdirSync(path.join(project, "scripts"), { recursive: true })
		fs.mkdirSync(path.join(project, "vendor"), { recursive: true })
		for (const relative of ["elm.json", "kernel-protocol.txt"]) {
			fs.copyFileSync(path.join(PROJECT, relative), path.join(project, relative))
		}
		for (const name of fs.readdirSync(path.join(PROJECT, "src"))) {
			fs.copyFileSync(path.join(PROJECT, "src", name), path.join(project, "src", name))
		}
		for (const name of fs.readdirSync(path.join(PROJECT, "scripts"))) {
			fs.copyFileSync(path.join(PROJECT, "scripts", name), path.join(project, "scripts", name))
		}
		for (const name of Object.values(MEMBERS)) {
			fs.copyFileSync(path.join(VENDOR, name), path.join(project, "vendor", name))
		}
		const kernel = path.join(project, "vendor", MEMBERS.js)
		// The untouched copy is FRESH (this is the positive control for freshness).
		expect(refusalOf(() => loadTaskWorkLedgerKernel(kernel))).toBe("admitted")
		fs.appendFileSync(path.join(project, "src", "Main.elm"), "\n-- advanced material input\n")
		expect(refusalOf(() => loadTaskWorkLedgerKernel(kernel))).toBe("build_input_digest_mismatch")
	})
})
