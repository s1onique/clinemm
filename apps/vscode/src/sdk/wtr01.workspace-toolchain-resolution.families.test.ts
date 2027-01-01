/**
 * ACT-CLINEMM-WTR-01 — Q04..Q09 WITNESS FAMILIES.
 *
 * Each family is bound to a real seam:
 *   Q04 cardinality ........ the resolver's own snapshot store + real counters
 *   Q05 isolation/concurrency  two distinct canonical workspace roots
 *   Q06 typed failures ..... every bounded failure code, deterministically
 *   Q07 authority .......... untrusted/relative/symlink/denied candidates
 *   Q08 conservation ....... unconfigured workspace + unrelated command lookup
 *   Q09 no global effects .. ambient PATH untouched, no tracked machine paths
 *
 * Evidence class: REAL_PRODUCTION_SEAM for the resolver seam (the exact module
 * the launch seam calls); the toolchain candidates are INERT shell shims.
 */

import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import {
	composeWorkspaceToolchainPath,
	refreshWorkspaceToolchain,
	resetWorkspaceToolchainDiagnostics,
	resetWorkspaceToolchainSnapshots,
	resolveWorkspaceToolchain,
	WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME,
	workspaceToolchainDiagnostics,
} from "./workspace-toolchain-resolution"

const NODE_IDENTITY = "v26.0.0"

let root = ""
let binDir = ""
let workspaceA = ""
let workspaceB = ""
let plainWorkspace = ""

function writeShim(dir: string, name: string, identity: string, mode = 0o755): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	fs.writeFileSync(file, `#!/bin/sh\nif [ "$1" = "--version" ]; then printf '%s\\n' '${identity}'; exit 0; fi\nexit 0\n`, {
		encoding: "utf8",
	})
	fs.chmodSync(file, mode)
	return file
}

function declare(workspace: string, configuration: unknown): void {
	fs.mkdirSync(workspace, { recursive: true })
	fs.writeFileSync(
		path.join(workspace, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME),
		`${JSON.stringify(configuration, null, 2)}\n`,
		{ encoding: "utf8" },
	)
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01-families-"))
	binDir = path.join(root, "operator-toolchain", "bin")
	workspaceA = path.join(root, "workspace-a")
	workspaceB = path.join(root, "workspace-b")
	plainWorkspace = path.join(root, "workspace-plain")
	writeShim(binDir, "node", NODE_IDENTITY)
	READY_DECLARATION.tools[0].executable = path.join(binDir, "node")
	fs.mkdirSync(plainWorkspace, { recursive: true })
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

beforeEach(() => {
	resetWorkspaceToolchainSnapshots()
	resetWorkspaceToolchainDiagnostics()
})

const READY_DECLARATION = {
	configurationRevision: "local:families-1",
	tools: [{ tool: "node", executable: "", expectedVersion: NODE_IDENTITY }],
}

describe("ACT-CLINEMM-WTR-01 Q04: multiple invocations reuse ONE resolution per valid context", () => {
	it("twenty repeated resolutions of the same context compute exactly one resolution and one version probe", () => {
		declare(workspaceA, READY_DECLARATION)
		resetWorkspaceToolchainSnapshots()
		resetWorkspaceToolchainDiagnostics()

		const first = resolveWorkspaceToolchain(workspaceA)
		expect(first.kind).toBe("ready")
		const afterFirst = workspaceToolchainDiagnostics()
		expect(afterFirst.resolutions).toBe(1)
		expect(afterFirst.versionProbes).toBe(1)

		for (let i = 0; i < 20; i += 1) {
			const again = resolveWorkspaceToolchain(workspaceA)
			expect(again.kind).toBe("ready")
			if (again.kind === "ready" && first.kind === "ready") {
				expect(again.snapshot).toBe(first.snapshot)
			}
		}

		const afterWarm = workspaceToolchainDiagnostics()
		// ZERO repeated discovery and ZERO repeated version probes on the warm path.
		expect(afterWarm.resolutions).toBe(1)
		expect(afterWarm.versionProbes).toBe(1)
		expect(afterWarm.cacheHits).toBe(20)
	})
})

describe("ACT-CLINEMM-WTR-01 Q05: two contexts do not leak, invalidation is typed", () => {
	it("two distinct workspaces with different selections keep their own snapshot identity", () => {
		const otherBin = path.join(root, "other-toolchain", "bin")
		writeShim(otherBin, "node", "v22.11.0")
		declare(workspaceA, READY_DECLARATION)
		declare(workspaceB, {
			configurationRevision: "local:families-2",
			tools: [{ tool: "node", executable: path.join(otherBin, "node"), expectedVersion: "v22.11.0" }],
		})

		const a = resolveWorkspaceToolchain(workspaceA)
		const b = resolveWorkspaceToolchain(workspaceB)
		expect(a.kind).toBe("ready")
		expect(b.kind).toBe("ready")
		if (a.kind !== "ready" || b.kind !== "ready") return

		expect(a.workspaceRoot).not.toBe(b.workspaceRoot)
		expect(a.snapshot).not.toBe(b.snapshot)
		expect(a.pathProjection).not.toEqual(b.pathProjection)
		expect(a.tools[0].observedVersion).toBe(NODE_IDENTITY)
		expect(b.tools[0].observedVersion).toBe("v22.11.0")
	})

	it("a workspace with no declaration is not configured, and never borrows another workspace's selection", () => {
		declare(workspaceA, READY_DECLARATION)
		expect(resolveWorkspaceToolchain(workspaceA).kind).toBe("ready")
		expect(resolveWorkspaceToolchain(plainWorkspace).kind).toBe("not_configured")
	})

	it("an observable change invalidates the snapshot with a typed STALE outcome, and refresh recovers", () => {
		const volatileBin = path.join(root, "volatile-toolchain", "bin")
		const volatileWorkspace = path.join(root, "workspace-volatile")
		const shim = writeShim(volatileBin, "node", NODE_IDENTITY)
		declare(volatileWorkspace, {
			configurationRevision: "local:families-3",
			tools: [{ tool: "node", executable: shim, expectedVersion: NODE_IDENTITY }],
		})

		const ready = resolveWorkspaceToolchain(volatileWorkspace)
		expect(ready.kind).toBe("ready")

		// OBSERVABLE invalidation: the validated executable disappears.
		fs.rmSync(shim, { force: true })
		const stale = resolveWorkspaceToolchain(volatileWorkspace)
		expect(stale.kind).toBe("unavailable")
		if (stale.kind === "unavailable") {
			expect(stale.code).toBe("STALE")
			expect(stale.reopen.length).toBeGreaterThan(0)
		}

		// EXPLICIT refresh after the operator restores the toolchain.
		writeShim(volatileBin, "node", NODE_IDENTITY)
		const refreshed = refreshWorkspaceToolchain(volatileWorkspace)
		expect(refreshed.kind).toBe("ready")
	})
})

interface FailureShape {
	readonly code: string
	readonly reason: string
	readonly tool?: string
	readonly required?: string
	readonly observed?: string
	readonly reopen: string
}

function failureFor(configuration: unknown, name: string): FailureShape {
	const ws = path.join(root, `ws-${name}`)
	declare(ws, configuration)
	resetWorkspaceToolchainSnapshots()
	const resolution = resolveWorkspaceToolchain(ws)
	expect(resolution.kind).toBe("unavailable")
	if (resolution.kind !== "unavailable") {
		throw new Error(`expected unavailable for ${name}`)
	}
	return {
		code: resolution.code,
		reason: resolution.reason,
		tool: resolution.tool,
		required: resolution.required,
		observed: resolution.observed,
		reopen: resolution.reopen,
	}
}

describe("ACT-CLINEMM-WTR-01 Q06: missing, non-executable, wrong-version, malformed and ambiguous fail deterministically", () => {
	it("NOT_FOUND when the declared absolute executable does not exist", () => {
		const failure = failureFor(
			{
				tools: [{ tool: "node", executable: path.join(root, "does-not-exist", "node"), expectedVersion: NODE_IDENTITY }],
			},
			"missing",
		)
		expect(failure.code).toBe("NOT_FOUND")
		expect(failure.reason).toBe("tool_not_found:node")
		expect(failure.tool).toBe("node")
		expect(failure.reopen.length).toBeGreaterThan(0)
	})

	it("NOT_EXECUTABLE when the candidate is not executable by this user", () => {
		const nonExecBin = path.join(root, "non-exec-toolchain", "bin")
		const shim = writeShim(nonExecBin, "node", NODE_IDENTITY, 0o644)
		const ws = path.join(root, "ws-nonexec")
		declare(ws, {
			tools: [{ tool: "node", executable: shim, expectedVersion: NODE_IDENTITY }],
		})
		resetWorkspaceToolchainSnapshots()
		const resolution = resolveWorkspaceToolchain(ws)
		expect(resolution.kind).toBe("unavailable")
		if (resolution.kind === "unavailable") {
			expect(resolution.code).toBe("NOT_EXECUTABLE")
			expect(resolution.reason).toBe("tool_not_executable:node")
		}
	})

	it("VERSION_OR_IDENTITY_MISMATCH reports the required pin and the observed version", () => {
		const failure = failureFor(
			{
				tools: [{ tool: "node", executable: path.join(binDir, "node"), expectedVersion: "v99.0.0" }],
			},
			"wrong-version",
		)
		expect(failure.code).toBe("VERSION_OR_IDENTITY_MISMATCH")
		expect(failure.reason).toBe("tool_identity_mismatch:node")
		expect(failure.required).toBe("v99.0.0")
		expect(failure.observed).toBe(NODE_IDENTITY)
	})

	it("CONFIG_INVALID for malformed, non-object and unpinned declarations", () => {
		const malformed = path.join(root, "ws-malformed")
		fs.mkdirSync(malformed, { recursive: true })
		fs.writeFileSync(path.join(malformed, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME), "{ not json", "utf8")
		resetWorkspaceToolchainSnapshots()
		const parsed = resolveWorkspaceToolchain(malformed)
		expect(parsed.kind).toBe("unavailable")
		if (parsed.kind === "unavailable") {
			expect(parsed.code).toBe("CONFIG_INVALID")
			expect(parsed.reason).toBe("toolchain_configuration_malformed")
		}

		const unpinned = failureFor({ tools: [{ tool: "node", executable: path.join(binDir, "node") }] }, "unpinned")
		expect(unpinned.code).toBe("CONFIG_INVALID")
		expect(unpinned.reason).toBe("tool_requirement_unpinned:node")
	})

	it("AMBIGUOUS when the same tool is declared twice", () => {
		const failure = failureFor(
			{
				tools: [
					{ tool: "node", executable: path.join(binDir, "node"), expectedVersion: NODE_IDENTITY },
					{ tool: "node", executable: path.join(binDir, "node"), expectedVersion: NODE_IDENTITY },
				],
			},
			"ambiguous",
		)
		expect(failure.code).toBe("AMBIGUOUS")
		expect(failure.reason).toBe("tool_declared_twice:node")
	})

	it("REQUIRED_TOOL_NOT_CONFIGURED when a required tool is not declared", () => {
		const failure = failureFor(
			{
				required: ["node", "dafny"],
				tools: [{ tool: "node", executable: path.join(binDir, "node"), expectedVersion: NODE_IDENTITY }],
			},
			"required-missing",
		)
		expect(failure.code).toBe("REQUIRED_TOOL_NOT_CONFIGURED")
		expect(failure.reason).toBe("required_tool_not_configured:dafny")
		expect(failure.tool).toBe("dafny")
	})

	it("a typed failure is NOT re-attempted on subsequent launches (no rediscovery loop)", () => {
		const ws = path.join(root, "ws-no-loop")
		declare(ws, {
			tools: [{ tool: "node", executable: path.join(root, "absent", "node"), expectedVersion: NODE_IDENTITY }],
		})
		resetWorkspaceToolchainSnapshots()
		resetWorkspaceToolchainDiagnostics()
		for (let i = 0; i < 10; i += 1) {
			expect(resolveWorkspaceToolchain(ws).kind).toBe("unavailable")
		}
		const diagnostics = workspaceToolchainDiagnostics()
		expect(diagnostics.resolutions).toBe(1)
		expect(diagnostics.versionProbes).toBe(0)
	})
})

describe("ACT-CLINEMM-WTR-01 Q07: untrusted, relative and symlinked candidates gain no new authority", () => {
	it("UNTRUSTED when the declared tool lives in a world-writable directory", () => {
		const openBin = path.join(root, "open-toolchain", "bin")
		const shim = writeShim(openBin, "node", NODE_IDENTITY)
		fs.chmodSync(openBin, 0o777)
		const ws = path.join(root, "ws-untrusted")
		declare(ws, { tools: [{ tool: "node", executable: shim, expectedVersion: NODE_IDENTITY }] })
		resetWorkspaceToolchainSnapshots()
		const resolution = resolveWorkspaceToolchain(ws)
		expect(resolution.kind).toBe("unavailable")
		if (resolution.kind === "unavailable") {
			expect(resolution.code).toBe("UNTRUSTED")
			expect(resolution.reason).toBe("tool_directory_untrusted:node")
		}
		fs.chmodSync(openBin, 0o755)
	})

	it("a RELATIVE executable path is refused as CONFIG_INVALID, never resolved against a cwd", () => {
		const failure = failureFor(
			{ tools: [{ tool: "node", executable: "./bin/node", expectedVersion: NODE_IDENTITY }] },
			"relative",
		)
		expect(failure.code).toBe("CONFIG_INVALID")
		expect(failure.reason).toBe("tool_executable_entry_not_absolute:node")
	})

	it("a PATH-separator in the declaration is refused", () => {
		const failure = failureFor(
			{ tools: [{ tool: "node", executable: `${binDir}:${binDir}`, expectedVersion: NODE_IDENTITY }] },
			"separator",
		)
		expect(failure.code).toBe("CONFIG_INVALID")
		expect(failure.reason).toBe("tool_executable_entry_separator:node")
	})

	it("a SYMLINKED candidate resolves to its canonical identity and records that provenance", () => {
		const linkDir = path.join(root, "symlink-toolchain", "bin")
		fs.mkdirSync(linkDir, { recursive: true })
		const link = path.join(linkDir, "node")
		fs.symlinkSync(path.join(binDir, "node"), link)
		const ws = path.join(root, "ws-symlink")
		declare(ws, { tools: [{ tool: "node", executable: link, expectedVersion: NODE_IDENTITY }] })

		resetWorkspaceToolchainSnapshots()
		const resolution = resolveWorkspaceToolchain(ws)
		expect(resolution.kind).toBe("ready")
		if (resolution.kind !== "ready") return
		// The provenance is the CANONICAL target, and the lookup delta is the
		// directory that actually holds it.
		expect(resolution.tools[0].executable).toBe(fs.realpathSync(path.join(binDir, "node")))
		expect(resolution.tools[0].directory).toBe(fs.realpathSync(binDir))
	})

	it("validation confers no authority: an unvalidated candidate is never executed", () => {
		const marker = path.join(root, "should-not-exist.marker")
		const trapBin = path.join(root, "trap-toolchain", "bin")
		fs.mkdirSync(trapBin, { recursive: true })
		const trap = path.join(trapBin, "node")
		fs.writeFileSync(trap, `#!/bin/sh\ntouch '${marker}'\nexit 0\n`, { encoding: "utf8" })
		fs.chmodSync(trap, 0o755)
		const ws = path.join(root, "ws-trap")
		// Unpinned: refused BEFORE any probe, so the trap must never execute.
		declare(ws, { tools: [{ tool: "node", executable: trap }] })
		resetWorkspaceToolchainSnapshots()
		expect(resolveWorkspaceToolchain(ws).kind).toBe("unavailable")
		expect(fs.existsSync(marker)).toBe(false)
	})
})

describe("ACT-CLINEMM-WTR-01 Q08: unrelated commands, environment keys and unconfigured workspaces are conserved", () => {
	it("an unconfigured workspace resolves to not_configured and injects nothing", () => {
		resetWorkspaceToolchainSnapshots()
		expect(resolveWorkspaceToolchain(plainWorkspace).kind).toBe("not_configured")
		expect(resolveWorkspaceToolchain(undefined).kind).toBe("not_configured")
		expect(resolveWorkspaceToolchain("").kind).toBe("not_configured")
	})

	it("the composed lookup path keeps inherited entries AFTER the validated delta and drops empty entries", () => {
		declare(workspaceA, READY_DECLARATION)
		resetWorkspaceToolchainSnapshots()
		const resolution = resolveWorkspaceToolchain(workspaceA)
		expect(resolution.kind).toBe("ready")
		if (resolution.kind !== "ready") return

		const composed = composeWorkspaceToolchainPath(resolution.pathProjection, "/usr/bin::/bin")
		const entries = composed.split(path.delimiter)
		expect(entries[0]).toBe(fs.realpathSync(binDir))
		expect(entries).toContain("/usr/bin")
		expect(entries).toContain("/bin")
		// An EMPTY inherited element ("current directory") is never trusted.
		expect(entries).not.toContain("")
	})

	it("declaration order is preserved and duplicate directories are collapsed", () => {
		const composed = composeWorkspaceToolchainPath(["/opt/a", "/opt/b", "/opt/a"], "/usr/bin")
		expect(composed.split(path.delimiter)).toEqual(["/opt/a", "/opt/b", "/usr/bin"])
	})
})

describe("ACT-CLINEMM-WTR-01 Q09: no global PATH mutation and no tracked machine-local paths", () => {
	it("resolution never mutates the ambient process.env.PATH", () => {
		declare(workspaceA, READY_DECLARATION)
		const before = process.env.PATH
		resetWorkspaceToolchainSnapshots()
		expect(resolveWorkspaceToolchain(workspaceA).kind).toBe("ready")
		expect(resolveWorkspaceToolchain(workspaceA).kind).toBe("ready")
		expect(process.env.PATH).toBe(before)
	})

	it("the machine-local declaration name is the git-ignored contract file", () => {
		expect(WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME).toBe(".cline-toolchain.local.json")
		expect(fs.existsSync(path.join(plainWorkspace, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME))).toBe(false)
	})
})
