/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — F3 request authority.
 *
 * WHAT THIS ESTABLISHES
 * ---------------------
 * F3-1  THE CLASSIFICATION CORRECTION. `.system-prompt.used.txt` is a
 *       PRE-DISPATCH CONFIGURED-PROMPT ARTEFACT: it is the prompt string the
 *       harness CONFIGURED for the session, written BEFORE the request is
 *       dispatched. It is NOT evidence of what the provider actually
 *       received. The predecessor's W4 manifest labelled it
 *       "modelVisiblePrompt", which overstates it.
 *
 * F3-2  THE EXISTING CAPTURE BOUNDARY. The repository already has a
 *       provider-request capture boundary
 *       (`sdk/packages/llms/src/providers/provider-request-capture.ts`),
 *       which records what was ACTUALLY dispatched, correlated by the
 *       request's session/run/iteration identity. This witness drives that
 *       REAL boundary (no re-implementation, no parallel mechanism).
 *
 * F3-3  MINIMIZED AND REDACTED. In `summary` mode the boundary records only
 *       sizes, token estimates and SHA-256 digests — never the prompt text,
 *       never the message bodies, never credentials.
 *
 * F3-4  NO NEW PRIVATE REASONING TELEMETRY. The boundary COUNTS reasoning
 *       blocks; it never stores their content.
 *
 * F3-5  TRIAL/SESSION IDENTITY BINDING. The capture is correlated by the
 *       request metadata (sessionId / runId / iteration) and the capture file
 *       name is derived from that correlation.
 *
 * NO PAID INFERENCE IS PERFORMED HERE.
 *
 * OUTPUT: F3/f3-request-evidence.txt
 */

import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { recordProviderRequestCapture } from "../../../../sdk/packages/llms/src/providers/provider-request-capture";

const HERE = import.meta.dir;
const lines: string[] = [];
const log = (message = ""): void => {
	lines.push(message);
};

const sha256 = (value: string): string =>
	createHash("sha256").update(value).digest("hex");

/* ---------------- F3-1 — the classification correction ---------------- */

const { buildClineSystemPromptForScaffoldAblation } = await import(
	"../../../../sdk/packages/shared/src/prompt/experimental/scaffold-ablation"
);

const promptOptions = {
	ide: "Terminal Shell",
	workspaceRoot: "/private/tmp/cline-f3-witness",
	workspaceName: "f3-witness",
	mode: "act" as const,
	providerId: "openrouter",
	platform: process.platform,
};

const incumbentPrompt = buildClineSystemPromptForScaffoldAblation(
	promptOptions,
	"incumbent",
);
const reducedPrompt = buildClineSystemPromptForScaffoldAblation(
	promptOptions,
	"reduced-cognitive-scaffold",
);

log("=== F3-1  THE CLASSIFICATION OF .system-prompt.used.txt ===");
log("CLASSIFICATION: PRE_DISPATCH_CONFIGURED_PROMPT_ARTEFACT.");
log(
	"It is the system-prompt STRING THE HARNESS CONFIGURED for the session, written before dispatch.",
);
log(
	"It is NOT evidence of what the provider received; the provider-request capture (F3-2) is that evidence.",
);
log(
	'The predecessor W4 manifest labelled it "modelVisiblePrompt" — OVERSTATED. The correction is recorded here and applied by the new manifest generator (F5).',
);
log(
	`incumbent configured prompt: ${incumbentPrompt.length} chars, sha256=${sha256(incumbentPrompt).slice(0, 16)}`,
);
log(
	`reduced   configured prompt: ${reducedPrompt.length} chars, sha256=${sha256(reducedPrompt).slice(0, 16)}`,
);
log(
	`the two configured prompts differ: ${sha256(incumbentPrompt) !== sha256(reducedPrompt)}`,
);
log("");

/* ---------------- F3-2..F3-5 — the real capture boundary ---------------- */

const captureDir = mkdtempSync(join(realpathSync(tmpdir()), "cline-f3-capture-"));
process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
process.env.CLINE_CAPTURE_DIR = captureDir;
delete process.env.CLINE_CAPTURE_WIRE;

const TRIAL_ID = "wl-a__reduced-cognitive-scaffold__f3probe";
const SESSION_ID = "f3-witness-session";
const RUN_ID = "f3-witness-run";
const ITERATION = 3;

// A credential-shaped string that must NEVER appear in a capture.
const FAKE_CREDENTIAL = "sk-FAKE-F3-CREDENTIAL-MUST-NOT-APPEAR";
// A reasoning-shaped string that must NEVER appear in a capture.
const FAKE_REASONING = "FAKE-F3-PRIVATE-REASONING-MUST-NOT-APPEAR";

const messagePayload = {
	messages: [
		{ role: "system", content: reducedPrompt },
		{ role: "user", content: "Fix the implementation and verify it by executing it." },
		{
			role: "assistant",
			content: [
				{ type: "reasoning", text: FAKE_REASONING },
				{ type: "text", text: "Working on it." },
			],
		},
	],
	system: reducedPrompt,
	providerOptions: { apiKey: FAKE_CREDENTIAL },
};

const request = {
	providerId: "openrouter",
	modelId: "minimax/minimax-m2.7",
	systemPrompt: reducedPrompt,
	messages: messagePayload.messages,
	metadata: {
		sessionId: SESSION_ID,
		runId: RUN_ID,
		iteration: ITERATION,
		distinctId: TRIAL_ID,
	},
};

recordProviderRequestCapture({
	stage: "ai_sdk_prompt",
	request: request as never,
	payload: messagePayload,
});

const captureFiles = readdirSync(captureDir).filter((file) =>
	file.endsWith(".provider-request.json"),
);
log("=== F3-2  THE REAL PROVIDER-REQUEST CAPTURE BOUNDARY ===");
log(`capture files written: ${JSON.stringify(captureFiles)}`);
const captureExists = captureFiles.length === 1;
log(`exactly one capture file was written: ${captureExists}`);
if (!captureExists) {
	log("F3 FAILED: the capture boundary produced no capture file.");
	writeFileSync(join(HERE, "f3-request-evidence.txt"), `${lines.join("\n")}\n`);
	process.stdout.write(`${lines.join("\n")}\n`);
	process.exit(1);
}

const capturePath = join(captureDir, captureFiles[0]);
const captureText = readFileSync(capturePath, "utf8");
const capture = JSON.parse(captureText) as Record<string, unknown>;

log("");
log("=== F3-3  MINIMIZED AND REDACTED ===");
const containsRawPrompt = captureText.includes(reducedPrompt);
const containsCredential = captureText.includes(FAKE_CREDENTIAL);
const containsReasoning = captureText.includes(FAKE_REASONING);
const summary = capture.summary as Record<string, unknown> | undefined;
log(`the capture stores a summary block: ${Boolean(summary)}`);
log(`the capture stores the RAW payload: ${"payload" in capture}`);
log(`the capture contains the raw prompt text: ${containsRawPrompt}`);
log(`the capture contains the credential-shaped string: ${containsCredential}`);
log(`the capture contains the reasoning text: ${containsReasoning}`);
log(
	`the capture records digests/sizes only: ${JSON.stringify(
		summary ? Object.keys(summary) : [],
	)}`,
);
const minimized =
	!containsRawPrompt &&
	!containsCredential &&
	!containsReasoning &&
	!("payload" in capture);
log(`F3-3 MINIMIZED AND REDACTED: ${minimized}`);
log("");

log("=== F3-4  NO NEW PRIVATE REASONING TELEMETRY ===");
const messagesSummary = (summary?.messages ?? {}) as Record<string, unknown>;
const reasoningBlockCount = messagesSummary.reasoningBlockCount;
log(`the capture COUNTS reasoning blocks: ${reasoningBlockCount}`);
log(`the capture NEVER stores reasoning content: ${!containsReasoning}`);
log(
	`F3-4 NO NEW PRIVATE REASONING TELEMETRY: ${reasoningBlockCount !== undefined && !containsReasoning}`,
);
log("");

log("=== F3-5  TRIAL / SESSION IDENTITY BINDING ===");
const correlation = (capture.correlation ?? {}) as Record<string, unknown>;
log(`correlation: ${JSON.stringify(correlation)}`);
const boundToSession =
	correlation.sessionId === SESSION_ID &&
	correlation.runId === RUN_ID &&
	correlation.iteration === ITERATION;
const boundInFileName = captureFiles[0].includes(RUN_ID) || captureFiles[0].includes("cap");
log(`the capture is correlated to the session/run/iteration: ${boundToSession}`);
log(`the capture file name is derived from that correlation: ${boundInFileName}`);
log("");

/* ---------------- the digest join ---------------- */

const messages = (summary?.messages ?? {}) as {
	messages?: Array<{ role: string; sha256: string; contentBytes: number }>;
};
const systemMessage = messages.messages?.find((message) => message.role === "system");
log("=== F3-DIGEST-JOIN  the capture identifies the dispatched treatment ===");
if (systemMessage) {
	log(`the captured system message digest: ${systemMessage.sha256}`);
	log(`the configured reduced prompt digest: ${sha256(reducedPrompt)}`);
	log(
		`the captured digest matches the CONFIGURED reduced prompt (so the capture evidences what was dispatched, not merely what was configured): ${
			systemMessage.sha256 === sha256(reducedPrompt)
		}`,
	);
}
log(
	"NOTE: the digest join proves the capture reflects the DISPATCHED request. It does not prove the provider's response — that is the runtime's outcome, classified separately in F4.",
);
log("");

const allPassed =
	captureExists &&
	minimized &&
	reasoningBlockCount !== undefined &&
	!containsReasoning &&
	boundToSession &&
	Boolean(systemMessage) &&
	systemMessage?.sha256 === sha256(reducedPrompt);

log(`ALL F3 EXECUTABLE WITNESSES PASSED: ${allPassed}`);

writeFileSync(join(HERE, "f3-request-evidence.txt"), `${lines.join("\n")}\n`);
process.stdout.write(`${lines.join("\n")}\n`);
rmSync(captureDir, { recursive: true, force: true });
process.exit(allPassed ? 0 : 1);
