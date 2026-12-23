# TERMINAL REPORT — ACT-CLINEMM-AA-05-15-FACTORY-INSPECTION-UX-REPAIR-01

```
ACT_ID=ACT-CLINEMM-AA-05-15-FACTORY-INSPECTION-UX-REPAIR-01
REVISION=amended full-corpus implementation and qualification ACT
TERMINAL_DISPOSITION=D2 AA05_15_FULL_CORPUS_REPAIR_PARTIAL
PARENT_STATUS=AA-05-14 remains D2 (unchanged)
ENTRY_HEAD/TREE=1260bdfffb108e5e9ed74f259647a0012d5d639b / 3f600f513861d001af185131b81ed5fe07fc14b1
BRANCH=main; single worktree; git stash list EMPTY at entry (w0/stash-list.txt)
LQA_TART_DEPENDENCY=NONE
```

## PREDECESSOR_MANIFESTS

`shasum -a 256 -c SHA256SUMS` re-verified for the AA-05-12, AA-05-13, AA-05-14 and
AA-05-14-C1 evidence roots: **all entries OK**, nothing modified, nothing reopened.

## EXACT_FROZEN_CORPUS_DENOMINATORS_AND_ALIASES

**NOT PRODUCED IN THIS SESSION.** W0 required a machine-readable frozen occurrence
ledger binding every cohort row (I, J, K, L, M and any earlier AA-05 inspection rows).
This session established the governing production seam and delivered one bounded
production repair with RED/necessary/GREEN and both mandatory gates, but it did NOT
freeze the full occurrence ledger. The full positive denominator therefore remains
**UNFROZEN**; no count is claimed.

## PRODUCTION_DELTA_AND_DOGFOOD_REACHABILITY

A second **bounded reformulation delivery family** for the avoidable
opaque-composition class:

- NEW `sdk/packages/core/src/runtime/command-policy/composition-reformulation.ts`
  — pure structured predicate `isCompositionReformulatable(decision, hostAuthorization, ctx)`
  + `COMPOSITION_REFORMULATION_MODEL_FACING_MESSAGE` / `_REASON_CODE`.
- `sdk/packages/core/src/runtime/command-policy/command-policy-types.ts` — optional
  additive `CommandDecision.refusalClasses?: ReadonlyArray<string>`.
- `sdk/packages/core/src/runtime/command-policy/index.ts` and
  `reformulation-classifier-internal.ts` — export the new family on the same narrow
  host-only internal entrypoint as COMMAND-SAFETY-REFORMULATION01.
- `apps/vscode/src/sdk/sdk-tool-policies.ts` — `withOpaqueAuthorityRefusalClause` now
  attaches the **structured** refusal classification tokens (never raw command text)
  alongside the already-existing prose clause.
- `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` — second one-shot, no-approval-card
  branch inside `runRequestToolApproval`, reusing the incumbent one-shot slot.

Reachability: the branch is on the ordinary `runRequestToolApproval` path of
`SdkInteractionCoordinator` (production composition), so it is reachable in the dogfood
profile with no new capability switch and no environment variable. No new flag was
introduced, so the dogfood feature conservation registry is unchanged.

## REAL_CAUSAL_SEAMS

`path-authority evidence -> getCommandHostAuthorization -> resolveSessionHostAuthorization(all)
-> MvdanShHelper trusted parser evidence -> evaluateCommandToolApprovalWithPlan
-> command-risk evaluateCommandRiskWithParser (refusal classification)
-> SdkInteractionCoordinator.runRequestToolApproval (bounded delivery)`.

## RED_NECESSITY_GREEN

- GREEN: `w1/witness-green.log` — new witness 9/9 passed.
- NECESSITY/RED: with ONLY the coordinator composition branch disabled (`if (false && ...)`)
  the same witness is **2 failed | 7 passed** (`w1/necessity-ablation-red.log`): G1
  (avoidable class publishes no card) and C5 (one-shot bounded slot). Restoring the single
  condition restores GREEN. No other change is required and none was made.

## AUTHORIZATION_AND_PROTECTION_CONSERVATION

Unchanged. No shell authorization rule, approval default, containment policy, scope,
PATH or toolchain environment was modified. The repair confers NO authority:
`approved === false`, the raw composed request is never executed, and the reformulated
work stays governed by `readFiles` / the canonical lattice. Deny rules, R5 and
never-auto-approve are untouched.

Eligibility boundary (frozen): only `composition-leaf-refusal` and
`cwd-composition-ineligible` are AVOIDABLE. `path-authority-unbound` (genuine new
access), `indeterminate-unknown`, an empty and an absent classification all keep the
approval card — the required consent (witness C1/C2/C3/C4).

## REQUIRED_VS_REDUNDANT_PUBLICATIONS (OBSERVED, SOURCE DOMAIN)

| class | publications observed | required? |
| --- | --- | --- |
| avoidable composition (`composition-leaf-refusal`, `cwd-composition-ineligible`) | 0 | redundant → now delivered as bounded guidance |
| `path-authority-unbound` | 1 | REQUIRED consent (preserved) |
| `indeterminate-unknown` / mixed / absent | 1 | fail-closed (preserved) |
| non-ALL mode / non-opaque source | 1 | unchanged |

## ACTUAL_ADMISSION_EXECUTOR_TERMINAL

No command was spawned in any step of this session. No admission, executor invocation or
terminal execution outcome was observed or claimed.

## RAW_PHASE_WRITES_DISTINCT_WAITS

A raw `awaiting_approval` phase write is not a distinct committed wait; the incumbent
`setTurnPhase` seam carries no occurrence identity, so distinct committed waits remain
**UNKNOWN** (asserted as `UNKNOWN`, not zero).

## MATCHED_EQUIVALENCE_AND_MEASUREMENT_DOMAIN

The measured domain is the **source seam** (no-spawn). The avoidable case is 1 → 0 card
publications at the coordinator seam with an unchanged conservative decision. This is a
source-domain measurement only; no installed/native paired comparison was made.

## EMPIRICAL_FINDINGS (decisive probes run in this session)

With real path-authority evidence AND trusted parser evidence in task-ALL:
- `cd <ws> && git status --short`, `&& cat package.json`, `&& head -20 README.md`,
  `&& shasum -a 256 -c SHA256SUMS`, `&& ls -la .factory`, `&& find . -name '*.md'`,
  `&& python3 -c '...'` → ALREADY `allow / risk_v2_structured_promotion` (no card today).
- incident-shaped compositions (pipes / multi-segment `;`) → `ask / host_mode_all_opaque_authority_indeterminate`
  with `refusalClasses = [composition-leaf-refusal]` or
  `[composition-leaf-refusal, cwd-composition-ineligible]` → the avoidable class this
  repair now delivers without a card.
- a path outside the bound evidence (`cd /nonexistent-inert-c`) or an unbound relative
  operand (`cd <ws>/sub && cat pkg.json`) → `path-authority-unbound` → card preserved.
- without parser evidence the class is `indeterminate-unknown` → card preserved.

## DAFNY_THEOREMS_VERIFY_AUDIT_WITNESSES_MUTANTS

**NOT PERFORMED IN THIS SESSION.** No successor Dafny model, no F1–F12 theorem roster,
no no-bypass audit and no semantic-mutant campaign were produced. This is why the
disposition is D2 and not D1.

## COMPILED_ORACLE_CORRESPONDENCE_CONTROLS

**NOT PERFORMED IN THIS SESSION.**

## EXACT_REGRESSION_ROSTER_RESULTS

Not re-run in this session: the frozen AA-05-01 30-row and AA-05-05 107-row conservation
suites, and the AA-05-06/07/08/09, AA-05-10, AA-05-11 successors, AA-05-12/13/14-C1 and
AA-02/03/AA-05-02-C2 regression obligations. Only the new ACT witness was executed.

## SDK_FRESHNESS_SOURCE_ADMISSION

`bun run build:sdk` was required and executed once (EXIT=0, `w4/sdk-dist-rebuild.log`) so
that the new `@cline/core/internal/reformulation-classifier` exports and the additive
`CommandDecision.refusalClasses` type reached the SDK dist consumed by the extension.

## MANDATORY_GATE_RECEIPTS

- repository-hygiene: **PASS EXIT=0** — "25279 tracked paths, 0 ephemeral root fixtures,
  0 non-portable tracked paths" (`w4/gate-repository-hygiene.log`).
- extension-typecheck: **PASS EXIT=0** — `bun run protos && bun run check-types`
  (tsc --noEmit + compat + webview) (`w4/gate-extension-typecheck.log`).

## QUALIFYING_SUBJECT_HEAD/TREE

a43f18c0a3ee8774cd9c729e47683217fae9e7b1 / 178856372e98ff0d16c53a826650fe1798764c94
(both mandatory gates ran on this committed subject; production deltas are in
166f9b77aa9899b087b9e74d285097ff52df8382, witness type-fidelity in a43f18c0a).

## OPEN_KEYS_AND_PREREQUISITES

1. W0 full-corpus frozen occurrence ledger (I/J/K/L/M + earlier AA-05 inspection rows,
   aliases and multiplicities) — prerequisite for any complete denominator.
2. W2 per-occurrence prospective scoreboard over the frozen corpus.
3. W3 fresh Dafny successor model (F1–F12), non-vacuity witnesses, no-bypass audit,
   semantic mutants, compiled oracle + independent correspondence + perturbation controls.
4. W4 frozen 30-row / 107-row conservation suites and the predecessor regression rosters.
5. Native execution remains unavailable (parent known finding
   `sandbox_apply: Operation not permitted`); native/live qualification DEFERRED.

## ARTIFACT_IDENTITY_PRODUCED

NO. No VSIX was built, installed or launched (operator owns packaging).

## FULL_CORPUS_NATIVE_COMPLETION = NOT_PERFORMED
## FULL_CORPUS_LIVE_UX = NOT_PERFORMED

## OPERATOR_HANDOFF

Source subject `a43f18c0a3ee8774cd9c729e47683217fae9e7b1` is handed off with one bounded,
gate-passing production repair (avoidable opaque-composition bounded reformulation
 delivery) and its focused witness. The full-corpus qualification work listed under
OPEN_KEYS_AND_PREREQUISITES remains outstanding.
