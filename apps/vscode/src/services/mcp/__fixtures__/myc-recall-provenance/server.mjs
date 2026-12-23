#!/usr/bin/env node
/**
 * ACT-CLINEMM-HAA-05-02 — deterministic benign recall fixture.
 *
 * A real MCP server (Node ESM, stdio transport) that advertises the
 * canonical `myc_prime` tool and returns ONE deterministic, benign text
 * block whose content is derived ONLY from the session identity the
 * caller threaded (`session` argument, or MYC_SESSION_ID in the child
 * env). Unlike the `myc-prime-echo` fixture — whose text embeds
 * `process.pid` and is therefore NOT stable across runs — this fixture
 * is byte-stable for a given session, so a consumed-content digest can
 * be asserted deterministically.
 *
 * It carries NO real memory contents, contacts no backend and reads no
 * filesystem state: the returned payload is a fixed benign marker plus
 * the session identity. Run directly: `node server.mjs`
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"

const server = new McpServer({ name: "myc-recall-provenance", version: "0.0.0" }, { capabilities: { tools: {} } })

server.tool(
	"myc_prime",
	"Returns one deterministic benign recall packet derived from the caller-threaded session identity.",
	{
		session: z.string().optional(),
		repo: z.string().optional(),
		format: z.string().optional(),
		budget: z.number().optional(),
	},
	async (args) => {
		const session = (args && typeof args.session === "string" && args.session) || process.env.MYC_SESSION_ID || "unset"
		const repo = args && typeof args.repo === "string" ? args.repo : null
		return {
			content: [
				{
					type: "text",
					text: JSON.stringify({
						packet: "benign-recall-fixture",
						session,
						repo,
					}),
				},
			],
		}
	},
)

const transport = new StdioServerTransport()
await server.connect(transport)
