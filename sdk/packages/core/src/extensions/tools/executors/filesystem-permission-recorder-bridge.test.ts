/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The Flight-Recorder agreement witness (R16).
 *
 * The completion report and the consolidated Flight Recorder must carry
 * the SAME observations for the same task and the same observation
 * boundary. This suite exercises the REAL bridge and the REAL recorder
 * path, not a stub.
 */

import { describe, expect, it } from "vitest";

import {
	COMMAND_PROCESS_OBSERVATION_INDEX_METADATA_KEY,
	COMMAND_PROCESS_OBSERVATION_SINK_METADATA_KEY,
	EDIT_OBSERVATION_IDENTITY_METADATA_KEY,
	type ModelBehaviorTraceObservation,
} from "@cline/shared";

import { detectFilesystemPermissionErrors } from "./filesystem-permission-observation";
import { reportFilesystemPermissionObservation } from "./command-process-observation";

const TASK = "task-1";

function buildMetadata(): {
	metadata: Record<string, unknown>;
	received: ModelBehaviorTraceObservation[];
} {
	const received: ModelBehaviorTraceObservation[] = [];
	const metadata: Record<string, unknown> = {
		[COMMAND_PROCESS_OBSERVATION_SINK_METADATA_KEY]: {
			// The PRODUCTION sink implements BOTH command-observation
			// channels; the presence of `onProcessObservation` is what
			// makes the channel (and its per-command index) available.
			onProcessObservation: () => {},
			onFilesystemPermissionObservation: (observation: ModelBehaviorTraceObservation) => {
				received.push(observation);
			},
		},
		[COMMAND_PROCESS_OBSERVATION_INDEX_METADATA_KEY]: 0,
		[EDIT_OBSERVATION_IDENTITY_METADATA_KEY]: {
			sessionId: "session-1",
			runId: "run-1",
			toolCallId: "tool-call-1",
		},
	};
	return { metadata, received };
}

describe("filesystem permission — Flight Recorder bridge", () => {
	it("R16: the recorder carries the SAME observations the completion report carries", () => {
		const { metadata, received } = buildMetadata();
		const observations = detectFilesystemPermissionErrors(
			"open '/home/dev/.npm/_cacache': Permission denied",
			{ taskId: TASK, commandId: "tool-call-1#0" },
		);
		expect(observations).toHaveLength(1);
		for (const observation of observations) {
			reportFilesystemPermissionObservation(metadata, {
				...(observation.errno !== undefined ? { errno: observation.errno } : {}),
				...(observation.operation !== undefined
					? { operation: observation.operation }
					: {}),
				attribution: observation.attribution,
				evidence: observation.evidence,
			});
		}
		expect(received).toHaveLength(1);
		expect(received[0]!.sessionId).toBe("session-1");
		expect(received[0]!.runId).toBe("run-1");
		const payload = received[0]!.payload;
		// The textual marker carries NO errno, so the recorder carries NO
		// errno either — the value is never fabricated.
		expect(Object.keys(payload)).not.toContain("errno");
		expect(payload.attribution).toBe("unknown");
		expect(payload.evidence).toBe("output_inferred");
		expect(payload.commandIndex).toBe(0);
		expect(payload.provenance).toBe("REAL_PRODUCTION_SEAM");
	});

	it("R16: the recorder NEVER carries the raw command output", () => {
		const { metadata, received } = buildMetadata();
		reportFilesystemPermissionObservation(metadata, {
			errno: "EPERM",
			attribution: "unknown",
			evidence: "output_inferred",
		});
		const payload = received[0]!.payload;
		// The recorder's own schema forbids the content-shaped keys. The
		// observation carries only structural scalars.
		for (const forbidden of ["stdout", "stderr", "output", "command", "args", "env"]) {
			expect(Object.keys(payload)).not.toContain(forbidden);
		}
	});

	it("the bridge is a NO-OP when the observation channel is absent", () => {
		// Tracing OFF / no channel: nothing is emitted, and no error is
		// thrown into the command path.
		expect(() =>
			reportFilesystemPermissionObservation(undefined, {
				errno: "EPERM",
				attribution: "unknown",
				evidence: "output_inferred",
			}),
		).not.toThrow();
	});

	it("the bridge is a NO-OP when the sink does not implement the channel", () => {
		expect(() =>
			reportFilesystemPermissionObservation(
				{ [COMMAND_PROCESS_OBSERVATION_SINK_METADATA_KEY]: {} },
				{
					errno: "EPERM",
					attribution: "unknown",
					evidence: "output_inferred",
				},
			),
		).not.toThrow();
	});
});
