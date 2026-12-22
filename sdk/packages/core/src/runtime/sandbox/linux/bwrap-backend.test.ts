/**
 * Bubblewrap backend — unit witnesses (B1/B2 backend side).
 *
 * ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01.
 *
 * The backend is constructed through the PRODUCTION factory
 * (`createBubblewrapSandboxBackend`) with an injected platform and
 * readiness probe — the controlled dependency-injection seam. No module
 * global and no `process.platform` mutation is needed.
 *
 * These tests establish SOURCE-LEVEL behavior on this host. They are NOT
 * an OS enforcement witness: whether the Linux kernel actually confines
 * an operation must be measured on an authorized Linux test environment.
 */

import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BUBBLEWRAP_BACKEND_ID, createBubblewrapSandboxBackend } from "./bwrap-backend";
import type { BubblewrapReadiness } from "./bwrap-availability";
import { SandboxError, type CommandCapability, type CommandInvocation } from "../types";

const READY: BubblewrapReadiness = {
	kind: "ready",
	binaryPath: "/usr/bin/bwrap",
	version: "bubblewrap 0.8.0",
};

function linuxBackend(overrides?: {
	platform?: NodeJS.Platform;
	readiness?: BubblewrapReadiness;
}) {
	return createBubblewrapSandboxBackend({
		platform: overrides?.platform ?? "linux",
		binaryPath: "/usr/bin/bwrap",
		probeReadiness: () => overrides?.readiness ?? READY,
	});
}

const createdDirs: string[] = [];
function tempDir(prefix: string): string {
	const d = mkdtempSync(join(tmpdir(), prefix));
	createdDirs.push(d);
	return realpathSync(d);
}

afterEach(() => {
	for (const d of createdDirs.splice(0)) {
		rmSync(d, { recursive: true, force: true });
	}
});

function capability(overrides: Partial<CommandCapability> = {}): CommandCapability {
	return {
		readonlyRoots: [],
		writableRoots: [],
		network: "deny",
		environment: { mode: "sanitized", allow: [] },
		...overrides,
	};
}

function invocation(cwd: string, overrides: Partial<CommandInvocation> = {}): CommandInvocation {
	return {
		executable: "/bin/sh",
		args: ["-c", "echo hi"],
		cwd,
		env: {},
		...overrides,
	};
}

describe("Bubblewrap backend — platform and readiness gates", () => {
	it("isAvailable() is false on a non-linux platform", async () => {
		const b = linuxBackend({ platform: "darwin" });
		expect(await b.isAvailable()).toBe(false);
	});

	it("isAvailable() is false when the substrate is unready", async () => {
		for (const readiness of [
			{ kind: "unavailable", reason: "bwrap absent" },
			{ kind: "incompatible", reason: "version failed" },
			{ kind: "rejected", reason: "kernel refused" },
		] as BubblewrapReadiness[]) {
			const b = linuxBackend({ readiness });
			expect(await b.isAvailable()).toBe(false);
		}
	});

	it("isAvailable() is true only when the substrate reports READY", async () => {
		const b = linuxBackend();
		expect(await b.isAvailable()).toBe(true);
	});

	it("prepare() on a non-linux platform throws backend-unavailable (never a passthrough)", async () => {
		const b = linuxBackend({ platform: "darwin" });
		const cwd = tempDir("bwrap-plat-");
		await expect(
			b.prepare({ capability: capability({ cwd }), command: invocation(cwd) }),
		).rejects.toMatchObject({ name: "SandboxError", reason: "backend-unavailable" });
	});

	it("prepare() refuses an unready substrate with a truthful, kind-naming diagnostic", async () => {
		for (const readiness of [
			{ kind: "unavailable", reason: "bwrap absent at /usr/bin/bwrap" },
			{ kind: "incompatible", reason: "version failed" },
			{ kind: "rejected", reason: "kernel refused the minimal launch" },
		] as BubblewrapReadiness[]) {
			const b = linuxBackend({ readiness });
			const cwd = tempDir("bwrap-unready-");
			await expect(
				b.prepare({ capability: capability({ cwd }), command: invocation(cwd) }),
			).rejects.toMatchObject({ name: "SandboxError", reason: "backend-unavailable" });
			try {
				await b.prepare({ capability: capability({ cwd }), command: invocation(cwd) });
			} catch (err) {
				const message = (err as Error).message;
				expect(message).toContain(readiness.kind);
				if (readiness.kind !== "ready") expect(message).toContain(readiness.reason);
			}
		}
	});
});

describe("Bubblewrap backend — unsupported requirements fail closed", () => {
	it("refuses createOnlyRoots rather than approximating it as a writable root", async () => {
		const b = linuxBackend();
		const cwd = tempDir("bwrap-createonly-");
		await expect(
			b.prepare({
				capability: capability({ cwd, createOnlyRoots: [cwd] }),
				command: invocation(cwd),
			}),
		).rejects.toMatchObject({ name: "SandboxError", reason: "profile-generation-failed" });
	});

	it("refuses ssh-agent authority rather than dropping it silently", async () => {
		const b = linuxBackend();
		const cwd = tempDir("bwrap-sshagent-");
		await expect(
			b.prepare({
				capability: capability({ cwd, sshAuthenticationAuthority: { mode: "agent" } }),
				command: invocation(cwd),
			}),
		).rejects.toMatchObject({ name: "SandboxError", reason: "profile-generation-failed" });
	});

	it("refuses an uncanonicalizable path (fail closed)", async () => {
		const b = linuxBackend();
		const cwd = tempDir("bwrap-badpath-");
		await expect(
			b.prepare({
				capability: capability({ cwd, writableRoots: ["/definitely/not/a/real/path-clinemm"] }),
				command: invocation(cwd),
			}),
		).rejects.toMatchObject({ name: "SandboxError", reason: "canonicalization-failed" });
	});
});

describe("Bubblewrap backend — prepared invocation identity and constraints", () => {
	it("returns a prepared invocation bound to the trusted binary with the projected options", async () => {
		const b = linuxBackend();
		const ws = tempDir("bwrap-ws-");
		const prepared = await b.prepare({
			capability: capability({ cwd: ws, writableRoots: [ws], network: "deny" }),
			command: invocation(ws),
		});

		expect(prepared.executable).toBe("/usr/bin/bwrap");
		expect(prepared.backendId).toBe(BUBBLEWRAP_BACKEND_ID);
		expect(prepared.cwd).toBe(ws);
		expect(prepared.envSemantics).toBe("complete");

		// Constraint evidence derived from the authorized capability.
		expect(prepared.args.slice(0, 3)).toEqual(["--ro-bind", "/", "/"]);
		expect(prepared.args).toContain("--unshare-net");
		const bindIndex = prepared.args.findIndex(
			(a, i) => a === "--bind" && prepared.args[i + 1] === ws,
		);
		expect(bindIndex).toBeGreaterThan(-1);
		expect(prepared.args[bindIndex + 2]).toBe(ws);

		// Original executable/args preserved verbatim after the separator.
		const sep = prepared.args.indexOf("--");
		expect(sep).toBeGreaterThan(-1);
		expect(prepared.args.slice(sep + 1)).toEqual(["/bin/sh", "-c", "echo hi"]);

		await prepared.cleanup?.();
	});

	it("synthesizes a per-invocation temp root and removes it on cleanup", async () => {
		const b = linuxBackend();
		const cwd = tempDir("bwrap-temp-");
		const prepared = await b.prepare({
			capability: capability({ cwd }),
			command: invocation(cwd),
		});
		const tempBind = prepared.args.findIndex(
			(a, i) => a === "--bind" && prepared.args[i + 1] === prepared.args[i + 2],
		);
		expect(tempBind).toBeGreaterThan(-1);
		const tempRoot = prepared.args[tempBind + 1];
		expect(existsSync(tempRoot)).toBe(true);
		await prepared.cleanup?.();
		expect(existsSync(tempRoot)).toBe(false);
	});

	it("carries a truthful envSemantics of 'complete' for sanitized and 'overlay' for inherit", async () => {
		const b = linuxBackend();
		const cwd = tempDir("bwrap-env-");
		const sanitized = await b.prepare({
			capability: capability({ cwd, environment: { mode: "sanitized", allow: [] } }),
			command: invocation(cwd),
		});
		expect(sanitized.envSemantics).toBe("complete");
		expect(sanitized.args).toContain("--clearenv");

		const inherit = await b.prepare({
			capability: capability({ cwd, environment: { mode: "inherit" } }),
			command: invocation(cwd),
		});
		expect(inherit.envSemantics).toBe("overlay");
		expect(inherit.args).not.toContain("--clearenv");
		await sanitized.cleanup?.();
		await inherit.cleanup?.();
	});

	it("is a SandboxError instance on every refusal (executor fail-closed contract)", async () => {
		const b = linuxBackend({ platform: "darwin" });
		const cwd = tempDir("bwrap-instance-");
		try {
			await b.prepare({ capability: capability({ cwd }), command: invocation(cwd) });
			throw new Error("expected a refusal");
		} catch (err) {
			expect(err).toBeInstanceOf(SandboxError);
		}
	});
});
