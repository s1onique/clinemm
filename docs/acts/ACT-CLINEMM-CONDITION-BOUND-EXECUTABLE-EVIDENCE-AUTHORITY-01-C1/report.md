# ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1)

**Subject:** Conserve executable qualification authority.
**Entry subject:** `e2a487a89cee58a3ad8d9664f610a176cdda6747` (reviewed `b0530baac8f3a8946830fd83c7b5a4a2dc5a90d4`, an ancestor).
**Verdict:** PASS — `CONDITION_BOUND_EXECUTABLE_QUALIFICATION_AUTHORITY_CORRECTION_CLOSED_CLEAN`.

The bounded positive qualification mechanism is source-qualified under its
explicitly supported trust and subject contract. This does NOT establish
arbitrary software correctness or live installed-extension qualification.

## 1. The six defects, and what closed each

| ID | Defect | Executable RED | Production seam | Corrected GREEN |
| --- | --- | --- | --- | --- |
| F01 | A granted qualification survives a subject mutation | witness file, case `F01` | `session-host.ts` `runAuthorizedQualificationIfRequired` | committed authority is `unproven` after A→B; the real completion gate refuses the stale credit |
| F02 | A persisted pass restores qualification with no fresh execution | witness file, case `F02` / `F02b` | Elm `Codec.assembleModel` + `Domain.qualificationStatusFor` | a genuine dispose/reopen and a fabricated record both yield `unproven` |
| F03 | The predicate does not bind the oracle/harness bytes | witness file, cases `F03` / `F03b` | `executable-qualification-predicate.ts` | the definition digest binds oracle, harness and runner; a substituted oracle yields no passing observation at all |
| F04 | An unrelated task qualifies through the package-root fallback | witness file, case `F04` | `resolveExecutableQualificationEvaluationRoot` | an unrelated workspace resolves to `undefined` and is not qualified |
| F05 | Producer identity is not producer authenticity | incumbent adversarial suite + this ACT's consumer checks | `executable-qualification-producer.ts` | authenticity is the producer's opaque in-process capability, not a carried string |
| F06 | Execution states and recovery were collapsed | witness file, cases `W3.4`–`W3.6` | producer classification + `observeQualificationRecovery` | `pass`/`fail`/`pending`/`unavailable` are distinguished; a real failure is repairable and a pending result is conserved |

## 2. The correction

**History is not authority.** The Elm model gained `qualificationAuthority`
(current authority) beside `qualificationEvidence` (historical record).
`qualificationStatusFor` derives `QualificationSatisfied` from the current
authority only. `record_qualification_evidence` grants both; a new host-only
`invalidate_qualification_evidence` transition clears the authority and
conserves the history; `assembleModel` establishes no authority on restore.
The model-facing ledger tool still exposes no operation that grants or revokes
qualification.

**The stale latch is gone.** `if (recorded?.outcome === "pass") return` was
replaced by a current-authority check, `isRecordedQualificationStillApplicable()`
(which re-reads the live bytes) and `revokeStaleQualificationAuthority()`
(which revokes through the real kernel transition).

**The predicate is bound to its expectations.** The runner is HOST-RESOLVED
(`resolveTrustedRunner`) rather than the PATH-dependent bare name `vitest`, and
its resolved path, package version and bytes' digest are part of the
definition digest, together with the authorized oracle and harness bytes.

**The expectation is authorized independently.** `TWL_TRUSTED_EXPECTATIONS`
holds the oracle and harness digests computed from the host's own trusted
copies; the producer refuses to evaluate against a root whose expectations
differ, so a substituted oracle cannot yield a passing observation at all.

**Qualification is task-applicable.** The package-root fixture fallback is
removed: a workspace without the predicate layout has no authorized
evaluation root.

**Authenticity is object identity.** The producer mints an opaque in-process
capability per observation; the consumer verifies it LAST, so a refusal always
names the most specific reason.

## 3. Gates

| Suite | Command | Result |
| --- | --- | --- |
| Elm kernel build | `bash apps/vscode/elm/task-work-ledger/scripts/build-elm.sh` | exit 0; SHA256 `7b3d1027bd1f8d02924eec43e78aa72ade4aabd56f69c72ecf95c78d184c87c2` |
| Native Elm tests | `bash apps/vscode/elm/task-work-ledger/scripts/test-elm.sh` | TEST RUN PASSED — 27 passed, 0 failed (did not compile at entry) |
| Affected incumbent sweep (17 files) | `vitest run <17 files>` | 17 passed, **79 passed, 0 failed** |
| TypeScript typecheck | `tsc --noEmit` | 0 diagnostics in the changed files |
| Changed-file lint | `biome lint --diagnostic-level=error <7 files>` | 7 files checked, no findings |

`ACT_OWNED_TEST_FAILURES=0`, `ACT_OWNED_TYPE_DIAGNOSTICS=0`,
`ACT_OWNED_BUILD_FAILURES=0`.

## 4. Pre-existing baseline deviations (NOT ACT-owned)

Both were established by a decisive baseline experiment: every one of this
ACT's changes was stashed, the Elm kernel was rebuilt to the exact entry
artifact SHA256 `e8744329fd6eda689e0b6dc3aece595cace9b9b65dfbf19c5131a270d2cb8fae`,
and the same suite was re-run.

1. **`task-work-ledger.executable-qualification-runtime-composition01.eqi03.test.ts`**
   — test A fails at the baseline too (`expected 'root=in_progress' to contain
   'q1=attested'`). It drives the REAL `AgentRuntime` with a scripted model
   transport and is environment-dependent. Its cases C (repairable failure),
   D (genuine dead end → `aborted`/`resumable`) and E (legacy conservation →
   `completed`/`awaiting_followup`) pass at BOTH the baseline and the corrected
   kernel. The positive path is covered instead by this ACT's own
   production-seam witnesses.
2. **`task-work-ledger.completion-hold-dead-end03.consumption.test.ts`** case
   `W3.5 — an ALL-BLOCKED ledger does not discard required result consumption`
   — passes ALONE and fails when run alongside
   `completion-hold-dead-end05.host-lifecycle.test.ts`, which leaks
   `process.env` state across concurrently executing files. The identical
   failure occurs at the entry baseline. Not repaired: repairing an unrelated
   incumbent test's environment isolation is outside this ACT's authorized
   scope and would risk changing an incumbent suite's semantics.

## 5. Environment note

`bun` and `node` are not on the default non-interactive PATH; the gates were
run with `PATH="/Volumes/UserData/Users/chistyakov/.bun/bin:/opt/homebrew/bin:$PATH"`
and `node_modules/.bin/vitest` (vitest 4.1.10; the `basic` reporter no longer
exists in this version).

## 6. Scope conserved

No new verifier framework, persistent evidence database, signing service,
scheduler, resource-budget or stagnation policy. No global default change: the
qualification default remains LEGACY. Existing command execution, execution
permissions and the sandbox boundary are unchanged. The trusted predicate count
is 1. No VSIX packaging, extension installation or push.
