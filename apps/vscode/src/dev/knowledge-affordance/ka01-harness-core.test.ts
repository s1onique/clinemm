/**
 * ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01 (W3) — the OFFLINE qualification of
 * the harness's admission boundary and editing semantics.
 *
 * This suite exists because of the P1-3 finding of the W3 review: the
 * provider-request ceiling used to be enforced by throwing from the
 * DIAGNOSTIC wire observer, which has no admission authority. The historical
 * run never reached the boundary (36 observations against a limit of 40), so
 * the rejection was never exercised.
 *
 * The counterexample below proves the refusal OFFLINE, with NO provider
 * request and NO network: the base fetch is a stub that records every
 * dispatch, so a request that reaches it is a request that LEFT the process.
 *
 * Run with: `cd apps/vscode && bun test src/dev/knowledge-affordance`
 */

import { describe, expect, it } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	ABSENT_FILE,
	applyTargetedEdit,
	containedPath,
	createIsolatedPhaseWorkspace,
	createProviderRequestCeiling,
	digestExecutedFiles,
	ensureParentDirectory,
	isLedgerItemSettled,
	ledgerItemState,
	ProviderRequestCeilingExceededError,
} from "./ka01-harness-core"

describe("P1-3 the provider-request ceiling refuses at the ADMISSION boundary", () => {
	it("admits exactly `limit` requests and refuses the next one", async () => {
		const dispatched: string[] = []
		const baseFetch = (async (input: RequestInfo | URL) => {
			dispatched.push(String(input))
			return new Response("ok")
		}) as unknown as typeof fetch

		const ceiling = createProviderRequestCeiling(2, baseFetch)

		await ceiling.fetch("https://provider.example/1")
		await ceiling.fetch("https://provider.example/2")
		expect(ceiling.admitted()).toBe(2)
		expect(dispatched).toHaveLength(2)

		// The THIRD request exceeds the limit and must be refused.
		await expect(ceiling.fetch("https://provider.example/3")).rejects.toBeInstanceOf(ProviderRequestCeilingExceededError)

		// The decisive assertion: the refused request NEVER LEFT the process.
		expect(dispatched).toHaveLength(2)
		expect(dispatched).not.toContain("https://provider.example/3")
		expect(ceiling.refused()).toBe(1)
		expect(ceiling.breached()).toBe(true)
	})

	it("keeps refusing after the boundary is reached", async () => {
		let dispatched = 0
		const baseFetch = (async () => {
			dispatched += 1
			return new Response("ok")
		}) as unknown as typeof fetch
		const ceiling = createProviderRequestCeiling(0, baseFetch)
		await expect(ceiling.fetch("https://provider.example/a")).rejects.toBeInstanceOf(ProviderRequestCeilingExceededError)
		await expect(ceiling.fetch("https://provider.example/b")).rejects.toBeInstanceOf(ProviderRequestCeilingExceededError)
		expect(dispatched).toBe(0)
		expect(ceiling.refused()).toBe(2)
	})

	it("refuses a non-integer or negative limit instead of silently allowing", () => {
		expect(() => createProviderRequestCeiling(-1)).toThrow()
		expect(() => createProviderRequestCeiling(1.5)).toThrow()
	})
})

describe("P1-2 the two phases do not share a workspace", () => {
	it("gives each phase its own directory", () => {
		const base = mkdtempSync(join(tmpdir(), "ka01-isolation-"))
		try {
			const phaseA = createIsolatedPhaseWorkspace(base, join(base, "phase-a"))
			const phaseB = createIsolatedPhaseWorkspace(base, join(base, "phase-b"))
			expect(phaseA.root).not.toBe(phaseB.root)

			// A decision written by phase A into ITS workspace is not readable
			// from phase B's workspace.
			writeFileSync(join(phaseA.root, "NOTES.md"), "the established decision\n", "utf8")
			expect(() => readFileSync(join(phaseB.root, "NOTES.md"), "utf8")).toThrow()
		} finally {
			rmSync(base, { recursive: true, force: true })
		}
	})
})

describe("P1-1 edits are targeted and cannot destroy unrelated content", () => {
	it("replaces exactly one occurrence and preserves the rest of the file", () => {
		const original = ["line one", "target line", "line three", "line four"].join("\n")
		const result = applyTargetedEdit(original, "target line", "replacement line")
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.content).toBe(["line one", "replacement line", "line three", "line four"].join("\n"))
		expect(result.content.split("\n")).toHaveLength(4)
	})

	it("refuses an edit whose target is absent", () => {
		const result = applyTargetedEdit("a\nb\n", "missing", "x")
		expect(result.ok).toBe(false)
		if (result.ok) return
		expect(result.reason).toContain("not found")
	})

	it("refuses an ambiguous edit instead of guessing", () => {
		const result = applyTargetedEdit("dup\ndup\n", "dup", "x")
		expect(result.ok).toBe(false)
		if (result.ok) return
		expect(result.reason).toContain("ambiguous")
	})

	it("creates the missing parent directory so a file can be created", () => {
		const base = mkdtempSync(join(tmpdir(), "ka01-parents-"))
		try {
			const target = join(base, "deep", "nested", "file.txt")
			ensureParentDirectory(target)
			writeFileSync(target, "written\n", "utf8")
			expect(readFileSync(target, "utf8")).toBe("written\n")
		} finally {
			rmSync(base, { recursive: true, force: true })
		}
	})
})

describe("P1-1 Phase B is gated on the predecessor obligation being settled", () => {
	it("treats only a settled state as complete", () => {
		expect(isLedgerItemSettled("verified")).toBe(true)
		expect(isLedgerItemSettled("attested")).toBe(true)
		expect(isLedgerItemSettled("settled")).toBe(true)
		// Every UNFINISHED state must NOT open the gate.
		expect(isLedgerItemSettled("pending")).toBe(false)
		expect(isLedgerItemSettled("in_progress")).toBe(false)
		expect(isLedgerItemSettled("blocked")).toBe(false)
		expect(isLedgerItemSettled("decomposed")).toBe(false)
		expect(isLedgerItemSettled(undefined)).toBe(false)
		expect(isLedgerItemSettled(null)).toBe(false)
	})

	it("reads the predecessor item's state out of a snapshot", () => {
		const snapshot = {
			items: [
				{ itemId: "ka-a", state: "attested" },
				{ itemId: "ka-b", state: "in_progress" },
			],
		}
		expect(ledgerItemState(snapshot, "ka-a")).toBe("attested")
		expect(ledgerItemState(snapshot, "ka-b")).toBe("in_progress")
		expect(ledgerItemState(snapshot, "absent")).toBeNull()
		expect(isLedgerItemSettled(ledgerItemState(snapshot, "ka-a") ?? undefined)).toBe(true)
		expect(isLedgerItemSettled(ledgerItemState(snapshot, "ka-b") ?? undefined)).toBe(false)
	})
})

describe("P2 the observation is bound to the bytes that were actually executed", () => {
	it("digests the EXECUTED file bytes, not a template", () => {
		const base = mkdtempSync(join(tmpdir(), "ka01-digest-"))
		try {
			writeFileSync(join(base, "kept.ts"), "export const kept = 1\n", "utf8")
			writeFileSync(join(base, "changed.ts"), "export const changed = 1\n", "utf8")

			const before = digestExecutedFiles(base, ["kept.ts", "changed.ts"])
			expect(Object.keys(before).sort()).toEqual(["changed.ts", "kept.ts"])

			// The digest tracks the bytes ON DISK: a workspace whose content
			// diverged from the template no longer satisfies the template's
			// digest. That is the gap the historical template-only check left.
			const templateDigest = before["changed.ts"]
			writeFileSync(join(base, "changed.ts"), "export const changed = 2\n", "utf8")
			const after = digestExecutedFiles(base, ["kept.ts", "changed.ts"])
			expect(after["changed.ts"]).not.toBe(templateDigest)
			expect(after["kept.ts"]).toBe(before["kept.ts"])

			// And the digest is the real SHA-256 of those bytes.
			expect(after["kept.ts"]).toBe(
				createHash("sha256").update(Buffer.from("export const kept = 1\n", "utf8")).digest("hex"),
			)

			// An ABSENT file is recorded as evidence, not thrown: losing the
			// whole observation because one file went missing would be a worse
			// outcome than recording the absence.
			const withMissing = digestExecutedFiles(base, ["kept.ts", "deleted.ts"])
			expect(withMissing["deleted.ts"]).toBe(ABSENT_FILE)
		} finally {
			rmSync(base, { recursive: true, force: true })
		}
	})
})

describe("containment still refuses an escape", () => {
	it("refuses `..` traversal and a path outside the root", () => {
		const base = mkdtempSync(join(tmpdir(), "ka01-containment-"))
		try {
			expect(containedPath(base, "../escape.txt")).toBeNull()
			expect(containedPath(base, "/etc/passwd")).toBeNull()
			expect(containedPath(base, "inside.txt")).toBe(join(base, "inside.txt"))
		} finally {
			rmSync(base, { recursive: true, force: true })
		}
	})
})
