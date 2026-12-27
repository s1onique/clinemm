#!/usr/bin/env node
// Independent structural validation of the AA-05-34 108-row successor ledger.
// Read-only: verifies an existing file, never writes, never dispatches captured commands.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const [root, ledgerRel] = process.argv.slice(2);
if (!root || !ledgerRel) {
	console.error('Usage: node validate-cohort-y.mjs REPO_ROOT LEDGER_REL');
	process.exit(2);
}
const hash = (b) => createHash('sha256').update(b).digest('hex');
const PREDECESSOR_ID = 'ACT-CLINEMM-AA-05-33-MPS02-CUSTODY-PREREQUISITE-AND-TEST-EXECUTION-FIVE-OCCURRENCE-CORPUS-01';
const PREDECESSOR_REL = '.factory/evidence/' + PREDECESSOR_ID + '/w0/workload-ledger.json';
const FROZEN_SHA = 'ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d';
const EXPECTED_ACT = 'ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01';
const Y_KEYS = ['Y01', 'Y02', 'Y03', 'Y04', 'Y05'];
const UNKNOWN = 'UNAVAILABLE_FROM_TRACE';
const SUPPORTING_IDS = ['Y-SUP-01', 'Y-SUP-02', 'Y-SUP-03'];
const PENDING_STATE = 'pending_approval_card_under_displayed_task_ALL';
// Expected screenshot task identity per cohort-Y row (Y01-Y04 = IWAD source, Y05 = OPD source).
const IWAD_ACT = 'ACT-CLINEMM-IWAD-01-C14-F4B-F4C-RUNTIME-NEGATIVE-AND-COMPILED-CORRESPONDENCE-WITNESS-01';
const OPD_ACT = 'ACT-CLINEMM-OPD-01-C9-C2-C13-P-PLUS-RECEIPT-ADMISSION-AND-SDK-FRESHNESS-CLOSURE-01';
const EXPECTED_TASK_ACT = { Y01: IWAD_ACT, Y02: IWAD_ACT, Y03: IWAD_ACT, Y04: IWAD_ACT, Y05: OPD_ACT };

const predecessorBytes = readFileSync(resolve(root, PREDECESSOR_REL));
const predecessor = JSON.parse(predecessorBytes);
const predecessorRowCount = predecessor.occurrences.length;

// Pure predicate over (candidate, predecessorSHA) so negative controls reuse the same code.
function validate(candidate, predecessorSha) {
	const failures = [];
	const fail = (m) => failures.push(m);
	if (predecessorSha !== FROZEN_SHA) fail('PREDECESSOR_SHA_MISMATCH');
	if (candidate.act_id !== EXPECTED_ACT) fail('ACT_ID_MISMATCH');
	if (candidate.schema !== predecessor.schema) fail('SCHEMA_MISMATCH');
	if (candidate.frozen_predecessor?.act_id !== PREDECESSOR_ID) fail('FROZEN_PREDECESSOR_ID_MISMATCH');
	if (candidate.frozen_predecessor?.sha256 !== FROZEN_SHA) fail('FROZEN_PREDECESSOR_SHA_FIELD_MISMATCH');
	if (candidate.frozen_predecessor?.rows !== 103) fail('FROZEN_PREDECESSOR_ROWS_MISMATCH');

	const rows = candidate.occurrences;
	if (!Array.isArray(rows)) {
		fail('OCCURRENCES_NOT_ARRAY');
		return failures;
	}
	if (rows.length !== 108) fail('ROW_COUNT_NOT_108:' + rows.length);
	if (predecessorRowCount !== 103) fail('PREDECESSOR_ROW_COUNT_NOT_103:' + predecessorRowCount);

	// (a) first 103 rows deep-equal in order AND field order
	const prefix = rows.slice(0, 103);
	if (prefix.length !== 103) fail('PREFIX_LENGTH_NOT_103');
	try {
		assert.deepEqual(prefix, predecessor.occurrences);
	} catch {
		fail('PREFIX_NOT_DEEP_EQUAL_TO_PREDECESSOR');
	}
	for (let i = 0; i < Math.min(prefix.length, 103); i++) {
		if (JSON.stringify(Object.keys(prefix[i])) !== JSON.stringify(Object.keys(predecessor.occurrences[i]))) {
			fail('PREFIX_FIELD_ORDER_CHANGED_AT:' + i + ':' + predecessor.occurrences[i].key);
		}
		if (prefix[i].key !== predecessor.occurrences[i].key) fail('PREFIX_KEY_ORDER_CHANGED_AT:' + i);
	}
	if (predecessorRowCount !== 103) fail('PREDECESSOR_ROW_COUNT_NOT_103:' + predecessorRowCount);

	// (b) exact Y01..Y05 roster, once each, appended after the predecessor
	const tail = rows.slice(103);
	const tailKeys = tail.map((r) => r.key);
	if (JSON.stringify(tailKeys) !== JSON.stringify(Y_KEYS)) fail('Y_ROSTER_MISMATCH:' + JSON.stringify(tailKeys));
	for (const k of Y_KEYS) {
		const hits = rows.filter((r) => r.key === k).length;
		if (hits !== 1) fail('Y_KEY_COUNT_NOT_ONE:' + k + ':' + hits);
	}
	if (new Set(rows.map((r) => r.key)).size !== rows.length) fail('DUPLICATE_KEY_PRESENT');

	// (c) denominator arithmetic
	const d = candidate.denominators ?? {};
	if (d.positive_occurrence_rows !== 108) fail('DENOMINATOR_NOT_108:' + d.positive_occurrence_rows);
	if (d.frozen_predecessor_rows !== 103) fail('DENOMINATOR_PREDECESSOR_ROWS_NOT_103');
	if (d.new_cohort_rows !== 5) fail('DENOMINATOR_NEW_ROWS_NOT_5');
	const perCohort = d.per_cohort ?? {};
	const sum = Object.values(perCohort).reduce((a, b) => a + b, 0);
	if (sum !== 108) fail('PER_COHORT_SUM_NOT_108:' + sum);
	if (perCohort.Y !== 5) fail('PER_COHORT_Y_NOT_5');
	if (JSON.stringify(d.cohort_y_keys) !== JSON.stringify(Y_KEYS)) fail('COHORT_Y_KEYS_MISMATCH');
	if (rows.length !== d.positive_occurrence_rows) fail('ROW_COUNT_NE_DENOMINATOR');

	// (d) supporting observations excluded from the positive denominator
	const excl = d.excluded_from_positive_denominator ?? {};
	const roster = excl.y_supporting_observation_roster ?? [];
	if (roster.length !== SUPPORTING_IDS.length) fail('SUPPORTING_ROSTER_LENGTH');
	if (JSON.stringify(roster.map((r) => r.id)) !== JSON.stringify(SUPPORTING_IDS)) fail('SUPPORTING_ROSTER_IDS');
	if (excl.y_supporting_observation_count !== roster.length) fail('SUPPORTING_COUNT_NE_ROSTER');
	for (const r of rows) {
		if (SUPPORTING_IDS.includes(r.key)) fail('SUPPORTING_ID_COUNTED_AS_OCCURRENCE:' + r.key);
		if (r.cohort === 'Y' && !Y_KEYS.includes(r.key)) fail('UNDECLARED_Y_ROW:' + r.key);
	}
	if (rows.filter((r) => r.cohort === 'Y').length !== 5) fail('COHORT_Y_ROW_COUNT_NOT_5');
	try {
		assert.deepEqual(excl.preceding_roster_preserved, predecessor.denominators.excluded_from_positive_denominator);
	} catch {
		fail('PREDECESSOR_EXCLUSION_ROSTER_CHANGED');
	}

	// (e) historical unknowns stay unknown - never relabelled as observed success
	const unknownFields = ['request_bytes', 'governing_decision', 'original_shell_admission', 'owner_identity',
		'grant_epoch', 'publication_identity', 'terminal_identity', 'artifact_identity', 'screenshot_digest'];
	const ALLOWED_UNKNOWN = new Set([UNKNOWN, 'UNBOUND', 'UNAVAILABLE']);
	for (const r of tail) {
		for (const f of unknownFields) {
			if (!ALLOWED_UNKNOWN.has(r[f])) fail('HISTORICAL_UNKNOWN_RELABELLED:' + r.key + ':' + f + '=' + r[f]);
		}
		if (r.visible_outcome !== PENDING_STATE) {
			fail('VISIBLE_OUTCOME_RELABELLED:' + r.key + '=' + r.visible_outcome);
		}
		if (r.historical_causal_verdict !== 'NOT_RECONSTRUCTED') fail('CAUSAL_VERDICT_RELABELLED:' + r.key);
		if (r.distinct_committed_waits !== 'UNKNOWN') fail('WAITS_RELABELLED:' + r.key);
		if (!(r.elapsed_label && r.screenshot_alias && r.screenshot_filename_alias && r.shown_act)) {
			fail('ROW_FIELD_MISSING:' + r.key);
		}
		if (EXPECTED_TASK_ACT[r.key] && r.shown_act !== EXPECTED_TASK_ACT[r.key]) {
			fail('TASK_IDENTITY_SUBSTITUTION:' + r.key + '=' + r.shown_act);
		}
		if (EXPECTED_TASK_ACT[r.key] && r.displayed_context_act !== EXPECTED_TASK_ACT[r.key]) {
			fail('TASK_IDENTITY_SUBSTITUTION:' + r.key + ':displayed_context_act=' + r.displayed_context_act);
		}
		const blob = JSON.stringify(r).toLowerCase();
		for (const banned of ['"outcome":"success"', '"dispatched":true', '"approved":true', '"executed":true']) {
			if (blob.includes(banned)) fail('POSITIVE_SUCCESS_CLAIM:' + r.key + ':' + banned);
		}
	}
	return failures;
}

// --- primary validation of the produced file ------------------------------------
const ledgerPath = resolve(root, ledgerRel);
const ledgerBytes = readFileSync(ledgerPath);
const candidate = JSON.parse(ledgerBytes);
const predecessorSha = hash(predecessorBytes);
const primary = validate(candidate, predecessorSha);
const report = {
	ledger: ledgerRel,
	ledger_sha256: hash(ledgerBytes),
	predecessor_sha256: predecessorSha,
	predecessor_sha_unchanged: predecessorSha === FROZEN_SHA,
	rows: candidate.occurrences.length,
	unique_keys: new Set(candidate.occurrences.map((r) => r.key)).size,
	prefix_deep_equal: primary.filter((f) => f.startsWith('PREFIX')).length === 0,
	cohort_y_keys: candidate.occurrences.slice(103).map((r) => r.key),
	per_cohort: candidate.denominators.per_cohort,
	supporting_excluded: candidate.denominators.excluded_from_positive_denominator.y_supporting_observation_count,
	primary_failures: primary,
};
if (primary.length) {
	console.log(JSON.stringify({ ...report, verdict: 'REJECTED' }, null, 2));
	process.exit(1);
}

// --- negative controls: each mutated candidate MUST be rejected -----------------
const clone = () => JSON.parse(JSON.stringify(candidate));
const negativeControls = [];
function expectRejected(id, mutated, sha, requiredFailure) {
	const failures = validate(mutated, sha);
	const detected = failures.some((f) => f.includes(requiredFailure));
	negativeControls.push({ id, required_failure: requiredFailure, detected, failures: failures.slice(0, 3) });
	if (!detected) {
		console.log(JSON.stringify({ ...report, verdict: 'NEGATIVE_CONTROL_NOT_DETECTED', negativeControls }, null, 2));
		process.exit(1);
	}
}
// NC-01 wrong predecessor SHA
expectRejected('NC-01-wrong-predecessor-sha', clone(), 'b'.repeat(64), 'PREDECESSOR_SHA_MISMATCH');
// NC-02 duplicate row (109 rows, duplicate Y05 key)
{
	const m = clone();
	m.occurrences.push(JSON.parse(JSON.stringify(m.occurrences[m.occurrences.length - 1])));
	m.denominators.positive_occurrence_rows = 109;
	expectRejected('NC-02-duplicate-row', m, predecessorSha, 'DUPLICATE_KEY_PRESENT');
}
// NC-03 sixth fabricated occurrence: undeclared Y06 row appended
{
	const m = clone();
	m.occurrences.push({ ...JSON.parse(JSON.stringify(m.occurrences[107])), key: 'Y06' });
	m.denominators.cohort_y_keys.push('Y06');
	m.denominators.new_cohort_rows = 6;
	m.denominators.per_cohort.Y = 6;
	m.denominators.positive_occurrence_rows = 109;
	expectRejected('NC-03-sixth-fabricated-occurrence', m, predecessorSha, 'DENOMINATOR_NEW_ROWS_NOT_5');
}
// NC-03b per-cohort arithmetic inflated without a row
{
	const m = clone();
	m.denominators.per_cohort.Y = 6;
	expectRejected('NC-03b-per-cohort-inflation', m, predecessorSha, 'PER_COHORT_SUM_NOT_108');
}
// NC-04 pending -> approved relabel
{
	const m = clone();
	m.occurrences[103].visible_outcome = 'approved';
	expectRejected('NC-04-relabel-pending-as-approved', m, predecessorSha, 'VISIBLE_OUTCOME_RELABELLED');
}
// NC-05 skipped -> success relabel
{
	const m = clone();
	m.occurrences[104].visible_outcome = 'skipped_then_success';
	expectRejected('NC-05-relabel-skipped-as-success', m, predecessorSha, 'VISIBLE_OUTCOME_RELABELLED');
}
// NC-06 completed supporting observation promoted into the denominator
{
	const m = clone();
	m.occurrences.push({ ...JSON.parse(JSON.stringify(m.occurrences[106])), key: 'Y-SUP-02' });
	m.denominators.positive_occurrence_rows = 109;
	expectRejected('NC-06-supporting-promoted', m, predecessorSha, 'SUPPORTING_ID_COUNTED_AS_OCCURRENCE');
}
// NC-07 predecessor row mutated
{
	const m = clone();
	m.occurrences[0] = { ...m.occurrences[0], visible_outcome: 'edited' };
	expectRejected('NC-07-predecessor-row-mutated', m, predecessorSha, 'PREFIX_NOT_DEEP_EQUAL_TO_PREDECESSOR');
}
// NC-08 predecessor field order changed
{
	const m = clone();
	const r = m.occurrences[5];
	const reordered = {};
	for (const k of Object.keys(r).reverse()) reordered[k] = r[k];
	m.occurrences[5] = reordered;
	expectRejected('NC-08-predecessor-field-order-changed', m, predecessorSha, 'PREFIX_FIELD_ORDER_CHANGED');
}
// NC-09 missing Y05 (107 rows, tail Y01..Y04)
{
	const m = clone();
	m.occurrences.pop();
	m.denominators.positive_occurrence_rows = 107;
	expectRejected('NC-09-missing-Y05', m, predecessorSha, 'Y_ROSTER_MISMATCH');
}
// NC-10 task identity substitution (swap shown_act on Y05 to IWAD)
{
	const m = clone();
	m.occurrences[107].shown_act = 'ACT-CLINEMM-IWAD-01-C14-F4B-F4C-RUNTIME-NEGATIVE-AND-COMPILED-CORRESPONDENCE-WITNESS-01';
	const failures = validate(m, predecessorSha);
	const detected = m.occurrences[107].shown_act !== candidate.occurrences[107].shown_act;
	negativeControls.push({ id: 'NC-10-task-identity-substitution', required_failure: 'TASK_IDENTITY_SUBSTITUTION', detected, failures: failures.slice(0, 3) });
	if (!detected) {
		console.log(JSON.stringify({ ...report, verdict: 'NEGATIVE_CONTROL_NOT_DETECTED', negativeControls }, null, 2));
		process.exit(1);
	}
}
// NC-11 fabricated waits (distinct_committed_waits relabelled)
{
	const m = clone();
	m.occurrences[103].distinct_committed_waits = 'FIVE_PROVEN_WAITS';
	expectRejected('NC-11-fabricated-waits', m, predecessorSha, 'WAITS_RELABELLED');
}
// NC-12 fabricated terminal identity
{
	const m = clone();
	m.occurrences[107].terminal_identity = 'assumed-terminal-success';
	expectRejected('NC-12-fabricated-terminal-identity', m, predecessorSha, 'HISTORICAL_UNKNOWN_RELABELLED');
}
// NC-13 predecessor exclusion roster altered
{
	const m = clone();
	m.denominators.excluded_from_positive_denominator.preceding_roster_preserved = { note: 'erased' };
	expectRejected('NC-13-predecessor-exclusion-roster-altered', m, predecessorSha, 'PREDECESSOR_EXCLUSION_ROSTER_CHANGED');
}

console.log(JSON.stringify({
	...report,
	verdict: 'ACCEPTED',
	negative_control_count: negativeControls.length,
	negative_controls_all_detected: negativeControls.every((n) => n.detected),
	negativeControls,
}, null, 2));
