# FINAL RECEIPTS — ACT-CLINEMM-STQ-01-C9-C1-ELM-ARTIFACT-RENEWAL-AND-REMAINING-EXECUTABLE-QUALIFICATION-01

Track: TWL completion control / STQ-01-C9 continuation.
`PRODUCTION_DELTA = NONE`, `FORMAL_MODEL_DELTA = NONE`, `TEST_SEMANTIC_DELTA = NONE`.
No dedicated testbed, no architecture change, no VSIX, no installation, no live dogfood, no push.

## 1. Custody chain

| Role | Identity |
| --- | --- |
| `ENTRY_HEAD` | `f0692f58f8f407d795175e303b2b6994efed7065` / tree `5ce8728168c846d7bebb9e58b52ee260e7a2cc4c` |
| `QUALIFYING_HEAD` | `f0692f58f8f407d795175e303b2b6994efed7065` / tree `5ce8728168c846d7bebb9e58b52ee260e7a2cc4c` |
| `FINAL_HEAD` | this evidence-only commit (see `SEAL.md` / the commit that carries this directory) |

`ENTRY_HEAD` differed from the preparation-time observed `e9517df9fa117c647913afe3cd2ab74ed0c225d6`
because integration advanced. Identity was established by content, not by checkout. Branch `main`,
`origin git@github.com:s1onique/clinemm.git`, clean tracked tree at entry and at every gate,
protected stash `stash@{0}` (`SEP01-baseline-vscode`) preserved and never popped, no active Git
operation. No pull, rebase, reset, revert of integrated work, or stash-pop was performed.

## 2. Compiler / artifact identity

| Item | Value |
| --- | --- |
| Compiler | `/opt/homebrew/bin/elm` |
| Version | `0.19.2` (the Nix/agent-PATH 0.19.1 was never used) |
| Compiler SHA-256 | `3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b` |
| `ELM_HOME` | `/tmp/elm-home` (script's documented fallback; `$HOME/.elm/0.19.2/packages` absent) |
| Old (stale) artifact | `30dbf762b0ce1ba292f28fef186fac977903cc02837c457ed047dbfeb9d48bbb` |
| Restored artifact | `7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13` |
| Sidecar | matches real bytes (same hash) |
| Build exit | `0` (4 modules compiled) |
| Source hashes | Main.elm `00322b80c5a4f850c13fcfd934c9bde5daa1e5e718ec7da2aacb65fc35561918`; Policy.elm `ab79f6dd81f6552e5aacb03a66c4ad18620933a3615c109b515c8332b81e77ff`; Domain.elm `d9b1099d991f11225f88f3c9418b729a0f4996e6a554b3f7200cc3371ec0f68d`; Codec.elm `db0d01f805dd1c2a69677386a8099b25d278bdd77d1e0df0d8153d87cb6a20aa`; elm.json `95275f90f2dd78613089ec15ccdd430ee1b124256adaaa279e13cf476695f15e` |

The restored artifact hash is **the exact qualified identity**, and the tracked source-hash
sidecars were unchanged by the rebuild (`git status --short` empty afterwards).

## 3. Previously blocked witnesses — actual outcomes

| Obligation | Suite(s) | Actual result on the restored artifact |
| --- | --- | --- |
| Previously RED due to stale artifact | c7.w1.1, c7.w1.3, c5.w3.3 | **GREEN** — 1, 2, 1 passed; C7-R6 capture-entitled/commit-consumed transition observed; 512 original keys; 80 realised-direct / 112 proven-alias / 320 composed-earlier-denial; projection, admission and effect mismatches all empty; unresolved empty; roster-swap negative control **detected**; C5 bounded 256/512 compared with 0 mismatches |
| W3.5 | completion-hold-dead-end05 | **GREEN** — 5 passed |
| E3.1 pinned authority | dcbr01, dcbeid01, dcbsd01, dcbesd01, dcbtc01 | **GREEN** — 15 + 10 + 8 + 5 + 11 = 49 passed, 0 failed |
| C8 connected bound R3 / 12×6 / DP (re-run because the kernel was replaced) | c4.w1, c5.w3.2, c8.w2 | **26 passed | 1 skipped (27)**; the skip is the env-gated `STQ01C3_GATE_ABLATION` ablation arm; R3 held→dispatch→read→consume→release-once observed; 12×6 epilogue mismatches 0; C5 W3.2 oracle 12 rows / 10 compared / 0 mismatch, negative control detected |
| C6 actual-result chain | c6.w1 | **3 passed** after one transient fixture-stage `containment_failed` observation that fired before any kernel consult (fully recorded in `W1-REMAINING-WITNESSES.md` §2.1) |
| Denial-publication baselines | hbclo01, hbop01, hbocp01 | **14 failed | 11 passed** — the frozen C9 counts reproduced exactly (5f/2p, 8f/4p, 1f/5p); pre-existing unrelated diagnostic failures, **NON-BLOCKING**, with the applicable C8 DP contract passing in `c8.w2` |

No assertion, alias, fixture, expected value or domain was edited. No row was skipped
silently. No zero-selection PASS was reported.

## 4. C9 mandatory formal/evidence conservation

Carried forward by **explicit unchanged-input proof**, not by repeating prose: a path-scoped diff
over every STQ qualification input (Elm kernel, `task-work-ledger`, deferred-completion-barrier
and coordinator seams, `vitest.config.stq01c3.ts`, the `@cline/core` stub) between
`14fbc4322a978728d0e4cc2e497871bbaf327371` and `QUALIFYING_HEAD` is **empty**; integration added
only unrelated IEBC-01-C2 / MPS-02 / RCT-01 work.

Conserved C9 activity: Dafny verify counts 24/12/22/20; per-file audit 0; C1 eight verified
mutant-rejection lemmas; C3 ten expected semantic failures; C5 inline rejections; C1 comparator
54 rows zero mismatch (partition `{incumbent 27, incumbent_hold 25, terminate 1, defer_to_drain 1}`);
C3 comparator 54 total / 36 decisions / 18 releases / 21 production rows zero mismatch; six fresh
oracle streams byte-identical to their consumed files; both negative controls detected;
C1/C3 fresh-row SHA equality binding conserved. C9 evidence file identities are bound in
`W2-C9-CONSERVATION-AND-GATES.md` §2 which also records that C9's own D2 report was **not**
rewritten. Native formal registration remains NOT_APPLICABLE (no registration was performed or
required). No new formal axis, no proof expansion.

## 5. Host gates

| Gate | Result |
| --- | --- |
| `bun factory/scripts/check-repository-hygiene.ts` | **PASS** — `29668 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths` |
| `bun run --cwd apps/vscode check-types` | **exit 0** — no TypeScript diagnostic; protos regenerated; no tracked dirt afterwards |

Evidence-only scoped Biome: **NOT_APPLICABLE** (the ACT commits only evidence Markdown).
No SDK output refresh was needed (no stale SDK output observed). No packaging.

## 6. Disposition

**D1 — `STQ01_C9_CONTINUATION_ARTIFACT_AND_SOURCE_QUALIFICATION_CLOSED`**

- The pinned canonical generated kernel is restored to the exact qualified identity
  `7ad88bd8…01ff13` by the existing canonical script with the pinned 0.19.2 compiler.
- Every named remaining correspondence / connected / regression witness executed on the restored
  artifact with actual results recorded above.
- Prior C9 Dafny / semantic-mutant / fresh-oracle evidence conserved by explicit unchanged-input
  proof; no affected evidence required renewal.
- Both canonical host gates current and passing; no unresolved STQ-owned P0 or mandatory gap;
  seal is evidence-only with a clean tree.

No D2 residual remains (the Elm 0.19.2 prerequisite that bounded C9 is satisfied).
No D3 trigger: no post-rebuild correctness/authority/formal mismatch was found.

Evidence class: **REAL_PRODUCTION_SEAM** (real generated kernel, real Dafny oracle rows, real
`CommandJobManager` / coordinator / telemetry seams). **NOT LIVE** — no extension host, no VSIX,
no installation, no live dogfood. Historical rebase trigger remains **INFERRED**.
VSIX / installation / live dogfood: **NOT_EXECUTED**, operator-owned.
