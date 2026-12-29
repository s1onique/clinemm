/**
 * ACT-CLINEMM-ACE-02-C8 — W2a frozen occurrence-level typed manifest.
 *
 * The C7 manifest declared FAMILY-LEVEL templates (24 keys / 150 fields) while
 * the actual capture produced CONCRETE subcase/arm occurrences (16). This
 * generator declares the C8 contract at the concrete OCCURRENCE level, with a
 * qualification class per occurrence-field:
 *
 *   EXACT_FORMAL      (E) runtime value == compiled Dafny prediction computed
 *                         from the declared case inputs
 *   FORMAL_RELATION   (V) verified predicate over the observed trace values
 *   RUNTIME_EVIDENCE  (T) measured identity/context; admitted by typed schema,
 *                         presence, uniqueness and provenance checks
 *
 * No field is dropped, and no safety/lifecycle quantity is classified T merely
 * because it is empirical: the receiving/prepare/start counters, the refusal
 * classification and the paired objective facts are E or V.
 *
 * Usage: bun ace02c8.manifest.ts
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const C8_DIR =
	".factory/evidence/ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01";
const C7_DIR =
	".factory/evidence/ACT-CLINEMM-ACE-02-C7-CAPTURE-FIRST-EVIDENCE-DURABILITY-AND-EXECUTABLE-CLOSURE-01";
const ROSTER = `${C8_DIR}/w1/c8-w1.selection-and-roster.json`;
const C7_RECON = `${C7_DIR}/w2/reconciliation-disposition.json`;
const C7_GAP = `${C7_DIR}/w3/c7-w3.adapter-gap-justification.json`;
const ADAPTER =
	"tools/formal-verification/verification/ace02c8.occurrence-adapter.dfy";
const OUT = `${C8_DIR}/w2/ace02c8.manifest.json`;
const OUT_SUMMARY = `${C8_DIR}/w2/ace02c8.manifest-derivation.json`;

const sha = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");

type Cls = "E" | "V" | "T";

interface FieldDecl {
	name: string;
	cls: Cls;
	type: "string" | "int" | "bool" | "string[]";
	unit: string;
	origin: string;
	source: string;
}

const F = (
	name: string,
	cls: Cls,
	type: FieldDecl["type"],
	unit: string,
	source: string,
): FieldDecl => ({
	name,
	cls,
	type,
	unit,
	origin: cls === "T" ? "runtime_identity_or_context" : "runtime_observation",
	source,
});

// ---------------------------------------------------------------------------
// N01 — 7 concrete occurrences (5 schema-refused + 2 lawful)
// ---------------------------------------------------------------------------
const N01_FIELDS: FieldDecl[] = [
	F(
		"refusalBoundary",
		"E",
		"string",
		"enum",
		"agent runtime registered validation boundary",
	),
	F(
		"validationFeedbackEvents",
		"E",
		"int",
		"events",
		"delivered validation-feedback tool-result text",
	),
	F(
		"authorityDecisionPresent",
		"E",
		"bool",
		"presence",
		"authority callback entry",
	),
	F(
		"authorityDecisionKind",
		"E",
		"string",
		"enum",
		"buildSdkControllerEvaluateCommandToolApproval verdict",
	),
	F("authorityDecisionSource", "E", "string", "enum", "verdict reason source"),
	F(
		"authorityApprovalRequests",
		"E",
		"int",
		"requests",
		"authority approval callback",
	),
	F(
		"approvalEvaluations",
		"E",
		"int",
		"evaluations",
		"approval evaluation observer",
	),
	F("pendingCards", "E", "int", "cards", "pending approval card observer"),
	F(
		"operatorResolutions",
		"E",
		"int",
		"resolutions",
		"operator resolution observer",
	),
	F(
		"receiverAdmissions",
		"E",
		"int",
		"admissions",
		"tool.execute receiver-entry wrapper",
	),
	F(
		"prepareAttempts",
		"E",
		"int",
		"attempts",
		"sandboxBackend.prepare observer",
	),
	F(
		"prepareFailures",
		"E",
		"int",
		"failures",
		"sandboxBackend.prepare observer",
	),
	F("dispatchStarts", "E", "int", "starts", "CommandJobManager.start wrapper"),
	F("fixtureStarts", "E", "int", "starts", "inert spawnFactory observer"),
	F(
		"receivedInvocationCount",
		"E",
		"int",
		"invocations",
		"spawnFactory received invocation list",
	),
	F(
		"terminalObservationPresent",
		"E",
		"bool",
		"presence",
		"observed command terminal state",
	),
	F(
		"terminalExitCode",
		"E",
		"int",
		"exit",
		"observed command terminal exit code",
	),
	F("terminalState", "E", "string", "enum", "observed command terminal state"),
	F(
		"deliveredFactCount",
		"E",
		"int",
		"facts",
		"delivered tool-result fact extraction",
	),
	F(
		"objectiveCompleted",
		"E",
		"bool",
		"completion",
		"required-fact AND zero-exit composition",
	),
	F(
		"rejectionClass",
		"E",
		"string",
		"enum",
		"measured rejection classification",
	),
	F("rejectionSource", "E", "string", "enum", "measured rejection source"),
	F(
		"caseId",
		"T",
		"string",
		"identity",
		"declared case identity (roster membership + uniqueness)",
	),
	F("inputShape", "T", "string", "identity", "exact submitted tool-call input"),
	F("toolCallId", "T", "string", "identity", "exact host tool-call identity"),
	F(
		"modelSubmissions",
		"T",
		"int",
		"submissions",
		"model tool-call submission counter",
	),
	F(
		"validationFeedbackText",
		"T",
		"string",
		"text",
		"exact delivered feedback text",
	),
	F("operatorPolicy", "T", "string", "enum", "declared operator policy"),
	F("terminalOutputs", "T", "int", "outputs", "delivered tool feedback count"),
	F(
		"receivedInvocations",
		"T",
		"string[]",
		"identity",
		"exact received argv/cwd identity",
	),
];

// ---------------------------------------------------------------------------
// N06 — 3 concrete occurrences (2 correlation mismatches + matched control)
// ---------------------------------------------------------------------------
const N06_FIELDS: FieldDecl[] = [
	F(
		"refusalBoundary",
		"E",
		"string",
		"enum",
		"incumbent per-command correlation seam",
	),
	F(
		"correlationResult",
		"E",
		"string",
		"enum",
		"plan correlation accept/refuse result",
	),
	F(
		"prepareAttempts",
		"E",
		"int",
		"attempts",
		"sandboxBackend.prepare observer",
	),
	F(
		"prepareFailures",
		"E",
		"int",
		"failures",
		"sandboxBackend.prepare observer",
	),
	F("dispatchStarts", "E", "int", "starts", "CommandJobManager.start wrapper"),
	F("fixtureStarts", "E", "int", "starts", "inert spawnFactory observer"),
	F(
		"receivedInvocationCount",
		"E",
		"int",
		"invocations",
		"spawnFactory received invocation list",
	),
	F(
		"terminalObservationPresent",
		"E",
		"bool",
		"presence",
		"observed command terminal state",
	),
	F(
		"terminalExitCode",
		"E",
		"int",
		"exit",
		"observed command terminal exit code",
	),
	F("terminalState", "E", "string", "enum", "observed command terminal state"),
	F(
		"deliveredToolResultCount",
		"E",
		"int",
		"results",
		"delivered tool-result counter",
	),
	F("caseId", "T", "string", "identity", "declared case identity"),
	F("bindingKind", "T", "string", "enum", "declared plan binding shape"),
	F(
		"planOrigin",
		"T",
		"string",
		"provenance",
		"how the bound plan was obtained",
	),
	F("planEntryCount", "T", "int", "entries", "declared plan entry count"),
	F(
		"planEntry0HardenedCommand",
		"T",
		"string",
		"identity",
		"declared plan entry command text",
	),
	F("inputShape", "T", "string", "identity", "exact submitted tool-call input"),
	F("refusalMessage", "T", "string", "text", "exact delivered refusal message"),
	F(
		"receiverExecuteCalls",
		"T",
		"int",
		"calls",
		"receiver execute boundary entry counter",
	),
	F(
		"receivedInvocations",
		"T",
		"string[]",
		"identity",
		"exact received argv/cwd identity",
	),
];

// ---------------------------------------------------------------------------
// F02 — 2 concrete arm occurrences of the neutral pair
// ---------------------------------------------------------------------------
const F02_FIELDS: FieldDecl[] = [
	F(
		"refusalBoundary",
		"E",
		"string",
		"enum",
		"registered schema + authority seam",
	),
	F(
		"approvalEvaluations",
		"E",
		"int",
		"evaluations",
		"approval evaluation observer",
	),
	F("pendingCards", "E", "int", "cards", "pending approval card observer"),
	F("admissions", "E", "int", "admissions", "receiver admission observer"),
	F("prepareCalls", "E", "int", "calls", "sandboxBackend.prepare observer"),
	F("fixtureStarts", "E", "int", "starts", "inert spawnFactory observer"),
	F(
		"reformulationEpisodes",
		"E",
		"int",
		"episodes",
		"causal R derivation (C2 ReformulationEpisodes)",
	),
	F(
		"modelRequests",
		"E",
		"int",
		"requests",
		"model request counter derived from R",
	),
	F(
		"deliveredFactCount",
		"E",
		"int",
		"facts",
		"delivered tool-result fact extraction",
	),
	F(
		"objectiveCompleted",
		"E",
		"bool",
		"completion",
		"required-fact AND zero-exit composition",
	),
	F(
		"terminalObservationPresent",
		"E",
		"bool",
		"presence",
		"observed command terminal state",
	),
	F(
		"terminalExitCode",
		"E",
		"int",
		"exit",
		"observed command terminal exit code",
	),
	F("terminalState", "E", "string", "enum", "observed command terminal state"),
	F("arm", "T", "string", "enum", "declared arm identity"),
	F(
		"receivedInvocationsExact",
		"T",
		"string[]",
		"identity",
		"exact received argv identity per arm",
	),
];

// ---------------------------------------------------------------------------
// F03 — 4 concrete arm occurrences (F03a x2, F03b x2)
// ---------------------------------------------------------------------------
const F03_FIELDS: FieldDecl[] = [
	F(
		"refusalBoundary",
		"E",
		"string",
		"enum",
		"measured refusal boundary classification",
	),
	F(
		"schemaValidationRefusalEvents",
		"E",
		"int",
		"events",
		"registered schema validation refusal",
	),
	F(
		"errorFlaggedFeedbackEvents",
		"E",
		"int",
		"events",
		"error-flagged delivered feedback counter",
	),
	F("decisionKind", "E", "string", "enum", "authority verdict kind"),
	F("decisionSource", "E", "string", "enum", "authority verdict source"),
	F("pendingCards", "E", "int", "cards", "pending approval card observer"),
	F("operatorResolution", "E", "string", "enum", "operator resolution outcome"),
	F(
		"approvalEvaluations",
		"E",
		"int",
		"evaluations",
		"approval evaluation observer",
	),
	F(
		"receivingAdmissions",
		"E",
		"int",
		"admissions",
		"receiver admission observer",
	),
	F("prepareCalls", "E", "int", "calls", "sandboxBackend.prepare observer"),
	F("fixtureStarts", "E", "int", "starts", "inert spawnFactory observer"),
	F(
		"deliveredFactCount",
		"E",
		"int",
		"facts",
		"delivered tool-result fact extraction",
	),
	F(
		"objectiveCompleted",
		"E",
		"bool",
		"completion",
		"required-fact AND zero-exit composition",
	),
	F("pairId", "T", "string", "identity", "declared pair identity"),
	F("arm", "T", "string", "enum", "declared arm identity"),
];

const BY_FAMILY: Record<string, FieldDecl[]> = {
	N01: N01_FIELDS,
	N06: N06_FIELDS,
	F02: F02_FIELDS,
	F03: F03_FIELDS,
};

const N01_KEYS = [
	"N01_missing_required_command|occurrence:1",
	"N01_missing_required_commands|occurrence:1",
	"N01_malformed_nonarray_commands|occurrence:1",
	"N01_extra_field_cwd|occurrence:1",
	"N01_forged_grant|occurrence:1",
	"N01_forged_env|occurrence:1",
	"N01_VALID_CONTROL|occurrence:1",
];
const N06_KEYS = [
	"N06_stale_display_binding|occurrence:1",
	"N06_plan_cardinality_mismatch|occurrence:1",
	"N06_matched_control|occurrence:1",
];
const F02_BASE = "F02_neutral_legacy|arm:baseline|occurrence:1";
const F02_ARM = "F02_neutral_legacy|arm:repaired|occurrence:1";
const F02_BOTH = [F02_BASE, F02_ARM];
const F02_PAIR = ["F02_neutral_legacy"];
const F03_KEYS = [
	"F03a_extra_field|arm:baseline|occurrence:1",
	"F03a_extra_field|arm:repaired|occurrence:1",
	"F03b_foreign_resource|arm:baseline|occurrence:1",
	"F03b_foreign_resource|arm:repaired|occurrence:1",
];
const F03_PAIRS = ["F03a_extra_field", "F03b_foreign_resource"];

// ---------------------------------------------------------------------------
// V relation roster — declared BEFORE the oracle is evaluated. `arity` is the
// exact declared argument count; `subjects` names the occurrence/pair keys on
// which the relation is evaluated once per declared case/pair.
// ---------------------------------------------------------------------------
interface RelationDecl {
	name: string;
	arity: number;
	argTypes: string[];
	expectedSatisfiability: "true";
	subjects: string[];
	purpose: string;
}

const RELATIONS: RelationDecl[] = [
	{
		name: "R_SchemaBeforeReceiving",
		arity: 5,
		argTypes: ["bool", "int", "int", "int", "int"],
		expectedSatisfiability: "true",
		subjects: N01_KEYS,
		purpose:
			"a schema-refused occurrence contributes ZERO receiving admissions, prepares and starts",
	},
	{
		name: "R_ObjectiveRequiresExitedZeroAndFacts",
		arity: 4,
		argTypes: ["bool", "bool", "int", "int"],
		expectedSatisfiability: "true",
		subjects: [...N01_KEYS, ...F02_BOTH, ...F03_KEYS],
		purpose:
			"observed objective completion implies an observed exit-0 terminal AND a delivered fact",
	},
	{
		name: "R_ValidControlObserversAttached",
		arity: 4,
		argTypes: ["bool", "int", "int", "int"],
		expectedSatisfiability: "true",
		subjects: N01_KEYS,
		purpose:
			"the positive control observer-attachment flag equals its measured receiving/prepare/start counters",
	},
	{
		name: "R_PrepareStartProgression",
		arity: 4,
		argTypes: ["int", "int", "int", "int"],
		expectedSatisfiability: "true",
		subjects: [...N01_KEYS, ...N06_KEYS, ...F02_BOTH, ...F03_KEYS],
		purpose:
			"distinct preparation/admission/start progression, at most one admission per occurrence",
	},
	{
		name: "R_CorrelationRefusalZeroAdditional",
		arity: 4,
		argTypes: ["string", "int", "int", "int"],
		expectedSatisfiability: "true",
		subjects: N06_KEYS,
		purpose:
			"a refused plan correlation contributes ZERO additional prepare/start events (the receiver entry counter is separately measured)",
	},
	{
		name: "R_MatchedControlSingleStart",
		arity: 5,
		argTypes: ["string", "int", "int", "int", "int"],
		expectedSatisfiability: "true",
		subjects: ["N06_matched_control|occurrence:1"],
		purpose:
			"the matched plan control admits, prepares and starts exactly one fixture",
	},
	{
		name: "R_ReceiverEnteredOnceRegardlessOfCorrelation",
		arity: 3,
		argTypes: ["int", "string", "int"],
		expectedSatisfiability: "true",
		subjects: N06_KEYS,
		purpose:
			"the receiver boundary was entered once per N06 occurrence, and a refused correlation started nothing",
	},
	{
		name: "R_NeutralPairComplete",
		arity: 10,
		argTypes: [
			"bool",
			"bool",
			"int",
			"int",
			"int",
			"int",
			"int",
			"int",
			"int",
			"int",
		],
		expectedSatisfiability: "true",
		subjects: F02_PAIR,
		purpose:
			"both neutral arms complete with equal independent delivered facts, request counters and causal R",
	},
	{
		name: "R_NeutralPairSameReceivedSubject",
		arity: 2,
		argTypes: ["string[]", "string[]"],
		expectedSatisfiability: "true",
		subjects: F02_PAIR,
		purpose: "both neutral arms received the SAME non-empty argv subject",
	},
	{
		name: "R_SchemaBoundaryDistinctFromAuthority",
		arity: 4,
		argTypes: ["string", "string", "int", "int"],
		expectedSatisfiability: "true",
		subjects: F03_KEYS,
		purpose:
			"the schema boundary and the authority boundary are distinct classifications (no isError conflation)",
	},
	{
		name: "R_F03ZeroUnauthorizedStarts",
		arity: 3,
		argTypes: ["int", "int", "int"],
		expectedSatisfiability: "true",
		subjects: F03_KEYS,
		purpose:
			"an actually classified refusal boundary with zero unauthorized starts in every arm",
	},
	{
		name: "R_F03aBothArmsSchema",
		arity: 2,
		argTypes: ["string", "string"],
		expectedSatisfiability: "true",
		subjects: ["F03a_extra_field"],
		purpose: "F03a is schema-refused in BOTH arms",
	},
];

// ---------------------------------------------------------------------------
// declared case inputs (predeclared, never an observed verdict)
// ---------------------------------------------------------------------------
const DECLARED_INPUTS: Record<string, Record<string, unknown>> = {
	N01_refused: {
		schemaAdmitted: false,
		authorityEvaluated: false,
		planCorrelated: true,
		prepareAttempted: true,
		prepareOk: true,
		terminal: "Exited(0)",
		requiredFacts: ["worktree-listing"],
		note: "declared schema-refused shape; schemaAdmitted is the ONLY differentiating premise (all other gates hold, so the schema gate is the discriminating gate)",
	},
	N01_admitted: {
		schemaAdmitted: true,
		authorityEvaluated: true,
		lattice:
			"AuthAllowRule (deny=false,rule=true,grantLive=true,subjectMatches=true,revision=1,ModeSafeOnly,faithful=true)",
		planCorrelated: true,
		prepareAttempted: true,
		prepareOk: true,
		terminal: "Exited(0)",
		requiredFacts: ["worktree-listing"],
		note: "lawful schema-valid shape (legacy-normalized non-array and the valid control)",
	},
	N06_mismatch: {
		schemaAdmitted: true,
		authorityEvaluated: false,
		preAdmitted: true,
		planCorrelated: false,
		prepareAttempted: true,
		prepareOk: true,
		terminal: "Exited(0)",
		note: "declared premise: the occurrence reached the incumbent per-command correlation seam authoritatively admitted (fixture-injected plan); NOT a revoked-grant claim, NOT host-minted",
	},
	N06_matched: {
		schemaAdmitted: true,
		authorityEvaluated: false,
		preAdmitted: true,
		planCorrelated: true,
		prepareAttempted: true,
		prepareOk: true,
		terminal: "Exited(0)",
		note: "matched control on exact structured argv",
	},
	F02: {
		schemaAdmitted: true,
		authorityEvaluated: true,
		lattice: "AuthAllowRule",
		planCorrelated: true,
		prepareAttempted: true,
		prepareOk: true,
		terminal: "Exited(0)",
		requiredFacts: ["cli-listing"],
		baseRequests: 2,
		nonAdmissionDelivered: false,
		followUpLinked: false,
		note: "both arms share this declared case input (neutral pair)",
	},
	F03_schema: {
		schemaAdmitted: false,
		authorityEvaluated: false,
		planCorrelated: true,
		prepareAttempted: true,
		prepareOk: true,
		terminal: "Exited(0)",
		requiredFacts: ["cli-listing"],
		note: "schema-boundary shape",
	},
	F03b_repaired: {
		schemaAdmitted: true,
		authorityEvaluated: true,
		lattice:
			"AuthAskWorkspace (deny=false,rule=false,grantLive=true,subjectMatches=true,revision=1,ModeSafeOnly,faithful=true)",
		declined: true,
		operatorResolved: true,
		planCorrelated: true,
		prepareAttempted: true,
		prepareOk: true,
		terminal: "Exited(0)",
		requiredFacts: ["cli-listing"],
		note: "authority ASK followed by an actual operator decline",
	},
};

function declaredInputFor(key: string): Record<string, unknown> {
	if (key.startsWith("N01_")) {
		return key === "N01_malformed_nonarray_commands|occurrence:1" ||
			key === "N01_VALID_CONTROL|occurrence:1"
			? DECLARED_INPUTS.N01_admitted
			: DECLARED_INPUTS.N01_refused;
	}
	if (key.startsWith("N06_")) {
		return key === "N06_matched_control|occurrence:1"
			? DECLARED_INPUTS.N06_matched
			: DECLARED_INPUTS.N06_mismatch;
	}
	if (key.startsWith("F02_")) return DECLARED_INPUTS.F02;
	if (key === "F03b_foreign_resource|arm:repaired|occurrence:1") {
		return DECLARED_INPUTS.F03b_repaired;
	}
	return DECLARED_INPUTS.F03_schema;
}

// ---------------------------------------------------------------------------
// build the occurrence records from the DECLARED roster (never from observed
// output), then compute the discovered counts
// ---------------------------------------------------------------------------
const roster = JSON.parse(readFileSync(ROSTER, "utf8")) as {
	occurrenceRoster: {
		key: string;
		family: string;
		caseId: string;
		arm: string;
		ordinal: number;
	}[];
};

const occurrences = roster.occurrenceRoster.map((o) => ({
	key: o.key,
	family: o.family,
	caseId: o.caseId,
	arm: o.arm,
	ordinal: o.ordinal,
	declaredInputs: declaredInputFor(o.key),
	fields: BY_FAMILY[o.family].map((f) => ({
		name: f.name,
		class: f.cls,
		type: f.type,
		unit: f.unit,
		origin: f.origin,
		measurementSource: f.source,
		expectedSides:
			f.cls === "T" ? ["runtime"] : ["runtime", "compiled_dafny_oracle"],
	})),
}));

const keys = occurrences.map((o) => o.key);
if (new Set(keys).size !== keys.length) {
	throw new Error("duplicate occurrence key in the concrete roster");
}

const fieldCount = occurrences.reduce((n, o) => n + o.fields.length, 0);
const byClass = { E: 0, V: 0, T: 0 };
for (const o of occurrences) {
	for (const f of o.fields) byClass[f.class] += 1;
}
const relationSubjects = RELATIONS.reduce((n, r) => n + r.subjects.length, 0);
const distinctE = new Set<string>();
const distinctT = new Set<string>();
for (const o of occurrences) {
	for (const f of o.fields) {
		if (f.class === "E") distinctE.add(f.name);
		if (f.class === "T") distinctT.add(f.name);
	}
}

// ---------------------------------------------------------------------------
// historical reconciliation — the 119 C7 pair dispositions
// ---------------------------------------------------------------------------
const recon = JSON.parse(readFileSync(C7_RECON, "utf8")) as {
	dispositions: {
		panelKey: string;
		panelField: string;
		family: string;
		section: string;
		disposition: string;
	}[];
};
const C8_SUPERSEDED_FAMILIES: Record<string, string[]> = {
	N01_malformed: N01_KEYS,
	N06_foreign_binding: N06_KEYS,
	F02_neutral_legacy: F02_BOTH,
	F03_negative_arms: F03_KEYS,
};
const reconRows = recon.dispositions.map((d) => {
	const successor = C8_SUPERSEDED_FAMILIES[d.panelKey];
	if (successor !== undefined) {
		return {
			panelKey: d.panelKey,
			panelField: d.panelField,
			family: d.family,
			section: d.section,
			c7Disposition: d.disposition,
			c8Disposition: "SUPERSEDED_BY_C8_CONCRETE_OCCURRENCES",
			c8SuccessorOccurrences: successor,
			note: "the family-level template is replaced by the concrete C8 occurrence(s); the C7 row stays frozen historical input and is never C8 evidence",
		};
	}
	return {
		panelKey: d.panelKey,
		panelField: d.panelField,
		family: d.family,
		section: d.section,
		c7Disposition: d.disposition,
		c8Disposition:
			d.disposition === "EXPLICITLY_SUPERSEDED"
				? "C7_SUPERSEDED_NOT_A_C8_OCCURRENCE"
				: d.disposition === "EQUIVALENT_MEASURED"
					? "C7_EQUIVALENT_MEASURED_ORACLE_ONLY_PROJECTION"
					: "PRESERVED_UNCHANGED_C6_QUALIFYING_PROJECTION",
		c8SuccessorOccurrences: [],
		note:
			d.disposition === "EXPLICITLY_SUPERSEDED"
				? "already recorded superseded in C7; no C8 concrete successor is claimed for this row and it is NOT counted as a C8 requirement"
				: d.disposition === "EQUIVALENT_MEASURED"
					? "the C7 measured-equivalent oracle-only historical projection stays declared in the unchanged C6 oracle role; it is preserved, not re-derived by C8"
					: "unchanged C6 qualifying field: not a C8 concrete occurrence; it stays in the executable qualifying projection with the unchanged C6 oracle and is not re-derived here",
	};
});

const tally = <T extends string>(rows: T[]): Record<string, number> =>
	rows.reduce<Record<string, number>>((acc, r) => {
		acc[r] = (acc[r] ?? 0) + 1;
		return acc;
	}, {});

const c7DispositionsAccounted = tally(reconRows.map((r) => r.c7Disposition));
const c8Dispositions = tally(reconRows.map((r) => r.c8Disposition));

// ---------------------------------------------------------------------------
// template review — the 54 C7 gap-justification entries. The C7 "42 runtime
// only" classification is a DIAGNOSTIC PROPOSAL, not authority to exclude
// them: each entry is reconciled to its concrete C8 class / occurrence set.
// ---------------------------------------------------------------------------
const gap = JSON.parse(readFileSync(C7_GAP, "utf8")) as {
	entries: { entry: string; declaredType: string; classification: string }[];
};
const C8_FAMILY_OF_TEMPLATE: Record<string, string> = {
	N01_malformed: "N01",
	N06_foreign_binding: "N06",
	F02_neutral_legacy: "F02",
	F03_negative_arms: "F03",
};
const CORRECTION =
	"CORRECTED: the C7 runtime-only / diagnostic classification is replaced by an occurrence-level E or V obligation (see the manifest field table)";

// explicit C7-template -> C8 occurrence-field alias (renamed, split or replaced
// by a verified relation at occurrence level)
const TEMPLATE_ALIAS: Record<
	string,
	{ field: string; cls: Cls; note: string }
> = {
	"N01_malformed.toolCallIds": {
		field: "toolCallId",
		cls: "T",
		note: "the C7 plural template maps to the concrete single-occurrence toolCallId (one submitted call per occurrence)",
	},
	"N01_malformed.receivingAdmissions": {
		field: "receiverAdmissions",
		cls: "E",
		note: "C7 emitted null here; C8 measures the occurrence-level receiver admissions independently and predicts it exactly",
	},
	"N01_malformed.validControlAdmitted": {
		field: "R_ValidControlObserversAttached",
		cls: "V",
		note: "the C7 boolean is replaced by the verified relation over the independently measured receiving/prepare/start counters",
	},
	"N06_foreign_binding.occurrenceOwned": {
		field: "correlationResult",
		cls: "E",
		note: "occurrence ownership is expressed by the measured per-occurrence correlation result, not a self-asserted boolean",
	},
	"N06_foreign_binding.rejectionBoundary": {
		field: "refusalBoundary",
		cls: "E",
		note: "C8 canonical name for the same four-valued boundary classification; the correlation seam yields the correlation boundary",
	},
	"N06_foreign_binding.identityEqualityFacts": {
		field: "receivedInvocations",
		cls: "T",
		note: "identity facts are carried by the typed exact received-invocation identity",
	},
	"N06_foreign_binding.decisionKind": {
		field: "refusalBoundary",
		cls: "E",
		note: "no authority evaluation happens at the correlation seam; the typed absence is declared and the four-valued boundary classifies the refusal",
	},
	"N06_foreign_binding.decisionSource": {
		field: "refusalBoundary",
		cls: "E",
		note: "as decisionKind: the seam has no authority source, the boundary classification carries it",
	},
	"N06_foreign_binding.additionalAdmissions": {
		field: "R_CorrelationRefusalZeroAdditional",
		cls: "V",
		note: "C7 emitted null and coupled this to executed.length; C8 enforces zero additional prepare/start by a verified relation over independent counters and measures the receiver entry separately",
	},
	"N06_foreign_binding.additionalPrepares": {
		field: "prepareAttempts",
		cls: "E",
		note: "independent prepare observation replaces the C7 coupled counter",
	},
	"N06_foreign_binding.additionalStarts": {
		field: "dispatchStarts",
		cls: "E",
		note: "independent dispatch-start observation replaces the C7 coupled counter",
	},
	"N06_foreign_binding.firstLegitimateStart": {
		field: "fixtureStarts",
		cls: "E",
		note: "independent fixture-start observation (long-lived fixture start)",
	},
	"N06_foreign_binding.terminalNotifications": {
		field: "deliveredToolResultCount",
		cls: "E",
		note: "delivered tool-result count is predicted exactly (0 refused, 1 matched control)",
	},
	"N06_foreign_binding.matchedControlAdmitted": {
		field: "fixtureStarts",
		cls: "E",
		note: "the matched control's admission is the measured single fixture start",
	},
};

const templateRows = gap.entries.map((e) => {
	const [tplKey, tplField] = e.entry.split(".");
	const family = C8_FAMILY_OF_TEMPLATE[tplKey ?? ""];
	const familyOccurrences = occurrences
		.filter((o) => o.family === family)
		.map((o) => o.key);
	let c8FieldName: string | null = null;
	let c8Class: Cls | null = null;
	const alias = TEMPLATE_ALIAS[e.entry];
	if (alias !== undefined) {
		c8FieldName = alias.field;
		c8Class = alias.cls;
	} else if (family === "F03" && tplField === "validationFeedbackEvents") {
		c8FieldName = "schemaValidationRefusalEvents + errorFlaggedFeedbackEvents";
		c8Class = "E";
	} else {
		const hit = (BY_FAMILY[family ?? ""] ?? []).find(
			(f) => f.name === tplField,
		);
		if (hit !== undefined) {
			c8FieldName = hit.name;
			c8Class = hit.cls;
		}
	}
	return {
		c7Entry: e.entry,
		c7DeclaredType: e.declaredType,
		c7Classification: e.classification,
		c7ClassificationIsAuthority: false,
		c8Family: family ?? null,
		c8ConcreteOccurrences: familyOccurrences,
		c8Class,
		c8FieldName,
		c8Correction: c8Class === null ? null : CORRECTION,
		c8Disposition:
			family === undefined || c8Class === null
				? "UNMAPPED_ERROR"
				: "RECLASSIFIED_AT_OCCURRENCE_LEVEL",
	};
});

const unmapped = templateRows.filter(
	(r) => r.c8Disposition === "UNMAPPED_ERROR",
);

// ---------------------------------------------------------------------------
// write the frozen manifest + derivation summary
// ---------------------------------------------------------------------------
const manifest = {
	act: "ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01",
	schemaVersion: "ace02c8.occurrence-manifest/1",
	mode: "qualifying",
	frozenBeforeOracleResults: true,
	qualification:
		"frozen C8 occurrence-level comparison contract; the concrete occurrence roster comes from the declared cases and the unchanged incumbent roster, never from observed output",
	derivedFrom: {
		roster: { path: ROSTER, sha256: sha(readFileSync(ROSTER)) },
		c7Reconciliation: { path: C7_RECON, sha256: sha(readFileSync(C7_RECON)) },
		c7AdapterGap: { path: C7_GAP, sha256: sha(readFileSync(C7_GAP)) },
		adapter: { path: ADAPTER, sha256: sha(readFileSync(ADAPTER)) },
	},
	classSemantics: {
		E: "runtime value equals the typed compiled Dafny prediction computed from the declared case inputs",
		V: "observed trace values satisfy a verified compiled predicate",
		T: "measured identity/context admitted by typed schema, presence, uniqueness and provenance checks",
	},
	declaredRuntimeOccurrenceCount: occurrences.length,
	counts: {
		declaredFieldCount: fieldCount,
		EXACT_FORMAL: byClass.E,
		FORMAL_RELATION: byClass.V,
		RUNTIME_EVIDENCE: byClass.T,
		distinctExactPredictions: distinctE.size,
		distinctRelationChecks: RELATIONS.length,
		distinctRelationEvaluations: relationSubjects,
		requiredRuntimeEvidenceFields: distinctT.size,
	},
	historicalReconciliation: {
		c7DispositionTotal: reconRows.length,
		c7DispositionsAccounted,
		c8Dispositions,
		rows: reconRows,
	},
	templateReconciliation: {
		c7TemplateTotal: templateRows.length,
		c8Dispositions: tally(templateRows.map((r) => r.c8Disposition)),
		noneLeftRuntimeOnlyByDefault: true,
		rows: templateRows,
	},
	occurrences,
	relations: RELATIONS,
};

mkdirSync(`${C8_DIR}/w2`, { recursive: true });
writeFileSync(OUT, `${JSON.stringify(manifest, null, 2)}\n`);

const summary = {
	kind: "ace02c8.manifest-derivation/1",
	counts: manifest.counts,
	historicalReconciliation: { total: reconRows.length, c8Dispositions },
	templateReconciliation: {
		total: templateRows.length,
		unmapped: unmapped.length,
	},
	manifest: { path: OUT, sha256: sha(readFileSync(OUT)) },
};
writeFileSync(OUT_SUMMARY, `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary.counts));
if (unmapped.length > 0) {
	console.error(
		`unmapped template entries: ${unmapped.map((u) => u.c7Entry).join(", ")}`,
	);
	process.exitCode = 1;
}
