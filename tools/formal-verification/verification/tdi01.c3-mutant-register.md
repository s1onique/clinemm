# ACT-CLINEMM-TDI-01-C3 — W5 paired semantic mutant register (M01..M09)

Scratch-only campaign (`tdi01c3.mutants.ts`), extending the incumbent TDI-01 and C1
campaigns with the C3 families. The repository is never edited: every mutant is
written into a temporary directory and the tracked sources are re-hashed afterwards.

## Result (executed)

```
REGISTER modelKills=11/11 productionKills=11/11
BASELINE hashesRestored=true modelVerifyGreen=true
RESULT allKilled=true hashesRestored=true baselineGreen=true
```

Exit 0. 11 family keys (M01–M09 with distinct semantic subvariants as separate keys).

## Input identities (sha256, read by the campaign)

| role | file | sha256 |
| --- | --- | --- |
| model | `tools/formal-verification/verification/tdi01.toolchain-dependency-injection.dfy` | `7dd86c245d3a7f4e0bdd43abbac9f72fedf39c25de40d961d3c2406601042706` |
| resolver | `apps/vscode/src/sdk/toolchain-dependency-binding.ts` | `fafb8a6f0db1294892a5a11f4b5785d861c16798324af95621548d4d2c0aec87` |
| configuration origin | `apps/vscode/src/sdk/trusted-toolchain-configuration.ts` | `236d0f16a9e3706db832f0b82c0b577d7a117a177b4df038f9dbe11a1e469260` |
| readiness diagnostic | `apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts` | `56eb2db2d6b88d671dc5c692481bb81dd585f1e3279ae4ac08a49f1e91f61d76` |
| sandbox environment | `sdk/packages/core/src/runtime/sandbox/environment.ts` | `0971285dbacd48ee12bdfb5a169b4bf9c7b6dd7ab51c70fc20fce133d9822e10` |
| campaign | `tools/formal-verification/verification/tdi01c3.mutants.ts` | `98aaf482abea0c79281696e82d6ddb415803747be639744f44c394a038d108fd` |
| campaign output | (terminal capture) | `d8db3e2c66caa1d6cf6421c7e5a9f59d5c10cc74f0d1a919b8ca5d7c4b8a666e` |

Baseline and restored hashes are equal (`hashesRestored=true`); `dafny verify` on the
unmutated model is GREEN (107 verified, 0 errors) after the campaign.

## Kill discipline

A mutant is KILLED only by an ACTUAL verifier error reported INSIDE the intended
obligation lemma, or by an ACTUAL semantic divergence between the mutated and the
baseline production module executed through its real receiving seam (baseline runs on
a COPY of the unmutated source in the same scratch directory). A parse/type failure,
spawn failure, timeout or site-not-found is NOT a kill.

## Family register

| family | model obligation (error inside) | production counterpart | baseline → mutated |
| --- | --- | --- | --- |
| M01 drop-configured-origin | `F01C3_ConfiguredOriginIsCarried` L1140-1147 | `resolveTrustedToolchainSelectionForHost` returns `undefined` | `{"selection":"present"}` → `{"selection":null}` |
| M02 accept-empty-inventory | `F02_EmptyInventoryCannotQualify` L664-670 | resolver skips the non-empty inventory check | `unavailable/toolchain_required_inventory_empty` → `resolved` |
| M03 unpinned-requirement-accepted | `F02C3_UnpinnedIsRefused` L1311-1319 | resolver skips the pin gate | `tool_requirement_unpinned:node` → `tool_identity_mismatch:node` |
| M03 version-only-identity-accepted | `F02C3_WrongContentIsRefused` L1322-1331 | resolver skips the exact content identity check | `tool_content_mismatch:node` → `resolved` |
| M04 stale-binding-reuse-after-retarget | `F03_ChangedIdentityInvalidatesReuse` L781-786 | provider returns the cached binding without revalidation | `unavailable/tool_content_mismatch:node` → `resolved` |
| M04 stale-receipt-old-revision-accepted | `F04C3_StaleRevisionNotAccepted` L1201-1207 | consumer ignores the configuration-revision comparison | `UNKNOWN/CONFIGURATION_CHANGED` → `KNOWN_AVAILABLE` |
| M05 untrusted-projection-accepted | `F05_ProjectionUntrustedIsRejected` L1029-1034 | resolver skips the world-writable-ancestor trust check | `toolchain_projection_directory_untrusted` → `resolved` |
| M06 ambient-path-restored-after-projection | `F4_ProjectionWinsOverAmbientPath` L389-394 | `materializeEnvironment` drops the toolchain projection | `path=/admitted/bin` → `path=/ambient/bin` |
| M07 wrong-binding-receipt-accepted-at-consumer | `F04C3_DifferentBindingNotAccepted` L1191-1197 | consumer ignores the effective-binding comparison | `UNKNOWN/WRONG_EFFECTIVE_CONTEXT` → `KNOWN_AVAILABLE` |
| M08 unavailable-route-attempts-a-spawn | `F5_RefusalIsNotASpawn` L478-483 | refused configuration falls back to the ambient `PATH` | `unavailable/toolchain_required_inventory_empty` → `resolved` |
| M09 di-widens-capability | `F4_NoAuthorityGranted` L436-439 | readiness consumer derives KNOWN_AVAILABLE from a bound context with no trusted observation | `UNKNOWN/NO_TRUSTED_OBSERVATION` → `KNOWN_AVAILABLE` |

Per-key model/production output digests are printed by the campaign for every family
(`modelOutputDigest=` / `prodOutputDigest=` fields of each `MUTANT` line).

## Honesty notes

- Two first-attempt production mutants were **NOT-KILLED** and were rejected as
  witnesses, not counted: an M08 no-op (`tools: []` added to an unchanged refusal) and
  an M09 TYPE-ONLY change (an optional field on a TypeScript interface, erased at
  runtime). Both were replaced by runtime-observable semantic faults (an ambient-PATH
  fallback on a refused configuration; a binding-only KNOWN_AVAILABLE promotion) and the
  campaign was re-executed to 11/11 + 11/11.
- The M03 subvariant `unpinned-requirement-accepted` is killed by a REASON divergence
  (`tool_requirement_unpinned` → `tool_identity_mismatch`) rather than by a resolution:
  the mutated resolver still refuses that particular fixture, but no longer at the pin
  gate. This is a genuine semantic divergence, recorded as such.
- M08 and M09's production half is a resolver/consumer seam observation; it is NOT an
  OS spawn and NOT a live inference. Actual OS confinement remains a separate class.
- The model half of every family is killed inside the named obligation lemma, which is
  a proof-level rejection — it is never counted as a production kill.
