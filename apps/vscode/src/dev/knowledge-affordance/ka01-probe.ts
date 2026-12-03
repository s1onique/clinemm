#!/usr/bin/env bun

/**
 * A FOCUSED diagnostic probe for the KA-01 dogfood.
 *
 * The dogfood's first run showed the model emitting tool calls as TEXT (no
 * tool executed). This probe answers ONE question: did the tool definitions
 * reach the SERIALIZED provider request, and what shape did the provider
 * response take? It records the request body's `tools` array and the raw
 * response text, nothing else.
 */

import { readFileSync, writeFileSync } from "node:fs"
import { createAgentRuntime } from "@cline/agents"
import { createGateway } from "@cline/llms"
import { createTool } from "@cline/shared"

const SECRETS_PATH = `${process.env.HOME}/.cline/data/secrets.json`
const OUT = "/tmp/ka01-probe.json"

const secrets = JSON.parse(readFileSync(SECRETS_PATH, "utf8")) as Record<string, string>
const apiKey = secrets.minimaxApiKey
if (!apiKey) throw new Error("Missing minimaxApiKey")

let capturedRequest: Record<string, unknown> | undefined
let capturedResponse = ""

const captureFetch = (async (input: unknown, init?: RequestInit) => {
	if (typeof init?.body === "string") {
		try {
			capturedRequest = JSON.parse(init.body) as Record<string, unknown>
		} catch {
			capturedRequest = undefined
		}
	}
	const response = await fetch(input as string, init)
	const clone = response.clone()
	try {
		capturedResponse = (await clone.text()).slice(0, 4000)
	} catch {
		capturedResponse = ""
	}
	return response
}) as typeof fetch

const gateway = createGateway({
	providerConfigs: [{ providerId: "minimax", apiKey, baseUrl: "https://api.minimax.io/anthropic/v1", fetch: captureFetch }],
})

const tool = createTool({
	name: "read_file",
	description: "Read a UTF-8 text file from the workspace.",
	inputSchema: {
		type: "object",
		properties: { path: { type: "string" } },
		required: ["path"],
	},
	execute: async (input: Record<string, unknown>) => ({ output: `content-of:${String(input.path)}` }),
})

const model = gateway.createAgentModel(
	{ providerId: "minimax", modelId: "MiniMax-M3.1-Flash" },
	{ reasoning: { enabled: true, effort: "low" } },
)

const runtime = createAgentRuntime({
	model,
	tools: [tool] as never,
	systemPrompt: "You are an engineer. Use the read_file tool to read a file.",
	sessionId: `ka01-probe-${Date.now()}`,
	maxIterations: 4,
	toolPolicies: { read_file: { autoApprove: true } },
})

const result = await runtime.run("Read the file NOTES.md using the read_file tool.")

writeFileSync(
	OUT,
	`${JSON.stringify(
		{
			status: result.status,
			iterations: result.iterations,
			outputText: (result.outputText ?? "").slice(0, 3000),
			requestTools: capturedRequest?.tools,
			requestToolChoice: capturedRequest?.tool_choice,
			requestModel: capturedRequest?.model,
			requestMaxTokens: capturedRequest?.max_tokens,
			requestOutputConfig: capturedRequest?.output_config,
			requestThinking: capturedRequest?.thinking,
			rawResponse: capturedResponse,
		},
		null,
		2,
	)}\n`,
	"utf8",
)
console.log("wrote", OUT)
