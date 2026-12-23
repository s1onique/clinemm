# TERMINAL REPORT — ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01

```
ACT_ID=ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01
TERMINAL_DISPOSITION=D1 AA05_14_C1_SOURCE_DECISION_CONTRACT_QUALIFIED
PARENT_AA05_14_STATUS=D2 (unchanged; source-only closure does not discharge the parent)

ENTRY_HEAD/TREE=e8abde589c648ca847b6b9127ad9b01024470aac / 930c4a2a90d16a6eda4fc6bfdec8463d5a094438
  (branch main; tracked/staged clean at entry; `git stash list` EMPTY in this checkout;
   single worktree; no active git operation)
```

## PREDECESSOR_CUSTODY

Byte-verified, not reopened, not modified:

- `shasum -a 256 -c SHA256SUMS` in the AA-05-14 evidence root: **all OK** (17 entries).
- `shasum -a 256 -c SHA256SUMS` in the AA-05-13 evidence root: **all OK**.
- `shasum -a 256 -c SHA256SUMS` in the AA-05-12 evidence root: **all OK**.

Frozen M01..M05 request-payload custody (W0): the five exact occurrence payloads were
re-derived from the read-only incident session trace (`1798003242047_nuian`) and their
SHA-256 prefix byte-compared with the AA-05-14 frozen digests:
`all_payloads_present=true`, `all_prefix_match_frozen=true` (w0/payload-custody.json).
**Digests only** were exported — no command string, raw environment, remote or sensitive
content. No historical shell payload was executed.

## FROZEN_M01_M05_ROSTER (preserved verbatim from AA-05-14; occurrence identities unchanged)

| Key | Material engineering objective | Occurrence tool_use id | Parent source probe | Historical governing decision |
| --- | --- | --- | --- | --- |
| M01 | Entry repository identity, custody and status inspection | chatcmpl-tool-a720c911e7364a61 | ASK | UNAVAILABLE_FROM_TRACE |
| M02 | Object-type, ancestry and bounded history inspection | chatcmpl-tool-bf8f5bf67a284bf6 | ASK | UNAVAILABLE_FROM_TRACE |
| M03 | Evidence inventory, branch and reflog inspection | chatcmpl-tool-b330bfad1a6c626f | ASK | UNAVAILABLE_FROM_TRACE |
| M04 | Predecessor history, manifest preview and operation-state inspection | chatcmpl-tool-bb2966184be1418f | ASK | UNAVAILABLE_FROM_TRACE |
| M05 | SHA-256 evidence validation and counts across two manifests | chatcmpl-tool-94cd38b17980645f | ASK | UNAVAILABLE_FROM_TRACE |

Distinct keys, no duplicate, no collapse (20 required case×context pairs, 5 distinct
occurrence identities).

## INDEPENDENT_INCUMBENT_CONTRACT_BASIS

The contract was established INDEPENDENTLY of the evaluator under test, from accepted
incumbent sources:

1. **Formal model chain** — aa0513.readiness-correlation.dfy (byte-preserved) established
   that readiness/parser evidence never changes the governing decision and never confers
   authority; aa0513 also records the AA-02-C2 opaque-composition refusal class.
2. **Incumbent contract tests** — `apps/vscode/src/sdk/session-auto-approval.test.ts`
   (CORRECTION02: `resolveSessionHostAuthorization(base,"all")` composes OVER baseAuth,
   deny rules stay absolute), `apps/vscode/src/sdk/sdk-tool-policies.command-policy.test.ts`,
   `apps/vscode/src/sdk/sdk-interaction-coordinator.session-autonomy.test.ts`.
3. **Accepted predecessor reports** — AA-05-14 recorded ASK for all five under safe-only,
   manual, task-ALL, and task-ALL with real parser evidence; AA-05-02-C2 / AA-05-05-C1 /
   AA-05-11-C4 define the opaque-composition authority refusal and the requirement that
   parser readiness never becomes permission.
4. **Operator-reviewed constraint** — the ACT text states explicitly: "No assumption that
   ALL or successful parsing legitimately removes consent."

Derived contract for M01..M05 (all five are compound `cd … && …` shell compositions,
i.e. opaque authority under task-ALL):

- safe-only → ASK (no safe rule matches; the governing authority is not established);
- manual → ASK (manual has no explicit allow rules);
- task-ALL → ASK with source `host_mode_all_opaque_authority_indeterminate`
  (opaque authority cannot be established → conservative ASK);
- task-ALL + context-valid parser evidence → ASK **unchanged** (readiness is not
  permission).

This contract was frozen from those sources BEFORE the C1 campaign compared it.
The historical governing decision itself (kind/source/reason for the incident-time
occurrence) remains `UNAVAILABLE_FROM_TRACE`; all C1 expectations are **counterfactual**
for the incident.

## REAL_GOVERNING_SEAM

Bound in current source (production symbols, not a mock classifier):

- `apps/vscode/src/sdk/sdk-tool-policies.ts:getCommandHostAuthorization`
- `apps/vscode/src/sdk/session-auto-approval.ts:resolveSessionHostAuthorization`
- `apps/vscode/src/sdk/sdk-tool-policies.ts:evaluateCommandToolApproval`
  - → `sdk/packages/core/src/runtime/command-policy/command-policy.ts:evaluateCommandPolicy`
  - → `sdk/packages/core/src/runtime/command-policy/command-risk.ts:evaluateCommandRiskWithParser`
- parser evidence: `sdk/packages/core/src/runtime/command-policy/parser-helper/runtime.ts:MvdanShHelper`

Call path: persisted settings → `getCommandHostAuthorization` → (task scope)
`resolveSessionHostAuthorization(base,"all")` → `evaluateCommandToolApproval` →
canonical lattice + R5/V2 layer. **No command was spawned** in any C1 step.

## CONTEXT_AND_DECISION_REASON_MATRIX

Pure no-spawn production campaign (w1/source-decision-campaign.ts; 20 rows).
Result was IDENTICAL for all five keys:

| Context | decision | approved | reason/source | mandatorySeatbelt |
| --- | --- | --- | --- | --- |
| C1 safe-only | ASK | false | `host_mode_safe_only_fallthrough` | false |
| C2 manual | ASK | false | `host_mode_manual` | false |
| C3 task-ALL | ASK | false | `host_mode_all_opaque_authority_indeterminate` | false |
| C4 task-ALL + real parser evidence (`parseStatus=complete`) | ASK | false | `host_mode_all_opaque_authority_indeterminate` | false |

All four contexts were AVAILABLE and all 20 rows were OBSERVED (no row synthesised).
Evidence: w1/source-decision-campaign.json, w1/campaign-run.log.

## HISTORICAL_CAUSE_OR_UNAVAILABLE

**UNAVAILABLE_FROM_TRACE.** No approval-decision record (kind/source/reason), no
publication identity and no distinct committed-wait record exist in the incident trace.
The counterfactual C1 probe is NOT promoted to the historical cause. The historical
decision is neither declared correct nor incorrect by this ACT; only the incumbent
contract behaviour for the same request classes is qualified.

## FIVE_KEY_SOURCE_QUALIFICATION

| Key | Contract decision (all 4 contexts) | C1 observed | Class |
| --- | --- | --- | --- |
| M01 | ASK | ASK (safe-only / manual / task-ALL / task-ALL+parser) | SOURCE_CONTRACT_MATCH |
| M02 | ASK | ASK | SOURCE_CONTRACT_MATCH |
| M03 | ASK | ASK | SOURCE_CONTRACT_MATCH |
| M04 | ASK | ASK | SOURCE_CONTRACT_MATCH |
| M05 | ASK | ASK | SOURCE_CONTRACT_MATCH |

5/5 occurrence coverage; 20/20 applicable case×context comparisons; **0 mismatches**
(executed oracle correspondence, below).

## CANDIDATE_DEFECT_AND_RED_NECESSITY_GREEN_OR_NOT_REPRODUCED

**NOT_REPRODUCED.** No implementation-contract mismatch and no diagnostic/reason
projection defect was established: the explanation
(`host_mode_all_opaque_authority_indeterminate`) is consistent with the ASK decision in
every task-ALL row; the decision source agrees with the decision kind; `approved=false` and
`mandatorySeatbeltExecution=false` in all ASK rows. No RED→discriminator→necessity-ablation
→repair cycle was required.

A genuine PROOF-SENSITIVITY gap was found and fixed inside the C1 model itself (not
production): the first C6 property was a tautological literal, so mutant
`m5-decision-conflated-with-admission` verified (rc=0). The property was strengthened to a
general `C6_AskNeverAdmits(c: Claim)` / `C6_DenyNeverAdmits(c: Claim)`, after which m5 is
REJECTED and the base model re-verifies (42 verified, 0 errors). No production source was
changed.

## PRODUCTION_DELTA

**NONE.** No production source file was modified. Only additive ACT-owned artifacts:
the Dafny successor model + its compiled oracle harness, the C1 evidence bundle, and the
focused witness test.

## AUTHORITY_PROTECTION_SCOPE_DISCLOSURE_CONSERVATION

UNCHANGED. No command classification, auto-approval eligibility, permission default,
protection policy, execution scope, shell/PATH, containment or resource authority was
modified; deny rules remain absolute; parser readiness never became permission
(C3/C4/C9 proven and observed). Disclosure stayed inside the approved evidence schema:
digests, identifiers, category tokens and timestamps only — host paths redacted. No
credential was read or exported. The operator workspace and its stashes were not operated
on.

## COMPOSED_OBSERVATION_AND_MEASUREMENT_STATUS

No-spawn production evaluator observations only (20 rows). No command execution, no
approval event, no admission or terminal output was simulated. Actual publications and
raw phase writes were not measured (unobserved), and distinct committed waits remain
UNKNOWN (not zero). A no-spawn campaign is not a measured UX improvement.

## DAFNY_VERSION_PROOF_AUDIT_WITNESSES_MUTANTS

- Dafny `4.11.0` (`/run/current-system/sw/bin/dafny`), JS backend (`dafny build --target:js`).
- Additive successor model:
  `tools/formal-verification/verification/aa0514c1.decision-contract.dfy`
  — **42 verified, 0 errors**; no predecessor model modified.
- Theorems C1..C10 + non-vacuity witnesses (W_RosterCoveredAccepted,
  W_ExactBindingSupportsClaim, W_LawfulAuthorizationAllows, W_IncumbentAskWitness,
  W_EvidenceOnlySourceClosure, W_ValidAllowClaim, W_BlockedNativeParentStaysBlocked,
  W_CompleteExecutedPairClaimable).
- No-bypass audit: **NO_BYPASS_MATCHES**, 0 assumed/axiom matches (w2/no-bypass-audit.log).
- Semantic mutants: 9 generated from the base model, **9/9 REJECTED** on the intended
  property (rc=4): m1 identity-loss(2 err), m2 omitted-evidence(2), m3
  authority-promotion(3), m4 readiness-is-permission(4), m5
  decision-conflated-with-admission(3), m6 roster-collapse(5), m7
  fabricated-native-receipt(2), m8 fabricated-committed-wait(2), m9
  fabricated-improvement(2). Clean base re-verified 42/0 after the campaign.
  Evidence: w2/mutants.log, w2/mutants/*.dfy, w2/make-mutants.ts.

## EXECUTED_ORACLE_CORRESPONDENCE_AND_SENSITIVITY

- Compiled oracle harness:
  `tools/formal-verification/verification/aa0514c1.correspondence-harness.dfy`
  (1 verified, 0 errors), executed with bun after linking the workspace `bignumber.js`
  dependency (incumbent aa0513 pattern): w2/oracle-rows.txt — 20 keyed rows + 6
  MODEL-ONLY witness rows.
- Independent comparator `w2/correspondence-compare.ts` vs independent W1 observations:
  **CORRESPONDENCE_OK**, required_pairs=20, oracle_row_count=20, observed_row_count=20,
  **mismatches=0**, failures=[]. Witness rows are declared MODEL-ONLY and are not counted
  as production matches. Receipt: w2/correspondence-receipt.json.
- Comparator negative controls `w2/negative-controls.ts`: **6/6 detected** (missing_row,
  extra_row, duplicate_row, decision_mismatch, fabricated_observation, roster_collapse).

## IMPACTED_REGRESSIONS

- Focused new witness `apps/vscode/src/sdk/aa0514c1.decision-contract.witness.test.ts`:
  **4/4 passed** (no-spawn, inert synthetic fixtures, real production seam).
- AA-05-14 no-spawn reproduction: the W1 source-contract campaign IS the reproduction of
  the parent's no-spawn probe; it reproduced ASK in all four contexts for all five keys.
- Incumbent authority/diagnostic regression suites: `session-auto-approval.test.ts`,
  `sdk-tool-policies.command-policy.test.ts`, `aa0512.five-occurrence.workload.witness.test.ts`
  **PASSED**; `sdk-interaction-coordinator.session-autonomy.test.ts` has **1 pre-existing
  timeout failure** at line 137 ("Edit disabled + override all"), documented as a
  pre-existing baseline in ACT-CLINEMM-VTK-AA-01-C1 ("22 passed / 1 pre-existing edit-only
  timeout") and reproduced in isolation; unrelated to this ACT (no production source
  touched). Evidence: w4/regressions.log.

## SDK_FRESHNESS

`sdk/packages/core/dist` was present and fresh at gate time; no `bun run build:sdk` was
required. The extension-typecheck gate passed EXIT=0 without a freshness correction.

## MANDATORY_HOST_GATE_RECEIPTS

- repository-hygiene: **PASS EXIT=0** — "repository-root hygiene gate PASS: 25200 tracked
  paths, 0 ephemeral root fixtures, 0 non-portable tracked paths"
  → w4/gate-repository-hygiene.log
- extension-typecheck: **PASS EXIT=0** — `apps/vscode bun run check-types` (protos + tsc
  --noEmit + check-types:compat + check-types:webview)
  → w4/gate-extension-typecheck.log

No gate was waived or weakened; no tracked file changed during the gate runs.

## QUALIFYING_SUBJECT_HEAD/TREE

`e8abde589c648ca847b6b9127ad9b01024470aac / 930c4a2a90d16a6eda4fc6bfdec8463d5a094438`
— the ACT entry subject, unchanged by production work (PRODUCTION_DELTA=NONE). The
evidence-only successor commit sits on top of it.

## EVIDENCE_SHA256SUMS_VERIFICATION

`SHA256SUMS` in this directory, verified with `shasum -a 256 -c SHA256SUMS` before ledger
settlement.

## FINAL_HEAD/TREE

See `w4/FINAL_HEAD.txt` — the evidence-only successor commit (a commit cannot embed its
own object id). The qualifying source subject remains `e8abde589...`.

## LEDGER_SETTLEMENT

`task_work_ledger`: children `repository-hygiene` and `extension-typecheck` are
host-verification obligations on the committed working copy; root attested semantically on
this evidence. No host bypass.

## NATIVE_ENFORCEMENT_QUALIFICATION

**DEFERRED** (reused parent known finding: `sandbox_apply: Operation not permitted`, exit
71; no testbed started, no new native dependency).

## POSITIVE_PROTECTED_EXECUTIONS

**NOT_EXECUTED_IN_C1** — parent roster remains 0/5 BLOCKED.

## ARTIFACT_IDENTITY_PRODUCED

**NO.**

## LIVE_QUALIFICATION

**NOT_PERFORMED.**

## APPROVAL_FRICTION_LIVE_IMPROVEMENT

**UNMEASURED.**

## LQA_TART_DEPENDENCY

**NONE.**

## OPERATOR_HANDOFF_AND_SINGLE_REOPEN_CONDITION

The incumbent conservative ASK is the CORRECT governing decision for M01..M05: the five
requests are opaque compound `cd … && …` shell compositions whose workspace resource
authority cannot be established under task-ALL (AA-02-C2), and they match no safe rule
under safe-only; even with real context-valid parser evidence the task-ALL decision
remains ASK. The user's workflow is not judged unsuitable; approval friction has NOT been
fixed and no UX improvement is claimed.

Single parent reopen condition (unchanged): operator-provided authorized prospective
installed-runtime/native evidence meeting the parent requirements — five completed correct
protected workflows plus conservation. Neither LQA nor Tart is prescribed; this ACT does
not build that infrastructure.

STOP at source-contract qualification and evidence handoff.
