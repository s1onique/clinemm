import { resolve } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { describe, expect, it, vi } from "vitest"
import { McpHub } from "@/services/mcp/McpHub"
import type { McpConnection } from "@/services/mcp/types"
import { createVscodeExtraTools, McpHubToolProvider } from "../vscode-runtime-builder"

const SERVER = "routing-fixture"
const FIXTURE = resolve(__dirname, "../../services/mcp/__fixtures__/session-id-echo/whoami.mjs")
const descriptor = { name: "whoami", inputSchema: { type: "object" as const, properties: {} } }
const reply = { content: [{ type: "text" as const, text: "static-connection" }] }
const staticConfigs = [
	{ type: "streamableHttp", url: "http://localhost:1/mcp" },
	{ type: "sse", url: "http://localhost:1/sse" },
	{ type: "stdio", command: "node", args: [FIXTURE], env: { MYC_SESSION_ID: "literal" } },
] as const

// Real routing, discovery, wrapper creation and invocation; substitute only
// the pre-established static client's wire I/O (no external server required).
function makeHub(config: object) {
	const client = new Client({ name: "routing-test", version: "0.0.0" }, { capabilities: {} })
	const list = vi.spyOn(client, "listTools").mockResolvedValue({ tools: [descriptor] })
	const request = vi.spyOn(client, "request").mockResolvedValue(reply)
	const close = vi.spyOn(client, "close").mockResolvedValue(undefined)
	const connection = {
		server: { name: SERVER, config: JSON.stringify(config), status: "connected", disabled: false, tools: [descriptor] },
		client,
		transport: { close: vi.fn().mockResolvedValue(undefined) },
	} as unknown as McpConnection
	const hub = Object.create(McpHub.prototype) as McpHub
	Object.assign(hub, {
		connections: [connection],
		sessionConnections: new Map<string, Map<string, McpConnection>>(),
		clientVersion: "0.0.0",
		telemetryService: { captureMcpToolCall: vi.fn() },
	})
	return { hub, connection, list, request, close }
}

describe("MCP static connection routing with native agent tools", () => {
	for (const config of staticConfigs) {
		for (const sessionId of [undefined, "session-A"] as const) {
			it(`${config.type}: ${sessionId ?? "no session"} reuses the exact static client`, async () => {
				const { hub, connection, list, request, close } = makeHub(config)
				try {
					const tools = await createVscodeExtraTools(hub, { sessionId })
					const tool = tools.find((entry) => entry.name === "routing-fixture__whoami")
					expect(tool, "native MCP tool must be discoverable").toBeDefined()
					expect(await tool!.execute({}, { agentId: "test", iteration: 0 })).toEqual(reply)
					expect(request).toHaveBeenCalledTimes(1)
					expect(request).toHaveBeenCalledWith(
						{ method: "tools/call", params: { name: "whoami", arguments: {} } },
						expect.anything(),
						expect.anything(),
					)
					expect(await hub.ensureSessionConnection(SERVER, { sessionId })).toBe(connection)
					expect(hub.sessionConnections.size).toBe(0)
					if (sessionId) {
						expect(list).toHaveBeenCalledTimes(1)
						await hub.disconnectSession(sessionId)
						expect(close).not.toHaveBeenCalled()
						expect(hub.connections[0]).toBe(connection)
					}
				} finally {
					if (sessionId) await hub.disconnectSession(sessionId)
				}
			})
		}
	}

	it("session-context discovery preserves app-only visibility restrictions", async () => {
		const { hub, list } = makeHub(staticConfigs[0])
		const appOnly = {
			name: "app_only",
			inputSchema: { type: "object" as const, properties: {} },
			_meta: { ui: { resourceUri: "ui://routing/view", visibility: ["app"] } },
		}
		list.mockResolvedValue({ tools: [descriptor, appOnly] })
		const tools = await createVscodeExtraTools(hub, { sessionId: "session-A" })
		expect(tools.map((tool) => tool.name)).not.toContain("routing-fixture__app_only")
		expect(tools.map((tool) => tool.name)).toContain("routing-fixture__whoami")
		const provider = new McpHubToolProvider(hub, "session-A")
		expect(await provider.listTools(SERVER)).toEqual(expect.arrayContaining([expect.objectContaining(appOnly)]))
	})

	it("unknown server never acquires or allocates a session map", async () => {
		const { hub } = makeHub(staticConfigs[0])
		expect(await hub.ensureSessionConnection("missing", { sessionId: "session-A" })).toBeUndefined()
		expect(hub.sessionConnections.size).toBe(0)
	})

	it("session-bound STDIO defers without a session and remains isolated with two sessions", async () => {
		const { hub, connection, request } = makeHub({
			type: "stdio",
			command: "node",
			args: [FIXTURE],
			env: { MYC_SESSION_ID: { fromSession: "sessionId" } },
		})
		expect(await hub.ensureSessionConnection(SERVER)).toBeUndefined()
		expect(hub.sessionConnections.size).toBe(0)
		try {
			const a = await hub.ensureSessionConnection(SERVER, { sessionId: "session-A" })
			const b = await hub.ensureSessionConnection(SERVER, { sessionId: "session-B" })
			expect(a).toBeDefined()
			expect(b).toBeDefined()
			expect(a).not.toBe(connection)
			expect(b).not.toBe(a)
			expect(await hub.ensureSessionConnection(SERVER, { sessionId: "session-A" })).toBe(a)
			const provider = new McpHubToolProvider(hub, "session-A")
			expect(await provider.listTools(SERVER)).toEqual(
				expect.arrayContaining([expect.objectContaining({ name: "whoami" })]),
			)
			const call = async (sessionId: string) => {
				const result = (await new McpHubToolProvider(hub, sessionId).callTool({
					serverName: SERVER,
					toolName: "whoami",
				})) as {
					content: Array<{ text: string }>
				}
				return JSON.parse(result.content[0].text)
			}
			const ra = await call("session-A")
			const rb = await call("session-B")
			expect(ra.session).toBe("session-A")
			expect(rb.session).toBe("session-B")
			expect(ra.pid).not.toBe(rb.pid)
			expect(request).not.toHaveBeenCalled()
			await hub.disconnectSession("session-A")
			expect(hub.sessionConnections.has("session-A")).toBe(false)
			expect(await call("session-B")).toEqual(rb)
		} finally {
			await hub.disconnectSession("session-A")
			await hub.disconnectSession("session-B")
		}
	})
})
