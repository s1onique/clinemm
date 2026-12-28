# MPS-04-C3 — I5 PARTIAL: model-level Dafny receipts only

**Status: PARTIAL. I5 is NOT qualified and NOT closed.**
`.factory/evidence/mps04-c3/I5.md` is deliberately NOT written: its done-when
markers `I5-FORMAL-EXECUTABLE-QUALIFICATION|EXACT-SUBJECT-QUALIFIED` require the
full mandatory qualification (F01–F07 verify+audit on the ACT-owned targets,
M01–M08 semantic mutants, native executable correspondence with an independent
oracle over the REAL I1–I4 path, the E01–E12 production-seam suite and the
exact-subject source gates). None of that exists yet, and most of it is
impossible until the connected vertical slice exists (I2b wiring and I3 are not
implemented).

## Receipts actually obtained in this tranche

Target: `tools/formal-verification/verification/mps04.skill-exposure-accounting.dfy`
(the MPS-04 bounded observation/accounting model; scope declared in its header).

Tool: `/run/current-system/sw/bin/dafny` (present on PATH).

1. `dafny verify tools/formal-verification/verification/mps04.skill-exposure-accounting.dfy`
   → **exit 0**, output: `Dafny program verifier finished with 25 verified, 0 errors`
   (job `cmd_my6xrkf4df1lw88n`). Note: the harness additionally emitted a
   `[toolchain-diagnostic] outcome=CONTAINMENT_UNAVAILABLE` notice for this
   command; the Dafny process itself reported exit 0 with 25 verified / 0 errors.
2. `dafny audit tools/formal-verification/verification/mps04.skill-exposure-accounting.dfy`
   → exit 0, output: `Dafny auditor completed with 0 findings` (job
   `cmd_my6xrkf4lhpe0pim`).

These corroborate the historical 25/0 proof and zero audit finding. They are
NOT C3 qualification: the historical result was explicitly not C3 evidence, and
this re-run is on the CURRENT model file, which predates the I4c per-event
bounded-accounting repair (saturating omission counter, bounded per-event
traversal, validate-before-key). F01–F07 must be re-established on a model that
matches the qualified source.

## Honest gaps (why I5 cannot be closed now)

- **F01–F07 verify AND audit** are done only for the single existing target as
  it stands; the ACT-owned target/harness set driven by the actual F01–F07
  obligations has not been derived from the current source (including the I4c
  bounded-accounting change) and is not receipted.
- **M01–M08 semantic mutants**: none created, none executed.
- **Native executable correspondence**: no independent oracle, no compiled
  Dafny harness over registered concrete cases, no comparison against the real
  I1–I4 producer/receipt path. It CANNOT be built on a simulator; the contract
  requires the actual connected path.
- **E01–E12 production-seam suite**: not assembled; E02/E03/E05/E06/E07/E09/E10/
  E12 all depend on routes not yet implemented.
- **Exact-subject gates**: not run; FINAL_HEAD/FINAL_TREE not captured; subject
  is not stable (implementation still advancing).
- **Blocking implementation dependencies (not I5's to fix):**
  - `I2-final-submission-witness` / `I2b-submission-wiring-and-witness`: the
    production wiring from the runtime `onProviderSubmission` observation to
    `recordSkillExposureSubmission` and the ScriptedModel production-seam
    witness are not implemented, so any structured report would show zero
    exposed versions for every scope.
  - `I3-terminal-structured-report`: the terminal cut/freeze and structured
    report publication is not implemented, so there is no host terminal receipt
    to correspond against.
  - `I4-receiving-copy-routes`: remaining routes (hub receiving composition,
    trusted user-only slash expansion, model-facing catalogue vs trusted
    discovery, slash pass-through non-double-count), failed/cancelled receiving
    and history restore remain open.
  - `extension-typecheck`: blocked on the untracked/gitignored `@cline/core`
    dist lagging committed source.
