# ACT-CLINEMM-AAR-01-C1 — terminal report

Short ID: AAR-01-C1. Date: 2026-12-28. Epic: AAR — Autonomy Recovery.

## Identity

- ENTRY HEAD: `b2fddf4636b7860e5288da468ac1d770a9f2cfcf` (branch `main`, clean tracked tree)
- QUALIFYING_HEAD: `a1fa1764c99bbf06b1cd4dfdd6c871c7a2833126` / tree
  `32e635704160090943375597ebf2cf3298ec8228`
- FINAL_HEAD: the evidence-only commit carrying this directory (see `SHA256SUMS`)
- Custody: foreign untracked OPD entries preserved, not staged; no reset/clean/stash/
  rebase/checkout/push; CORPUS_DELTA=NONE (108 frozen corpus untouched); existing Dafny
  models frozen.

## Delivered repair

- Defect: for `ls apps/cli; ls apps/vscode` (unchanged cwd), the host lexical path-authority
  evidence contained literal `apps/cli;` (realpath fails) while the trusted structured parser
  projects leaf operands `apps/cli` and `apps/vscode`; the exact operand binding failed and the
  existing mode-ALL structured promotion could not admit the composition (reason
  `host_mode_all_opaque_authority_indeterminate`, token `[path-authority-unbound]`).
- Source seam: evidence producer/consumer handoff only.
  - `sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts` —
    `collectStructuredLiteralOperandInventory` (complete single-cwd literal inventory only;
    otherwise `complete:false`).
  - `sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts` —
    `buildStructuredLiteralOperandEvidence` (source-bound canonical join, same snapshot
    roots/cwd/temporary roots, same `safeRealpathSync`/`isCanonicalContained`, appends only
    missing identities, never removes/reorders).
  - `sdk/packages/core/src/runtime/command-policy/command-risk-internal.ts` — internal barrel
    only (no public `@cline/core` API change).
  - `apps/vscode/src/sdk/SdkController.ts` — applies the supplemental evidence only when
    `!authorityLost && mode === "all" && pathAuthorityEvidence !== undefined`; optional
    test-only dependency used solely for ablation B01.
- Policy consumer unchanged: deny/R5 floor, required consent, promotion gates, risk premises,
  Seatbelt obligation and no-fallback are untouched.

## Evidence

- RED/GREEN/ablation: `w1-causal/receipt.md` (witness suite 10/10, exit 0; ablated baseline
  `ask`/`path-authority-unbound`, repaired `allow`/`risk_v2_structured_promotion`; N01 quoted
  literal never stripped; negative controls unchanged).
- Panel: `w2-panel/manifest.json`, `w2-panel/counters.json` (SYNTHETIC_REAL via real
  SdkInteractionCoordinator + real callback; baseline R=1, requests=3, ASK=1, declines=1,
  dispatches=2; repaired R=0, requests=1, ASK=0, dispatches=1; identical objective facts;
  primary delta = +1; no regression in neutral/safety controls).
  WAIT_REDUCTION=NOT_MEASURED; LIVE=NOT_OBSERVED.
- Formal: `w3-formal/verify-audit.json` (dafny 4.11.0, 33 verified / 0 errors, audit 0 findings,
  oracle exit 0), `w3-formal/semantic-mutants.json` (11/11 KILLED), 
  `w3-formal/executable-correspondence.json` (PASS, 8/8 fields, 0 errors, 9/9 sensitivity
  controls rejected by intended cause; oracle-only keys typed ABSENT).
- Gates: `w4-gates/gates.json` — extension-typecheck verified
  (`executable-evidence:cmd_my7ljmlvx7zd5d13`), repository-hygiene verified
  (`executable-evidence:cmd_my7lmayqgzx0e4pv`); focused suites 58+166+13 tests exit 0;
  scoped lint exit 0 (one ACT-owned error fixed).
- Admission: `admission/admission.md`.

## Terminal axes

- SOURCE_QUALIFICATION=CLOSED
- EFFECTIVENESS=MEASURED_STRICT_REFORMULATION_REDUCTION (SYNTHETIC_REAL paired panel;
  primary delta strictly positive, no safety regression)
- LIVE=NOT_OBSERVED (routine ACT; scripted consumer + inert launch fixture; no installed
  artifact bound)
- WAIT_REDUCTION=NOT_MEASURED
- CORPUS_DELTA=NONE; existing formal delta NONE.
- No recovery switch; no dedicated testbed; ACE untouched.

## Decision

D1 — AAR01_C1_EXACT_OPERAND_AUTHORITY_AND_MEASURED_REFORMULATION_RECOVERY_CLOSED
within the declared source/formal/paired-panel scope. No live or operator-human latency claim.
Operator alone decides integration and exact-source dogfood artifact construction/installation.
No automatic successor.
