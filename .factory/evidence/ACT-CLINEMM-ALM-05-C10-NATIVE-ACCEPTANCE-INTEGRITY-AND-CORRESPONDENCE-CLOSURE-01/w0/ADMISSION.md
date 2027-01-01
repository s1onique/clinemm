# ALM-05 C10 — W0 admission, custody reconciliation, reproduction baseline

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
Mode: IMPLEMENTATION_FIRST. PUSH=NONE. PRODUCTION_DELTA=NONE, MODEL_DELTA=NONE, CORPUS_DELTA=NONE.

All facts below were observed in this checkout during this ACT.

## 1. Checkout custody (observed)

| Fact | Observed value |
| --- | --- |
| toplevel | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| branch | `main` |
| origin | `git@github.com:s1onique/clinemm.git` (fetch+push) |
| ENTRY HEAD | `8138e6581191428e89ed922c57b0f27e30b6a923` |
| ENTRY tree | `5df5a3896a97f15049122583d851b9ae01a94648` |
| porcelain | 0 entries (clean, no untracked at entry) |
| protected stash 1 | `stash@{0}` `cb839fdfc7e47df720c924c98b9ec6a744b0226d` "On main: daf01-wip" (untouched) |
| protected stash 2 | `stash@{1}` `7e501263a5a52a1793458e4d273ab29f9622461d` "WIP on main: b2bf0c6c1 ..." (untouched) |

## 2. Reconciliation with the reported C9 anchor

The reported C9 final subject `d5919a700628dbeca4dbd851c1027113ba245c47`
(tree `f0509ee703fc604aa0c5530f5c089a63f30f0063`) exists in the object store but
`git merge-base --is-ancestor d5919a70 HEAD` returns **false**. Merge base of
`d5919a70` and HEAD is `179a631dc162f7e0a0c0af7399abc0b0a71fc2ca`
("ACT-CLINEMM-ALM-05-C8 W3b").

The C9 chain was **rebased**: the same C9 commit subjects appear in HEAD's
first-parent chain with different object ids (`8138e6581`
"test(alm05-c9): W3 add same-toolCallId NEW-SCOPE reuse discriminator (7/7)"
corresponds to the anchor `d5919a70`). All of `15032f6f0`, `59d7224ce`,
`2a28bbe17`, `adf77a5cd`, `764f006d7`, `8138e6581` are ancestors of HEAD.

Equivalence of the **load-bearing** C9 blobs is established (empty diff =
identical bytes):

```
git diff --stat d5919a700628dbeca4dbd851c1027113ba245c47 HEAD -- \
  tools/formal-verification/verification/alm05.typed-policy-refusal.dfy \
  tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy \
  .factory/evidence/ACT-CLINEMM-AA-05-34-.../w0/workload-ledger.json
# -> no output (byte-identical)
```

Intervening diff `d5919a70..HEAD` is 87 paths: 51 `.factory/evidence`,
23 `apps/vscode`, 13 `tools/formal-verification`; **zero** paths matching
`alm05|alm-05`. Admission is therefore additive: the C10 qualification subject
is HEAD and the C9 load-bearing model/oracle/corpus bytes are conserved.

## 3. Immutable anchors (full SHA-256, size, roster)

| Anchor | Bytes | SHA-256 |
| --- | --- | --- |
| frozen corpus `.../AA-05-34-.../w0/workload-ledger.json` | 196249 | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` |
| model `verification/alm05.typed-policy-refusal.dfy` | 17483 | `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade` |
| oracle `verification/alm05.typed-policy-refusal.oracle.dfy` | 4643 | `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1` |
| compiled Learn kernel `.../vendor/learn-decision-authority.js` | 81106 | `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1` |
| sidecar `.../learn-decision-authority.js.sha256` | — | equal to the kernel digest above |

Corpus roster: `occurrences` is an array of **108** entries with **108 unique**
keys (frozen `denominators.positive_occurrence_rows = 108`,
`frozen_predecessor_rows = 103`, `new_cohort_rows = 5`). The corpus was read
only; never regenerated, relabelled or appended.

## 4. Native acceptance / selection surface (identified)

- `tools/formal-verification/status/registrations.ts` imports the family
  declarations from `../verification/alm05.composed.campaign.ts` (line 134) and
  `ALM05_RECEIPT_BINDING_KIND` from `./alm05.composed.receipt.ts` (line 135);
  the ALM-05 roster entry is at line 1940.
- `ALM05_COMPOSED_SUBJECT_ID = "alm05.typed-policy-refusal"`; the registered CLI
  entrypoint is `verification/alm05.composed.campaign.ts`
  (`--ref <commit> --out-dir <confined path>`), which loads
  `verification/alm05.composed.driver.ts` only when it is the process entrypoint.
- Receipt parser/adapter (independent native acceptance seam):
  `status/alm05.composed.receipt.ts` `parseAlm05ComposedReceipt`.
- Content validator: `status/alm05.composed.content.ts`
  `validateAlm05ReceiptContent`.
- Correspondence producer: `verification/alm05.correspondence.witness.ts`
  driving `status/alm05.correspondence.joined-run.ts` (D/E/R/T) and
  `status/alm05.correspondence.validator.ts` (V).
- Canonical source closure: `verification/alm05.source.closure.ts`
  (**55** declared paths; both rosters derive from it).

## 5. W0 RED reproduction (in-checkout, actual functions)

Probe: `w0/repro-c9-defects.ts` (read-only; executes the incumbent functions).
Command: `~/.bun/bin/bun .factory/evidence/ACT-CLINEMM-ALM-05-C10-.../w0/repro-c9-defects.ts`

### W1a — `validateAlm05ReceiptContent` (C9-P0-01)
All four holes REPRODUCED; every case returned `accepted: true, reasons: []`:

| Injected hole | Result |
| --- | --- |
| (i) comparator with only **2** of 36 cells | accepted true, reasons [] |
| (ii) **foreign singleton** `R:Q99` | accepted true, reasons [] |
| (iii) **duplicated** `D:Q01_host_pre_dispatch_refusal` | accepted true, reasons [] |
| (iv) M14 log carrying only an **unrelated** postcondition (`LemmaSomethingElse`) | accepted true, reasons [], mutantsDerived 14 |

### W1b — `parseAlm05ComposedReceipt` (C9-P0-02)
A structurally complete, digest-correct receipt whose 44 phase artifacts are all
**empty bytes** returned `acceptanceValid: true, acceptanceReasons: []`,
`artifactCount: 44`. The native parser never invokes content validation.

### W1c — canonical source closure (C9-P0-03)
`closurePathCount: 55`; omitted load-bearing paths (9):
`verification/alm05.composed.driver.ts`, `status/alm05.composed.content.ts`,
`verification/alm05.correspondence.witness.ts`,
`verification/alm05.mutation.roster.ts`, `verification/alm05.oracle.runner.ts`,
`verification/alm05.adverse.controls.ts`,
`verification/alm05.model.summary.ts`,
`verification/alm05.composed.driver.test.ts`,
`status/alm05.composed.content.test.ts`.

### W1d — `alm05.correspondence.witness.ts` (C9-P0-04)
Observed on real execution (child `joined-run.ts` actually spawned):

| Scenario | Observed |
| --- | --- |
| empty `observations.jsonl` | child exit 1; accepted=false with 63 reasons; witness rewrote `correspondence-comparator.json` with 36 `{arm,key,equal}` comparisons, `equal:true` count **0**, summary `mismatchCount: 36` |
| globally malformed `observations.jsonl` (`{ not json`) | child exit 1; reasons are per-cell `missing_row:<arm>:<key>`; 36 comparisons, `equal:true` count 0 |

Honest classification — the reported "equal:true under a global failure" was
**not** reproduced in these two classes (the validator enumerates `missing_row:`
reasons that embed the cell id). The surviving reproduced defects are:

1. the comparison list is **expectation-derived** (`buildAlm05ExpectedIndex()`)
   and `equal` is a substring search over reasons, not an observed per-cell
   comparison; the comparator's own `relations` array (which separates structural
   relations from semantic equality and `comparableCount` from `cellCount`) is
   **discarded** by the rewrite;
2. unobserved cells are reported as `equal: false` / `mismatchCount` —
   **capture-insufficient is conflated with mismatch**; there is no
   `validatedSemanticCount`, `validatedStructuralCount`, `captureInsufficientCount`
   or `missingCount` in the summary;
3. the only input gate is `existsSync` on `observations.jsonl`; no run/source
   binding between observation rows and the invocation is required.

## 6. Baseline conclusion

Admission established; four defects reproduced with executable evidence; no
production, model, oracle, corpus or Elm byte changed.

