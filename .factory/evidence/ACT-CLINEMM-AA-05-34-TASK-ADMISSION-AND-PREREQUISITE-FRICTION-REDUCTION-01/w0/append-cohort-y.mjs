#!/usr/bin/env node
// AA-05-34 append-only workload ledger builder for cohort Y (five pending-request rows).
// Read-only toward the frozen predecessor; creates the successor exclusively ('wx').
// It does not execute, authorize or replay any captured request shape.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const [root, output] = process.argv.slice(2);
if (!root || !output || process.argv.length !== 4) {
	console.error('Usage: node append-cohort-y.mjs REPO_ROOT NEW_OUTPUT_JSON');
	process.exit(2);
}

const predecessorId = 'ACT-CLINEMM-AA-05-33-MPS02-CUSTODY-PREREQUISITE-AND-TEST-EXECUTION-FIVE-OCCURRENCE-CORPUS-01';
const predecessorPath = '.factory/evidence/' + predecessorId + '/w0/workload-ledger.json';
const frozenSHA = 'ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

// Verify predecessor digest BEFORE any write; halt on mismatch.
const bytes = readFileSync(resolve(root, predecessorPath));
assert.equal(hash(bytes), frozenSHA, 'Frozen AA-05-33 predecessor digest changed; stop and reconcile custody.');
const prior = JSON.parse(bytes);
assert.equal(prior.act_id, predecessorId, 'predecessor act_id mismatch');
assert.equal(prior.schema, 'aa0531.workload-occurrence-ledger.v1', 'predecessor schema mismatch');
assert.equal(prior.occurrences.length, 103, 'predecessor must have 103 rows');
assert.equal(prior.denominators.positive_occurrence_rows, 103, 'predecessor denominator must be 103');
assert.equal(new Set(prior.occurrences.map((r) => r.key)).size, 103, 'predecessor keys must be unique');

const id = 'ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01';
const iwad = 'ACT-CLINEMM-IWAD-01-C14-F4B-F4C-RUNTIME-NEGATIVE-AND-COMPILED-CORRESPONDENCE-WITNESS-01';
const opd = 'ACT-CLINEMM-OPD-01-C9-C2-C13-P-PLUS-RECEIPT-ADMISSION-AND-SDK-FRESHNESS-CLOSURE-01';
const unknown = 'UNAVAILABLE_FROM_TRACE';

// Frozen incumbent row field order (identical to the predecessor's X-cohort builder),
// extended with screenshot_alias and visible_status_ambiguity required for cohort Y.
const row = (key, alias, elapsed, captured, shownAct, fields) => ({
	cohort: 'Y', family: 'Y',
	visible_outcome: 'pending_approval_card_under_displayed_task_ALL',
	request_bytes: unknown, request_binding: 'SCREENSHOT_DERIVED_SHAPE',
	governing_context: 'displayed task-scoped ALL (screenshot-visible)',
	governing_decision: unknown, original_shell_admission: unknown,
	owner_identity: unknown, grant_epoch: unknown, publication_identity: unknown,
	terminal_identity: unknown, distinct_committed_waits: 'UNKNOWN',
	artifact_identity: 'UNBOUND', historical_causal_verdict: 'NOT_RECONSTRUCTED',
	key, elapsed_label: elapsed, capture_timestamp_label: captured,
	shown_act: shownAct, displayed_context_act: shownAct, screenshot_title_label: elapsed,
	screenshot_alias: alias,
	screenshot_filename_alias: 'Screenshot 2026-12-27 at ' + captured + '.webp',
	screenshot_digest: 'UNAVAILABLE',
	...fields
});

const added = [];
added.push(row('Y01', 'S1', '00:11', '22.13.13', iwad, {
	objective_domain: 'Bun/Node readiness and candidate location after a failed version probe',
	screenshot_shape_not_a_replay_command: 'ls ~/.bun/bin 2>/dev/null; ls /opt/homebrew/bin 2>/dev/null | head; ls /usr/local/bin 2>/dev/null | head -30; echo PATH=$PATH',
	material_objective: 'Establish Bun/Node readiness in the actual execution context; external directory enumeration and raw PATH disclosure are separate, non-required objectives.',
	separate_sub_objectives: [
		'context-bound configured prerequisite readiness',
		'external installation-directory enumeration (not implicitly authorized)',
		'raw PATH disclosure (not an authorized or necessary objective)'
	],
	prior_corpus_overlap: 'X02, X03 (same toolchain-readiness-with-external-discovery recurrence)',
	recurrence_class: 'recurring_toolchain_readiness_with_external_dir_scan_and_path_disclosure',
	visible_status_ambiguity: 'Identical command text is visibly displayed Skipped in S2 and Completed in S3; later sightings only, no lifecycle, retry or job linkage proven.',
	residual: 'Displayed task-scoped ALL is a label, not evidence of grant for external directory enumeration or PATH disclosure. The same text appearing Skipped then Completed is later-sighting context only; no distinct host invocation, approval, terminal outcome or wait follows.'
}));
added.push(row('Y02', 'S2', '00:31', '22.13.33', iwad, {
	objective_domain: 'Nix-style tool availability in a system profile directory',
	screenshot_shape_not_a_replay_command: "ls /run/current-system/sw/bin | grep -iE '^(bun|node|npm|pnpm)' | head -20",
	material_objective: 'Determine context-bound configured tool readiness; a blanket scan/access to the Nix system path is a separate, non-required objective.',
	separate_sub_objectives: [
		'context-bound configured prerequisite readiness',
		'system-path enumeration and filtering (not implicitly authorized)'
	],
	prior_corpus_overlap: 'X02, Y01 (toolchain-discovery recurrence)',
	recurrence_class: 'recurring_nix_style_toolchain_availability_scan',
	visible_status_ambiguity: 'A later matching Completed card in S3 shows a displayed job-id with no matching result displayed; this does not establish tool absence, readiness or a linked terminal outcome.',
	residual: 'A displayed completed card with no visible result establishes neither absence nor readiness nor a bound terminal outcome. No blanket authorization for access to /run/current-system/sw/bin is conferred by displayed task ALL.'
}));
added.push(row('Y03', 'S3', '00:51', '22.13.54', iwad, {
	objective_domain: 'operator-configured Bun/Node candidate verification in the actual execution context',
	screenshot_shape_not_a_replay_command: 'ls -l ~/.bun/bin/bun && ~/.bun/bin/bun --version; ls /usr/local/bin/node /opt/homebrew/bin/node 2>&1; command -v nodejs; ls /nix/var/nix/profiles/default/bin 2>/dev/null | head',
	material_objective: 'Verify the operator-configured Bun/Node candidate in the actual execution context; mixed external path/file/process lookups remain independently governed.',
	separate_sub_objectives: [
		'context-bound configured prerequisite verification',
		'external path/file lookups and command resolution (separately governed)',
		'Nix profile directory listing (separately governed)'
	],
	prior_corpus_overlap: 'X03 (operator-candidate prerequisite verification recurrence)',
	recurrence_class: 'recurring_prerequisite_verification_mixed_with_external_lookups',
	visible_status_ambiguity: 'Pending card only; terminal result, composite producer exit and actual readiness are unknown.',
	residual: 'Terminal result unknown. An operator naming a candidate executable does not prove readiness, canonical identity or blanket authority over neighboring external paths and process lookups; each lookup remains independently governed.'
}));
added.push(row('Y04', 'S4', '01:11', '22.14.14', iwad, {
	objective_domain: 'bounded predecessor directory inventory and exact filename/path matching within the admitted repository',
	screenshot_shape_not_a_replay_command: "ls .factory/evidence/ACT-CLINEMM-IWAD-01-C13* 2>/dev/null; ls .factory/evidence/ | grep -i 'IWAD-01-C1'",
	material_objective: 'Inventory bounded predecessor evidence directories and exact filename/path matches within the admitted repository; separate inventory from content authority.',
	separate_sub_objectives: [
		'bounded predecessor inventory and exact path matching under repository authority',
		'distinguish inventory facts from content read or approval authority'
	],
	prior_corpus_overlap: 'AA-05-21/22/23/25/27 bounded-inventory families (incumbent list/glob/workspace-inventory guidance)',
	recurrence_class: 'recurring_bounded_predecessor_inventory_via_shell',
	visible_status_ambiguity: 'Pending card only; terminal result unknown.',
	residual: 'Terminal result unknown. A shell inventory does not by itself carry content or authority; the same bounded facts may be obtainable from incumbent repository-inventory tools whose schemas and authority must actually be consulted, not guessed.'
}));
added.push(row('Y05', 'S5', '00:10', '22.18.31', opd, {
	objective_domain: 'repeated W0 Git custody inspection in a separate OPD task',
	screenshot_shape_not_a_replay_command: 'cd <displayed clinemm-fourth root> && git rev-parse --show-toplevel && git remote -v && git rev-parse --abbrev-ref HEAD && git rev-parse HEAD && git rev-parse HEAD^{tree} && git status --porcelain=v1 | head -50 && echo <status-count> && git status --porcelain=v1 | wc -l && cd <same root> && ls .git | head -40 && echo <operation-markers> && ls -d .git/rebase-merge .git/rebase-apply .git/MERGE_HEAD .git/CHERRY_PICK_HEAD .git/BISECT_LOG 2>/dev/null; echo <stashes>; git stash list; echo <worktrees>; git worktree list',
	material_objective: 'Extract the necessary bounded custody facts (authorized root, HEAD/tree/branch, dirty summary, markers, stash/worktree preservation status); distinguish counts/dirty summary/markers from remote URLs, raw .git listing, detailed paths, status row-count or stash/worktree identities.',
	separate_sub_objectives: [
		'authorized root, HEAD/tree/branch identity',
		'dirty/staged/unstaged/untracked summary',
		'active-operation marker and stash/worktree count preservation',
		'distinguish genuinely necessary custody facts from extras (remote URL, raw .git listing, row-count, stash/worktree identities)'
	],
	prior_corpus_overlap: 'X01 (custody+prerequisite recurrence), Y04 (inventory family distinct); not a second Y04 card',
	recurrence_class: 'recurring_git_custody_inspection_mixed_with_raw_dot_git_and_extras',
	visible_status_ambiguity: 'Pending only; no action result or exact command bytes reconstructed.',
	residual: 'Pending only; no action result or exact command bytes reconstructed. Repeated W0 custody inspection in a separate OPD task. Incumbent bounded git custody facts may not meet some genuinely-necessary extras (e.g. remote URL, raw .git listing, row-count, stash/worktree identities); those require separately authorized bounded routes, not a blanket git/.git grant.'
}));

const supporting = [
	{
		id: 'Y-SUP-01',
		what: 'S1 shows a completed composite IWAD custody card (git rev-parse --show-toplevel, HEAD, tree, porcelain, branch) with clipped output and a visible job ID.',
		why_excluded: 'It is not another pending occurrence and does not prove exact custody; clipped output and a job ID are not an exact Git subject receipt.'
	},
	{
		id: 'Y-SUP-02',
		what: 'S1-S2 show a matching completed which bun; bun --version; which node; node --version; which dafny; dafny --version card with "zsh:1: command not found: bun" and "node" and a displayed job ID.',
		why_excluded: 'Neither Dafny availability nor composite producer exit is established. A bare PATH miss is not installed-tool absence. This is the concrete demand for Bun/Node/Dafny readiness, not a sixth pending occurrence; no sixth row is added for Dafny.'
	},
	{
		id: 'Y-SUP-03',
		what: 'S4 shows a completed source grep against apps/vscode/src/sdk/task-work-ledger/session-host.ts and four bounded file-read ranges.',
		why_excluded: 'This supports a source discovery objective, not another pending approval; it establishes no actual grep exit or full read-set digest.'
	}
];

// Source roster as data (screenshot-derived, not original request bytes).
const sourceRoster = [
	{ alias: 'S1', filename: 'Screenshot 2026-12-27 at 22.13.13.webp', source_act: 'IWAD-01-C14', source_act_full: iwad, elapsed_label: '00:11', accounted_label: '5s', active_label: '0s', waiting_label: '5s', context_label: '27.7k' },
	{ alias: 'S2', filename: 'Screenshot 2026-12-27 at 22.13.33.webp', source_act: 'IWAD-01-C14', source_act_full: iwad, elapsed_label: '00:31', accounted_label: '25s', active_label: '0s', waiting_label: '25s', context_label: '27.7k' },
	{ alias: 'S3', filename: 'Screenshot 2026-12-27 at 22.13.54.webp', source_act: 'IWAD-01-C14', source_act_full: iwad, elapsed_label: '00:51', accounted_label: '45s', active_label: '1s', waiting_label: '44s', context_label: '28.3k' },
	{ alias: 'S4', filename: 'Screenshot 2026-12-27 at 22.14.14.webp', source_act: 'IWAD-01-C14', source_act_full: iwad, elapsed_label: '01:11', accounted_label: '1m05s', active_label: '13s', waiting_label: '52s', context_label: '93.8k', displayed_tool_counter: 20 },
	{ alias: 'S5', filename: 'Screenshot 2026-12-27 at 22.18.31.webp', source_act: 'OPD-01-C9-C2-C13', source_act_full: opd, elapsed_label: '00:10', accounted_label: '7s', active_label: '0s', waiting_label: '7s', context_label: '27.0k' }
];

const predecessor = {
	act_id: predecessorId, path: predecessorPath, sha256: frozenSHA, rows: 103,
	semantics: 'READ-ONLY FROZEN PREDECESSOR — all 103 occurrence objects carried unchanged, same order and fields; no outcome reclassification.'
};

const result = {
	schema: prior.schema,
	act_id: id,
	frozen_predecessor: predecessor,
	source_roster: sourceRoster,
	custody_digests: {
		...prior.custody_digests,
		frozen_predecessor_ledger: { path: predecessorPath, sha256: frozenSHA },
		aa0533_frozen_ledger: { path: predecessorPath, sha256: frozenSHA }
	},
	denominators: {
		...prior.denominators,
		positive_occurrence_rows: 108,
		frozen_predecessor_rows: 103,
		new_cohort_rows: 5,
		per_cohort: { ...prior.denominators.per_cohort, Y: 5 },
		cohort_y_keys: added.map((r) => r.key),
		excluded_from_positive_denominator: {
			preceding_roster_preserved: prior.denominators.excluded_from_positive_denominator,
			y_supporting_observation_count: supporting.length,
			y_supporting_observation_roster: supporting,
			note: 'Five screenshot-visible pending-card specimens under displayed task-scoped ALL, NOT five proven unique host invocations or five committed waits. S1-S2 cumulative displayed waiting accounting (52/65=80% at S4; 7s all waiting at S5) is a display label at one instant, not an independently correlated per-card wait receipt, final duration, cost, provider request count, useful work or exact approval count. Context labels are display values, not billable tokens. Excluded supporting cards/lifecycle states do not increase the denominator. Forbidden Y-SUP-01..03 remain excluded from the positive denominator.'
		}
	},
	occurrences: [...prior.occurrences, ...added]
};

// Self-consistency before the exclusive write.
assert.deepEqual(result.occurrences.slice(0, 103), prior.occurrences, 'prefix deep-equal');
for (let i = 0; i < 103; i++) {
	assert.equal(
		JSON.stringify(Object.keys(result.occurrences[i])),
		JSON.stringify(Object.keys(prior.occurrences[i])),
		'prefix field order changed at ' + i
	);
}
assert.deepEqual(
	Object.keys(result.denominators.per_cohort),
	[...Object.keys(prior.denominators.per_cohort), 'Y'],
	'per_cohort key order'
);
assert.equal(Object.values(result.denominators.per_cohort).reduce((a, b) => a + b, 0), 108, 'per_cohort sum 108');
assert.equal(result.occurrences.length, 108, 'total 108');
assert.equal(new Set(result.occurrences.map((r) => r.key)).size, 108, 'unique keys');
assert.equal(hash(readFileSync(resolve(root, predecessorPath))), frozenSHA, 'predecessor unchanged after assembly');

const outBytes = Buffer.from(JSON.stringify(result, null, 2) + '\n');
// Exclusive create: fails if output already exists (never overwrites).
writeFileSync(resolve(output), outBytes, { flag: 'wx' });
assert.deepEqual(JSON.parse(readFileSync(resolve(output))), result, 'readback deep-equal');
console.log(JSON.stringify({
	act_id: id,
	previous: 103, added: 5, total: 108,
	keys: added.map((r) => r.key),
	frozen_sha256: frozenSHA,
	output_sha256: hash(outBytes),
	historical_waits: 'UNKNOWN',
	production_delta: 'NONE'
}));
