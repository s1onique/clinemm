# ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01)

| Field | Value |
| --- | --- |
| Epic | `EPIC-CLINEMM-EXECUTABLE-QUALIFICATION-INTEGRITY` |
| Priority / class | P0 — bounded authority containment and architectural simplification |
| Entry HEAD | `c6b07ac20fec51aa3abcb4f65cfb9fbe08ba044c` (`main`, clean worktree) |
| Selected branch | **A** — experimental exact-subject capability retained |
| Authorization | `C1: GO` |

## 1. What the ACT changed

The delivered positive runtime trajectory (authorized predicate → real subprocess
→ trusted observation → Elm qualification → `AgentRuntime` completion) is
preserved. Three authority boundaries around it were narrowed:

1. **Producer authenticity across resumption (W0).** A resumed observation now
   derives its authority from a producer-owned, frozen record keyed by the
   observation OBJECT — never from fields the caller supplies. Only an
   observation the producer minted, that is still `pending`, and whose
   invocation was started on the SAME `CommandJobManager` may be resumed; every
   identity (task, session, predicate, definition, subject, harness, invocation)
   is taken from that record.
2. **Demonstration admission (W1).** The qualification REQUIREMENT and the
   authorization of the ONE experimental predicate are now separate operator
   channels (`CLINEMM_TWL_EXECUTABLE_QUALIFICATION` vs
   `CLINEMM_TWL_QUALIFICATION_DEMONSTRATION`). The predicate is authorized only
   for the task and the subject root the operator explicitly authorized, at the
   authoritative identity boundary, in-process only. A requirement with no
   predicate authorization leaves the qualification **unproven** — never legacy.
3. **Exact-subject execution (W2).** The invocation no longer runs in the
   mutable workspace. The host materialises a fresh execution snapshot holding
   the staged subject, the staged oracle, the staged harness and a host-owned
   runner configuration, verifies the staged expectations against the authorized
   digests, and runs the invocation with the snapshot as its working directory
   and explicit `--root` / `--config` pins. The bytes that are hashed are the
   bytes that are executed; a model-supplied `vitest.config.ts`, `setupFiles` or
   `passWithNoTests` is no longer inside the execution closure.

## 2. Findings → disposition

| ID | Finding | Disposition |
| --- | --- | --- |
| F15 | Resumption mints authenticity without authenticating the base observation | **REPRODUCED (RED) and REPAIRED** — producer-owned record |
| F16 | Execution-time subject identity not established | **CLOSED (branch A)** — snapshot makes it structural |
| F17 | Failed revocation also blocks completion commits | **CONTAINED** — under the exact-subject contract a stale credit cannot survive as positive authority; the safety property (no qualified success) is asserted and passes |
| F12 | Predicate applicability inferred from workspace layout | **CLOSED** — explicit demonstration authorization bound to task + subject root |
| F14 | Storage trust boundary unresolved | **DECLARED, not claimed away** (see §5) |
| Native Elm gate | Not executed at the predecessor HEAD | **EXECUTED here**: 27 passed / 0 failed |
| LEAMAS metadata | Invalid gate-summary binding | untouched (P2, out of scope) |

## 3. Selected qualification contract (branch A)

```
QUALIFICATION_SCOPE      DEMONSTRATION
AUTHORIZED_PREDICATE_ID  eqi03.fixed-regression-suite.v1
EXECUTION_MODEL          bounded synchronous qualification (the production
                         completion-gate invocation); pending resumption retained
                         for the same-invocation capability, now authenticated
EXECUTION_INPUT_CLOSURE  staged subject + staged oracle + staged harness +
                         host-owned runner configuration
ISOLATION_BOUNDARY       host-created per-invocation snapshot under the installed
                         package's node_modules, removed after the invocation
RESIDUAL_ASSUMPTIONS     the installed runner package (resolved by the host from
                         node_modules) is trusted; no claim of resistance to a
                         same-privilege process that rewrites the toolchain
```

## 4. Legacy conservation

An ordinary task (no qualification requirement) does not enter any of the new
paths: the demonstration authorization is inactive without the requirement, the
completion-gate execution is a no-op, and the admission composition is unchanged.
`LEGACY_DEFAULT_CHANGED=NO`. Scheduler, stagnation policy, resource budget,
sandbox defaults and command permissions were not modified.

## 5. Deliberate scope limits

- The demonstration predicate is the ONE trusted predicate; there is no
  predicate registry, selection language or model-proposed command.
- Generic mutable-workspace qualification is NOT supported and remains
  unsupported by construction (no applicable root ⇒ `unavailable`).
- The model may write the SUBJECT (that is what is evaluated). The oracle,
  harness and runner configuration are host-owned and verified by digest, and
  the executed copies are the staged ones.
- Universal tamper resistance and same-privilege containment are not claimed.

## 6. Executable evidence

## 7. Terminal containment amendment (EQI-SC-01, GO_BOUNDED_CONTAINMENT_ONLY)

This section records the bounded correction applied on top of the COMMITTED
W0–W2 implementation. The demonstration predicate is accepted as an
EXPERIMENTAL architectural capability, not a production engineering
qualification oracle, and four containment defects in the committed version
were repaired.

1. **A boolean is not a profile.** The demonstration channel was a generic
   truthy switch, so any activation that set it obtained demonstration credit,
   in any runtime profile, against any subject. It is now the IDENTITY of one
   dedicated experimental profile (`experimental-demonstration`), resolved
   tri-state and fail-closed: absent ⇒ `none`; the exact identity ⇒ the profile;
   anything else — including `1` / `true` — ⇒ an EXPLICIT `none`. A generic
   request keeps its REQUIREMENT and obtains NO demonstration credit. The
   admission record carries the profile identity and the completion seam refuses
   unless that identity is still the dedicated one.
2. **A staging location is not a protection claim.** The predicate header
   claimed the model had "no surface" that could add, replace or read the
   snapshot's runner configuration. That is false: the snapshot is an ordinary
   directory the host process creates in a filesystem the model's own tools can
   write, and staging under the installed package directory changes nothing. The
   claim is removed and replaced by a typed, frozen
   `TWL_EXECUTION_CONTAINMENT_ASSURANCE`
   (`host_owned_unprotected`, `modelInaccessible: false`, establishes
   `exact_subject_execution`, explicitly does NOT establish
   `protected_execution` or `model_inaccessible_authority_storage`), bound into
   the definition digest. Because the required protection is unavailable,
   POSITIVE qualification is refused outside the dedicated experimental profile
   at the producer, before anything is staged or executed.
3. **A terminal observation cannot be edited before consumption.** The producer
   freezes the observation — and its nested subject identity, which a shallow
   freeze would have left writable — at mint, and the consumer derives every
   decision from the producer-owned frozen RECORD (projected from the record
   keyed by the observation object) rather than from caller-visible fields. A
   look-alike object that copies every field carries no authoritative metadata
   and is refused.
4. **One failed invalidation fails closed.** A failed
   `invalidate_qualification_evidence` (kernel refusal, failed commit or thrown
   error) left a stale PASSING authority in place and was only logged, so
   completion depended on every subsequent persistence operation also failing.
   The cause is now recorded per session and the completion gate denies positive
   completion on that single failure, releasing the denial only for a successful
   revocation, a fresh ACCEPTED authority for the current subject, or session
   disposal.

### Executed witnesses (final source state)

| Suite | Result |
| --- | --- |
| Focused containment file (`…scope-containment01.eqisc01.w1w2.test.ts`) | **12 / 12 passed** (SC-M1…M3, SC-W1/W2, SC-C1…C3, SC-O1/O2, SC-F1/F2) |
| Incumbent qualification corpus (`task-work-ledger.executable-qualification-*`) | **14 files / 68 tests passed** |
| Incumbent policy / telemetry / history suites touched by the rename | **6 files / 87 tests passed** |
| Canonical TypeScript typecheck (`bun run check-types`) | **exit 0** |
| Biome check on every changed file | **clean** |

Two incumbent witnesses were updated to the CORRECTED contract rather than
weakened. `…authority-closure01 C1` now asserts that the stale authority really
SURVIVES a failed revocation commit (`satisfied`) and that the gate denies with
"could not be revoked". `…producer-authenticity01 SC04` now asserts that
in-place mutation THROWS and that a look-alike carrying the substituted fields is
refused, so its original adversary (substituted metadata) is still exercised.

No new isolation platform, verifier framework, general predicate support,
reconnaissance programme, VSIX packaging or installation was introduced, and no
arbitrary software was qualified with the demonstration predicate.
