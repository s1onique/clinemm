# ACT-CLINEMM-DEV-02A-C3 — fix-forward delivery record

```text
ACT_ID=ACT-CLINEMM-DEV-02A-C3
PARENT_ACT=ACT-CLINEMM-DEV-02A-C2
ROOT_ACT=ACT-CLINEMM-DEV-02A
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
DISPOSITION=D2_INDIVIDUAL_OBLIGATION_EXECUTABLE_JOURNEY_PARTIAL

ENTRY_HEAD=ba995fa32bb59479c6d502e814de56ffef58779c
ENTRY_TREE=a3c4efd5a64ef446a07c3f0eaf2ca134634ba8c4
```

## 1. What was established

The production-seam journey is real: two independently authorized executable
predicates execute against real committed fixtures through the real
`CommandJobManager`, produce two real bound receipts from two different command
jobs, are consumed by the incumbent settlement authority, and settle as two
independent Elm `verified` obligations. A third, semantic obligation is attested
through `attest_semantic_completion` and reaches `attested`. Counted from the
committed model: 3 obligations, 2 verified (both non-root), 1 attested (root),
0 outstanding.

`ENTRY_PRODUCER_DISCRIMINATOR=H4_PREDICATE_RESOLVED_BUT_DISPATCH_UNREACHABLE`
was **not** a production defect. The cause was a stale gitignored kernel
artifact: `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js` (dated
Dec 13) had no `executable_verification` in its assurance vocabulary, and its
`Decode.oneOf` fallback silently rewrote the class to `host_verification`, which
is why every downstream predicate looked unresolvable. The three candidate
production edits made while diagnosing this were **reverted**; with the kernel
rebuilt from source (`sha256 fc5308ac...f91751`) the unmodified production code
settles the fixture. `PRODUCER_CORRECTION=none` — the counterevidence is
retained rather than converted into an unnecessary change.

## 2. What was corrected

`session-host.ts` (the only production file changed) carries two reproduced
durable-authority repairs, each reproduced before the change:

- **F18** — an undecodable authorization record was read as an ABSENT one, so the
  trusted authorization set silently shrank. `durableAuthorizedObligationIds` now
  returns a discriminated result (`known` / `enumeration_unavailable` /
  `record_invalid`) and activation refuses outright unless the complete intended
  authority can be established. An unreadable authority is never evidence of an
  empty one.
- **F20** — `scope.startsWith(`${sessionId}.`)` admitted `${sessionId}.nested`,
  a record belonging to another namespace. `ownsExecutableObligationRecordScope`
  now enforces exact canonical scope.

F19 (incomplete persistence of the intended mandatory set) and F21 (task-level
requirement coupling) were established by execution and are conserved: neither
silently reduces authority, and F21's coupling is documented as intentional
fail-closed rather than loosened to make a fixture pass.

## 3. What FAILED — C3-G10

`C3-G10_POSITIVE_COMPLETION=FAIL`, and this is the ACT's load-bearing finding.

`evaluateCompletion()` on the fully settled workload returns coordinator
`kind=not_persisted` — which is **not** evidence of success. `not_persisted` is
the coordinator's label for "this evaluation required no durable mutation", and
it is the SAME label for a hold and for an authorization. The decision is the
kernel **effect**:

```text
positive workload  -> {kind: hold_parent_completion, reason: executable_qualification_unproven,
                      hold: executable_qualification_unproven, count: 0}
PC4 control        -> {kind: authorize_parent_completion}            (commits)
```

So a workload with 2 verified executable obligations, 1 attested semantic root
and 0 outstanding items is still **not** permitted to complete, because
`qualificationRequirement=executable_qualification_required` with
`qualificationEvidence=null`. Obligation-level executable settlement does not
discharge the task-level executable qualification requirement. That is F21
reaching the completion boundary, and it is reported as a failure of the
completion gate rather than redefined into a characterization-only gate.

This also closes the ambiguity that blocked C3: the earlier `not_persisted`
observation established nothing on its own, and any earlier claim resting on it
is **narrowed** by this evidence.

## 4. Oracle discrimination (independent, not a digest comparison)

| Subject | O1 | O2 | result |
| --- | --- | --- | --- |
| correct implementation | pass | pass | both verified |
| O1-specific defect | fail | pass | O1 unverified, O2 verified |
| O2-specific defect | pass | fail | O1 verified, O2 unverified |
| both defective | fail | fail | neither verified |

Plus execution failure (a genuine executed FAIL, never a pass) and unavailable
evidence (no executed receipt, no credit). Trusted oracle bytes were never
mutated to manufacture a false proposition; only isolated committed
implementation subjects advanced.

## 5. Executed evidence

```text
adversarial corpus (A01-A15 + PC1-PC4)   Tests 19 passed (19)
combined roster, 7 suites                Test Files 7 passed (7) / Tests 95 passed (95)
positive journey                         7 passed (7)
durable conservation                     6 passed (6)
canonical typecheck (bun x tsc --noEmit) exit 0 (twice: before and after the final test edits)
```

Reproduce with:

```bash
cd apps/vscode
bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.deterministic-execution-verification02a.dev02a-c3.adversarial.test.ts
```

## 6. Limitations, honestly classified

```text
C3_MANDATORY_GATES_TOTAL=23  PASS=20  FAIL=1 (C3-G10)  PARTIAL=2  NOT_EXECUTED=0
PRETEST_COMPILATION=NOT_RETESTED   (a passing canonical typecheck is not evidence that a
                                    different test-compilation command passes)
FULL_BUILD_RESULT=NOT_RUN
ORDINARY_PRODUCT_CALLER_REACHABILITY=SOURCE_LEVEL_ONLY
                                   (a fixture invoking the real attach seam proves source
                                    integration, not ordinary product adoption)
AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR
FULL_DEV_02A_AGGREGATE_QUALIFICATION=PENDING_C4
FULL_HISTORICAL_REGRESSION_REHABILITATION=PENDING_C4
ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED
PREDECESSOR_BASELINE_ATTRIBUTION_GAP  baseline roster first executed only after the C3
                                      edits already existed in the working tree
VSIX_PACKAGED=false  EXTENSION_INSTALLED=false  GUI_LAUNCHED=false
```

The compiled kernel is gitignored and is **not** part of the delivery. Any
packaging path that stages `vendor/*.js` without rebuilding would ship the stale
silent-downgrade decoder; this is recorded as an operator-only packaging
concern, not repaired here (packaging requires explicit operator instruction).

`NEXT_RECOMMENDED_ACT`: establish the task-level executable qualification
authority for the positive workload (or an explicit, authorized discharge path),
which is what C3-G10 requires — then re-execute this fixture and the adversarial
corpus unchanged.

