# ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 — Upstream integration report

**Terminal disposition: `INTEGRATION_QUALIFIED`**

This is the SUCCESSOR integration record. It does not rewrite the original
qualification: the historical report (`REPORT.md`) and its evidence bytes stay
bound to their original subject identity `f5f96fc0c835e97d417a08c62a8ee47152bbda23`.

| | |
|---|---|
| Upstream (discovered) | `bb432eaec` (`origin/main`) |
| Merge base (discovered) | `c5f5a7c84edbcca9a2db985a662889eeb3c166db` |
| Local-only commits (discovered) | `55924c382`, `e0f7c6d4e`, `f5f96fc0c` |
| Integration branch | `integration/appverif-02-correction01-upstream-sync` |
| Integrated SUBJECT_HEAD | `dcc53cb977c1b70743badf383540a365b5cdd860` |
| Original qualified subject (preserved) | `f5f96fc0c835e97d417a08c62a8ee47152bbda23` (`evidence/appverif-02-correction01-subject`) |
| Pre-integration local HEAD (preserved) | `55924c3828d0` (`backup/appverif-02-correction01-local-head`) |

## 1. The actual upstream delta

`origin/main` advanced from `c5f5a7c84` to `bb432eaec` (16 upstream-only
commits). The delta comprises:

- the source-qualification closure workstream (canonical ACT record, the
  `FWL-SOURCE-QUALIFICATION-CANONICAL-GATE-BINDING` decision, and the retirement
  of a typecheck bypass);
- the abort-origin workstream (containment authorization gate, abort-origin
  classification at the turn-ownership boundary, abort-origin carry through the
  incident-export boundary, and its regression witnesses);
- a packaging fix (five unused imports removed, lint failure made fatal);
- documentation/evidence artifacts for the above.

**Upstream did NOT independently implement the completion-authority
correction.** Upstream changed neither `apps/vscode/src/dev/verify-clinemm/connected-journey.ts`,
nor `apps/vscode/src/dev/verify-clinemm/identity.ts`, nor the task-work-ledger
session host. Its only touch of the shared connected-journey test was a
formatting / import-order reflow, so the conflict was **textual only**. Upstream's
new authority-witness and abort-origin witnesses are **additional legitimate
witnesses**, not equivalents of the correction.

## 2. Conflict resolution

The single conflicted path was
`apps/vscode/src/dev/verify-clinemm/__tests__/verify-clinemm.connected-journey.test.ts`.
It was **not** resolved by selecting either side wholesale. The resolution
combines both sides' import sets: the upstream reformatted import ordering plus
the correction's `connectedJourneyArtifactMarkers` and the identity imports
(`extensionVersion`, `repositoryHead`, `sdkBuildDigest`, `twlKernelDigest`).

Reconciliation used a temporary integration branch created from `origin/main`,
merged with an explicit merge commit (repository policy permits merge commits:
105 merges in the last 200 upstream commits). Conservation was verified
mechanically: no upstream-changed file and no local-changed file is absent from
the merged tree, upstream's abort-origin additions are present, and
`origin/main` is an ancestor of the integrated subject.

## 3. W2 — the bounded preflight

Upstream fixed none of the four remaining source-review findings, so all four
were closed in the existing shared verification code — no new verifier
abstraction and no expansion of the verification framework:

1. **Missing cleanup evidence is no longer read as successful cleanup.** The
   cleanup record is required; an absent record yields a `MISSING_OBSERVABLE`
   failure.
2. **A missing required SDK / Elm TWL build digest can no longer satisfy
   identity equality merely because both sides are null.** A null digest on
   either side now yields `MISSING_OBSERVABLE`.
3. **Invocation namespaces are exclusively created**, never silently adopted or
   overwritten: an existing namespace is refused outright.
4. **The command-status terminal state and exit code must agree with the
   recorded command outcome**; disagreement yields `CONTRADICTION`.

Narrow negative witnesses were added to the existing completion-authority
witness file (C7.2, C8.1, C8.2, C9.1, C9.2, C10.1), each built from the
existing qualified primitives (the live record plus a synthetic mutation).

## 4. The qualification (bound to SUBJECT_HEAD `dcc53cb97`)

| Gate | Result |
|---|---|
| Whole `verify-clinemm` configuration (incl. upstream's authority-witness additions) | **5 files / 66 tests passed** |
| Completion-authority witnesses (`verify-clinemm.completion-authority.test.ts`) | 14 passed |
| Connected-journey witnesses (`verify-clinemm.connected-journey.test.ts`) | 14 passed |
| Connected production bridge witness (`vitest.config.c2-4-c-bridge.ts`, TWL connected witness) | 4 passed |
| TWL production-runtime / production-lifecycle-closure witnesses | 22 passed |
| Upstream abort-origin regression witnesses (apps/vscode + sdk/packages/core) | 14 + 3 passed |
| Typecheck (`bun run check-types`, apps/vscode) | no diagnostics (`EXIT=0`) |
| Feature-map consistency check | `OK (3 features, 3 ids)` |
| Git diff check (`git diff --check`) | clean |
| Leamas ledger validation | `ledger validation PASSED` |

The SDK was rebuilt (`bun run build:sdk`) so the SDK build identity is bound to
the integrated source; the Elm TWL kernel digest
(`5af24ffa32d46ec05053b951897b2bb051fcfa9f449d7e7289a36b701e8bc1b9`) is the
kernel the run actually loaded.

## 5. The positive behavioural receipt

Read from the executed record
`evidence/integration/j1-invocation/connected.j1-invocation.evidence.json`
(a `REAL_PRODUCTION_SEAM` observation, not the legacy invalid gate summary):

| Property | Observed |
|---|---|
| `runtimeStatus` | `completed` |
| `completionHeld` | `false` |
| `completionAccepted` | `true` |
| hold witnessed at the model boundary | `true` (`holdLedgerState`: root `in_progress`, child `verified`, outstanding `["root"]`) |
| root state (durable) | `attested` |
| child state (durable) | `verified` |
| durable status | `terminal` |
| disposition | `completed` |
| reason | `parent_completion_authorized` |
| durable snapshot digest | recorded `dbbbe96b…fb15` = actual file digest `dbbbe96b…fb15` |
| source head in the record | `dcc53cb977c1b70743badf383540a365b5cdd860` |

## 6. Preservation

- The original qualification at `f5f96fc0c` remains historical evidence; its
  report, hashes and receipt identities were not rewritten.
- `evidence/appverif-02-correction01-subject` retains the qualified subject;
  `backup/appverif-02-correction01-local-head` retains the pre-integration
  local publication head.
- The protected stash refs were inventoried and left untouched; no stash
  operation was performed.
