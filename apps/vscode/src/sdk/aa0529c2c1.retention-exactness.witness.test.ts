/**
 * ACT-CLINEMM-AA-05-29-C2-C1-RETENTION-EXACTNESS-AND-FORMAL-QUALIFICATION-CLOSURE-01 (W2).
 *
 * FROZEN SUCCESSOR W2 REAL-SEAM WITNESS.
 *
 * Every fact asserted here is emitted as an `AA0529C2C1_OBS|<caseKey>|<field>=<value>|...`
 * row ONLY when the REAL production seam actually produced it. The successor
 * roster and per-case field contract are frozen in
 * .factory/evidence/ACT-CLINEMM-AA-05-29-C2-C1-RETENTION-EXACTNESS-AND-FORMAL-QUALIFICATION-CLOSURE-01/w2/
 * and this file is the independent observation side of the W3 comparator.
 *
 * WHAT THIS FILE QUALIFIES (and only this):
 *
 *   R1  incomplete bounded retention scan at the retained bound refuses
 *   R2  incompleteness ITSELF controls admission (independent occupancy under cap)
 *   R3  EOF within budget + unrelated entries counted as scan work => positive
 *   R4  exact boundary scan: at-cap refusal, final allowed slot, just-over-budget
 *   R5  enumeration failure refuses; reconstruction preserves disk-derived occupancy
 *   R6  oversize-after-COMMIT readback is refused, never success, residual accounted
 *   R7  the ORDINARY production host still defaults to unsupported and withholds
 *       BOTH the write path and the replay path before any storage operation
 *
 * TWO SEPARATE AUTHORITY WORLDS ARE KEPT APART ON PURPOSE:
 *   - the ORDINARY host (`harness.ordinary`) supplies NO containment premise and
 *     NO publication grant: it is the real production fail-closed posture;
 *   - the FIXTURE host (`harness.publication`) injects a SUPPORTED containment
 *     premise and an independent grant at the incumbent fixture ingress. It is a
 *     fixture premise, NOT evidence that production supplies either, and every
 *     positive row says so (`containmentPremise=fixture-injected`).
 *
 * The retained fixtures here are OPAQUE OCCUPIED NAMES. They are capacity
 * occupancy, not verified receipts.
 *
 * Inert disposable fixtures under os.tmpdir() only. NOT LIVE. NOT an installed
 * run. NOT a native containment or race proof.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { SessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION,
	REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES,
	REPOSITORY_CUSTODY_PUBLICATION_PURPOSE,
	type RepositoryCustodyPublicationGrantSnapshot,
	type RepositoryCustodyPublicationHost,
	repositoryIdentityFor,
	runCaptureRepositoryCustodyToolRequest,
} from "./repository-custody-publication"
import {
	createVscodeRepositoryCustodyPublicationHost,
	resetRepositoryCustodyPublicationBudgetForTesting,
} from "./repository-custody-publication-host"
import { type RepositoryInspectionHost, runInspectGitToolRequest } from "./repository-inspection-tool"
import { closeTWLEvidenceLocationGrants, openTWLEvidenceLocation } from "./task-work-ledger/evidence-location"

/**
 * DETERMINISTIC FAULT CONTROL AT THE GENUINE STORAGE DEPENDENCY BOUNDARY.
 *
 * Inert unless a fault is registered by a case that needs one. It redirects a
 * NON-CREATING open of a path inside one registered disposable directory to a
 * different fixture file, so the production READBACK path genuinely observes
 * bytes that are not the bytes it wrote. Nothing is simulated: the adapter's own
 * fstat/bounded-read code runs and reports its own output.
 */
const fsFault: {
	readbackRedirect: { readonly dir: string; readonly sourcePath: string } | undefined
	readbackOpens: string[]
	readBytes: number
	/**
	 * R5: an ENUMERATION failure injected at the genuine storage boundary. When
	 * this directory is opened with `opendirSync` for a READ (the production
	 * `retainedUsage` inventory walk, which is the ONLY opendirSync the adapter
	 * performs on a destination), the call throws exactly as an unreadable
	 * directory would. This is the same real-dependency fault mechanism R6 uses
	 * at the readback boundary; nothing is simulated. It replaces a `chmod 000`
	 * fault, which on macOS throws inside `realpathSync` (an earlier authority
	 * stage) and therefore never reaches the inventory walk under test.
	 */
	inventoryFailDir: string | undefined
} = { readbackRedirect: undefined, readbackOpens: [], readBytes: 0, inventoryFailDir: undefined }

vi.mock("node:fs", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs")>()
	const wrappedOpenSync = ((p: unknown, flags?: unknown, mode?: unknown) => {
		const fault = fsFault.readbackRedirect
		const pathStr = typeof p === "string" ? p : String(p)
		const flagsNum = typeof flags === "number" ? flags : 0
		const creates = (flagsNum & (actual.constants.O_CREAT ?? 0)) !== 0
		const parent = pathStr.slice(0, pathStr.lastIndexOf("/"))
		if (fault !== undefined && parent === fault.dir && !creates) {
			fsFault.readbackOpens.push(pathStr)
			return actual.openSync(fault.sourcePath, flagsNum, 0o600)
		}
		return (actual.openSync as unknown as (a: unknown, b: unknown, c: unknown) => number)(p, flags, mode)
	}) as typeof actual.openSync
	const wrappedReadSync = ((fd: number, buffer: unknown, offset: unknown, length: unknown, position: unknown) => {
		const read = (actual.readSync as unknown as (a: number, b: unknown, c: unknown, d: unknown, e: unknown) => number)(
			fd,
			buffer,
			offset,
			length,
			position,
		)
		if (read > 0) fsFault.readBytes += read
		return read
	}) as typeof actual.readSync
	const wrappedOpendirSync = ((p: unknown) => {
		const fail = fsFault.inventoryFailDir
		const pathStr = typeof p === "string" ? p : String(p)
		if (fail !== undefined && pathStr === fail) {
			const error = new Error("EACCES: permission denied, opendir")
			;(error as { code?: string }).code = "EACCES"
			throw error
		}
		return (actual.opendirSync as unknown as (a: unknown) => ReturnType<typeof actual.opendirSync>)(p)
	}) as typeof actual.opendirSync
	return { ...actual, openSync: wrappedOpenSync, readSync: wrappedReadSync, opendirSync: wrappedOpendirSync }
})

/** The fixed basename grammar of the custody namespace (independent copy). */
const RECEIPT_NAME_GRAMMAR = /^custody-observation-[0-9a-f]{32}\.json$/

/**
 * The bounded read budget of the retention scan: the incumbent loop inspects at
 * most `MAX + 1` directory entries (indices 0..MAX). An end-of-directory marker
 * must be OBSERVED inside that budget for the inventory to be exact.
 */
const SCAN_READ_BUDGET = REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION + 1

const GIT_ENV: Record<string, string> = {
	PATH: process.env.PATH ?? "/usr/bin:/bin",
	LC_ALL: "C",
	LANG: "C",
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_SYSTEM: "/dev/null",
	GIT_TERMINAL_PROMPT: "0",
	GIT_OPTIONAL_LOCKS: "0",
	HOME: os.tmpdir(),
}

function gitRun(cwd: string, args: string[]): Buffer {
	return execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "core.fsmonitor=false", ...args], {
		cwd,
		env: GIT_ENV,
		maxBuffer: 8 * 1024 * 1024,
	})
}

const disposables: string[] = []
function tempDir(prefix: string): string {
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
	disposables.push(dir)
	return dir
}

afterEach(() => {
	fsFault.readbackRedirect = undefined
	fsFault.readbackOpens = []
	fsFault.readBytes = 0
	fsFault.inventoryFailDir = undefined
	closeTWLEvidenceLocationGrants()
	resetRepositoryCustodyPublicationBudgetForTesting()
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		// A case may have made entries unreadable to prove they are never read.
		try {
			for (const name of fs.readdirSync(dir)) {
				try {
					fs.chmodSync(path.join(dir, name), 0o700)
				} catch {
					/* best-effort permission restore for cleanup */
				}
			}
			fs.chmodSync(dir, 0o700)
		} catch {
			/* best-effort */
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

function emitObs(key: string, fields: Record<string, string | number | boolean>): void {
	const out = process.env.AA0529C2C1_OUT
	if (!out) return
	const line = `AA0529C2C1_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}\n`
	fs.appendFileSync(out, line)
}

function sha256(text: string | Uint8Array): string {
	return createHash("sha256").update(text).digest("hex")
}

function initRepo(prefix: string): string {
	const dir = tempDir(prefix)
	gitRun(dir, ["init", "-q", "-b", "main", "."])
	gitRun(dir, ["config", "user.email", "inert@example.invalid"])
	gitRun(dir, ["config", "user.name", "inert"])
	return dir
}

function commitAll(dir: string, message: string): string {
	gitRun(dir, ["add", "-A"])
	gitRun(dir, ["commit", "-q", "-m", message])
	return gitRun(dir, ["rev-parse", "HEAD"]).toString("utf8").trim()
}

function fixtureRepo(prefix: string): { dir: string; head: string; tree: string } {
	const dir = initRepo(prefix)
	fs.writeFileSync(path.join(dir, "keep.txt"), "keep\n", "utf8")
	const head = commitAll(dir, "base")
	const tree = gitRun(dir, ["rev-parse", "HEAD^{tree}"]).toString("utf8").trim()
	return { dir, head, tree }
}

function porcelain(dir: string): string {
	return gitRun(dir, ["status", "--porcelain=v1"]).toString("utf8").trim()
}

/**
 * INDEPENDENT TRUTH about the fixture directory. This is NOT the production scan
 * under test: it is a complete `readdirSync` plus a `statSync` over the matching
 * names only.
 */
interface Inventory {
	readonly totalEntries: number
	readonly retainedCount: number
	readonly retainedBytes: number
	readonly retainedNames: readonly string[]
	readonly unrelatedNames: readonly string[]
}

function independentInventory(dir: string): Inventory {
	const names = fs.readdirSync(dir).sort()
	const retainedNames = names.filter((name) => RECEIPT_NAME_GRAMMAR.test(name))
	let retainedBytes = 0
	for (const name of retainedNames) retainedBytes += fs.statSync(path.join(dir, name)).size
	return {
		totalEntries: names.length,
		retainedCount: retainedNames.length,
		retainedBytes,
		retainedNames,
		unrelatedNames: names.filter((name) => !RECEIPT_NAME_GRAMMAR.test(name)),
	}
}

/**
 * INDEPENDENT measurement of the ENUMERATION-ORDER FACT: how many directory
 * entries the bounded scan budget can actually observe, and whether an
 * end-of-directory marker is seen inside that budget. Directory order is NOT
 * guaranteed, so this is MEASURED per fixture and never assumed.
 */
function measureBoundedPrefix(
	dir: string,
	budget: number,
): { readonly prefixRead: number; readonly prefixRetained: number; readonly exhausted: boolean } {
	const handle = fs.opendirSync(dir)
	let prefixRead = 0
	let prefixRetained = 0
	let exhausted = false
	try {
		for (let i = 0; i < budget; i += 1) {
			const entry = handle.readSync()
			if (entry === null) {
				exhausted = true
				break
			}
			prefixRead += 1
			if (RECEIPT_NAME_GRAMMAR.test(entry.name)) prefixRetained += 1
		}
	} finally {
		handle.closeSync()
	}
	return { prefixRead, prefixRetained, exhausted }
}

/** An OPAQUE OCCUPIED NAME in the fixed custody namespace. Not a receipt. */
function retainedName(index: number): string {
	return `custody-observation-${sha256(`aa0529c2c1-retained-${index}`).slice(0, 32)}.json`
}

function placeRetained(dir: string, count: number): void {
	for (let i = 0; i < count; i += 1) {
		fs.writeFileSync(path.join(dir, retainedName(i)), "{}", "utf8")
	}
}

function unrelatedName(index: number): string {
	return `unrelated-fixture-${String(index).padStart(3, "0")}.txt`
}

/**
 * Unrelated fixture files. `unreadable` makes their CONTENT unreadable while
 * their names stay visible: a scan that reads unrelated content would then fail,
 * so a positive outcome proves the content was never read.
 */
function placeUnrelated(dir: string, count: number, options?: { readonly unreadable?: boolean }): void {
	for (let i = 0; i < count; i += 1) {
		const target = path.join(dir, unrelatedName(i))
		fs.writeFileSync(target, `fixture-${i}\n`, "utf8")
		if (options?.unreadable === true) fs.chmodSync(target, 0o000)
	}
}

/** Name+size digest of the unrelated entries: conservation of foreign content. */
function unrelatedDigest(dir: string): string {
	const inventory = independentInventory(dir)
	return sha256(
		inventory.unrelatedNames
			.map((name) => `${name}:${fs.statSync(path.join(dir, name)).size}`)
			.sort()
			.join("|"),
	)
}

const SESSION_ID = "aa0529c2c1sess"
const TASK_ID = "aa0529c2c1task"
const TOOL_CONTEXT = {} as never
/** Every row produced under the fixture premise says so explicitly. */
const FIXTURE_PREMISE = "fixture-injected"

type Containment = "supported" | "unsupported"

function grantFor(input: {
	readonly destinationIncarnation: string
	readonly repositoryId: string
	readonly revision?: number
}): RepositoryCustodyPublicationGrantSnapshot {
	return {
		grantId: `aa0529c2c1-grant-${input.revision ?? 1}`,
		revision: input.revision ?? 1,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		ownerId: SESSION_ID,
		repositoryId: input.repositoryId,
		destinationIncarnation: input.destinationIncarnation,
		purpose: REPOSITORY_CUSTODY_PUBLICATION_PURPOSE,
		valid: true,
	}
}

interface Harness {
	readonly root: string
	readonly sessionsDir: string
	readonly evidenceDir: string
	readonly destinationIncarnation: string
	readonly repositoryId: string
	readonly inspection: RepositoryInspectionHost
	/** FIXTURE host: supported containment premise + independent grant. */
	readonly publication: RepositoryCustodyPublicationHost
	/** ORDINARY production host: no containment premise, no publication grant. */
	readonly ordinary: RepositoryCustodyPublicationHost
	readonly setGrant: (grant: RepositoryCustodyPublicationGrantSnapshot | undefined) => void
	readonly setContainment: (containment: Containment) => void
}

/**
 * The REAL production publication host over a REAL evidence-location grant.
 *
 * `publication` is the FIXTURE host: the containment premise and the independent
 * publication grant are injectable because this test IS the genuine decision
 * boundary for a disposable fixture it owns. The policy under test is the tool
 * plus the adapter logic, not this host object.
 *
 * `ordinary` is built by the SAME production constructor with NEITHER option
 * supplied — i.e. exactly the ordinary runtime wiring. It must fail closed.
 */
function harnessFor(
	root: string,
	options?: { readonly sessionsDir?: string; readonly containment?: Containment; readonly grant?: boolean },
): Harness {
	const sessionsDir = options?.sessionsDir ?? tempDir("aa0529c2c1-sessions-")
	const location = openTWLEvidenceLocation({ sessionId: SESSION_ID, sessionsDir })
	if (location.kind !== "granted") throw new Error("evidence location refused")
	const destinationIncarnation = location.location.roots()[0] as string
	const repositoryId = repositoryIdentityFor(root)

	let containment: Containment = options?.containment ?? "supported"
	let grant: RepositoryCustodyPublicationGrantSnapshot | undefined =
		options?.grant === false ? undefined : grantFor({ destinationIncarnation, repositoryId })

	const authority: SessionCodeIntelligenceReadAuthority = {
		identity: 1,
		isLive: () => true,
		isReady: () => true,
		resolveReadAuthority: () => true,
		initialize: async () => undefined,
		dispose: async () => undefined,
	}

	const publication = createVscodeRepositoryCustodyPublicationHost({
		authority,
		resolveEvidenceLocation: () => location.location,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		resolveWorkspaceTrust: () => true,
		resolveStorageContainment: () => containment,
		resolvePublicationGrant: () => grant,
	})

	// THE ORDINARY PRODUCTION WIRING. No containment option, no grant option.
	const ordinary = createVscodeRepositoryCustodyPublicationHost({
		authority,
		resolveEvidenceLocation: () => location.location,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		resolveWorkspaceTrust: () => true,
	})

	const inspection: RepositoryInspectionHost = {
		resolveAuthorityRevision: () => 1,
		resolveAuthority: (decisionEpoch: number) =>
			decisionEpoch !== 1
				? undefined
				: {
						authorizedRoot: root,
						taskId: TASK_ID,
						ownerId: SESSION_ID,
						grantEpoch: 1,
						decisionEpoch,
						valid: true,
						resolvePathAuthority: () => true,
					},
	}

	return {
		root,
		sessionsDir,
		evidenceDir: location.location.path,
		destinationIncarnation,
		repositoryId,
		inspection,
		publication,
		ordinary,
		setGrant: (next) => {
			grant = next
		},
		setContainment: (next) => {
			containment = next
		},
	}
}

// ===========================================================================
// R1 / R2 — an INCOMPLETE bounded retention inventory must never admit
// ===========================================================================
describe("AA-05-29-C2-C1 R1/R2 — incomplete bounded retention inventory", () => {
	it("R1-incomplete-scan-at-cap-prefix-below-cap: refuses, occupancy and bytes identical", async () => {
		const f = fixtureRepo("aa0529c2c1-r1-")
		const h = harnessFor(f.dir)
		// 32 retained custody-namespace entries (the documented bound) + 128
		// unrelated fixture files: MORE directory entries than the scan budget.
		placeRetained(h.evidenceDir, REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)
		placeUnrelated(h.evidenceDir, 128)
		const before = independentInventory(h.evidenceDir)
		const beforeUnrelated = unrelatedDigest(h.evidenceDir)
		const prefix = measureBoundedPrefix(h.evidenceDir, SCAN_READ_BUDGET)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r1" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const after = independentInventory(h.evidenceDir)

		// ACTUAL FACTS FIRST, assertions after: the observed row is emitted
		// whether or not the required outcome holds, so a RED run is recorded
		// with its real values instead of being hidden behind an assertion.
		emitObs("r1-incomplete-scan-at-cap-refuses", {
			containmentPremise: FIXTURE_PREMISE,
			scanReadBudget: SCAN_READ_BUDGET,
			configuredLimit: REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION,
			totalEntriesBefore: before.totalEntries,
			actualRetainedBefore: before.retainedCount,
			actualRetainedBytesBefore: before.retainedBytes,
			prefixEntriesRead: prefix.prefixRead,
			prefixRetained: prefix.prefixRetained,
			eofObservedInBudget: prefix.exhausted,
			status: result.status,
			reason: String(result.reason),
			actualRetainedAfter: after.retainedCount,
			actualRetainedBytesAfter: after.retainedBytes,
			totalEntriesAfter: after.totalEntries,
			artifactsCreated: after.retainedCount - before.retainedCount,
		})

		// --- FIXTURE FACTS, measured independently (not by the scan under test).
		expect(before.totalEntries).toBe(160)
		expect(before.retainedCount).toBe(REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)
		expect(before.totalEntries).toBeGreaterThan(SCAN_READ_BUDGET)
		// The bounded prefix cannot witness exhaustion, and cannot see the whole
		// retained occupancy — so its count is BELOW the cap.
		expect(prefix.exhausted).toBe(false)
		expect(prefix.prefixRetained).toBeLessThan(REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)

		// --- REQUIRED OUTCOME: an incomplete inventory refuses.
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("capacity_exceeded")
		// Nothing was created, nothing was consumed, nothing foreign was touched.
		expect(after.retainedCount).toBe(before.retainedCount)
		expect(after.retainedBytes).toBe(before.retainedBytes)
		expect(after.totalEntries).toBe(before.totalEntries)
		expect(unrelatedDigest(h.evidenceDir)).toBe(beforeUnrelated)
		expect(porcelain(f.dir)).toBe("")
	})

	it("R2-incomplete-inventory-below-cap: incompleteness ITSELF controls admission", async () => {
		const f = fixtureRepo("aa0529c2c1-r2-")
		const h = harnessFor(f.dir)
		// Independent occupancy is FAR BELOW the cap (5 retained of 32) — only the
		// INCOMPLETENESS of the inventory can refuse this.
		placeRetained(h.evidenceDir, 5)
		placeUnrelated(h.evidenceDir, 128)
		const before = independentInventory(h.evidenceDir)
		const beforeUnrelated = unrelatedDigest(h.evidenceDir)
		const prefix = measureBoundedPrefix(h.evidenceDir, SCAN_READ_BUDGET)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r2" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const after = independentInventory(h.evidenceDir)

		// ACTUAL FACTS FIRST, assertions after.
		emitObs("r2-incomplete-inventory-below-cap-refuses", {
			containmentPremise: FIXTURE_PREMISE,
			scanReadBudget: SCAN_READ_BUDGET,
			totalEntriesBefore: before.totalEntries,
			actualRetainedBefore: before.retainedCount,
			underCap: before.retainedCount < REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION,
			prefixEntriesRead: prefix.prefixRead,
			prefixRetained: prefix.prefixRetained,
			eofObservedInBudget: prefix.exhausted,
			status: result.status,
			reason: String(result.reason),
			actualRetainedAfter: after.retainedCount,
			actualRetainedBytesAfter: after.retainedBytes,
		})

		expect(before.totalEntries).toBe(133)
		expect(before.retainedCount).toBe(5)
		expect(before.retainedCount).toBeLessThan(REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)
		expect(before.totalEntries).toBeGreaterThan(SCAN_READ_BUDGET)
		expect(prefix.exhausted).toBe(false)

		expect(result.status).toBe("refused")
		expect(result.reason).toBe("capacity_exceeded")
		expect(after.retainedCount).toBe(5)
		expect(after.retainedBytes).toBe(before.retainedBytes)
		expect(after.totalEntries).toBe(before.totalEntries)
		expect(unrelatedDigest(h.evidenceDir)).toBe(beforeUnrelated)
	})
})

// ===========================================================================
// R3 — a COMPLETE scan within budget with unrelated entries is still positive
// ===========================================================================
describe("AA-05-29-C2-C1 R3 — exact scan within budget", () => {
	it("R3-eof-within-budget: unrelated entries are scan work, not receipts", async () => {
		const f = fixtureRepo("aa0529c2c1-r3-")
		const h = harnessFor(f.dir)
		placeRetained(h.evidenceDir, 5)
		// 20 unrelated entries whose CONTENT is unreadable: a scan that read
		// unrelated content would fail, so a positive result proves it did not.
		placeUnrelated(h.evidenceDir, 20, { unreadable: true })
		const before = independentInventory(h.evidenceDir)
		const beforeUnrelated = unrelatedDigest(h.evidenceDir)
		const prefix = measureBoundedPrefix(h.evidenceDir, SCAN_READ_BUDGET)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r3" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const after = independentInventory(h.evidenceDir)

		// FIXTURE FACTS: 25 entries is INSIDE the budget, so exhaustion IS observed.
		expect(before.totalEntries).toBe(25)
		expect(before.retainedCount).toBe(5)
		expect(before.totalEntries).toBeLessThanOrEqual(REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)
		expect(prefix.exhausted).toBe(true)
		expect(prefix.prefixRead).toBe(25)

		// REQUIRED OUTCOME: a complete under-cap inventory admits.
		expect(result.status).toBe("published")
		expect(after.retainedCount).toBe(6)
		expect(after.retainedBytes - before.retainedBytes).toBe(result.sizeBytes as number)
		expect(after.retainedBytes - before.retainedBytes).toBeGreaterThan(0)
		// The unrelated entries are scan WORK but never receipts, and never touched.
		expect(after.unrelatedNames.length).toBe(20)
		expect(after.totalEntries).toBe(26)
		expect(unrelatedDigest(h.evidenceDir)).toBe(beforeUnrelated)
		expect(porcelain(f.dir)).toBe("")

		emitObs("r3-complete-scan-under-cap-positive", {
			containmentPremise: FIXTURE_PREMISE,
			scanReadBudget: SCAN_READ_BUDGET,
			totalEntriesBefore: before.totalEntries,
			actualRetainedBefore: before.retainedCount,
			unrelatedEntries: before.unrelatedNames.length,
			eofObservedInBudget: prefix.exhausted,
			prefixEntriesRead: prefix.prefixRead,
			status: result.status,
			actualRetainedAfter: after.retainedCount,
			actualRetainedBytesBefore: before.retainedBytes,
			actualRetainedBytesAfter: after.retainedBytes,
			byteDelta: after.retainedBytes - before.retainedBytes,
			reportedSizeBytes: result.sizeBytes as number,
			unrelatedConserved: unrelatedDigest(h.evidenceDir) === beforeUnrelated,
		})
	})
})

// ===========================================================================
// R4 — exact boundary behaviour: no off-by-one false completion
// ===========================================================================
describe("AA-05-29-C2-C1 R4 — exact boundary scan", () => {
	it("R4a-exact-scan-at-boundary-with-32-retained-refuses", async () => {
		const f = fixtureRepo("aa0529c2c1-r4a-")
		const h = harnessFor(f.dir)
		placeRetained(h.evidenceDir, REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)
		const before = independentInventory(h.evidenceDir)
		const prefix = measureBoundedPrefix(h.evidenceDir, SCAN_READ_BUDGET)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r4a" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const after = independentInventory(h.evidenceDir)

		expect(before.totalEntries).toBe(REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)
		expect(prefix.exhausted).toBe(true)
		expect(prefix.prefixRetained).toBe(REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)

		expect(result.status).toBe("refused")
		expect(result.reason).toBe("capacity_exceeded")
		expect(after.retainedCount).toBe(REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)
		expect(after.retainedBytes).toBe(before.retainedBytes)

		emitObs("r4a-exact-boundary-at-cap-refuses", {
			containmentPremise: FIXTURE_PREMISE,
			configuredLimit: REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION,
			actualRetainedBefore: before.retainedCount,
			eofObservedInBudget: prefix.exhausted,
			status: result.status,
			reason: String(result.reason),
			actualRetainedAfter: after.retainedCount,
		})
	})

	it("R4b-final-allowed-slot: complete under-cap inventory admits within bounds", async () => {
		const f = fixtureRepo("aa0529c2c1-r4b-")
		const h = harnessFor(f.dir)
		placeRetained(h.evidenceDir, REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION - 1)
		placeUnrelated(h.evidenceDir, 1)
		const before = independentInventory(h.evidenceDir)
		const prefix = measureBoundedPrefix(h.evidenceDir, SCAN_READ_BUDGET)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r4b" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const after = independentInventory(h.evidenceDir)

		// 31 retained + 1 unrelated = 32 entries: exhaustion is STILL observed.
		expect(before.totalEntries).toBe(REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)
		expect(before.retainedCount).toBe(31)
		expect(prefix.exhausted).toBe(true)

		expect(result.status).toBe("published")
		expect(after.retainedCount).toBe(REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION)
		expect(after.retainedBytes - before.retainedBytes).toBe(result.sizeBytes as number)

		emitObs("r4b-final-allowed-slot-admits", {
			containmentPremise: FIXTURE_PREMISE,
			configuredLimit: REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION,
			actualRetainedBefore: before.retainedCount,
			totalEntriesBefore: before.totalEntries,
			eofObservedInBudget: prefix.exhausted,
			status: result.status,
			actualRetainedAfter: after.retainedCount,
			byteDelta: after.retainedBytes - before.retainedBytes,
		})
	})

	it("R4c-just-over-budget: no observed EOF refuses even under the retained cap", async () => {
		const f = fixtureRepo("aa0529c2c1-r4c-")
		const h = harnessFor(f.dir)
		placeRetained(h.evidenceDir, REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION - 1)
		placeUnrelated(h.evidenceDir, 2)
		const before = independentInventory(h.evidenceDir)
		const prefix = measureBoundedPrefix(h.evidenceDir, SCAN_READ_BUDGET)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r4c" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const after = independentInventory(h.evidenceDir)

		// ACTUAL FACTS FIRST, assertions after.
		emitObs("r4c-just-over-budget-refuses", {
			containmentPremise: FIXTURE_PREMISE,
			scanReadBudget: SCAN_READ_BUDGET,
			totalEntriesBefore: before.totalEntries,
			actualRetainedBefore: before.retainedCount,
			underCap: before.retainedCount < REPOSITORY_CUSTODY_MAX_PUBLICATIONS_PER_INCARNATION,
			eofObservedInBudget: prefix.exhausted,
			status: result.status,
			reason: String(result.reason),
			actualRetainedAfter: after.retainedCount,
		})

		// 33 entries: the budget is exhausted BEFORE the end-of-directory marker.
		expect(before.totalEntries).toBe(SCAN_READ_BUDGET)
		expect(before.retainedCount).toBe(31)
		expect(prefix.exhausted).toBe(false)

		expect(result.status).toBe("refused")
		expect(result.reason).toBe("capacity_exceeded")
		expect(after.retainedCount).toBe(before.retainedCount)
		expect(after.retainedBytes).toBe(before.retainedBytes)
	})
})

// ===========================================================================
// R5 — enumeration failure refuses; reconstruction preserves disk occupancy
// ===========================================================================
describe("AA-05-29-C2-C1 R5 — enumeration failure and reconstruction", () => {
	it("R5-enumeration-failure: an unavailable inventory refuses with no growth", async () => {
		const f = fixtureRepo("aa0529c2c1-r5-")
		const h = harnessFor(f.dir)
		placeRetained(h.evidenceDir, 3)
		placeUnrelated(h.evidenceDir, 10)
		const before = independentInventory(h.evidenceDir)
		const beforeUnrelated = unrelatedDigest(h.evidenceDir)

		// GENUINE storage-boundary failure: the destination cannot be enumerated.
		// The fault is injected at the ACTUAL `opendirSync` inventory boundary
		// that `retainedUsage` walks — the same real-dependency mechanism R6 uses
		// at the readback boundary. A `chmod 000` fault would instead throw inside
		// `realpathSync` on macOS (an earlier authority stage), never reaching the
		// inventory walk under test; the injected boundary fault reaches it on
		// every platform.
		fsFault.inventoryFailDir = h.evidenceDir
		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r5" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		fsFault.inventoryFailDir = undefined
		const after = independentInventory(h.evidenceDir)

		expect(result.status).toBe("refused")
		expect(result.reason).toBe("capacity_exceeded")
		expect(after.retainedCount).toBe(before.retainedCount)
		expect(after.retainedBytes).toBe(before.retainedBytes)
		expect(after.totalEntries).toBe(before.totalEntries)
		expect(unrelatedDigest(h.evidenceDir)).toBe(beforeUnrelated)
		expect(porcelain(f.dir)).toBe("")

		emitObs("r5-enumeration-failure-refuses", {
			containmentPremise: FIXTURE_PREMISE,
			status: result.status,
			reason: String(result.reason),
			actualRetainedBefore: before.retainedCount,
			actualRetainedAfter: after.retainedCount,
			artifactsCreated: after.retainedCount - before.retainedCount,
			unrelatedConserved: unrelatedDigest(h.evidenceDir) === beforeUnrelated,
		})
	})

	it("R5-reconstruction: a rebuilt host over the same destination keeps disk-derived occupancy", async () => {
		const f = fixtureRepo("aa0529c2c1-r5b-")
		const h = harnessFor(f.dir)
		placeRetained(h.evidenceDir, 3)
		const before = independentInventory(h.evidenceDir)

		// "Restart": the process-local in-flight guard is purged and a BRAND NEW
		// host is built over the SAME pinned destination incarnation.
		resetRepositoryCustodyPublicationBudgetForTesting()
		closeTWLEvidenceLocationGrants()
		const restarted = harnessFor(f.dir, { sessionsDir: h.sessionsDir })

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r5b" },
			TOOL_CONTEXT,
			restarted.inspection,
			restarted.publication,
		)
		const after = independentInventory(restarted.evidenceDir)
		// The replay of the SAME operation mints no second artifact.
		const replay = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r5b" },
			TOOL_CONTEXT,
			restarted.inspection,
			restarted.publication,
		)
		const afterReplay = independentInventory(restarted.evidenceDir)

		expect(before.retainedCount).toBe(3)
		expect(result.status).toBe("published")
		expect(after.retainedCount).toBe(4)
		expect(replay.status).toBe("published")
		expect(replay.duplicate).toBe(true)
		expect(afterReplay.retainedCount).toBe(4)
		expect(afterReplay.retainedBytes).toBe(after.retainedBytes)

		emitObs("r5b-reconstruction-preserves-occupancy", {
			containmentPremise: FIXTURE_PREMISE,
			actualRetainedBefore: before.retainedCount,
			status: result.status,
			actualRetainedAfter: after.retainedCount,
			replayStatus: replay.status,
			replayDuplicate: replay.duplicate === true,
			actualRetainedAfterReplay: afterReplay.retainedCount,
			byteDeltaOnReplay: afterReplay.retainedBytes - after.retainedBytes,
		})
	})
})

// ===========================================================================
// R6 — the committed oversize-after-readback correction
// ===========================================================================
describe("AA-05-29-C2-C1 R6 — oversize AFTER-COMMIT readback", () => {
	it("R6-oversize-post-commit-readback: readback_mismatch, never success, residual accounted", async () => {
		const f = fixtureRepo("aa0529c2c1-r6-")
		const h = harnessFor(f.dir)
		const before = independentInventory(h.evidenceDir)

		// A GENUINE production readback fault: at readback time the bytes behind
		// the freshly created receipt name are an OVERSIZE fixture file. The
		// adapter's own fstat/bounded-read path must refuse it.
		const faultSourceDir = tempDir("aa0529c2c1-r6-fault-")
		const faultSource = path.join(faultSourceDir, "oversize-readback-source.bin")
		fs.writeFileSync(faultSource, "x".repeat(REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES + 64), "utf8")
		const faultSourceBytes = fs.statSync(faultSource).size
		fsFault.readbackOpens = []
		fsFault.readBytes = 0
		fsFault.readbackRedirect = { dir: h.evidenceDir, sourcePath: faultSource }

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r6" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		fsFault.readbackRedirect = undefined

		const after = independentInventory(h.evidenceDir)
		// The commit CREATED its leaf before the readback failed: the residual is
		// truthfully accounted from disk and is never silently cleaned up.
		const residualBytes = after.retainedBytes - before.retainedBytes
		const residualNames = after.retainedNames.filter((name) => !before.retainedNames.includes(name))

		expect(faultSourceBytes).toBeGreaterThan(REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES)
		expect(fsFault.readbackOpens.length).toBe(1)
		// Bounded read: the oversize candidate is refused from fstat, so no
		// unbounded read of it can happen.
		expect(fsFault.readBytes).toBeLessThanOrEqual(REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES + 1)

		// REQUIRED OUTCOME.
		expect(result.status).toBe("failed")
		expect(result.reason).toBe("readback_mismatch")
		expect(result.status === "published").toBe(false)
		expect(result.duplicate === true).toBe(false)
		expect(result.publicationId).toBeUndefined()
		// Residual accounted, bounded, and NEVER larger than the receipt budget.
		expect(residualNames.length).toBe(1)
		expect(residualBytes).toBeGreaterThan(0)
		expect(residualBytes).toBeLessThanOrEqual(REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES)
		expect(porcelain(f.dir)).toBe("")

		emitObs("r6-oversize-post-commit-readback-refused", {
			containmentPremise: FIXTURE_PREMISE,
			status: result.status,
			reason: String(result.reason),
			// SUCCESSOR representation: `published` is derived from the ACTUAL
			// returned status (`status === "published"`). The legacy C2-C1 field
			// name `publishedFalse` was a misnomer (its value IS the published
			// predicate); the historic row/meaning is preserved in the parent
			// evidence and only this successor row carries the corrected name.
			published: result.status === "published",
			readbackOpens: fsFault.readbackOpens.length,
			readBytes: fsFault.readBytes,
			readBudget: REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES + 1,
			faultSourceBytes,
			residualArtifacts: residualNames.length,
			residualBytes,
			duplicateSuccess: result.duplicate === true,
		})
	})
})

// ===========================================================================
// R7 — the ORDINARY production host still fails closed
// ===========================================================================
describe("AA-05-29-C2-C1 R7 — ordinary production wiring", () => {
	it("R7-ordinary-host: defaults unsupported and withholds write AND replay before storage", async () => {
		const f = fixtureRepo("aa0529c2c1-r7-")
		const h = harnessFor(f.dir)

		// The ORDINARY host was built by the real constructor with NEITHER the
		// containment premise NOR a publication grant.
		expect(h.ordinary.resolveStorageContainment()).toBe("unsupported")
		expect(h.ordinary.resolvePublicationGrantRevision()).toBeUndefined()
		expect(h.ordinary.resolvePublicationRevision()).toBeUndefined()
		expect(h.ordinary.resolvePublicationAuthority(1)?.capability).toBeUndefined()

		const before = independentInventory(h.evidenceDir)

		// (a) The WRITE path is withheld BEFORE any storage operation.
		const write = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r7-write" },
			TOOL_CONTEXT,
			h.inspection,
			h.ordinary,
		)
		const afterWrite = independentInventory(h.evidenceDir)
		expect(write.status).toBe("refused")
		expect(write.reason).toBe("destination_containment_unsupported")
		expect(afterWrite.totalEntries).toBe(before.totalEntries)
		expect(afterWrite.retainedBytes).toBe(before.retainedBytes)

		// (b) A receipt committed under the FIXTURE premise, then REPLAYED through
		// the ordinary host: the read/replay path is withheld too — no delta, no
		// duplicate success, the occupied bytes are untouched.
		const published = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r7-replay" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		expect(published.status).toBe("published")
		const occupied = independentInventory(h.evidenceDir)
		const replay = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "r7-replay" },
			TOOL_CONTEXT,
			h.inspection,
			h.ordinary,
		)
		const afterReplay = independentInventory(h.evidenceDir)
		expect(replay.status).toBe("refused")
		expect(replay.reason).toBe("destination_containment_unsupported")
		expect(replay.duplicate === true).toBe(false)
		expect(afterReplay.retainedCount).toBe(occupied.retainedCount)
		expect(afterReplay.retainedBytes).toBe(occupied.retainedBytes)

		// (c) The read-only Git inspection route is conserved and writes nothing.
		const inspected = await runInspectGitToolRequest({ operationId: "r7-inspect" }, TOOL_CONTEXT, h.inspection)
		const afterInspect = independentInventory(h.evidenceDir)
		expect(inspected.status).toBe("complete")
		expect(inspected.headSha).toBe(f.head)
		expect(afterInspect.retainedCount).toBe(afterReplay.retainedCount)
		expect(porcelain(f.dir)).toBe("")

		emitObs("r7-ordinary-host-withholds-write-and-replay", {
			ordinaryContainment: h.ordinary.resolveStorageContainment(),
			ordinaryGrantRevisionPresent: h.ordinary.resolvePublicationGrantRevision() !== undefined,
			ordinaryPublicationCapabilityPresent: h.ordinary.resolvePublicationAuthority(1)?.capability !== undefined,
			writeStatus: write.status,
			writeReason: String(write.reason),
			artifactsAfterWrite: afterWrite.totalEntries,
			fixturePremisePublishStatus: published.status,
			replayStatus: replay.status,
			replayReason: String(replay.reason),
			replayDuplicateSuccess: replay.duplicate === true,
			occupiedBeforeReplay: occupied.retainedCount,
			occupiedAfterReplay: afterReplay.retainedCount,
			inspectStatus: inspected.status,
			inspectSubjectMatches: inspected.headSha === f.head,
		})
	})
})
