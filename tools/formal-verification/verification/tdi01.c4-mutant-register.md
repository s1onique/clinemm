# ACT-CLINEMM-TDI-01-C4 — W5 paired semantic mutant register (C3 inherited 11 + C4-M01..M04)

Scratch-only campaign `tdi01c4.mutants.ts`, reusing the C3 registry/helpers
(`tdi01c3.mutants.ts`). It RE-EXECUTES the 11 inherited C3 model+production pairs
on the corrected subject (conserving roster/kill attribution; no stale receipt is
reused) and runs the C4 freshness pairs C4-M01..C4-M04. The repository is never
edited: every mutant is written into a temporary directory and the tracked
sources are re-hashed afterwards.

## Result (executed)

```
REGISTER modelKills=15/15 productionKills=15/15
BASELINE hashesRestored=true modelVerifyGreen=true
RESULT allKilled=true hashesRestored=true baselineGreen=true
EXIT=0
```

Exit 0. 15 family keys: the 11 inherited C3 keys (M01–M09 with distinct semantic
subvariants as separate keys) + the 4 C4 freshness keys (C4-M01..C4-M04).

## Input identities (sha256, read by the campaign; baseline == restored)

| role | file | sha256 |
| --- | --- | --- |
| model | `tools/formal-verification/verification/tdi01.toolchain-dependency-injection.dfy` | `c5caab7a3398bd43eadcf1dbe046c04d60f1e59ac6adb8251794d21e8655c636` |
| effective-context binding | `apps/vscode/src/sdk/execution-context-binding.ts` | `0667fcef74a61fef2f42ac0112e02a28e26a1e67aa5ce307b5b6ff1d1360884b` |
| verification producer | `apps/vscode/src/sdk/toolchain-verification-producer.ts` | `3e6e95b4acca1c8a21a41bf10005626879d82b0a8f111a55d4d9366c8c481886` |
| resolver | `apps/vscode/src/sdk/toolchain-dependency-binding.ts` | `fafb8a6f0db1294892a5a11f4b5785d861c16798324af95621548d4d2c0aec87` |
| configuration origin | `apps/vscode/src/sdk/trusted-toolchain-configuration.ts` | `236d0f16a9e3706db832f0b82c0b577d7a117a177b4df038f9dbe11a1e469260` |
| readiness diagnostic | `apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts` | `56eb2db2d6b88d671dc5c692481bb81dd585f1e3279ae4ac08a49f1e91f61d76` |
| sandbox environment | `sdk/packages/core/src/runtime/sandbox/environment.ts` | `0971285dbacd48ee12bdfb5a169b4bf9c7b6dd7ab51c70fc20fce133d9822e10` |
| readiness observation provider | `apps/vscode/src/sdk/toolchain-readiness-observation-provider.ts` | `2a411ee5901d527827732a505ba694a59cf29b12e2f0719a486808261b8b1112` |
| C4 campaign | `tools/formal-verification/verification/tdi01c4.mutants.ts` | `63c02739a39d4d8f2dac7c98a603f380b36f3926cabd9012066c3e73e151b5c8` |
| C3 registry (reused) | `tools/formal-verification/verification/tdi01c3.mutants.ts` | `b77f61efc33def7cb04168ae3a2a12785aba2174ede1a39e5c5949ea665528a3` |
| campaign output | (terminal capture `tdi01-w5-mutants.log`) | `f5bb1247dff54ec4f339b21781f09f4c77a355bb14e69167c65bccea0183469e` |

Baseline and restored hashes are equal (`hashesRestored=true`); `dafny verify`
on the unmutated model is GREEN after the campaign.

## Kill discipline

A mutant is KILLED only by an ACTUAL verifier error reported INSIDE the intended
obligation lemma, or by an ACTUAL semantic divergence between the mutated and the
baseline production module executed through its real receiving seam (the
baseline runs on a COPY of the unmutated source in the same scratch directory). A
parse/type failure, spawn failure, timeout or site-not-found is NOT a kill.

## Family register — inherited C3 11 (re-executed on the corrected subject)

All 11 inherited C3 keys were re-executed in this campaign and reported
`model=KILLED(...)` and `production=KILLED(...)`; the obligation lemmas and
production sites are unchanged from `tdi01.c3-mutant-register.md` (M01
drop-configured-origin, M02 accept-empty-inventory, M03 unpinned-requirement-
accepted, M03 version-only-identity-accepted, M04 stale-binding-reuse-after-
retarget, M04 stale-receipt-old-revision-accepted, M05 untrusted-projection-
accepted, M06 ambient-path-restored-after-projection, M07 wrong-binding-receipt-
accepted-at-consumer, M08 unavailable-route-attempts-a-spawn, M09
di-widens-capability). Per-key model/production output digests are printed on
each `MUTANT` line of the campaign log.

## Family register — C4-M01..C4-M04 (freshness layer)

| family | model obligation (error inside) | production counterpart | baseline → mutated |
| --- | --- | --- | --- |
| C4-M01 first-success-memoization-ignores-current-unavailable | `F03C4_UnavailableInvalidatesEffectiveBinding` L1471-1478 (errorLines 1477,1513,1523) | `execution-context-binding.ts` unavailable branch returns the stale `currentMemorised` | `{"initial":"resolved","after":"unavailable"}` → `{"initial":"resolved","after":"resolved"}` |
| C4-M02 stale-effective-binding-survives-new-authoritative-binding-same-path | `F03C4_NewIdentityMintsNewBinding` L1481-1488 (errorLines 1487,1511,1522) | stable check loosened to `currentMemorised !== undefined` (identity is no longer the key) | `{"first":"resolved","second":"resolved","authoritativeChanged":true,"reusedOld":false}` → `{...,"reusedOld":true}` |
| C4-M03 remove-current-launch-admission-check | `F04C4_StaleReceiptNotAcceptedAfterNewBinding` L1530-1535 (errorLines 1534,1545,1559,1575) | producer environment admission guard removed (`if (false)`) so the fixed check runs after refusal | `{"envKind":"unavailable","executed":false}` → `{"envKind":"unavailable","executed":true}` |
| C4-M04 mint-new-effective-binding-every-unchanged-valid-use | `F03C4_Positive_UnchangedIdentityKeepsStableBinding` L1493-1500 (errorLines 1499) | stable branch made dead (`&& false`) so every unchanged valid use mints a new binding | `{"stable":true}` → `{"stable":false}` |

Per-key output digests (model / production):

- C4-M01: `31ab5403ad7f9141a67ef763593286817a64054ddfcddab0f42c6ee11a2d5752` / `217118edb67926688729beb4f872ee2a8ee2b7b3c43e47dfd6764246931402d0`
- C4-M02: `26c4dbe6c5c2fc313bfb2f02864a4f7508e57cbe0b1da1b48a242905f2848caa` / `29f7fd0ffa52fc9b173fb0888688edbdee799596b9c524c7ce076446e154e7bb`
- C4-M03: `c1863af50b595df2bd44e64f1e7d2dce79da4375938354bd95495118c9a83f6c` / `7102894700ea45a440054f79ec3a464e9ea9d80ab6667a32c935c77235d5a5af`
- C4-M04: `e037fab0931fca5c69fe568b1e6b549f53bcb002f3fdf49ef458d98361bbb850` / `7168b320b077c5ad6a53db79d203efb3cbdeaa7ae1a64506332d2bb704c94d13`

## Honest notes

1. **C4-M02 probe correction history (transparent).** The FIRST run reported
   C4-M02 production `NOT-KILLED(mutated and baseline agree: ... authoritativeChanged:false, reusedOld:true)`.
   Cause: a same-path same-bytes rewrite leaves the C2 resolver `stillCurrent`
   true (its revalidation compares lookup dir, realpath and exact content digest),
   so NO new authoritative binding was minted and the mutation was not exercised.
   The probe was corrected so a NEW authoritative binding is legitimately minted
   over the SAME admitted PATH (a superseding resolver identity/revision over the
   same projection), and the WHOLE campaign was re-run; the single receipt above
   is that re-run (15/15).
2. **C4-M04 variant coverage.** Implemented the "mint new effective binding on
   every unchanged valid use" (stability-regression) variant. The alternate
   "cache first unavailable forever" is the same first-result-memoization
   mechanism already exercised by C4-M01's production mutation (it returns the
   stale `currentMemorised` on unavailability); no separate key is recorded.
3. **Refactor.** `tdi01c3.mutants.ts` was changed only to export its
   FAMILIES/helpers, narrow `runModelMutant`'s parameter to a structural shape and
   guard its runner with an isMain argv check so it can be imported; the C3
   registry semantics are conserved and the C3 keys are re-executed here.
4. **Evidence class.** Production probes invoke the REAL production modules over
   controlled ephemeral fixtures (SYNTHETIC_REAL receiving seam). This is not an
   OS-managed launch and makes no OS confinement claim.
