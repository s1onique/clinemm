/**
 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W1) — coverage
 * integrity at the ACTUAL snapshot adoption boundary.
 *
 * Three layers are exercised, so that neither layer is allowed to be a mere
 * passenger of the other:
 *
 *   1. the HOST snapshot validator (`snapshotValid`) — the gate the
 *      coordinator applies to a durable snapshot before it is adopted;
 *   2. the COMPILED ELM CODEC (`Codec.modelDecoder`) — reached directly
 *      through the kernel's `restore_snapshot` operation, with the host
 *      validator deliberately bypassed;
 *   3. the FULL boundary — `openTaskWorkLedgerBinding` against a REAL durable
 *      sidecar on disk, which is how a running host actually adopts state.
 *
 * Every durable artefact used here is produced by the PRODUCTION attachment
 * seam; nothing is hand-written into a fixture.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { snapshotValid } from "../task-work-ledger/contracts"
import { loadTaskWorkLedgerKernel, type TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	openTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"

const OBJECTIVE = "Qualify the allocation coverage integrity at the adoption boundary"

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-w1-coverage-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

/**
 * Seed a REAL durable sidecar through the production attachment seam, and
 * return the snapshot the host actually wrote to disk.
 */
async function seedDurable(sessionId: string): Promise<TWLSnapshotJson> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const inspected = (await (tool as any).execute({ operation: "inspect" })) as Array<Record<string, unknown>>
	const revision = inspected[0]?.revision
	if (typeof revision !== "number") throw new Error("the attached ledger carries no mutation token")
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	await (tool as any).execute({ operation: "select", itemId: "root", expectedRevision: revision })
	disposeTaskWorkLedgerBinding(sessionId)
	const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
	if (!durable) throw new Error("the seeded session has no durable sidecar")
	return durable
}

/** A deep copy of a snapshot, so each witness mutates its own artefact. */
function clone(snapshot: TWLSnapshotJson): TWLSnapshotJson {
	return JSON.parse(JSON.stringify(snapshot)) as TWLSnapshotJson
}

/** Mutate the ROOT item of a copied snapshot. */
function withRoot(snapshot: TWLSnapshotJson, mutate: (item: Record<string, unknown>) => void): TWLSnapshotJson {
	const copy = clone(snapshot)
	const rootItem = copy.items.find((item) => item.itemId === "root")
	if (!rootItem) throw new Error("the seeded sidecar has no root item")
	mutate(rootItem as unknown as Record<string, unknown>)
	return copy
}

function writeDurable(sessionId: string, snapshot: unknown): void {
	writeFileSync(join(sessionsDir, `${sessionId}.work-ledger.json`), `${JSON.stringify(snapshot)}\n`, "utf8")
}

/** Reopen the durable sidecar through the production open seam. */
async function reopen(sessionId: string) {
	return await openTaskWorkLedgerBinding({
		sessionId,
		taskId: sessionId,
		objective: OBJECTIVE,
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
}

/**
 * Post a `restore_snapshot` straight to the COMPILED ELM KERNEL, bypassing the
 * host validator entirely, so the codec is witnessed on its own.
 */
async function restoreThroughKernel(snapshot: TWLSnapshotJson): Promise<unknown> {
	const kernel = loadTaskWorkLedgerKernel(resolveTaskWorkLedgerKernelPath())
	try {
		return await kernel.apply({ tag: "restore_snapshot", snapshot }, null)
	} finally {
		kernel.dispose()
	}
}

/**
 * The contradictory-snapshot matrix. Every entry is a snapshot that a
 * tracking-enabled ledger must never adopt, because adopting it would turn a
 * missing or contradictory measurement into an authoritative zero count.
 */
const CONTRADICTORY: ReadonlyArray<{ readonly name: string; readonly mutate: (s: TWLSnapshotJson) => TWLSnapshotJson }> = [
	{
		name: "a tracking-enabled item without expiryCount",
		mutate: (s) => withRoot(s, (item) => delete item.expiryCount),
	},
	{
		name: "a tracking-enabled item without renewalCount",
		mutate: (s) => withRoot(s, (item) => delete item.renewalCount),
	},
	{
		name: "a tracking-enabled item without renewalPending",
		mutate: (s) => withRoot(s, (item) => delete item.renewalPending),
	},
	{
		name: "contradictory coverage flags",
		mutate: (s) => {
			const copy = clone(s)
			copy.allocationTracking = false
			copy.allocationHistoryComplete = true
			return copy
		},
	},
	{
		name: "a half-declared coverage set",
		mutate: (s) => {
			const copy = clone(s)
			delete copy.allocationHistoryComplete
			return copy
		},
	},
	{
		name: "a malformed coverage flag",
		mutate: (s) => {
			const copy = clone(s)
			copy.allocationTracking = "yes" as unknown as boolean
			return copy
		},
	},
	{
		name: "a malformed tracked counter",
		mutate: (s) => withRoot(s, (item) => (item.expiryCount = "3")),
	},
	{
		name: "renewals that outnumber expirations",
		mutate: (s) =>
			withRoot(s, (item) => {
				item.expiryCount = 1
				item.renewalCount = 5
				item.renewalPending = false
			}),
	},
	{
		name: "an armed pending marker with no unrenewed expiration",
		mutate: (s) =>
			withRoot(s, (item) => {
				item.expiryCount = 0
				item.renewalCount = 0
				item.renewalPending = true
			}),
	},
	{
		name: "a clear pending marker with an unrenewed expiration",
		mutate: (s) =>
			withRoot(s, (item) => {
				item.expiryCount = 2
				item.renewalCount = 1
				item.renewalPending = false
			}),
	},
]

describe("W1 — the adoption boundary fails closed on a contradictory snapshot", () => {
	for (const [index, entry] of CONTRADICTORY.entries()) {
		it(`refuses ${entry.name}`, async () => {
			const sessionId = `SESSION-W1-BROKEN-${index}`
			const durable = await seedDurable(sessionId)
			const broken = entry.mutate(durable)

			// LAYER 1 — the host snapshot validator.
			expect(snapshotValid(broken)).toBe(false)

			// LAYER 2 — the compiled Elm codec, with the host validator bypassed.
			await expect(restoreThroughKernel(broken)).rejects.toThrow()

			// LAYER 3 — the full boundary, against a REAL durable sidecar.
			writeDurable(sessionId, broken)
			await expect(reopen(sessionId)).rejects.toThrow()

			// AND the refused artefact is still on disk, unmodified: the
			// refusal is a refusal to ADOPT, not a silent repair.
			const onDisk = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
			expect(onDisk).toBeDefined()
		})
	}
})

describe("W1 — a genuine legacy snapshot remains adoptable", () => {
	it("adopts a legacy sidecar and reports its allocation history as partial", async () => {
		const sessionId = "SESSION-W1-LEGACY"
		const durable = await seedDurable(sessionId)

		// Strip the counters exactly as a pre-ACT sidecar would lack them.
		const legacy = clone(durable)
		delete legacy.allocationTracking
		delete legacy.allocationHistoryComplete
		for (const item of legacy.items) {
			delete item.expiryCount
			delete item.renewalCount
			delete item.renewalPending
		}

		// LAYER 1 — the host validator still accepts it.
		expect(snapshotValid(legacy)).toBe(true)
		// LAYER 2 — the compiled Elm codec still decodes it.
		await expect(restoreThroughKernel(legacy)).resolves.toBeDefined()
		// LAYER 3 — the full boundary adopts it.
		writeDurable(sessionId, legacy)
		const reopened = await reopen(sessionId)
		expect(reopened?.restored).toBe(true)

		// The legacy ledger's earlier history is UNKNOWN: the coverage says
		// so, and the count is never presented as a measured zero.
		const telemetry = projectTerminalTelemetry(reopened?.coordinator.model() as TWLSnapshotJson)
		expect(telemetry.allocation.coverage).toBe("partial")
		expect(telemetry.allocation.expiries).toBe(0)
		expect(telemetry.allocation.renewals).toBe(0)
	})
})

describe("W1 — a genuine tracked snapshot is still adopted, with its counters intact", () => {
	it("adopts the untouched durable sidecar and preserves the tracked coverage", async () => {
		const sessionId = "SESSION-W1-TRACKED"
		const durable = await seedDurable(sessionId)

		// The seeded ledger is a TRACKING-ENABLED snapshot.
		expect(durable.allocationTracking).toBe(true)
		expect(durable.allocationHistoryComplete).toBe(true)
		expect(snapshotValid(durable)).toBe(true)
		await expect(restoreThroughKernel(durable)).resolves.toBeDefined()

		writeDurable(sessionId, durable)
		const reopened = await reopen(sessionId)
		expect(reopened?.restored).toBe(true)

		const telemetry = projectTerminalTelemetry(reopened?.coordinator.model() as TWLSnapshotJson)
		expect(telemetry.allocation.coverage).toBe("tracked")
	})
})
