# ACT-CLINEMM-ALM-05-C5 — TERMINAL REPORT

Date: 2027-01-01
Short ID: ALM-05-C5
Authorized checkout (only): `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`

## Disposition

**D2 — ALM05_C5_COMMAND_PRESENTATION_OR_EXECUTABLE_NATIVE_CURRENT_RESIDUAL.**
The reproduced Q15 production defect IS repaired and qualified; the remaining
mandatory obligations (full Q15 trust/recovery coverage, the complete Q01–Q17
D/E/R/V/T correspondence, the native CQ CURRENT and the immutable seal) are NOT
complete. Root is left **unattested**. No qualified-success claim is made.

## 1. Identity

| Fact | Observed |
| --- | --- |
| ENTRY HEAD | `f91734c25446c3801a5a0fa7a51f9a4acb3b49d3` (tree `cffb3ab51cb06ed54f5e682cfa07ab2b7528b90e`) |
| W1 production repair | `3758a30f4c80a15dd18306a4ce8c299b1e154ce6` |
| W1 evidence | `71cca2018c8616089a8fc0792f8d93b771c5556a` |
| W3a evidence | `bd8c837029d01bb6f9e5f60088dbb4922bd1d574` |
| W2 formal evidence | `723f77b37b5f765700c6ac9e66df74dd6c1b6907` |
| W3b Q15 composition witness | `30ed20b60f83afd811935e426bd6cde929895758` |
| W3b vocabulary witness | `e756e3650570dafdbb872a0b9a2b73d11baf3aa4` |
| branch / origin | `main` / `git@github.com:s1onique/clinemm.git` |
| protected stashes | `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (daf01-wip), `7e501263a5a52a1793458e4d273ab29f9622461d` (WIP b2bf0c6c1) — intact |
| frozen corpus | SHA-256 `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`, 196249 bytes, 108 unique keys — unchanged (re-verified) |
| PUSH | NONE. No merge, no VSIX, no GUI, no live dogfood, no extra model call. |

## 2. Delivered and qualified

1. **W1 Q15 repair** (`w1/W1-REPAIR.md`). RED reproduced on the unmodified subject
   (2 failed | 7 passed) for BOTH `run_commands` and `execute_command`; bounded
   two-file repair (translator command-branch projection of the existing trusted
   carrier + `ChatRow` command-branch consumption of `getPolicyRefusedStatusLabel`);
   GREEN 10/10 and 4/4; independent ablations produced isolated failures
   (3 failed | 7 passed; 1 failed | 3 passed) and were restored byte-identically
   (`8468b2c9…`, `a29a1007…`) then re-observed GREEN. `commandCompleted` lifecycle
   semantics were deliberately preserved.
2. **W3a Elm conservation** (`w3a/ELM-CONSERVATION.md`). Same compiled asset
   `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1` matching its
   companion `.sha256`; correct-cwd ALM-03 roster **11 files / 83 tests passed**;
   ALM-04 slice 4 files / 30 tests passed.
3. **W2 formal** (`w2/W2-FORMAL.md`). Fresh verify model **33/0**, oracle **1/0**;
   separate fresh audits **0 findings** each; executable oracle via Dafny's Python
   backend exit 0 with the 13 named D rows; **14/14 intended mutant kills** with
   complete diagnostics (including M14 at line 433); baseline restored byte-identically
   and re-verified.
4. **W3b partial** — real adapter → translator → command-row composition for both
   command routes (4/4) and independent Elm↔TS refusal-vocabulary correspondence
   (3/3) with negative and valid-neighbour controls.

## 3. Exact residuals (why D2, not D1)

**c5-trust-recovery — INCOMPLETE (partial, unattested).** Established: real
`RuntimeEventAdapter` → real `translateSessionEvent` → the exact row the real
command component renders, for both supported command routes; a Q04 shape-valid
typed refusal supplied as tool OUTPUT is not promoted; operator-decline control.
NOT established:
- a **genuine host receiving-gate producer** driven through the real predispatch
  skip into that composition (the present composition uses a synthetic runtime
  event and is disclosed as REAL_PRODUCTION_SEAM/SYNTHETIC_REAL, not a host gate);
- occurrence/authority-generation binding with stale and foreign identities;
- duplicate-replay settling at most once;
- scoped mixed-batch sibling behaviour (no false global not-executed);
- runtime recovery/control-plane witnesses: no automatic retry, no ask/card/
  escalation/mode switch, independently authorized alternative still delivering,
  fresh-authority conservation, held Learn→OFF stale cases.

**c5-correspondence — NOT EXECUTED.** No coherent full Q01–Q17 D/E/R/V/T run-set,
no frozen manifest, no independent validator, no per-key disposition table. This is
the largest outstanding obligation and it is BLOCKED on the incomplete
c5-trust-recovery above.

**c5-native-current — NOT EXECUTED.** The incumbent repo-native ALM-05 CQ
registration/selector/driver was not discovered or invoked (a targeted search found
no `alm05` campaign registration; only predecessor reports mention ALM-05). No native
acceptance, no strict CURRENT readback. Missing native route is recorded as a precise
prerequisite, not substituted.

**c5-seal — NOT EXECUTED.** No immutable manifest and no self-excluding SHA256SUMS;
this report is bounded evidence, not a seal.

**Canonical host gates.** `repository-hygiene` (receipt
`executable-evidence:cmd_myd66nbsna8ia2b5`) and `extension-typecheck` (receipt
`executable-evidence:cmd_myd6bnrwuuhzb3d3`) were both host-VERIFIED on the clean
subject `723f77b37b5f765700c6ac9e66df74dd6c1b6907`. Later commits (W3b witnesses)
advanced HEAD and the ledger correctly returned both items to outstanding: the
receipts are subject-bound and must be re-obtained on the FINAL subject. Both gates
were re-run and pass on the later subjects, but this report does not claim a receipt
that was not observed on the final subject.

## 4. Classification of the evidence

- REAL_PRODUCTION_SEAM: W1 translator + component witnesses; the adapter-driven
  composition; the ALM-03 kernel roster.
- SYNTHETIC_REAL: the composer fixture's runtime event input (real adapter, real
  translator, synthetic event) — disclosed, not a live host gate.
- LIVE_BEHAVIOR_NOT_OBSERVED: no live provider call, no GUI, no dogfood.

## 5. Lawful reopen (one concise account)

On an authorized successor subject: (a) complete c5-trust-recovery by driving a
genuine host receiving-gate predispatch refusal through the existing composition,
then occurrence/generation, duplicate-replay, mixed-batch and control-plane recovery
witnesses; (b) assemble the full Q01–Q17 D/E/R/V/T correspondence with a frozen
manifest and independent validator on a stable committed input closure; (c) discover
and invoke the real native ALM-05 CQ route for genuine acceptance and strict CURRENT;
(d) after the LAST commit, re-run the two canonical host gates and obtain fresh
VERIFIED receipts; (e) publish the immutable manifest and close root only under a
satisfied D1 predicate. No production defect remains open from this ACT's repair
scope; the W1 repair and its evidence should be preserved.
