/**
 * ACT-CLINEMM-OPD-02-C10 — typed OPD02 composed proof receipt binding.
 *
 * A narrow, INDEPENDENT typed parser/validator for the bounded OPD02 C10
 * composed campaign receipt (schema `OPD02C10_COMPOSED_PROOF_RECEIPT`, v1.0.0).
 *
 * It derives acceptance from the receipt's recorded STRUCTURE, the ACTUAL
 * committed input bytes of the evaluated snapshot, and the ACTUAL confined
 * persisted artefacts (whose digests are recomputed here, never taken from the
 * receipt's own copy of the number). A top-level verdict string is never
 * sufficient: every load-bearing phase carries the concrete counts and the
 * confined artefact paths that this validator re-measures.
 *
 * It never writes the accepted index and never asserts CURRENT. A receipt that
 * a synthetic fixture can construct proves the SCHEMA and the LOGIC only — it is
 * not a qualification.
 */
import {
	OPD02_C10_COMPOSED_PHASE_ROSTER,
	OPD02_C10_COMPOSED_RECEIPT_SCHEMA,
	OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION,
	OPD02_C10_COMPOSED_SCOPE,
	OPD02_C10_COMPOSED_SOURCE_INPUTS,
	OPD02_C10_COMPOSED_SUBJECT_ID,
	OPD02_C10_FINAL_PHASE_ID,
} from "../verification/opd02c10.composed.roster.ts";
import type {
	ComposedProofParseOptions,
	ComposedProofParseOutcome,
	ComposedProofReason,
} from "./composed-proof-family.ts";

export const OPD02_C10_COMPOSED_BINDING_KIND = "opd02c10-composed-proof-receipt" as const;

const SHA = /^[0-9a-f]{64}$/;
const HEX40 = /^[0-9a-f]{40}$/;

/** The exact frozen rosters this family's phases must report. */
export const OPD02_C10_REQUIRED_COUNTS = {
	policyRows: 56,
	policyFields: 137,
	strictRows: 19,
	semanticRows: 12,
	wrapperRows: 9,
	additiveRows: 28,
	driftArms: 14,
	proofMutants: 12,
	adverseModules: 21,
	executableClasses: 10,
} as const;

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

/** Recomputed confined-artefact check: the recorded digest must equal the
 * ACTUAL bytes on disk, and the recorded byte count must equal the real length. */
function checkArtefact(
	options: ComposedProofParseOptions,
	recorded: Record<string, string>,
	key: string,
	reasons: ComposedProofReason[],
): void {
	const path = recorded[`${key}.path`];
	const digest = recorded[`${key}.sha256`];
	const bytes = recorded[`${key}.bytes`];
	if (path === undefined || digest === undefined || bytes === undefined) {
		reasons.push({ code: "OPD02C10_ARTEFACT_RECORD_MISSING", detail: key });
		return;
	}
	if (!SHA.test(digest)) {
		reasons.push({ code: "OPD02C10_ARTEFACT_DIGEST_MALFORMED", detail: `${key}:${digest}` });
		return;
	}
	if (!/^[0-9]+$/.test(bytes)) {
		reasons.push({ code: "OPD02C10_ARTEFACT_BYTES_MALFORMED", detail: `${key}:${bytes}` });
		return;
	}
	const actualDigest = options.evidence.sha256(path);
	if (actualDigest === null) {
		reasons.push({ code: "OPD02C10_ARTEFACT_NOT_IN_SNAPSHOT", detail: path });
		return;
	}
	if (actualDigest !== digest) {
		reasons.push({
			code: "OPD02C10_ARTEFACT_DIGEST_MISMATCH",
			detail: `${key}:${actualDigest}!=${digest}`,
		});
		return;
	}
	const text = options.evidence.readText(path);
	if (text === null) {
		reasons.push({ code: "OPD02C10_ARTEFACT_UNREADABLE", detail: path });
		return;
	}
	if (String(Buffer.byteLength(text, "utf8")) !== bytes) {
		reasons.push({
			code: "OPD02C10_ARTEFACT_BYTES_MISMATCH",
			detail: `${key}:${Buffer.byteLength(text, "utf8")}!=${bytes}`,
		});
	}
}

export function parseOpd02C10ComposedReceipt(
	text: string,
	options: ComposedProofParseOptions,
): ComposedProofParseOutcome {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return fail("OPD02C10_RECEIPT_MALFORMED");
	}
	if (json === null || typeof json !== "object" || Array.isArray(json)) {
		return fail("OPD02C10_RECEIPT_MALFORMED");
	}
	const o = json as Record<string, unknown>;
	if (o.schema !== OPD02_C10_COMPOSED_RECEIPT_SCHEMA) {
		return fail("OPD02C10_RECEIPT_SCHEMA_MISMATCH", String(o.schema));
	}
	const schemaVersion = typeof o.schemaVersion === "string" ? o.schemaVersion : null;
	if (schemaVersion !== OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION) {
		return fail("OPD02C10_RECEIPT_SCHEMA_VERSION_MISMATCH", String(o.schemaVersion));
	}
	if (o.subjectId !== OPD02_C10_COMPOSED_SUBJECT_ID) {
		return fail("OPD02C10_RECEIPT_SUBJECT_MISMATCH", String(o.subjectId));
	}
	if (o.scope !== OPD02_C10_COMPOSED_SCOPE) {
		return fail("OPD02C10_RECEIPT_SCOPE_MISMATCH", String(o.scope));
	}
	if (o.executionOwnerAct !== options.expectedExecutionOwnerAct) {
		return fail("OPD02C10_RECEIPT_OWNER_MISMATCH", String(o.executionOwnerAct));
	}
	const subject = o.executionSubject as { commit?: unknown; tree?: unknown } | undefined;
	const commit = typeof subject?.commit === "string" ? subject.commit : null;
	const tree = typeof subject?.tree === "string" ? subject.tree : null;
	if (commit === null || tree === null || !HEX40.test(commit) || !HEX40.test(tree)) {
		return fail("OPD02C10_RECEIPT_SUBJECT_PROVENANCE_MISSING");
	}
	if (
		options.expectedExecutionSubject !== null &&
		(commit !== options.expectedExecutionSubject.commit ||
			tree !== options.expectedExecutionSubject.tree)
	) {
		return fail("OPD02C10_RECEIPT_SUBJECT_PROVENANCE_MISMATCH", `${commit}/${tree}`);
	}
	const invocationRoot = typeof o.invocationRoot === "string" ? o.invocationRoot : null;
	const confined = options.confinedEvidenceRoot;
	if (invocationRoot === null) return fail("OPD02C10_INVOCATION_ROOT_MISSING");
	if (
		!invocationRoot.startsWith(`${confined}/`) ||
		invocationRoot.split("/").includes("..") ||
		invocationRoot === confined
	) {
		return fail("OPD02C10_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT", invocationRoot);
	}

	// ── the ORDERED phase roster: exact sequence, each clean ────────────────
	const phasesRaw = o.phases;
	if (!Array.isArray(phasesRaw)) return fail("OPD02C10_RECEIPT_PHASES_MISSING");
	if (phasesRaw.length !== OPD02_C10_COMPOSED_PHASE_ROSTER.length) {
		return fail(
			"OPD02C10_RECEIPT_PHASE_ROSTER_MISMATCH",
			`${phasesRaw.length}/${OPD02_C10_COMPOSED_PHASE_ROSTER.length}`,
		);
	}
	for (let i = 0; i < OPD02_C10_COMPOSED_PHASE_ROSTER.length; i += 1) {
		const p = phasesRaw[i] as { id?: unknown; exit?: unknown } | undefined;
		if (p?.id !== OPD02_C10_COMPOSED_PHASE_ROSTER[i]) {
			return fail("OPD02C10_RECEIPT_PHASE_ORDER_MISMATCH", String(p?.id));
		}
		if (p?.exit !== 0) {
			return fail("OPD02C10_RECEIPT_PHASE_NOT_CLEAN", `${String(p?.id)}:${String(p?.exit)}`);
		}
	}
	const finalPhase = o.finalPhase as { id?: unknown; exit?: unknown } | undefined;
	if (finalPhase?.id !== OPD02_C10_FINAL_PHASE_ID || finalPhase?.exit !== 0) {
		return fail("OPD02C10_RECEIPT_FINAL_PHASE_NOT_CLEAN", String(finalPhase?.id));
	}
	if (o.verdict !== "PASS") return fail("OPD02C10_RECEIPT_VERDICT_NOT_PASS", String(o.verdict));

	// ── the whole-file committed input closure, re-measured ─────────────────
	const recordedInputs = strMap(o.recordedInputs);
	if (recordedInputs === null) return fail("OPD02C10_RECEIPT_INPUTS_MISSING");
	for (const spec of OPD02_C10_COMPOSED_SOURCE_INPUTS) {
		const recorded = recordedInputs[spec.path];
		if (recorded === undefined || !SHA.test(recorded)) {
			return fail("OPD02C10_RECEIPT_INPUT_DIGEST_INVALID", spec.path);
		}
		const actual = options.evidence.sha256(spec.path);
		if (actual === null) {
			return fail("OPD02C10_RECEIPT_INPUT_NOT_IN_SNAPSHOT", spec.path);
		}
		if (actual !== recorded) {
			return fail("OPD02C10_RECEIPT_INPUT_DIGEST_MISMATCH", spec.path);
		}
	}
	const recordedTools = strMap(o.recordedTools);
	if (recordedTools === null) return fail("OPD02C10_RECEIPT_TOOLS_MISSING");
	const recordedPinnedEnv = strMap(o.recordedPinnedEnv);
	if (recordedPinnedEnv === null) return fail("OPD02C10_RECEIPT_PINNED_ENV_MISSING");

	// ── every load-bearing phase: recorded counts AND confined artefacts ────
	const recorded = strMap(o.recordedPhases);
	if (recorded === null) return fail("OPD02C10_RECEIPT_PHASE_EVIDENCE_MISSING");
	const reasons: ComposedProofReason[] = [];

	for (const [key, want] of [
		["correspondence.policyRows", OPD02_C10_REQUIRED_COUNTS.policyRows],
		["correspondence.policyFields", OPD02_C10_REQUIRED_COUNTS.policyFields],
		["correspondence.strictRows", OPD02_C10_REQUIRED_COUNTS.strictRows],
		["correspondence.semanticRows", OPD02_C10_REQUIRED_COUNTS.semanticRows],
		["correspondence.wrapperRows", OPD02_C10_REQUIRED_COUNTS.wrapperRows],
		["correspondence.additiveRows", OPD02_C10_REQUIRED_COUNTS.additiveRows],
		["drift.arms", OPD02_C10_REQUIRED_COUNTS.driftArms],
		["proofMutants.killed", OPD02_C10_REQUIRED_COUNTS.proofMutants],
		["adverse.rejected", OPD02_C10_REQUIRED_COUNTS.adverseModules],
		["executable.classes", OPD02_C10_REQUIRED_COUNTS.executableClasses],
	] as const) {
		if (recorded[key] !== String(want)) {
			reasons.push({
				code: "OPD02C10_PHASE_COUNT_MISMATCH",
				detail: `${key}:${recorded[key] ?? "absent"}!=${want}`,
			});
		}
	}

	// Confined artefacts: recompute the digest AND the byte count from real bytes.
	for (const key of [
		"correspondence.observedRaw",
		"correspondence.expectedPolicyRaw",
		"correspondence.expectedTransportRaw",
		"drift.receipt",
		"proof.verifyReceipt",
		"proof.auditReceipt",
		"proofMutants.receipt",
		"executable.receipt",
		"ctx.ownerReceipt",
		"native.gateReceipt",
	] as const) {
		checkArtefact(options, recorded, key, reasons);
	}

	// Clean-marker predicates that must be literally true.
	for (const key of [
		"correspondence.admitted",
		"correspondence.postDispatchReverifyClean",
		"drift.allPass",
		"drift.restoredGreen",
		"proof.everyFileVerified",
		"proof.everyFileAudited",
		"proof.assumptionClosureClean",
		"proofMutants.baselineClean",
		"proofMutants.hashesRestored",
		"executable.baselineGreen",
		"executable.hashesRestored",
		"ctx.ownerAdmitted",
		"native.scopedPass",
		"native.a02Admitted",
		"native.afvFresh",
	] as const) {
		if (recorded[key] !== "true") {
			reasons.push({
				code: "OPD02C10_PHASE_PREDICATE_NOT_CLEAN",
				detail: `${key}:${recorded[key] ?? "absent"}`,
			});
		}
	}

	// A 49-only / summary-shaped receipt is refused: the complete raw pair must
	// be bound (both expected raws and the observed raw), never a row subset.
	if (recorded["correspondence.rawPairComplete"] !== "true") {
		reasons.push({
			code: "OPD02C10_STRICT_RAW_PAIR_INCOMPLETE",
			detail: recorded["correspondence.rawPairComplete"] ?? "absent",
		});
	}
	// The independent validator itself must have been the executing final phase.
	if (finalPhase?.exit !== 0 || finalPhase?.id !== OPD02_C10_FINAL_PHASE_ID) {
		reasons.push({ code: "OPD02C10_FINAL_VALIDATOR_NOT_EXECUTED" });
	}

	if (reasons.length > 0) {
		return {
			parseError: reasons[0]!.code,
			acceptanceValid: false,
			acceptanceReasons: reasons,
			recordedInputs,
			recordedTools,
			recordedPinnedEnv,
			recordedSchemaVersion: schemaVersion,
			recordedToolPath: null,
			scopeExclusions: [],
			invocationRoot,
		};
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
		scopeExclusions: ["OPD02_C10_BOUNDED_SOURCE_QUALIFICATION_ONLY"],
		invocationRoot,
	};
}
