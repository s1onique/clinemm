/**
 * ACT-CLINEMM-DEV-02C-01 (W1.3) — CommandJobManager substrate discriminator.
 *
 * Drives the REAL production `CommandJobManager` construction shape
 * (`experimentalSandboxWorkspaceRoots` from `resolveActiveWorkspaceRootsForSandbox()`)
 * with a harmless child, holding the predicate constant, and prints the actual
 * launch verdict so the causal boundary (before spawn / containment init /
 * spawn / child execution / terminal observation) is observable rather than
 * inferred from the generic `execution_substrate_failed` class.
 */

import { describe, expect, it, vi } from "vitest"

const SUBJECT_ROOT = process.cwd().endsWith("apps/vscode") ? `${process.cwd()}/../..` : process.cwd()

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: { getWorkspacePaths: async () => ({ paths: [SUBJECT_ROOT] }) },
	},
}))

import { CommandJobManager } from "../command-job-manager"
import { resolveActiveWorkspaceRootsForSandbox } from "../sandbox-policy"

describe("DEV-02C-01 substrate discriminator", () => {
	it("retains the real launch verdict with the production sandbox roots", async () => {
		const roots = await resolveActiveWorkspaceRootsForSandbox()
		const manager = new CommandJobManager({
			maxExecutionDeadlineMs: 120_000,
			maxWaitBudgetMs: 120_000,
			experimentalSandboxWorkspaceRoots: roots,
		})
		try {
			const started = await manager.start(
				{
					command: { command: "/bin/echo", args: ["dev02c01-probe"] },
					cwd: SUBJECT_ROOT,
					waitBudgetMs: 60_000,
					executionDeadlineMs: 60_000,
				},
				// biome-ignore lint/suspicious/noExplicitAny: typed owner contract
				{ agentId: "dev02c01.probe", sessionId: "dev02c01-probe", iteration: 0 } as any,
			)
			console.log(
				`DEV02C01_SUBSTRATE ${JSON.stringify({
					RESOLVED_ROOTS: roots,
					SANDBOX_ENV: process.env.CLINEMM_EXPERIMENTAL_SANDBOX ?? "(unset)",
					SLICE_SANDBOX_PERMITTED: `${process.env.CLINEMM_TWL_LOCAL_QUALIFICATION ?? ""}|${process.env.CLINEMM_RUNTIME_PROFILE ?? ""}`,
					LAUNCH_STATE: started.state,
					LAUNCH_EXIT: started.exitCode ?? null,
					LAUNCH_SIGNAL: started.signal ?? null,
					LAUNCH_STDOUT: started.stdout,
					LAUNCH_STDERR: started.stderr,
				})}`,
			)
			expect(typeof started.jobId).toBe("string")
		} finally {
			await manager.dispose?.("probe_shutdown")
		}
	}, 300_000)
})
