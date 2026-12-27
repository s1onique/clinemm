# ACT-CLINEMM-ESPC-03-C1-C14-C2-EXACT-OCCURRENCE-AND-POST-INTEGRATION-CQ-RENEWAL-01

Bounded residual qualification and exact-current renewal.
Canonical subject: `espc02.epistemic-progress-authority`.
Disposition: **D1 — ESPC03_C1_C14_C2_EXACT_OCCURRENCE_CLOSED_AND_POST_INTEGRATION_CQ_CURRENT**.

## 1. Identity anchors

| Role | Commit | Tree |
| --- | --- | --- |
| ENTRY (independently reviewed integrated HEAD) | `9ca92ecc97b23234a3fa4c924b73f61ce7d09fd1` | `c781e48b0adc05320867385a1c07765dc5f552e8` |
| C14 qualified subject (historical) | `2f8630b0ae9c13f5810eaee50cbb971b7cf591a6` | `4a483559c7cea61b40c5fdda7439e236b21324a4` |
| QUALIFYING (this ACT, clean committed copy) | `9e952a0348c6e4406d92cbbf06fc8cca09e66828` | `b89ad490763300a9f5f8c8ac785d2c97f9ceaebd` |
| FINAL | the commit that introduces this evidence directory | derived after this commit |

Qualification-only commits: `5cdb2ee4aa98a5fc907402a0c9877116286e9448`
(owner/root rebinding, C14 historical read context, R22-X witness, justified
test updates) and `9e952a0348c6e4406d92cbbf06fc8cca09e66828` (W3b-12 resolver
admission/refusal controls and measured two-row drift expectation).

## 2. W1 — R22-X exact-occurrence correspondence

Extended the existing suite
`apps/vscode/src/sdk/__tests__/execution-stagnation-reconnaissance-cause-conservation.espc03c1c2.test.ts`
(no new testbed). Executed at the qualifying subject: **10 passed / 10**
(7 incumbent R22a/R22b tests + 3 new R22-X tests). Evidence:
`w1/R22X-WITNESS.md`, `w1/focused-suite.log`.

Honest limitation, recorded and not papered over: the recon abort-request payload
omits `stagnationTerminalEvaluationSeq`, so `AppliedTerminalOutcomeEvidence.detail`
carries only `stopReasonCode`. The measured streak/counters are preserved in the
retained abort-request record and are asserted there against independently
declared expectations. No production instrumentation was added.

The R22-X witness is **SUPPLEMENTARY**, not a canonical campaign phase; it is
bound to the qualifying commit by source, command and output.

## 3. W2 — selective admission, historical custody, conservation

- Read-only preflight before editing: subject `espc02.epistemic-progress-authority`
  STALE / action RUN_CANDIDATE / supported true / readiness REGISTERED.
- Fresh execution owner and destination rebound to this ACT; the C14 root is
  conserved as **read-only** historical custody, never a write destination.
- Narrow `resolveAcceptedReadContext` in the ESPC02 composed family admits exactly
  the measured authoritative C14 tuple (acceptance
  `ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24`, C14 owner/root,
  commit `2f8630b0…`, tree `4a483559…`) and refuses anything else without fallback.
- Measured behaviour: the C14 accepted row is CURRENT at its own historical final
  commit `c18433a486c63ff53d06033701f1a86634f9d3dc` under that read context, and
  STALE at the qualifying subject with exactly
  `INPUT_CHANGED:apps/vscode/src/sdk/vscode-run-commands-tool.ts,tools/formal-verification/verification/espc02.composed.campaign.ts`.
- Registered closure denominator: **564** (unchanged, no inflation). Changed
  registered rows: exactly two, both attributable (AA-05 integration already at
  ENTRY; this ACT's authorized qualification delta).
- Frozen model SHA-256 verified identical to the ACT:
  `espc02.epistemic-progress-authority.dfy` `bbaaa871…c65`,
  `espc02c1.bounded-observation-history.dfy` `27bfada1…6ee`,
  `espc02c1.terminal-absorption.dfy` `40795144…a7c79`.
- Historical seals re-verified byte-exact: C14 87/87 and C14-C1 10/10, zero
  mismatch, zero missing.
- PRODUCTION_DELTA=NONE; FORMAL_MODEL_DELTA=NONE.

## 4. W3 — fresh canonical qualification (executed once on the qualifying subject)

Toolchain (measured in the pinned shell
`nix develop --offline --no-write-lock-file path:./tools/formal-verification`
with invocation-local cache `XDG_CACHE_HOME=/tmp/c2-nix-cache`):
Dafny **4.11.0** (`/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny`),
Z3 **4.16.0 - 64 bit**, Node **v22.22.3**, npm 10.9.8, host Bun **1.4.4**.
Route preflight: `environment.ok=true`,
`selectedEnvironment=pinned-nix-flake:tools/formal-verification/flake.lock`.

Executed route (incumbent selective requalification, exit 0):
```
bun tools/formal-verification/status/selective-requalify.ts --execute \
  --select espc02.epistemic-progress-authority --limit 1 \
  --receipt-dir .factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-C2-EXACT-OCCURRENCE-AND-POST-INTEGRATION-CQ-RENEWAL-01
```
evaluatedCommit `9e952a0348c6e4406d92cbbf06fc8cca09e66828` /
evaluatedTree `b89ad490763300a9f5f8c8ac785d2c97f9ceaebd`.

One earlier invocation of the same command was **BLOCKED at preflight with
`invocations: 0` and zero artifacts** because the invocation's restricted PATH
omitted `nix`; nothing was executed or written. The result below is the single
real execution.

Nine phases plus the derived final, all `status=PASS`, `failureReasons=[]`:

| Phase | Observed |
| --- | --- |
| PARENT_MODEL | Dafny verify **113 verified, 0 errors**; audit **0 findings** |
| F02_MODEL | **58 verified, 0 errors**; audit **0 findings** |
| F08_MODEL | **47 verified, 0 errors**; audit **0 findings** |
| PARENT_CORRESPONDENCE | **17/17 MATCH** (Q01–Q13, QF01–QF03, QC01), mismatched 0 |
| F02_CORRESPONDENCE | **H1–H5, 5/5 MATCH** |
| SHARED_WITNESSES | **16** shared tests (6+10) and the VS Code **77-title** R23 population (22+55, 12 R23-tagged), two ordered commands, exit 0 |
| F08_CORRESPONDENCE | **T1–T4, 4/4 MATCH** |
| PARENT_ADVERSE | **11/11** registered semantic mutants rejected by the intended named lemma |
| CHILD_ADVERSE | **3/3** semantic mutants rejected by the intended named lemma |
| FINAL_COMPOSED_QUALIFICATION | **PASS**, verdict **COMPOSED_PASS**, reasons `[]`, preflightFailures `[]` |

Mutant detail preserved per mutant (ids, `dafnyExit`, semantic summary, intended
lemma, original/mutated SHA-256): M1 `F01_AuthoritySafety`, M2
`F01_NoCreditWithoutEvidence`, M3 `F04_SingleStepBounds`, M4
`F08_TerminationRequiresThresholdAndExhaustion`, M5 `F02_ObservationConservation`,
M6, MF01, MF02, MG01, MG02, MG03; `F02-M1-omit-eviction`,
`F08-M-T1-bypass-continuation-guards`, `F08-M-T2-dispatch-after-applied-terminal`.
Total frozen proof population **218**. Evidence label `SYNTHETIC_REAL`,
`productionRuntimeDelta: NONE`, `acceptedCurrentClaimed: false`.

## 5. Acceptance and supersession

| | prior (C14) | this ACT |
| --- | --- | --- |
| acceptanceId | `ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24` | `ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-1e6a84270d99` |
| receipt SHA-256 | `d3c43d42d5d1f71ee46a9b253a8c46fc3d9b6247b854ac6338733f4379511443` | `8779831e6cf8707940f2f63f142b88d60fe3d348cab7aa2e5d11043c5ddf2c3a` |
| input fingerprint | `b191bad5dc42d131517f63548bdd93f491f0baa82e16561ff5b5c9909d5e1582` | `bfbe93c2579bae6d883f1ad02aaa113a6cb4a00431467d8af0561d386a69c0b0` |
| subject commit/tree | `2f8630b0…` / `4a483559…` | `9e952a03…` / `b89ad490…` |
| supersedes | `ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-54911181481b` | `ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24` |

`accepted-receipts.index.json` was replaced for this one row only (validated
supersession); every other row is semantically conserved. The C14 receipt and
both historical evidence roots were never written.

## 6. Preserved distinct classifications

LIVE_CAUSAL_ATTRIBUTION=CAPTURE_INSUFFICIENT · VSIX_BUILD=NOT_EXECUTED ·
INSTALL=NOT_EXECUTED · LIVE_DOGFOOD=OPERATOR_PENDING. No GUI launch, packaging,
installation, push or live incident-resolution claim. D1 closes the bounded source
qualification backlog, not live qualification.

