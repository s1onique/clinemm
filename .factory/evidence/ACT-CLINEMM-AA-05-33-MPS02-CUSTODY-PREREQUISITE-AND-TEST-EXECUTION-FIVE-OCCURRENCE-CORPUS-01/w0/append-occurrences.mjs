#!/usr/bin/env node
// Append-only workload ledger builder; does not execute or authorize captured requests.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const [root, output] = process.argv.slice(2);
if (!root || !output || process.argv.length !== 4) {
  console.error('Usage: node append-aa0533-cohort-x.mjs REPO_ROOT NEW_OUTPUT_JSON');
  process.exit(2);
}
const predecessorId = 'ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01';
const predecessorPath = '.factory/evidence/' + predecessorId + '/w0/workload-ledger.json';
const frozenSHA = '3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const bytes = readFileSync(resolve(root, predecessorPath));
assert.equal(hash(bytes), frozenSHA, 'Frozen predecessor digest changed; stop and reconcile custody.');
const prior = JSON.parse(bytes);
assert.equal(prior.act_id, predecessorId);
assert.equal(prior.schema, 'aa0531.workload-occurrence-ledger.v1');
assert.equal(prior.occurrences.length, 98);
assert.equal(prior.denominators.positive_occurrence_rows, 98);
assert.equal(new Set(prior.occurrences.map(r => r.key)).size, 98);

const id = 'ACT-CLINEMM-AA-05-33-MPS02-CUSTODY-PREREQUISITE-AND-TEST-EXECUTION-FIVE-OCCURRENCE-CORPUS-01';
const shown = 'ACT-CLINEMM-MPS-02-SKILL-INVOCATION-MODE-AND-DISCOVERY-INTEROPERABILITY-01';
const unknown = 'UNAVAILABLE_FROM_TRACE';
const row = (key, elapsed, captured, fields) => ({
  cohort: 'X', family: 'X',
  visible_outcome: 'pending_approval_card_under_displayed_task_ALL',
  request_bytes: unknown, request_binding: 'SCREENSHOT_DERIVED_SHAPE',
  governing_context: 'displayed task-scoped ALL (screenshot-visible)',
  governing_decision: unknown, original_shell_admission: unknown,
  owner_identity: unknown, grant_epoch: unknown, publication_identity: unknown,
  terminal_identity: unknown, distinct_committed_waits: 'UNKNOWN',
  artifact_identity: 'UNBOUND', historical_causal_verdict: 'NOT_RECONSTRUCTED',
  key, elapsed_label: elapsed, capture_timestamp_label: captured,
  shown_act: shown, displayed_context_act: shown, screenshot_title_label: elapsed,
  screenshot_filename_alias: 'Screenshot 2026-12-27 at ' + captured + '.webp',
  screenshot_digest: 'UNAVAILABLE',
  ...fields
});
const added = [
  row('X01','00:07','18.53.26',{
    objective_domain: 'mixed repository custody inspection and context-bound toolchain readiness',
    screenshot_shape_not_a_replay_command: 'A single compound card combines working directory, Git root/HEAD/tree/branch/remotes/status, stash/worktree and operation-marker inspection, command resolution and Bun/Node/Dafny version checks; contains shell composition, command substitution, redirection and display bounds.',
    material_objective: 'Establish current authorized repository custody and prerequisites separately in the actual execution context.',
    separate_sub_objectives: ['repository identity and bounded status', 'stash/worktree and active Git operation facts', 'configured prerequisite verification with context-bound provenance', 'truthful bounded-output status'],
    prior_corpus_overlap: 'S01/S03, V01, V04-V06, W01',
    recurrence_class: 'recurring_repository_custody_and_prerequisite_verification_mixed_composition',
    residual: 'No Git fact, executable availability, approval settlement, dispatch or exact wait follows from this pending card. Separate custody and readiness authorities; no blanket approval for composed text.'
  }),
  row('X02','00:20','18.53.38',{
    objective_domain: 'generic prerequisite readiness with candidate external executable roots and raw PATH display',
    screenshot_shape_not_a_replay_command: 'A compound directory listing of candidate Bun executable locations in system and user installation roots, raw PATH output and a bounded user-bin inventory.',
    material_objective: 'Determine readiness of the configured Bun identity in the actual execution context, not enumerate user/system installations.',
    separate_sub_objectives: ['context-bound configured prerequisite verification', 'external discovery (not implicitly authorized)', 'bounded workspace data where independently authorized'],
    prior_corpus_overlap: 'V04-V06, W01',
    recurrence_class: 'recurring_toolchain_readiness_with_external_discovery',
    residual: 'The model says Bun/Node are not on PATH; this is agent-reported context, not independently trusted readiness. A later view shows a matching card as Skipped; supporting lifecycle only, not a denial or completion. No external enumeration or PATH disclosure is authorized by task ALL.'
  }),
  row('X03','00:36','18.53.54',{
    objective_domain: 'operator-suggested executable identity plus external directory inventory and local package manifest inspection',
    screenshot_shape_not_a_replay_command: 'A compound card combining version invocation of the home-based binary suggested by the operator, listing its parent directory and a display-bounded package.json read.',
    material_objective: 'Verify the explicitly identified prerequisite in its actual execution context and inspect the repository package manifest separately.',
    separate_sub_objectives: ['distinguish operator selection of a candidate from proven executable authority/readiness', 'fixed context-bound version verification if specifically authorized', 'external installation directory inspection (separate authority)', 'bounded authorized manifest reading'],
    prior_corpus_overlap: 'V04-V06, W01; generic dependency manifest and prerequisite families',
    recurrence_class: 'recurring_prerequisite_verification_with_operator_candidate_selection',
    residual: 'The visible user message names an executable candidate; it does not prove a host-minted capability, unrestricted directory authority, canonical identity, successful version execution or readiness. The local package manifest may use the independently authorized bounded inspection surface.'
  }),
  row('X04','01:22','18.54.40',{
    objective_domain: 'project-local targeted test invocation with effective cwd, output presentation and producer-result provenance',
    screenshot_shape_not_a_replay_command: 'A Bun script invocation with explicit package-local cwd and one named CLI test target, merging stderr and displaying an output tail of 45 lines. An earlier cd-plus-command-plus-tail form is visibly rejected.',
    material_objective: 'Execute the admitted targeted test in the correct project context, obtaining its own terminal outcome independently of output presentation.',
    separate_sub_objectives: ['effective cwd and executable identity binding', 'exact authorized target and argv; no general shell/script authority', 'producer terminal outcome and exit status independently of bounded tail', 'reformulation delivery without granting new consent'],
    prior_corpus_overlap: 'AA-05-26 execution/structured-result family, AA-05-31 context, W01; AA-05-32 context qualification',
    recurrence_class: 'recurring_bounded_test_execution_and_explicit_cwd_reformulation',
    residual: 'Visible prior rejection text says composed authority could not be established and nothing was executed; its exact structured reason and settlement are unbound. The pending rewritten card still contains a pipeline and stderr merge; replacing cd with an explicit cwd option is not a proof of authority. Test assertions, terminal outcome and actual cwd are unknown.'
  }),
  row('X05','01:38','18.54.57',{
    objective_domain: 'repeated targeted test invocation after a visually displayed code edit and composed-form rejection',
    screenshot_shape_not_a_replay_command: 'A pending targeted Bun invocation with explicit package-local cwd, stderr merge and display tail of 30 lines; a matching command shape above is visibly rejected.',
    material_objective: 'Obtain a lawful, context-bound targeted test execution with truthful producer status and independently bounded result delivery after an edit.',
    separate_sub_objectives: ['one-shot refusal/reformulation lifecycle and explicit retry identity', 'effective cwd, executable, target and applicable consent at launch', 'test producer exit independent of tail/filter completion', 'fresh output bound to the exercised subject; no inference from the displayed diff'],
    prior_corpus_overlap: 'X04, AA-05-26, AA-05-31, W01; W02 only for distinction between exact retention and display truncation',
    recurrence_class: 'recurrent_test_execution_reformulation_under_display_tail',
    residual: 'The rejected card and matching pending shape are supporting observations of an unbound lifecycle; neither identical text nor chronology proves a distinct request, a replay, a retry ID, an approval or a wait. This is a separate screenshot-visible pending-card specimen with a different display bound from X04, not a distinct semantic capability or a proven additional committed approval. A visible diff fragment is not a bound source subject or proof of a passing test.'
  })
];
const supporting = [
  { id: 'X-SUP-01', what: 'Earlier completed Git/evidence directory listing card, partial visible output and job marker before X02.', why_excluded: 'Different completed card; not a new pending occurrence, complete custody proof or correlation receipt.' },
  { id: 'X-SUP-02', what: 'Model reports missing Bun/Node on PATH and skill load; predecessor manifest read is displayed.', why_excluded: 'Agent diagnosis/exposed tool events are context; not trusted readiness or independent evidence of manifest completeness.' },
  { id: 'X-SUP-03', what: 'Later image shows matching X02 listing card Skipped and operator names a specific Bun candidate before X03.', why_excluded: 'Skipped is not DENY or success; candidate selection does not authorize neighboring paths or establish a verification capability.' },
  { id: 'X-SUP-04', what: 'Before X04, cd-plus-test-plus-tail form visibly rejected with composed-authority prose: nothing was executed.', why_excluded: 'Historical displayed refusal only; original request bytes, structured decision, settlement and actual policy revision unavailable.' },
  { id: 'X-SUP-05', what: 'Before X05, explicit-cwd target test plus tail-30 card visibly rejected with same prose; a matching pending shape follows.', why_excluded: 'Not an extra pending-card specimen; no exact correlation or retry ownership is proven.' },
  { id: 'X-SUP-06', what: 'X05 includes cropped code-change text.', why_excluded: 'Not a verified source identity, RED/GREEN result or authorization.' }
];
const predecessor = {
  act_id: predecessorId, path: predecessorPath, sha256: frozenSHA, rows: 98,
  semantics: 'READ-ONLY FROZEN PREDECESSOR — all 98 occurrence objects carried unchanged, same order and fields; no outcome reclassification.'
};
const result = {
  schema: prior.schema, act_id: id, frozen_predecessor: predecessor,
  custody_digests: { ...prior.custody_digests,
    frozen_predecessor_ledger: {path: predecessorPath, sha256: frozenSHA},
    aa0532_frozen_ledger: {path: predecessorPath, sha256: frozenSHA}
  },
  denominators: {
    ...prior.denominators, positive_occurrence_rows: 103,
    frozen_predecessor_rows: 98, new_cohort_rows: 5,
    per_cohort: {...prior.denominators.per_cohort, X: 5},
    cohort_x_keys: added.map(r => r.key),
    excluded_from_positive_denominator: {
      preceding_roster_preserved: prior.denominators.excluded_from_positive_denominator,
      x_supporting_observation_count: supporting.length,
      x_supporting_observation_roster: supporting,
      note: 'Five screenshot-visible pending-card specimens, not five measured waits or confirmed policy defects; excluded supporting cards/lifecycle states do not increase the denominator. Current-source tests cannot reconstruct historical identities.'
    }
  },
  occurrences: [...prior.occurrences, ...added]
};
assert.deepEqual(result.occurrences.slice(0,98), prior.occurrences);
assert.deepEqual(Object.keys(result.denominators.per_cohort), [...Object.keys(prior.denominators.per_cohort),'X']);
assert.equal(Object.values(result.denominators.per_cohort).reduce((a,b)=>a+b,0),103);
assert.equal(result.occurrences.length, 103);
assert.equal(new Set(result.occurrences.map(r=>r.key)).size,103);
assert.equal(hash(readFileSync(resolve(root, predecessorPath))),frozenSHA);
const outBytes = Buffer.from(JSON.stringify(result,null,2)+'\n');
writeFileSync(resolve(output),outBytes,{flag:'wx'});
assert.deepEqual(JSON.parse(readFileSync(resolve(output))), result);
console.log(JSON.stringify({act_id:id,previous:98,added:5,total:103,keys:added.map(r=>r.key),frozen_sha256:frozenSHA,output_sha256:hash(outBytes),historical_waits:'UNKNOWN',production_delta:'NONE'}));
