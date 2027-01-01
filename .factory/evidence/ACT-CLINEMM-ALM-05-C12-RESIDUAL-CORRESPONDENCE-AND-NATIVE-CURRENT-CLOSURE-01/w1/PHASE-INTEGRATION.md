# ACT-CLINEMM-ALM-05-C12 — W1b EXECUTABLE PHASE DRIVER / PRODUCER INTEGRATION

## 1. What C11 carried (not claimed fresh by C12)

C11 made the observation producer an **ordered child** of the registered
`CORRESPONDENCE_WITNESS` phase (before the witness), supplied the qualifying-commit
model blob to the content reader, and replaced `complete: rowCount > 0` with exact
required-cell coverage over a roster derived from the frozen manifest. Those
changes are in place and were re-observed unmodified in this session
(`git diff 30b6a8cd7 HEAD` shows `alm05.composed.driver.ts`,
`alm05.observation.producer.ts`, `alm05.correspondence.manifest.ts` and
`alm05.correspondence.collectors.ts` **unchanged** relative to the C11
pre-checkpoint commit).

C11 also recorded that the individually enumerated refusals
**one-row / no-test / nonzero-child / stale-run** were *not each executed*.
That is the gap W1b closes.

## 2. Measured gap

The producer's coverage predicate (`missingCells` / `duplicateCells` /
`foreignCells` / `provenanceDefects` / `complete`) was **inline inside `main()`**,
so the required adversaries could not be driven against the real predicate —
only against a restatement of it. Restating a predicate in a test is not a
witness of the production decision.

## 3. Bounded change (qualification plumbing only, behaviour unchanged)

`tools/formal-verification/verification/alm05.observation.producer.ts`:
the coverage block is **extracted verbatim** into an exported
`deriveAlm05ObservationCoverage(input)` and `main()` now calls it. The call site
keeps the identical field population of the summary (`observationsSha256`,
`observationRowCount`, `requiredRowCount`, `observedCellCount`, `missingCells`,
`duplicateCells`, `foreignCells`, `provenanceDefects`, `complete`) and the
identical `return summary.complete ? 0 : 1`. No refusal was relaxed, no
threshold changed, no default invented, no new argument or override added, and
the WITNESS_ROSTER is untouched (still 16 children).

## 4. W1b controls now executed (all GREEN, cwd = repo root, bun 1.4.4)

`tools/formal-verification/status/alm05.observation.producer.test.ts` — **13
pass / 0 fail, 33 expect**. The required roster is DERIVED from the frozen
manifest (`ALM05_CORRESPONDENCE_KEYS`, arms R and T), so the expectation cannot
drift from the contract.

| Adversary (ACT list) | Observed |
| --- | --- |
| one-row / truncated observation stream | `rowCount === 1`, `missingCells.length === required − 1`, `complete === false` |
| zero-discovery child (exit 0, no rows) | `rowCount === 0`, every required cell missing, `complete === false` |
| failed child (nonzero exit, plausible output) | `missingCells === []` yet `complete === false` |
| omitted required Q05 emission | `missingCells === ["R:Q05"]` — named, not merely counted |
| foreign occurrence | `foreignCells === ["R:Q99"]` |
| duplicate occurrence | `duplicateCells === ["<cell>:2"]` |
| stale run / stale source binding | `provenanceDefects` carries `STALE_RUN` and `SOURCE_MISMATCH`, `complete === false` |
| **adjacent complete positive** | exact required coverage ⇒ `complete === true` (the SAME predicate accepts it) |
| absent phase artifact | witness refuses `missing input` when the producer produced NO observation artifact, and when the oracle artifact is absent even with observations present |
| stale output from a previous successful run | producer refuses to REUSE an invocation root that already holds `observations.jsonl` (exit 2, `refusing to reuse`) |
| stale-run observation artifact | witness refuses an observation artifact from a DIFFERENT run (exit 1) |
| no implicit invocation root | producer refuses missing required arguments (exit 2, `usage:`) |

Driver-level controls re-observed GREEN in
`tools/formal-verification/verification/alm05.composed.driver.test.ts` (8 pass):
the production roster declares ALL FIVE phases with real pinned children; the
five ordered phases execute as child processes and capture artifacts + digests;
a phase whose child roster is UNDEFINED fails closed (never skipped, never PASS);
a declared child that did NOT write its artifact fails closed on MISSING; a
NON-ZERO child exit fails the phase and records its direct exit; an EMPTY child
output is refused as an artifact; a child that never executed (missing tool) is
NOT a phase execution; oracle subkeys are DERIVED from the actual artifact
content.

## 5. Not established (honest limits)

- The **full five-phase driver** still cannot run end-to-end on this host: the
  `MODEL_VERIFY_AUDIT` phase needs the pinned devShell, which is refused by the
  readonly Nix fetcher cache (see `w2/` and the `c12-toolchain` blocker). The
  child jobs used here are deterministic unit-controlled children; the genuine
  selected campaign remains a W6 obligation.
- No accepted receipt or index publication was produced by any of these
  controls, and none may be: every fixture is explicitly synthetic.
- No production behaviour was changed; the only source edit is the extraction
  of the existing predicate.
