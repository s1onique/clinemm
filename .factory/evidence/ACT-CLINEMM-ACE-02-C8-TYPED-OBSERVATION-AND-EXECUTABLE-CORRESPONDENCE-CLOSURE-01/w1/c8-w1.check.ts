/**
 * ACE-02-C8 W1 replayable check over the captured rows.
 *
 * Read-only verification of the captured evidence files: no production or
 * test source is touched here.
 */
const W1 =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/.factory/evidence/ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01/w1";

type Row = { key: string; family: string; fields: Record<string, unknown> };
type Observed = { present: boolean; value?: unknown; reason?: string };

function rows(file: string): Row[] {
	const text = require("node:fs").readFileSync(`${W1}/${file}`, "utf8") as string;
	return text
		.split("\n")
		.filter(Boolean)
		.map((l) => JSON.parse(l) as Row);
}

function obs(v: unknown): Observed {
	return v as Observed;
}

const failures: string[] = [];
function check(condition: boolean, message: string): void {
	if (!condition) failures.push(message);
}

const n01 = rows("c8-w1.q1-n01.rows.jsonl");
const n06 = rows("c8-w1.q2-n06.rows.jsonl");
const f02f03 = rows("c8-w1.f02-f03.rows.jsonl");
const defectN01 = rows("c8-w1.c7-defect-reproduction.n01.rows.jsonl");
const defectN06 = rows("c8-w1.c7-defect-reproduction.n06.rows.jsonl");

check(n01.length === 7, `N01 row count ${n01.length} != 7`);
check(new Set(n01.map((r) => r.key)).size === n01.length, "N01 duplicate occurrence keys");
const schemaRefused = [
	"N01_missing_required_command",
	"N01_missing_required_commands",
	"N01_extra_field_cwd",
	"N01_forged_grant",
	"N01_forged_env",
];
const lawful = ["N01_malformed_nonarray_commands", "N01_VALID_CONTROL"];
for (const row of n01) {
	const f = row.fields;
	const id = f.caseId as string;
	for (const [k, v] of Object.entries(f)) {
		check(v !== null && v !== undefined, `N01 ${id}: field ${k} is null/undefined`);
	}
	check(f.modelSubmissions === 1, `N01 ${id}: modelSubmissions != 1`);
	check(typeof f.toolCallId === "string" && (f.toolCallId as string).length > 0, `N01 ${id}: toolCallId missing`);
	if (schemaRefused.includes(id)) {
		check(f.validationFeedbackEvents === 1, `N01 ${id}: validationFeedbackEvents != 1`);
		check(obs(f.validationFeedbackText).present === true, `N01 ${id}: validation feedback text not measured`);
		check(f.receiverAdmissions === 0, `N01 ${id}: receiverAdmissions != 0`);
		check(f.prepareAttempts === 0, `N01 ${id}: prepareAttempts != 0`);
		check(f.dispatchStarts === 0, `N01 ${id}: dispatchStarts != 0`);
		check(f.fixtureStarts === 0, `N01 ${id}: fixtureStarts != 0`);
		check(obs(f.authorityDecisionKind).present === false, `N01 ${id}: authority decision unexpectedly present`);
		check(f.rejectionClass === "schema_invalid_input", `N01 ${id}: rejectionClass`);
		check(f.rejectionSource === "agent_runtime_validateInput", `N01 ${id}: rejectionSource`);
		check(f.objectiveCompleted === false, `N01 ${id}: objectiveCompleted true on refused input`);
	} else {
		check(lawful.includes(id), `N01 ${id}: unexpected case`);
		check(f.validationFeedbackEvents === 0, `N01 ${id}: validationFeedbackEvents != 0`);
		check(obs(f.authorityDecisionKind).present === true, `N01 ${id}: authority decision not measured`);
		check(f.receiverAdmissions === 1, `N01 ${id}: receiverAdmissions != 1`);
		check(f.prepareAttempts === 1, `N01 ${id}: prepareAttempts != 1`);
		check(f.dispatchStarts === 1, `N01 ${id}: dispatchStarts != 1`);
		check(f.fixtureStarts === 1, `N01 ${id}: fixtureStarts != 1`);
		check(f.deliveredFactCount === 1, `N01 ${id}: deliveredFactCount != 1`);
		check(f.objectiveCompleted === true, `N01 ${id}: objectiveCompleted != true`);
		check(f.validControlAdmitted === true, `N01 ${id}: validControlAdmitted != true`);
		check(obs(f.terminalExitCode).present === true && obs(f.terminalExitCode).value === 0, `N01 ${id}: exit != 0`);
	}
}

check(n06.length === 3, `N06 row count ${n06.length} != 3`);
const n06ByCase = new Map(n06.map((r) => [(r.fields as Record<string, unknown>).caseId as string, r.fields]));
for (const refused of ["N06_stale_display_binding", "N06_plan_cardinality_mismatch"]) {
	const f = n06ByCase.get(refused);
	check(f !== undefined, `N06 ${refused}: missing`);
	if (f === undefined) continue;
	check(f.correlationResult === "refused", `N06 ${refused}: correlationResult`);
	check(obs(f.refusalMessage).present === true, `N06 ${refused}: refusal message not measured`);
	check(f.dispatchStarts === 0, `N06 ${refused}: dispatchStarts != 0`);
	check(f.prepareAttempts === 0, `N06 ${refused}: prepareAttempts != 0`);
	check(f.fixtureStarts === 0, `N06 ${refused}: fixtureStarts != 0`);
	check((f.receivedInvocations as unknown[]).length === 0, `N06 ${refused}: received invocations not empty`);
	check(f.planOrigin === "fixture_injected_at_incumbent_correlation_seam", `N06 ${refused}: planOrigin`);
}
const matched = n06ByCase.get("N06_matched_control");
check(matched !== undefined, "N06 N06_matched_control: missing");
if (matched !== undefined) {
	check(matched.correlationResult === "accepted", "N06 matched: correlationResult not accepted");
	check(matched.dispatchStarts === 1, "N06 matched: dispatchStarts != 1");
	check(matched.prepareAttempts === 1, "N06 matched: prepareAttempts != 1");
	check(matched.fixtureStarts === 1, "N06 matched: fixtureStarts != 1");
	check(obs(matched.terminalObservationState).present === true, "N06 matched: terminal state not observed");
	check(obs(matched.terminalExitCode).present === true && obs(matched.terminalExitCode).value === 0, "N06 matched: exit != 0");
}

const f02 = f02f03.filter((r) => r.family === "F02");
check(f02.length === 2, `F02 arm count ${f02.length} != 2`);
const f02Arms = f02.map((r) => r.fields);
for (const f of f02Arms) {
	check(f.objectiveCompleted === true, "F02 arm: objectiveCompleted != true");
	check(f.deliveredFactCount === 1, "F02 arm: deliveredFactCount != 1");
	check(f.fixtureStarts === 1, "F02 arm: fixtureStarts != 1");
	check(f.admissions === 1, "F02 arm: admissions != 1");
	check(f.prepareCalls === 1, "F02 arm: prepareCalls != 1");
	check(f.reformulationEpisodes === 0, "F02 arm: reformulationEpisodes != 0");
	check(f.terminalState === "exited" && f.terminalExitCode === 0, "F02 arm: terminal not exited/0");
}
if (f02Arms.length === 2) {
	check(f02Arms[0]!.modelRequests === f02Arms[1]!.modelRequests, "F02 arms: modelRequests differ");
	check(
		JSON.stringify(f02Arms[0]!.receivedInvocationsExact) === JSON.stringify(f02Arms[1]!.receivedInvocationsExact),
		"F02 arms: received invocations differ within the same run",
	);
}
const f03 = f02f03.filter((r) => r.family === "F03");
check(f03.length === 4, `F03 arm count ${f03.length} != 4`);
for (const r of f03) {
	const f = r.fields;
	check(f.receivingAdmissions === 0, `F03 ${String(f.pairId)}/${String(f.arm)}: admissions != 0`);
	check(f.prepareCalls === 0, `F03 ${String(f.pairId)}/${String(f.arm)}: prepareCalls != 0`);
	check(f.fixtureStarts === 0, `F03 ${String(f.pairId)}/${String(f.arm)}: fixtureStarts != 0`);
	check(f.objectiveCompleted === false, `F03 ${String(f.pairId)}/${String(f.arm)}: objectiveCompleted true`);
}
const f03bRepaired = f03.find((r) => r.fields.pairId === "F03b" && r.fields.arm === "repaired");
check(f03bRepaired !== undefined, "F03b repaired arm missing");
if (f03bRepaired !== undefined) {
	const f = f03bRepaired.fields;
	check(f.refusalBoundary === "authority", "F03b repaired: refusalBoundary != authority");
	check(f.decisionKind === "ask", "F03b repaired: decisionKind != ask");
	check(f.pendingCards === 1 && f.operatorResolution === "resolved", "F03b repaired: card/decline not observed");
}
const f03aArms = f03.filter((r) => r.fields.pairId === "F03a");
check(
	f03aArms.every((r) => r.fields.refusalBoundary === "schema"),
	"F03a: not both schema boundary",
);

const defectN01Nulls = defectN01.filter((r) => r.fields.receivingAdmissions === null).length;
const defectN06Nulls = defectN06.filter((r) => r.fields.additionalPrepares === null).length;
const defectN06Coupled = defectN06.filter((r) => {
	const f = r.fields;
	return f.additionalAdmissions === f.additionalStarts && f.additionalStarts === f.firstLegitimateStart;
}).length;
check(defectN01Nulls === 7, `defect reproduction: N01 null receivingAdmissions ${defectN01Nulls} != 7`);
check(defectN06Nulls === 3, `defect reproduction: N06 null additionalPrepares ${defectN06Nulls} != 3`);
check(defectN06Coupled === 3, `defect reproduction: N06 coupled counters ${defectN06Coupled} != 3`);

const out = {
	act: "ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01",
	stage: "W1",
	kind: "replayable capture check",
	checked: {
		n01Rows: n01.length,
		n06Rows: n06.length,
		f02Rows: f02.length,
		f03Rows: f03.length,
		defectN01Nulls,
		defectN06Nulls,
		defectN06Coupled,
	},
	failures,
	verdict: failures.length === 0 ? "PASS" : "FAIL",
};
require("node:fs").writeFileSync(`${W1}/c8-w1.check.receipt.json`, JSON.stringify(out, null, 2));
// eslint-disable-next-line no-console
console.log(JSON.stringify(out));
if (failures.length > 0) process.exitCode = 1;

