/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01 — the bounded model-backed ablation
 * pilot harness.
 *
 * WHAT IT DOES
 * ------------
 * For one (workload, treatment, repetition) it:
 *
 *   1. copies the workload fixture into a FRESH temporary directory,
 *   2. assembles the system prompt for the requested TREATMENT through the
 *      experiment-scoped builder (`buildClineSystemPromptForScaffoldAblation`),
 *   3. runs the REAL ClineMM local runtime (`ClineCore`, backendMode "local")
 *      against the already-authorized OpenRouter route with the operator's
 *      stored credential (read at runtime, NEVER written to any output),
 *   4. measures elapsed time, tool invocations and provider-reported usage,
 *   5. runs the INDEPENDENT grader for the workload against the trial
 *      directory, and
 *   6. writes ONE trial record (JSON) plus the exact model-visible prompt.
 *
 * WHAT IT IS NOT
 * --------------
 * It is NOT a benchmark platform and it does NOT change any production
 * default. The two arms differ ONLY in the system prompt string. The grader
 * is a separate process that never sees the model's prose: it reads the
 * trial directory.
 *
 * USAGE
 * -----
 *   bun scripts/scaffold-ablation-pilot.ts \
 *     --workload wl-a --treatment incumbent --rep 1 --out <dir>
 */

import { spawnSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { ClineCore } from "@cline/core";
import {
	buildClineSystemPromptForScaffoldAblation,
	type ScaffoldAblationTreatment,
} from "@cline/shared";

const WORKLOADS = ["wl-a", "wl-b"] as const;
type WorkloadId = (typeof WORKLOADS)[number];

const TREATMENTS = ["incumbent", "reduced-cognitive-scaffold"] as const;

const PROVIDER_ID = "openrouter";
const MODEL_ID = "minimax/minimax-m2.7";
const MAX_ITERATIONS = 14;
const TRIAL_TIMEOUT_MS = 20 * 60 * 1000;

function parseArgs(argv: string[]): {
	workload: WorkloadId;
	treatment: ScaffoldAblationTreatment;
	rep: number;
	out: string;
} {
	const get = (flag: string): string | undefined => {
		const index = argv.indexOf(flag);
		return index === -1 ? undefined : argv[index + 1];
	};
	const workload = get("--workload");
	const treatment = get("--treatment");
	const rep = get("--rep");
	const out = get("--out");
	if (!workload || !treatment || !rep || !out) {
		throw new Error("--workload, --treatment, --rep and --out are all required");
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
			`no stored ${PROVIDER_ID} credential at ${path}; the pilot requires an already-authorized route`,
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

	// Each trial starts from a FRESH copy of the fixture in a FRESH
	// directory, so no worktree mutation, generated artefact or conversation
	// state can leak between trials.
	const trialDir = join(
		args.out,
		`${args.workload}__${args.treatment}__rep${args.rep}`,
	);
	rmSync(trialDir, { recursive: true, force: true });
	mkdirSync(trialDir, { recursive: true });
	cpSync(fixtureDir, trialDir, { recursive: true });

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
	writeFileSync(join(trialDir, ".system-prompt.used.txt"), systemPrompt);

	const task = readFileSync(join(trialDir, "TASK.md"), "utf8");

	const toolCalls: string[] = [];
	const started = Date.now();
	let status = "HARNESS_FAILURE";
	let errorMessage: string | undefined;
	let usage: unknown;
	let finishReason: string | undefined;
	let iterations: number | undefined;

	const core = await ClineCore.create({
		clientName: "scaffold-ablation-pilot",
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
		const unsubscribe = core.subscribe((event) => {
			if (event.type !== "agent_event") return;
			const payload = event.payload.event as {
				type?: string;
				toolName?: string;
			};
			if (payload.type === "tool" && payload.toolName) {
				toolCalls.push(payload.toolName);
			}
		});
		const result = await core.send({
			sessionId: startedSession.sessionId,
			prompt: task,
			timeoutMs: TRIAL_TIMEOUT_MS,
		});
		unsubscribe();
		usage = await core.getAccumulatedUsage(startedSession.sessionId);
		// The production result contract is `AgentResult`: it carries
		// `finishReason`, `toolCalls` and `iterations` — NOT a `status`.
		finishReason = result?.finishReason;
		iterations = result?.iterations;
		if (result?.toolCalls) {
			for (const call of result.toolCalls) {
				toolCalls.push(call.name ?? call.toolName ?? "unknown");
			}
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
	}
	const elapsedMs = Date.now() - started;

	// The INDEPENDENT grader: a separate process that reads only the trial
	// directory. It never sees the model's prose.
	const grader = spawnSync(
		"bun",
		[join(evidenceRoot, "grader.ts"), "--workload", args.workload, "--dir", trialDir],
		{ encoding: "utf8" },
	);
	let graderResult: unknown;
	try {
		graderResult = JSON.parse(grader.stdout || "{}");
	} catch {
		graderResult = { error: grader.stderr || "grader produced no JSON" };
	}

	writeFileSync(
		join(trialDir, "trial-record.json"),
		JSON.stringify(
			{
				workload: args.workload,
				treatment: args.treatment,
				repetition: args.rep,
				providerId: PROVIDER_ID,
				modelId: MODEL_ID,
				maxIterations: MAX_ITERATIONS,
				elapsedMs,
				toolCalls,
				toolCallCount: toolCalls.length,
				finishReason,
				iterations,
				status,
				errorMessage,
				usage,
				graderResult,
				graderExitCode: grader.status,
				graderStderr: grader.stderr,
			},
			null,
			2,
		),
	);
	process.stdout.write(
		`${JSON.stringify({ status, elapsedMs, toolCallCount: toolCalls.length })}\n`,
	);
}

await main();
