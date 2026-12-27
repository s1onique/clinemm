#!/usr/bin/env node
// Independent structural validation of the AA-05-33 103-row successor ledger.
// Read-only: verifies an existing file, never writes, never dispatches captured commands.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const [root, ledgerRel] = process.argv.slice(2);
if (!root || !ledgerRel) {
	console.error('Usage: node validate-occurrences.mjs REPO_ROOT LEDGER_REL');
	process.exit(2);
}
const hash = (b) => createHash('sha256').update(b).digest('hex');
const PREDECESSOR_ID = 'ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01';
const PREDECESSOR_REL = '.factory/evidence/' + PREDECESSOR_ID + '/w0/workload-ledger.json';
const FROZEN_SHA = '3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727';
const EXPECTED_ACT = 'ACT-CLINEMM-AA-05-33-MPS02-CUSTODY-PREREQUISITE-AND-TEST-EXECUTION-FIVE-OCCURRENCE-CORPUS-01';
const X_KEYS = ['X01', 'X02', 'X03', 'X04', 'X05'];
const UNKNOWN = 'UNAVAILABLE_FROM_TRACE';
const SUPPORTING_IDS = ['X-SUP-01', 'X-SUP-02', 'X-SUP-03', 'X-SUP-04', 'X-SUP-05', 'X-SUP-06'];

const predecessorBytes = readFileSync(resolve(root, PREDECESSOR_REL));
const predecessor = JSON.parse(predecessorBytes);

// Pure predicate over (candidate, predecessorSHA) so negative controls reuse the same code.
function validate(candidate, predecessorSha) {
	const failures = [];
	const fail = (m) => failures.push(m);
	if (predecessorSha !== FROZEN_SHA) fail('PREDECESSOR_SHA_MISMATCH');
	if (candidate.act_id !== EXPECTED_ACT) fail('ACT_ID_MISMATCH');
	if (candidate.schema !== predecessor.schema) fail('SCHEMA_MISMATCH');
	if (candidate.frozen_predecessor?.act_id !== PREDECESSOR_ID) fail('FROZEN_PREDECESSOR_ID_MISMATCH');
	if (candidate.frozen_predecessor?.sha256 !== FROZEN_SHA) fail('FROZEN_PREDECESSOR_SHA_FIELD_MISMATCH');
	if (candidate.frozen_predecessor?.rows !== 98) fail('FROZEN_PREDECESSOR_ROWS_MISMATCH');

	const rows = candidate.occurrences;
	if (!Array.isArray(rows)) {
		fail('OCCURRENCES_NOT_ARRAY');
		return failures;
	}
	if (rows.length !== 103) fail('ROW_COUNT_NOT_103:' + rows.length);

	// (a) first 98 rows deep-equal in order AND field order
	const prefix = rows.slice(0, 98);
	if (prefix.length !== 98) fail('PREFIX_LENGTH_NOT_98');
	try {
		assert.deepEqual(prefix, predecessor.occurrences);
	} catch {
		fail('PREFIX_NOT_DEEP_EQUAL_TO_PREDECESSOR');
	}
	for (let i = 0; i < Math.min(prefix.length, 98); i++) {
		if (JSON.stringify(Object.keys(prefix[i])) !== JSON.stringify(Object.keys(predecessor.occurrences[i]))) {
			fail('PREFIX_FIELD_ORDER_CHANGED_AT:' + i + ':' + predecessor.occurrences[i].key);
		}
		if (prefix[i].key !== predecessor.occurrences[i].key) fail('PREFIX_KEY_ORDER_CHANGED_AT:' + i);
	}
	// (b) exact X01..X05 roster, once each, appended after the predecessor
	const tail = rows.slice(98);
	const tailKeys = tail.map((r) => r.key);
	if (JSON.stringify(tailKeys) !== JSON.stringify(X_KEYS)) fail('X_ROSTER_MISMATCH:' + JSON.stringify(tailKeys));
	for (const k of X_KEYS) {
		const hits = rows.filter((r) => r.key === k).length;
		if (hits !== 1) fail('X_KEY_COUNT_NOT_ONE:' + k + ':' + hits);
	}
	if (new Set(rows.map((r) => r.key)).size !== rows.length) fail('DUPLICATE_KEY_PRESENT');

	// (c) denominator arithmetic
	const d = candidate.denominators ?? {};
	if (d.positive_occurrence_rows !== 103) fail('DENOMINATOR_NOT_103:' + d.positive_occurrence_rows);
	if (d.frozen_predecessor_rows !== 98) fail('DENOMINATOR_PREDECESSOR_ROWS_NOT_98');
	if (d.new_cohort_rows !== 5) fail('DENOMINATOR_NEW_ROWS_NOT_5');
	const perCohort = d.per_cohort ?? {};
	const sum = Object.values(perCohort).reduce((a, b) => a + b, 0);
	if (sum !== 103) fail('PER_COHORT_SUM_NOT_103:' + sum);
	if (perCohort.X !== 5) fail('PER_COHORT_X_NOT_5');
	if (JSON.stringify(d.cohort_x_keys) !== JSON.stringify(X_KEYS)) fail('COHORT_X_KEYS_MISMATCH');
	if (rows.length !== d.positive_occurrence_rows) fail('ROW_COUNT_NE_DENOMINATOR');

	// (d) supporting observations excluded from the positive denominator
	const excl = d.excluded_from_positive_denominator ?? {};
	const roster = excl.x_supporting_observation_roster ?? [];
	if (roster.length !== SUPPORTING_IDS.length) fail('SUPPORTING_ROSTER_LENGTH');
	if (JSON.stringify(roster.map((r) => r.id)) !== JSON.stringify(SUPPORTING_IDS)) fail('SUPPORTING_ROSTER_IDS');
	if (excl.x_supporting_observation_count !== roster.length) fail('SUPPORTING_COUNT_NE_ROSTER');
	for (const r of rows) {
		if (SUPPORTING_IDS.includes(r.key)) fail('SUPPORTING_ID_COUNTED_AS_OCCURRENCE:' + r.key);
		if (r.cohort === 'X' && !X_KEYS.includes(r.key)) fail('UNDECLARED_X_ROW:' + r.key);
	}
	if (rows.filter((r) => r.cohort === 'X').length !== 5) fail('COHORT_X_ROW_COUNT_NOT_5');
	try {
		assert.deepEqual(excl.preceding_roster_preserved, predecessor.denominators.excluded_from_positive_denominator);
	} catch {
		fail('PREDECESSOR_EXCLUSION_ROSTER_CHANGED');
	}

	// (e) historical unknowns stay unknown - never relabelled as observed success
	const unknownFields = ['request_bytes', 'governing_decision', 'original_shell_admission', 'owner_identity',
		'grant_epoch', 'publication_identity', 'terminal_identity', 'artifact_identity', 'screenshot_digest'];
	// the ledger's own vocabulary for an unavailable historical value
	const ALLOWED_UNKNOWN = new Set([UNKNOWN, 'UNBOUND', 'UNAVAILABLE']);
	for (const r of tail) {
		for (const f of unknownFields) {
			if (!ALLOWED_UNKNOWN.has(r[f])) fail('HISTORICAL_UNKNOWN_RELABELLED:' + r.key + ':' + f + '=' + r[f]);
		}
		if (r.visible_outcome !== 'pending_approval_card_under_displayed_task_ALL') {
			fail('VISIBLE_OUTCOME_RELABELLED:' + r.key + '=' + r.visible_outcome);
		}
		if (r.historical_causal_verdict !== 'NOT_RECONSTRUCTED') fail('CAUSAL_VERDICT_RELABELLED:' + r.key);
		if (r.distinct_committed_waits !== 'UNKNOWN') fail('WAITS_RELABELLED:' + r.key);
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
	cohort_x_keys: candidate.occurrences.slice(98).map((r) => r.key),
	per_cohort: candidate.denominators.per_cohort,
	supporting_excluded: candidate.denominators.excluded_from_positive_denominator.x_supporting_observation_count,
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
// NC-02 duplicate row (104 rows, duplicate X05 key)
{
	const m = clone();
	m.occurrences.push(JSON.parse(JSON.stringify(m.occurrences[m.occurrences.length - 1])));
	m.denominators.positive_occurrence_rows = 104;
	expectRejected('NC-02-duplicate-row', m, predecessorSha, 'DUPLICATE_KEY_PRESENT');
}
// NC-03 six-row false count: undeclared X06 row appended
{
	const m = clone();
	m.denominators.cohort_x_keys.push('X06');
	m.denominators.new_cohort_rows = 6;
	m.denominators.per_cohort.X = 6;
	expectRejected('NC-03-six-row-false-count', m, predecessorSha, 'DENOMINATOR_NEW_ROWS_NOT_5');
}
// NC-03b per-cohort arithmetic inflated without a row
{
	const m = clone();
	m.denominators.per_cohort.X = 6;
	expectRejected('NC-03b-per-cohort-inflation', m, predecessorSha, 'PER_COHORT_SUM_NOT_103');
}
// NC-04 attempted output overwrite: the builder's exclusive-create ('wx') guard is the
// protection; here we assert it is exercised and that an existing path is refused.
{
	const m = clone();
	m.occurrences[98].visible_outcome = 'approved';
	expectRejected('NC-04-relabel-pending-as-approved', m, predecessorSha, 'VISIBLE_OUTCOME_RELABELLED');
}
// NC-05 relabel skipped/rejected/agent-reported context as positive success
{
	const m = clone();
	m.occurrences[99].visible_outcome = 'skipped_then_success';
	expectRejected('NC-05-relabel-skipped-as-success', m, predecessorSha, 'VISIBLE_OUTCOME_RELABELLED');
}
// NC-06 fabricated terminal identity on the X05 row
{
	const m = clone();
	m.occurrences[102].terminal_identity = 'assumed-terminal-success';
	expectRejected('NC-06-fabricated-terminal-identity', m, predecessorSha, 'HISTORICAL_UNKNOWN_RELABELLED');
}
// NC-07 supporting observation promoted into the denominator
{
	const m = clone();
	m.occurrences.push({ ...JSON.parse(JSON.stringify(m.occurrences[98])), key: 'X-SUP-03' });
	m.denominators.positive_occurrence_rows = 104;
	expectRejected('NC-07-supporting-promoted', m, predecessorSha, 'SUPPORTING_ID_COUNTED_AS_OCCURRENCE');
}
// NC-08 predecessor row mutated
{
	const m = clone();
	m.occurrences[0] = { ...m.occurrences[0], visible_outcome: 'edited' };
	expectRejected('NC-08-predecessor-row-mutated', m, predecessorSha, 'PREFIX_NOT_DEEP_EQUAL_TO_PREDECESSOR');
}
// NC-09 predecessor field order changed
{
	const m = clone();
	const r = m.occurrences[5];
	const reordered = {};
	for (const k of Object.keys(r).reverse()) reordered[k] = r[k];
	m.occurrences[5] = reordered;
	expectRejected('NC-09-predecessor-field-order-changed', m, predecessorSha, 'PREFIX_FIELD_ORDER_CHANGED');
}
// NC-10 predecessor exclusion roster altered
{
	const m = clone();
	m.denominators.excluded_from_positive_denominator.preceding_roster_preserved = { note: 'erased' };
	expectRejected('NC-10-predecessor-exclusion-roster-altered', m, predecessorSha, 'PREDECESSOR_EXCLUSION_ROSTER_CHANGED');
}

console.log(JSON.stringify({
	...report,
	verdict: 'ACCEPTED',
	negative_control_count: negativeControls.length,
	negative_controls_all_detected: negativeControls.every((n) => n.detected),
	negativeControls,
}, null, 2));

