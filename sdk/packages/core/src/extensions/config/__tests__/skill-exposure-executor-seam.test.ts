// ACT-CLINEMM-MPS-04-DETERMINISTIC-SKILL-EXPOSURE-AND-COMPLETION-TELEMETRY-01
// PRODUCTION-SEAM witness: the real watcher+executor observe attempts and loads
// without changing the returned text. TEST-ONLY.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
	createUserInstructionSkillsExecutor,
	type SkillInvocationObserver,
} from "../user-instruction-plugin";
import { createUserInstructionConfigWatcher } from "../user-instruction-config-loader";
import { SkillExposureAccumulator } from "../skill-exposure-telemetry";

const ROOT: string[] = [];
function makeRoot(label: string): string {
	const dir = mkdtempSync(join(tmpdir(), `mps04-${label}-`));
	ROOT.push(dir);
	return dir;
}
afterEach(() => {
	for (const dir of ROOT.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const TOOL_CONTEXT = { agentId: "mps04-seam", conversationId: "mps04-conv", iteration: 1 };

function render(name: string, marker: string, invocationLine?: string, disabled = false): string {
	return [
		"---",
		`name: ${name}`,
		`description: "MPS04 fixture ${name}"`,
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

async function buildHarness(skillsDir: string, observer?: SkillInvocationObserver) {
	const watcher = createUserInstructionConfigWatcher({
		skills: { directories: [skillsDir] },
		rules: { directories: [] },
		workflows: { directories: [] },
		debounceMs: 20,
	});
	await watcher.start();
	const executor = createUserInstructionSkillsExecutor(watcher, Promise.resolve(), undefined, observer);
	return { watcher, executor };
}

function makeObserver(acc: SkillExposureAccumulator): SkillInvocationObserver {
	return {
		observedAttempt: (input) =>
			acc.recordAttempt({ origin: input.origin, route: input.route, outcome: input.outcome, version: input.version }),
		observedLoad: (input) => acc.recordLoad({ version: input.version }),
	};
}

describe("MPS-04 — executor observation seam (production)", () => {
	it("records classified attempts and a selected load; denial admits no version", async () => {
		const root = makeRoot("seam");
		const skillsDir = join(root, "skills");
		mkdirSync(skillsDir, { recursive: true });
		writeSkill(skillsDir, "alpha", render("alpha", "MPS04_BODY_ALPHA"));
		writeSkill(skillsDir, "user-only", render("user-only", "MPS04_BODY_UO", "disable-model-invocation: true"));
		writeSkill(skillsDir, "disabled-one", render("disabled-one", "MPS04_BODY_DIS", undefined, true));

		const acc = new SkillExposureAccumulator("scope-1");
		const { watcher, executor } = await buildHarness(skillsDir, makeObserver(acc));
		try {
			const alphaText = await executor("alpha", undefined, TOOL_CONTEXT as never);
			expect(alphaText).toContain("MPS04_BODY_ALPHA");
			const deniedText = await executor("user-only", undefined, TOOL_CONTEXT as never);
			expect(deniedText).toContain("explicit user invocation");
			const disabledText = await executor("disabled-one", undefined, TOOL_CONTEXT as never);
			expect(disabledText).toContain("configured but disabled");
			const missingText = await executor("nope", undefined, TOOL_CONTEXT as never);
			expect(missingText).toContain("not found");

			const snap = acc.project();
			expect(snap.totals.selected).toBe(1);
			expect(snap.totals.loaded).toBe(1);
			expect(snap.attemptsByOutcome["denied-user-only"]).toBe(1);
			expect(snap.attemptsByOutcome["disabled"]).toBe(1);
			expect(snap.attemptsByOutcome["not-found"]).toBe(1);
			const alphaRow = snap.versions.find((v) => v.id === "alpha");
			expect(alphaRow?.digest.length).toBe(64);
			expect(snap.versions.map((v) => v.id)).toEqual(["alpha"]);
		} finally {
			watcher.stop();
		}
	});

	it("the returned text is byte-identical to an observer-less executor (observation is non-interfering)", async () => {
		const root = makeRoot("seam-parity");
		const skillsDir = join(root, "skills");
		mkdirSync(skillsDir, { recursive: true });
		writeSkill(skillsDir, "alpha", render("alpha", "MPS04_BODY_ALPHA"));
		writeSkill(skillsDir, "user-only", render("user-only", "MPS04_BODY_UO", "disable-model-invocation: true"));

		const acc = new SkillExposureAccumulator("scope-1");
		const plain = await buildHarness(skillsDir);
		const observed = await buildHarness(skillsDir, makeObserver(acc));
		try {
			for (const skill of ["alpha", "user-only", "nope"]) {
				const a = await plain.executor(skill, undefined, TOOL_CONTEXT as never);
				const b = await observed.executor(skill, undefined, TOOL_CONTEXT as never);
				expect(b).toBe(a);
			}
		} finally {
			plain.watcher.stop();
			observed.watcher.stop();
		}
	});

	it("a throwing observer never changes the tool result (failure isolation)", async () => {
		const root = makeRoot("seam-fault");
		const skillsDir = join(root, "skills");
		mkdirSync(skillsDir, { recursive: true });
		writeSkill(skillsDir, "alpha", render("alpha", "MPS04_BODY_ALPHA"));
		const throwing: SkillInvocationObserver = {
			observedAttempt: () => {
				throw new Error("observer boom");
			},
			observedLoad: () => {
				throw new Error("observer boom");
			},
		};
		const h = await buildHarness(skillsDir, throwing);
		try {
			const text = await h.executor("alpha", undefined, TOOL_CONTEXT as never);
			expect(text).toContain("MPS04_BODY_ALPHA");
		} finally {
			h.watcher.stop();
		}
	});
});
