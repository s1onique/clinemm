/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The completion-report section witnesses (R13..R18) and the
 * Flight-Recorder agreement witness (R16).
 */

import type { FilesystemPermissionObservation } from "@cline/core"
import { describe, expect, it } from "vitest"

import {
	buildFilesystemPermissionReport,
	buildFilesystemPermissionReportSection,
	groupFilesystemPermissionObservations,
} from "./filesystem-permission-report"

function observation(overrides: Partial<FilesystemPermissionObservation> = {}): FilesystemPermissionObservation {
	return {
		taskId: "task-1",
		commandId: "cmd-1",
		observedAt: 1,
		errno: "EACCES",
		operation: "open",
		path: "/home/dev/.npm/_cacache",
		attribution: "unknown",
		evidence: "output_inferred",
		excerpt: "open '/home/dev/.npm/_cacache': Permission denied",
		...overrides,
	}
}

describe("filesystem permission completion report", () => {
	it("R13: zero observations with available coverage renders 'None observed.'", () => {
		const section = buildFilesystemPermissionReportSection({
			observations: [],
			coverage: "available",
		})
		expect(section.text).toBe("Filesystem permission errors: None observed.")
		expect(section.totalObservations).toBe(0)
		expect(section.coverage).toBe("available")
	})

	it("R14: unavailable coverage renders 'Observation unavailable.'", () => {
		const section = buildFilesystemPermissionReportSection({
			observations: [],
			coverage: "unavailable",
		})
		expect(section.text).toBe("Filesystem permission errors: Observation unavailable.")
		expect(section.text).not.toContain("None observed")
	})

	it("R14: partial coverage is stated explicitly", () => {
		const section = buildFilesystemPermissionReportSection({
			observations: [observation()],
			coverage: "partial",
		})
		expect(section.text).toContain("Capture coverage: partial.")
		expect(section.coverage).toBe("partial")
	})

	it("R13/R16: observed failures are grouped with counts and attribution", () => {
		const section = buildFilesystemPermissionReportSection({
			observations: [
				observation({ commandId: "cmd-1" }),
				observation({ commandId: "cmd-2" }),
				observation({
					commandId: "cmd-3",
					path: "/home/dev/go/pkg/mod",
					errno: "EPERM",
					attribution: "sandbox_confirmed",
				}),
			],
			coverage: "available",
		})
		expect(section.totalObservations).toBe(3)
		expect(section.text).toContain("Filesystem permission errors: 3 observations")
		expect(section.text).toContain("EACCES ×2")
		expect(section.text).toContain("EPERM")
		expect(section.text).toContain("Sandbox confirmed")
		expect(section.text).toContain("Source undetermined")
		expect(section.text).toContain("Task completed despite these restrictions.")
	})

	it("groups preserve the occurrence count and the command identities", () => {
		const groups = groupFilesystemPermissionObservations([
			observation({ commandId: "cmd-1" }),
			observation({ commandId: "cmd-2" }),
			observation({ commandId: "cmd-3", errno: "EPERM" }),
		])
		const eacces = groups.find((g) => g.errno === "EACCES")!
		expect(eacces.count).toBe(2)
		expect(eacces.commandIds).toEqual(["cmd-1", "cmd-2"])
	})

	it("R15: the retention omission is surfaced, not silently dropped", () => {
		const section = buildFilesystemPermissionReportSection({
			observations: [observation()],
			coverage: "partial",
			omittedObservations: 7,
		})
		expect(section.omittedObservations).toBe(7)
		expect(section.text).toContain("7 additional observations omitted by the retention bound.")
	})

	it("R16: the displayed section and the message payload AGREE", () => {
		const { section, report } = buildFilesystemPermissionReport({
			observations: [observation()],
			coverage: "available",
		})
		expect(report.markdown).toBe(section.text)
		expect(report.totalObservations).toBe(section.totalObservations)
		expect(report.availability).toBe(section.coverage)
		expect(report.omittedObservations).toBe(section.omittedObservations)
	})

	it("R17: no additional inference request is consumed by the section", () => {
		// The section is a PURE function of the observations it is given.
		const input = {
			observations: [observation()],
			coverage: "available" as const,
		}
		const first = buildFilesystemPermissionReportSection(input)
		const second = buildFilesystemPermissionReportSection(input)
		expect(second.text).toBe(first.text)
		expect(first.groups).toEqual(second.groups)
	})

	it("R18: the section does not change the task's outcome", () => {
		// The section carries no verdict: it reports OBSERVATIONS, never a
		// completion/failure decision. There is no boolean outcome field.
		const { report } = buildFilesystemPermissionReport({
			observations: [observation()],
			coverage: "available",
		})
		expect(Object.keys(report).sort()).toEqual(["availability", "markdown", "omittedObservations", "totalObservations"])
	})

	it("the model-authored text is never merged into the section", () => {
		const { report } = buildFilesystemPermissionReport({
			observations: [observation()],
			coverage: "available",
		})
		// The section carries NO model-authored summary. The only
		// completion sentence it contains is the HOST's own statement that
		// the task completed despite the restrictions.
		expect(report.markdown).not.toContain("I have completed")
		expect(report.markdown).not.toContain("## Summary")
		expect(report.markdown).toContain("Task completed despite these restrictions.")
	})

	it("R20: the home directory is abbreviated in the rendered path", () => {
		const home = process.env.HOME
		if (!home) return
		const section = buildFilesystemPermissionReportSection({
			observations: [observation({ path: `${home}/.npm/_cacache` })],
			coverage: "available",
		})
		expect(section.text).toContain("~/.npm/_cacache")
		expect(section.text).not.toContain(`${home}/.npm/_cacache`)
	})
})
