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

See `witness-results.txt` in this directory. Summary: F15 RED reproduced against
the predecessor producer and GREEN after the repair (4/4), W1/W2 scope witnesses
(4/4), the qualification corpus (16 files / 68 tests), the canonical Elm build
(identical kernel identity `923d4c36…`), native Elm tests (27/27) and the
canonical TypeScript typecheck.
