# W2 — Frozen 16-mutant semantic roster (LRI-01 bounded fleet model)

ACT: ACT-CLINEMM-LRI-01-C2-FORMAL-VERIFICATION-AND-NATIVE-CQ-CLOSURE-01
Model under mutation (frozen): `tools/formal-verification/verification/lri01.fleet-readonly-assurance.dfy`
Model sha256: `1879288f586d285eddddc616b04a64624058e68f891053a319329a9646a1da94`
Runner (roster frozen BEFORE evaluation): `tools/formal-verification/verification/lri01.fleet.mutants.mjs`
Toolchain: dafny 4.11.0, z3 4.16.0, node v22.22.3 (pinned devshell `path:./tools/formal-verification`)

## Rules applied

- Each mutant is ONE intentional semantic delta applied to a COPY under `/tmp/lri01-mutants/`.
  No mutant is written into the verified default model.
- The mutant acts on the DECISION / TRANSITION, never on the assertion, comparator or roster.
- Every unmutated input, expectation, roster and proof stays fixed.
- A kill requires an actual VERIFICATION ERROR (`N verified, K errors` with K > 0 and no
  parse/resolution error). A parse/type error or timeout is INVALID, not a kill.
- The roster (edit `from`/`to` strings, F mapping, expected theorem) was fixed in the runner
  source before any outcome was observed; the runner aborts a row whose edit location does
  not occur exactly once (`EDIT_LOCATION_COUNT != 1` → INVALID).

## Result — 16 / 16 killed, 0 survivors, 0 invalid

Every kill is a `postcondition could not be proved` on the named expected theorem.

| Mutant | F | Semantic delta | Expected theorem killed | verified | errors | mutant sha256 (short) |
| --- | --- | --- | --- | --- | --- | --- |
| M01 | F01 | claimed registration id substitutes for the authenticated identity echo | `F01_IdentityConservation` | 87 | 5 | `9a7543bb` |
| M02 | F01 | a Stale incarnation record satisfies an old identity without echo match | `F01_StaleIdentityNotSatisfiedByNewIncarnation` | 88 | 4 | `226fdb47` |
| M03 | F02 | start claims READY before listener/alias completion | `F02_FailedStartNeverClaimsReady` | 90 | 1 | `a15d3254` |
| M04 | F02 | physical bind spelling taken from mutable discovery P instead of canonical B | `F02_BindPathIndependentOfDiscoverySubstitution` | 90 | 1 | `921036f6` |
| M05 | F02 | withdraw unlinks without the boundary- and record-identity check | `F02_RefusedWithdrawalLeavesForeignBytesIntact` | 90 | 1 | `ab1390b3` |
| M06 | F02 | late start may publish after dispose / generation change | `F02_LateStartAfterDisposeNeverPublishes` | 90 | 1 | `82ac2724` |
| M07 | F03 | explicit ON bypasses the enrollment permission gate | `F03_ReachabilityIsNotPermission` | 90 | 1 | `2c4f4b27` |
| M08 | F03 | a forbidden MUTATION route is admitted with a read bearer | `F03_MutationNeverAdmitted` | 89 | 2 | `4fbc86fa` |
| M09 | F04 | identity echo match is skipped on routing | `F04_RoutingFidelity` | 90 | 1 | `c15f02da` |
| M10 | F04 | session binding mismatch is accepted | `F04_SessionMismatchRefused` | 90 | 2 | `d9fc6727` |
| M11 | F05 | a COLD authenticated absence is projected as an invented active task | `F05_AvailableFactsPreserved` | 89 | 2 | `dd5bdb33` |
| M12 | F05 | the fleet view substitutes a NONAUTHORITATIVE instance identity | `F05_FixedFleetProjectionEqual` | 90 | 1 | `0f3e4c54` |
| M13 | F06 | the result page overruns its limit | `F06_ResultLimitRespected` | 89 | 1 | `5914b2a7` |
| M14 | F06 | the scheduler exceeds its pool width | `F06_PoolWidthRespected` | 90 | 1 | `4e246fc3` |
| M15 | F06 | expired queued work may start and yield a late successful payload | `F06_ExpiredQueuedWorkCannotStart` | 88 | 4 | `eba0df26` |
| M16 | F07 | an observation mutates the protected state | `F07_ObservationConservesProtectedState` | 88 | 3 | `8e653767` |

F coverage: F01 (M01, M02), F02 (M03–M06), F03 (M07, M08), F04 (M09, M10),
F05 (M11, M12), F06 (M13–M15), F07 (M16). Every F row covered; no denominator manipulation.

Receipt: `evidence/w2-mutants.json` (full `errorLines` per mutant, per-mutant
`mutantSha256`, `verified`/`errors` counts). Mutant sources: `evidence/M01.dfy` … `evidence/M16.dfy`.

## Residual (honest, NOT green)

The ACT's W2 done-condition has a SECOND leg: "each yields a compiled semantic divergence
against the independent production observation (baseline oracle agrees; the mutated
implementation/transition yields a different closed observation for the same frozen key)."

That leg is NOT delivered here:
- It requires the compiled verified Dafny oracle AND the independent production observations
  of the frozen scenario keys. The production observation side is the W3 correspondence
  collector, which is executed by bun (`test:vitest`) and is BLOCKED in this work plane —
  the repository-pinned Bun 1.4.2 runtime is absent (exit 127 everywhere).
- Consequently the "baseline oracle agrees with production" premise cannot be established,
  so a "mutated oracle differs" observation would have no admitted baseline to differ from.

What IS delivered: proof-kill for all 16 mutants, at the expected postcondition, on the
verified frozen model. No compiled-divergence claim is made.
