/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2)
 *
 * The RED/GREEN witnesses for the permission-observation defects.
 *
 * They drive the REAL production seams:
 *   - `FilesystemPermissionObservationStore` (the retention authority),
 *   - `detectFilesystemPermissionErrors` (the detector),
 *   - `FilesystemPermissionObservationRuntime` (the HOST owner), and
 *   - the completion-report builder.
 *
 * No network, no VS Code host and no credential access is involved.
 */

import { detectFilesystemPermissionErrors, FilesystemPermissionObservationStore } from "@cline/core"
import { describe, expect, it } from "vitest"
import { composeDelayedBackgroundOutput } from "./filesystem-permission-background-capture"
import { FilesystemPermissionObservationRuntime } from "./filesystem-permission-observation-runtime"
import { buildUnavailableFilesystemPermissionReport } from "./filesystem-permission-report"

const TASK = "task-1"

describe("W2 D1: one command producing MULTIPLE distinct observations", () => {
	it("retains every distinct observation of a single command receipt", () => {
		const store = new FilesystemPermissionObservationStore()
		const observations = detectFilesystemPermissionErrors(
			"open '/canary/a': Permission denied\nmkdir '/canary/b': Permission denied\n",
			{ taskId: TASK, commandId: "cmd-1" },
		)
		expect(observations.length).toBe(2)
		const added = store.record(observations)
		// BOTH observations of the ONE receipt are retained.
		expect(added.length).toBe(2)
		expect(store.observationsFor(TASK).length).toBe(2)
	})
})

describe("W2 D2: replay of the same multi-observation receipt", () => {
	it("forwards NOTHING new on replay and never double-counts", () => {
		const store = new FilesystemPermissionObservationStore()
		const observations = detectFilesystemPermissionErrors(
			"open '/canary/a': Permission denied\nmkdir '/canary/b': Permission denied\n",
			{ taskId: TASK, commandId: "cmd-1" },
		)
		const first = store.record(observations)
		expect(first.length).toBe(2)
		const replay = store.record(observations)
		expect(replay.length).toBe(0)
		expect(store.observationsFor(TASK).length).toBe(2)
	})
})

describe("W2 D3: output dropped before detection", () => {
	it("marks the coverage PARTIAL when the detector could not see the whole output", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		const lines: string[] = []
		for (let i = 0; i < 700; i++) {
			lines.push(`line ${i}`)
		}
		lines.push("open '/canary/late': Permission denied")
		runtime.captureCommandOutput({
			taskId: TASK,
			commandId: "cmd-truncated",
			output: lines.join("\n"),
		})
		// The tail of the output was never scanned — the coverage must not
		// claim "available".
		expect(runtime.coverageFor(TASK)).toBe("partial")
	})
})

describe("W2 D4: authoritative command ownership", () => {
	it("files the observation under the owner captured at ADMISSION", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureCommandOutput({
			taskId: "task-B",
			admittedTaskId: "task-A",
			commandId: "cmd-1",
			output: "open '/canary/a': Permission denied",
		})
		expect(runtime.observationsFor("task-A").length).toBe(1)
		expect(runtime.observationsFor("task-B").length).toBe(0)
	})
})

describe("W2 D5: missing capture authority at completion", () => {
	it("renders an EXPLICIT unavailable state", () => {
		const report = buildUnavailableFilesystemPermissionReport()
		expect(report.availability).toBe("unavailable")
		expect(report.markdown).toContain("Observation unavailable")
		expect(report.markdown).not.toContain("None observed")
	})
})

describe("W2 D6: bounded retention of receipts", () => {
	it("bounds the number of retained command receipts per task", () => {
		const store = new FilesystemPermissionObservationStore()
		for (let i = 0; i < 5000; i++) {
			store.record([
				{
					taskId: TASK,
					commandId: `cmd-${i}`,
					observedAt: i,
					errno: "EACCES",
					operation: "open",
					path: `/canary/${i}`,
					attribution: "unknown",
					evidence: "output_inferred",
					excerpt: "open '/canary/x': Permission denied",
				},
			])
		}
		expect(store.retainedReceiptCountFor(TASK)).toBeLessThanOrEqual(512)
	})
})

describe("W2 D7: permission failure during a DELAYED supervised background completion", () => {
	it("composes the delayed terminal output and reports the truncation truthfully", () => {
		const delayed = composeDelayedBackgroundOutput({
			stdout: "open '/canary/late': Permission denied",
			stderr: "",
			outputTruncated: true,
		})
		expect(delayed.output).toContain("Permission denied")
		expect(delayed.outputDropped).toBe(true)

		const runtime = new FilesystemPermissionObservationRuntime()
		const added = runtime.captureCommandOutput({
			taskId: TASK,
			commandId: "cmd-bg-1",
			output: delayed.output,
			outputDropped: delayed.outputDropped,
		})
		expect(added.length).toBe(1)
		expect(runtime.observationsFor(TASK).length).toBe(1)
		// The late output was bounded, so the coverage is `partial`.
		expect(runtime.coverageFor(TASK)).toBe("partial")
	})
})

describe("W2 D8: structured execution errors are captured with a DERIVED attribution", () => {
	it("REFINED (CORRECTION-01 F2): EACCES is structured evidence but NOT an authority claim", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		const added = runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-err-1",
			error: Object.assign(new Error("open failed"), {
				code: "EACCES",
				syscall: "open",
				path: "/canary/structured",
			}),
		})
		expect(added.length).toBe(1)
		expect(added[0]!.evidence).toBe("structured")
		// The predecessor asserted `host_permission_confirmed` here. F2
		// corrected that: `EACCES`/`EPERM` cannot discriminate a ClineMM
		// sandbox denial (Seatbelt surfaces a denial as `EPERM`) from a host
		// restriction, so naming an authority from the errno alone names the
		// WRONG responsible authority. The honest attribution is `unknown`,
		// and an authority is asserted only from REAL structured evidence
		// supplied by the caller.
		expect(added[0]!.attribution).toBe("unknown")
		expect(added[0]!.errno).toBe("EACCES")
	})

	it("derives a POSITIVE attribution where the errno establishes one (EROFS)", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		const added = runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-err-ro",
			error: Object.assign(new Error("write failed"), {
				code: "EROFS",
				syscall: "write",
			}),
		})
		expect(added.length).toBe(1)
		expect(added[0]!.attribution).toBe("read_only_filesystem")
		expect(added[0]!.evidence).toBe("structured")
	})

	it("produces NO observation for a non-permission error", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		const added = runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-err-2",
			error: Object.assign(new Error("missing"), { code: "ENOENT" }),
		})
		expect(added.length).toBe(0)
		expect(runtime.observationsFor(TASK).length).toBe(0)
	})
})

describe("W2 D9: task-scoped state is reclaimed through the existing lifecycle", () => {
	it("clearTask drops the task's observations and coverage counters", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureCommandOutput({
			taskId: TASK,
			commandId: "cmd-1",
			output: "open '/canary/a': Permission denied",
		})
		expect(runtime.observationsFor(TASK).length).toBe(1)
		runtime.clearTask(TASK)
		expect(runtime.observationsFor(TASK).length).toBe(0)
		expect(runtime.coverageFor(TASK)).toBe("unavailable")
	})
})
