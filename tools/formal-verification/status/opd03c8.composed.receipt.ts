/**
 * ACT-CLINEMM-OPD-03-C8 — typed OPD-03 full-native lifecycle qualification
 * composed proof receipt binding.
 *
 * A narrow, INDEPENDENT typed parser/validator for the C8 composed campaign
 * receipt (schema `OPD03C8_COMPOSED_PROOF_RECEIPT`, v1.0.0). Acceptance is
 * DERIVED from the receipt's own recorded structure against the family's frozen
 * declarations and the ACTUAL committed artifact bytes — never from a top-level
 * verdict, never from a receipt-supplied command, never from a claimed count,
 * and never from a self-rehashed envelope. It never writes the accepted index
 * and never asserts CURRENT.
 */
import {
	OPD03_C8_COMPOSED_PHASE_ROSTER,
	OPD03_C8_COMPOSED_RECEIPT_SCHEMA,
	OPD03_C8_COMPOSED_RECEIPT_SCHEMA_VERSION,
	OPD03_C8_COMPOSED_SCOPE,
	OPD03_C8_COMPOSED_SUBJECT_ID,
	OPD03_C8_E_IDS,
	OPD03_C8_E_SUBKEYS,
	OPD03_C8_E_SUBKEY_TOTAL,
	OPD03_C8_EXECUTABLE_MUTANT_IDS,
	OPD03_C8_FINAL_PHASE_ID,
	OPD03_C8_MUTATION_IDS,
	OPD03_C8_MUTATION_OBLIGATIONS,
	OPD03_C8_PHASE_EXPECTED_EXIT,
	OPD03_C8_PINNED_BUN_VERSION,
	OPD03_C8_PINNED_DAFNY_VERSION,
	OPD03_C8_PINNED_ELM_VERSION,
	OPD03_C8_PINNED_NODE_MAJOR,
	OPD03_C8_PINNED_Z3_KIND,
	OPD03_C8_PINNED_Z3_VERSION,
	OPD03_C8_PROOF_MUTANT_IDS,
	OPD03_C8_REQUIRED_INPUTS,
} from "../verification/opd03c8.composed.roster.ts";
import type {
	ComposedProofParseOptions,
	ComposedProofParseOutcome,
} from "./composed-proof-family.ts";

export const OPD03_C8_COMPOSED_BINDING_KIND =
	"opd03c8-composed-proof-receipt" as const;

const SHA = /^[0-9a-f]{64}$/;
const HEX40 = /^[0-9a-f]{40}$/;

/**
 * The EXACT operator-authorized pre-existing root-lint error identities (R4).
 * A conserved baseline may contain ONLY these, exactly, with no new or worsened
 * diagnostic. This is a frozen denominator, not a receipt-reported count.
 */
export interface Opd03C8LintErrorMessage {
	readonly path: string;
	readonly rule: string;
	readonly location: string;
	readonly fileSha256: string;
}

export const OPD03_C8_AUTHORIZED_ROOT_LINT_ERRORS: readonly Opd03C8LintErrorMessage[] =
	[
		{
			path: "sdk/packages/agents/src/agent-runtime.scaffold-ablation01.test.ts",
			rule: "lint/style/noRestrictedImports",
			location: "40:8",
			fileSha256:
				"ebc02fd140e943e5166b5169540748d18c84771439acbfe13cec5916844360bd",
		},
		{
			path: "sdk/packages/agents/src/agent-runtime.w-trace-built-artifact.test.ts",
			rule: "lint/suspicious/noControlCharactersInRegex",
			location: "158:38",
			fileSha256:
				"01ccf82cf7e15c9474b3322644b7bd9be0f16bff7f3d26d7f3c42205e3417d09",
		},
		{
			path: "sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts",
			rule: "lint/suspicious/noImplicitAnyLet",
			location: "506:9",
			fileSha256:
				"d3c6d5100e597dd0f5925097a0ee3b4078ad4f8df2d7cef2cb69b7090d949806",
		},
		{
			path: "sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts",
			rule: "lint/suspicious/noImplicitAnyLet",
			location: "617:10",
			fileSha256:
				"d3c6d5100e597dd0f5925097a0ee3b4078ad4f8df2d7cef2cb69b7090d949806",
		},
		{
			path: "sdk/packages/policy-host/scripts/run-isolation-witnesses.ts",
			rule: "lint/suspicious/useIterableCallbackReturn",
			location: "147:39",
			fileSha256:
				"24ec609c1db258ad5eddcbad33b73c45b742f2cc11793c4add3d077b261cc280",
		},
	] as const;

export const OPD03_C8_AUTHORIZED_ROOT_LINT_ERROR_COUNT =
	OPD03_C8_AUTHORIZED_ROOT_LINT_ERRORS.length;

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

/** Reject a path that is absolute, empty, escapes the root or is malformed.
 *  The frozen roster is the only admissible population. */
function isAdmissibleRepoPath(p: string): boolean {
	if (p.length === 0) return false;
	if (p.startsWith("/") || p.startsWith("~")) return false;
	const segments = p.split("/");
	if (segments.some((s) => s === "" || s === "." || s === "..")) return false;
	if (p.includes("\\")) return false;
	return true;
}

export function parseOpd03C8ComposedReceipt(
	text: string,
	options: ComposedProofParseOptions,
): ComposedProofParseOutcome {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return fail("OPD03C8_RECEIPT_MALFORMED");
	}
	if (json === null || typeof json !== "object" || Array.isArray(json)) {
		return fail("OPD03C8_RECEIPT_MALFORMED");
	}
	const o = json as Record<string, unknown>;

	// ---- identity --------------------------------------------------------
	if (o.schema !== OPD03_C8_COMPOSED_RECEIPT_SCHEMA) {
		return fail("OPD03C8_RECEIPT_SCHEMA_MISMATCH", String(o.schema));
	}
	const schemaVersion =
		typeof o.schemaVersion === "string" ? o.schemaVersion : null;
	if (schemaVersion !== OPD03_C8_COMPOSED_RECEIPT_SCHEMA_VERSION) {
		return fail(
			"OPD03C8_RECEIPT_SCHEMA_VERSION_MISMATCH",
			String(o.schemaVersion),
		);
	}
	if (o.subjectId !== OPD03_C8_COMPOSED_SUBJECT_ID) {
		return fail("OPD03C8_RECEIPT_SUBJECT_MISMATCH", String(o.subjectId));
	}
	if (o.scope !== OPD03_C8_COMPOSED_SCOPE) {
		return fail("OPD03C8_RECEIPT_SCOPE_MISMATCH", String(o.scope));
	}
	if (o.executionOwnerAct !== options.expectedExecutionOwnerAct) {
		return fail("OPD03C8_RECEIPT_OWNER_MISMATCH", String(o.executionOwnerAct));
	}

	// ---- execution provenance -------------------------------------------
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
		return fail("OPD03C8_RECEIPT_SUBJECT_PROVENANCE_MISSING");
	}
	if (
		options.expectedExecutionSubject !== null &&
		(commit !== options.expectedExecutionSubject.commit ||
			tree !== options.expectedExecutionSubject.tree)
	) {
		return fail(
			"OPD03C8_RECEIPT_SUBJECT_PROVENANCE_MISMATCH",
			`${commit}/${tree}`,
		);
	}

	// ---- invocation root confinement ------------------------------------
	const invocationRoot =
		typeof o.invocationRoot === "string" ? o.invocationRoot : null;
	const confined = options.confinedEvidenceRoot;
	if (invocationRoot === null) {
		return fail("OPD03C8_INVOCATION_ROOT_MISSING");
	}
	if (
		!invocationRoot.startsWith(`${confined}/`) ||
		invocationRoot.split("/").includes("..")
	) {
		return fail(
			"OPD03C8_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT",
			invocationRoot,
		);
	}

	// ---- ordered phase roster (order is part of the contract) -----------
	const phasesRaw = o.phases;
	if (!Array.isArray(phasesRaw)) {
		return fail("OPD03C8_RECEIPT_PHASES_MISSING");
	}
	if (phasesRaw.length !== OPD03_C8_COMPOSED_PHASE_ROSTER.length) {
		return fail("OPD03C8_RECEIPT_PHASE_ROSTER_MISMATCH");
	}
	for (let i = 0; i < OPD03_C8_COMPOSED_PHASE_ROSTER.length; i += 1) {
		const expectedId = OPD03_C8_COMPOSED_PHASE_ROSTER[i]!;
		const p = phasesRaw[i] as
			| { id?: unknown; exit?: unknown; executions?: unknown }
			| undefined;
		if (p?.id !== expectedId) {
			return fail(
				"OPD03C8_RECEIPT_PHASE_ROSTER_MISMATCH",
				`${String(p?.id)}!=${expectedId}`,
			);
		}
		if (p?.exit !== OPD03_C8_PHASE_EXPECTED_EXIT[expectedId]) {
			return fail(
				"OPD03C8_RECEIPT_PHASE_NOT_CLEAN",
				`${expectedId}:${String(p?.exit)}`,
			);
		}
		// A phase cannot be clean while a required child never executed.
		if (
			typeof p?.executions !== "number" ||
			!Number.isInteger(p.executions) ||
			p.executions <= 0
		) {
			return fail(
				"OPD03C8_RECEIPT_PHASE_NOT_EXECUTED",
				`${expectedId}:${String(p?.executions)}`,
			);
		}
	}
	const finalPhase = o.finalPhase as
		| { id?: unknown; exit?: unknown }
		| undefined;
	if (finalPhase?.id !== OPD03_C8_FINAL_PHASE_ID || finalPhase?.exit !== 0) {
		return fail(
			"OPD03C8_RECEIPT_FINAL_PHASE_NOT_CLEAN",
			String(finalPhase?.id),
		);
	}

	// ---- frozen whole-file required input closure -----------------------
	const recordedInputs = strMap(o.recordedInputs);
	if (recordedInputs === null) {
		return fail("OPD03C8_RECEIPT_INPUTS_MISSING");
	}
	const recordedRoles = strMap(o.recordedInputRoles);
	if (recordedRoles === null) {
		return fail("OPD03C8_RECEIPT_INPUT_ROLES_MISSING");
	}
	const requiredByPath = new Map(
		OPD03_C8_REQUIRED_INPUTS.map((s) => [s.path, s.role] as const),
	);
	for (const spec of OPD03_C8_REQUIRED_INPUTS) {
		// MISSING required file, malformed path, wrong role, forged digest and
		// snapshot drift are all refused independently of any claimed verdict.
		if (!isAdmissibleRepoPath(spec.path)) {
			return fail("OPD03C8_RECEIPT_INPUT_PATH_MALFORMED", spec.path);
		}
		const recorded = recordedInputs[spec.path];
		if (recorded === undefined || !SHA.test(recorded)) {
			return fail("OPD03C8_RECEIPT_INPUT_DIGEST_INVALID", spec.path);
		}
		if (recordedRoles[spec.path] !== spec.role) {
			return fail(
				"OPD03C8_RECEIPT_INPUT_ROLE_MISMATCH",
				`${spec.path}:${String(recordedRoles[spec.path])}`,
			);
		}
		const actual = options.evidence.sha256(spec.path);
		if (actual === null) {
			return fail("OPD03C8_RECEIPT_INPUT_NOT_IN_SNAPSHOT", spec.path);
		}
		if (actual !== recorded) {
			return fail("OPD03C8_RECEIPT_INPUT_DIGEST_MISMATCH", spec.path);
		}
	}
	// EXTRA / foreign entry: an augmented roster cannot widen the denominator.
	for (const path of Object.keys(recordedInputs)) {
		if (!requiredByPath.has(path)) {
			return fail("OPD03C8_RECEIPT_INPUT_FOREIGN", path);
		}
	}
	for (const path of Object.keys(recordedRoles)) {
		if (!requiredByPath.has(path)) {
			return fail("OPD03C8_RECEIPT_INPUT_ROLE_FOREIGN", path);
		}
	}

	// ---- effective tool pins --------------------------------------------
	const recordedTools = strMap(o.recordedTools);
	if (recordedTools === null) {
		return fail("OPD03C8_RECEIPT_TOOLS_MISSING");
	}
	const recordedPinnedEnv = strMap(o.recordedPinnedEnv);
	if (recordedPinnedEnv === null) {
		return fail("OPD03C8_RECEIPT_PINNED_ENV_MISSING");
	}
	if (recordedTools["dafny"] !== OPD03_C8_PINNED_DAFNY_VERSION) {
		return fail(
			"OPD03C8_RECEIPT_DAFNY_PIN_MISMATCH",
			String(recordedTools["dafny"]),
		);
	}
	if (recordedTools["solver_version"] !== OPD03_C8_PINNED_Z3_VERSION) {
		return fail(
			"OPD03C8_RECEIPT_SOLVER_VERSION_MISMATCH",
			String(recordedTools["solver_version"]),
		);
	}
	if (recordedTools["solver_kind"] !== OPD03_C8_PINNED_Z3_KIND) {
		return fail(
			"OPD03C8_RECEIPT_SOLVER_KIND_MISMATCH",
			String(recordedTools["solver_kind"]),
		);
	}
	if (recordedTools["elm"] !== OPD03_C8_PINNED_ELM_VERSION) {
		return fail(
			"OPD03C8_RECEIPT_ELM_PIN_MISMATCH",
			String(recordedTools["elm"]),
		);
	}
	if (recordedTools["bun"] !== OPD03_C8_PINNED_BUN_VERSION) {
		return fail(
			"OPD03C8_RECEIPT_BUN_PIN_MISMATCH",
			String(recordedTools["bun"]),
		);
	}
	if (recordedTools["node_major"] !== String(OPD03_C8_PINNED_NODE_MAJOR)) {
		return fail(
			"OPD03C8_RECEIPT_NODE_MAJOR_MISMATCH",
			String(recordedTools["node_major"]),
		);
	}

	// ---- derived payload acceptance (E, M, proof, correspondence, gates) -
	const payload = validateComposedPayload(o, recordedTools);
	if (payload !== null) {
		return fail(payload.code, payload.detail);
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

interface PayloadFailure {
	readonly code: string;
	readonly detail?: string;
}

/**
 * DERIVED acceptance of the measured payload. Every branch is a fail-closed
 * refusal; a null return means every measured requirement was satisfied. No
 * top-level verdict string is consulted.
 */
function validateComposedPayload(
	o: Record<string, unknown>,
	_recordedTools: Record<string, string>,
): PayloadFailure | null {
	// ---- E01-E26: exact frozen IDs, exact frozen subkeys, each once --------
	const eRoster = o.eRoster;
	if (!Array.isArray(eRoster)) {
		return { code: "OPD03C8_RECEIPT_E_ROSTER_MISSING" };
	}
	if (eRoster.length !== OPD03_C8_E_IDS.length) {
		return {
			code: "OPD03C8_RECEIPT_E_ROSTER_SIZE_MISMATCH",
			detail: `${eRoster.length}!=${OPD03_C8_E_IDS.length}`,
		};
	}
	const seenE = new Map<string, readonly unknown[]>();
	for (const row of eRoster) {
		const r = row as { id?: unknown; subkeys?: unknown };
		const id = typeof r.id === "string" ? r.id : null;
		if (id === null || !OPD03_C8_E_IDS.includes(id)) {
			return {
				code: "OPD03C8_RECEIPT_E_ROW_FOREIGN",
				detail: String(r.id),
			};
		}
		if (seenE.has(id)) {
			return { code: "OPD03C8_RECEIPT_E_ROW_DUPLICATE", detail: id };
		}
		if (!Array.isArray(r.subkeys)) {
			return { code: "OPD03C8_RECEIPT_E_SUBKEYS_MISSING", detail: id };
		}
		seenE.set(id, r.subkeys as readonly unknown[]);
	}
	for (const id of OPD03_C8_E_IDS) {
		const expected = OPD03_C8_E_SUBKEYS[id]!;
		const rows = seenE.get(id);
		if (rows === undefined) {
			return { code: "OPD03C8_RECEIPT_E_ROW_MISSING", detail: id };
		}
		if (rows.length !== expected.length) {
			return {
				code: "OPD03C8_RECEIPT_E_SUBKEY_SIZE_MISMATCH",
				detail: `${id}:${rows.length}!=${expected.length}`,
			};
		}
		const seenSubkey = new Set<string>();
		for (const raw of rows) {
			const s = raw as {
				key?: unknown;
				observed?: unknown;
				evidenceClass?: unknown;
			};
			const key = typeof s.key === "string" ? s.key : null;
			if (key === null || !expected.includes(key)) {
				return {
					code: "OPD03C8_RECEIPT_E_SUBKEY_FOREIGN",
					detail: `${id}:${String(s.key)}`,
				};
			}
			if (seenSubkey.has(key)) {
				return {
					code: "OPD03C8_RECEIPT_E_SUBKEY_DUPLICATE",
					detail: `${id}:${key}`,
				};
			}
			seenSubkey.add(key);
			// A subkey that was not actually observed/executed cannot count, and
			// a static roster string is never an execution result.
			if (s.observed !== true) {
				return {
					code: "OPD03C8_RECEIPT_E_SUBKEY_NOT_OBSERVED",
					detail: `${id}:${key}`,
				};
			}
			if (
				s.evidenceClass !== "REAL_SEAM" &&
				s.evidenceClass !== "SYNTHETIC_FIXTURE"
			) {
				return {
					code: "OPD03C8_RECEIPT_E_EVIDENCE_CLASS_INVALID",
					detail: `${id}:${key}:${String(s.evidenceClass)}`,
				};
			}
		}
		for (const key of expected) {
			if (!seenSubkey.has(key)) {
				return {
					code: "OPD03C8_RECEIPT_E_SUBKEY_MISSING",
					detail: `${id}:${key}`,
				};
			}
		}
	}
	const declaredSubkeyTotal = [...seenE.values()].reduce(
		(n, rows) => n + rows.length,
		0,
	);
	if (declaredSubkeyTotal !== OPD03_C8_E_SUBKEY_TOTAL) {
		return {
			code: "OPD03C8_RECEIPT_E_SUBKEY_TOTAL_MISMATCH",
			detail: `${declaredSubkeyTotal}!=${OPD03_C8_E_SUBKEY_TOTAL}`,
		};
	}

	// ---- M01-M24: intended semantic rejection, zero survivors --------------
	const mutants = o.mutants;
	if (!Array.isArray(mutants)) {
		return { code: "OPD03C8_RECEIPT_MUTANTS_MISSING" };
	}
	if (mutants.length !== OPD03_C8_MUTATION_IDS.length) {
		return {
			code: "OPD03C8_RECEIPT_MUTANT_SIZE_MISMATCH",
			detail: `${mutants.length}!=${OPD03_C8_MUTATION_IDS.length}`,
		};
	}
	const seenM = new Set<string>();
	for (const raw of mutants) {
		const m = raw as {
			id?: unknown;
			obligation?: unknown;
			rejected?: unknown;
			cause?: unknown;
			restored?: unknown;
			layer?: unknown;
		};
		const id = typeof m.id === "string" ? m.id : null;
		if (id === null || !OPD03_C8_MUTATION_IDS.includes(id)) {
			return {
				code: "OPD03C8_RECEIPT_MUTANT_FOREIGN",
				detail: String(m.id),
			};
		}
		if (seenM.has(id)) {
			return { code: "OPD03C8_RECEIPT_MUTANT_DUPLICATE", detail: id };
		}
		seenM.add(id);
		if (m.obligation !== OPD03_C8_MUTATION_OBLIGATIONS[id]) {
			return {
				code: "OPD03C8_RECEIPT_MUTANT_WRONG_OBLIGATION",
				detail: `${id}:${String(m.obligation)}`,
			};
		}
		const expectedLayer = OPD03_C8_PROOF_MUTANT_IDS.includes(id)
			? "proof"
			: "executable";
		if (m.layer !== expectedLayer) {
			return {
				code: "OPD03C8_RECEIPT_MUTANT_LAYER_MISMATCH",
				detail: `${id}:${String(m.layer)}`,
			};
		}
		if (m.rejected !== true) {
			return { code: "OPD03C8_RECEIPT_MUTANT_SURVIVOR", detail: id };
		}
		// A parse/compiler/infrastructure-only failure is not a semantic kill.
		if (m.cause !== "semantic") {
			return {
				code: "OPD03C8_RECEIPT_MUTANT_CAUSE_NOT_SEMANTIC",
				detail: `${id}:${String(m.cause)}`,
			};
		}
		if (m.restored !== true) {
			return {
				code: "OPD03C8_RECEIPT_MUTANT_NOT_RESTORED",
				detail: id,
			};
		}
	}
	for (const id of OPD03_C8_MUTATION_IDS) {
		if (!seenM.has(id)) {
			return { code: "OPD03C8_RECEIPT_MUTANT_MISSING", detail: id };
		}
	}
	const executableCount = [...seenM].filter((id) =>
		OPD03_C8_EXECUTABLE_MUTANT_IDS.includes(id),
	).length;
	if (executableCount !== OPD03_C8_EXECUTABLE_MUTANT_IDS.length) {
		return {
			code: "OPD03C8_RECEIPT_MUTANT_EXECUTABLE_POPULATION_MISMATCH",
			detail: `${executableCount}!=${OPD03_C8_EXECUTABLE_MUTANT_IDS.length}`,
		};
	}

	return validateMeasuredPhases(o);
}

/**
 * DERIVED acceptance of the independent measured phases: pinned Dafny
 * verify/audit, compiled-oracle correspondence, gate receipts (including the
 * operator-authorized R4 root-lint conservation outcome) and the
 * committed/regenerated/actually-loaded compiled artifact identity.
 */
function validateMeasuredPhases(
	o: Record<string, unknown>,
): PayloadFailure | null {
	// ---- pinned Dafny verify + audit --------------------------------------
	const dafny = o.dafny as
		| {
				verify?: { subcommand?: unknown; exit?: unknown; errors?: unknown };
				audit?: { subcommand?: unknown; exit?: unknown; findings?: unknown };
		  }
		| undefined;
	if (dafny === undefined || dafny === null || typeof dafny !== "object") {
		return { code: "OPD03C8_RECEIPT_DAFNY_EVIDENCE_MISSING" };
	}
	if (dafny.verify?.subcommand !== "dafny verify") {
		return {
			code: "OPD03C8_RECEIPT_DAFNY_VERIFY_INVOCATION_NOT_PROVEN",
			detail: String(dafny.verify?.subcommand),
		};
	}
	if (dafny.verify.exit !== 0) {
		return {
			code: "OPD03C8_RECEIPT_DAFNY_VERIFY_EXIT_NOT_CLEAN",
			detail: String(dafny.verify.exit),
		};
	}
	if (dafny.verify.errors !== 0) {
		return {
			code: "OPD03C8_RECEIPT_DAFNY_VERIFY_ERRORS_NOT_ZERO",
			detail: String(dafny.verify.errors),
		};
	}
	if (dafny.audit?.subcommand !== "dafny audit") {
		return {
			code: "OPD03C8_RECEIPT_DAFNY_AUDIT_INVOCATION_NOT_PROVEN",
			detail: String(dafny.audit?.subcommand),
		};
	}
	if (dafny.audit.exit !== 0) {
		return {
			code: "OPD03C8_RECEIPT_DAFNY_AUDIT_EXIT_NOT_CLEAN",
			detail: String(dafny.audit.exit),
		};
	}
	if (dafny.audit.findings !== 0) {
		return {
			code: "OPD03C8_RECEIPT_DAFNY_AUDIT_FINDINGS_NOT_ZERO",
			detail: String(dafny.audit.findings),
		};
	}

	// ---- compiled oracle correspondence ----------------------------------
	const corr = o.correspondence as
		| {
				compiledRows?: unknown;
				productionRows?: unknown;
				comparatorControls?: unknown;
				divergences?: unknown;
		  }
		| undefined;
	if (corr === undefined || corr === null || typeof corr !== "object") {
		return { code: "OPD03C8_RECEIPT_CORRESPONDENCE_MISSING" };
	}
	if (corr.compiledRows !== 102) {
		return {
			code: "OPD03C8_RECEIPT_CORRESPONDENCE_COMPILED_ROWS_MISMATCH",
			detail: String(corr.compiledRows),
		};
	}
	if (corr.productionRows !== 30) {
		return {
			code: "OPD03C8_RECEIPT_CORRESPONDENCE_PRODUCTION_ROWS_MISMATCH",
			detail: String(corr.productionRows),
		};
	}
	if (corr.comparatorControls !== 32) {
		return {
			code: "OPD03C8_RECEIPT_CORRESPONDENCE_CONTROLS_MISMATCH",
			detail: String(corr.comparatorControls),
		};
	}
	if (corr.divergences !== 0) {
		return {
			code: "OPD03C8_RECEIPT_CORRESPONDENCE_DIVERGENCE",
			detail: String(corr.divergences),
		};
	}

	return validateGatesAndArtifact(o);
}

/**
 * DERIVED acceptance of the gate receipts, the operator-authorized R4 root-lint
 * conservation outcome and the committed/regenerated/actually-loaded artifact
 * identity.
 */
function validateGatesAndArtifact(
	o: Record<string, unknown>,
): PayloadFailure | null {
	const gates = o.gates;
	if (!Array.isArray(gates) || gates.length === 0) {
		return { code: "OPD03C8_RECEIPT_GATES_MISSING" };
	}
	const seenGate = new Set<string>();
	let rootLintGateExit: unknown = null;
	for (const raw of gates) {
		const g = raw as { id?: unknown; exit?: unknown };
		const id = typeof g.id === "string" ? g.id : null;
		if (id === null || id.length === 0) {
			return { code: "OPD03C8_RECEIPT_GATE_ID_INVALID" };
		}
		if (seenGate.has(id)) {
			return { code: "OPD03C8_RECEIPT_GATE_DUPLICATE", detail: id };
		}
		seenGate.add(id);
		if (id === "root-lint") {
			// The ONLY gate permitted a nonzero exit — and only through the
			// typed R4 conservation class validated below.
			rootLintGateExit = g.exit;
			continue;
		}
		if (g.exit !== 0) {
			return {
				code: "OPD03C8_RECEIPT_GATE_NOT_CLEAN",
				detail: `${id}:${String(g.exit)}`,
			};
		}
	}

	const rootLint = o.rootLint as
		| {
				disposition?: unknown;
				rawExit?: unknown;
				errors?: unknown;
				newOrWorsened?: unknown;
				truncated?: unknown;
		  }
		| undefined;
	if (
		rootLint === undefined ||
		rootLint === null ||
		typeof rootLint !== "object"
	) {
		return { code: "OPD03C8_RECEIPT_ROOT_LINT_MISSING" };
	}
	if (rootLint.truncated !== false) {
		return { code: "OPD03C8_RECEIPT_ROOT_LINT_TRUNCATED" };
	}
	if (rootLint.newOrWorsened !== 0) {
		return {
			code: "OPD03C8_RECEIPT_ROOT_LINT_NEW_OR_WORSENED",
			detail: String(rootLint.newOrWorsened),
		};
	}
	if (!Array.isArray(rootLint.errors)) {
		return { code: "OPD03C8_RECEIPT_ROOT_LINT_ERRORS_MISSING" };
	}
	const observed = rootLint.errors as unknown[];

	if (rootLint.disposition === "PASS_CLEAN") {
		if (rootLint.rawExit !== 0 || observed.length !== 0) {
			return {
				code: "OPD03C8_RECEIPT_ROOT_LINT_PASS_CLEAN_CONTRADICTED",
				detail: `${String(rootLint.rawExit)}/${observed.length}`,
			};
		}
		if (rootLintGateExit !== null && rootLintGateExit !== 0) {
			return {
				code: "OPD03C8_RECEIPT_ROOT_LINT_GATE_EXIT_CONTRADICTION",
				detail: String(rootLintGateExit),
			};
		}
		return validateArtifactIdentity(o);
	}

	if (rootLint.disposition !== "BASELINE_LINT_CONSERVED") {
		return {
			code: "OPD03C8_RECEIPT_ROOT_LINT_DISPOSITION_INVALID",
			detail: String(rootLint.disposition),
		};
	}

	// The operator-authorized R4 class: raw exit 1 with EXACTLY the frozen
	// pre-existing error identities and nothing else. This is NOT a PASS.
	if (rootLint.rawExit !== 1) {
		return {
			code: "OPD03C8_RECEIPT_ROOT_LINT_CONSERVED_EXIT_INVALID",
			detail: String(rootLint.rawExit),
		};
	}
	if (rootLintGateExit !== null && rootLintGateExit !== 1) {
		return {
			code: "OPD03C8_RECEIPT_ROOT_LINT_GATE_EXIT_CONTRADICTION",
			detail: String(rootLintGateExit),
		};
	}
	if (observed.length !== OPD03_C8_AUTHORIZED_ROOT_LINT_ERROR_COUNT) {
		return {
			code: "OPD03C8_RECEIPT_ROOT_LINT_ERROR_COUNT_MISMATCH",
			detail: `${observed.length}!=${OPD03_C8_AUTHORIZED_ROOT_LINT_ERROR_COUNT}`,
		};
	}
	const remaining = [...OPD03_C8_AUTHORIZED_ROOT_LINT_ERRORS];
	for (const raw of observed) {
		const e = raw as {
			path?: unknown;
			rule?: unknown;
			location?: unknown;
			fileSha256?: unknown;
		};
		const idx = remaining.findIndex(
			(a) =>
				a.path === e.path &&
				a.rule === e.rule &&
				a.location === e.location &&
				a.fileSha256 === e.fileSha256,
		);
		if (idx < 0) {
			return {
				code: "OPD03C8_RECEIPT_ROOT_LINT_DIAGNOSTIC_NOT_AUTHORIZED",
				detail: `${String(e.path)}:${String(e.rule)}:${String(e.location)}`,
			};
		}
		remaining.splice(idx, 1);
	}
	if (remaining.length !== 0) {
		return {
			code: "OPD03C8_RECEIPT_ROOT_LINT_AUTHORIZED_SET_INCOMPLETE",
			detail: String(remaining.length),
		};
	}
	return validateArtifactIdentity(o);
}

/**
 * The compiled pause-authority artifact must be bound THREE ways and agree:
 * the committed bytes, the independently regenerated bytes (pinned 0.19.2 clean
 * isolated build) and the bytes the real bridge ACTUALLY loaded. A sidecar alone
 * is never this proof, and the artifact is never omitted as "ignored".
 */
function validateArtifactIdentity(
	o: Record<string, unknown>,
): PayloadFailure | null {
	const artifact = o.artifact as
		| {
				committedSha256?: unknown;
				regeneratedSha256?: unknown;
				loadedSha256?: unknown;
				loadedPath?: unknown;
		  }
		| undefined;
	if (
		artifact === undefined ||
		artifact === null ||
		typeof artifact !== "object"
	) {
		return { code: "OPD03C8_RECEIPT_ARTIFACT_IDENTITY_MISSING" };
	}
	for (const [key, value] of [
		["committedSha256", artifact.committedSha256],
		["regeneratedSha256", artifact.regeneratedSha256],
		["loadedSha256", artifact.loadedSha256],
	] as const) {
		if (typeof value !== "string" || !SHA.test(value)) {
			return {
				code: "OPD03C8_RECEIPT_ARTIFACT_DIGEST_MALFORMED",
				detail: key,
			};
		}
	}
	if (artifact.regeneratedSha256 !== artifact.committedSha256) {
		return {
			code: "OPD03C8_RECEIPT_ARTIFACT_REGENERATION_DIVERGENCE",
			detail: `${String(artifact.regeneratedSha256)}!=${String(artifact.committedSha256)}`,
		};
	}
	if (artifact.loadedSha256 !== artifact.committedSha256) {
		return {
			code: "OPD03C8_RECEIPT_ARTIFACT_LOAD_DIVERGENCE",
			detail: `${String(artifact.loadedSha256)}!=${String(artifact.committedSha256)}`,
		};
	}
	if (
		typeof artifact.loadedPath === "string" &&
		!isAdmissibleRepoPath(artifact.loadedPath)
	) {
		return {
			code: "OPD03C8_RECEIPT_ARTIFACT_LOADED_PATH_MALFORMED",
			detail: artifact.loadedPath,
		};
	}
	return null;
}





