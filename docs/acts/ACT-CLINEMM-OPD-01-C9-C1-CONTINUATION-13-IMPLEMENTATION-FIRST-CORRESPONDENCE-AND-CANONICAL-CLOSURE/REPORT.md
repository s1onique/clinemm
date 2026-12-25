# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 — implementation-first correspondence (partial)

Date: 2026-12-25
Disposition: **D2 — OPD01_C9_C1_CONTINUATION13_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED**
Classification: qualification only. **PRODUCTION_DELTA=NONE.**
Root attestation: **NOT attested** (D2 forbids root attestation).

## 1. Entry custody

Entry subject (observed): `HEAD b9a689feb657c878d8055980d0b91cbf23d11eb6`,
`TREE 28b610f59e9f59085cfd06071b8e1d69120dfd8b`, branch `main`,
origin `git@github.com:s1onique/clinemm.git`, `git status` clean.
Protected stash `SEP01-baseline-vscode` and the four inherited prunable worktrees
preserved untouched. All nine ACT-declared critical input SHA-256 identities
matched exactly (`evidence/c13-w1-custody.log`, `evidence/c13-w1-identities.log`).
No historical commit was rewritten and no predecessor evidence was edited.

## 2. MILESTONE 1 — the four missing corrected comparisons (delivered)

Gap closed inside the incumbent C11 witness (the one authorized C13 successor
change): `apps/vscode/src/sdk/__tests__/opd01c9c1c11.ordinary-q5-correspondence.test.ts`.
Input blob sha256 `494e4981a41e52849130d33ee8aef0f4bcb830aecd28333546dea90a01420859`
is retained in Git history; the historical bytes were not copied into a new
testbed.

Implemented:

1. `F6_3_DEPOSIT_INTERRUPTED` (A2b) added to the corrected roster.
2. `F6_10_SUPERSEDE_GENERATION` (A2d) added to the corrected roster. A2b and
   A2d observations are kept in **separate trace maps** (`traces[scenario]`),
   so a shared generic row id can never overwrite another trace.
3. `runOrdinaryQ5Scenario()` now takes a REAL pre/post boundary snapshot at the
   retain call and records `F6_8C_RETAIN_ORDINARY_BLOCKER`.
4. The same function takes a REAL pre/post snapshot at the repeat
   re-evaluation and records `F6_8B_DUPLICATE_RELEASE_NOOP`.
5. The six pre-existing corrected comparisons are conserved, and row identity /
   cardinality are consolidated into ONE strict roster of ten
   (`C11_CORRECTED_ROSTER`). An entry counts only when the real observed row and
   the compiled expected row both exist, both validate against an independent
   mandated-field schema, the comparator actually executes, and it passes.

The comparator compares the 13 load-bearing fields, the real pre/post phase /
marker / cause, and the **stamp no-write/change relation** — the model `stamp`
is the C8/C10 raw publication stamp while production `seq` is the shared minter
sequence, so the two integers are never equated; the relation is compared against
the publications the production tracker actually committed inside the step, with
`seq` recorded as raw evidence (monotonicity and advance-on-release asserted).

Expected rows come from a FRESH compiled oracle receipt supplied at run time
(`OPD01C9C1C13_C11_RECEIPT`), produced by a gate-owned driver
(`tools/formal-verification/verification/opd01c9c1c13.c11-oracle-receipt.sh`)
that builds into a fresh private scratch and runs Node with the incumbent
`NODE_PATH` resolution. Absent / stale / mismatched input fails closed; there is
no fallback to a global scratch path or to the committed fixture. The committed
C11 fixture is a conservation diagnostic only.

### 2.1 The preserved RED and the one bounded correction

The first corrected run produced a genuine, preserved RED: 10 compared, 8 passed.

```
C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED.postCause expected "unavailable" observed "execution_stagnation_exhausted"
C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED.preCause          expected "unavailable" observed "execution_stagnation_exhausted"
C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED.postCause         expected "unavailable" observed "execution_stagnation_exhausted"
```

Cause and `ReleaseContext` are **free model inputs**. The frozen C11 harness
instantiated the release cause as `C3.Unavailable` for every release row, while
the REAL production release writer
(`session-event-turn-complete-interrupted-resumable`) commits the interrupted
terminal's own cause — observed at the real seam as
`execution_stagnation_exhausted`. A free constant standing in for an observed
input is not a correspondence, so ONE bounded qualification-model correction was
made, in a **versioned C13 successor harness**
(`tools/formal-verification/verification/opd01c9c1c13.harness.dfy`, sha256
`6a8ded5598f80036a5ea3c5caba663d068a073b439dc19b0898a8a0fd59e8cc4`):
`ObservedInterruptedReleaseCause := C3.StagnationExhausted` is projected into the
interrupted-release input. Nothing else changed; the frozen C10 model
(`090c498e…`) and the frozen C11 harness (`92abb3a4…`) are byte-unchanged. The
three differing fields are declared explicitly in the comparator
(`C13_DECLARED_CAUSE_CORRECTION`); any other divergence from the C11 fixture is
a conservation problem.

This is a qualification-model input-projection defect, **not** a production P0:
production behaviour (preserving the interruption cause on a resumable release)
is legitimate.

### 2.2 Milestone 1 result (final bytes)

Fresh C13 oracle: `dafny build --target:js` exit 0, Node exit 0, compiled JS
sha256 `d250bd9758d6d33e7c4eb4cbdb8e71b77fb04e4a3c56ee105a57e8e122bc59c6`
(172818 bytes), 10 rows emitted. Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3 in the
pinned nix shell, `observed NODE_PATH=<repo>/tools/formal-verification/node_modules`.

```
OPD01C9C1C13_ROSTER={"required":10,"executed":10,"compared":10,"passed":10,"skipped":0,
                     "duplicateIds":[],"duplicateObservations":[],"extraOracleIds":[]}
OPD01C9C1C13_MISMATCHES=[]
OPD01C9C1C13_MALFORMED=[]
Tests  1 passed | 55 skipped (56)   ROSTER_EXIT=0
```

Evidence: `evidence/c13-w1-strict-roster-green.log`,
`evidence/c13-w1-oracle-receipt.json`,
`evidence/c13-w1-oracle-raw-stdout.txt`,
`evidence/c13-w1-oracle-build-run.log`. The RED transcript is preserved in
`evidence/c13-w1-strict-roster-red-transcript.md` with honest classification:
the raw RED log file was removed by a scratch reset and the text is transcribed
from the session output of that run.

Lint / diff: targeted Biome check on the changed qualification TS reports **zero
error diagnostics**; `git diff --check` exit 0.

## 3. NOT delivered — exact reopen

Milestones 2, 3 and 4 are **not** delivered and no claim is made about them:

- remaining real-seam F1/F3/F4/F5/F6/P1 discriminators and the writer-based
  publication classifier, the inherited F2 conservation, the F6 completion
  barrier roster;
- the fresh mandatory `dafny verify` **and** `dafny audit` of the final closure,
  final compiled-oracle identity binding (transitive include closure, roster,
  driver, toolchain), and the M1/M2/M3/M4 + inherited mutant revalidation with
  restore;
- the corruption controls (stale source/JS/receipt, raw-parsed divergence,
  rowOrder, extra/missing/unknown/duplicate/partial/skipped) and restore GREEN;
- the canonical scoped native VTK receipt for
  `opd01-canonical-adversarial-gate` with `gate/kernels.ts::OPD_TARGET`
  extension, and the affected bound-CQ exact-source renewal (the OPD native
  scope binding remains deliberately **UNBOUND**);
- the two host gates (`bun factory/scripts/check-repository-hygiene.ts`,
  `cd apps/vscode && bunx tsc --noEmit`) — deliberately NOT consumed while
  engineering work remains;
- ledger settlement of the ACT.

Next smallest exact reopen: extend the same strict-roster comparator to the
Milestone-2 real-seam discriminators (starting with the writer-based publication
classifier and the F6 completion-barrier roster), then the final verify+audit
closure.

Artifact qualification: NOT_EXECUTED_OPERATOR_OWNED.
Live qualification: PENDING_OPERATOR.
No VSIX, packaging, installation, push or live validation was performed.

