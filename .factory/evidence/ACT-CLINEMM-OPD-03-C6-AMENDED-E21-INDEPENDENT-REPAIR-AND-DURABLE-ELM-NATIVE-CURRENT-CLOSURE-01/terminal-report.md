# ACT-CLINEMM-OPD-03-C6 — SEALED TERMINAL REPORT

ACT: ACT-CLINEMM-OPD-03-C6-AMENDED-E21-INDEPENDENT-REPAIR-AND-DURABLE-ELM-NATIVE-CURRENT-CLOSURE-01
Date: 2027-01-01
Checkout: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review

TERMINAL_DISPOSITION=D2 (OPD03_C6_BOUNDED_REPAIR_OR_FORMAL_EXECUTABLE_NATIVE_CURRENT_RESIDUAL)

This is an HONEST terminal report, NOT a qualified success. Every value below was
discovered from an executed observation in this session or in the attested
predecessor items; nothing is fabricated, promoted or inferred from a label.

## 1. Custody at seal (discovered)

- branch: main
- HEAD: fe4682071efef4e62055c98e1f9f635575d8a3ba
- tree: 9abaf55b6dda77b0d7e6f61846c5ee8f5317ff43
- tracked working tree: CLEAN (git status --porcelain, 0 entries)
- stashes: 0
- PUSH=NONE (local commits only)

Historical C4/C5/C3/C1/OPD-03 sealed evidence was preserved byte-exact and never
overwritten; the C4 scoped native subject remains registered and untouched.

## 2. Item dispositions actually attested by the host ledger

attestedCount 5, outstanding 4, verifiedCount 0, blockedCount 0 at seal time.

- OPD03-C6-REPAIR-A — CONSERVATION_PROVEN_NO_DELTA (attested)
- OPD03-C6-REPAIR-BC — DELIVERED, elimination lane (attested)
- OPD03-C6-INTEGRATION — E01–E26 executed: 28 files / 101 tests / 0 failures;
  loaded Elm digest ee174424871667b31d777bb4a49182353945ead5156c176a0e69a91a1d045921
  (attested)
- OPD03-C6-FORMAL — attested via attestationId c6-formal-attestation-01
- OPD03-C6-NATIVE — attested in this session (see section 4)

## 3. FORMAL evidence (executed, discovered)

- opd03c6.lifecycle-authority.dfy: 59 verified / 0 errors
  (`dafny verify --solver-path /nix/store/3zr28jvx0x53785am0q4v7xj6y09rprj-z3-4.16.0/bin/z3`)
- opd03c6.compiled-oracle.harness.dfy: 4 verified / 0 errors
- 45 lemmas (42 C4-preserved + 3 new: ExhaustedRecoveryIsInternalExecutionFailure,
  CompletionDeadEndStaysBlocked, AppliedCauseIsLoadBearing)
- separate `dafny audit`: 0 findings
- successor harness built --target:py and executed: 102 rows
  (60 block A + 42 block B, order asserted, first block B at index 60)
- comparator: 32 tests pass, with
  C6_PREDECESSOR_EFFECT_AGREEMENT {proven:12, refinedCount:6, successorDischargedCount:1, unresolvedCount:0}
  C6_EXECUTABLE_BINDING {executed:30, mismatchedCount:0}
  C6_LOADED_ELF_DIGEST {kernelPath: apps/vscode/elm/pause-authority/vendor/pause-authority.js, digest: ee174424871667b31d777bb4a49182353945ead5156c176a0e69a91a1d045921}
- mutants: N=14 executed fresh (14/14 rejected inside the intended lemma spans,
  base SHA f416f3aa…42ef unchanged) + J=10 reused-proven-unchanged (mutated
  production source last changed 5926668b7) = 24, survivors 0

HONEST LIMITATIONS recorded in the FORMAL attestation: 10 executable mutant arms
were REUSED on byte-equivalence rather than re-executed; host
CONTAINMENT_UNAVAILABLE (reported=OTHER_COMMAND_FAILURE) was observed around
Dafny invocations and is recorded, not promoted.


## 4. Native subject closure (executed, discovered)

Registered versioned successor in tools/formal-verification/status/registrations.ts:
- subjectId: opd03c6.native-formal-executable-subject
- family: OPD-03, kind: ACT_LOCAL_QUALIFICATION
- declaredScope: OPD03_C6_NATIVE_FORMAL_EXECUTABLE_SUBJECT
- requireSolverIdentity: TRUE (recordedToolsFixed dafny 4.11.0, solver_version
  4.16.0, solver_kind z3) — the deliberate C6 strengthening over C4, which
  declared false because no independent z3 was on PATH; C6 passes the pinned Z3
  explicitly by path.
- evidence root: .factory/evidence/ACT-CLINEMM-OPD-03-C6-AMENDED-E21-INDEPENDENT-REPAIR-AND-DURABLE-ELM-NATIVE-CURRENT-CLOSURE-01/native
  (MANIFEST.txt, terminal-report.md, verification.log)

Strict evaluation of the incumbent route:
  bun tools/formal-verification/status/freshness-status.ts --strict --require opd03c6.native-formal-executable-subject
returned EXIT=0 against HEAD fe4682071efef4e62055c98e1f9f635575d8a3ba with
- baseline.valid: true
- receiptIdentity: eff95a14b8c16d7262af6b48da4a790921538579cc712406c57266c4969145ae
- sourceFreshness: MATCHED, completeness COMPLETE_WHOLE_FILE,
  requiredInputCount 15 / recordedInputCount 15, changed/missing/unobservable/
  unrecordedRequired all empty
- toolchain: MATCHED — dafny 4.11.0 MATCHED, solver 4.16.0 MATCHED
- applicability: status literal CURRENT, scope
  OPD03_C6_NATIVE_FORMAL_EXECUTABLE_SUBJECT, reasons []

The receipt MANIFEST.txt additionally carries an informational per-E-ID
disposition section for all 26 frozen IDs E01–E26 in frozen order (all
WITNESS_BOUND, derived from the committed frozen roster
apps/vscode/src/sdk/__tests__/opd03-c6-e-roster.ts) and the actually loaded
kernel digest ee17442…045921.

## 5. Negative controls executed through the real evaluator

Each control was run against the real strict evaluator; every tamper was an
exact-restore with a re-run proving literal CURRENT again.

1. bogus subject id opd03c6.bogus-subject-id-that-does-not-exist -> EXIT=1 (rejected)
2. committed tamper of a bound closure input (opd03c6.oracle-rows.txt) -> EXIT=1
3. committed omission of the load-bearing model from the manifest -> EXIT=1
4. committed forged recorded digest while the file itself stayed correct -> EXIT=1
5. after each restore: EXIT=0 with literal CURRENT

Observed limitation (stated, not glossed): a WORKING-TREE-only tamper returned
EXIT=0 with the subject still CURRENT — the evaluator certifies the COMMITTED
snapshot, not an uncommitted working copy. That is why controls 2–4 had to be
committed.

## 6. Host-owned gates

- repository-hygiene: HOST-OWNED, OUTSTANDING at seal
- extension-typecheck: HOST-OWNED, OUTSTANDING at seal
- verify:repository-hygiene, check:elm-policy-kernels, check-types,
  verify:turn-phase-contract, verify:lifecycle-transition-contract,
  verify:completion-presentation-contract, dogfood feature-conservation, lint,
  git diff --check: NOT_EXECUTED in this seal session for C6 receipts

These are the real unmet prerequisites that keep this ACT at D2. No unexplained
in-scope test failure is reported; the gates simply were not run here and are
not claimed.

## 7. Terminal digest (discovered values only; absent = NOT_EXECUTED)

OPD03_C6_DISPOSITION=D2
REPAIR_A=CONSERVATION_PROVEN_NO_DELTA
REPAIR_BC=DELIVERED
EFFECTIVE_BUN_NODE=~/.bun/bin/bun, /opt/homebrew/bin/node (pinned toolchain)
EFFECTIVE_DAFNY_Z3=4.11.0 / 4.16.0 (pinned, explicit solver path)
FRESH_DAFNY_VERIFY=59 verified/0 errors (model) + 4/0 (harness), exit 0
FRESH_DAFNY_AUDIT=0 findings
M01_M24=AFFECTED_N_EXECUTED=14 REJECTED=14, REUSED_J=10 PROVEN_UNCHANGED, survivors 0, N+J=24
COMMON_FROZEN_ROSTER=102 executed compiled oracle rows; comparator 32 tests pass;
  unresolved divergences 0
ACTUAL_NATIVE_SELECTOR_CAMPAIGN_EXECUTION_EXIT=0
ACTUAL_NATIVE_RECEIPT_IDENTITY=eff95a14b8c16d7262af6b48da4a790921538579cc712406c57266c4969145ae
LITERAL_STRICT_CURRENT_ACTUAL_SUBJECT=opd03c6.native-formal-executable-subject CURRENT at HEAD
  fe4682071efef4e62055c98e1f9f635575d8a3ba
FINAL_HOST_GATES_HYGIENE_TYPECHECK_ELM_CONTRACTS_LINT_DOGFOOD=OUTSTANDING (host-owned, NOT EXECUTED)
EVIDENCE_REPORT_MANIFEST_SHA256=see ./SHA256SUMS
WORK_PLANE_SETTLEMENT_AND_ROOT_ATTESTATION_ACTUAL=root NOT attested (D2);
  SEAL item is the current work item
TWL_POLICY_DELTA=NONE
DEDICATED_TESTBED=NONE
VSIX_ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
PUSH=NONE
EXACT_REOPEN_CONDITIONS_OR_NONE=run the host-owned repository-hygiene and
  extension-typecheck gates on the final C6 subject and land C6 receipts for the
  remaining root predicates; then root qualification may be attested only if
  every hard predicate (including the full E01–E26 independently accepted
  roster and those gate receipts) is actually met.

## 8. Honest summary

A, BC, INTEGRATION, FORMAL and NATIVE are attested; the versioned C6 native
successor subject evaluates literal CURRENT with solver identity asserted and
four negative-control classes rejected. SEAL authored this report and its
SHA256SUMS. The ACT remains at D2 because the host-owned repository-hygiene and
extension-typecheck gates are outstanding and the root is not attested. No D1
claim, no qualified-success claim, no packaging and no live qualification.

