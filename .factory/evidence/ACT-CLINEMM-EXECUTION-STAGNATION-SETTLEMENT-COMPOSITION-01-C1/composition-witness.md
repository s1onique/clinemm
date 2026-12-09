# ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — BOUNDED CORRECTION-01 (C1)

## DELIVERY

- Delivery HEAD: `d0e7e5971f6315c08d4d4ae5fb86c5b6cd12b6ae`
- Branch: `main` (parent `b31fe2d18`)
- Terminal disposition: **INCUMBENT_COMPOSITION_QUALIFIED_HISTORICAL_CAPTURE_INSUFFICIENT**

## SOURCE DELTA (two files, 702 insertions, 0 deletions)

- MODIFIED `sdk/packages/core/src/extensions/tools/execution-progress-classifier.ts` (+170)
- ADDED `apps/vscode/src/sdk/__tests__/execution-stagnation-settlement-composition02.essc01-c1.actual-composition.test.ts` (+532)

## W1 — THE EXERCISED SEAM

The real production seam exercised: the REAL `AgentRuntime` (@cline/agents) with the
REAL model-callable `task_work_ledger` tool over the REAL compiled Elm kernel, the
REAL production coordinator and the REAL durable sidecar, with the REAL production
host classifier `createHostExecutionProgressClassifier()` and the REAL production
policy object `PRODUCTION_EXECUTION_STAGNATION_POLICY` (5 / 2 / 4, enabled).

The round classification is READ BACK from the production terminal-authority
observation. No productivity classification is supplied, and the unproductive-round
threshold is never forced.

## THE DECISIVE OBSERVED SEQUENCE

### BEFORE THE REPAIR (reproduced defect)

POSITIVE sequence, same fixture and execution identity:
1. A coordinating semantic root was established with settled mandatory children.
2. The outstanding root was selected.
3. The REAL production `request_verification` path ran (`binding.verifyItem`).
4. The committed state and the `unavailable` host verdict were observed.
5. Authorized `attest_completion` ran through the incumbent path.
6. The actual committed root settlement was observed: `state === "attested"`.
7. **The production-derived round classification was observed: `inspected`** — NOT
   `executed`. The round that committed an authoritative advance was
   indistinguishable from a read-only ledger inspection.

NEGATIVE sequence:
- Repeated REAL TWL inspections produced no authoritative advancement; the root
  stayed OUTSTANDING; every production-derived classification was `inspected`;
  the consecutive unproductive-round count advanced.

### AFTER THE BOUNDED REPAIR (qualified)

POSITIVE: the round that COMMITTED the authoritative settlement advance is
classified by the production seam as `executed`, and the run is NOT terminated.
NEGATIVE: repeated REAL TWL inspections remain `inspected`, the root stays
outstanding, the streak advances. No false progress was introduced.

## W2 — THE CAUSAL DISCRIMINATOR

The runtime classifies ONE tool call by its INPUT SHAPE alone
(`AgentRuntime.classifyToolCallProductivity`, agent-runtime.ts:5113-5162): an edit
shape is an edit, a `commands` array is a command, and EVERYTHING ELSE is an
inspection. The host's `classifyToolCall` hook could override that but spoke only
for `run_commands`. A real `task_work_ledger` call is neither edit-shaped nor
command-shaped, so EVERY ledger round fell through to the inspection fallback.

The repair teaches the incumbent host classifier to read the authoritative advance
from the production tool result's DATA SHAPE — `ok: true`, `disposition:
"committed"`, and an effect kind in the closed advance set
{`persist_snapshot`, `yield_to_parent`, `authorize_parent_completion`} — and to
report `executed`. A read-only inspection, a refused operation and a no-effect
operation stay `inspected`. No operation name, item identity, title or prose is
read: no provider-specific string matching, no intent-guessing, no new vocabulary,
state machine or authority.

The unsupported ablation claim is REMOVED: reversing a test assertion was never a
production ablation.

## W2 — THE FIVE QUESTIONS, DISTINGUISHED

- **Component behaviour**: the ledger, the compiled Elm kernel, the coordinator, the
  durable sidecar, the host classifier and the terminal decision each behaved
  CORRECTLY under the real composition. No component was defective.
- **Production composition behaviour**: DEFECTIVE before the repair, CORRECT after
  it, measured at the real seam.
- **Historical incident causality**: `CAPTURE_INSUFFICIENT`. The stop ORIGIN and
  REASON are established; the JUSTIFICATION is not. Missing facts: no incumbent
  surface retains the per-round productivity verdict, the consecutive
  unproductive-round count, or the episode/run recovery-consumption counters.
- **Model adherence**: NOT ESTABLISHED and NOT CLAIMED. No live model ran.
- **Live qualification**: NOT PERFORMED (no VSIX build, GUI dogfood or paid
  provider experiment — all forbidden by this correction). Source-qualified, live
  pending.

## W3 — DECISIVE STOP EVIDENCE

RETAINED by the incumbent infrastructure (no new recorder needed): the terminal
authority decision and reason (closed typed vocabularies, proven to survive the
incident-export projection) and the run-scoped settlement disposition.

UNAVAILABLE BOUNDARY (disclosed, not papered over): the per-round productivity
classification and reason, the consecutive unproductive-round count, the episode
and absolute recovery consumption, and the causal link from a tool call to a
committed ledger advance. No incumbent surface publishes them; building a recorder
for them is outside this correction's authority.

## W4 — GATE OUTCOMES

| Gate | Outcome |
| --- | --- |
| New composition witness | 2/2 passed, 0 failed |
| Core package (changed source's package) | 11 files / 107 tests passed / 0 failed |
| apps/vscode ESSC + ESTS | 4 files / 25 tests passed / 0 failed |
| Post-commit re-run at HEAD | 2 files / 9 tests passed / 0 failed |
| Agents package (ESFP/ESSC) | 46/47; 1 PRE-EXISTING failure (baseline-confirmed) |
| TWL regressions | 37/38; 1 PRE-EXISTING failure (baseline-confirmed) |
| ESFP-01 production-policy-activation suite | PRE-EXISTING load failure (baseline-confirmed) |
| Canonical host typecheck | ACT files clean; 1 PRE-EXISTING error in an untouched file |
| Lint / format | Clean after the repository formatter |
| `leamas ledger validate` | PASSED (exit 0) |
| `ledger-render-board.sh --check` | OK, board matches the canonical ledger (exit 0) |

ACT-owned failures: **zero**. Every failure observed is pre-existing and was
baseline-confirmed with the ACT's change stashed.

## PRESERVED

5/2/4 stagnation policy; completion and execution authority; global recovery
ceiling; previously settled obligations; root eligibility and terminal
arbitration.

## WORKING-TREE STATUS

The only remaining entry is the untracked
`.factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-LEAN-PRODUCTION-TRIAL-01/`
directory — pre-existing dirt NOT owned by this ACT, deliberately preserved. No
intended delta of this ACT remains unstaged.
