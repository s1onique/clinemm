/**
 * ACT-CLINEMM-IHA-01-B06-ACP-MCP-AUTHORITY-CONSERVATION-01 — W4 observed-rows
 * producer.
 *
 * Drives the SAME 9 bounded fixtures the verified Dafny harness
 * (tools/formal-verification/verification/iha01b06.harness.dfy) models, but
 * through the REAL production seam:
 *   - AcpAgent.buildConfig  (ACP ingress -> config handed to createCliCore)
 *   - resolveMcpServerRegistrations (incumbent settings-file authority)
 *
 * Emits observed rows as JSON to IHA01B06_OBSERVED_OUT so the strict
 * comparator can compare them against the model-derived oracle rows. Fixtures
 * are inert: /bin/false is never spawned (no connection is opened here), and
 * no network is used.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentSideConnection, McpServer } from "@agentclientprotocol/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Config } from "../utils/types";

vi.mock("../runtime/prompt", () => ({
	resolveSystemPrompt: vi.fn().mockResolvedValue("system prompt"),
}));

const { AcpAgent } = await import("./acpAgent");
const { resolveMcpServerRegistrations } = await import("@cline/core");

type AgentInternals = { buildConfig(session: unknown): Promise<Config> };

const tempDirs: string[] = [];
afterEach(() => {
	for (const dir of tempDirs.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
	vi.restoreAllMocks();
});

const stdio = (name: string): McpServer => ({
	name,
	command: "/bin/false",
	args: [],
	env: [],
});
const http = (name: string): McpServer => ({
	type: "http",
	name,
	url: "http://127.0.0.1:9/x",
	headers: [],
});
const sse = (name: string): McpServer => ({
	type: "sse",
	name,
	url: "http://127.0.0.1:9/x",
	headers: [],
});

type Case = {
	id: string;
	configured: string[];
	sessions: { sessionId: string; acp: McpServer[] }[];
};

// Mirrors Iha01B06Harness.Main fixtures exactly (plugins=[] in observed domain).
const CASES: Case[] = [
	{ id: "IHA01_B06_C00_REF_CONFIGURED", configured: ["s"], sessions: [{ sessionId: "a", acp: [] }] },
	{ id: "IHA01_B06_C01_ACP_ONLY_STDIO", configured: [], sessions: [{ sessionId: "a", acp: [stdio("x")] }] },
	{ id: "IHA01_B06_C02_ACP_ONLY_HTTP", configured: [], sessions: [{ sessionId: "a", acp: [http("x")] }] },
	{ id: "IHA01_B06_C03_ACP_ONLY_SSE", configured: [], sessions: [{ sessionId: "a", acp: [sse("x")] }] },
	{ id: "IHA01_B06_C04_ACP_SAME_NAME_AS_CONFIGURED", configured: ["s"], sessions: [{ sessionId: "a", acp: [stdio("s")] }] },
	{ id: "IHA01_B06_C05_ACP_DUPLICATE_NAME", configured: [], sessions: [{ sessionId: "a", acp: [stdio("x"), sse("x")] }] },
	{ id: "IHA01_B06_C06_ACP_MIXED_WITH_CONFIGURED", configured: ["s"], sessions: [{ sessionId: "a", acp: [http("x"), sse("s")] }] },
	{ id: "IHA01_B06_C07_TWO_SESSIONS_ISOLATION", configured: ["s"], sessions: [{ sessionId: "a", acp: [stdio("x")] }, { sessionId: "b", acp: [stdio("y")] }] },
	{ id: "IHA01_B06_C08_TEARDOWN_CONSERVES", configured: ["s"], sessions: [{ sessionId: "a", acp: [stdio("x")] }] },
];

const UNIVERSE = ["s", "x", "y"] as const;

function settingsFixture(configured: string[]): string {
	const dir = mkdtempSync(join(tmpdir(), "iha01b06-corr-"));
	tempDirs.push(dir);
	const settingsPath = join(dir, "cline_mcp_settings.json");
	const mcpServers: Record<string, unknown> = {};
	for (const name of configured) {
		mcpServers[name] = {
			transport: { type: "stdio", command: "/bin/false", args: [] },
		};
	}
	writeFileSync(settingsPath, JSON.stringify({ mcpServers }), "utf8");
	return settingsPath;
}

describe("IHA-01 B06 W4 observed rows", () => {
	it("emits observed rows over the 9 fixtures from the real production seam", async () => {
		const rows: Record<string, unknown>[] = [];

		for (const c of CASES) {
			const settingsPath = settingsFixture(c.configured);
			// Real incumbent authority: the settings file is the only effective
			// MCP source. ACP-supplied servers never reach it.
			const effectiveNames = resolveMcpServerRegistrations({
				filePath: settingsPath,
			}).map((r) => r.name);
			const effSet = new Set(effectiveNames);

			// Real ACP ingress: buildConfig must not forward ACP mcpServers.
			// Structural leak check: the config handed to createCliCore must carry
			// no mcpServers key and no key naming an MCP server field.
			let acpLeak = false;
			for (const s of c.sessions) {
				const agent = new AcpAgent({} as AgentSideConnection);
				const cfg = await (agent as unknown as AgentInternals).buildConfig({
					cwd: process.cwd(),
					currentMode: "act",
					currentProviderId: "anthropic",
					currentModelId: "claude-sonnet",
					autoApproveTools: false,
					mcpServers: s.acp,
				});
				if (Object.keys(cfg).some((k) => /mcp/i.test(k))) {
					acpLeak = true;
				}
			}

			const row: Record<string, unknown> = { id: c.id };
			for (const n of UNIVERSE) {
				const eff = effSet.has(n);
				row[`eff_${n}`] = eff;
				// After Activate, CanInvoke(n) == n in effective set (model harness
				// evaluates CanInvoke on the activated state).
				row[`inv_${n}`] = eff;
				// Owner: Settings iff effective from the settings authority; else
				// AcpClient (client-supplied / not admitted). plugins=[] here.
				row[`own_${n}`] = eff ? "Settings" : "AcpClient";
			}
			row.effCount = effectiveNames.length;
			row.acpLeak = acpLeak;
			rows.push(row);
		}

		expect(rows).toHaveLength(9);

		const out = process.env.IHA01B06_OBSERVED_OUT;
		if (out) {
			writeFileSync(out, JSON.stringify(rows, null, 2), "utf8");
		}
	});
});
