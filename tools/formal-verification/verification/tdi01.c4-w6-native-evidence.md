# ACT-CLINEMM-TDI-01-C4 — W6 native qualification: closure, genuine audit/mutant binding, acceptance, strict CURRENT

Subject: `tdi-c4-native` (W6). Status: **COMPLETE — native acceptance + strict
CURRENT on the final committed subject**. This record is a SOURCE/LOCAL
qualification record; it makes no INSTALLED/LIVE claim.

## 1. Q1 — completed load-bearing input closure (33 newly bound inputs)

Before this ACT the TDI composed roster bound 22 whole-file inputs. It did NOT
bind the composition chain that actually carries the configured execution
environment. The roster now binds **44** inputs; the 22 C3 inputs are unchanged
and **22** new ones are added:

- production composition origin/consumer (Q1-named): `apps/vscode/src/sdk/SdkController.ts`,
  `apps/vscode/src/sdk/sdk-session-lifecycle.ts`, `apps/vscode/src/sdk/command-job-manager.ts`,
  `apps/vscode/src/sdk/vscode-runtime-builder.ts`, `apps/vscode/src/sdk/vscode-run-commands-tool.ts`
- receiving capability/sandbox/environment: `apps/vscode/src/sdk/sandbox-policy.ts`,
  `sdk/packages/core/src/runtime/sandbox/environment.ts`,
  `sdk/packages/core/src/runtime/sandbox/types.ts`,
  `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts`
- selected witness/control/qualification inputs: `tdi01.deterministic-toolchain-injection.witness.test.ts`,
  the C1/C2/C3/C4 witness files, `tools/formal-verification/verification/tdi01c4.mutants.ts`,
  `tools/formal-verification/verification/tdi01.c4-mutant-register.md`,
  `tools/formal-verification/status/selective-requalify.ts`,
  `tools/formal-verification/status/freshness-status.ts`, `package.json`

Closure is DERIVED from the actual receiving seam (`trusted-toolchain-configuration.ts`
→ `SdkController` → `sdk-session-lifecycle` → `vscode-session-host` → one resolver
shared by `command-job-manager` and the configured verification environment) and
from the qualification chain actually used by the native route. No broad disk
scan; no unrelated cohort additions. Receipt-output files (the receipt itself and
`accepted-receipts.index.json`) are deliberately NOT bound inputs — no
self-reference.

Strict status on the final committed subject reports
`sourceFreshness.status = MATCHED`, `completeness = COMPLETE_WHOLE_FILE`, with all
44 bound inputs matched.

## 2. Q1 — machine negative controls at the receiving admission seam

`tools/formal-verification/status/tdi01c3.composed.receipt.test.ts` (19 controls,
`bun test`, 19 pass / 0 fail) drives the ACTUAL parser `parseTdi01C3ComposedReceipt`:

- synthetic positive fixture accepted;
- refused: malformed JSON; wrong subject; duplicated/wrong phase roster;
  non-clean phase exit; missing required input digest; **stale input hash**;
  omitted audit block; **lexical `audit: clean` marker in place of the genuine
  audit invocation**; failed audit exit; non-zero audit findings; omitted mutant
  block; failed mutant exit; surviving mutant / unrestored subject; incomplete
  kill roster.
- Q1 bound-input controls against the **REAL committed accepted receipt**: the
  receipt parses and is accepted against the evaluated snapshot, and the parser
  REFUSES when a **newly-bound** critical input digest is changed
  (`SdkController.ts` → `TDI01C3_RECEIPT_INPUT_DIGEST_MISMATCH`) or removed
  (`sdk-session-lifecycle.ts` → `TDI01C3_RECEIPT_INPUT_DIGEST_INVALID`). A
  changed or removed newly-bound critical input therefore invalidates receipt
  eligibility at the receiving seam.

## 3. Q2 — genuine audit + paired mutant evidence in the native receipt

The composed phase roster is now
`["MODEL_VERIFY", "MODEL_AUDIT", "CORRESPONDENCE", "MUTANTS"]` (+ derived
`FINAL_COMPOSED_QUALIFICATION`). The C3 receipt had only MODEL_VERIFY and
CORRESPONDENCE, and its `model.audit.log` was a lexical regex scan — that is now
demoted to `model.lexical-guard.log` (supplemental guard only).

- **MODEL_AUDIT** executes the genuine pinned `dafny audit` subcommand on the
  whole proof closure (`tdi01.toolchain-dependency-injection.dfy` and
  `tdi01.correspondence-harness.dfy`), records exit + parsed finding count per
  subject, and fails the phase on any non-zero exit or finding count.
- **MUTANTS** executes the actual paired campaign
  (`tools/formal-verification/verification/tdi01c4.mutants.ts`, 11 inherited C3
  pairs + C4-M01..M04) on scratch copies, and fails the phase unless
  `allKilled=true`, `hashesRestored=true`, `baselineGreen=true` and both kill
  rosters are complete.
- The receipt carries `recordedAudit` (subcommand + per-subject command/exit/
  findings) and `recordedMutants` (exit/allKilled/hashesRestored/baselineGreen/
  modelKills/productionKills). The strict parser REFUSES a missing block, a
  lexical marker in place of the invocation, a failed audit, a surviving mutant
  or an incomplete kill roster (controls above).

## 4. Native route execution (authorised pinned environment)

The scope-local TDI first-candidate admission was added to
`selective-requalify.ts` using the MEASURED diagnostics
(`TDI01_C3_BINDING_ACCEPTANCE_NOT_INDEXED`, `RECEIPT_MISSING`,
`LEGACY_UNRECORDED_REQUIRED_INPUTS`, `TOOLCHAIN_IDENTITY_INCOMPLETE`); without it
the selection refused with `SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD` (observed).
A second observed blocker was `PINNED_ENVIRONMENT_NOT_RESOLVED` when the run was
launched detached (containment lost) — resolved by running in the normal
containment; the preflight then reported `ok: true`.

Executed ONCE, on the committed subject (clean tracked status):
`XDG_CACHE_HOME=/tmp/nixcache-c4 bun tools/formal-verification/status/selective-requalify.ts --execute --select tdi01c3.trusted-toolchain-dependency-injection --receipt-dir .factory/evidence/ACT-CLINEMM-TDI-01-C3-PRODUCTION-COMPOSITION-AND-NATIVE-QUALIFICATION-CLOSURE-01`
→ stage `CANDIDATE_PREPARED`, `executed: true`, `invocations: 1`, `acceptance:
ACCEPTED`, `published: true`, `acceptanceStage: INDEX_PUBLISHED`,
`postRunConservation.ok: true`.

Fresh invocation root (commit-derived, not the historical C3 invocation):
`.factory/evidence/ACT-CLINEMM-TDI-01-C3-PRODUCTION-COMPOSITION-AND-NATIVE-QUALIFICATION-CLOSURE-01/invocation-e52b5abfb319`
(executed subject commit `e52b5abfb319c97eefb223f8c7f5dc811f85d01e`, tree
`36e350090871d20170d9795b88c4c6b1da2ca183`; the historical C3 receipt
`invocation-872d7d971869` is untouched and was NOT promoted).

Observed phase results (from the actual receipt):

| phase | exit | detail |
| --- | --- | --- |
| MODEL_VERIFY | 0 | `126 verified, 0 errors` |
| MODEL_AUDIT | 0 | `model:exit=0,findings=0 harness:exit=0,findings=0` |
| CORRESPONDENCE | 0 | `oracleExit=0 oracleRows=78 producerExit=0 observedRows=52 comparatorExit=0 pass=true` |
| MUTANTS | 0 | `exit=0 modelKills=15/15 productionKills=15/15 allKilled=true hashesRestored=true` |

Toolchain recorded by the campaign: dafny `4.11.0`, solver `z3` `4.16.0`, node
`22.22.3`, `nixpkgs_rev 8c91a71d13451abc40eb9dae8910f972f979852f`, flake lock
sha256 `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`.

## 5. Acceptance and strict CURRENT

Native acceptance published by the incumbent machinery (never hand-authored):

- acceptanceId `ACC-CQ03-TDI01C3-TRUSTED-TOOLCHAIN-DEPENDENCY-INJECTION-cd78aaa9ef73`
- receiptPath `.../invocation-e52b5abfb319/campaign-receipt.json`
- receiptSha256 `96a33a84545d84146d154cb37b505b3444a0eb3b518102d02c52a5574a2afbec`
- inputFingerprint `3557869609a8d0cac2852e0bd54aac03a2eccefdab38aa88a7a0eca055436ccd`
- requiredScopes `MODEL_VERIFY, MODEL_AUDIT, CORRESPONDENCE, MUTANTS, FINAL_COMPOSED_QUALIFICATION`
- acceptedByAct `ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION`
- qualifiedSubjectCommit `e52b5abfb319c97eefb223f8c7f5dc811f85d01e`,
  qualifiedSubjectTree `36e350090871d20170d9795b88c4c6b1da2ca183`

Strict status on the final committed subject (`56d216f55e8111f8e062a20b9c21f0c9eff42365`):

```
bun tools/formal-verification/status/freshness-status.ts --strict \
  --require tdi01c3.trusted-toolchain-dependency-injection
EXIT=0
applicability CURRENT  (scope TDI01C3_TRUSTED_TOOLCHAIN_DEPENDENCY_INJECTION_COMPOSED_QUALIFICATION)
reasons []
sourceFreshness MATCHED / COMPLETE_WHOLE_FILE
```

## 6. What is NOT claimed

- No INSTALLED / LIVE claim; no OS-managed launch (that discriminator belongs to
  W7 `tdi-c4-seal`).
- The C3 historical receipt `invocation-872d7d971869` remains historical; it was
  never promoted or re-accepted.
- The accepted receipt binds the evaluated committed snapshot; a changed bound
  input invalidates it at the receiving seam (controls in §2).
