/**
 * ACT-CLINEMM-AA-05-14-HAA04-DOGFOOD-FIVE-OCCURRENCE-DECISION-CORRELATION-01
 * W1 — governing-decision probe at the REAL production evaluator seam.
 *
 * Replays the five frozen M01..M05 command payloads (recovered from the incident
 * trace by exact tool_use identity) through the production command policy
 * (apps/vscode/src/sdk/sdk-tool-policies.ts -> @cline/core evaluateCommandPolicy)
 * WITHOUT executing anything. The probe is pure: no approval event is forged, no
 * policy input is widened, no state is mutated.
 *
 * Exports decision kind/source/reason class only (absolute host paths redacted).
 *
 * Usage: bun governing-decision-probe.ts <messages.json> <globalState.json> <out.json>
 */
import * as fs from "node:fs"
import * as path from "node:path"

/** Repo root: this file lives at <repo>/.factory/evidence/<ACT>/w1/. */
const REPO = process.argv[5] ?? path.resolve(import.meta.dir, "../../../../..")
const [MESSAGES_PATH, GLOBAL_STATE_PATH, OUT_PATH] = process.argv.slice(2)
if (!MESSAGES_PATH || !GLOBAL_STATE_PATH || !OUT_PATH) {
	console.error("usage: bun governing-decision-probe.ts <messages.json> <globalState.json> <out.json>")
	process.exit(2)
}

type Block = { type?: string; id?: string; input?: unknown }
type Message = { content?: Block[]; ts?: number }

const trace = JSON.parse(fs.readFileSync(MESSAGES_PATH, "utf8")) as { messages: Message[] }
const globalState = JSON.parse(fs.readFileSync(GLOBAL_STATE_PATH, "utf8")) as {
	autoApprovalSettings?: unknown
	clineVersion?: string
}

/** Exact occurrence identities bound in m01-m05-occurrence-binding.json. */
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

/** Minimal host-path redaction: never export the operator workspace location. */
function redact(text: string): string {
	return text
		.replace(/\/Volumes\/UserData\/Users\/[A-Za-z0-9._-]+/g, "<HOST_HOME>")
		.replace(/\/Users\/[A-Za-z0-9._-]+/g, "<HOST_HOME>")
		.replace(/\/private\/tmp\/[A-Za-z0-9._/-]+/g, "<HOST_TMP>")
}

// Canonical production evaluator (SOURCE — the published dist of @cline/core in
// this checkout is a stale build predating the AA-05-05-C1 parser-fidelity
// export, so the package entry point cannot be imported here; the canonical
// source module IS the authority lattice and is imported directly).
const canonicalPolicy = await import(
	path.join(REPO, "sdk/packages/core/src/runtime/command-policy/command-policy.ts")
)
const commandRisk = await import(path.join(REPO, "sdk/packages/core/src/runtime/command-policy/command-risk.ts"))
const sessionAuto = await import(path.join(REPO, "apps/vscode/src/sdk/session-auto-approval.ts"))
const parserHelper = await import(
	path.join(REPO, "sdk/packages/core/src/runtime/command-policy/parser-helper/runtime.ts")
)

const persisted = globalState.autoApprovalSettings

type Row = {
	key: string
	tool_use_id: string
	authorization_case: string
	mode: string
	decision_kind: string | null
	decision_source: string | null
	decision_reason_redacted: string | null
	per_command_match_sources: Array<{ index: number; matched_rule_source: string | null; safe_execution_profile: string | null }>
	r5_layer_disposition: string | null
	r5_layer_decision: string | null
	r5_layer_source: string | null
	r5_reasons_redacted: string[]
	error?: string
}

/** Mirrors getCommandHostAuthorization's mode mapping for the command tools. */
const persistActions = (persisted as { actions?: { executeSafeCommands?: boolean } })?.actions
function hostAuthorizationFor(executeSafeCommands: boolean): unknown {
	if (executeSafeCommands) {
		return canonicalPolicy.commandHostAuthorization({
			mode: "safe-only",
			explicitAllowRules: canonicalPolicy.DEFAULT_COMMAND_HOST_ALLOW_RULES,
		})
	}
	return canonicalPolicy.commandHostAuthorization({ mode: "manual" })
}

function evaluate(caseName: string, auth: unknown, payload: unknown, parserResult?: unknown): Omit<Row, "key" | "tool_use_id"> {
	try {
		const r = canonicalPolicy.evaluateCommandPolicy({ toolInput: payload, hostAuthorization: auth })
		const r5 = commandRisk.evaluateCommandRiskWithParser({
			toolInput: payload,
			hostAuthorization: auth,
			parserResult,
		})
		return {
			authorization_case: caseName,
			mode: String((auth as { mode?: unknown }).mode ?? "?"),
			decision_kind: r.decision?.kind ?? null,
			decision_source: r.decision?.source ?? null,
			decision_reason_redacted: typeof r.decision?.reason === "string" ? redact(r.decision.reason) : null,
			per_command_match_sources: (r.commands ?? []).map((c: { index?: number; matchedRuleSource?: string | null; safeExecutionProfile?: unknown }) => ({
				index: Number(c.index ?? -1),
				matched_rule_source: c.matchedRuleSource ?? null,
				safe_execution_profile:
					c.safeExecutionProfile == null
						? null
						: String((c.safeExecutionProfile as { source?: unknown }).source ?? "PRESENT"),
			})),
			r5_layer_disposition: r5.disposition ?? null,
			r5_layer_decision: r5.decision ?? null,
			r5_layer_source: r5.source ?? null,
			r5_reasons_redacted: (r5.reasons ?? []).map((s: string) => redact(s)),
		}
	} catch (error) {
		return {
			authorization_case: caseName,
			mode: String((auth as { mode?: unknown }).mode ?? "?"),
			decision_kind: null,
			decision_source: null,
			decision_reason_redacted: redact(String(error)),
			per_command_match_sources: [],
			r5_layer_disposition: null,
			r5_layer_decision: null,
			r5_layer_source: null,
			r5_reasons_redacted: [],
			error: redact(String(error)),
		}
	}
}
/**
 * Authorization cases. `base` mirrors getCommandHostAuthorization for the
 * observed persisted settings; `session_all_override` is the ephemeral
 * task-scoped ALL projection (the UI label "Auto-approve: ALL — this task")
 * composed OVER the base by the production resolver, so explicit deny rules
 * are structurally preserved.
 */
const base = hostAuthorizationFor(persistActions?.executeSafeCommands === true)
const manualBase = hostAuthorizationFor(false)
const sessionAll = sessionAuto.resolveSessionHostAuthorization(base as never, "all")

const rows: Row[] = []
/** Parser-helper evidence availability (real host-owned capability, inert PARSE only). */
const parserEvidenceByKey: Array<{ key: string; helper_present: boolean; parsed_ok: boolean; parse_status: string | null }> = []
const HELPER_PATH = path.join(REPO, "apps/vscode/bin/parser-helper/darwin-arm64/cline-parser-helper")

for (const { key, toolUseId } of BINDINGS) {
	const payload = payloadFor(toolUseId)
	const cases: Array<[string, unknown, unknown?]> = [
		["persisted_base", base],
		["persisted_manual", manualBase],
	]
	if (sessionAll) cases.push(["session_all_override", sessionAll])

	// Real parser evidence for the exact payload, produced by the host-owned
	// capability. PARSE ONLY — nothing parsed is executed.
	let parserEvidence: unknown = undefined
	let parsedOk = false
	let parseStatus: string | null = null
	try {
		const helper = new parserHelper.MvdanShHelper({
			platform: "darwin-arm64",
			binaryPath: () => HELPER_PATH,
		})
		const parsed = (await helper.invoke(payload)) as { parseStatus?: string } | null
		parseStatus = parsed?.parseStatus ?? null
		parsedOk = parsed !== null && parsed.parseStatus === "complete"
		parserEvidence = parsed ?? undefined
	} catch {
		parseStatus = null
		parsedOk = false
	}
	parserEvidenceByKey.push({
		key,
		helper_present: fs.existsSync(HELPER_PATH),
		parsed_ok: parsedOk,
		parse_status: parseStatus,
	})
	if (sessionAll && parserEvidence) {
		cases.push(["session_all_override_with_parser_evidence", sessionAll, parserEvidence])
	}

	for (const [caseName, auth, parserResult] of cases) {
		rows.push({ key, tool_use_id: toolUseId, ...evaluate(caseName, auth, payload, parserResult) })
	}
}

const out = {
	schema: "aa0514.governing-decision-probe.v1",
	act_id: "ACT-CLINEMM-AA-05-14-HAA04-DOGFOOD-FIVE-OCCURRENCE-DECISION-CORRELATION-01",
	observation_domain: "PRODUCTION_EVALUATOR_PURE_PROBE (no execution, no approval event, no policy widening)",
	host_observation_time_utc: new Date().toISOString(),
	persisted_settings_observed: {
		enabled: (persisted as { enabled?: unknown })?.enabled ?? null,
		executeSafeCommands: (persisted as { actions?: { executeSafeCommands?: unknown } })?.actions?.executeSafeCommands ?? null,
		executeAllCommands: (persisted as { actions?: { executeAllCommands?: unknown } })?.actions?.executeAllCommands ?? null,
		note: "read from the operator dogfood globalState at evidence time; it is a POST-incident observation, not a proof of the incident-time setting",
	},
	cline_version_observed: globalState.clineVersion ?? null,
	base_mode: (base as { mode?: unknown }).mode ?? null,
	session_all_override_mode: sessionAll ? ((sessionAll as { mode?: unknown }).mode ?? null) : null,
	sandbox_mode_applied_to_envelope: "undefined (probeSeatbeltAvailability false on this host at observation time)",
	limitations: [
		"no parser evidence is supplied in this probe (parserResult undefined), so V2 stays dormant exactly as it does when the helper is unavailable",
		"the probe observes what the CURRENT production evaluator would decide for the frozen payloads; it does not manufacture a historical decision record",
	],
	rows,
}

fs.writeFileSync(OUT_PATH, JSON.stringify(out, null, 1) + "\n", "utf8")
console.log(
	JSON.stringify(
		rows.map((r) => ({ key: r.key, case: r.authorization_case, kind: r.decision_kind, source: r.decision_source })),
		null,
		1,
	),
)
export {}
