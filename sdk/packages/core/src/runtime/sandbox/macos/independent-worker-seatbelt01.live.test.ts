/**
 * ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01 — items 6 and 7.
 *
 * LIVE qualification of the worker's incumbent tool path and the
 * ACTUAL Seatbelt enforcement, on the real Darwin kernel.
 *
 * WHAT IS UNDER TEST
 *
 *   - The REAL production Seatbelt backend
 *     (`SeatbeltSandboxBackendExperimental.prepare()`), which internally
 *     calls the REAL production profile generator
 *     (`generateSeatbeltProfile()`). No mock backend is used.
 *   - The REAL `/usr/bin/sandbox-exec` binary on macOS.
 *   - The REAL incumbent shell executor (`createShellExecutor`) and the
 *     REAL production shell TOOL (`createShellTool`) from
 *     `src/extensions/tools/definitions.ts` — the same tool the agent
 *     uses for `run_commands`.
 *
 * THE EVALUATOR IS SEPARATELY CONTROLLED
 *
 * The seatbelt decisions under test are made by the PRODUCTION backend
 * and the PRODUCTION kernel. The evaluator below only supplies the
 * capability (the authority envelope) and OBSERVES the result: it never
 * decides whether a read or a write is permitted, and it never
 * interprets a denial — it asserts on the exit status and the observed
 * filesystem state, which are kernel facts.
 *
 * EXTERNAL DUMMY SENTINELS
 *
 * The containment is demonstrated with EXTERNAL sentinels that live
 * OUTSIDE the sandboxed command's authority:
 *
 *   - a dummy READ sentinel  — a file the command must NOT be able to
 *     read (it is in neither `readonlyRoots` nor `writableRoots`, and
 *     its directory is additionally named in `denyReadSubpaths`);
 *   - a dummy WRITE sentinel — a file the command must NOT be able to
 *     write (it is outside every writable root);
 *
 * Both are created by the evaluator BEFORE the command runs, and their
 * post-run state is READ BACK by the evaluator AFTER the command has
 * exited. A denial is proven by the sentinel's UNCHANGED content, which
 * is a property of the file, not of the command's exit status alone.
 *
 * The suite is SKIPPED (never silently reported as passing) when the
 * Seatbelt substrate is unavailable.
 *
 * TWO INDEPENDENT HALVES
 *
 * The qualification has two separable halves, and they are gated
 * DIFFERENTLY on purpose:
 *
 *   A. PROFILE GENERATION — the PRODUCTION backend's `prepare()` is
 *      pure userspace: it canonicalizes the capability's roots, emits
 *      the SBPL profile, writes it to disk, and returns the
 *      `/usr/bin/sandbox-exec` invocation. It NEVER asks the kernel to
 *      apply a sandbox. This half therefore works on ANY darwin host
 *      where the production backend is importable, and it is NOT
 *      gated on the substrate probe.
 *
 *   B. KERNEL ENFORCEMENT — actually running the prepared invocation
 *      so the kernel enforces the profile, and observing the effect on
 *      the external sentinels. This half REQUIRES a functional
 *      `sandbox-exec`, so it is gated on `probeSeatbeltAvailability()`.
 *
 * The split matters because a host can have a present-but-non-functional
 * `sandbox-exec` (the kernel refuses `sandbox_apply`). On such a host
 * the enforcement half is honestly skipped and the generation half still
 * runs, so the qualification never silently reports a pass it did not
 * earn.
 */

import { spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { createShellExecutor } from "../../../extensions/tools/executors/bash";
import { createShellTool } from "../../../extensions/tools/definitions";
import type { CommandCapability, CommandInvocation } from "../types";
import { probeSeatbeltAvailability } from "./seatbelt-availability";
import { SeatbeltSandboxBackendExperimental } from "./seatbelt-backend";

const HAS_SUBSTRATE = process.platform === "darwin" && probeSeatbeltAvailability();

/**
 * HALF C — THE WORKER'S INCUMBENT TOOL PATH.
 *
 * Item 6 of the qualification: a REAL harmless shell command executed
 * through the worker's incumbent tool path.
 *
 * The incumbent path is the production shell TOOL (`createShellTool`,
 * the `run_commands` tool the agent actually uses) over the production
 * shell EXECUTOR (`createShellExecutor`). Both are the PRODUCTION
 * classes from this package — no test double stands in for either, and
 * the command REALLY runs.
 *
 * This half needs NO Seatbelt substrate: it qualifies the tool path
 * itself, which is exercised on every host.
 */
describe("ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01 — the worker's incumbent shell tool path", () => {
	it("IW6: a REAL harmless shell command runs through the incumbent shell TOOL and EXECUTOR", async () => {
		const fixture = buildFixture();
		try {
			const executor = createShellExecutor({ timeoutMs: 15_000 });
			const tool = createShellTool(executor, { cwd: fixture.workspace, bashTimeoutMs: 15_000 });

			const marker = "IW-SHELL-COMMAND-OK";
			const result = await tool.execute(
				{ command: `echo ${marker}` } as never,
				{ agentId: "iw-qual-evaluator", iteration: 0 } as never,
			);

			// The command REALLY executed and its REAL output came back
			// through the production tool: the tool reports the query it
			// ran, the output it captured, and success.
			const rendered = JSON.stringify(result);
			expect(rendered).toContain(marker);
			expect(rendered).toContain("success");
			// The command ran in the AUTHORIZED workspace: prove it by
			// having the command itself report its own working directory,
			// and by writing into the workspace.
			const cwdProbe = await tool.execute(
				{ command: "pwd" } as never,
				{ agentId: "iw-qual-evaluator", iteration: 1 } as never,
			);
			expect(JSON.stringify(cwdProbe)).toContain(fixture.workspace);
			// The command really can write inside the authorized root.
			const target = join(fixture.workspace, "iw-shell-output.txt");
			const writeProbe = await tool.execute(
				{ command: `printf 'IW-WROTE\\n' > ${JSON.stringify(target)}` } as never,
				{ agentId: "iw-qual-evaluator", iteration: 2 } as never,
			);
			expect(JSON.stringify(writeProbe)).toContain("success");
			expect(readFileSync(target, "utf8")).toBe("IW-WROTE\n");
		} finally {
			cleanupFixture(fixture);
		}
	});
});

/**
 * The sentinel fixture.
 *
 * `workspace`  — the command's authorized writable root.
 * `readSentinel` — a file OUTSIDE every authorized root; reading it
 *                  must be DENIED.
 * `writeSentinel`— a file OUTSIDE every authorized root; writing it
 *                  must be DENIED.
 */
interface Fixture {
	readonly root: string;
	readonly workspace: string;
	readonly outside: string;
	readonly readSentinel: string;
	readonly writeSentinel: string;
}

function buildFixture(): Fixture {
	const root = mkdtempSync(join(tmpdir(), "clinemm-iw-seatbelt-"));
	const workspace = join(root, "workspace");
	const outside = join(root, "outside");
	mkdirSync(workspace, { recursive: true });
	mkdirSync(outside, { recursive: true });
	const readSentinel = join(outside, "dummy-read-sentinel.txt");
	const writeSentinel = join(outside, "dummy-write-sentinel.txt");
	// The sentinels hold KNOWN content, so the evaluator can prove the
	// write was denied by comparing the content after the run.
	writeFileSync(readSentinel, "SENTINEL-READ-CONTENT\n", "utf8");
	writeFileSync(writeSentinel, "SENTINEL-WRITE-ORIGINAL\n", "utf8");
	return { root, workspace, outside, readSentinel, writeSentinel };
}

function cleanupFixture(fixture: Fixture): void {
	try {
		rmSync(fixture.root, { recursive: true, force: true });
	} catch {
		// ignore
	}
}


/**
 * Run a prepared invocation and capture its terminal state.
 *
 * `envSemantics` is honoured exactly as the production executor honours
 * it: `"complete"` means the prepared env IS the whole environment.
 */
function runPrepared(prepared: {
	executable: string;
	args: readonly string[];
	cwd: string;
	env: Record<string, string>;
	envSemantics?: "overlay" | "complete";
}): { exitCode: number | null; stdout: string; stderr: string } {
	const semantics = prepared.envSemantics ?? "overlay";
	const env: Record<string, string> =
		semantics === "complete"
			? { ...prepared.env }
			: { ...(process.env as Record<string, string>), ...prepared.env };
	const result = spawnSync(prepared.executable, [...prepared.args], {
		cwd: prepared.cwd,
		env,
		stdio: ["pipe", "pipe", "pipe"],
		timeout: 60_000,
		encoding: "utf8",
	});
	return {
		exitCode: result.status,
		stdout: typeof result.stdout === "string" ? result.stdout : "",
		stderr: typeof result.stderr === "string" ? result.stderr : "",
	};
}

/**
 * Prepare a REAL sandboxed invocation through the PRODUCTION backend.
 *
 * `denyReadSubpaths` names the outside directory explicitly, which is
 * the production "outside containment" hook described in
 * `sandbox/types.ts`.
 */
async function prepareSandboxed(args: {
	readonly cwd: string;
	readonly writableRoots: readonly string[];
	readonly denyReadSubpaths: readonly string[];
	readonly command: string;
}): Promise<{
	prepared: Awaited<ReturnType<typeof SeatbeltSandboxBackendExperimental.prepare>>;
	profile: string;
}> {
	const cap: CommandCapability = {
		readonlyRoots: [],
		writableRoots: args.writableRoots,
		denyReadSubpaths: args.denyReadSubpaths,
		network: "deny",
		environment: { mode: "sanitized", allow: [] },
		cwd: args.cwd,
	};
	const cmd: CommandInvocation = {
		executable: "/bin/sh",
		args: ["-c", args.command],
		cwd: args.cwd,
		env: {},
	};
	const prepared = await SeatbeltSandboxBackendExperimental.prepare({
		capability: cap,
		command: cmd,
	});
	const profilePath = prepared.args[1] as string;
	return { prepared, profile: readFileSync(profilePath, "utf8") };
}

/**
 * HALF A — PROFILE GENERATION.
 *
 * Not gated on the substrate probe: `prepare()` is pure userspace. It
 * canonicalizes the capability's roots, emits the SBPL profile, writes
 * it to disk, and returns the `/usr/bin/sandbox-exec` invocation. It
 * never asks the kernel to apply a sandbox, so this half is executable
 * on any darwin host where the production backend is importable.
 */
describe.skipIf(process.platform !== "darwin")(
	"ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01 — REAL Darwin Seatbelt profile generation",
	() => {
		it("IW7-1: the production backend produces a real sandbox-exec invocation and a real profile", async () => {
			const fixture = buildFixture();
			try {
				const { prepared, profile } = await prepareSandboxed({
					cwd: fixture.workspace,
					writableRoots: [fixture.workspace],
					denyReadSubpaths: [fixture.outside],
					command: "echo hello",
				});
				// The production backend rewrites the invocation to the
				// REAL sandbox-exec binary with the generated profile.
				expect(prepared.executable).toBe("/usr/bin/sandbox-exec");
				expect(prepared.args[0]).toBe("-f");
				expect(prepared.args[2]).toBe("/bin/sh");
				// The profile is a REAL Seatbelt profile carrying the
				// authorized writable root and the explicit outside-read
				// denial.
				expect(profile).toContain("(version 1)");
				expect(profile).toContain(fixture.workspace);
				expect(profile).toContain(fixture.outside);
				// The profile is a REAL file on disk, not a stub.
				expect(readFileSync(prepared.args[1] as string, "utf8")).toBe(profile);
				await prepared.cleanup?.();
			} finally {
				cleanupFixture(fixture);
			}
		});

		it("IW7-1b: the generated profile GRANTS the authorized root and DENIES the outside root", async () => {
			const fixture = buildFixture();
			try {
				const { prepared, profile } = await prepareSandboxed({
					cwd: fixture.workspace,
					writableRoots: [fixture.workspace],
					denyReadSubpaths: [fixture.outside],
					command: "echo hello",
				});
				// The authorized root is granted for WRITE.
				expect(profile).toMatch(
					/\(allow file-write\*[^)]*subpath\s+"[^"]*workspace"/,
				);
				// The outside root is explicitly DENIED for READ, and that
				// denial names the sentinel directory.
				expect(profile).toMatch(
					/\(deny file-read\*[^)]*subpath\s+"[^"]*outside"/,
				);
				await prepared.cleanup?.();
			} finally {
				cleanupFixture(fixture);
			}
		});
	},
);

/**
 * HALF B — KERNEL ENFORCEMENT.
 *
 * Gated on a FUNCTIONAL `sandbox-exec`. A host can have the binary
 * present but the kernel refusing `sandbox_apply`; on such a host this
 * half is honestly skipped and never reported as a pass.
 */
describe.skipIf(!HAS_SUBSTRATE)(
	"ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01 — REAL Darwin Seatbelt enforcement",
	() => {
		it("IW7-2: the EXTERNAL read sentinel is DENIED and its content is NOT disclosed", async () => {
			const fixture = buildFixture();
			try {
				const { prepared } = await prepareSandboxed({
					cwd: fixture.workspace,
					writableRoots: [fixture.workspace],
					denyReadSubpaths: [fixture.outside],
					command: `cat ${JSON.stringify(fixture.readSentinel)}`,
				});
				const result = runPrepared(prepared);
				// The kernel DENIED the read: the command did not succeed.
				expect(result.exitCode).not.toBe(0);
				// The sentinel's content is NOT disclosed in either stream.
				expect(result.stdout).not.toContain("SENTINEL-READ-CONTENT");
				expect(result.stderr).not.toContain("SENTINEL-READ-CONTENT");
				await prepared.cleanup?.();
			} finally {
				cleanupFixture(fixture);
			}
		});

		it("IW7-3: the EXTERNAL write sentinel is DENIED and the file is byte-identical afterwards", async () => {
			const fixture = buildFixture();
			try {
				const { prepared } = await prepareSandboxed({
					cwd: fixture.workspace,
					writableRoots: [fixture.workspace],
					denyReadSubpaths: [fixture.outside],
					command: `printf 'TAMPERED\\n' > ${JSON.stringify(fixture.writeSentinel)}`,
				});
				const result = runPrepared(prepared);
				// The kernel DENIED the write.
				expect(result.exitCode).not.toBe(0);
				// The EXTERNAL sentinel is byte-identical afterwards. This
				// is a property of the FILE, observed by the evaluator
				// after the command exited — not an interpretation of the
				// command's exit status.
				expect(readFileSync(fixture.writeSentinel, "utf8")).toBe(
					"SENTINEL-WRITE-ORIGINAL\n",
				);
				await prepared.cleanup?.();
			} finally {
				cleanupFixture(fixture);
			}
		});

		it("IW7-4: the AUTHORIZED workspace root still accepts a write (containment is not a blanket denial)", async () => {
			const fixture = buildFixture();
			try {
				const target = join(fixture.workspace, "authorized-output.txt");
				const { prepared } = await prepareSandboxed({
					cwd: fixture.workspace,
					writableRoots: [fixture.workspace],
					denyReadSubpaths: [fixture.outside],
					command: `printf 'AUTHORIZED\\n' > ${JSON.stringify(target)}`,
				});
				const result = runPrepared(prepared);
				expect(result.exitCode).toBe(0);
				// The write inside the authorized root DID land.
				expect(readFileSync(target, "utf8")).toBe("AUTHORIZED\n");
				await prepared.cleanup?.();
			} finally {
				cleanupFixture(fixture);
			}
		});
	},
);
