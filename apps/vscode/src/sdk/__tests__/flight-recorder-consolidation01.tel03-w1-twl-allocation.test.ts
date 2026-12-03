/**
 * ACT-CLINEMM-TEL-03-TWL-ALLOCATION-INTEGRATION-01 — W1 witness.
 *
 * The EXECUTABLE BASELINE for the TWL allocation telemetry in the
 * consolidated Flight Recorder pack.
 *
 * WHAT IS REAL
 * ------------
 *   - `attachTaskWorkLedgerForStartedSession()` -> the compiled Elm kernel
 *     and the durable sidecar,
 *   - `feedTaskWorkLedgerRuntimeRound()`         -> the PRODUCTION round feed,
 *   - `captureManualIncident()`                   -> the REAL capture + seal,
 *   - `prepareAutomaticIncidentExport()`          -> the REAL operator export,
 *   - `writeAutomaticIncidentZip()`               -> the REAL archive.
 *
 * The ONLY substituted boundary is the MODEL: its decisions are issued
 * through the real `task_work_ledger` tool. Every allocation boundary in
 * this file is produced by the kernel.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { clearManualIncidents } from "@/sdk/manual-incident-capture"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
} from "@/sdk/task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

const OBJECTIVE = "Make committed allocation boundaries observable in the incident pack"

let root = ""
let sessionsDir = ""
let workspace = ""
let tmp = ""
const sessions: string[] = []

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "tel03-w1-twl-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	tmp = join(root, "storage")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(tmp, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	clearManualIncidents()
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
	readonly tool: ReturnType<typeof createTaskWorkLedgerTool>
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

/** Attach a REAL ledger for a session, through the production seam. */
async function attach(sessionId: string): Promise<Attached> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		tool,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

/** The committed revision token the model must present. */
async function modelToken(attached: Attached): Promise<number> {
	const result = await attached.call({ operation: "inspect" })
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

/** Charge ONE real runtime round through the production round-feed seam. */
async function chargeRound(sessionId: string, iteration: number) {
	return await feedTaskWorkLedgerRuntimeRound(sessionId, iteration)
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel03-w1",
	extensionVersion: "0.0.0-tel03-w1",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TEL-03 W1 witness - no build provenance artifact was present",
}

/** Read the ACTUAL archive members of a written ZIP. */
function membersOf(zipPath: string): Record<string, string> {
	const out = join(root, "unzipped")
	execFileSync("unzip", ["-q", zipPath, "-d", out], { stdio: "pipe" })
	const members: Record<string, string> = {}
	for (const name of readdirSync(out)) {
		members[name] = readFileSync(join(out, name), "utf8")
	}
	return members
}

// ---------------------------------------------------------------------------
// W1 — the allocation telemetry reaches the CONSOLIDATED export pack
// ---------------------------------------------------------------------------

describe("TEL-03 W1 — the TWL allocation telemetry is in the consolidated export pack", () => {
	it("captures the committed expiry and the subsequent renewal into the exported pack", async () => {
		const sessionId = "SESSION-TEL03-W1-EXPIRY"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })

		// The ledger's OWN boundary: eight charged rounds expire the quantum.
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
			await chargeRound(sessionId, round)
		}
		const afterExpiry = attached.binding.coordinator.model()
		expect(afterExpiry.items.find((item) => item.itemId === "root")?.expiryCount).toBe(1)

		// The SAME item is re-selected: the next allocation is a RENEWAL.
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		await chargeRound(sessionId, QUANTUM_ROUNDS + 1)
		const afterRenewal = attached.binding.coordinator.model()
		expect(afterRenewal.items.find((item) => item.itemId === "root")?.renewalCount).toBe(1)

		// The REAL capture boundary: the operator's incident capture.
		const { captureManualIncident } = await import("@/sdk/manual-incident-capture")
		const captured = await captureManualIncident({
			operatorObservedTaskId: sessionId,
			hostResolvedTaskId: sessionId,
		})
		expect(captured.incident).toBeDefined()

		// The REAL operator export path.
		const prepared = await prepareAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: tmp } },
			activeTaskId: sessionId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		const bundle = prepared.bundle
		if (!bundle) throw new Error("the export preparation produced no bundle")
		const zipPath = join(root, "incident.zip")
		await writeAutomaticIncidentZip(bundle, zipPath)
		expect(existsSync(zipPath)).toBe(true)
		const members = membersOf(zipPath)

		// The pack CARRIES the allocation telemetry member.
		expect(members["evidence-twl-allocation.jsonl"]).toBeDefined()
		const records = members["evidence-twl-allocation.jsonl"]
			.trim()
			.split("\n")
			.filter((line) => line.length > 0)
			.map((line) => JSON.parse(line) as Record<string, unknown>)
		expect(records).toHaveLength(1)
		const evidence = records[0]

		// The COMMITTED accounting is present and correct.
		const committed = evidence.committed as Record<string, unknown>
		expect(committed.expiries).toBe(1)
		expect(committed.renewals).toBe(1)
		expect(committed.coverage).toBe("tracked")
		expect(committed.ledgerRevision).toBe(afterRenewal.revision)
		expect(committed.yields).toBe(0)

		// The PER-ITEM breakdown carries the charged rounds, the expiries,
		// the renewals and the explicit yields.
		const breakdown = committed.breakdown as { items: Array<Record<string, unknown>> }
		const rootItem = breakdown.items.find((item) => item.itemId === "root")
		expect(rootItem).toBeDefined()
		expect(rootItem?.chargedRounds).toBeGreaterThan(0)
		expect(rootItem?.expiries).toBe(1)
		expect(rootItem?.renewals).toBe(1)
		expect(rootItem?.yields).toBe(0)

		// The EXISTING terminal telemetry projection travels with it.
		const terminal = evidence.terminalTelemetry as Record<string, unknown>
		expect(terminal.availability).toBe("available")
		expect(String(terminal.markdown)).toContain("Ledger telemetry")

		// The RUNTIME observation window is carried, with its scope.
		const runtime = evidence.runtimeObservations as Record<string, unknown>
		expect(runtime.window).toBe("binding_lifetime")
		expect(typeof runtime.ownerlessRounds).toBe("number")
		expect(typeof runtime.ownerlessRoundObservations).toBe("number")

		// The known ownerless-round classification caveat travels with it.
		expect(String(evidence.ownerlessRoundClassificationCaveat)).toContain("never ownerless")

		// The EVIDENCE INDEX reports the source with its classification.
		const index = JSON.parse(members["evidence-index.json"]) as {
			entries: Array<Record<string, unknown>>
		}
		const source = index.entries.find((entry) => entry.sourceId === "twl_allocation_telemetry")
		expect(source).toBeDefined()
		expect(source?.membership).toBe("canonical")
		expect(source?.availability).toBe("AVAILABLE")
		expect(source?.selectedRecordCount).toBe(1)
		expect(source?.memberPath).toBe("evidence-twl-allocation.jsonl")

		// INDEX PARITY: the member carries exactly what the index selected.
		expect(records).toHaveLength(source?.selectedRecordCount as number)
	})
})
