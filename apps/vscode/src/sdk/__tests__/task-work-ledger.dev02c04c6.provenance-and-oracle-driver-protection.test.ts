/**
 * ACT-CLINEMM-DEV-02C-04-C6 (W2.1 F129 / W2.2 F136+F151) — THE TWO BOUNDED
 * QUALIFICATION-TOOL DISCRIMINATORS.
 *
 * F129 — THE PROVENANCE SCRIPT UNDER A SYMLINKED INVOCATION.
 *   1. an ORDINARY invocation of `apps/vscode/scripts/check-elm-policy-kernels.ts`
 *      verifies every Elm policy kernel and PUBLISHES a nonempty artifact digest
 *      for each one;
 *   2. a SYMLINKED invocation (the script reached through a different path
 *      entirely, from a different CWD) publishes the SAME digest identities —
 *      and therefore reports the same verdict — because its anchor is its own
 *      REAL location;
 *   3. missing metadata is still REFUSED, a stale artifact is still REFUSED, and
 *      a compatible fresh tree is still ADMITTED.
 *
 *   Controls 1–3 run against DISPOSABLE COPIES (`provenance-tree` under a
 *   temporary root), never against the operator's checkout: the mutated
 *   variants exist only there.
 *
 * F136/F151 — THE CANONICAL ORACLE DRIVER'S SUBJECT PROTECTION.
 *   The driver mutates its subject, so the ownership guard must protect the
 *   operator's checkout by IDENTITY, not by the CWD it was started in:
 *   NO_EXPLICIT_SUBJECT_REFUSED, ACTIVE_CHECKOUT_REFUSED,
 *   ACTIVE_CHECKOUT_ALIAS_REFUSED, FOREIGN_CWD_DOES_NOT_BYPASS_PROTECTION,
 *   DIRTY_SUBJECT_REFUSED, OWNED_DISPOSABLE_SUBJECT_ADMITTED.
 *
 * Only guard/refusal paths are driven here, so nothing is mutated in place and
 * no canonical typecheck is executed. The five-control ADMISSION run (5/5) is
 * executed separately against an admitted disposable subject.
 */

import { execFileSync, spawnSync } from "node:child_process"
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

const REPOSITORY_ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	cwd: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.."),
	encoding: "utf8",
}).trim()

const PROVENANCE_SCRIPT = join(REPOSITORY_ROOT, "apps", "vscode", "scripts", "check-elm-policy-kernels.ts")
const DRIVER_SCRIPT = join(REPOSITORY_ROOT, "scripts", "canonical-oracle-controls.ts")
const ELM_ROOT = join(REPOSITORY_ROOT, "apps", "vscode", "elm")

/** The bun runtime the host declares. Without it nothing here can be executed. */
function bunExecutable(): string {
	for (const directory of (process.env.PATH ?? "").split(delimiter)) {
		if (directory.length === 0) continue
		const candidate = join(directory, "bun")
		if (existsSync(candidate)) return candidate
	}
	throw new Error("no bun runtime is available on PATH; the tool witnesses cannot be executed")
}

interface Invocation {
	readonly status: number | null
	readonly output: string
}

function run(script: string, args: readonly string[], cwd: string): Invocation {
	const result = spawnSync(bunExecutable(), [script, ...args], { cwd, encoding: "utf8", env: process.env })
	return { status: result.status, output: `${result.stdout ?? ""}${result.stderr ?? ""}` }
}

/** The digest identities a successful provenance run PUBLISHED. */
function publishedDigests(output: string): Map<string, string> {
	const digests = new Map<string, string>()
	for (const line of output.split("\n")) {
		const match = /^elm_policy_kernel=([a-z0-9-]+) artifact_sha256=([0-9a-f]{64})$/.exec(line.trim())
		if (match) digests.set(match[1] as string, match[2] as string)
	}
	return digests
}

let scratchRoot = ""
const ownedSubjects: string[] = []

function scratch(name: string): string {
	const directory = join(scratchRoot, name)
	mkdirSync(directory, { recursive: true })
	return directory
}

/** A disposable COPY of the script plus the kernel vendor trees it verifies. */
function provenanceTree(name: string): string {
	const root = scratch(name)
	mkdirSync(join(root, "scripts"), { recursive: true })
	cpSync(PROVENANCE_SCRIPT, join(root, "scripts", "check-elm-policy-kernels.ts"))
	for (const kernel of readdirSync(ELM_ROOT)) {
		const vendor = join(ELM_ROOT, kernel, "vendor")
		if (!existsSync(vendor)) continue
		const target = join(root, "elm", kernel, "vendor")
		mkdirSync(dirname(target), { recursive: true })
		cpSync(vendor, target, { recursive: true })
	}
	return root
}

/**
 * DEV-02C-04-C7 (W2.4) — EVERY test disposes ITS OWN scratch root.
 *
 * `beforeEach` creates a NEW root per test, so collecting only the last one in
 * `afterAll` leaked one root per test. The roots are therefore tracked as they
 * are created and all of them are removed at the end of the file.
 */
const scratchRoots: string[] = []

beforeEach(() => {
	scratchRoot = mkdtempSync(join(tmpdir(), "dev02c04c6-tool-witness-"))
	scratchRoots.push(scratchRoot)
})

afterAll(() => {
	for (const subject of ownedSubjects) {
		rmSync(subject, { recursive: true, force: true })
	}
	ownedSubjects.length = 0
	for (const root of scratchRoots.splice(0)) rmSync(root, { recursive: true, force: true })
	scratchRoot = ""
})

describe("F129 — the Elm policy kernel provenance script", () => {
	it("publishes the same digest identities through an ordinary and a symlinked invocation", () => {
		const ordinary = run(PROVENANCE_SCRIPT, [], REPOSITORY_ROOT)
		expect(ordinary.status).toBe(0)
		expect(ordinary.output).toContain("ELM_POLICY_KERNEL_PROVENANCE=PUBLISHED")
		const ordinaryDigests = publishedDigests(ordinary.output)
		expect(ordinaryDigests.size).toBeGreaterThan(0)
		for (const digest of ordinaryDigests.values()) expect(digest).toHaveLength(64)
		// A SYMLINK to the very same script, invoked from an unrelated CWD.
		const aliasDirectory = scratch("symlinked-invocation")
		const alias = join(aliasDirectory, "kernel-provenance.ts")
		symlinkSync(PROVENANCE_SCRIPT, alias)
		const symlinked = run(alias, [], aliasDirectory)
		console.log(`C6_F129_ORDINARY ${JSON.stringify(Object.fromEntries(ordinaryDigests))}`)
		console.log(`C6_F129_SYMLINKED ${JSON.stringify(Object.fromEntries(publishedDigests(symlinked.output)))}`)
		expect(symlinked.status).toBe(0)
		expect(publishedDigests(symlinked.output)).toEqual(ordinaryDigests)
	})

	it("still refuses missing metadata, still refuses a stale artifact, and still admits a compatible fresh tree", () => {
		// A COMPATIBLE FRESH COPY first: this is the admission control.
		const fresh = provenanceTree("provenance-fresh")
		const admitted = run(join(fresh, "scripts", "check-elm-policy-kernels.ts"), [], fresh)
		expect(admitted.status).toBe(0)
		expect(publishedDigests(admitted.output).size).toBeGreaterThan(0)
		// MISSING METADATA: one kernel's sidecar is removed.
		const missing = provenanceTree("provenance-missing")
		const ledgerSidecar = join(missing, "elm", "task-work-ledger", "vendor", "task-work-ledger.js.sha256")
		expect(existsSync(ledgerSidecar)).toBe(true)
		rmSync(ledgerSidecar)
		const refused = run(join(missing, "scripts", "check-elm-policy-kernels.ts"), [], missing)
		console.log(`C6_F129_MISSING_METADATA_EXIT ${refused.status}`)
		expect(refused.status).toBe(1)
		expect(refused.output).toContain("missing_sidecar")
		// STALE: the artifact is mutated, so it no longer matches its sidecar.
		const stale = provenanceTree("provenance-stale")
		appendFileSync(join(stale, "elm", "task-work-ledger", "vendor", "task-work-ledger.js"), "\n//mutated\n", "utf8")
		const staleRefused = run(join(stale, "scripts", "check-elm-policy-kernels.ts"), [], stale)
		console.log(`C6_F129_STALE_EXIT ${staleRefused.status}`)
		expect(staleRefused.status).toBe(1)
		expect(staleRefused.output).toContain("hash_mismatch")
	})
})

describe("F136/F151 — the canonical oracle driver's subject protection", () => {
	function disposableClone(name: string): string {
		const directory = scratch(name)
		const subject = join(directory, "subject")
		execFileSync("git", ["clone", "-q", "--depth", "1", `file://${REPOSITORY_ROOT}`, subject], { encoding: "utf8" })
		ownedSubjects.push(directory)
		return subject
	}

	it("refuses an absent subject, the active checkout, and an alias of it", () => {
		const absent = run(DRIVER_SCRIPT, [], REPOSITORY_ROOT)
		expect(absent.status).toBe(2)
		expect(absent.output).toContain("REFUSED_NO_EXPLICIT_SUBJECT")
		const active = run(DRIVER_SCRIPT, ["--subject", REPOSITORY_ROOT], REPOSITORY_ROOT)
		expect(active.status).toBe(2)
		expect(active.output).toContain("REFUSED_OPERATOR_CHECKOUT_AS_SUBJECT")
		// An ALIAS of the active checkout is the same tree and is refused too.
		const aliasDirectory = scratch("active-checkout-alias")
		const alias = join(aliasDirectory, "alias-of-operator-checkout")
		symlinkSync(REPOSITORY_ROOT, alias, "dir")
		const aliased = run(DRIVER_SCRIPT, ["--subject", alias], REPOSITORY_ROOT)
		console.log(`C6_F151_ALIAS_EXIT ${aliased.status}`)
		expect(aliased.status).toBe(2)
		expect(aliased.output).toContain("REFUSED_OPERATOR_CHECKOUT_AS_SUBJECT")
	})

	it("lets a foreign CWD bypass nothing, refuses a dirty subject, and admits an owned disposable subject", () => {
		const subject = disposableClone("disposable-subject")
		// FOREIGN CWD: started INSIDE the disposable clone while naming the
		// operator's checkout. The protection must still hold.
		const foreign = run(DRIVER_SCRIPT, ["--subject", REPOSITORY_ROOT], subject)
		console.log(`C6_F151_FOREIGN_CWD ${foreign.status} ${foreign.output.split("\n")[0] ?? ""}`)
		expect(foreign.status).toBe(2)
		expect(foreign.output).toContain("REFUSED_OPERATOR_CHECKOUT_AS_SUBJECT")
		// The disposable subject is ADMITTED by the ownership guard: it is refused
		// for DIRTINESS instead, which proves it passed ownership — from a CWD that
		// belongs to neither checkout.
		appendFileSync(join(subject, "apps", "vscode", "webview-ui", "src", "main.tsx"), "\n// dirty\n", "utf8")
		const dirty = run(DRIVER_SCRIPT, ["--subject", subject], scratchRoot)
		console.log(`C6_F151_DIRTY ${dirty.status} ${dirty.output.split("\n")[0] ?? ""}`)
		expect(dirty.status).toBe(2)
		expect(dirty.output).toContain("CANONICAL_ORACLE_SUBJECT=")
		expect(dirty.output).toContain("REFUSED_DIRTY_SUBJECT")
		expect(dirty.output).not.toContain("REFUSED_OPERATOR_CHECKOUT_AS_SUBJECT")
	})
})
