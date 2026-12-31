/**
 * ACT-CLINEMM-TDI-01-C2-PRODUCTION-CUTOVER-AND-IMMUTABLE-TOOLCHAIN-BINDING-01
 *
 * W1 — NORMATIVE ENTRY RED WITNESSES for the four C2 P0 defects.
 *
 * These witnesses run against the UNMODIFIED ENTRY subject. Each asserts the
 * CONTRACT the C2 repair must satisfy, so on ENTRY a failing assertion IS the
 * reproduction. A witness that already passes on ENTRY is labelled
 * `NOT_REPRODUCED` and preserved (never silently dropped).
 *
 *   R-C2-03a a configured QUALIFIED selection with the expected version /
 *            identity omitted must be REFUSED.
 *            ENTRY: name-only requirements resolve.
 *   R-C2-03b the same version string with DIFFERENT executable bytes must be
 *            discriminated (refused).
 *            ENTRY: `ToolchainRequirement` has no identity field at all.
 *   R-C2-04  symlink retarget: the old canonical target stays intact while the
 *            LOOKUP changes; the cached binding may not still report ready.
 *            ENTRY: the freshness check re-stats the previously resolved
 *            canonical executable, never the current lookup path.
 *
 * This file is REAL PRODUCTION SEAM resolver evidence over controlled ephemeral
 * fixtures. It is NOT OS launch evidence.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createHostToolchainBindingProvider } from "../toolchain-dependency-binding"

/** The exact trusted executable identity (SHA-256 of the approved bytes). */
function identityOf(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

/** A requirement as ENTRY can express it, plus the identity fields C2 adds. */
type C2Requirement = {
	readonly tool: string
	readonly expectedVersion?: string
	readonly expectedIdentity?: string
}

function requirement(tool: string, extra?: Record<string, unknown>): C2Requirement {
	return { tool, ...(extra ?? {}) } as unknown as C2Requirement
}

let root = ""

/** Write an executable shim that reports `identity` for `--version`. */
function writeShim(dir: string, name: string, identity: string, body = ""): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	fs.writeFileSync(
		file,
		`#!/bin/sh\n# ${body}\nif [ "$1" = "--version" ]; then printf '%s\\n' '${identity}'; exit 0; fi\nprintf 'ran:%s\\n' '${identity}'\n`,
		{ encoding: "utf8", mode: 0o755 },
	)
	fs.chmodSync(file, 0o755)
	return file
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "tdi01c2-w1-"))
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

describe("ACT-CLINEMM-TDI-01-C2 R-C2-03a — a qualified configured selection MUST NOT be name-only", () => {
	it("R-C2-03a: a configured requirement with the expected version/identity OMITTED must be REFUSED", () => {
		const binDir = path.join(root, "r03a", "bin")
		writeShim(binDir, "node", "v22.11.0")
		const provider = createHostToolchainBindingProvider({
			pathProjection: [binDir],
			// Explicitly configured, but the identity pin is OMITTED.
			required: [requirement("node")],
		})
		const resolution = provider.resolve()
		expect(
			resolution.kind,
			"an UNPINNED name-only requirement must never qualify an explicitly configured selection",
		).toBe("unavailable")
	})
})

describe("ACT-CLINEMM-TDI-01-C2 R-C2-03b — version is not content identity", () => {
	it("R-C2-03b: the SAME version string with DIFFERENT executable bytes must be discriminated", () => {
		const dirA = path.join(root, "r03b", "a", "bin")
		const dirB = path.join(root, "r03b", "b", "bin")
		// Both report the SAME version string; the bytes differ.
		const fileA = writeShim(dirA, "node", "v22.11.0", "variant A")
		writeShim(dirB, "node", "v22.11.0", "variant B (different bytes)")

		const digestA = fs.readFileSync(fileA).toString("base64")

		// A qualified configured requirement pins the EXACT trusted executable
		// identity it expects (an exact digest of the approved executable).
		const provider = createHostToolchainBindingProvider({
			pathProjection: [dirB],
			required: [requirement("node", { expectedVersion: "v22.11.0", expectedIdentity: digestA })],
		})
		const resolution = provider.resolve()
		expect(
			resolution.kind,
			"the same version string must not stand in for the exact executable identity",
		).toBe("unavailable")
	})
})

describe("ACT-CLINEMM-TDI-01-C2 R-C2-04 — lookup freshness, not old-referent freshness", () => {
	it("R-C2-04: retargeting the LOOKUP symlink while the old target stays intact must invalidate the binding", () => {
		const base = path.join(root, "r04")
		const binDir = path.join(base, "bin")
		fs.mkdirSync(binDir, { recursive: true })

		// Two real executables. A reports the configured version; B does not.
		const targetA = writeShim(path.join(base, "target-a"), "node-real", "v22.1.0", "target A")
		const targetB = writeShim(path.join(base, "target-b"), "node-real", "unexpected-version", "target B")

		// The LOOKUP name `node` points through a symlink to A.
		const lookup = path.join(binDir, "node")
		fs.symlinkSync(targetA, lookup)

		const provider = createHostToolchainBindingProvider({
			pathProjection: [binDir],
			required: [requirement("node", { expectedVersion: "v22.1.0", expectedIdentity: identityOf(targetA) })],
		})

		const first = provider.resolve()
		expect(first.kind, "step 1 — the initial lookup resolves").toBe("resolved")

		// Step 2: keep A fully intact; retarget the LOOKUP to B.
		fs.rmSync(lookup, { force: true })
		fs.symlinkSync(targetB, lookup)
		expect(fs.existsSync(targetA), "the previous canonical target is still intact").toBe(true)

		const second = provider.resolve()
		expect(
			second.kind,
			"a RETARGETED lookup must invalidate the cached binding — the same provider must not keep reporting ready",
		).toBe("unavailable")
	})
})

describe("ACT-CLINEMM-TDI-01-C2 adversarial regressions tied to the same defects", () => {
	it("A1: an EARLIER SHADOW inserted into an admitted directory invalidates the binding", () => {
		const base = path.join(root, "a1")
		const first = path.join(base, "first", "bin")
		const second = path.join(base, "second", "bin")
		const admitted = writeShim(second, "node", "v22.11.0", "the admitted one")
		fs.mkdirSync(first, { recursive: true })

		const provider = createHostToolchainBindingProvider({
			pathProjection: [first, second],
			required: [requirement("node", { expectedVersion: "v22.11.0", expectedIdentity: identityOf(admitted) })],
		})
		expect(provider.resolve().kind, "initial admission resolves uniquely").toBe("resolved")

		// Insert a shadow into the EARLIER admitted directory.
		writeShim(first, "node", "v22.11.0", "shadow")

		expect(
			provider.resolve().kind,
			"a shadow inserted into an earlier admitted directory must invalidate the binding",
		).toBe("unavailable")
	})

	it("A2: SAME-PATH replacement of the bound executable invalidates the binding", () => {
		const base = path.join(root, "a2")
		const binDir = path.join(base, "bin")
		const file = writeShim(binDir, "node", "v22.11.0", "original")
		const originalBytes = fs.readFileSync(file)

		const provider = createHostToolchainBindingProvider({
			pathProjection: [binDir],
			required: [requirement("node", { expectedVersion: "v22.11.0", expectedIdentity: identityOf(file) })],
		})
		expect(provider.resolve().kind, "initial admission resolves").toBe("resolved")

		// Replace the bytes at the SAME path with a different executable.
		fs.rmSync(file, { force: true })
		writeShim(binDir, "node", "v22.11.0", "replacement with different bytes")
		expect(fs.readFileSync(file).equals(originalBytes), "the bytes actually changed").toBe(false)

		expect(
			provider.resolve().kind,
			"a same-path replacement must invalidate the binding — content identity is not a path",
		).toBe("unavailable")
	})

	it("A3 (NOT_REPRODUCED incumbent): a DUPLICATE canonical projection entry is already refused", () => {
		const binDir = path.join(root, "a3", "bin")
		writeShim(binDir, "node", "v22.11.0")
		const provider = createHostToolchainBindingProvider({
			pathProjection: [binDir, binDir],
			required: [requirement("node", { expectedVersion: "v22.11.0" })],
		})
		expect(provider.resolve().kind).toBe("unavailable")
	})
})



