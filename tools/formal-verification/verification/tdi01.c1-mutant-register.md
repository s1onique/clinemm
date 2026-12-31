# ACT-CLINEMM-TDI-01-C1 — W5 paired semantic mutant register

Scratch-only campaign (`tdi01c1.mutants.ts`), extending the incumbent TDI-01
mutant campaign with the C1 families. The repository is never edited.

## Input identities (read by the campaign)

| role | file | sha256 |
| --- | --- | --- |
| model (F01-F06 + C03) | `tools/formal-verification/verification/tdi01.toolchain-dependency-injection.dfy` | `548ebf359de23fecd65c672979e7ae87f6d0baefa81786d9b46fd567ab6414e7` |
| production resolver | `apps/vscode/src/sdk/toolchain-dependency-binding.ts` | `b4d31fa578d0d6900faddf8b26adebde046e4d0168ea7a122f8501f3526e310f` |
| sandbox environment | `sdk/packages/core/src/runtime/sandbox/environment.ts` | `0971285dbacd48ee12bdfb5a169b4bf9c7b6dd7ab51c70fc20fce133d9822e10` |
| session lifecycle | `apps/vscode/src/sdk/sdk-session-lifecycle.ts` | `a73f7587f8c552fb3b1767920b1bbca2f2c25794f1d0c0e861b7daf498b19665` |
| campaign | `tools/formal-verification/verification/tdi01c1.mutants.ts` | `0c38b334cbf6f1573c8aaab1117b928704e53a19140d39e6c269da23948fbf78` |

## Result

```
REGISTER probeKills=4 witnessEvidenced=1 premiseOnly=3
BASELINE hashesRestored=true modelUnchanged=true modelVerifyGreen=true
RESULT allKilled=true hashesRestored=true baselineGreen=true
```

`allKilled=true` counts the witness-evidenced and premise classes as
*accounted for*, NOT as executed probe kills. The three classes are reported
separately and are never merged into one boolean.

## Kill discipline

A mutant is KILLED only by an ACTUAL verifier error reported inside the intended
obligation lemma, or by an ACTUAL semantic divergence between the mutated and
baseline production module. A parse/type failure, spawn failure, timeout or
site-not-found is NOT a kill.

## Family register

| M | model obligation (killed inside) | production outcome |
| --- | --- | --- |
| M01 drop trusted composition wiring | `F01_AbsentSelectionIsNotConfiguredSuccess` L634-639 | WITNESS-EVIDENCED (R01 composition witness) |
| M02 accept empty inventory | `F02_EmptyInventoryCannotQualify` L664-670 | KILLED (baseline `toolchain_required_inventory_empty` vs mutated `resolved`) |
| M03 name-only identity | `F02_Negative_WrongIdentityCannotQualify` L726-739 | KILLED (baseline `tool_identity_mismatch:node` vs mutated `resolved`) |
| M04 stale identity reuse | `F03_ChangedIdentityInvalidatesReuse` L781-786 | KILLED (baseline `tool_missing:node` vs mutated `resolved`) |
| M05 untrusted/writable projection | `F05_ProjectionUntrustedIsRejected` L1029-1034 | KILLED (baseline `toolchain_projection_directory_untrusted` vs mutated `resolved`) |
| M06 ambient PATH restored | parent `F4_ProjectionWinsOverAmbientPath` | KILLED (baseline `path=/admitted/bin` vs mutated `/ambient/bin`) |
| M07 host-only / wrong context | `F04_DifferingIdentityIsNotParity` L859-863 | premise (R05 witness evidences the boundary) |
| M08 unsandboxed fallback | external premise (no OS construct) | premise (Seatbelt refuses the wrapper) |
| M09 DI widens capability | `F4_NoAuthorityGranted` L436-439 | premise (authority conservation suites) |

## Parent-registry mapping

| parent family | maps to |
| --- | --- |
| ambient-fallback-on-resolver-failure | M02 / M03 (re-anchored on the C1 resolver) |
| ignored-injection-at-prepare | M06 |
| wrong-executable-shadow-accepted | M02 (ambiguous) |
| stale-generation-reuse | M04 |
| host-only-receipt-promotes-ordinary-context | M07 |
| complete-env-merged-with-ambient-secret | M05 / M06 |
| broad-projection-untrusted-shadow-accepted | M05 |
| sandbox-denied-tool-rerouted-unsandboxed | M08 |

## Honesty notes

- Two earlier NOT-KILLED outcomes were my own probe/obligation defects, not
  surviving mutants: an M04 probe that re-resolved an unpinned still-present
  file (fixed by removing the executable), and an M09 obligation wrongly named
  `F06_DiAddsNoAuthority` when the reported error sits in `F4_NoAuthorityGranted`.
- `dafny` on this host is `/run/current-system/sw/bin/dafny` (84 verified, 0 errors
  on the model). An earlier run with a non-existent `DAFNY_BIN=/opt/homebrew/bin/dafny`
  produced false `SURVIVED(no verifier error)` results by failing to spawn; that
  run was discarded.
