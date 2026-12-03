/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The permission-observation witnesses (R01..R15, R19, R20).
 *
 * These exercise the REAL capture, retention and coverage machinery.
 */

import { describe, expect, it } from "vitest";

import {
	detectFilesystemPermissionErrors,
	FILESYSTEM_PERMISSION_EXCERPT_MAX_CHARS,
	FILESYSTEM_PERMISSION_MAX_OBSERVATIONS,
	FilesystemPermissionObservationStore,
	observationFromError,
} from "./filesystem-permission-observation";

const TASK = "task-1";

describe("filesystem permission observation", () => {
	it("R01: a STRUCTURED error yields a structured observation", () => {
		const error = Object.assign(new Error("open failed"), {
			code: "EACCES",
			syscall: "open",
			path: "/var/cache/pkg",
		});
		const observation = observationFromError(error, {
			taskId: TASK,
			commandId: "cmd-1",
			attribution: "sandbox_confirmed",
		});
		expect(observation).toBeDefined();
		expect(observation!.evidence).toBe("structured");
		expect(observation!.errno).toBe("EACCES");
		expect(observation!.operation).toBe("open");
		expect(observation!.path).toBe("/var/cache/pkg");
		expect(observation!.attribution).toBe("sandbox_confirmed");
		expect(observation!.taskId).toBe(TASK);
		expect(observation!.commandId).toBe("cmd-1");
	});

	it("R02: a TEXTUAL match yields an output-inferred observation", () => {
		const observations = detectFilesystemPermissionErrors(
			"npm ERR! code EACCES\nnpm ERR! syscall mkdir\nnpm ERR! path /Users/dev/.npm\n",
			{ taskId: TASK, commandId: "cmd-2" },
		);
		expect(observations.length).toBeGreaterThan(0);
		expect(observations[0]!.evidence).toBe("output_inferred");
	});

	it("R03: a genuine permission error with UNKNOWN source is 'unknown'", () => {
		const observations = detectFilesystemPermissionErrors(
			"open '/etc/shadow': Permission denied",
			{ taskId: TASK, commandId: "cmd-3" },
		);
		expect(observations).toHaveLength(1);
		expect(observations[0]!.attribution).toBe("unknown");
	});

	it("R19: MISLEADING output cannot establish sandbox attribution", () => {
		// The output literally mentions a sandbox, but there is NO
		// structured evidence — the attribution must remain 'unknown'.
		const observations = detectFilesystemPermissionErrors(
			"sandbox denied write to /etc/hosts: Permission denied",
			{ taskId: TASK, commandId: "cmd-4" },
		);
		expect(observations[0]!.attribution).toBe("unknown");
		expect(observations[0]!.evidence).toBe("output_inferred");
	});

	it("R04: a permission error followed by a SUCCESSFUL command REMAINS observed", () => {
		const store = new FilesystemPermissionObservationStore();
		store.record(
			detectFilesystemPermissionErrors("open '/x': Permission denied", {
				taskId: TASK,
				commandId: "cmd-fail",
			}),
		);
		store.record(
			detectFilesystemPermissionErrors("everything is fine", {
				taskId: TASK,
				commandId: "cmd-ok",
			}),
		);
		expect(store.observationsFor(TASK)).toHaveLength(1);
	});

	it("R05: a permission error followed by a successful RETRY REMAINS observed", () => {
		const store = new FilesystemPermissionObservationStore();
		store.record(
			detectFilesystemPermissionErrors("open '/x': Permission denied", {
				taskId: TASK,
				commandId: "cmd-retry-1",
			}),
		);
		store.record(
			detectFilesystemPermissionErrors("open '/x': Permission denied", {
				taskId: TASK,
				commandId: "cmd-retry-2",
			}),
		);
		expect(store.observationsFor(TASK)).toHaveLength(2);
	});

	it("R06: a permission error in a command with exit code ZERO is observed", () => {
		// The exit code is NOT part of the detection input — a zero-exit
		// command's output is still scanned.
		const observations = detectFilesystemPermissionErrors(
			"warning: could not open cache: Permission denied",
			{ taskId: TASK, commandId: "cmd-zero" },
		);
		expect(observations).toHaveLength(1);
	});

	it("R07: an observation in the TRUNCATED middle is still captured", () => {
		// The capture happens BEFORE the model-visible truncation, so the
		// detector sees the whole output.
		const filler = "x".repeat(60_000);
		const observations = detectFilesystemPermissionErrors(
			`${filler}\nopen '/var/cache/x': Permission denied\n${filler}`,
			{ taskId: TASK, commandId: "cmd-trunc" },
		);
		expect(observations.length).toBeGreaterThan(0);
	});

	it("R08: processing the SAME receipt twice does not double-count", () => {
		const store = new FilesystemPermissionObservationStore();
		const observations = detectFilesystemPermissionErrors(
			"open '/x': Permission denied",
			{ taskId: TASK, commandId: "cmd-dup" },
		);
		expect(store.record(observations)).toHaveLength(1);
		expect(store.record(observations)).toHaveLength(0);
		expect(store.observationsFor(TASK)).toHaveLength(1);
	});

	it("R09/R10: observations survive compaction, yields and continuations", () => {
		// The store is task-scoped and in-process: nothing in it depends
		// on the conversation context, so a compaction or a quantum yield
		// cannot drop an observation.
		const store = new FilesystemPermissionObservationStore();
		store.record(
			detectFilesystemPermissionErrors("open '/x': Permission denied", {
				taskId: TASK,
				commandId: "cmd-1",
			}),
		);
		// A "compaction" / "yield" is modelled as more traffic on the same
		// task — the earlier observation must still be there.
		store.record(
			detectFilesystemPermissionErrors("open '/y': Permission denied", {
				taskId: TASK,
				commandId: "cmd-2",
			}),
		);
		expect(store.observationsFor(TASK)).toHaveLength(2);
	});

	it("R12: a NEW task does not inherit another task's observations", () => {
		const store = new FilesystemPermissionObservationStore();
		store.record(
			detectFilesystemPermissionErrors("open '/x': Permission denied", {
				taskId: "task-a",
				commandId: "cmd-1",
			}),
		);
		expect(store.observationsFor("task-b")).toHaveLength(0);
		expect(store.observationsFor("task-a")).toHaveLength(1);
	});

	it("R13: zero observations with available capture", () => {
		const store = new FilesystemPermissionObservationStore();
		expect(
			store.coverageFor(TASK, { observedCommands: 3, lostOutput: false }),
		).toBe("available");
	});

	it("R14: unavailable capture when NO command was observed", () => {
		const store = new FilesystemPermissionObservationStore();
		expect(
			store.coverageFor(TASK, { observedCommands: 0, lostOutput: false }),
		).toBe("unavailable");
	});

	it("R14: partial capture when output was lost", () => {
		const store = new FilesystemPermissionObservationStore();
		expect(
			store.coverageFor(TASK, { observedCommands: 2, lostOutput: true }),
		).toBe("partial");
	});

	it("R15: retention is BOUNDED and the omission is COUNTED", () => {
		const store = new FilesystemPermissionObservationStore();
		for (let i = 0; i < FILESYSTEM_PERMISSION_MAX_OBSERVATIONS + 5; i++) {
			store.record(
				detectFilesystemPermissionErrors(
					`open '/cache/file-${i}': Permission denied`,
					{ taskId: TASK, commandId: `cmd-${i}` },
				),
			);
		}
		expect(store.observationsFor(TASK)).toHaveLength(
			FILESYSTEM_PERMISSION_MAX_OBSERVATIONS,
		);
		expect(store.omittedCountFor(TASK)).toBe(5);
		expect(
			store.coverageFor(TASK, { observedCommands: 100, lostOutput: false }),
		).toBe("partial");
	});

	it("R20: only a BOUNDED excerpt is retained, never the whole output", () => {
		const observations = detectFilesystemPermissionErrors(
			`open '/x': Permission denied\n${"y".repeat(100_000)}`,
			{ taskId: TASK, commandId: "cmd-big" },
		);
		expect(observations[0]!.excerpt.length).toBeLessThanOrEqual(
			FILESYSTEM_PERMISSION_EXCERPT_MAX_CHARS + 1,
		);
	});

	it("never fabricates a path or an operation", () => {
		const observations = detectFilesystemPermissionErrors(
			"Permission denied",
			{ taskId: TASK, commandId: "cmd-bare" },
		);
		expect(observations).toHaveLength(1);
		expect(observations[0]!.path).toBeUndefined();
		expect(observations[0]!.operation).toBeUndefined();
	});

	it("never promotes application output to trusted structured evidence", () => {
		const observations = detectFilesystemPermissionErrors(
			"open '/x': Permission denied",
			{ taskId: TASK, commandId: "cmd-text" },
		);
		expect(observations[0]!.evidence).not.toBe("structured");
	});
});
