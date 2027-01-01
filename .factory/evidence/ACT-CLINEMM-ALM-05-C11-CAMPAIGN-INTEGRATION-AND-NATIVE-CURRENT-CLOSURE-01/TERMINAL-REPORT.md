# ACT-CLINEMM-ALM-05-C11 — TERMINAL REPORT (PARTIAL / D2)

**Disposition: `ALM05_C11_CAMPAIGN_OR_CORRESPONDENCE_NATIVE_CURRENT_RESIDUAL` — D2.**
Root **UNATTESTED**. This is **not** a D1 seal. Delivery: local commits only,
source qualification. `PUSH=NONE`. `LIVE_BEHAVIOR_NOT_OBSERVED`.

Evidence root: `.factory/evidence/ACT-CLINEMM-ALM-05-C11-CAMPAIGN-INTEGRATION-AND-NATIVE-CURRENT-CLOSURE-01/`

## 1. Identity

| Fact | Value |
| --- | --- |
| Authorized ENTRY HEAD | `30ad81dbcd035c5cf9b2a1882c88131b933d898a` |
| ENTRY tree | `1640bdaaff5b12b91cb7d9f44a3b40956f7839ee` |
| Working-tree status at ENTRY | 0 porcelain lines (no tracked dirt, no untracked) |
| Branch / origin | `main` / `git@github.com:s1onique/clinemm.git` |
| C11 commit 1 (custody) | `2b8447245218791a32c5c4bf5ba15ca492e5574b` — tree `42a963bd30f7a2eb8b1c68f0d1b17aef5324e13e` |
| C11 commit 2 (W1a) | `a27c6fce0299e0ec118b9aa09530e46b36d8c66a` — tree `b0c41e27ffe28304150eb3889684338b66998cac` |
| C11 commit 3 (W1b) | `f3b194c75c985256632d4da4c1a78a2f9edafb39` — tree `5da8f5057127575db68fd15d07aa205b1d1171ae` |
| QUALIFYING / FINAL | **not established** (no qualifying native run, no seal) |

Protected stashes observed and conserved (list-only, untouched):
`cb839fdfc7e47df720c924c98b9ec6a744b0226d` (daf01-wip),
`7e501263a5a52a1793458e4d273ab29f9622461d` (WIP b2bf0c6c1).

Frozen invariants re-observed byte-identical: corpus 196249 B
`bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`;
model `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade`;
oracle `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1`;
Learn asset `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1` (81106 B, sidecar matches);
Domain.elm `fe996ae58e5d0713c41fd1eda51c158ebd9a4bd42e40c63ae18098aed81920a7`.

**PRODUCTION_DELTA = NONE. MODEL_DELTA = NONE. CORPUS_DELTA = NONE.**
No production SDK/runtime/controller, policy, renderer, Elm, model, oracle,
corpus, TWL, WTR, ALM-03/ALM-04 or foreign CQ family file was modified.

## 2. W0 custody — delivered (`c11-custody`, attested)

See `w0/CUSTODY.md` for the full record. Headline facts:

- All four C10 anchors exist but **none** is an ancestor of ENTRY
  (merge-base `8138e6581191428e89ed922c57b0f27e30b6a923`; 40 commits since).
  Lineage was therefore admitted by **blob equivalence, not chronology**: the
  `ls-tree` diff over ALM-05 load-bearing paths between C10 QUALIFYING
  `571d3807` and ENTRY differs in exactly ONE line (C10 `TERMINAL-REPORT.md`
  blob `a8eeb7d5` → `e6ad2fee`). Every other ALM-05 source, witness, fixture and
  formal artifact is byte-identical.
- The 14259-line gap to C10 FINAL is the **WTR track** plus **foreign OPD
  families** — both conserved untouched.
- C10 `SHA256SUMS.partial`: **8 of 9 entries OK, `TERMINAL-REPORT.md` FAILED**
  against its recorded digest. Recorded as an internal inconsistency of the C10
  sealed set; C11 did not repair or relabel it.
- **C10 `w4/` and `w5/` do not exist in this checkout.** The C10 raw formal and
  joined-run artifacts are unrecoverable. Exact residual — nothing fabricated.
- Corpus roster **residual**: the ACT-declared `108 occurrences / 108 unique
  keys` is **UNVERIFIED**. The JSON is a dict with 7 top-level keys and a literal
  `occurrence` text count of 88. Open reconciliation residual.

## 3. W1a — C10-P0-01 registered campaign ↔ producer integration

**REPRODUCED (RED).** Source: the registered `CORRESPONDENCE_WITNESS` phase had
exactly one child (`correspondence-witness`) and never launched the producer; the
producer appeared only in its own test and as a `source.closure` path entry.
Executably (bun 1.4.4, `cmd_mydkn13se870tqr7`): the registered witness on a fresh
confined root with only oracle inputs exited **1** with
`missing_input:…/observations.jsonl` and produced **no** `summary-observation-production.json`
— no producer was launched. The producer's `complete: !failed && rowCount > 0`
would have accepted a one-row artifact. Grep confirmed **0** of the six
previously-missing owners were in the real roster.

**BOUNDED REPAIR** (commit `a27c6fce0`):
1. `alm05.composed.driver.ts` — the existing producer is now an **ordered child**
   (`observation-producer`) of the registered phase, placed **before** the
   witness, with `writesArtifacts: ["observations.jsonl","summary-observation-production.json"]`.
   No manual JSONL prefill.
2. `alm05.observation.producer.ts` — the six owners added: `alm05c4.trust-recovery-witnesses`
   (Q05), `alm05c7.q06-mixed-batch-dispatch` (Q06b), `alm05c10.w2b.q06b-c.witness`
   (Q06c), `alm05c8.q08-replay-idempotence` (Q08), `alm05c7.q08-terminal-replay-receiving`
   (Q09), `alm05c6.q13-held-learn-off` (Q13). Roster is now 16 children.
3. `alm05.observation.producer.ts` — completeness replaced by **exact coverage**
   over a required roster **derived from the frozen manifest** (`ALM05_CORRESPONDENCE_KEYS`
   arms `R` and `T`), with explicit `missingCells` / `duplicateCells` /
   `foreignCells` / `provenanceDefects` and per-row provenance binding
   (`runId`, `sourceDigest`, `witnessId` must match this invocation). The manifest
   yields **22 keys / 21 R-cells**, matching the required `R=21`.

**EXECUTED:**
- **GREEN** (`cmd_mydkp51pmexlfoyg`): exit **0**, 22 rows, required 22, observed 22,
  `missing [] dup [] foreign [] prov []`, `complete true`, **failedChildren 0**.
  All **16 children exit 0** — the six previously-missing owners now deliver.
- **Own-cause refusal** (`cmd_mydkozuybor2nddk`): the intermediate run refused with
  `foreign ["T:Q17"]` when the required set covered R arms only. This was my own
  derivation defect, exposed by the predicate and corrected to include the T
  conservation arm. It demonstrates the predicate names its own cause.
- **Ablation / necessity** (`cmd_mydkqhtxgslmflr2`): Q05 owner removed → exit **1**,
  21 rows, `missing ["R:Q05"]`, `complete false`, failedChildren 0.
- **Restore**: producer sha256 back to `1e16ddf5951c7a92bda032b5d5f80f8fdf4223f591e41b04b34248bb157def09`,
  byte-identical to the post-repair baseline.

Durable evidence committed: `w1/red-root-a/*`, `w1/green-producer-b/summary-…json`,
`w1/green-producer-c/{summary,observations.jsonl,producer logs}`,
`w1/ablation-omit-q05/{summary,observations.jsonl,producer logs}`.

**EXEMPT GENERATED (not committed):** per-child `observation-child.*` logs and the
generated `observation-binding.preload.ts` — 50+ files, ~200 KB per run root.

**NOT ESTABLISHED (why `c11-campaign-producer` is blocked, not attested):**
- the phase was **not** executed end-to-end through `executeAlm05Phases` — the
  driver runs all five phases and `MODEL_VERIFY_AUDIT` needs the pinned `dafny`,
  which is unavailable here (W3);
- the individually enumerated refusals **one-row / no-test / nonzero-child /
  stale-run** were not each executed (observed: absent-input, missing-cell,
  foreign-cell).

## 4. W1b — C10-P0-02 driver ↔ content contract

**CONFIRMED at the real call site:** `alm05.composed.driver.ts` called
`validateAlm05ReceiptContent({receipt, readArtifact})` with **no** `readModelSource`.
The validator maps an undefined reader to `null` and emits
`ALM05_CONTENT_MODEL_SOURCE_ABSENT`, so the driver path could never accept and
derived zero mutant kills. The receipt path (`alm05.composed.receipt.ts:501-508`)
already passed it — only the driver was broken.

**BOUNDED REPAIR** (commit `f3b194c75`): the driver now supplies
`readModelSource: () => (modelBlob.exit === 0 ? modelBlob.stdout : null)`, where
`modelBlob` is the incumbent `git cat-file blob <executionCommit>:…alm05.typed-policy-refusal.dfy`
read from the **qualifying commit** (never the worktree, never a manifest
constant, never a fabricated hash). The missing-model failure is not weakened.

**W1a contract-test correction** (same commit): the driver test asserted per-spec
equality of `writesArtifacts` to the whole phase population — a one-child-runner
assumption the multi-child phase legitimately breaks. It now asserts the union of
declared children covers every declared phase artifact. No artifact population was
shrunk and no test was suppressed.

**EXECUTED:** `alm05.composed.driver.test.ts` went 7 pass/1 fail (surfacing my own
W1a change, `cmd_mydksl6p8p5tecu7`) → **8 pass / 0 fail**, 195 expect calls
(`cmd_mydksto7l3078srd`). `alm05.composed.receipt.test.ts` +
`alm05.composed.content.test.ts`: **66 pass / 0 fail**, 119 expect calls
(`cmd_mydksto7qj9fj587`); the pre-existing
`ALM05_CONTENT_REFUSED:ALM05_CONTENT_MODEL_SOURCE_ABSENT` control is retained and
passing.

**NOT ESTABLISHED:** no pre-repair driver-boundary RED; the absent/wrong-model
refusals were not executed through the driver boundary; no complete valid fixture
traversed driver → receipt → independent parser to `accepted=true`.

## 5. Unreached mandatory obligations (all D2)

Not started in this session — each remains an unsettled mandatory ledger child:

| Item | State | Exact missing premise |
| --- | --- | --- |
| `c11-c10-checkpoint` | unreached | C10 `w4/`/`w5/` are absent from the checkout, so no raw C10 formal or joined evidence can be recovered; only the committed C10 documents exist and are conserved untouched |
| `c11-independent-acceptance` (W1c) | unreached | requires the W1a/W1b boundary plus a complete isolated synthetic contract fixture |
| `c11-source-closure` (W1d) | unreached | closure reconciliation after the two repaired paths was **not** performed |
| `c11-e-q05` | unreached | E arm projection witness not re-established |
| `c11-r-q06b-c` | unreached | partial/started relations not re-established |
| `c11-r-q09` | unreached | replay relation not re-established |
| `c11-r-q12` | unreached | objective-success/independent-work seam — candidate production-observability residual |
| `c11-r-q14` | unreached | typed admitted unknown execution not re-established |
| `c11-r-q15` | unreached | both-route renderer witness not re-established |
| `c11-replay-conservation` | unreached | reconnect / out-of-order / background / publication cases not executed |
| `c11-native-toolchain` (W3) | **blocked in practice** | pinned `dafny 4.11.0` + `Z3 4.16.0` not available/observably pinned in this environment; Node is v26.0.0 against the declared pin 22; Bun 1.4.4 |
| `c11-formal-mutants` (W4) | unreached | no fresh verify/audit/oracle or 14-mutant campaign executed in C11 |
| `c11-correspondence` (W5) | unreached | no joined D/E/R/V/T run; **0 of 36 cells validated** in C11 |
| `c11-native-current` (W6) | unreached | no native campaign, no accepted receipt, no index entry, no `CURRENT` |
| `c11-seal` (W7) | unreached | no seal; this file is a PARTIAL/D2 account |
| `repository-hygiene` | **HOST VERIFIED** | local exits 0 (`repository-root hygiene gate PASS: 33702 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths`); host receipt `executable-evidence:cmd_mydktupp7cyf4920`, verdict `verified`, cause `executed_check` |
| `extension-typecheck` | **HOST VERIFIED** | local exits 0 (`bun run --cwd apps/vscode check-types` — protos, `tsc --noEmit`, compat, webview all 0); tracked tree still 0 porcelain lines afterwards; host receipt `executable-evidence:cmd_mydkw8m1u52okhsf`, verdict `verified`, cause `executed_check` |
| `root` | UNATTESTED | D1 conjunction not met |

Both canonical host gates are therefore **verified on the committed subject**
`472295842b2673293d4f31f91bdbc907cfaf76f8` (tree `ec1f0a99d628c255f953ca001a4e664dd0a6b688`),
but they are the **only** D1 preconditions satisfied beyond custody and the
evidence account — the qualification items above remain outstanding, so the D1
conjunction still fails and no seal is claimed.

`c11-custody` is the **only** settled item. `c11-campaign-producer` is **blocked**
(exact premises recorded in the ledger).

## 6. Honest accounting

- **36 required correspondence cells: 0 validated** in C11. No cell is claimed as
  validated semantic or structural equality.
- The W1a GREEN run demonstrates that the six previously-missing R owners now
  **emit** rows (21 required R cells observed once each) — this is observation
  delivery, **not** correspondence closure. No joined comparison was executed.
- No accepted receipt, no accepted index entry, no `CURRENT`, no seal.
- No `PUSH`, no VSIX, no live activation, no dogfood, no production change.
- No corpus admission, no successor ACT.

## 7. Lawful reopen condition

1. Provide the **pinned native toolchain** (`dafny 4.11.0`, `Z3 4.16.0`) so
   `executeAlm05Phases` can run the five ordered phases and the
   `CORRESPONDENCE_WITNESS` phase can be observed spawning the producer
   end-to-end.
2. Execute the W1c independent-acceptance work and the W1d closure reconciliation
   after the repaired paths.
3. Settle the corpus roster reconciliation (`108/108` currently unverified) with
   the owning roster reader.
4. Resolve whether `R:Q12` requires an owner/objective capability that is absent
   from production — a **separately scoped operator decision**, not another
   relabeling cycle.
5. Only then W2 → W4 → W5 → W6 → W7.

No root attestation. No successor work authorized.
