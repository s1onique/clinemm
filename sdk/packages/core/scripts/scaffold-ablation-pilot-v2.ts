/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — the CORRECTED
 * bounded ablation harness (v2).
 *
 * WHY A NEW HARNESS RATHER THAN AN EDIT OF THE PREDECESSOR'S
 * -------------------------------------------------------------
 * The predecessor's harness (`scaffold-ablation-pilot.ts`) is referenced by
 * the predecessor's manifest with its SHA-256. Editing it in place would
 * invalidate that historical identity. This v2 harness is a SEPARATE file;
 * the predecessor's file is left untouched, so the historical manifest stays
 * verifiable against the source that produced it.
 *
 * WHAT v2 ADDS OVER THE PREDECESSOR'S HARNESS
 * ---------------------------------------------
 * 1. PROVENANCE BOUND AT EXECUTION TIME (F5). The trial record carries the
 *    trial identity, the runtime, the fixture, the treatment, the grader, the
 *    model configuration and the session identity, all captured while the
 *    trial runs, plus the FINAL artefact hashes computed after the agent has
 *    finished. A manifest generator consumes those recorded identities; it
 *    never re-hashes the current source to describe a historical trial.
 *
 * 2. THE GRADER IS THE ISOLATED GRADER (F2). The submitted module is
 *    evaluated in a separate process under an isolation boundary, so
 *    agent-authored code cannot reach the grader's authority.
 *
 * 3. RUNTIME OUTCOME AND ARTEFACT ACCEPTANCE ARE SEPARATE (F4). The terminal
 *    label comes from the shared classifier, so an aborted execution can
 *    never become VERIFIED_SUCCESS.
 *
 * 4. THE TREATMENT IS EVIDENCED AT THE DISPATCH BOUNDARY (F3). The
 *    repository's existing provider-request capture boundary is enabled in
 *    `summary` mode, into a per-trial capture directory, correlated by the
 *    trial's capture id. `.system-prompt.used.txt` is classified as a
 *    PRE-DISPATCH CONFIGURED-PROMPT ARTEFACT, not as the delivered request.
 *
 * 5. A TRIAL DIRECTORY IS NEVER OVERWRITTEN. The harness refuses to run
 *    against an existing trial directory.
 *
 * 6. TOOL EXECUTIONS ARE COUNTED FROM ONE AUTHORITATIVE SOURCE (F4).
 *
 * USAGE
 * -----
 *   bun scripts/scaffold-ablation-pilot-v2.ts \
 *     --workload wl-a --treatment incumbent --rep 1 \
 *     --out <dir> --grader <path/to/grader-isolated.ts>
 */

import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { ClineCore } from "@cline/core";
import {
	buildClineSystemPromptForScaffoldAblation,
	type ScaffoldAblationTreatment,
} from "@cline/shared";
import {
	classifyTrialOutcome,
	countToolExecutions,
	normalizeUsage,
} from "./scaffold-ablation-outcome";
import {
	PROVENANCE_VERSION,
	sha256File,
	sha256Tree,
	treeDigests,
	type TrialProvenance,
} from "./scaffold-ablation-provenance";

const WORKLOADS = ["wl-a", "wl-b"] as const;
type WorkloadId = (typeof WORKLOADS)[number];

const TREATMENTS = ["incumbent", "reduced-cognitive-scaffold"] as const;

const PROVIDER_ID = "openrouter";
const MODEL_ID = "minimax/minimax-m2.7";
const MAX_ITERATIONS = 14;
const TRIAL_TIMEOUT_MS = 20 * 60 * 1000;

interface Args {
	workload: WorkloadId;
	treatment: ScaffoldAblationTreatment;
	rep: number;
	out: string;
	grader: string;
}

function parseArgs(argv: string[]): Args {
	const get = (flag: string): string | undefined => {
		const index = argv.indexOf(flag);
		return index === -1 ? undefined : argv[index + 1];
	};
	const workload = get("--workload");
	const treatment = get("--treatment");
	const rep = get("--rep");
	const out = get("--out");
	const grader = get("--grader");
	if (!workload || !treatment || !rep || !out || !grader) {
		throw new Error(
			"--workload, --treatment, --rep, --out and --grader are all required",
		);
	}
	if (!(WORKLOADS as readonly string[]).includes(workload)) {
		throw new Error(`unknown workload: ${workload}`);
	}
	if (!(TREATMENTS as readonly string[]).includes(treatment)) {
		throw new Error(`unknown treatment: ${treatment}`);
	}
	return {
		workload: workload as WorkloadId,
		treatment: treatment as ScaffoldAblationTreatment,
		rep: Number.parseInt(rep, 10),
		out: resolve(out),
		grader: resolve(grader),
	};
}

/** The operator's already-authorized OpenRouter credential. Never persisted. */
function readOpenRouterKey(): string {
	const path = join(homedir(), ".cline", "data", "settings", "providers.json");
	const parsed = JSON.parse(readFileSync(path, "utf8")) as {
		providers?: Record<string, { settings?: { apiKey?: string } }>;
	};
	const key = parsed.providers?.[PROVIDER_ID]?.settings?.apiKey?.trim();
	if (!key) {
		throw new Error(
			`no stored ${PROVIDER_ID} credential at ${path}; the trial requires an already-authorized route`,
		);
	}
	return key;
}
async function main(): Promise<void> {
	const args = parseArgs(process.argv.slice(2));
	const repoRoot = resolve(import.meta.dir, "..", "..", "..", "..");
	const evidenceRoot = join(
		repoRoot,
		".factory",
		"evidence",
		"ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01",
		"W4",
	);
	const fixtureDir = join(evidenceRoot, "fixtures", args.workload);
	if (!existsSync(fixtureDir)) {
		throw new Error(`missing fixture: ${fixtureDir}`);
	}

	const trialId = `${args.workload}__${args.treatment}__rep${args.rep}`;
	const trialDir = join(args.out, trialId);

	// A trial directory is NEVER overwritten. Re-running into an existing
	// directory would destroy the previous trial's artefacts.
	if (existsSync(trialDir)) {
		throw new Error(
			`refusing to overwrite an existing trial directory: ${trialDir}. Use a fresh --out directory.`,
		);
	}
	mkdirSync(trialDir, { recursive: true });
	const { cpSync } = await import("node:fs");
	cpSync(fixtureDir, trialDir, { recursive: true });

	// The CONFIGURED prompt, assembled by the production assembly code.
	const systemPrompt = buildClineSystemPromptForScaffoldAblation(
		{
			ide: "Terminal Shell",
			workspaceRoot: trialDir,
			workspaceName: args.workload,
			mode: "act",
			providerId: PROVIDER_ID,
			platform: process.platform,
		},
		args.treatment,
	);
	// PRE-DISPATCH CONFIGURED-PROMPT ARTEFACT (F3): this is what the harness
	// CONFIGURED, not evidence of what the provider received.
	writeFileSync(join(trialDir, ".system-prompt.used.txt"), systemPrompt);

	const task = readFileSync(join(trialDir, "TASK.md"), "utf8");

	// The provider-request capture boundary is enabled into a PER-TRIAL
	// capture directory, correlated by the trial's capture id (F3).
	const captureDir = join(trialDir, ".provider-request-captures");
	mkdirSync(captureDir, { recursive: true });
	const previousCaptureEnv = {
		mode: process.env.CLINE_CAPTURE_PROVIDER_REQUEST,
		dir: process.env.CLINE_CAPTURE_DIR,
	};
	process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
	process.env.CLINE_CAPTURE_DIR = captureDir;

	const publishedToolEvents: string[] = [];
	const started = Date.now();
	let status = "HARNESS_FAILURE";
	let errorMessage: string | undefined;
	let usage: unknown;
	let finishReason: string | undefined;
	let iterations: number | undefined;
	let terminalToolCalls: string[] | undefined;
	let sessionId: string | undefined;

	const core = await ClineCore.create({
		clientName: "scaffold-ablation-pilot-v2",
		backendMode: "local",
	});
	try {
		const startedSession = await core.start({
			source: "cli",
			interactive: true,
			config: {
				providerId: PROVIDER_ID,
				modelId: MODEL_ID,
				apiKey: readOpenRouterKey(),
				cwd: trialDir,
				workspaceRoot: trialDir,
				mode: "act",
				systemPrompt,
				maxIterations: MAX_ITERATIONS,
				enableTools: true,
				enableSpawnAgent: false,
				enableAgentTeams: false,
				disableMcpSettingsTools: true,
			},
			toolPolicies: { "*": { autoApprove: true } },
		});
		sessionId = startedSession.sessionId;
		const unsubscribe = core.subscribe((event) => {
			if (event.type !== "agent_event") return;
			const payload = event.payload.event as { type?: string; toolName?: string };
			if (payload.type === "tool" && payload.toolName) {
				publishedToolEvents.push(payload.toolName);
			}
		});
		const result = await core.send({
			sessionId: startedSession.sessionId,
			prompt: task,
			timeoutMs: TRIAL_TIMEOUT_MS,
		});
		unsubscribe();
		usage = await core.getAccumulatedUsage(startedSession.sessionId);
		finishReason = result?.finishReason;
		iterations = result?.iterations;
		if (Array.isArray(result?.toolCalls)) {
			terminalToolCalls = result.toolCalls.map(
				(call) => call.name ?? call.toolName ?? "unknown",
			);
		}
		status =
			result === undefined
				? "HARNESS_FAILURE"
				: result.finishReason === "completed"
					? "COMPLETED"
					: result.finishReason === "max_iterations"
						? "RESOURCE_LIMIT_EXCEEDED"
						: result.finishReason === "aborted"
							? "ABORTED"
							: result.finishReason === "mistake_limit"
								? "FAILED"
								: "FAILED";
	} catch (error) {
		errorMessage = error instanceof Error ? error.message : String(error);
	} finally {
		await core.dispose().catch(() => undefined);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = previousCaptureEnv.mode;
		if (previousCaptureEnv.dir === undefined) {
			delete process.env.CLINE_CAPTURE_DIR;
		} else {
			process.env.CLINE_CAPTURE_DIR = previousCaptureEnv.dir;
		}
	}
	const elapsedMs = Date.now() - started;

	// The ISOLATED grader (F2): a separate process under an isolation
	// boundary. It reads only the trial directory.
	//
	// The grader is launched with THIS process's own runtime binary, not a
	// literal "bun": the literal name is not on PATH in every environment, and
	// a grader that cannot launch is an instrument failure, not a verdict.
	const grader = spawnSync(
		process.execPath,
		[args.grader, "--workload", args.workload, "--dir", trialDir],
		{ encoding: "utf8" },
	);
	let graderResult: unknown;
	try {
		graderResult = JSON.parse(grader.stdout || "{}");
	} catch {
		graderResult = { error: grader.stderr || "grader produced no JSON" };
	}

	// F4: runtime outcome and artefact acceptance are SEPARATE facts.
	const outcome = classifyTrialOutcome({
		finishReason,
		status,
		errorMessage,
		graderResult,
		graderExitCode: grader.status ?? undefined,
		graderStderr: grader.stderr ?? undefined,
	});

	// F4: tool EXECUTIONS are counted from ONE authoritative source.
	const toolExecutions = countToolExecutions({
		terminalToolCalls,
		publishedToolEvents,
	});

	// F5: the PROVENANCE is bound at EXECUTION TIME, and the FINAL artefact
	// hashes are computed AFTER the agent has finished.
	const provenance: TrialProvenance = {
		provenanceVersion: PROVENANCE_VERSION,
		trialId,
		workload: args.workload,
		treatment: args.treatment,
		repetition: args.rep,
		runtime: {
			name: "@cline/core local runtime",
			version: undefined,
			clientName: "scaffold-ablation-pilot-v2",
		},
		fixture: {
			path: fixtureDir,
			treeSha256: sha256Tree(fixtureDir),
			files: treeDigests(fixtureDir),
		},
		treatmentIdentity: {
			label: args.treatment,
			configuredPromptSha256:
				sha256File(join(trialDir, ".system-prompt.used.txt")) ?? "",
			configuredPromptBytes: Buffer.byteLength(systemPrompt, "utf8"),
		},
		grader: {
			path: args.grader,
			sha256: sha256File(args.grader),
		},
		harness: {
			path: "sdk/packages/core/scripts/scaffold-ablation-pilot-v2.ts",
			sha256: sha256File(
				join(
					repoRoot,
					"sdk",
					"packages",
					"core",
					"scripts",
					"scaffold-ablation-pilot-v2.ts",
				),
			),
		},
		modelConfiguration: {
			providerId: PROVIDER_ID,
			modelId: MODEL_ID,
			maxIterations: MAX_ITERATIONS,
			timeoutMs: TRIAL_TIMEOUT_MS,
		},
		sessionIdentity: { sessionId },
		finalArtifacts: {
			treeSha256: sha256Tree(trialDir),
			files: treeDigests(trialDir),
		},
	};

	writeFileSync(
		join(trialDir, "trial-record.json"),
		JSON.stringify(
			{
				trialId,
				workload: args.workload,
				treatment: args.treatment,
				repetition: args.rep,
				providerId: PROVIDER_ID,
				modelId: MODEL_ID,
				maxIterations: MAX_ITERATIONS,
				elapsedMs,
				finishReason,
				iterations,
				status,
				errorMessage,
				usage: normalizeUsage(usage),
				toolExecutions,
				publishedToolEvents,
				runtimeOutcome: outcome.runtimeOutcome,
				artifactAcceptance: outcome.artifactAcceptance,
				terminalResult: outcome.terminalResult,
				outcomeNotes: outcome.notes,
				graderResult,
				graderExitCode: grader.status,
				graderStderr: grader.stderr,
				provenance,
			},
			null,
			2,
		),
	);
	process.stdout.write(
		`${JSON.stringify({
			trialId,
			runtimeOutcome: outcome.runtimeOutcome,
			artifactAcceptance: outcome.artifactAcceptance,
			terminalResult: outcome.terminalResult,
			elapsedMs,
			toolExecutionCount: toolExecutions.executionCount,
		})}\n`,
	);
}

await main();

