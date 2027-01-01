# C10 W2 (PROOF-AUDIT) — fresh per-file Dafny verify AND audit, assumption closure, proof mutants

Status: PARTIAL ACT EVIDENCE for item `c10-proof-audit`.
Classification: **PURE_ABSTRACT_SPECIFICATION** for the proof relation itself;
the mutation/adverse adjudication is a proof-level (not executable) result.
No LIVE claim. No JS runtime, registration or CTX prerequisite was needed.

## 1. Transitive include closure (derived from the frozen bytes)

```
opd02c1.compiled-oracle.harness.dfy:37  include "opd02.pause-authority.dfy"
opd02c4.transport.dfy:24                include "opd02.pause-authority.dfy"
opd02c6.transport.harness.dfy:49        include "opd02c4.transport.dfy"
```

Deduplicated closure = 4 files:
`opd02.pause-authority.dfy`, `opd02c1.compiled-oracle.harness.dfy`,
`opd02c4.transport.dfy`, `opd02c6.transport.harness.dfy`.
No model byte was edited by C10 (`EXISTING_FORMAL_MODEL_DELTA=NONE`).

## 2. Fresh per-file verify AND audit (pinned shell, Dafny 4.11.0 / Z3 4.16.0)

Every command ran under
`XDG_CACHE_HOME=/tmp/c10-xdg-cache nix develop --offline --no-write-lock-file
path:./tools/formal-verification --command dafny <verify|audit> <file>`.
Each target was verified **per file** (a harness build does not verify its
includes, so each closure member is verified on its own).

| File | `dafny verify` | `dafny audit` |
| --- | --- | --- |
| `opd02.pause-authority.dfy` | **47 verified, 0 errors** (exit 0) | **0 findings** |
| `opd02c1.compiled-oracle.harness.dfy` | **4 verified, 0 errors** (exit 0) | **0 findings** |
| `opd02c4.transport.dfy` | **17 verified, 0 errors** (exit 0) | **0 findings** |
| `opd02c6.transport.harness.dfy` | **1 verified, 0 errors** (exit 0) | **0 findings** |

`dafny audit` prints `Dafny program verifier did not attempt verification` on
its own line — that is the auditor's own note, not a verify-disabled shortcut:
the separate `dafny verify` runs above are the verification evidence.

Locally invoked CTX proof relations (C7/C8 CTX models), same fresh treatment:

| File | `dafny verify` | `dafny audit` |
| --- | --- | --- |
| `ctx01c1.context-accounting.dfy` | 114 verified, 0 errors | 0 findings |
| `ctx01c2.bounded-lifecycle.dfy` | 45 verified, 0 errors | 0 findings |
| `ctx01c7.identified-delivery.dfy` | 4 verified, 0 errors | 0 findings |
| `ctx01c7.residual-facts.dfy` | 3 verified, 0 errors | 0 findings |

The CTX **segment producer** phases are the external owner's obligation and are
consumed later (see the CTX lane); what is established here is that the local
relation models really verify and audit clean on the current frozen bytes.

## 3. Assumption closure (constructs, not comments)

`grep -cE "assume |axiom |verify false|extern |expect "` over the four closure
files → **0 occurrences in each file** (`opd02.pause-authority.dfy:0`,
`opd02c1.compiled-oracle.harness.dfy:0`, `opd02c4.transport.dfy:0`,
`opd02c6.transport.harness.dfy:0`). Because the count is zero the classification
question (comment mention vs actual construct) does not arise for this closure:
there is no `assume`, no `axiom`, no `{:verify false}`, no `extern`, no `expect`
anywhere in the invoked OPD proof relation. Standard-library findings: `dafny
audit` reports 0 findings, so there is no separate standard-library residual to
adjudicate.

## 4. Proof-level affected mutants — 12/12 killed, baseline clean

Executed fresh through the incumbent frozen runner
(`tools/formal-verification/verification/opd02.mutants.ts`), which applies each
single semantic edit to an isolated **outside-repo** scratch copy and re-verifies
the unmutated baseline in the same run:

```
XDG_CACHE_HOME=/tmp/c10-xdg-cache nix develop --offline \
  path:./tools/formal-verification --command \
  /Volumes/UserData/Users/chistyakov/.bun/bin/bun \
  tools/formal-verification/verification/opd02.mutants.ts \
  /tmp/c10-mutants-scratch /tmp/c10-mutants-summary.json
```

Observed summary:

```json
{
  "actId": "ACT-CLINEMM-OPD-02-TOTAL-TYPED-PAUSE-AUTHORITY-01",
  "model": "tools/formal-verification/verification/opd02.pause-authority.dfy",
  "modelSha256": "7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d",
  "baselineClean": true,
  "baselineOutputTail": "Dafny program verifier finished with 47 verified, 0 errors",
  "mutantsTotal": 12,
  "mutantsKilled": 12,
  "allKilled": true,
  "survivors": []
}
```

Each arm records its own changed copy, exit code, the **named intended failing
lemma** and a semantic (not syntax) rejection. Example (M1): exit 4,
`SyntaxError=false`, `semanticRejection=true`, failing lemma
`T1_OperatorCancel`, output `46 verified, 1 error` with the postcondition
failure at the mutated anchor. The frozen model bytes on disk were never
modified — the runner mutates only its scratch copies and the baseline is
re-verified clean in the same invocation (47 verified, 0 errors), which is the
exact-restore baseline for this phase.

## 5. Adverse proof modules — 21 distinct modules, each REJECTED

Fresh per-file `dafny verify` over the 21 adverse modules
`tools/formal-verification/verification/mutants/opd02_m01..m21.*.dfy`. Every one
of the 21 is rejected with **1 error** (e.g. m01 `0 verified, 1 error`; m06
`2 verified, 1 error`; m10 `1 verified, 1 error`; m21 `0 verified, 1 error`).
Honest adjudication: these are 21 **adverse model dispositions**, each an
independently executed rejection — they are NOT counted as 21 semantic kills of
the verified relation, and they are distinct from the 29 production-affected
tests of the executable lane. No arm failed by syntax error, tool failure or
timeout: every module parsed and reached the verifier, and failed on a proof
obligation.
