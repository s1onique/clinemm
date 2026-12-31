/**
 * ACT-CLINEMM-TDI-01-C3 — typed TDI composed proof receipt binding.
 *
 * A narrow, INDEPENDENT typed parser/validator for the bounded TDI composed
 * campaign receipt (schema `TDI01C3_COMPOSED_PROOF_RECEIPT`, v1.0.0). It derives
 * acceptance from the receipt's own recorded structure and the ACTUAL committed
 * artifact bytes (recorded input digests must equal the evaluated snapshot), not
 * from any top-level verdict. It never writes the accepted index and never
 * asserts CURRENT.
 */
import {
	TDI01_C3_COMPOSED_PHASE_ROSTER,
	TDI01_C3_COMPOSED_RECEIPT_SCHEMA,
	TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION,
	TDI01_C3_COMPOSED_SCOPE,
	TDI01_C3_COMPOSED_SOURCE_INPUTS,
	TDI01_C3_COMPOSED_SUBJECT_ID,
	TDI01_C3_FINAL_PHASE_ID,
} from "../verification/tdi01c3.composed.roster.ts";
import type {
	ComposedProofParseOptions,
	ComposedProofParseOutcome,
} from "./composed-proof-family.ts";

export const TDI01_C3_COMPOSED_BINDING_KIND =
	"tdi01c3-composed-proof-receipt" as const;

const SHA = /^[0-9a-f]{64}$/;
const HEX40 = /^[0-9a-f]{40}$/;

function fail(code: string, detail?: string): ComposedProofParseOutcome {
	return {
		parseError: code,
		acceptanceValid: false,
		acceptanceReasons: [{ code, detail }],
		recordedInputs: {},
		recordedTools: {},
		recordedPinnedEnv: {},
		recordedSchemaVersion: null,
		recordedToolPath: null,
		scopeExclusions: [],
		invocationRoot: null,
	};
}

function strMap(v: unknown): Record<string, string> | null {
	if (v === null || typeof v !== "object" || Array.isArray(v)) return null;
	const out: Record<string, string> = {};
	for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
		if (typeof val !== "string" || val.length === 0) return null;
		out[k] = val;
	}
	return out;
}

export function parseTdi01C3ComposedReceipt(
	text: string,
	options: ComposedProofParseOptions,
): ComposedProofParseOutcome {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return fail("TDI01C3_RECEIPT_MALFORMED");
	}
	if (json === null || typeof json !== "object" || Array.isArray(json)) {
		return fail("TDI01C3_RECEIPT_MALFORMED");
	}
	const o = json as Record<string, unknown>;
	if (o.schema !== TDI01_C3_COMPOSED_RECEIPT_SCHEMA) {
		return fail("TDI01C3_RECEIPT_SCHEMA_MISMATCH", String(o.schema));
	}
	const schemaVersion =
		typeof o.schemaVersion === "string" ? o.schemaVersion : null;
	if (schemaVersion !== TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION) {
		return fail("TDI01C3_RECEIPT_SCHEMA_VERSION_MISMATCH", String(o.schemaVersion));
	}
	if (o.subjectId !== TDI01_C3_COMPOSED_SUBJECT_ID) {
		return fail("TDI01C3_RECEIPT_SUBJECT_MISMATCH", String(o.subjectId));
	}
	if (o.scope !== TDI01_C3_COMPOSED_SCOPE) {
		return fail("TDI01C3_RECEIPT_SCOPE_MISMATCH", String(o.scope));
	}
	if (o.executionOwnerAct !== options.expectedExecutionOwnerAct) {
		return fail("TDI01C3_RECEIPT_OWNER_MISMATCH", String(o.executionOwnerAct));
	}
	const subject = o.executionSubject as
		| { commit?: unknown; tree?: unknown }
		| undefined;
	const commit = typeof subject?.commit === "string" ? subject.commit : null;
	const tree = typeof subject?.tree === "string" ? subject.tree : null;
	if (
		commit === null ||
		tree === null ||
		!HEX40.test(commit) ||
		!HEX40.test(tree)
	) {
		return fail("TDI01C3_RECEIPT_SUBJECT_PROVENANCE_MISSING");
	}
	if (
		options.expectedExecutionSubject !== null &&
		(commit !== options.expectedExecutionSubject.commit ||
			tree !== options.expectedExecutionSubject.tree)
	) {
		return fail(
			"TDI01C3_RECEIPT_SUBJECT_PROVENANCE_MISMATCH",
			`${commit}/${tree}`,
		);
	}
	const invocationRoot =
		typeof o.invocationRoot === "string" ? o.invocationRoot : null;
	const confined = options.confinedEvidenceRoot;
	if (invocationRoot === null) return fail("TDI01C3_INVOCATION_ROOT_MISSING");
	if (
		!invocationRoot.startsWith(`${confined}/`) ||
		invocationRoot.split("/").includes("..")
	) {
		return fail("TDI01C3_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT", invocationRoot);
	}

	const phasesRaw = o.phases;
	if (!Array.isArray(phasesRaw)) return fail("TDI01C3_RECEIPT_PHASES_MISSING");
	if (phasesRaw.length !== TDI01_C3_COMPOSED_PHASE_ROSTER.length) {
		return fail("TDI01C3_RECEIPT_PHASE_ROSTER_MISMATCH");
	}
	for (let i = 0; i < TDI01_C3_COMPOSED_PHASE_ROSTER.length; i += 1) {
		const p = phasesRaw[i] as { id?: unknown; exit?: unknown } | undefined;
		if (p?.id !== TDI01_C3_COMPOSED_PHASE_ROSTER[i]) {
			return fail("TDI01C3_RECEIPT_PHASE_ROSTER_MISMATCH", String(p?.id));
		}
		if (p?.exit !== 0) {
			return fail("TDI01C3_RECEIPT_PHASE_NOT_CLEAN", `${p?.id}:${String(p?.exit)}`);
		}
	}
	const finalPhase = o.finalPhase as
		| { id?: unknown; exit?: unknown }
		| undefined;
	if (finalPhase?.id !== TDI01_C3_FINAL_PHASE_ID || finalPhase?.exit !== 0) {
		return fail("TDI01C3_RECEIPT_FINAL_PHASE_NOT_CLEAN", String(finalPhase?.id));
	}
	if (o.verdict !== "PASS") return fail("TDI01C3_RECEIPT_VERDICT_NOT_PASS");

	const recordedInputs = strMap(o.recordedInputs);
	if (recordedInputs === null) return fail("TDI01C3_RECEIPT_INPUTS_MISSING");
	for (const spec of TDI01_C3_COMPOSED_SOURCE_INPUTS) {
		const recorded = recordedInputs[spec.path];
		if (recorded === undefined || !SHA.test(recorded)) {
			return fail("TDI01C3_RECEIPT_INPUT_DIGEST_INVALID", spec.path);
		}
		const actual = options.evidence.sha256(spec.path);
		if (actual === null) {
			return fail("TDI01C3_RECEIPT_INPUT_NOT_IN_SNAPSHOT", spec.path);
		}
		if (actual !== recorded) {
			return fail("TDI01C3_RECEIPT_INPUT_DIGEST_MISMATCH", spec.path);
		}
	}
	const recordedTools = strMap(o.recordedTools);
	if (recordedTools === null) return fail("TDI01C3_RECEIPT_TOOLS_MISSING");
	const recordedPinnedEnv = strMap(o.recordedPinnedEnv);
	if (recordedPinnedEnv === null) return fail("TDI01C3_RECEIPT_PINNED_ENV_MISSING");

	// Q2 — GENUINE audit invocation evidence. A lexical clean marker is NOT
	// audit evidence: the receipt must carry the actual pinned `dafny audit`
	// subcommand invocation, exit and finding count for BOTH proof subjects.
	const recordedAudit = strMap(o.recordedAudit);
	if (recordedAudit === null) {
		return fail("TDI01C3_RECEIPT_AUDIT_EVIDENCE_MISSING");
	}
	if (recordedAudit["subcommand"] !== "dafny audit") {
		return fail(
			"TDI01C3_RECEIPT_AUDIT_INVOCATION_NOT_PROVEN",
			String(recordedAudit["subcommand"]),
		);
	}
	for (const [key, file] of [
		["model", "tdi01.toolchain-dependency-injection.dfy"],
		["harness", "tdi01.correspondence-harness.dfy"],
	] as const) {
		if (recordedAudit[`${key}.command`] !== `dafny audit ${file}`) {
			return fail(
				"TDI01C3_RECEIPT_AUDIT_COMMAND_MISMATCH",
				String(recordedAudit[`${key}.command`]),
			);
		}
		if (recordedAudit[`${key}.exit`] !== "0") {
			return fail(
				"TDI01C3_RECEIPT_AUDIT_EXIT_NOT_CLEAN",
				String(recordedAudit[`${key}.exit`]),
			);
		}
		if (recordedAudit[`${key}.findings`] !== "0") {
			return fail(
				"TDI01C3_RECEIPT_AUDIT_FINDINGS_NOT_ZERO",
				String(recordedAudit[`${key}.findings`]),
			);
		}
	}

	// Q2 — GENUINE paired mutation/restoration evidence.
	const recordedMutants = strMap(o.recordedMutants);
	if (recordedMutants === null) {
		return fail("TDI01C3_RECEIPT_MUTANT_EVIDENCE_MISSING");
	}
	if (recordedMutants["exit"] !== "0") {
		return fail(
			"TDI01C3_RECEIPT_MUTANT_EXIT_NOT_CLEAN",
			String(recordedMutants["exit"]),
		);
	}
	if (
		recordedMutants["allKilled"] !== "true" ||
		recordedMutants["hashesRestored"] !== "true" ||
		recordedMutants["baselineGreen"] !== "true"
	) {
		return fail(
			"TDI01C3_RECEIPT_MUTANT_RESULT_NOT_CLEAN",
			`${String(recordedMutants["allKilled"])}/${String(recordedMutants["hashesRestored"])}/${String(recordedMutants["baselineGreen"])}`,
		);
	}
	const killPair = /^([1-9]\d*)\/([1-9]\d*)$/;
	const modelKills = killPair.exec(recordedMutants["modelKills"] ?? "");
	const prodKills = killPair.exec(recordedMutants["productionKills"] ?? "");
	if (
		modelKills === null ||
		prodKills === null ||
		modelKills[1] !== modelKills[2] ||
		prodKills[1] !== prodKills[2]
	) {
		return fail(
			"TDI01C3_RECEIPT_MUTANT_KILLS_INCOMPLETE",
			`${String(recordedMutants["modelKills"])}/${String(recordedMutants["productionKills"])}`,
		);
	}

	return {
		parseError: null,
		acceptanceValid: true,
		acceptanceReasons: [],
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
		recordedSchemaVersion: schemaVersion,
		recordedToolPath: null,
		scopeExclusions: [],
		invocationRoot,
	};
}
