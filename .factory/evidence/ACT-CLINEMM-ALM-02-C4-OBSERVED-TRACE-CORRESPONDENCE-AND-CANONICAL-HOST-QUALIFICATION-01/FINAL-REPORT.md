# ACT-CLINEMM-ALM-02-C4 — terminal qualification report

Date: 2026-12-30. Disposition: **D2 —
ALM02_C4_BOUNDED_TRACE_OR_CANONICAL_EXECUTABLE_QUALIFICATION_RESIDUAL** (honest residual
controls, see §7; no production or frozen-formal counterexample was observed).

## 1. Subject identity (dynamic)

| role | commit | tree |
| --- | --- | --- |
| ENTRY (C3 FINAL_HEAD, preparation reference) | `3ee17d8ffb7bdaa6e5145e72d98e27d62db9c337` | `60f12d4f894cea60cf07535f7d95badf32bcf42e` |
| W1 witness capture | `007b6ef9ef9cdb0f513745da46ef517044223218` | — |
| W2 relation adapter | `4787d130…` | — |
| W3 formal campaign (C2/C3/C4 verify+audit+mutants) | `6290e46b31a185af626ad306351fcbed1a4d9b43` | `7ba8079efa368c0e27db9a5ac44d91b0cc5c0be5` |
| W4 qualifying runner subject | `41200cbbc01ba5c43555438feb34adf5ea80f471` | `9e97ab0fa6a59978023737f366ff9c13afda5f0b` |
| W4 evidence + host receipts subject | `772986ebd4680306acf4e53ff45cdace8ea45e73` | `368234c58302099099e0550594c478e444e3f2b1` |
| W5 Biome format/lint repair commit (= final qualifying input subject for the W4 re-run) | `4f7cccbe9721d772d3289cb4f8f85382b374701f` | `213d8005ea649ffd631154cbf643a33a3571e34e` |
| FINAL_HEAD (evidence-only seal commit containing this report) | the commit that adds this file + SHA256SUMS | — |

Delta ENTRY..4f7cccbe: 37 additive ACT-owned files (witness, manifest, formal adapter/harness,
runner/tools, W1–W4 evidence, `.gitleaksignore` reviewed false-positive lines). **No production
byte, no frozen C2/C3 formal byte, no corpus byte and no predecessor evidence byte changed**:
`sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts` sha256
`1ce650d1…15ba0` and `path-authority-evidence-builder.ts` sha256 `04060195…03e` match the ACT
baseline; `alm02c2.cwd-noop-composition.dfy` sha256 `21f46d71…57c` and
`alm02c3.approval-relation.dfy` sha256 `f685b992…94` are byte-identical to the C2/C3 frozen
bytes (`git diff 6290e46b..HEAD -- '*.dfy'` is empty).

## 2. W0 — canonical host admission (observed, not a selector echo)

Host task-work ledger (actual occurrence) held `root` (semantic) plus the HOST-created
mandatory executable children **`repository-hygiene`** and **`extension-typecheck`**
(`assurance: executable_verification`, authorization present). Ledger breakdown:
`c4-runtime-trace` → `c4-observed-relation` → `c4-formal-mutants` →
`c4-executable-correspondence` → `c4-final-qualification`, plus both host executable children.

## 3. W1 — fresh real-seam observed trace (16/16 parents + 3 declared extras)

Additive witness `apps/vscode/src/sdk/__tests__/alm02c4.w1.observed-trace.test.ts` drives the
SAME incumbent seam as the frozen C2/C3 witnesses (registered `run_commands` → actual
policy/approval callback → interaction coordinator → `CommandJobManager.prepare/start/spawnFactory`)
with the production-vended parser and the existing inert fixture receiver.
Rows: `w1/rows-c4-w1.jsonl` (19 rows emitted once: 16 parent + 3 declared extra controls,
no duplicate keys, full identities). Manifest frozen BEFORE results:
`tools/formal-verification/verification/alm02c4.correspondence.manifest.json`.

Measured facts: AP1/AP2 equal operator interactions O=1 with approvals 1/0 and starts 1/0;
AP3 foreign attempt refused-as-noop then matched decline; prepare COMPLETION precedes fixture
spawn. `reservations: []` on ordinary/human/ALLOW rows is declared inapplicable (never
fabricated `true`); C4-EX2 records an actual refused `reserve()` (`returned:false`,
`learnReason evidence_not_reserved`) with no suppression; C4-EX1 (Learn OFF + carded approval)
starts (Learn state is not a general prerequisite of ordinary operator approval); C4-EX3
(prepare failure) `startCalls=1`, `starts=0`.

C3 projection RED reproduced (`w1/c3-projection-red.txt`): the frozen C3 harness hardcodes
`prepares=1` for C3-AP2/AP3 (observed 0) and `reserved=true` with no reservation observation.

## 4. W2 — observed-input formal relation (qualification-only, additive)

`tools/formal-verification/verification/alm02c4.observed-relation.dfy` (+
`alm02c4.relation-harness.dfy`, `alm02c4.trace-admission.ts`, `alm02c4.relation-controls.ts`):
three independent admission paths (ordinary ALLOW / human-confirmed / Learn-admitted),
`PermittedStarts`, `ChronologyHolds`, `StartsWithinBound`, `TraceInBound`, `TraceBoundConserved`,
15 obligation lemmas. Compiled evaluator on the 19 admitted rows:
`ALM02C4_REL_TRACE|19|true|8|8`; 7/7 compiled relation negatives rejected by the compiled
evaluator (`w2/compiled-relation-controls.json`). Frozen C2/C3 formal files untouched.

## 5. W3 — fresh Dafny verify/audit and semantic mutants

Dafny 4.11.0. All six units verified exit 0 / 0 errors and audited exit 0 / 0 findings
(`w3/verify-*.txt`, `w3/audit-*.txt`): C2 model 37, C2 harness 23, C3 model 16, C3 harness 3,
C4 model 25, C4 harness 4. C2 M01–M11: 11/11 killed; C3 MC01–MC07: 7/7 killed (C3 abstract
predicate only). C4 catalog 10/10 killed after the first-run SURVIVAL of M4.8 (non-vacuity
gap; additive lemmas `StartsWithinBoundIsTheBound`, `TraceInBoundImpliesBound` committed at
6290e46b, obligations not weakened, campaign re-run). Mutants ran in `/tmp` copies only;
restored bytes re-verified/audited.

## 6. W4 — strict executable correspondence (re-run on the final input subject)

Runner `tools/formal-verification/verification/alm02c4.correspondence-runner.ts`.
Receipt `w4/correspondence-receipt.json` = the final run on subject
`4f7cccbe9721d772d3289cb4f8f85382b374701f` (tree `213d8005…`): `normalOk=true`,
`normalCause=null`, `controls 12/12`, `subjectBound=true` (14 load-bearing members resolved to
committed Git blobs with worktree readback equality). The earlier run on `41200cbb` is kept at
`w4/correspondence-receipt-41200cbb.json`; `w4/W4-RECEIPT.md` describes that earlier run.
Children: COMPILED C2 oracle (E) and COMPILED verified C4 relation over the actual admitted
trace (V), each with invocation id, argv, cwd, exit, signal, timeout, stdout sha256 and line
count. E roster reconciliation: 8 autonomous exact keys field-by-field; F07.exact reconciled
explicitly (oracle predicts 0 autonomous starts, the observed start 1 is operator-approved:
requires `explicitApprovals>=1` and compiled `human=true`). V total with
`TraceInBound=true`, observed=permitted=8.
Sensitivity controls through the SAME runner — 12/12 rejected by intended cause: X01 (compiled
V), X02 (T type), X03 (decoded duplicate key), X04 (E extra oracle row), wrong projected
prepare count, synthetic reserve true, subject/blob drift, child substitution, child nonzero,
child partial emission, foreign owner approval, missing Learn reserve (compiled V). Two guards
were honestly repaired after the first run failed them (X03 escape decoding; typed override
post-projection).

## 7. Honest residual — why D2 and not D1

Not executed (predeclared but not run, so not claimed):
1. the input-digest-drift, output-digest-tamper and stale-invocation receipt controls;
2. single-guard ablations of the new provenance / trace-projection / compiled-relation guards;
3. the ten C2 and seven C3 structural controls beyond X01–X04 (the decoded-key, approval,
   roster and type guard families are conserved by the unchanged frozen C3 comparator bytes and
   were demonstrated on this runner's path via X02/X03/X04/C4_foreign_owner_approval);
4. the W1 rows were captured on `007b6ef9` and were NOT re-captured by re-running the witness
   after the W5 Biome formatting commit (`4f7cccbe`); the witness source, manifest and
   production seam bytes are unchanged since capture, and the W4 runner re-bound the rows and
   load-bearing files to the new committed subject, but a fresh witness capture on the final
   subject was not performed.

## 8. W5 — gates, host settlement and seal

- Focused witness suites (C4 W1 + C3 W2 + C2 W3): vitest 3 files, 12 tests passed, exit 0.
- Scoped Biome on ACT-owned TS additions: clean after lint/format repair (`biome check`
  "no fixes applied" on the 4 tools files; witness file clean).
- Canonical gates re-run locally on `4f7cccbe`:
  `bun test ./factory/scripts/repository-hygiene.test.ts` 9 pass / 0 fail; `bun run check-types`
  in `apps/vscode` exit 0.
- ACTUAL HOST request_verification (both canonical executable children from W0):
  - `repository-hygiene` — verdict **verified**, cause executed_check,
    receiptId `executable-evidence:cmd_myac0cz455xcr0fw`;
  - `extension-typecheck` — verdict **verified**, cause executed_check,
    receiptId `executable-evidence:cmd_myac0jol9krzgiyp`.
  Host receipts were issued on subject `772986eb` (the committed subject at request time);
  the later commits are the W5 Biome format repair of ACT-owned tool files, `.gitleaksignore`
  lines and this evidence commit — no production, formal or corpus byte.
- Ledger state at seal: verified 2 (both host executable children), attested 4 (W1–W4);
  root/W5 settled only after this seal is read back.
- Seal: `SHA256SUMS` (non-self-referential, every E4 member except itself) verified against
  working bytes and committed Git blobs; working tree clean after the evidence-only commit.

## 9. Disposition fields

SOURCE_QUALIFICATION = BOUNDED (declared finite 16-parent + 3-extra panel observed and
corresponded; residual controls listed in §7). EFFECTIVENESS = MEASURED_STRICT_REDUCTION
inherited from C2 fixture card counts 10→8 (Learn-active 8→6) on its original subject only;
marker delivery is not a shell fact, no fresh friction claim. PRODUCTION_DELTA=NONE;
CORPUS_DELTA=NONE; EXISTING_FORMAL_MODEL_DELTA=NONE; LIVE=NOT_OBSERVED;
MODEL_ADOPTION=NOT_OBSERVED; OS_STARTS=NOT_OBSERVED (inert receiver); LIVE_RESTART=NOT_OBSERVED;
WAIT_REDUCTION=NOT_MEASURED; INSTALLED_ARTIFACT=UNBOUND; containment = existing policy +
observed receiver obligation only. This report is a D2 qualification residual, NOT a D1 closure.

