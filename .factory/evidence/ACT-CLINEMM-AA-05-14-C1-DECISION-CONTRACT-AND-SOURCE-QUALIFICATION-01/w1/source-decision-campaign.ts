/**
 * ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01
 * W1 — discriminating source-contract campaign (NO-SPAWN).
 *
 * Replays the five frozen M01..M05 occurrence payloads through the REAL
 * governing production seam:
 *   getCommandHostAuthorization -> resolveSessionHostAuthorization
 *     -> evaluateCommandToolApproval
 *          -> evaluateCommandPolicy          (canonical lattice)
 *          -> evaluateCommandRiskWithParser  (R5/V2 + opaque authority)
 *
 * Pure: no command spawned, no approval event forged, no policy input widened,
 * no state mutated. The five keys are NOT executed.
 *
 * Four contexts kept SEPARATE:
 *   C1_safe_only   (persisted base, executeSafeCommands=true)
 *   C2_manual      (executeSafeCommands=false)
 *   C3_task_all    (resolveSessionHostAuthorization(base,"all"))
 *   C4_task_all_parser_evidence (C3 + real MvdanShHelper parse evidence)
 *
 * Usage:
 *   bun source-decision-campaign.ts <messages.json> <globalState.json> <out.json>
 */
import * as crypto from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"

const REPO = path.resolve(import.meta.dir, "../../../..")
const [MESSAGES_PATH, GLOBAL_STATE_PATH, OUT_PATH] = process.argv.slice(2)
if (!MESSAGES_PATH || !GLOBAL_STATE_PATH || !OUT_PATH) {
	console.error("usage: bun source-decision-campaign.ts <messages.json> <globalState.json> <out.json>")
	process.exit(2)
}

type Block = { type?: string; id?: string; input?: unknown }
type Message = { content?: Block[] }

const trace = JSON.parse(fs.readFileSync(MESSAGES_PATH, "utf8")) as { messages: Message[] }
const globalState = JSON.parse(fs.readFileSync(GLOBAL_STATE_PATH, "utf8")) as {
	autoApprovalSettings?: unknown
	clineVersion?: string
}

/** Exact occurrence bindings frozen in AA-05-14 (verified bundle). */
const BINDINGS = [
	{ key: "M01", toolUseId: "chatcmpl-tool-a720c911e7364a61" },
	{ key: "M02", toolUseId: "chatcmpl-tool-bf8f5bf67a284bf6" },
	{ key: "M03", toolUseId: "chatcmpl-tool-b330bfad1a6c626f" },
	{ key: "M04", toolUseId: "chatcmpl-tool-bb2966184be1418f" },
	{ key: "M05", toolUseId: "chatcmpl-tool-94cd38b17980645f" },
] as const

function payloadFor(toolUseId: string): unknown {
	for (const m of trace.messages) {
		for (const b of m.content ?? []) {
			if (b?.type === "tool_use" && String(b.id) === toolUseId) return b.input
		}
	}
	throw new Error(`payload not found for ${toolUseId}`)
}

function digest(payload: unknown): string {
	return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex")
}

/** Minimal host-path redaction: never export the operator workspace location. */
function redact(text: string): string {
	return text
		.replace(/\/Volumes\/UserData\/Users\/[A-Za-z0-9._-]+/g, "<HOST_HOME>")
		.replace(/\/Users\/[A-Za-z0-9._-]+/g, "<HOST_HOME>")
		.replace(/\/private\/tmp\/[A-Za-z0-9._/-]+/g, "<HOST_TMP>")
}

// REAL production seam imports (source modules).
const toolPolicies = await import(path.join(REPO, "apps/vscode/src/sdk/sdk-tool-policies.ts"))
const sessionAuto = await import(path.join(REPO, "apps/vscode/src/sdk/session-auto-approval.ts"))
const parserHelper = await import(
	path.join(REPO, "sdk/packages/core/src/runtime/command-policy/parser-helper/runtime.ts")
)

const persisted = globalState.autoApprovalSettings as
	| { enabled?: boolean; actions?: { executeSafeCommands?: boolean; executeAllCommands?: boolean } }
	| undefined

const settingsSafeOnly = (persisted ?? {}) as never
const settingsManual = {
	...(persisted ?? {}),
	actions: { ...((persisted ?? {}) as { actions?: object }).actions, executeSafeCommands: false },
} as never

const baseSafeOnly = toolPolicies.getCommandHostAuthorization("execute_command", settingsSafeOnly)
const baseManual = toolPolicies.getCommandHostAuthorization("execute_command", settingsManual)

// Task-scoped ALL projection composed OVER the safe-only base.
const sessionAll = sessionAuto.resolveSessionHostAuthorization(baseSafeOnly, "all")

const HELPER_PATH = path.join(REPO, "apps/vscode/bin/parser-helper/darwin-arm64/cline-parser-helper")

type Row = {
	key: string
	tool_use_id: string
	context: string
	context_identity: string
	decision_kind: string | null
	decision_source: string | null
	decision_reason_redacted: string | null
	approved: boolean | null
	mandatory_seatbelt_execution: boolean | null
	evidence_completeness: string
	error?: string
}

const rows: Row[] = []
const contextAvailability: Array<{ key: string; context: string; available: boolean; reason: string }> = []

for (const { key, toolUseId } of BINDINGS) {
	const payload = payloadFor(toolUseId)
	const payloadDigest = digest(payload).slice(0, 16)

	// Real parser evidence for the exact payload (host-owned capability, PARSE ONLY).
	let parserEvidence: unknown = undefined
	let parseStatus: string | null = null
	let parseOk = false
	try {
		const helper = new parserHelper.MvdanShHelper({
			platform: "darwin-arm64",
			binaryPath: () => HELPER_PATH,
		})
		const parsed = (await helper.invoke(payload)) as { parseStatus?: string } | null
		parseStatus = parsed?.parseStatus ?? null
		parseOk = parsed !== null && parsed.parseStatus === "complete"
		parserEvidence = parsed ?? undefined
	} catch {
		parseStatus = null
		parseOk = false
	}

	const contexts = [
		{
			name: "C1_safe_only",
			identity: `mode=${(baseSafeOnly as { mode?: unknown }).mode}|persisted_executeSafeCommands=${persisted?.actions?.executeSafeCommands}`,
			auth: baseSafeOnly as unknown,
			parser: undefined as unknown,
			available: true,
			why: "available",
		},
		{
			name: "C2_manual",
			identity: `mode=${(baseManual as { mode?: unknown }).mode}|executeSafeCommands=false`,
			auth: baseManual as unknown,
			parser: undefined as unknown,
			available: true,
			why: "available",
		},
		{
			name: "C3_task_all",
			identity: sessionAll ? `mode=${(sessionAll as { mode?: unknown }).mode}|override=all` : "unavailable",
			auth: sessionAll as unknown,
			parser: undefined as unknown,
			available: sessionAll !== undefined,
			why: sessionAll ? "available" : "resolveSessionHostAuthorization(base,'all') returned undefined",
		},
		{
			name: "C4_task_all_parser_evidence",
			identity: sessionAll ? `mode=${(sessionAll as { mode?: unknown }).mode}|override=all|parser=${parseStatus}` : "unavailable",
			auth: sessionAll as unknown,
			parser: parserEvidence,
			available: sessionAll !== undefined && parseOk,
			why:
				sessionAll === undefined
					? "task-ALL unavailable"
					: parseOk
						? "available"
						: `parser evidence unavailable (parseStatus=${parseStatus})`,
		},
	]

	for (const ctx of contexts) {
		contextAvailability.push({ key, context: ctx.name, available: ctx.available, reason: ctx.why })
		if (!ctx.available) {
			rows.push({
				key,
				tool_use_id: toolUseId,
				context: ctx.name,
				context_identity: `${ctx.identity}|payload_digest=${payloadDigest}`,
				decision_kind: null,
				decision_source: null,
				decision_reason_redacted: null,
				approved: null,
				mandatory_seatbelt_execution: null,
				evidence_completeness: "CONTEXT_UNAVAILABLE",
			})
			continue
		}
		try {
			const evaluated = toolPolicies.evaluateCommandToolApproval(payload, ctx.auth as never, ctx.parser as never)
			rows.push({
				key,
				tool_use_id: toolUseId,
				context: ctx.name,
				context_identity: `${ctx.identity}|payload_digest=${payloadDigest}`,
				decision_kind: evaluated.decision?.kind ?? null,
				decision_source: evaluated.decision?.source ?? null,
				decision_reason_redacted:
					typeof evaluated.decision?.reason === "string" ? redact(evaluated.decision.reason) : null,
				approved: evaluated.approved ?? null,
				mandatory_seatbelt_execution: evaluated.mandatorySeatbeltExecution ?? null,
				evidence_completeness: "OBSERVED",
			})
		} catch (error) {
			rows.push({
				key,
				tool_use_id: toolUseId,
				context: ctx.name,
				context_identity: `${ctx.identity}|payload_digest=${payloadDigest}`,
				decision_kind: null,
				decision_source: null,
				decision_reason_redacted: redact(String(error)),
				approved: null,
				mandatory_seatbelt_execution: null,
				evidence_completeness: "EVALUATOR_THREW",
				error: redact(String(error)),
			})
		}
	}
}

const out = {
	schema: "aa0514c1.source-decision-campaign.v1",
	act_id: "ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01",
	observation_domain: "PRODUCTION_EVALUATOR_NO_SPAWN (no execution, no approval event, no policy widening)",
	governing_seam: {
		entry: "apps/vscode/src/sdk/sdk-tool-policies.ts:evaluateCommandToolApproval",
		host_authorization: "apps/vscode/src/sdk/sdk-tool-policies.ts:getCommandHostAuthorization",
		session_projection: "apps/vscode/src/sdk/session-auto-approval.ts:resolveSessionHostAuthorization",
		lattice: "sdk/packages/core/src/runtime/command-policy/command-policy.ts:evaluateCommandPolicy",
		r5_v2_layer: "sdk/packages/core/src/runtime/command-policy/command-risk.ts:evaluateCommandRiskWithParser",
	},
	host_observation_time_utc: new Date().toISOString(),
	persisted_settings_observed: {
		enabled: persisted?.enabled ?? null,
		executeSafeCommands: persisted?.actions?.executeSafeCommands ?? null,
		executeAllCommands: persisted?.actions?.executeAllCommands ?? null,
		note: "POST-incident observation of the operator dogfood globalState; not a proof of the incident-time setting",
	},
	cline_version_observed: globalState.clineVersion ?? null,
	parser_helper_present: fs.existsSync(HELPER_PATH),
	context_availability: contextAvailability,
	limitations: [
		"no command is spawned; this observes the CURRENT production decision, not a historical incident decision",
		"the task-ALL projection is the ephemeral session override composed over the persisted safe-only base",
		"parser evidence is context-valid only when MvdanShHelper parsed the exact payload with parseStatus=complete",
	],
	rows,
}

fs.writeFileSync(OUT_PATH, `${JSON.stringify(out, null, 1)}\n`, "utf8")
console.log(
	JSON.stringify(
		rows.map((r) => ({
			key: r.key,
			ctx: r.context,
			kind: r.decision_kind,
			source: r.decision_source,
			approved: r.approved,
		})),
		null,
		1,
	),
)
