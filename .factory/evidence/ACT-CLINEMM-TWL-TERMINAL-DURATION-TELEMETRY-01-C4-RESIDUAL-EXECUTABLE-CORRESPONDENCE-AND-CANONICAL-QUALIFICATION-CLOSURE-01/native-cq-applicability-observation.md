# C4 W3.2/6.3 — native CQ applicability + current-status observation (read-only)

ACT: ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C4-RESIDUAL-EXECUTABLE-CORRESPONDENCE-AND-CANONICAL-QUALIFICATION-CLOSURE-01
Status-file evaluated reference: commit d8658a1aa9d78d3c2823aad3c65483b887e622e5,
tree fd06964b6bdae3e6e7edcfff476f8e00ce692e9d (C4 ENTRY_HEAD), working tree clean.
Nature: observation only. No model, policy, roster, acceptance-predicate or proof-family change.
C4 formal-model delta: NONE. Verdict for both candidate subjects: NOT CURRENT — exact external residual, NOT PASS.

## 1. Commands actually executed

| Command | Observed result |
| --- | --- |
| `bun tools/formal-verification/status/freshness-status.ts --human` | policy `cq02c1-freshness-status-v2`; 25 subjects; aggregate 0 CURRENT / 13 STALE / 10 UNKNOWN / 2 NOT_QUALIFIED; binding quality 7 COMPLETE_WHOLE_FILE / 9 LEGACY_PARTIAL / 9 NONE; reconciliation census 21 current, 25 registered, 4 added, 0 removed |
| `bun tools/formal-verification/status/freshness-status.ts --subject sdt02.revision-safe-formatter --human` | `PARTIAL / CHANGED / LEGACY_PARTIAL / REGISTERED / UNKNOWN / ACQUIRE_EVIDENCE` |
| `bun tools/formal-verification/status/freshness-status.ts --subject sdt02.revision-safe-formatter` (JSON) | baseline selection **REFUSED**: `baseline.valid=false` |
| `bun tools/formal-verification/status/freshness-status.ts --subject sdt05.exact-content-search --human` | `PARTIAL / CHANGED / LEGACY_PARTIAL / REGISTERED / UNKNOWN / ACQUIRE_EVIDENCE`; inspectedInputs=154 |
| `bun tools/formal-verification/status/selective-requalify.ts --human` | sdt02 and sdt05 both `action=DIAGNOSE`, `ready=REGISTERED`, reason `SELECTION_DIAGNOSE_UNKNOWN`, `supported=true`; environment NOT-READY (pinned env unset) |
| `git cat-file -t c029e01479306b709441093f7b3f1cf073788b00` | exit 128 — object NOT PRESENT in this repository |
| `git cat-file -t fb2afe64a80fdf3f0b06d3b978f449708c2a4faa` | exit 128 — object NOT PRESENT in this repository |
| `/run/current-system/sw/bin/dafny --version` | `4.11.0` (incumbent pinned Dafny reachable; z3-4.16.0 present in `/nix/store`) |

## 2. Applicable subjects and their exact recorded closure

### sdt02.revision-safe-formatter (mandatory cohort member) — APPLICABLE, NOT CURRENT

Registered scope: `binding.completeness = LEGACY_PARTIAL`; historical roster id
`SDT02_HISTORICAL_SOURCE_INPUTS_772` (772 whole-file members,
`tools/formal-verification/verification/sdt02.composed.roster.ts:16`), consumed by
`tools/formal-verification/verification/sdt02.composed.campaign.ts` and
`tools/formal-verification/status/sdt02.composed.receipt.ts`
(count-pinned: `selective-requalify.sdt02.test.ts:195` asserts
`resolveSdt02HistoricalRequiredInputPaths("SDT02_HISTORICAL_SOURCE_INPUTS_772").length === 772`).

Telemetry feature inputs inside that registered closure (role `value-import:extension-sdk`):

- `apps/vscode/src/sdk/task-work-ledger/session-host.ts` — roster line 169. **Changed by this feature**, and additionally drifted at C4 ENTRY by unrelated integrated commit `d8658a1aa` (ACT-CLINEMM-IWAD-01-C4).
- `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-projection.ts` — roster line 174.
- `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report.ts` — roster line 175. **Changed by this feature** (frozen SHA-256 `26c20e96…` unchanged at C4 ENTRY).

Input-closure gap (recorded, NOT hand-corrected — see §3):
`apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts` is a NEW value-import of
`terminal-telemetry-report.ts` (the C3 sibling subject, frozen `ff4a10b2…`) but is **absent**
from the 772-path roster, so the registered closure does not yet contain the new module.

Recorded baseline (accepted receipt, not current):
`ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-ad168a93d6b5`, receiptSha256 `f4ef7f63…`,
inputFingerprint `719975ac…`, qualifiedSubjectCommit `c029e0147930…` (tree `86af0538…`).

Native refusal reasons (`baseline.valid=false`), verbatim codes:

- `ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE` (`c029e01479306b709441093f7b3f1cf073788b00`)
- `SDT02_BINDING_ACCEPTANCE_NOT_INDEXED` (`sdt02.revision-safe-formatter`)
- `RECEIPT_EXECUTION_OWNER_ACT_MISMATCH`, `RECEIPT_INVOCATION_ROOT_NOT_CONFINED`
- `RECEIPT_EXECUTION_COMMIT_UNRESOLVED` (`5779dddc…`)
- `RECEIPT_FLAKE_LOCK_SUBJECT_MISMATCH`, `RECEIPT_NIXPKGS_REV_MISMATCH`, `RECEIPT_FLAKE_LOCK_RECORDED_VS_SUBJECT`
- `RECEIPT_ROSTER_MISMATCH`
- `RECEIPT_SOURCE_INPUT_POPULATION`, `RECEIPT_SOURCE_INPUT_MISSING`
  (`workspace-read-composition-decision.ts`, `workspace-read-composition.ts`, `repository-custody-publication.ts`)
- multiple `RECEIPT_ROSTER_PATH_NOT_TRACKED_AT_SUBJECT`


### sdt05.exact-content-search (mandatory cohort member) — APPLICABLE, NOT CURRENT

`PARTIAL / CHANGED / LEGACY_PARTIAL / REGISTERED / UNKNOWN / ACQUIRE_EVIDENCE`,
inspectedInputs=154. `grep -n "terminal-|task-work-ledger"` over
`tools/formal-verification/verification/sdt05.composed.campaign.ts` returns no match, so the
telemetry modules are not directly named in that campaign module; its binding is
`LEGACY_PARTIAL` (whole-file closure not established), therefore applicability cannot be
downgraded to NOT_APPLICABLE on a filename grep (per contract 6.2). Recorded baseline:
`ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-...`, receiptSha256 `570ddd6d...`, inputFingerprint `f3118688...`,
qualifiedSubjectCommit `fb2afe64a80f...` (tree `18e37580...`) — also absent from this repository.

## 3. Why no additive roster record was made (and why renewal is out of C4 scope)

1. The roster is a **count-pinned, frozen artifact of one historical campaign invocation**
   (`SDT02_HISTORICAL_SOURCE_INPUTS_772`, asserted at length 772). Adding
   `terminal-task-timing.ts` would break that identity and change the roster digest the
   accepted receipt is keyed to, without any possibility of producing an accepted receipt
   for the new closure (see 2).
2. Both accepted baselines are **refused by the native authority itself** because the
   qualified subject commits (`c029e0147930...`, `fb2afe64a80f...`) do not exist in this
   repository and the roster path set is not tracked at the qualified subject. No additive
   input-closure edit can make the status CURRENT.
3. Reaching CURRENT requires a full native composed campaign per subject
   (MODEL_VERIFY_AUDIT → ORACLE_GENERATION → CORRESPONDENCE_WITNESS → ADVERSE →
   FINAL_COMPOSED_QUALIFICATION) against a commit at which those qualified subject identities
   and the roster path set are resolvable, followed by a **canonical acceptance issued by the
   native acceptance procedure** (receipt-index acceptance is a native-authority act; C4 is
   forbidden to self-author acceptance or to weaken the acceptance predicate).
4. The observed aggregate is independently degraded: 0 CURRENT of 25, 13 STALE driven largely
   by the unrelated `tools/formal-verification/gate/kernels.ts` change, plus 10 UNKNOWN and
   2 NOT_QUALIFIED subjects outside this feature's scope. C4 may not roll back or reopen that
   integrated work.

## 4. Exact external residual (reported as residual, never as PASS)

RESIDUAL-C4-NATIVE-01: `sdt02.revision-safe-formatter` is NOT CURRENT — accepted baseline
refused (`ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE` +
`SDT02_BINDING_ACCEPTANCE_NOT_INDEXED` + `RECEIPT_ROSTER_MISMATCH` + further receipt reasons),
telemetry input closure incomplete by one module (`terminal-task-timing.ts`), and no Dafny
verification / audit / executable-correspondence / canonical-acceptance receipt exists for
the current closure at C4 ENTRY.

RESIDUAL-C4-NATIVE-02: `sdt05.exact-content-search` is NOT CURRENT by the same class
(baseline refused / LEGACY_PARTIAL binding / UNKNOWN applicability), quality
`ACQUIRE_EVIDENCE`.

RESIDUAL-C4-NATIVE-03 (external, out of C4 scope): the incumbent 11-subject mandatory cohort
aggregate is not PASS at C4 ENTRY (0 CURRENT; 13 STALE, mostly unrelated to this feature;
10 UNKNOWN; 2 NOT_QUALIFIED).

Owner / reopen condition: native CQ owner re-runs the registered composed campaign(s) at a
commit where the accepted subject identities and the roster path set resolve, then obtains
canonical acceptance through the native acceptance procedure; the SDT-02 closure must first
be extended additively to declare `terminal-task-timing.ts` so the input fingerprint covers
the whole telemetry value-import graph. C4 corrects no prototype, policy, roster, cohort or
acceptance predicate and claims no Dafny verification, audit, correspondence or acceptance
result for these subjects.

Toolchain note: pinned Dafny 4.11.0 is reachable
(`/run/current-system/sw/bin/dafny`), z3-4.16.0 is in `/nix/store`; `lemmascript` and the
pinned requalification environment (`selective-requalify` reports `environment: NOT-READY`)
are not established in this shell. Toolchain reachability does not by itself produce an
accepted receipt; the blocking fact is the refused baseline and the absent qualified subject
commits.

## 5. Non-claim

No Dafny verification, Dafny audit, executable formal correspondence, semantic-mutant or
canonical acceptance result is claimed for `sdt02.revision-safe-formatter` or
`sdt05.exact-content-search` at C4 ENTRY. No native policy, mandatory cohort, roster,
acceptance predicate, receipt index or prototype was modified by C4
(FORMAL_MODEL_DELTA=NONE; the only C4 native-tooling action is this read-only observation).
