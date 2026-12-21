/**
 * ACT-CLINEMM-TDP-04 — Q01 real-capture witness for the offline profiler.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — the REAL TWL session host/coordinator, the
 * REAL manual incident capture + seal, the REAL incumbent evidence inventory,
 * the REAL operator export and the REAL ZIP writer, driven by a deterministic
 * OFFLINE dispatch observation. No model, paid or live call is made.
 *
 * The exported ZIP is reopened from disk, its raw allocation member bytes are
 * hashed BEFORE any parse, and the ACTUAL profiler reader/profileRecord is run
 * on those exact bytes. Independent expected facts are derived from the
 * two-item / one-attempt fixture this test constructs.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import {
	observeDispatchFromProviderSubmission,
	observeProviderRequestEndpoint,
} from "../task-work-ledger/dispatch-attribution-runtime"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	setTaskWorkLedgerSessionEpochResolver,
} from "../task-work-ledger/session-host"
import { type Provenance, profileRecord } from "../tdp04/profile"
import { readIncidentInput } from "../tdp04/reader"
import { renderJson } from "../tdp04/render"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const OBJECTIVE = "TDP-04 real capture witness"
const EPOCH = 0
const TWL_MEMBER = "evidence-twl-allocation.jsonl"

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
	root = mkdtempSync(join(tmpdir(), "tdp04-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	tmp = join(root, "storage")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(tmp, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	setTaskWorkLedgerSessionEpochResolver(() => EPOCH)
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	clearManualIncidents()
	setTaskWorkLedgerSessionEpochResolver(undefined)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: { coordinator: { model(): { items: Array<{ itemId: string }>; activeItemId: string | null } } }
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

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
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: structurally typed tool
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

function tokenOf(result: Record<string, unknown>): number {
	const value = result.revision
	if (typeof value !== "number") throw new Error(`no mutation token: ${JSON.stringify(result)}`)
	return value
}

function sha256Of(bytes: Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex")
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tdp04",
	extensionVersion: "0.0.0-tdp04",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TDP-04 Q01 real-capture witness - no build provenance artifact was present",
}

describe("Q01 — real capture -> inventory -> ZIP -> profiler", () => {
	it("profiles a real current-v4 ZIP and agrees with the raw member bytes and independent facts", async () => {
		const sessionId = "SESSION-TDP04-Q01"
		const attached = await attach(sessionId)
		const inspected = await attached.call({ operation: "inspect" })
		await attached.call({ operation: "select", itemId: "root", expectedRevision: tokenOf(inspected) })

		// Build a genuine 2-node committed graph: root + one child.
		const breakdown = await attached.call({
			operation: "propose_breakdown",
			expectedRevision: tokenOf(await attached.call({ operation: "inspect" })),
			items: [{ itemId: "work-owner-a", title: "owner work item a" }],
		})
		expect(breakdown.ok).toBe(true)
		const childId = attached.binding.coordinator
			.model()
			.items.map((i) => i.itemId)
			.filter((id) => id !== "root")[0]
		expect(childId).toBeDefined()
		await attached.call({
			operation: "select",
			itemId: childId,
			expectedRevision: tokenOf(await attached.call({ operation: "inspect" })),
		})

		// ONE certified physical submission with provider usage (offline).
		const base = { sessionId, runId: "run-q01", iteration: 1, preparationRequestId: "prep-q01" }
		observeDispatchFromProviderSubmission({ ...base, modelRequestId: "attempt-q01" })
		expect(
			observeProviderRequestEndpoint({
				...base,
				modelRequestId: "attempt-q01",
				providerId: "provider-x",
				payload: { usageAvailable: true, inputTokens: 10, outputTokens: 5, cacheReadTokens: 2, cacheWriteTokens: 1 },
			}),
		).toBe(true)

		// REAL capture -> REAL inventory -> REAL ZIP writer.
		const captured = await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })
		expect(captured.incident).toBeDefined()
		const prepared = await prepareAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: tmp } },
			activeTaskId: sessionId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		const bundle = prepared.bundle
		if (!bundle) throw new Error("export preparation produced no bundle")
		const zipPath = join(root, "incident-tdp04-q01.zip")
		await writeAutomaticIncidentZip(bundle, zipPath)
		expect(existsSync(zipPath)).toBe(true)

		const out = join(root, "unzipped-q01")
		execFileSync("unzip", ["-o", "-q", zipPath, "-d", out], { stdio: "pipe" })
		const memberPath = join(out, TWL_MEMBER)
		expect(existsSync(memberPath)).toBe(true)
		// RAW custody: hash the exact member bytes BEFORE any parse.
		const memberRaw = readFileSync(memberPath)
		const memberSha = sha256Of(memberRaw)
		const zipRaw = readFileSync(zipPath)
		expect(rawArchiveOk(zipRaw)).toBe(true)

		// Feed the EXACT raw archive bytes to the profiler reader.
		const res = readIncidentInput(zipPath, () => zipRaw)
		expect(res.status).toBe("ok")
		expect(res.inputType).toBe("zip")
		expect(res.memberName).toBe(TWL_MEMBER)
		expect(res.memberBytes).toBe(memberRaw.length)
		expect(res.memberSha256).toBe(memberSha)
		expect(res.records.length).toBeGreaterThanOrEqual(1)

		const provenance: Provenance = {
			inputType: "zip",
			memberName: res.memberName,
			memberBytes: res.memberBytes,
			memberSha256: res.memberSha256,
			recordIndex: 0,
			recordCount: res.records.length,
			recordSha256: res.recordSha256[0] ?? null,
			capturedAt: null,
			scope: { sessionId: null, taskId: null, observationEpoch: null },
			captureOrigin: null,
			ledgerRevision: null,
		}
		const profile = profileRecord(res.records[0], provenance)

		// Independently expected facts from the 2-node / 1-attempt fixture.
		expect(profile.versions.attemptEconomics.class).toBe("v2")
		expect(profile.versions.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(true)
		expect(profile.graph?.class).toBe("v2")
		expect(profile.graph?.emittedNodes.value).toBe(2)
		expect(profile.graph?.rootChildCount.value).toBe(1)
		expect(profile.graph?.maxDepth.value).toBe(1)
		expect(profile.attemptEconomics.eligibleAttempts).toBe(1)
		const input = profile.attemptEconomics.metrics.find((m) => m.metric === "inputTokens")
		expect(input?.knownCount).toBe(1)
		expect(input?.unknownCount).toBe(0)
		expect(input?.knownSubtotal.value).toBe(10)
		const output = profile.attemptEconomics.metrics.find((m) => m.metric === "outputTokens")
		expect(output?.knownSubtotal.value).toBe(5)
		const cacheRead = profile.attemptEconomics.metrics.find((m) => m.metric === "cacheReadTokens")
		expect(cacheRead?.knownSubtotal.value).toBe(2)
		// Joins remain unavailable regardless of the real same-cut envelope.
		expect(profile.joins.graphEconomicsJoin.kind).toBe("unavailable")
		expect(profile.joins.graphTimelineJoin.kind).toBe("unavailable")

		// Determinism: identical bytes + options => byte-identical JSON.
		const jsonA = renderJson(profile)
		const reprofile = profileRecord(res.records[0], provenance)
		expect(renderJson(reprofile)).toBe(jsonA)
		expect(jsonA).toContain(memberSha)
		// Privacy: no raw model-authored child identity leaked into the profile.
		expect(jsonA).not.toContain("work-owner-a")
		expect(JSON.stringify(profile)).not.toContain(root)
	}, 180000)
})

function rawArchiveOk(bytes: Buffer): boolean {
	// PK\x03\x04 local file header present at the start.
	return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04
}
