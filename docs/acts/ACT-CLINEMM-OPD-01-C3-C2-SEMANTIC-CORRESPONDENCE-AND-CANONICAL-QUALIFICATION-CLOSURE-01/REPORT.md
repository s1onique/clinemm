# ACT-CLINEMM-OPD-01-C3-C2 — SEMANTIC CORRESPONDENCE AND CANONICAL QUALIFICATION CLOSURE

ACT_ID=ACT-CLINEMM-OPD-01-C3-C2-SEMANTIC-CORRESPONDENCE-AND-CANONICAL-QUALIFICATION-CLOSURE-01
TERMINAL_DISPOSITION=D2 OPD01_C3_C2_QUALIFICATION_PARTIAL
OPD01_OVERALL=D2
LIVE_QUALIFICATION=PENDING_OPERATOR

## Summary

The qualification P0 was REPRODUCED and the proof/correspondence contract was corrected: the successor Dafny model, independent oracle, correspondence harness and M1–M8 mutants now model production's STATELESS exact-occurrence resolver (NO consumed-occurrence cache). Executed under the pinned flake:

- successor model `dafny verify` = **59 verified, 0 errors**; `dafny audit` = **0 findings**;
- M1–M8 all REJECTED on their intended obligation (each a postcondition error);
- successor correspondence **24/24 rows PASS** (A01, A02, B01a–r, QF4a, D02a/b, QF7);
- OPD predecessor regression suites: **29/29 tests pass** (4 files); repository hygiene PASS.

The qualification is **D2 partial**: the P0 mismatch is resolved but the fully composed production matrix (real SDK producer Q1, accepted-owner/Q2, isolated detail-only ablation Q2b, real React render/action/dispatch Q6/P6/P7, full P1–P10), the fresh `@cline/shared`/`@cline/core` artifact rebuild + freshness guard, the canonical `opd01*` gate-kernel registration and `qualify.sh --adversarial` run were NOT executed in this session. No production defect was demonstrated; PRODUCTION_RUNTIME_DELTA=NONE.

## W0 — Admission, custody and source freeze

- Repo root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`; origin `git@github.com:s1onique/clinemm.git`; branch `main`.
- ENTRY_HEAD=`e77979c815ec60b2ee1ea6d7ea5437ea2262e83a` / ENTRY_TREE=`435d83414809b75c185f78282cf29908ca21c373`. Working tree CLEAN at admission (0 `git status --short` entries); no active merge/rebase.
- Protected stashes preserved untouched: `stash@{0}` (`daf01-wip`), `stash@{1}` (`WIP on main b2bf0c6c1`). Twelve foreign `prunable` worktrees under `/private/tmp` preserved untouched.
- Predecessor custody: C3 evidence successor `ee5a1d835a1b77ef72e690e0347ea275e19dd614` IS an ancestor of ENTRY_HEAD; the reported C3-C1 final `faa7b0f0…` is NOT an ancestor (current history carries the equivalent C3/C3-C1 pair on the same base; verified byte-equal in the predecessor report). No ancestry was manufactured.
- Readiness probe (workspace-local Nix cache) PASS: `dafny 4.11.0` (`/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny`), `z3 4.16.0` (`/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3`), `node v22.22.3`. `bun` is not in the flake shell; resolves at `$HOME/.bun/bin/bun` = `1.4.4`. Flake lock pinned: nixpkgs `8c91a71d13451abc40eb9dae8910f972f979852f`.

FROZEN SUBJECT HASHES (sha256):

| subject | sha256 |
| --- | --- |
| model `opd01c3c2.terminal-application-authority.dfy` | `6419fe33a974a5a38482ce96a6c4f4a0d8c24d0ceefff5b1d038fcc82be1994e` |
| oracle `opd01c3c2.oracle.ts` | `7934f6a127f00fc411bf033089962b278b33f09121414020f4bb7fe56375f2ff` |
| harness `opd01c3c2.formal-verify.ts` | `0dc3bfa86036129ac6b617c5ece480de6bb3e1a9eea204c517abd284e124c931` |
| `apps/vscode/src/shared/pause-reason.ts` | `467fd23c92b9e3f5ed9f5d17a6ae7376a3dc6fb22cc346d8f6964c0e47611242` |
| `apps/vscode/src/sdk/turn-abort-origin.ts` | `3a29d52cfb8170c54c418c4f6535b98371363e44db084ea616badde2ea5b7bf6` |
| `apps/vscode/src/sdk/turn-state-tracker.ts` | `ad4499ac164e65e17a449b6ba0610e9f106f5fcd259ccb4677a595158a5c41a1` |
| `apps/vscode/src/sdk/message-translator.ts` | `d0852183bb4303f023db178ae25ba72e8f91f99a9663bbac89ecda76cbff1bd8` |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `d74c4ac0d10f2cd58bfedbd96064e90f6b9d1f7e25d149658661ffc552381973` |
| `apps/vscode/src/sdk/SdkController.ts` | `efff5b66f14deb302f4535f4a20d80e0df381aa113130ecaa9e7624a7b9c2d81` |
| `sdk/packages/agents/src/agent-runtime.ts` | `d8597bd9a74e1de97a7346b2b4c9fa89b8d05feb269a8dc33f7a69a4fa17476f` |
| `sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention.ts` | `c22929b5258598e40ed29353124f43af87879b475e7fbbf0b3fe15916190bf05` |
| artifact `@cline/core/dist/index.js` | `ee45f5b8445411c99116dd885e67b145bde2f53a4f34a87f8fe80f427722dbce` |
| artifact `@cline/shared/dist/index.js` | `c4e30949e075304a46f89fd7b6ebf72449b0779d43fb9544c610b1409b412718` |

## W1 — Authority seam and the P0 discrepancy

Production `resolvePauseCauseForWriter` (`apps/vscode/src/sdk/turn-abort-origin.ts`) is a STATELESS exact-identity lookup: the expected occurrence is supplied independently by the accepted transition; retained evidence is admitted only when exactly ONE snapshot carries that session AND that run; there is no consumed-occurrence cache and no phase-equality duplicate heuristic (C2 deleted both). `TurnStateTracker.buildPauseReason` likewise retains nothing across commits.

INCUMBENT_QF4_DISCREPANCY_RED = REPRODUCED (evidence/w1a-discrepancy.txt; discriminator script evidence/w1a-discriminator.ts):

- A_RESOLVE_1: production = oracle(consumed={}) = `execution_stagnation_exhausted` + six counts 5/5,2/2,3/4 + sourceOccurrence `runA` (AGREE).
- A_RESOLVE_2 (same accepted application, retained evidence unchanged): production = `execution_stagnation_exhausted` (detail + `runA` intact), oracle(consumed={runA}) = `unavailable`. MISMATCH → the C3-C1 consumed-set QF4 does not correspond to production. This is a qualification P0, NOT a production defect.
- B_RETAINED_A: both `unavailable` (retained A does not transfer to B). B_OWN_EVIDENCE: both `execution_stagnation_exhausted` + counts + `runB`.

W1b (real producer → adapter → controller → tracker → resolver accepted-owner trace, and the same-session A→B / deferred-marker composed witnesses) was NOT executed as an executable composed matrix; the owner/admission relation is modeled abstractly (see QF4b) — NOT a host receipt.

## W2 — Corrected, source-aligned Dafny qualification

Successor `verification/opd01c3c2.terminal-application-authority.dfy` (distinct from frozen C3-C1; C3-C1 preserved byte-exact and NOT registered as authoritative):

- Pure `Resolve(writer, exp: OptExpected, snaps)` — no consumed set; `NoExpected` makes a MISSING identity representable; status/outcome/reason are separate facts; detail joins exact request run + evaluation with a unique, `CountsValid`-validated six-scalar link (malformed omits detail, headline preserved).
- Separate accepted-owner/publication layer (`Owner(taskId,epoch,runId)`, `Deposit`/`Advance`/`ReleaseDeferred`): non-current applicant is a no-op; advance supersedes the owner; obsolete deferred marker release rejected (QF4b). Phase change clears the publication; a new interruption computes its cause from its own evidence (QF4c).
- `SelectedCause` over phase + stamp + taskId + epoch with absence/mismatch fallback (QF7); `Step` lifecycle over phase + resume request only (QF9).

`dafny verify` → **59 verified, 0 errors**; `dafny audit` → **0 findings**.

M1–M8 ACTUAL FAILURE CONTROLS (each `include`s the successor model; each fails a POSTCONDITION, not a parse/type/driver error; evidence/dafny-mutants.txt):

| mutant | change | verified/errors | intended obligation |
| --- | --- | --- | --- |
| M1 | session-only/latest lookup | 2 / 1 | QF1/QF2 |
| M2 | request treated as applied | 0 / 1 | QF3 |
| M3 | wrong-evaluation/nonunique detail accepted | 1 / 1 | QF3 |
| M4 | bypass selected-publication coherence | 0 / 1 | QF7 |
| M5 | always unavailable | 1 / 1 | QF6 |
| M6 | cause changes lifecycle/resume | 0 / 1 | QF9 |
| M7 | reintroduce consumed-run rejection | 1 / 1 | QF4a (P0 discriminator) |
| M8 | accept stale/superseded owner | 1 / 1 | QF4b |

The mutants never edit the model; the restored canonical model re-verified clean above.

## W3 — Executable production correspondence

Files: `opd01c3c2.oracle.ts` (independent, no production import, no consumed set), `opd01c3c2.formal-verify.ts`, `opd01c3c2.correspondence.manifest.json`.

`bun opd01c3c2.formal-verify.ts` → **24/24 rows PASS** (evidence/correspondence.txt):

- A01: model verifies clean (0 errors) + audits 0 findings with pinned Dafny 4.11.0.
- A02: frozen manifest recomputed against model/oracle/harness + pause-reason/turn-abort-origin/turn-state-tracker/message-translator/coordinator/SdkController/agent-runtime/abort-cause-retention + both resolved dist artifacts; deliberate-wrong-hash self-test proves mismatch is detectable.
- B01a–r: production resolver over the REAL `@cline/core` retention store vs independent oracle, full six-count detail comparison, request records stamped with their OWN `req.run`; covers applied stagnation with linked accounting (six counts 5/5,2/2,3/4), detail omission preserving headline, request-only, not-applied, non-aborted, wrong reason, foreign run same session, missing snapshot, wrong-evaluation request, ambiguous duplicate request, operator writer, unknown writer, MISSING expected identity (`NoExpected`), malformed count, retained-A/B-unavailable, B-own-evidence, wrong-run request.
- QF4a: production resolver resolves the SAME accepted application twice (production has no consumed cache) and yields the same cause/detail/sourceOccurrence (GREEN).
- D02a/b: real `TurnStateTracker` selected publication binds the applied stagnation cause + label + detail; no-evidence degrades to `Paused — reason unavailable`.
- QF7: model `SelectedCause` matching identity projects; seq-mismatch and non-resumable degrade to unavailable.

NOT executed in W3 (honest): fresh `@cline/shared`/`@cline/core` rebuild + `verify:sdk-artifact-freshness` negative/positive guard (Q1 fresh consumed artifact); the full P1–P10 composed production matrix — real SDK producer run→adapter→dist→controller/coordinator→tracker (Q1), accepted-owner/deferred-supersession composed witness (Q2), isolated detail-only ablation RED/GREEN (Q2b), real React TaskHeader + ActionButtons/resume-panel render and action dispatch (Q6/P6/P7), legacy-restore (P8), full P9. D02/QF7 above are model-level/tracker-level correspondence, NOT two-surface UI witnesses.

## W4 — Canonical gate and regression

Q7 NOT EXECUTED: no `opd01*` kernel was registered in `tools/formal-verification/gate/kernels.ts` and `qualify.sh --adversarial` was NOT run. The successor model, mutants and correspondence were executed directly, not through the canonical gate roster.

Gates actually executed this session:
- repository hygiene: `bun run verify:repository-hygiene` → PASS, `23218 tracked paths, 0 ephemeral root fixtures`.
- OPD predecessor regression suites (vitest, 4 files): **29/29 tests pass** (opd01 8, opd01c1 7, opd01c2 12, opd01c3 2).
- extension typecheck: `cd apps/vscode && bunx tsc --noEmit -p tsconfig.json` → EXIT 0 (evidence/vscode-tsc.txt).
- formal/correspondence: model 59/0, audit 0 findings, 8/8 mutants rejected, correspondence 24/24.

## Dispositions and honest limits

- PRODUCTION_RUNTIME_DELTA = NONE. Only verification tooling, proof artifacts, evidence and this report were added; no runtime participant was changed (frozen hashes above equal the C3/C1/C2 subject).
- NEW_PRODUCTION_DEFECT = NONE. The P0 was a proof/correspondence mismatch, not a production failure.
- EVIDENCE CLASSIFICATIONS: Dafny model/mutants = PURE_ABSTRACT_SPECIFICATION (pinned 4.11.0). Correspondence B01/QF4a/D02 = COMPOSITIONAL REAL_PRODUCTION_SEAM over the real retention store and resolver/tracker with SYNTHETIC_REAL injected records; QF7 = abstract selection coherence. No LIVE claim; no real React render; no fresh-dist consumption witness.
- DURABILITY = NOT_DELIVERED (QF8 durable restore NOT modeled). INCIDENT_EXPORT = NOT_DELIVERED. OPD01_OVERALL = D2. LIVE_QUALIFICATION = PENDING_OPERATOR.
- HOST VERIFICATION RECEIPTS: repository-hygiene and extension-typecheck were executed directly (PASS/exit 0); host-verification child receipts were not generated against a committed subject before this report. No receipt is claimed that was not produced.

## Remaining blockers and exact reopen conditions (D2 → D1)

1. Q1: rebuild `@cline/shared`/`@cline/core` dist with the canonical build order, run `bun run verify:sdk-artifact-freshness`, and prove a negative (stale/foreign artifact) then positive (fresh) guard on a disposable fixture; drive the real `agent-runtime.ts` run_terminated → translateRunFinished producer into the real controller/coordinator/tracker.
2. Q2/Q2b: accepted-owner / deferred-supersession composed witness and the isolated detail-only ablation RED/GREEN (restore C2 numeric-presence in the narrow C3 detail-join function, capture a detail-specific failing assertion, restore exact bytes).
3. Q6/P1–P10: real React TaskHeader + ActionButtons/resume-panel mount/render from the real selected publication; real action dispatch; full composed matrix.
4. Q7: register the corrected `opd01c3c2` kernel in `gate/kernels.ts` (single authoritative successor; keep C3-C1 historical) and run `nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial`.
5. Host verification receipts for the two ledger children against a committed subject, then terminal ledger settlement.

## Evidence root

`docs/acts/ACT-CLINEMM-OPD-01-C3-C2-SEMANTIC-CORRESPONDENCE-AND-CANONICAL-QUALIFICATION-CLOSURE-01/` — REPORT.md, evidence/{w1a-discrepancy.txt, w1a-discriminator.ts, dafny-model-audit.txt, dafny-mutants.txt, correspondence.txt, regressions.txt, vscode-tsc.txt}, and SHA256SUMS. Parent C1/C2/C3/C3-C1 evidence and historical REDs were preserved byte-exact.
