# ALM-05 C8 W4 — fresh Dafny verification, separate audits, actual oracle, 14 intended semantic mutants

ACT: ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
Item: `c8-formal-mutants`
Runner (fail-closed, committed with its own output): `w5/run-c8-formal.sh` → `w5/run-c8-formal.log` (EXIT=0, `C8_FORMAL_ALL_GREEN`)
Tool identity observed: `dafny --version` → **4.11.0** (PATH `/run/current-system/sw/bin/dafny`)

## Frozen identity (unchanged, byte-identical)

| File | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` | `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade` |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy` | `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1` |

Both hashes match the frozen pins before AND after the run (`RESTORE_OK`). No model/oracle edit.

## Fresh verify + separate audits (both files, direct exits)

| Phase | Log | Observed |
| --- | --- | --- |
| `dafny verify` model | `fresh-verify-model.log` | exit 0 — **33 verified, 0 errors** |
| `dafny verify` oracle | `fresh-verify-oracle.log` | exit 0 — **1 verified, 0 errors** |
| `dafny audit` model | `fresh-audit-model.log` | exit 0 — **Dafny auditor completed with 0 findings** |
| `dafny audit` oracle | `fresh-audit-oracle.log` | exit 0 — **Dafny auditor completed with 0 findings** |
| post-restore `dafny verify` model/oracle | `postrestore-verify-{model,oracle}.log` | 33/0 · 1/0 |
| post-restore `dafny audit` model/oracle | `postrestore-audit-{model,oracle}.log` | 0 findings · 0 findings |

No assume/axiom/verify:false weakening; no timeout/solver downgrade.

## Executable oracle (supported backend, confined build dir)

`dafny run --no-verify --target py alm05.typed-policy-refusal.oracle.dfy` in
`w5/oracle-build/` → `w5/oracle-rows-py.txt` (stdout), `w5/oracle-stderr-py.txt`, `w5/oracle-rows-py.exit` = **0**.

stdout emits exactly the **13 D subkeys** (verbatim, in oracle order):
Q01_host_pre_dispatch_refusal, Q02_operator_decline, Q03_tool_failure, Q03b_canceled,
Q04_forged_untrusted_payload, Q05_unknown_reason, Q05b_stale_occurrence, Q05c_stale_generation,
Q06_unknown_dispatch, Q06b_partial_dispatch, Q06c_started_dispatch, Q14_admitted_unknown_exec,
Q16_not_host_deny_decision. Rows equal the frozen manifest expectations (`ALM05_D_EXPECTED_FIELDS`).
Backend failed-record: the C7 C# attempt (exit 3) is preserved in the C7 evidence; no new C# attempt
was recorded for C8 (the host guard refused the re-attempt command).

## 14 intended semantic kills (roster + intended obligation + exact substitution verbatim from C7)

All 14 generated an isolated copy in `w5/mutants/Mxx.dfy`, a differing hash, `dafny verify` exit=4,
and an error line containing a postcondition diagnostic (no syntax/type/unresolved-identifier error):

M01 TrustedRefusalProvenance, M02 OccurrenceIsolation, M03 ClosedRefusalDecode, M04 ResultClassDistinct,
M05 NoStartClaimSound, M06 OccurrenceExecutionConserved, M07 RefusalNoAutomaticRetry, M08 NoApprovalEscalation,
M09 RecoveryCannotAuthorize, M10 FreshAuthorityConserved, M11 EquivalenceRequiresWitness,
M12 ObjectiveDeliveryAndContinuation, M13 RefusalProjectionConserved, M14 PresentationClassConserved.

M14 intended lemma diagnostic: `M14.dfy(209,0)`, `M14.dfy(238,0)` and the historical
`M14.dfy(433,0): Error: a postcondition could not be proved on this return path`.

`kills=14` asserted by the runner (`[ "$KILLS" -eq 14 ] || fail`).

## Fail-closed design of the C8 runner

`fail()` exits non-zero immediately. Every mandatory phase asserts its own condition: frozen hashes,
substitution applied (hash differs), verify exit ≠ 0, ≥1 error line, a `postcondition` diagnostic
present, no syntax/type/unresolved identifier error, M14 line-433 diagnostic present, kill total 14,
post-run hashes equal the originals, post-restore verify counts and audit findings. No
"print diagnostics and continue to a green last echo".

## Honest limitations

- Node was not available on this host PATH (`node: command not found`); `dafny verify/audit/run --target py`
  needs none. The pinned flake (Dafny 4.11.0 + nodejs_22 + z3) is the toolchain contract; this run
  used the observed Dafny 4.11.0 executable and the supported Python oracle target. Pinned Nix devShell
  / solver identity (`c8-native-toolchain`) is a separate, NOT-closed item.
- The generated `w5/oracle-build/` tree is NOT committed (contract: avoid generated build trees).
- This is local formal evidence; native CQ CURRENT and the canonical host gates are separate items.
