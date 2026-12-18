# ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01 — Operator-authorized dogfood activation

Single bounded change: the incumbent `code-intelligence` feature default in the
centralized dogfood feature registry becomes dogfood-default ON while stable stays
OFF, using the EXISTING honest `DOGFOOD_DEFAULT_ON_QUALIFIED` classification. No
new classification member, no new flag, no weakening of the qualification check,
no semantic tool logic, session/adapter authority, hover policy, approval default,
packaging, operator profile or ALS-05 change.

## 1. Admission and C3 reconciliation

| Field | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Branch | `main` |
| Tracked status at entry | clean |
| Active Git operation | none |
| Protected stashes | `stash@{0}: On main: SEP01-baseline-vscode` (conserved) |
| ENTRY_HEAD | `4957fffb8292d047428da93ca686973c75e8404e` |
| ENTRY_TREE | `ea46ed11d45da86ee641fff1af31354064496181` |
| SUBJECT_HEAD | `524c264cdb32aac03e511e8ae84d5818c019e3a0` |
| SUBJECT_TREE | `1f3c348b554a84aebd57c5a56259a825a476b0f8` |

**C3 reconciliation.** The reported C3 subject
`4115644f522729241195afb960df380911e38cbd` and final
`c2a973e373e30ba0b4eb108fb3e9a58f3c8aa511` are NOT in this repository's object
database (`git cat-file -t` fails). The content-equivalent rebased lineage IS
present at ENTRY_HEAD: commit `28e5e7e68` (C3 W2) carries exactly the 9-file
`+1214 / -96` scoped delta recorded in the C3 evidence `raw/protected-delta.txt`,
`296b266eb` is the evidence bundle, `7e5712519` the ledger settlement and
`4957fffb8` the final gate-receipt refresh (= ENTRY_HEAD).
`git diff 28e5e7e68 HEAD -- apps/vscode/src` is EMPTY, so the C3 production
source is byte-identical at ENTRY_HEAD. The C3 evidence manifest verifies:
`shasum -a 256 -c SHA-256SUMS` → 13/13 OK.

**Reduced scope confirmed in source.** `code-intelligence-tool.ts` returns
`{ status: "unavailable", operation: "hover", reason: "hover_not_authorized" }`
before any authority/document/provider work (zero dispatch, no payload). The
retained operations are `definition` and `references`. S08 (actual built-in TS/JS
provider) is NOT_EXECUTED (`../ACT-CLINEMM-ALS-04-C3/provider-not-executed.md`).
Parent ALS-04 remains D2.

## 2. W1 — the single bounded change

`apps/vscode/src/sdk/dogfood-feature-profile.ts`, `code-intelligence` entry:

| Field | Before | After |
| --- | --- | --- |
| `classification` | `EXPLICIT_OPT_IN` | `DOGFOOD_DEFAULT_ON_QUALIFIED` |
| `stableDefault` | `false` | `false` (unchanged) |
| `dogfoodDefault` | `false` | `true` |
| `behaviour` | `CHANGES` | unchanged |
| `authorityImpact` | `SECURITY_OR_AUTHORITY` | unchanged |
| `overrideEnvVar` | `CLINEMM_CODE_INTELLIGENCE` | unchanged |
| `dogfoodOnly` | `false` | unchanged |

`DOGFOOD_DEFAULT_ON_QUALIFIED` is the EXISTING honest operator-authorized
dogfood-default classification (already used by VEDD-01, LQRA-01-C1 A1, DECA-01,
DEV-02B-02). No new classification member was introduced; the existing
conservation check was NOT weakened. The comment and `justification` were
rewritten truthfully: C3 source RED/GREEN qualified the reduced operation set;
the operator explicitly authorizes dogfood activation to acquire S08; stable
stays disabled; S08 remains NOT_EXECUTED.

Also updated (comment only, NO semantic change): the registration-seam comment in
`apps/vscode/src/sdk/vscode-runtime-builder.ts` (it still described the feature as
`EXPLICIT_OPT_IN` with both profiles OFF). The registration condition
(`resolveCodeIntelligenceEnabled()`) is unchanged.

The activation resolver `dogfood-feature-activation.ts` was NOT modified: it
already resolves `codeIntelligence` through
`isDogfoodFeatureEnabled(CODE_INTELLIGENCE_FEATURE_ID, env, profile)`, and the
registry's frozen precedence (explicit operator override beats the profile default
in either direction, malformed override falls through to the profile default with
the reason reported, unknown profile fails closed to stable) is conserved verbatim.

## 3. W2 — executable conservation gates

### Activation matrix (real registry → activation resolver → registered tool)

| Profile | Override `CLINEMM_CODE_INTELLIGENCE` | Effective | Registered tool |
| --- | --- | --- | --- |
| stable (`public`) | absent | OFF | omitted; incumbent tool set conserved exactly |
| dogfood | absent | **ON** | `code_intelligence` is the ONLY added tool |
| dogfood | `0` | OFF | omitted |
| stable | `1` | ON (existing explicit opt-in, NOT default) | registered |
| dogfood | `1` | ON | registered |
| unknown profile (`not-a-profile`) | absent | OFF (fail-closed to stable) | omitted |
| dogfood | malformed (`yes-please`) | ON via PROFILE_DEFAULT, `malformedOverrideReason` reported | — |
| stable | malformed (`yes-please`) | OFF via stable default | — |

### Authority conservation on default dogfood activation (zero feature override)

- `hover` → `{status:"unavailable", reason:"hover_not_authorized"}`, no payload,
  zero provider dispatch.
- definition with NO read policy → `{status:"unavailable",
  reason:"read_authority_unavailable"}`, zero dispatch (activation alone authorizes
  no data access).
- Missing task-authorized workspace root → `unavailable`.
- Prior C3 deny/alias/temporal witnesses and the boundary C1/C2/C3 suites are
  preserved and GREEN (64/64 across the six semantic suites).

## 4. W3 — quotation of the executed gates

| Gate | Result | Exit |
| --- | --- | --- |
| Six semantic suites | 6 files / 64 tests passed | 0 |
| Feature-default conservation suites | 8 files / 43 tests passed | 0 |
| Extension typecheck (`tsc --noEmit`) | no output | 0 |
| Repository hygiene | PASS, 19459 tracked paths | 0 |
| Dogfood feature conservation | OK, 9 switches | 0 |
| `leamas ledger validate` | PASSED | 0 |
| `ledger-render-board.sh --check` | board matches ledger | 0 |

Named case counts: tool 21, registration 9, c1 17, c2 7, c3 7, c3-lifecycle 3
(64); conservation: dogfood-feature-profile 9, daf01 9, vedd01 9, aer02 5,
structured-command-join w3 6 / q06q07 2 / q13 2 / q15 1 (43).

**Pre-existing unrelated failures** (reproduced on the unmodified baseline by
restoring the four edited files with `git checkout --` and re-running):
`deca01` 1 failed / 18 passed and `structured-command-join01.bwa02c4.q09` 4 failed
(4). Neither is in the selected gate set and neither involves `code-intelligence`
code. See `gate-receipts.md` §9.

## 5. Evidence classification and limits

- REAL_PRODUCTION_SEAM: real registry, real activation resolver, real
  `createVscodeExtraTools` builder, real tool handler, real incumbent read policy.
- SYNTHETIC_REAL: doubled editor transport and provider payloads.
- NOT_EXECUTED: S08 actual built-in TS/JS provider; no isolated Extension
  Development Host was launched; no actual editor session is claimed on the basis
  of transport doubles.
- VSIX build/installation: NOT_AUTHORIZED and not performed.
- No push.

## 6. Disposition

**D1 — DOGFOOD_DEFAULT_ACTIVATION_SOURCE_QUALIFIED.** Matrix, registration,
authority conservation and all required gates green. Parent ALS-04 remains **D2**
with S08 pending and hover deferred (C3 decision preserved). ALS-05 unchanged.
Rollback without code changes: launch with `CLINEMM_CODE_INTELLIGENCE=0` (restart
the affected editor host).
