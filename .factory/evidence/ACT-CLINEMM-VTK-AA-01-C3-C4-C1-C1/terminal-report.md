# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C1 — Isolated Production Mutation and Coverage Execution

Date: 2026-12-19
Parent: ACT-CLINEMM-VTK-AA-01-C3-C4-C1 (D6)
ACT_ID = ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C1

This run delivered the FIRST executable checkpoint (P0-Q2 isolated M-CAUSAL)
plus the P0-Q1 conservation re-run and gate-detail hardening. It did NOT reach
D2: the remaining production protection batches, six scope closures, and the
fresh four-layer canonical adversarial gate are still outstanding. Terminal
disposition is D6 with the first unestablished boundary stated below.

## Admission and predecessor custody

- ENTRY_HEAD = 5c056ea5fb9fcdf0f797476a6b1a3c5727e03d4b
- ENTRY_TREE = 4bd03d0381f72fea3d5756847a3997a75d9f1901 (branch main)
- Tracked worktree clean at admission (0 porcelain changes); `git stash list`
  empty; no active rebase/cherry-pick; prior merge metadata (AUTO_MERGE /
  FETCH_HEAD) present but no in-progress operation.
- The two w3-probe untracked directories reported by the predecessor are NOT
  present in this checkout (0 untracked); nothing was created or deleted there.
- Checkpoint HEAD b6838a15… is not the current commit; the entry tree
  287b248df… lives in git history. No predecessor C3-C4-C1-C1 manifest exists,
  so none was fabricated.
- Frozen model SHA-256 = 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3
  at tools/formal-verification/verification/aa01.auto-approval-authority.dfy.
  No model change was made.

## P0-Q1 conservation and actual RP recount

- Targeted AA gate tests re-run: 9 pass (4 incumbent AA01-REG/POSITIVE/POSITIVE/
  NEGATIVE-CONTROLS + 5 required-coverage W0). Full gate file: 106 pass / 0 fail.
- Recount of actual current source (aa01c3c4c1.required-coverage.ts):
  - KILLED_CONCRETE_MUTANT = 4 (RP-01, RP-02, RP-06, RP-07)
  - NOT_ESTABLISHED = 15
  This confirms the checkpoint diff (4/15), NOT the historical terminal report
  of 5/14. Historical 6/6 concrete kills are not current verified protection.

## P0-Q2 isolated M-CAUSAL checkpoint (executed)

Source subject committed before execution:
- QUALIFICATION_SOURCE_HEAD = ecae558c71049092d9125cc934ee7b3c26bcc0e5
- QUALIFICATION_SOURCE_TREE = 2fe04e0471611ae76f5b8aa1c73c06610f671a31
Run id: q2mcausalrun1 (AAA evidence under q2-m-causal-run1/).

- Fresh detached worktree of the frozen subject; authoritative checkout never
  mutated (sdk-tool-policies.ts conserved at sha256 3b9d6c34…).
- Baseline E01-A green → PM-M01 (drop manual-base host path context) →
  designated case E01-A: FAILED, exit 1, reason contains named semantic
  discriminators UNEXPECTED_MANUAL_PENDING and host_workspace_realpath_authority
  → restore green. 1/1 killed.
- Raw JSON reports + logs written with unique names per variant/phase/suite and
  bound into the detail by alias + SHA-256 + run id; gate now recomputes the
  mutant from the frozen original + registered unique edit and validates
  ORIGINAL/WITNESS hashes, semantic tokens, RUN id, and raw artifact existence
  and digests. Six production negative controls were added (all reject).

## First unestablished boundary (D6)

1. Production coverage unresolved: 15/19 required protections are still
   NOT_ESTABLISHED; required proof families M03,M05,M08,M09,M10,M13,M15,M16,
   M18,M19,M20b,M21 are not discharged by any executed protection.
2. Six required scope subproperties (SP-X14-3D-REAL-PARSER, SP-S02-BARRIER,
   SP-MKT-ROOT-DOWNSTREAM, SP-AUTO-IDENTITY-ORDER, SP-QUEUE-PROJECTION-JOIN,
   SP-P06-A2-A7-SCOPE) lack executed receipts. The coverage guard still
   recognises them only by parent-row membership in rosterRowIds — a known
   weakness explicitly noted by the task; binding them to executed evidence is
   still outstanding.
3. No fresh four-layer canonical adversarial gate run (formal-verify Dafny
   4.11.0 106 verified, proof-mutation 22/22, correspondence, production-mutation
   full) was performed on the exact subject.

## Honest evidence classes

- HISTORICAL_INCIDENT_ATTRIBUTION=CAPTURE_INSUFFICIENT
- ACTUAL_OS_COMMAND_EXECUTION=NOT_CLAIMED
- NATIVE_SEATBELT_ENFORCEMENT=NOT_CLAIMED
- LIVE_STATUS=NOT_LIVE
- VSIX_BUILT_OR_INSTALLED_BY_ACT=NO

## LOCAL_TERMINAL_DISPOSITION = D6

## AA01_PARENT_DISPOSITION = D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE
