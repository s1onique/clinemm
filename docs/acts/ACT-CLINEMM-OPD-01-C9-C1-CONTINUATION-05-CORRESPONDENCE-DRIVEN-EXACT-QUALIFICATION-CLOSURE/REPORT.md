# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-05-CORRESPONDENCE-DRIVEN-EXACT-QUALIFICATION-CLOSURE

2026-12-25 | EXECUTE | qualification only | PRODUCTION_DELTA=NONE

**HONEST TERMINAL DISPOSITION: D2 (partial milestone)**
`OPD01_C9_C1_CONTINUATION05_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`

This PARTIAL milestone commits the W0 custody, the W3a decisive executable
production correspondence (RED -> bounded correction -> GREEN) against the REAL
production seam, and the W2 corrected composed model which is verified AND
audited. NOT executed: the remainder of the W3b per-step roster beyond the
decisive trace, the W3c M1-M6 semantic mutants / comparator corruption controls
and restore, the W4 canonical scoped OPD gate invocation, affected CQ renewal,
targeted lint, and the fresh short host gates. It does NOT claim D1.

## 1. W0 — Custody (observed)

- ROOT /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth, origin
  git@github.com:s1onique/clinemm.git, branch main.
- ENTRY_HEAD = 5b153d716c034178742103bf7fbf65e8565efeb3
- ENTRY_TREE = a676783597ec58ca37f262732256b0d15b43a5a1
- `git status --short` clean at entry; no active MERGE/rebase/cherry-pick/bisect.
- Preserved: stash `SEP01-baseline-vscode`; four foreign (prunable) worktrees;
  prior C9/C9-C1/CONTINUATION-01..04 evidence.
- Predecessor manifest
  `docs/acts/ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-04-.../SHA256SUMS`
  verified 4/4 OK.
- Frozen bytes re-observed and matching the preparation values: C4 composed
  model 07e5256c..., C4 harness ab698ec0..., SdkController 93eb2095...,
  coordinator 33b276c0..., task-start coordinator 8b051b1d...; the F2 test at
  `apps/vscode/src/sdk/__tests__/opd01c9c1c3.f2-transport-discriminator.test.ts`
  sha e1ee786e... (the brief wrote `tests/`; actual path is `__tests__/`).

## 2. W3a — Decisive executable production correspondence (RED -> GREEN)

### 2.1 Identified source risk (confirmed)
`SdkTaskStartCoordinator` calls `onTrustedTaskActivation?.()` (== 
`notifyTrustedTaskActivation` == `supersedeAcceptedOwner`, which RETAINS the
committed phase) at line 556 (initTask) / 704 (reinit) IMMEDIATELY BEFORE
`setTurnPhase("streaming", ...)` (line 557/705, writers
`task-start-init-task` / `task-start-reinit-existing-task`). The frozen C4 model
exposes ONLY the hook substep (`ComposedActivate` == `C8.Supersede`).

### 2.2 RED (frozen C4 model vs the real seam)
Comparator `apps/vscode/src/sdk/__tests__/opd01c9c1c5.w3a-production-correspondence.test.ts`
(C3 fixture preamble reused verbatim; same real Controller / registered
`onSessionEvent` callback / real RuntimeEventAdapter / real producer seam),
config `apps/vscode/vitest.config.opd01c9c1c5.ts`. Expected rows come ONLY from
the executable-derived fixture `opd01c9c1c5.w3a.expected-rows.json` produced by
running the compiled verified model (`opd01c9c1c5.expected-rows.gen.ts`).

RED result: 1 failed, 5.47s. 10 field mismatches (see
`evidence/w3a-red-comparator.log`): phase/c8phase retained (`Idle`/`Resumable`)
at S1/S2/S4/S5 while production committed `Streaming`; S6 `eff` expected 1 vs
observed 2. All other fields matched step-for-step (ownerBound, ownerRun,
pending, gen, displacedBound, displacedRun) — generation and ownership
correspond exactly.

### 2.3 W2 — Bounded correction (versioned, frozen includes preserved)
`tools/formal-verification/verification/opd01c9c1c5.composed-owner-lifecycle.dfy`
includes the frozen C4 model BYTE-EXACT. It adds `CommittedStreaming` (the
`setTurnPhase("streaming")` write: truthful=TStreaming, base.phase=C8.Streaming,
nothing else), keeps `ActivationHook` (phase retained) and `TrustedActivation`
(hook THEN streaming), and extends the single composed transition to
`ComposedStep5`.

- `dafny verify` -> **46 verified, 0 errors** (dafny 4.11.0)
  (`evidence/w2-verify.log`).
- `dafny audit` -> **0 findings** (`evidence/w2-audit.log`); no-bypass grep of
  assume/axiom/verify-false/{:axiom}/extern/{:verify -> 0 hits.
- Compiled: `dafny build --target:js tools/formal-verification/verification/opd01c9c1c5.harness.dfy`
  -> verifier 3 verified 0 errors; compiled JS sha
  919762cbbe23e9ac23d156f4e946d15fc398bf5a1b5dc589aa84faa971e23e2d; run
  RUN_EXIT=0 (`evidence/w3a-corrected-model-rows.log`).

### 2.4 GREEN (same trace, same comparator)
Re-derived the fixture from the corrected compiled model; reran the SAME
comparator -> `OPD01C9C1C5_W3A_MISMATCHES=[]`, 1 passed (`evidence/w3a-green-comparator.log`).
The corrected rows match the production observations exactly, including `eff=2`
at S6 and `Streaming` at every activation boundary.

## 3. What remains (D2 reopen condition)

- W3b: the remainder of the per-step roster beyond the decisive trace (F2 legal
  local vs raw older replay + explicit reactivation; F3 rejected/mismatched
  terminal; F4 real interrupted/error/completed/awaiting_followup branches; F5
  stateful A->B->C duplicates; F6 requested-only / applied / hold deposit /
  retain / discard / eligible release).
- W3c: semantic mutants M1-M6 (and subvariants) killed by target-invoked
  semantic VC or executable mismatch, plus field-level comparator corruption
  controls, with exact restore and restored GREEN.
- W4: registration of the corrected composed closure in the incumbent canonical
  route; scoped `opd01-canonical-adversarial-gate` invocation; affected CQ
  renewal; targeted lint; `git diff --check`; repository-hygiene and
  extension-typecheck on the committed subject; ledger settlement.

PRODUCTION_DELTA=NONE. ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED.
LIVE_QUALIFICATION=PENDING_OPERATOR.
