# terminal-report.md

ACT: ACT-CLINEMM-AA-05-31-C1-GENERIC-PREREQUISITE-VERIFICATION-COMPOSITION-CLOSURE-01
DISPOSITION: D1 AA05_31_C1_GENERIC_PREREQUISITE_VERIFICATION_COMPOSITION_SOURCE_QUALIFIED
Scope: bounded SOURCE qualification only. PRODUCTION_DELTA=NONE.

## Subject

- ENTRY HEAD `bb485e2836908c43c93d9c4431916e53f0d28ad3` / tree `3fda9332bcb69772cabb9df26f3db0368aa2d72c`
- Qualifying/FINAL HEAD and tree are recorded by the commit that carries this file;
  no predicted hash is asserted here.
- CUSTODY: no tracked/staged dirt at entry; the protected `stash@{0}
  SEP01-baseline-vscode` and the prunable `/private/tmp` worktrees were not
  touched; no merge/rebase in progress; no push/fetch/reset/merge/switch/stash.

## What this ACT adds (additive only)

- `apps/vscode/src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts`
  — the composed witness (29 cases) driving the REAL operator-authorized
  verification producer → the REAL trusted host observation provider → the REAL
  registered `run_commands` consumer through the ordinary runtime construction.
- `tools/formal-verification/verification/aa0531c1.generic-prerequisite-verification-composition.dfy`
  — the additive successor model (G1..G6), IMPORTING the frozen parent model.
- `tools/formal-verification/verification/aa0531c1.correspondence-harness.dfy`
  — the compiled oracle (`dafny run --target:py`).
- `.factory/evidence/ACT-CLINEMM-AA-05-31-C1-.../` — this sealed evidence:
  `w0/` custody+roster+schema, `w1/` fresh witness log and literal measured rows,
  `w2/` verify/audit/mutant records, `w3/` compiled oracle rows, observed rows,
  strict comparator and receipt, `w4/` exact-subject gate logs, `SHA256SUMS`.

No production file, no existing test, no predecessor model/harness/evidence byte
and no corpus ledger byte is modified (whole-diff proof in the commit evidence).

## Measurement contract as executed

- The producer's REAL fixed-check `execFile` boundary is used. The positive case
  genuinely spawns; a TEST-ONLY call-through recorder captures `{tool, argv,
  shell}` and then delegates to the real `execFile`.
- A per-identity launch sentinel is written BY the fixture script itself, so the
  fixture-start count is an independent child-start count, not a function-call
  count.
- `attempted` = counted real child-process calls for that identity (a genuine
  ENOENT is 1 attempt / 0 start). `started` = the sentinel count.
  `acceptedDelta` = the delta of the provider's offered-observation count.
- Child environment is `{ PATH: <fixtureDir> }` only — no inherited host search
  path, no real installation consulted.
- Readiness is parsed from the readiness line the REAL consumer delivers; the
  ordinary terminal fixture reports its OWN exit code (127) separately.
- Positive fixture observations are SOURCE / REAL-PRODUCTION-SEAM fixture
  evidence only — never actual installed-host readiness.

## Real producer -> provider -> consumer roster (literal measured counts)

29/29 mandatory direct cases matched the compiled oracle field-for-field
(234 compared fields = 27 keys x 8 fields + 2 keys x 9 fields). Literal measured
rows are in `w3/observed-rows.txt`; the oracle's independently derived rows are in
`w3/oracle-rows.txt`. Representative measured values:

| case | outcome | recorded | attempted | started | acceptedDelta | readiness / reason |
| --- | --- | --- | --- | --- | --- | --- |
| p1-authorized-positive | VERIFIED_AVAILABLE | true | 1 | 1 | 1 | KNOWN_AVAILABLE / TRUSTED_OBSERVATION_OBSERVED_AVAILABLE (ordinaryExit=127) |
| p1-independent-identity (nix) | VERIFIED_AVAILABLE | true | 1 | 1 | 1 | KNOWN_AVAILABLE |
| p2-absence-isolated | OBSERVED_UNAVAILABLE | true | 1 | 0 | 1 | KNOWN_UNAVAILABLE / TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE |
| p2-exit0-missing-identity | VERIFICATION_INCONCLUSIVE / identity_evidence_missing | false | 1 | 1 | 0 | UNKNOWN / NO_TRUSTED_OBSERVATION |
| p2-nonzero-failed | VERIFICATION_FAILED / invocation_failed | false | 1 | 1 | 0 | UNKNOWN |
| p2-timeout | VERIFICATION_INCONCLUSIVE / invocation_timed_out | false | 1 | 1 | 0 | UNKNOWN |
| p2-preaborted | VERIFICATION_INCONCLUSIVE / aborted | false | 0 | 0 | 0 | UNKNOWN |
| p3-forged-capability | VERIFICATION_REFUSED / authorization_missing | false | 0 | 0 | 0 | UNKNOWN |
| p3-untrusted-workspace | VERIFICATION_REFUSED / workspace_not_trusted | false | 0 | 0 | 0 | UNKNOWN |
| p3-undefined-trust | VERIFICATION_REFUSED / workspace_not_trusted | false | 0 | 0 | 0 | UNKNOWN |
| p3-context-changed | VERIFICATION_REFUSED / context_changed | false | 0 | 0 | 0 | UNKNOWN |
| p3-provider-disposed | VERIFICATION_REFUSED / provider_disposed | false | 0 | 0 | 0 | UNKNOWN |
| p3-unknown-identity (rm) | VERIFICATION_REFUSED / unknown_tool_identity | false | 0 | 0 | 0 | NOT_APPLICABLE / not_in_consumer_request |
| p3-subset-excludes-identity | OMITTED_FROM_ROSTER / omitted_from_roster | false | 0 | 0 | 0 | UNKNOWN / NO_TRUSTED_OBSERVATION |
| p3-authorized-positive-control | VERIFIED_AVAILABLE | true | 1 | 1 | 1 | KNOWN_AVAILABLE |
| p4-wrong-environment | VERIFIED_AVAILABLE | true | 1 | 1 | 1 | UNKNOWN / WRONG_ENVIRONMENT |
| p4-wrong-tool | VERIFIED_AVAILABLE | true | 1 | 1 | 1 | UNKNOWN / WRONG_TOOL |
| p4-stale-receipt | VERIFIED_AVAILABLE | true | 1 | 1 | 1 | UNKNOWN / STALE_OBSERVATION |
| p4-revoked-owner | VERIFIED_AVAILABLE | true | 1 | 1 | 1 | UNKNOWN / NO_TRUSTED_OBSERVATION |
| p4-config-revision-changed | VERIFIED_AVAILABLE | true | 1 | 1 | 1 | UNKNOWN / NO_TRUSTED_OBSERVATION |
| p4-read-no-new-launch | NOT_APPLICABLE | false | 0 | 0 | 0 | KNOWN_AVAILABLE (prior receipt, no new launch) |
| p5-construction-no-launch | NOT_APPLICABLE | false | 0 | 0 | 0 | UNKNOWN |
| p5-status-read-no-launch | NOT_APPLICABLE | false | 0 | 0 | 0 | UNKNOWN (one operator next step) |
| p5-unrelated-failing-command | NOT_APPLICABLE | false | 0 | 0 | 0 | UNKNOWN (ordinary command exit 127 conserved) |
| p5-readiness-not-admission | VERIFIED_AVAILABLE | true | 1 | 1 | 1 | KNOWN_AVAILABLE (ordinaryExit=127 unchanged) |
| p6-positive-counters | VERIFIED_AVAILABLE | true | 1 | 1 | 1 | KNOWN_AVAILABLE |
| p6-refusal-counters | VERIFICATION_REFUSED / workspace_not_trusted | false | 0 | 0 | 0 | UNKNOWN |
| p6-absence-counters | OBSERVED_UNAVAILABLE | true | 1 | 0 | 1 | KNOWN_UNAVAILABLE |
| p6-repeat-read-conserved | NOT_APPLICABLE | false | 0 | 0 | 0 | KNOWN_AVAILABLE (counters conserved) |

Structural / fixture / MODEL_ONLY distinction: all 29 rows above are
REAL-PRODUCTION-SEAM fixture observations (the producer, the provider and the
consumer are the real production modules). The 6 `m-*` keys are MODEL_ONLY: they
are derived by the model only, never emitted by the witness, and are counted
separately (they satisfy no mandatory case).

## W2 — G1..G6 verification, audit and semantic mutants

- `dafny verify` on the successor model (pinned Dafny 4.11.0): **67 verified,
  0 errors**, VERIFY_MODEL_EXIT=0.
- `dafny verify` on the successor harness: 1 verified, 0 errors,
  VERIFY_HARNESS_EXIT=0.
- `dafny audit` on the successor model: **0 findings**, AUDIT_EXIT=0.
- Semantic mutants (isolated temp copies only; repository files are only read):
  **MUTANTS_TOTAL=25 MUTANTS_KILLED=25 MUTANTS_FAILED=0** — every kill is a
  semantic verification error (`a postcondition could not be proved` / `might not
  hold`), never a parse error, resolution error, timeout or crash.
  Mapping: G1 (m01, m01b, m02, m02b, m02c); G2/G6 (m03, m03b, m03c, m04, m04b);
  G3 (m05, m06, m06b, m06c); G4 (m07, m07b, m07c, m08, m08b); G5 (m09, m09b,
  m09c, m10, m10b); G6 (m11).
  `BASE_GREEN digest=88ffb58212d72b119fc2944c4a97972f0be9eb3340bea3ceeda5ee75cc42087d`,
  `BASE_RESTORED_GREEN=True`, frozen parent digest unchanged
  (`PARENT_UNCHANGED=True`, sha256
  `6f0bb227e5fb8da482c5abe05ee9239310e5fb1a0d96a2d2d4cb5e0aa205ca37`).

## W3 — compiled oracle and strict correspondence

- `dafny run --target:py aa0531c1.correspondence-harness.dfy` EXIT=0, 35 rows
  (29 mandatory + 6 MODEL_ONLY).
- Strict keyed typed comparator (`w3/compare-rows.py`):
  `baseline_green=True matched_cases=29 matched_fields=234`,
  `value_controls=12/12` rejected AT THE INTENDED FIELD,
  `structural_controls=9/9` rejected, `BASE_RESTORED_GREEN=True`.
- The MANDATORY measured-counter perturbations (every other field IDENTICAL:
  outcome, reason, recorded, readiness, readinessReason):
  `ctl-refused-attempt-0to1` (p6-refusal-counters.attempted 0->1),
  `ctl-absence-start-0to1` (p6-absence-counters.started 0->1, attempt unchanged),
  `ctl-positive-start-1to0` and `ctl-positive-start-1to2`
  (p6-positive-counters.started), `ctl-read-accepteddelta-0to1`
  (p4-read-no-new-launch.acceptedDelta 0->1). Each was rejected at exactly that
  field. The separate ordinary control `ctl-readiness-only-counters-unchanged`
  (readiness changed, counters unchanged) was also rejected — so the successor
  DOES falsify the measured counter and does not merely rename the parent's
  `illegal_launch_counter` control (which had perturbed an INFERRED availability).
- Structural rejections: missing mandatory frame, missing mandatory key, extra
  key, duplicate key, malformed row, missing field, extra field, type-wrong
  counter, and model-only-row promotion (a model-only key emitted by the witness
  is rejected as a FABRICATED observation).
- Receipt: `w3/receipt.json` (mandatory_keys 29, matched_case_count 29,
  matched_field_count 234, zero missing/extra/duplicate/malformed/schema/type/
  mismatch residue, MODEL_ONLY keys and reasons, per-control rejection reasons).

## W4 — focused gates on the exact subject

| gate | result | log |
| --- | --- | --- |
| C1 witness (`aa0531c1...witness.test.ts`) | 29/29 passed, C1_EXIT=0 | `w1/c1-witness.log` |
| predecessor producer suites (`aa0524c2`, `aa0527c1`) | 34/34 passed, PRED_EXIT=0 | `w4/predecessor-producer-suites.log` |
| AA-05-31 suite + consumer/diagnostic regressions (`aa0531`, `aa0524`, `aa0524c1`) | 57/57 passed, REG_EXIT=0 | `w4/aa0531-and-consumer-regressions.log` |
| focused lint (biome, the new witness file) | LINT_EXIT=0 | `w4/focused-lint.log` |
| repository-hygiene | PASS, REPO_HYGIENE_EXIT=0 | `w4/repository-hygiene.log` |
| extension-typecheck (`apps/vscode` tsc --noEmit) | TSC_EXIT=0 | `w4/extension-typecheck.log` |

The focused lint initially reported ONE error in the ACT's own additive witness
file (an unused import of `isStandaloneHost`); the import was removed and the
lint re-run green. No production file was touched.

## Known residuals and boundaries (honest classification)

- MODEL_SELECTION=NOT_EXECUTED, LIVE=NOT_OBSERVED, ARTIFACT=UNBOUND,
  LIVE_READINESS=UNKNOWN, NATIVE_ENFORCEMENT=NOT_EXECUTED,
  UX_IMPROVEMENT=UNMEASURED.
- The positive fixture observations are SOURCE / REAL-PRODUCTION-SEAM fixture
  evidence only; they are not actual installed-host readiness and not a claim
  that the current catalog covers arbitrary tools.
- The operator-consent modal (`VerifyConfiguredToolchain`) was NOT clicked live:
  it is a source trace plus an EXTERNAL premise. No new UI harness was built.
- The runtime environment is Node v22.23.2 via the checked-in
  `node_modules/.bin/vitest`; `bun`/`bunx` are not on this host's default PATH.
  The repository-hygiene gate was run with the operator's local bun binary
  (`~/.bun/bin/bun`).
- The ordinary terminal fixture is simulated: its exit code 127 is a frozen
  fixture premise, and readiness is NOT claimed to admit or to produce ordinary
  command accounting, test completion or host command admission.
- Historical AA-05-31 recorded D1 remains intact; this ACT qualifies the
  remaining evidentiary gap and does not rewrite the parent disposition.
- No production change (PRODUCTION_DELTA=NONE). No corpus append:
  FROZEN_DENOMINATOR=96 conserved. AA-05-29 publication stays parked; AA-05-30
  remains independent. Protected dependency-artifact / external executable
  discovery BOUNDARY unchanged.
- Execution stops after this bounded delivery; no automatic continuation and no
  successor work claimed.
