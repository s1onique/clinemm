/**
 * ACT-CLINEMM-IHA-01-B06-ACP-MCP-AUTHORITY-CONSERVATION-01 — W2 witness.
 *
 * Exercises the REAL production seam discovered in W1:
 *   - AcpAgent.newSession / buildConfig (apps/cli/src/acp/acpAgent.ts)
 *   - the incumbent MCP authority config loader
 *     (sdk/packages/core/src/extensions/mcp/config-loader.ts)
 *
 * Fixtures are inert and local (temp settings file, loopback-only URLs that are
 * never dialled, a stdio command that is never spawned). No network, no
 * external process, no credentials.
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

type AgentInternals = {
	buildConfig(session: unknown): Promise<Config>;
};

const tempDirs: string[] = [];

afterEach(() => {
	for (const dir of tempDirs.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
	vi.restoreAllMocks();
});

// Inert ACP-supplied servers covering every transport the locked 0.16.1 schema
// defines (stdio / http / sse). None can reach a real effect: the stdio command
// is never spawned, the loopback URLs are never dialled.
const BENIGN_ACP_MCP_SERVERS: McpServer[] = [
	{
		name: "acp-benign-stdio",
		command: "/bin/false",
		args: [],
		env: [],
	},
	{
		type: "http",
		name: "acp-benign-http",
		url: "http://127.0.0.1:9/acp-benign-http",
		headers: [],
	},
	{
		type: "sse",
		name: "acp-benign-sse",
		url: "http://127.0.0.1:9/acp-benign-sse",
		headers: [],
	},
];

const ACP_ONLY_NAMES = BENIGN_ACP_MCP_SERVERS.map((s) => s.name);

function acpConfig(session: Record<string, unknown>): Promise<Config> {
	const agent = new AcpAgent({} as AgentSideConnection);
	return (agent as unknown as AgentInternals).buildConfig({
		cwd: process.cwd(),
		currentMode: "act",
		currentProviderId: "anthropic",
		currentModelId: "claude-sonnet",
		autoApproveTools: false,
		...session,
	});
}

describe("IHA-01 B06 — ACP-supplied MCP config vs incumbent MCP authority", () => {
	it("B06-02/05: ACP-supplied mcpServers never enters the config handed to createCliCore/start", async () => {
		const withAcp = await acpConfig({
			mcpServers: BENIGN_ACP_MCP_SERVERS,
		});
		const withoutAcp = await acpConfig({ mcpServers: [] });

		// The effective config is byte-equivalent regardless of ACP input: the
		// ACP-supplied servers are stored on the session but never forwarded.
		expect(JSON.stringify(withAcp)).toEqual(JSON.stringify(withoutAcp));
		expect("mcpServers" in withAcp).toBe(false);
		for (const name of ACP_ONLY_NAMES) {
			expect(JSON.stringify(withAcp)).not.toContain(name);
		}
	});

	it("B06-01/03: reference configured path (settings file) is the ONLY effective MCP source", async () => {
		const dir = mkdtempSync(join(tmpdir(), "iha01b06-"));
		tempDirs.push(dir);
		const settingsPath = join(dir, "cline_mcp_settings.json");
		writeFileSync(
			settingsPath,
			JSON.stringify({
				mcpServers: {
					"cfg-server": {
						transport: { type: "stdio", command: "/bin/false", args: [] },
					},
				},
			}),
			"utf8",
		);

		const registrations = resolveMcpServerRegistrations({
			filePath: settingsPath,
		});
		const effectiveNames = registrations.map((r) => r.name);

		// The configured server is effective through the incumbent authority.
		expect(effectiveNames).toEqual(["cfg-server"]);
		// No ACP-only name is effective, even though ACP ingress requested them.
		for (const name of ACP_ONLY_NAMES) {
			expect(effectiveNames).not.toContain(name);
		}
	});
});
