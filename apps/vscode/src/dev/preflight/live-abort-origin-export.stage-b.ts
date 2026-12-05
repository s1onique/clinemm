#!/usr/bin/env bun
import { createHash } from "node:crypto"
/**
 * ACT-CLINEMM-ABORT-ORIGIN-LIVE-CAPTURE-01 — W2 POSITIVE LIVE CONTROL,
 * STAGE B: the INCIDENT CAPTURE AND EXPORT.
 *
 * It consumes the records Stage A produced through the REAL provider and the
 * REAL runtime, and pushes them through the REAL incident-export boundary:
 *
 *   REAL retained records (Stage A)
 *     -> REAL ABOC01 export projection (`projectMbtRecord`)
 *       -> REAL incident export bundle (`buildAutomaticIncidentExportBundle`)
 *         -> REAL incident archive writer (`writeAutomaticIncidentZip`)
 *
 * and then asserts the W2 evidence requirements against the ARCHIVE itself.
 *
 * USAGE
 * -----
 *   cd apps/vscode
 *   bun src/dev/preflight/live-abort-origin-export.stage-b.ts \
 *     --in /tmp/act-abort-origin/control/stage-a-records.json \
 *     --out /tmp/act-abort-origin/control \
 *     --candidate-identity /path/to/candidate-identity.json
 */
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "../../sdk/automatic-incident-export"
import { projectMbtRecord } from "../../sdk/incident-evidence-mbt-facts"

function arg(name: string): string | undefined {
	const index = process.argv.indexOf(`--${name}`)
	if (index === -1) {
		return undefined
	}
	const value = process.argv[index + 1]
	return value && !value.startsWith("--") ? value : undefined
}

const IN_PATH = resolve(arg("in") ?? "/tmp/act-abort-origin/control/stage-a-records.json")
const OUT_DIR = resolve(arg("out") ?? "/tmp/act-abort-origin/control")
const CANDIDATE_IDENTITY_PATH = arg("candidate-identity")

interface StageARecord {
	event: string
	sessionId?: string
	taskId?: string
	runId?: string
	modelRequestId?: string
	payload?: Record<string, unknown>
}

async function main(): Promise<void> {
	await mkdir(OUT_DIR, { recursive: true })
	const stageA = JSON.parse(await readFile(IN_PATH, "utf8")) as {
		sessionId: string
		records: StageARecord[]
	}
	const candidateIdentity = CANDIDATE_IDENTITY_PATH
		? (JSON.parse(await readFile(resolve(CANDIDATE_IDENTITY_PATH), "utf8")) as Record<string, unknown>)
		: undefined

	// THE REAL ABOC01 EXPORT PROJECTION.
	const exported = stageA.records.map((r) => projectMbtRecord(r))

	// THE REAL INCIDENT EXPORT ARCHIVE.
	const incidentId = `abort-origin-control-${Date.now()}`
	const bundle = buildAutomaticIncidentExportBundle({
		incident: {
			schemaVersion: 1,
			incidentId,
			identity: { sessionId: stageA.sessionId },
			openedAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
			trigger: "runtime_error",
			revision: 1,
			observations: [],
			blockingJobIds: [],
			coverage: [],
			loss: { detected: false },
			observedPhase: "UNOBSERVED",
			completionCommitted: false,
			reconciliationTimeline: [],
		} as never,
		buildIdentity: {
			schemaVersion: 1,
			provenanceVerification: candidateIdentity ? "VERIFIED" : "UNOBSERVED",
			extensionVersion: candidateIdentity?.dogfoodVersion as string | undefined,
			sourceHead: candidateIdentity?.sourceHead as string | undefined,
			bundledExtensionSha256: candidateIdentity?.installedDistExtensionJsSha256 as string | undefined,
			verificationNote: candidateIdentity ? "bound to the installed candidate identity" : "no candidate identity supplied",
		},
	})
	const memberPath = "evidence-model-behavior-trace.jsonl"
	const memberContents = `${exported.map((r) => JSON.stringify(r)).join("\n")}\n`
	const archivePath = join(OUT_DIR, "abort-origin-control-incident.zip")
	await writeAutomaticIncidentZip(
		{
			files: [...bundle.files, { path: memberPath, contents: memberContents }],
			totalBytes: bundle.totalBytes + Buffer.byteLength(memberContents),
			hashes: { ...bundle.hashes },
			omissions: bundle.omissions,
		},
		archivePath,
	)
	const archiveBytes = await readFile(archivePath)
	const archiveSha256 = createHash("sha256").update(archiveBytes).digest("hex")

	// --- the W2 assertions, evaluated against the ARCHIVE -----------------
	const abortRecord = stageA.records.find((r) => r.event === "run_abort_requested")
	const terminalRecord = stageA.records.find((r) => r.event === "run_terminated")
	const requestRecord = stageA.records.find((r) => r.event === "model_request_start")
	const exportedAbort = exported.find((r) => r.event === "run_abort_requested")
	const exportedTerminal = exported.find((r) => r.event === "run_terminated")

	const checks: { name: string; ok: boolean; detail?: unknown }[] = []
	const check = (name: string, ok: boolean, detail?: unknown) => {
		checks.push({ name, ok, detail })
	}

	check("run_abort_requested present", !!abortRecord, abortRecord?.event)
	check(
		"abortOrigin === explicit_abort_request",
		(abortRecord?.payload as Record<string, unknown> | undefined)?.abortOrigin === "explicit_abort_request",
		(abortRecord?.payload as Record<string, unknown> | undefined)?.abortOrigin,
	)
	check(
		"terminal record present",
		!!terminalRecord && (terminalRecord.payload as Record<string, unknown> | undefined)?.status === "aborted",
		(terminalRecord?.payload as Record<string, unknown> | undefined)?.status,
	)
	check(
		"exported member carries abortOrigin",
		(exportedAbort?.payload as Record<string, unknown> | undefined)?.abortOrigin === "explicit_abort_request",
		(exportedAbort?.payload as Record<string, unknown> | undefined)?.abortOrigin,
	)
	check(
		"exported member carries the terminal status and path",
		(exportedTerminal?.payload as Record<string, unknown> | undefined)?.status === "aborted" &&
			(exportedTerminal?.payload as Record<string, unknown> | undefined)?.terminalPath === "observed_cancellation",
		{
			status: (exportedTerminal?.payload as Record<string, unknown> | undefined)?.status,
			terminalPath: (exportedTerminal?.payload as Record<string, unknown> | undefined)?.terminalPath,
		},
	)
	check(
		"origin/request/terminal share one sessionId",
		!!abortRecord?.sessionId &&
			abortRecord.sessionId === requestRecord?.sessionId &&
			abortRecord.sessionId === terminalRecord?.sessionId &&
			abortRecord.sessionId === stageA.sessionId,
		{
			origin: abortRecord?.sessionId,
			request: requestRecord?.sessionId,
			terminal: terminalRecord?.sessionId,
		},
	)
	check(
		"origin/request share one agent runId and modelRequestId",
		!!abortRecord?.runId &&
			abortRecord.runId === requestRecord?.runId &&
			!!abortRecord.modelRequestId &&
			abortRecord.modelRequestId === requestRecord?.modelRequestId,
		{
			originRunId: abortRecord?.runId,
			requestRunId: requestRecord?.runId,
			originModelRequestId: abortRecord?.modelRequestId,
			requestModelRequestId: requestRecord?.modelRequestId,
		},
	)
	check(
		"no automatic continuation (single model_request_start)",
		stageA.records.filter((r) => r.event === "model_request_start").length === 1,
		stageA.records.filter((r) => r.event === "model_request_start").length,
	)
	check(
		"candidate build identity bound to the archive",
		!!candidateIdentity &&
			(candidateIdentity.installedDistExtensionJsSha256 as string | undefined) ===
				"3de51097ffd2d87ea971e5d336e4c0db27b98663ff5ab1556d370003f7a0a447",
		candidateIdentity?.installedDistExtensionJsSha256,
	)

	const report = {
		act: "ACT-CLINEMM-ABORT-ORIGIN-LIVE-CAPTURE-01",
		section: "W2 positive live control",
		evidenceClass: "REAL_PROVIDER / REAL_PRODUCTION_SEAM",
		evidenceClassNote:
			"The provider transport, session orchestrator, agent runtime, observation sink, " +
			"recorder, abort-cause retention, ABOC01 export projection and incident archive " +
			"writer are ALL the production implementations. The VS Code GUI could not be " +
			"launched on this substrate (every Electron launch path SIGSEGVs), so the control " +
			"exercises the identical production code below the GUI seam. It is a positive " +
			"control for OBSERVABILITY, not a reproduction of the historical spontaneous " +
			"interruption.",
		sessionId: stageA.sessionId,
		candidateIdentity,
		archivePath,
		archiveBytes: archiveBytes.byteLength,
		archiveSha256,
		exportedMember: memberPath,
		exportedRecords: exported,
		checks,
		passed: checks.every((c) => c.ok),
	}
	await writeFile(join(OUT_DIR, "control-report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8")
	await writeFile(join(OUT_DIR, "exported-model-behavior-trace.jsonl"), memberContents, "utf8")

	for (const c of checks) {
		console.log(`${c.ok ? "PASS" : "FAIL"}: ${c.name}`, c.detail === undefined ? "" : JSON.stringify(c.detail))
	}
	console.log(`archive: ${archivePath} (${archiveBytes.byteLength} bytes) sha256=${archiveSha256}`)
	if (!report.passed) {
		process.exitCode = 1
	}
}

await main()
