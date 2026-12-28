// ACT-CLINEMM-MPS-04-C3 (I1) — PRODUCTION-SEAM executable witness.
//
// The seam exercised here is the REAL composed route:
//
//   createUserInstructionConfigService(...) x N
//     -> combineUserInstructionConfigServices([...])   (the composed service)
//     -> composed.createExtension({ registerSkillsTool: true, ... })
//     -> extension.setup(api) -> api.registerTool(...)
//     -> createSkillsTool(...).execute({ skill }, context)
//
// NOT a direct call to the skills executor. The observation sink is attached
// where the host supplies it (createExtension), so the witness proves that the
// ordinary-skill route actually delivers an observed attempt, an admitted
// canonical version and a material load with a full attributable digest.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { AgentTool } from "@cline/shared";
import {
	sha256HexUtf8,
	SkillExposureAccumulator,
} from "../skill-exposure-telemetry";
import { createUserInstructionConfigWatcher } from "../user-instruction-config-loader";
import {
	getConfiguredSkillsFromWatcher,
	type SkillInvocationObserver,
} from "../user-instruction-plugin";
import {
	combineUserInstructionConfigServices,
	createUserInstructionConfigService,
} from "../user-instruction-service";

const ROOTS: string[] = [];
function makeRoot(label: string): string {
	const dir = mkdtempSync(join(tmpdir(), `mps04c3-${label}-`));
	ROOTS.push(dir);
	return dir;
}
afterEach(() => {
	for (const dir of ROOTS.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
});

function render(
	name: string,
	marker: string,
	invocationLine?: string,
	disabled = false,
): string {
	return [
		"---",
		`name: ${name}`,
		`description: "MPS04C3 fixture ${name}"`,
		...(invocationLine ? [invocationLine] : []),
		...(disabled ? ["disabled: true"] : []),
		"---",
		"",
		marker,
		"",
	].join("\n");
}

function writeSkill(skillsDir: string, dirName: string, body: string): void {
	const dir = join(skillsDir, dirName);
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, "SKILL.md"), body, "utf8");
}

const SESSION_ID = "mps04c3-scope";
const CALL_ID = "call-0001";

function toolContext(toolCallId = CALL_ID) {
	return {
		sessionId: SESSION_ID,
		agentId: "mps04c3-agent",
		conversationId: "mps04c3-conv",
		iteration: 1,
		toolCallId,
	};
}

function observerFor(
	acc: SkillExposureAccumulator,
	collected?: { materialDigest?: string; loadId?: string },
): SkillInvocationObserver {
	return {
		observedAttempt: (input) =>
			acc.recordAttempt({
				scopeId: SESSION_ID,
				attemptId: input.attemptId,
				origin: input.origin,
				route: input.route,
				outcome: input.outcome,
				version: input.version,
			}),
		observedLoad: (input) => {
			// ACT-CLINEMM-MPS-04-C3 (I2): the delivered-material digest lineage.
			if (collected) {
				collected.materialDigest = input.materialDigest;
				collected.loadId = input.loadId;
			}
			acc.recordLoad({
				scopeId: SESSION_ID,
				loadId: input.loadId,
				version: input.version,
			});
		},
	};
}

async function buildComposed(options: {
	readonly nativeDir: string;
	readonly pluginDir: string;
	readonly observer?: SkillInvocationObserver;
}) {
	const serviceOptions = (directories: string[]) => ({
		skills: { directories },
		rules: { directories: [] },
		workflows: { directories: [] },
		debounceMs: 20,
	});
	const native = createUserInstructionConfigService(
		serviceOptions([options.nativeDir]),
	);
	const plugin = createUserInstructionConfigService(
		serviceOptions([options.pluginDir]),
	);
	await native.start();
	await plugin.start();
	// A genuine COMPOSITION (two services), not a single-service pass-through.
	const composed = combineUserInstructionConfigServices([native, plugin]);
	const extension = composed.createExtension({
		includeRules: false,
		includeSkills: true,
		includeWorkflows: false,
		registerSkillsTool: true,
		skillInvocationObserver: options.observer,
	});
	const tools: AgentTool[] = [];
	await extension.setup?.(
		{
			registerRule: () => {},
			registerTool: (tool: AgentTool) => {
				tools.push(tool);
			},
			registerCommand: () => {},
		} as never,
		{} as never,
	);
	const skillsTool = tools.find((tool) => tool.name === "skills");
	if (!skillsTool) {
		throw new Error("composed extension did not register the skills tool");
	}
	return {
		native,
		plugin,
		composed,
		skillsTool,
		dispose: () => {
			native.stop();
			plugin.stop();
		},
	};
}

/** The expectable digest, read through the SAME production parser. */
async function expectedInstructionsDigest(
	skillsDir: string,
	skillId: string,
): Promise<string> {
	const watcher = createUserInstructionConfigWatcher({
		skills: { directories: [skillsDir] },
		rules: { directories: [] },
		workflows: { directories: [] },
		debounceMs: 20,
	});
	await watcher.start();
	try {
		const entry = getConfiguredSkillsFromWatcher(watcher).find(
			(candidate) => candidate.id === skillId,
		);
		if (!entry) throw new Error(`fixture skill ${skillId} not discovered`);
		return sha256HexUtf8(entry.skill.instructions ?? "");
	} finally {
		watcher.stop();
	}
}

function makeFixture(label: string) {
	const root = makeRoot(label);
	const nativeDir = join(root, "native-skills");
	const pluginDir = join(root, "plugin-skills");
	mkdirSync(nativeDir, { recursive: true });
	mkdirSync(pluginDir, { recursive: true });
	writeSkill(nativeDir, "alpha", render("alpha", "MPS04C3_BODY_ALPHA"));
	writeSkill(
		nativeDir,
		"user-only",
		render("user-only", "MPS04C3_BODY_UO", "disable-model-invocation: true"),
	);
	writeSkill(
		nativeDir,
		"disabled-one",
		render("disabled-one", "MPS04C3_BODY_DIS", undefined, true),
	);
	writeSkill(pluginDir, "beta", render("beta", "MPS04C3_BODY_BETA"));
	return { nativeDir, pluginDir };
}

describe("MPS-04-C3 I1 — composed service + real skills-tool dispatcher", () => {
	it("I1.1 one ordinary invocation yields one attempt, an admitted version and a loaded material with the full digest", async () => {
		const { nativeDir, pluginDir } = makeFixture("i1-ok");
		const acc = new SkillExposureAccumulator(SESSION_ID);
		const collected: { materialDigest?: string; loadId?: string } = {};
		const harness = await buildComposed({
			nativeDir,
			pluginDir,
			observer: observerFor(acc, collected),
		});
		try {
			const out = await harness.skillsTool.execute(
				{ skill: "alpha" },
				toolContext() as never,
			);
			expect(out).toContain("MPS04C3_BODY_ALPHA");
			// ACT-CLINEMM-MPS-04-C3 (I2): the lineage a submission-time digest
			// is matched against is the digest of the EXACT DELIVERED material
			// (the string the dispatcher returned), under the occurrence key.
			expect(collected.materialDigest).toBe(sha256HexUtf8(String(out)));
			expect(collected.loadId).toBe(`${SESSION_ID}\u0000${CALL_ID}`);

			const snapshot = acc.project();
			expect(snapshot.totals.attempts).toBe(1);
			expect(snapshot.totals.selected).toBe(1);
			expect(snapshot.totals.loaded).toBe(1);
			expect(snapshot.totals.distinctLoadedVersions).toBe(1);
			expect(snapshot.versions).toHaveLength(1);
			const row = snapshot.versions[0];
			expect(row.id).toBe("alpha");
			expect(row.source).toBe("native");
			expect(row.digest).toMatch(/^[0-9a-f]{64}$/);
			expect(row.digest).toBe(
				await expectedInstructionsDigest(nativeDir, "alpha"),
			);
			// A load is NOT an exposure.
			expect(snapshot.totals.distinctExposedVersions).toBe(0);
		} finally {
			harness.dispose();
		}
	});

	it("I1.2 denial and disabled are observed as typed outcomes and admit NO version", async () => {
		const { nativeDir, pluginDir } = makeFixture("i1-refuse");
		const acc = new SkillExposureAccumulator(SESSION_ID);
		const harness = await buildComposed({
			nativeDir,
			pluginDir,
			observer: observerFor(acc),
		});
		try {
			const denied = await harness.skillsTool.execute(
				{ skill: "user-only" },
				toolContext("call-denied") as never,
			);
			expect(denied).toContain("explicit user invocation");
			const disabled = await harness.skillsTool.execute(
				{ skill: "disabled-one" },
				toolContext("call-disabled") as never,
			);
			expect(disabled).toContain("configured but disabled");
			const missing = await harness.skillsTool.execute(
				{ skill: "nope-not-here" },
				toolContext("call-missing") as never,
			);
			expect(missing).toContain("not found");

			const snapshot = acc.project();
			expect(snapshot.totals.selected).toBe(0);
			expect(snapshot.totals.loaded).toBe(0);
			expect(snapshot.versions).toHaveLength(0);
			expect(snapshot.attemptsByOutcome["denied-user-only"]).toBe(1);
			expect(snapshot.attemptsByOutcome["disabled"]).toBe(1);
			expect(snapshot.attemptsByOutcome["not-found"]).toBe(1);
		} finally {
			harness.dispose();
		}
	});

	it("I1.3 a repeated notification for the SAME tool call is idempotent (occurrence identity, not arrival order)", async () => {
		const { nativeDir, pluginDir } = makeFixture("i1-dedupe");
		const acc = new SkillExposureAccumulator(SESSION_ID);
		const harness = await buildComposed({
			nativeDir,
			pluginDir,
			observer: observerFor(acc),
		});
		try {
			const context = toolContext("call-repeat");
			const first = await harness.skillsTool.execute(
				{ skill: "alpha" },
				context as never,
			);
			const second = await harness.skillsTool.execute(
				{ skill: "alpha" },
				context as never,
			);
			expect(second).toBe(first);
			const snapshot = acc.project();
			expect(snapshot.totals.attempts).toBe(1);
			expect(snapshot.totals.selected).toBe(1);
			expect(snapshot.totals.loaded).toBe(1);
		} finally {
			harness.dispose();
		}
	});
});

