# ACT-CLINEMM-OPD-01-C9-C2-C15 — P+ RESIDUAL MUTANT AND PROOF-RECEIPT CLOSURE

`ACT_ID=ACT-CLINEMM-OPD-01-C9-C2-C15-P-PLUS-RESIDUAL-MUTANT-AND-PROOF-RECEIPT-CLOSURE-01`
`PRODUCTION_DELTA=NONE` · `FORMAL_MODEL_DELTA=NONE` · `EXISTING_FORMAL_MODEL_DELTA=NONE`
`OVERALL_P_C9C2_OPD_DISPOSITION=NOT_PROMOTED` · `P_MINUS=DEFERRED`
`CANONICAL_VTK_CQ=NOT_IN_SCOPE` · `ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED`
`LIVE_QUALIFICATION=PENDING_OPERATOR`

Strictly residual P+ qualification closure: complete the missing replacement M3
semantic mutant and the 24 missing formal process-exit observations, correct the
C14 acceptance predicate, close only the missing inherited controls and the
exact-subject binding. No P+ design was reopened; no model, production source,
gate policy, dependency or pin was changed.

## 1. Custody and frozen material

- Authorized checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
  (branch `main`, origin `git@github.com:s1onique/clinemm.git`).
- Entry subject: `HEAD 241c9ffc6f92e943d40ad278d026c4911b6658ee`,
  tree `7e26a60ea1c48aa3cfacb4319ac3a6135f93c93d`, worktree clean, no Git
  operation marker, 2 foreign stashes and all foreign worktrees left untouched.
- C14 is byte-conserved: `SEAL_MANIFEST.txt` verifies **118/118** entries and its
  own digest is `9d7f6c1b58fb475bd0feac8a54614129cd78cc5274ef6c3bcd23559146f2142e`
  (matches the review anchor). All eight further review anchors
  (`c14_admission.py`, `run-c14.py`, `w2-mutants.py`, `w2-formal-resume.py`,
  `seal-c14.py`, `w2-formal-report.json`, `w2-mutants-report.json`,
  `c14-admission-controls.json`) match the review SHA-256 byte-exactly.
- C11/C12/C9/C13 models, harnesses, comparators and witnesses are unchanged:
  the C12 model is still `f6f9f9d466b1ddf19511d03ae9b4a1dc60832ab52120f5bd52888bc1a4ccbcb6`;
  `git diff --name-only 979ac56b…HEAD -- tools/formal-verification/verification`
  reports **no** `opd01*`/`c12` path changed.
- Historical C14 subjects are recorded as historical: proof-report
  `979ac56b…`, baseline `d6e75a4b…`, replay/C9 `91f67c6c…`. Head movement to the
  C15 entry subject is an equivalent integration, not a new ancestry floor.
- C14's historical `SHA256SUMS` (7 entries, 3 stale) remains the superseded
  historical partial manifest and is preserved byte-exact, as are the C12/C13
  predecessor evidence sets. Nothing was rewritten or re-hashed.

## 2. Reproduced acceptance-predicate defects (the review's P1s)

Both were reproduced before any repair:

1. `evidence/w2-mutants/w2-mutants-report.json` carries exactly six kills
   `[M1, M5, M2, M4, M6, M7]`; replacement M3R was never executed, and
   `evidence/seal-c14.py` line 74 accepted `mutants6Kills == 6`. A six-class
   report was therefore SEALED against a mandatory seven-class roster.
2. `evidence/w2-formal/w2-formal-report.json` reports 17/17 verify and 17/17
   audit success **result lines**, but 12 of each carry `exit=None`
   (`reused from pre-abort job cmd_my6c23ckqqhzxqfn`). Only 5+5 carry an
   observed exit 0. The C14 gate `verifyTotal == 17 and verifyOk == 17`
   accepted a result line as a process-exit observation.

## 3. W1 — replacement M3R (executed fresh)

The C12 additive successor (`opd01c9c2c12.p-plus-executor-admission-successor.dfy`,
`f6f9f9d4…`) is byte-identical to its frozen identity and the M3R anchor
`if o.decisionApproved && o.c9.executor == 0 then` occurs exactly once (line 57).
Closure staged byte-exact outside the repo (15 members,
`CLOSURE_SET_SHA256=e4ae0ab8ff158ba718658ab6f7284351cfb6e6ac9aa4fe2fb7de0406dc951978`).

- Positive control (unmutated): verify exit 0 — `4 verified, 0 errors` (model)
  and `2 verified, 0 errors` (harness).
- Mutation (scratch copy only, one substitution): `if o.decisionApproved then`.
  base `f6f9f9d4…` → mut `07b16079b7a6a11111b81e38c93058cd171339de56a6d089b49a7f6ff544e5a8`.
- `dafny verify` on the MUTATED model: **exit 4**,
  `Dafny program verifier finished with 3 verified, 1 error`,
  `opd01c9c2c12…dfy(129,2): Error: a postcondition could not be proved on this
  return path`, bound to lemma `C12_L2_AdditiveAdmissionStillAdmitsExactlyOnce`
  (declaration line 116; related postcondition line 119). Proof kill, not a
  timeout/parse/type/tool failure.
- Build attempt exit 4 recorded honestly: a proof-killed model does not compile;
  the verifier was NOT disabled to manufacture a compiled RED.
- Repository closure restored identical (15 members, 0 dirty lines).
- C11's saturating M3 remains `EQUIVALENT_REPLACED` and is not a scoreable class.

### Exact seven-class adjudication (`evidence/validate-m7.py`)

Conserved six (C14 sealed report, bytes unchanged, NOT re-executed, material
identity proven: every `baseSha256 == 6f1a2886…` = the current C11 model,
closure count 17) + fresh M3R = exact set `{M1, M2, M3R, M4, M5, M6, M7}`.
M8 (compiled semantic comparator rejection) is conserved as a SEPARATE control.

Fail-closed controls (`evidence/selftest-m7.py`, all 7 PASS):

| control | result |
| --- | --- |
| N1 actual C14 six-entry report | REFUSED (`mutant_count=6!=7`, `missing_classes=['M3R']`) despite its old SEALED result |
| N2 duplicate-ID / wrong-class | REFUSED (`duplicate_class_ids=['M1']`) |
| N2b retired equivalent `M3` substitution | REFUSED (`unexpected_classes=['M3']`) |
| N3 false positive, `verifyExit=0` | REFUSED |
| N3b nonzero exit with a 0-error summary | REFUSED |
| N4 M8 control dropped | REFUSED |
| P1 merged six + fresh M3R | ADMITTED |

## 4. W2 — the 24 missing process-exit observations

All 12 verify + 12 audit pairs that C14 had left without an exit were executed
FRESH under the pinned environment (Dafny 4.11.0 / Z3 4.16.0 / node v22.22.3),
in bounded 3-file batches, each command writing its receipt on termination
(`evidence/w2-formal/{verify,audit}.<module>.json`). Every command exited 0 with
a `0 errors` verifier summary or a `0 findings` auditor summary. Combined report
`evidence/w2-formal/w2-formal-report.json`: 17 verify + 17 audit
(24 `FRESH_C15` + 5 `CONSERVED_C14_EXACT_SOURCE`), `verifyOk=17 auditOk=17`.

The five conserved C14 pairs (accepted-owner-lifecycle, terminal-admission-
atomicity, terminal-application-authority, C11 harness, C9 harness) were
conserved only after proving: the C14 log exists, its SHA-256 equals the
recorded digest, the log carries a zero-error/zero-finding result line, the C14
row carries an observed integer exit 0, and no `opd01*` module changed since the
C14 subject.

`evidence/validate-w2.py` requires the EXACT 17-unique-module roster per
subcommand with an observed integer exit, `completed` true, and a zero
error/finding summary — never a count. Controls (`evidence/selftest-w2.py`, all
6 PASS):

| control | result |
| --- | --- |
| N1 actual C14 summary (17/17 rows, 24 no-exit) | REFUSED (92 reasons) |
| N2 nonzero exit with a 0-error summary | REFUSED |
| N3 duplicate module, count-only | REFUSED |
| N4 unexpected module | REFUSED |
| N5 uncompleted invocation | REFUSED |
| P1 C15 17+17 report | ADMITTED |

## 5. W3 — omitted admission controls and fresh executive correspondence

Fresh qualifying runs through the FROZEN C14 runner (`run-c14.py qualify`) on
the committed source `ac4b973bf872c9ed7b1ad6d8731331ab4299b7f4`
(tree `381eb0e7d45d17c430a7f4a441e0437ce8935e0c`), each in its own fresh
scratch/process, each dispatching the real comparator exactly ONCE:

| run | invocation | result |
| --- | --- | --- |
| positive-baseline | `c14-positive-baseline-051b326ecb5f474f81b8cd9f45382606` | `COMPARATOR_EXIT=0 dispatches=1 recheckAfter=[] DISPOSITION=QUALIFIED` |
| positive-replay | `c14-positive-replay-b4f4ee3980ff4399a7f1a956570a90d5` | idem |

Both verdicts are `status GREEN`, 9 rows, **216/216 fields**, 0 mismatches
(`verdict.log` sha `6b0e5798…`); the actual compiled `@cline/core` module was
observed loading in-process (`coreLoadsInVitestProcess=2`), closure count 17;
expected bytes conserved `e6f8dc71e852894d35618983cf05d57b5b6b7ae804961a0d7bad542b049116dc`
for BOTH `expected.raw` and `expected.c11.raw` in both runs. Fresh artifacts:
`evidence/fresh-baseline/`, `evidence/fresh-replay/`.

Omitted inherited controls closed through the real authority/dispatcher path
(`evidence/controls-c15-residual.py`, `evidence/controls/c15-residual-controls.json`):

| control | result |
| --- | --- |
| A00-c15-positive-live-baseline | PASS (fresh baseline admitted) |
| A02c-duplicate-identity-key-serialized-context | PASS — strict seam refuses; frozen offline `qualifying=False`; deserialized object refused (`NO LIVE TRUSTED INVOCATION`) |
| A02c-b-duplicate-key-same-value | PASS — duplicate with an identical value still refused |
| A11b-path-escape-outside-admitted-root | PASS — realpath escapes, valid-shaped metadata, named refusal |
| A11b-symlink-executable-to-outside-file | PASS — symlink refusal, target outside root |

`C15_RESIDUAL_CONTROLS=5/5 comparator_dispatches=0`.

A02c reproduced a bounded gap: the frozen C14 offline path loads provenance with
`json.load`, silently collapsing a duplicate `invocationId`
(`STRICT_PARSER=DUPLICATE_JSON_KEYS=['invocationId']`, never named by the C14
classification). The smallest versioned qualification fix at the correct
boundary is `evidence/c15_admission.py`: strict duplicate-key rejection where the
serialized provenance is consumed. It qualifies nothing, dispatches nothing, and
leaves `c14_admission.py` unchanged.

## 6. Conserved inherited qualification (exact-input equivalence)

C9 134/134, C8 2/2, C4 1/1, K01–K14, M8 compiled rejection and the C14 R1/R2
refusals are conserved at their recorded C14 subjects: no `opd01*` model,
comparator or test path changed between the C14 subject and this ACT's source,
and the C14 118-file seal verifies byte-exact. They are explicitly recorded as
`CONSERVED_EXACT_SOURCE_EVIDENCE`, not re-branded as fresh C15 receipts.

## 7. Seal

`evidence/seal-c15.py` validates load-bearing gate CONTENT: exact receipt ↔
context ↔ raw ↔ verdict pairing for both fresh runs, the seven-class roster,
the exact 17+17 exit roster, the 5/5 residual controls with zero dispatch, the
byte-exact 118/118 C14 manifest, the negatives (C14 six-entry report, C14 formal
summary, tampered GREEN pair — all refused), and `REPORT.md` presence. Only then
does it write the single authoritative `SHA256SUMS` with exact coverage
(excluding the manifest itself).

`evidence/seal-report.json` records the gate verdicts and the disposition.

## 8. Disposition

`D1_C9C2_C15_P_PLUS_RESIDUAL_SOURCE_QUALIFICATION_CLOSED` — P+ **source**
qualification only. M3R genuinely killed, exact seven meaningful classes
accounted, M8 conserved, all 17 verify and 17 audit with authoritative exits and
results, the omitted admission controls closed, fresh positive/replay strict
GREEN through the actual frozen C14 invocation, conservation proven, fail-closed
exact seal and both host gates verified (terminal digest).
`OVERALL_P_C9C2_OPD_DISPOSITION=NOT_PROMOTED`; P− and any live qualification
remain operator-owned and out of scope.
