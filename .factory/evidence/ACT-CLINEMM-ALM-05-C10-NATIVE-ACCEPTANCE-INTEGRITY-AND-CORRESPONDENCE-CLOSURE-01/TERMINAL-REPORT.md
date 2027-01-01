# ACT-CLINEMM-ALM-05-C10 — TERMINAL REPORT (PARTIAL / D2)

**Disposition: D2 — `ALM05_C10_ACCEPTANCE_OR_EXECUTABLE_NATIVE_CURRENT_RESIDUAL`.**
Root remains **UNATTESTED**. This is NOT a D1 seal.

Scope status: `SOURCE_QUALIFIED` (partial, W1a/W1b/W1c only);
`LIVE_BEHAVIOR_NOT_OBSERVED`; `PUSH=NONE`.
`PRODUCTION_DELTA=NONE`, `MODEL_DELTA=NONE`, `CORPUS_DELTA=NONE` (verified below).

## 1. Custody (observed, W0)

| Fact | Observed |
| --- | --- |
| ENTRY HEAD / tree | `8138e6581191428e89ed922c57b0f27e30b6a923` / `5df5a3896a97f15049122583d851b9ae01a94648` |
| branch / origin | `main` / `git@github.com:s1onique/clinemm.git` |
| protected stashes (untouched) | `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (daf01-wip), `7e501263a5a52a1793458e4d273ab29f9622461d` |
| reported C9 anchor | `d5919a70…` is NOT an ancestor (merge base `179a631d…` = C8 W3b); the C9 chain was rebased; model/oracle/corpus/Elm diffs EMPTY; intervening 87-path diff has zero alm05 paths |
| frozen corpus | 196249 bytes, `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`, 108 occurrences / 108 unique keys |
| model | 17483 bytes, `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade` |
| oracle | 4643 bytes, `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1` |
| compiled Learn kernel + sidecar | 81106 bytes, `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1` (equal) |

Detail: `w0/ADMISSION.md`.

## 2. W1 — repaired (RED → GREEN → ablation), committed

| Item | Commit | Change | Evidence |
| --- | --- | --- | --- |
| W1a C9-P0-01 | `964dacb22` | `status/alm05.composed.content.ts`: exact 36-cell membership/population from the frozen manifest, relation-kind binding, capture-insufficient refusal, obligation-bound mutant diagnostics with independent line→declaration mapping, canonical oracle rows, bound adverse identity, exact verify/audit population | 27 pass / 0 fail; ablation 19 pass / 8 fail; restore sha `cd37e804…` → 27 pass. `w1/W1A-CONTENT-EXACTNESS.md` |
| W1b C9-P0-02 | `acf862e75` | `status/alm05.composed.receipt.ts`: step 11 re-validates CONTENT over the same confined evidence reader + Git provenance; refusal propagates as `ALM05_CONTENT_REFUSED:<code>` | 39 pass / 0 fail; W0 probe now returns `acceptanceValid:false`. `w1/W1B-NATIVE-GATE.md` |
| W1c C9-P0-03 | `6fc284ee9` | `verification/alm05.source.closure.ts`: 55 → 76 paths (campaign children, content validator, control suites, remaining receiving/renderer witnesses) | closure 42 pass / 0 fail; dependent suites 111 pass / 0 fail. `w1/W1C-SOURCE-CLOSURE.md` |
| W1d C9-P0-04 | — | **NOT DONE** | RED recorded in W0 (`w0/ADMISSION.md` §5) |

All three commits used normal hooks; worktree clean apart from this evidence
directory; no reset/rebase/stash/push.

## 3. Residual matrix — what is missing and why

| Item | State | Exact missing premise |
| --- | --- | --- |
| c10-observation-runner (W1d) | NOT EXECUTED | the witness still rewrites `correspondence-comparator.json` from expectation-derived substring inference and has no fresh per-invocation producer emitting run/source-bound per-cell observations with `relation` |
| c10-e-q05 | NOT EXECUTED | no Elm-tag ↔ TS-vocabulary extraction control and no executed runtime projection comparison |
| c10-r-q06b-c | NOT EXECUTED | no scoped mixed-batch partial-dispatch and no separate already-started discriminator at the occurrence owner |
| c10-r-q09 | NOT EXECUTED | no ambiguous/replayed occurrence-identity discriminator at the identity owner |
| c10-r-q12 | NOT EXECUTED | no owner-facing blocker/objective delivery discriminator at the control/receiving seam |
| c10-r-q14 | NOT EXECUTED | no admitted typed host refusal with unknown execution through the real envelope seam |
| c10-r-q15 | NOT EXECUTED | no real adapter→translator→ChatRow renderer control for both command routes |
| c10-replay-conservation | NOT EXECUTED | no reconnect / partial→terminal / out-of-order / publication-failure subclause tests |
| c10-native-toolchain (W3) | NOT EXECUTED | no pinned-environment readiness observation was taken in this quantum; the historical C9 blockers (nix flake-registry symlink, read-only fetcher cache, Z3/VTK_Z3_PATH unset) are historical, not re-verified |
| c10-formal-mutants (W4) | NOT EXECUTED | no fresh `dafny verify` / `audit`, no oracle run, no M01–M14 re-execution |
| c10-correspondence (W5) | BLOCKED | depends on the seven W2 cells and W4; 36/36 cannot be satisfied while the frozen manifest declares `E:Q05, R:Q06b, R:Q06c, R:Q09, R:Q12, R:Q14, R:Q15` `capture_insufficient` |
| c10-native-current (W6) | BLOCKED | no native campaign, no accepted receipt/index entry, no target-specific `CURRENT` |
| c10-seal | BLOCKED | requires the above plus both canonical host gates |

Per-cell disposition (unchanged 22 keys / 36 cells): 29 cells declared
comparable, **7 declared `capture_insufficient`** — none is claimed as validated
here. No cell is promoted to semantic equality.

## 4. Host canonical gates

`repository-hygiene` and `extension-typecheck` remain OPEN (host
`executable_verification` items). They were not run in this quantum, so no host
receipt exists and none is claimed.

## 5. Evidence hygiene

- Durable evidence committed under this directory: `w0/` (ADMISSION.md,
  repro-c9-defects.ts), `w1/` (W1A/W1B/W1C reports, content.c10.repaired.ts),
  this report, `MANIFEST.md`, `SHA256SUMS.partial`.
- Untracked/exempt (generated probe fixtures, NOT staged, NOT hashed):
  `w0/probe-witness-root/`, `w0/probe-witness-root-global/` — tiny synthetic
  inputs written by the W0 probe.
- No secrets, no raw sensitive payloads, no build trees, no binaries staged.

## 6. Exact lawful reopen conditions

1. W1d — implement the fresh observation producer and per-cell verdict schema,
   then re-run the correspondence controls.
2. W2 — for each of the seven cells, produce a real discriminating witness at
   its owning seam (or record the exact unobservable relation and leave it
   `capture_insufficient`); re-declare the relation kind only on that evidence.
3. W3 — obtain the pinned native environment (Dafny 4.11.0, Z3 4.16.0, Node 22,
   pinned Bun) through the repository-pin contract; record the observed paths
   and digests.
4. W4 — re-run the fresh model/oracle verify + separate audits + 13 oracle rows
   + 14 intended mutant kills with byte-exact restore in that environment.
5. W5 — run the joined 36/36 correspondence with the real producer, V
   comparator and adverse controls; require zero insufficient cells.
6. W6 — run the registered native composed campaign
   (`tools/formal-verification/verification/alm05.composed.campaign.ts --ref
   <commit> --out-dir <confined path>`), publish the accepted receipt/index via
   the incumbent mechanism and obtain strict `CURRENT` for
   `alm05.typed-policy-refusal`.
7. Then the canonical host gates on the final committed subject and the
   evidence-only seal.

No successor ACT, push, VSIX, live dogfood run or corpus admission is authorized
by this report.

