/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (c4-correspondence) — HARNESSED PRODUCTION
 * COLLECTOR for the F01 ownership/restore rows of the frozen roster.
 *
 * Emits IDENTITY + caseId|value rows for:
 *   F01|foreign_owner_release_preserves   (foreign owner cannot release)
 *   F01|owned_release_removes             (captured owner release removes)
 *   F01|restore_conserves                 (host-authorized scope conserved)
 *   F01|fresh_resolves                    (fresh occurrence resolves own choice)
 *
 * Real production APIs only (no oracle value is used).
 */

import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..")
const STREAM_NAME = "production-stream-extended.txt"
const formalDir = resolve(ROOT, "tools/formal-verification/verification")
const sha = (name: string) =>
	createHash("sha256")
		.update(readFileSync(resolve(formalDir, name)))
		.digest("hex")
const MODEL_SHA = sha("twl-tac01.task-applicability-and-conversational-completion.dfy")
const HARNESS_SHA = sha("twl-tac01.harness.dfy")

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: async () => ({}) } }
})

vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "distinct-id" }))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalStateKey: () => undefined, getGlobalSettingsKey: () => "act" }),
	},
}))

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: { getWorkspacePaths: async () => ({ paths: [ROOT] }) },
	},
}))

import { peekTaskApplicability } from "../task-work-ledger/task-applicability"
import {
	releaseTaskApplicabilityBinding,
	resolveAndBindTaskApplicability,
	resolveAndBindTaskApplicabilityOwned,
	restoreTaskApplicabilityBinding,
} from "../task-work-ledger/task-applicability-intent"

const ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_TASK_SCOPE",
	"CLINEMM_RUNTIME_PROFILE",
] as const

const envSnapshot: Record<string, string | undefined> = {}
let root = ""

const sourceLabel = (source: string): string =>
	source === "operator_task_scope" ? "operator" : source === "host_task_authorization" ? "host" : "none"
const showScope = (d: { kind: string; source: string }): string => `${d.kind}/${sourceLabel(d.source)}`

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c4-cor-resp-"))
	mkdirSync(root, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	delete process.env.CLINEMM_TWL_TASK_SCOPE
})

afterEach(() => {
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
})

describe("TAC-01 C4 correspondence: F01 ownership/restore production rows", () => {
	it("emits the ownership and restore rows from real production APIs", () => {
		const rows: string[] = []

		// foreign owner cannot release a live binding
		const a = resolveAndBindTaskApplicabilityOwned("cor-owner-a", { operatorTaskScope: "ENGINEERING" })
		const b = resolveAndBindTaskApplicabilityOwned("cor-owner-b", { operatorTaskScope: "ENGINEERING" })
		releaseTaskApplicabilityBinding("cor-owner-a", b.ownership)
		rows.push(`F01|foreign_owner_release_preserves|${peekTaskApplicability("cor-owner-a") === undefined ? "false" : "true"}`)

		// the captured owner releases the live binding
		const c = resolveAndBindTaskApplicabilityOwned("cor-owner-c", { operatorTaskScope: "ENGINEERING" })
		releaseTaskApplicabilityBinding("cor-owner-c", c.ownership)
		rows.push(`F01|owned_release_removes|${peekTaskApplicability("cor-owner-c") === undefined ? "true" : "false"}`)

		// restore conserves a HOST-authorized scope across cache loss + env drift
		const hostOwned = resolveAndBindTaskApplicabilityOwned("cor-restore-host", { hostEngineeringAuthorization: true })
		expect(showScope(hostOwned.decision)).toBe("ENGINEERING/host")
		releaseTaskApplicabilityBinding("cor-restore-host", hostOwned.ownership)
		process.env.CLINEMM_TWL_TASK_SCOPE = "answer-only"
		const restored = restoreTaskApplicabilityBinding("cor-restore-host")
		rows.push(`F01|restore_conserves|${restored === undefined ? "unavailable" : showScope(restored)}`)

		// a genuinely fresh occurrence resolves its own choice
		const fresh = resolveAndBindTaskApplicability("cor-fresh", { operatorTaskScope: "ANSWER_ONLY" })
		rows.push(`F01|fresh_resolves|${showScope(fresh)}`)

		// a DIFFERENT occurrence with no positive input receives NO authority
		// (the grant cannot transfer): it must resolve UNESTABLISHED/none.
		// The restore-drift override above must NOT leak into this occurrence.
		delete process.env.CLINEMM_TWL_TASK_SCOPE
		const otherOccurrence = resolveAndBindTaskApplicability("cor-transfer-other")
		rows.push(`F01|grant_no_transfer|${showScope(otherOccurrence)}`)

		const stream = [`IDENTITY|model=${MODEL_SHA}|harness=${HARNESS_SHA}`, ...rows].join("\n")
		if (process.env.TWL_TAC01_STREAM_DIR) {
			writeFileSync(resolve(process.env.TWL_TAC01_STREAM_DIR, STREAM_NAME), `${stream}\n`, "utf8")
		}
		expect(rows.length).toBe(5)
		expect(a.decision.kind).toBe("ENGINEERING")
	})
})
