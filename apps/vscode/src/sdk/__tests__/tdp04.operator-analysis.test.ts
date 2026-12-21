/**
 * ACT-CLINEMM-TDP-04-UI — executable qualification of the native operator
 * "Analyze Incident…" host action (Q02 / Q03 / Q04).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (SYNTHETIC_REAL host dialog/editor
 * boundary). The tests drive the REAL production entry
 * `runOperatorIncidentAnalysis()` and the REAL RPC handler
 * `analyzeIncident(controller, request)`; the ONLY injected boundary is the
 * incumbent `vscode` vitest stub (`@/test/vscode-vitest-stub`), which is the
 * true host API boundary (dialog / Quick Pick / editor / progress). Nothing
 * here is LIVE: no GUI, no model, no network, no installed VSIX.
 *
 * The fixtures are the committed harmless TDP-04-C2 receipts:
 *   - C2-Q02-incident-q02.zip               (real C2 capture archive)
 *   - C2-Q02-member-allocation.jsonl        (its raw allocation member)
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import * as vscode from "vscode"
import { runOperatorIncidentAnalysis } from "@/hosts/vscode/incident-profiler-operator-action"
import { ExtensionRegistryInfo } from "@/registry"
import { __testQuickPick } from "@/test/vscode-vitest-stub"
import { assembleProvenance } from "../tdp04/adapter"
import { profileRecord } from "../tdp04/profile"
import { READ_LIMITS, readIncidentInput } from "../tdp04/reader"
import { renderJson } from "../tdp04/render"

const REPO_ROOT = resolve(__dirname, "../../../../..")
const RECEIPTS = join(
	REPO_ROOT,
	".factory/evidence/ACT-CLINEMM-TDP-04-C2-COMPOSED-QUALIFICATION-AUTHORITY-AND-EVIDENCE-CLOSURE-01/receipts",
)
const FIXTURE_ZIP = join(RECEIPTS, "C2-Q02-incident-q02.zip")
const FIXTURE_JSONL = join(RECEIPTS, "C2-Q02-member-allocation.jsonl")
const CLI_SCRIPT = join(REPO_ROOT, "scripts/tdp04/cli.ts")

/** The bun executable that runs the CLI (the CLI is a developer entrypoint). */
const BUN = process.versions.bun !== undefined && process.execPath.toLowerCase().includes("bun") ? process.execPath : "bun"

function sha256(bytes: Buffer | string): string {
	return createHash("sha256").update(bytes).digest("hex")
}

/** Independently invoke the CURRENT committed CLI for one input (+ ordinal). */
function runCli(args: string[]): string {
	return execFileSync(BUN, [CLI_SCRIPT, ...args], { cwd: REPO_ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
}

/** The operator selects exactly ONE file in the native dialog. */
function selectFile(fsPath: string): void {
	__testQuickPick.openDialogAnswer = [vscode.Uri.file(fsPath)]
}

let tempRoot = ""

beforeEach(() => {
	__testQuickPick.reset()
	tempRoot = mkdtempSync(join(tmpdir(), "tdp04ui-host-"))
})

afterEach(() => {
	__testQuickPick.reset()
	rmSync(tempRoot, { recursive: true, force: true })
})

describe("Q02 — native selection and input binding", () => {
	it("invokes the native single-file dialog ONCE with ZIP/JSONL filters, and cancel is a clean no-op", async () => {
		// The operator cancels: no file chosen.
		__testQuickPick.openDialogAnswer = undefined
		const outcome = await runOperatorIncidentAnalysis()

		expect(outcome).toEqual({ status: "cancelled", reason: null })
		expect(__testQuickPick.openDialogCalls).toBe(1)
		const options = __testQuickPick.presentedOpenDialogOptions[0] as {
			canSelectMany?: boolean
			canSelectFiles?: boolean
			canSelectFolders?: boolean
			filters?: Record<string, string[]>
		}
		expect(options.canSelectMany).toBe(false)
		expect(options.canSelectFiles).toBe(true)
		expect(options.canSelectFolders).toBe(false)
		expect(
			Object.values(options.filters ?? {})
				.flat()
				.sort(),
		).toEqual(["jsonl", "zip"])

		// Zero reader/profile/editor invocations; no report, no file, no error.
		expect(__testQuickPick.quickPickCalls).toBe(0)
		expect(__testQuickPick.withProgressCalls).toBe(0)
		expect(__testQuickPick.openedDocuments).toEqual([])
		expect(__testQuickPick.shownDocuments).toEqual([])
		expect(__testQuickPick.infoMessages).toEqual([])
		expect(readdirSync(tempRoot)).toEqual([])
	})

	it("analyzes the ACTUAL chosen file — the host has no active-task substitute", async () => {
		selectFile(FIXTURE_ZIP)
		const zipOutcome = await runOperatorIncidentAnalysis()
		expect(zipOutcome).toEqual({ status: "opened", reason: null })
		expect(__testQuickPick.openedDocuments[0]).toContain("inputType=zip")

		__testQuickPick.reset()
		selectFile(FIXTURE_JSONL)
		const jsonlOutcome = await runOperatorIncidentAnalysis()
		expect(jsonlOutcome).toEqual({ status: "opened", reason: null })
		expect(__testQuickPick.openedDocuments[0]).toContain("inputType=jsonl")
	})

	it("the RPC handler and the registered command use the SAME host action", async () => {
		// The registry + package.json command id.
		expect(ExtensionRegistryInfo.commands.AnalyzeIncident).toBe("cline.analyzeIncident")
		const pkg = JSON.parse(readFileSync(join(REPO_ROOT, "apps/vscode/package.json"), "utf8")) as {
			contributes: { commands: { command: string; title: string }[] }
		}
		const declared = pkg.contributes.commands.find((c) => c.command === "cline.analyzeIncident")
		expect(declared).toBeDefined()
		expect(declared?.title).toBe("ClineMM: Analyze Incident…")

		// The REAL RPC handler (the webview -> host production route).
		const { analyzeIncident } = await import("@/core/controller/ui/analyzeIncident")
		selectFile(FIXTURE_JSONL)
		const response = await analyzeIncident({} as never, {} as never)
		expect(response.status).toBe("opened")
		expect(response.reason).toBe("")
		// The RPC response carries NO path and NO content.
		expect(JSON.stringify(response)).not.toContain(FIXTURE_JSONL)
		expect(JSON.stringify(response)).not.toContain("TDP-04 decomposition profile")
	})

	describe("Q03 — profiler equivalence with the independently invoked CLI", () => {
		it("ZIP input: the displayed report is byte-identical to the current CLI report", async () => {
			const cliReport = runCli([FIXTURE_ZIP])
			const cliJson = runCli([FIXTURE_ZIP, "--json"])

			__testQuickPick.reset()
			selectFile(FIXTURE_ZIP)
			const outcome = await runOperatorIncidentAnalysis()
			expect(outcome).toEqual({ status: "opened", reason: null })

			// The document the host opened AND displayed carries the exact renderer
			// bytes, and equals the CLI's stdout byte for byte.
			const displayed = __testQuickPick.openedDocuments[0] as string
			expect(displayed).toBe(cliReport)
			const shown = __testQuickPick.shownDocuments[0] as { content: string }
			expect(shown.content).toBe(cliReport)
			expect(__testQuickPick.withProgressCalls).toBe(2)

			// The JSON profile of the SAME shared consumer equals the CLI --json.
			const raw = readFileSync(FIXTURE_ZIP)
			const read = readIncidentInput(FIXTURE_ZIP, () => raw)
			expect(read.status).toBe("ok")
			const profile = profileRecord(read.records[0], assembleProvenance(read, 0))
			expect(renderJson(profile)).toBe(cliJson)

			// Raw digests + provenance are the ones the reader computed.
			expect(cliJson).toContain(`"memberSha256": "${read.memberSha256}"`)
			expect(cliJson).toContain(`"recordSha256": "${read.recordSha256[0]}"`)
			expect(cliReport).toContain(`memberSha256=${read.memberSha256}`)
			expect(cliReport).toContain(`recordSha256=${read.recordSha256[0]}`)
			expect(cliReport).toContain(`recordIndex=0 recordCount=1`)
		})

		it("raw JSONL input: the displayed report is byte-identical to the current CLI report", async () => {
			const cliReport = runCli([FIXTURE_JSONL])
			const cliJson = runCli([FIXTURE_JSONL, "--json"])

			__testQuickPick.reset()
			selectFile(FIXTURE_JSONL)
			const outcome = await runOperatorIncidentAnalysis()
			expect(outcome).toEqual({ status: "opened", reason: null })

			const displayed = __testQuickPick.openedDocuments[0] as string
			expect(displayed).toBe(cliReport)

			const raw = readFileSync(FIXTURE_JSONL)
			const read = readIncidentInput(FIXTURE_JSONL, () => raw)
			expect(read.status).toBe("ok")
			expect(renderJson(profileRecord(read.records[0], assembleProvenance(read, 0)))).toBe(cliJson)
		})

		it("multiple records: explicit ordinal selection; cancel opens nothing; never a silent newest choice", async () => {
			// Two allocation records: the REAL C2 member record plus a mutated copy
			// (distinct capturedAt + sessionId) as the second record.
			const firstRecord = JSON.parse(readFileSync(FIXTURE_JSONL, "utf8").trim()) as Record<string, unknown>
			const secondRecord = {
				...firstRecord,
				capturedAt: "2026-01-02T03:04:05.678Z",
				identity: { sessionId: "SESSION-TDP04-UI-SECOND", taskId: "SESSION-TDP04-UI-SECOND" },
			}
			const twoRecordPath = join(tempRoot, "two-records.jsonl")
			writeFileSync(twoRecordPath, `${JSON.stringify(firstRecord)}\n${JSON.stringify(secondRecord)}\n`, "utf8")

			// The CLI itself REFUSES to choose without an explicit ordinal.
			let ambiguous = ""
			try {
				runCli([twoRecordPath])
			} catch (error) {
				ambiguous = String((error as { stderr?: string }).stderr ?? "")
			}
			expect(ambiguous).toContain("ambiguous_record_selection")

			// The operator cancels the record selector: no report, no error.
			__testQuickPick.reset()
			selectFile(twoRecordPath)
			const cancelled = await runOperatorIncidentAnalysis()
			expect(cancelled).toEqual({ status: "cancelled", reason: null })
			expect(__testQuickPick.quickPickCalls).toBe(1)
			expect(__testQuickPick.openedDocuments).toEqual([])
			expect(__testQuickPick.infoMessages).toEqual([])

			// The operator selects ordinal 1 explicitly.
			__testQuickPick.reset()
			selectFile(twoRecordPath)
			// Drive the REAL presented item list by its visible label.
			__testQuickPick.answers.push("Record 2 of 2 (recordIndex 1)")
			const outcome = await runOperatorIncidentAnalysis()
			expect(outcome).toEqual({ status: "opened", reason: null })
			expect(__testQuickPick.quickPickCalls).toBe(1)
			const presented = __testQuickPick.presentedItems[0] as { label: string; detail?: string }[]
			expect(presented.map((i) => i.label)).toEqual(["Record 1 of 2 (recordIndex 0)", "Record 2 of 2 (recordIndex 1)"])
			// Safe lineage only: the identity fields, never a task body/title.
			expect(presented[1].detail).toContain("session=SESSION-TDP04-UI-SECOND")

			// Byte-identical to the CLI invoked with the SAME explicit ordinal.
			const cliReport = runCli([twoRecordPath, "--record-index", "1"])
			const cliJson = runCli([twoRecordPath, "--record-index", "1", "--json"])
			expect(__testQuickPick.openedDocuments[0]).toBe(cliReport)
			expect(cliReport).toContain("recordIndex=1 recordCount=2")

			const raw = readFileSync(twoRecordPath)
			const read = readIncidentInput(twoRecordPath, () => raw)
			expect(renderJson(profileRecord(read.records[1], assembleProvenance(read, 1)))).toBe(cliJson)
		})
	})

	describe("Q04 — safe failure, bounds and lifecycle", () => {
		it("malformed / unsupported / missing-member / unreadable / over-limit inputs fail with safe typed reasons", async () => {
			// (a) zip-shaped garbage: EOCD missing -> input_parse_failed.
			const garbage = join(tempRoot, "garbage.zip")
			writeFileSync(garbage, Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("not a zip")]))
			selectFile(garbage)
			expect(await runOperatorIncidentAnalysis()).toEqual({
				status: "failed",
				reason: "input_parse_failed:eocd_not_found",
			})
			expect(__testQuickPick.openedDocuments).toEqual([])

			// (b) valid ZIP envelope with no allocation member -> member_missing.
			__testQuickPick.reset()
			const emptyZip = join(tempRoot, "empty.zip")
			const eocd = Buffer.alloc(22)
			eocd.writeUInt32LE(0x06054b50, 0)
			writeFileSync(emptyZip, Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), eocd]))
			selectFile(emptyZip)
			expect(await runOperatorIncidentAnalysis()).toEqual({
				status: "failed",
				reason: "member_missing:allocation_member_missing",
			})
			expect(__testQuickPick.openedDocuments).toEqual([])

			// (c) unreadable / non-regular / missing local file.
			__testQuickPick.reset()
			__testQuickPick.openDialogAnswer = [vscode.Uri.file(tempRoot)]
			expect(await runOperatorIncidentAnalysis()).toEqual({ status: "failed", reason: "input_not_regular_file" })

			__testQuickPick.reset()
			selectFile(join(tempRoot, "does-not-exist.zip"))
			expect(await runOperatorIncidentAnalysis()).toEqual({ status: "failed", reason: "input_read_failed" })

			// (d) non-local scheme refused (no path reinterpretation / transport).
			__testQuickPick.reset()
			__testQuickPick.openDialogAnswer = [{ fsPath: FIXTURE_JSONL, scheme: "untitled" }]
			expect(await runOperatorIncidentAnalysis()).toEqual({ status: "failed", reason: "unsupported_location" })

			// (e) over the declared archive byte bound: bounded BEFORE materialising.
			__testQuickPick.reset()
			const huge = join(tempRoot, "huge.jsonl")
			writeFileSync(huge, "")
			truncateSync(huge, READ_LIMITS.maxArchiveBytes + 1)
			selectFile(huge)
			expect(await runOperatorIncidentAnalysis()).toEqual({ status: "failed", reason: "input_size_limit_exceeded" })

			// Safe errors only: no path, no bytes, no stack in any notification.
			const messages = __testQuickPick.infoMessages.join("\n")
			expect(messages).not.toContain(tempRoot)
			expect(messages).not.toContain(FIXTURE_JSONL)
			expect(messages).not.toContain("at ")
			expect(messages).not.toContain("Error:")
		})

		it("host guard: concurrent admission is refused, the own settlement releases it, and a cancel/failure never locks later work", async () => {
			// Two admissions without awaiting the first: the SECOND is refused and
			// only ONE dialog is ever opened.
			__testQuickPick.reset()
			selectFile(FIXTURE_JSONL)
			const first = runOperatorIncidentAnalysis()
			const second = runOperatorIncidentAnalysis()
			const [firstOutcome, secondOutcome] = await Promise.all([first, second])
			expect(secondOutcome).toEqual({ status: "busy", reason: "analysis_already_in_progress" })
			expect(firstOutcome).toEqual({ status: "opened", reason: null })
			expect(__testQuickPick.openDialogCalls).toBe(1)

			// The own settlement released the guard: a subsequent run works.
			__testQuickPick.reset()
			selectFile(FIXTURE_ZIP)
			expect(await runOperatorIncidentAnalysis()).toEqual({ status: "opened", reason: null })

			// A cancel releases the guard too.
			__testQuickPick.reset()
			__testQuickPick.openDialogAnswer = undefined
			expect(await runOperatorIncidentAnalysis()).toEqual({ status: "cancelled", reason: null })
			selectFile(FIXTURE_JSONL)
			expect(await runOperatorIncidentAnalysis()).toEqual({ status: "opened", reason: null })

			// A FAILURE releases the guard too.
			__testQuickPick.reset()
			const garbage = join(tempRoot, "garbage2.zip")
			writeFileSync(garbage, Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("not a zip")]))
			selectFile(garbage)
			expect((await runOperatorIncidentAnalysis()).status).toBe("failed")
			__testQuickPick.reset()
			selectFile(FIXTURE_JSONL)
			expect(await runOperatorIncidentAnalysis()).toEqual({ status: "opened", reason: null })
		})

		it("no shell/network/model/task side effect and the input bytes are preserved", async () => {
			const before = sha256(readFileSync(FIXTURE_ZIP))
			const beforeListing = readdirSync(tempRoot)

			__testQuickPick.reset()
			selectFile(FIXTURE_ZIP)
			expect(await runOperatorIncidentAnalysis()).toEqual({ status: "opened", reason: null })

			// The input bytes are untouched; no extra file was created anywhere the
			// action could write; no command, external URI or clipboard write ran.
			expect(sha256(readFileSync(FIXTURE_ZIP))).toBe(before)
			expect(readdirSync(tempRoot)).toEqual(beforeListing)
			expect(__testQuickPick.executedCommands).toEqual([])
			expect(__testQuickPick.openedExternal).toEqual([])
			expect(__testQuickPick.clipboardWrites).toEqual([])
			// The report is a LITERAL untitled Markdown document (never a file path
			// and never a webview/browser preview).
			const document = __testQuickPick.shownDocuments[0] as { content: string }
			expect(typeof document.content).toBe("string")
			expect(document.content.startsWith("# TDP-04 decomposition profile")).toBe(true)
		})
	})
})
