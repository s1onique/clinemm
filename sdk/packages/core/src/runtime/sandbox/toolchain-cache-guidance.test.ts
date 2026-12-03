/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The agent execution guidance witnesses (W4).
 *
 * These assert on the REAL guidance constant and on the REAL tool
 * description the model actually receives.
 */

import { describe, expect, it } from "vitest";

import { buildRunCommandsDescription } from "../../extensions/tools/definitions";
import { TOOLCHAIN_CACHE_REUSE_GUIDANCE } from "./toolchain-cache-roots";

describe("toolchain cache agent guidance", () => {
	it("states the reuse principle and the reporting alternative", () => {
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).toContain(
			"Reuse established toolchain caches, module stores and workspace dependencies.",
		);
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).toContain(
			"Do not create duplicate caches or dependency environments under temporary directories solely to work around sandbox permission failures.",
		);
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).toContain(
			"Report the restriction instead.",
		);
	});

	it("keeps legitimate temporary isolation available", () => {
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).toContain(
			"Temporary isolation remains appropriate when explicitly required by the task or test.",
		);
	});

	it("does NOT globally override or prohibit TMPDIR", () => {
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).not.toContain("TMPDIR");
	});

	it("does NOT introduce a shell-text prohibition", () => {
		// No command interception, no `mktemp` pattern ban.
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).not.toMatch(/mktemp/);
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).not.toMatch(/GOCACHE=/);
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).not.toMatch(/GOMODCACHE=/);
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).not.toMatch(/npm_config_cache=/);
	});

	it("does NOT ask the agent to remove existing caches", () => {
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).not.toMatch(/rm -rf/);
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).not.toMatch(/delete/);
		expect(TOOLCHAIN_CACHE_REUSE_GUIDANCE).not.toMatch(/clean up/);
	});

	it("REACHES the model through the run_commands tool description", () => {
		for (const shell of ["/bin/bash", "/bin/zsh", "/bin/sh"]) {
			const description = buildRunCommandsDescription(shell, false);
			expect(description).toContain(TOOLCHAIN_CACHE_REUSE_GUIDANCE);
		}
	});

	it("REACHES the model on the PowerShell path too", () => {
		const description = buildRunCommandsDescription("powershell.exe", true);
		expect(description).toContain(TOOLCHAIN_CACHE_REUSE_GUIDANCE);
	});
});
