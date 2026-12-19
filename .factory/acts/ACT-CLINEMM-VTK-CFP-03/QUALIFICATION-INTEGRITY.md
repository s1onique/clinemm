# ACT-CLINEMM-VTK-CFP-03 — Qualification Integrity (W1)

ACT_ID: ACT-CLINEMM-VTK-CFP-03 · Parent: ACT-CLINEMM-VTK-CFP-02
Toolchain: pinned Dafny 4.11.0; Bun 1.4.4 (~/.bun/bin/bun); host has no `node` on PATH.
Scope: qualify the formal-qualification integrity defects of CFP-02 (M07 + runner) and the
connected exact-fact correspondence; NO production behavioural change.

## W1a — Classifier correction (P0)

The CFP-02 runner (`cfp02.formal-verify.ts`) counted every `Error:` line as a rejected
proof mutant. The historical `mutant-M07.txt` diagnostic
`Error: Verification of 'Theorem_K05_ReplayEquivalence' timed out after 120 seconds`
therefore produced `REJECTED_BY_VERIFIER` — a FALSE success. It also had the verified-count
floor check (`check(verifiedCount >= 40, …)`) placed AFTER `process.exit(...)` (dead code).

Corrections (in the runner + a new shared classifier `cfp02.result-classifier.ts`):
- `classifyBaselineRun` reuses the incumbent fail-closed `gate/outcome.ts:classifyVerification`
  (exit 0 + summary 0 errors + ≥1 verified). A timeout / proof failure / unparseable output is
  never BASELINE_VERIFIED.
- `classifyMutantRun` parses each diagnostic line (primary `Error:` vs `Related location:`),
  binds it to the enclosing declaration, separates timeout/resource/inconclusive from semantic
  proof-obligation failures, and credits `EXPECTED_PROPERTY_REJECTED` ONLY for a genuine
  semantic failure at the FROZEN expected declaration. A timeout-only run at the expected
  declaration is `TIMEOUT_OR_RESOURCE_INCONCLUSIVE`. A mixed run credits the semantic failure
  only (collateral timeout NOT credited). Duplicate identical primary lines are legitimate
  multi-obligation Dafny output and are NOT treated as an inconsistency; summary-consistency
  (semantic ≤ errors ≤ parsed primary, timeout occurrences == reported timeouts), foreign-file
  identity, stray/unrecognized lines and exit/summary contradictions remain fail-closed.
- Verdict set: BASELINE_VERIFIED · EXPECTED_PROPERTY_REJECTED · SURVIVED ·
  TIMEOUT_OR_RESOURCE_INCONCLUSIVE · INVALID_INPUT · INFRASTRUCTURE_ERROR · UNRELATED_FAILURE.
- The verified-count floor (49, frozen) and the FROZEN expected-proof set (19 named
  declarations incl. `M07_EventProjectionDiscriminator`) are checked BEFORE the receipt/exit.
- Mutations are applied with `vtk_rid.mutation-classifier.ts:applyUniqueEdit` (fail-closed on
  missing/ambiguous/no-op anchor); a non-applied mutation is `INVALID_INPUT`.

### Historical M07 negative control
`cfp02.result-classifier.test.ts` ("HISTORICAL M07 TIMEOUT (required negative control)")
feeds the EXACT historical M07 diagnostic text and asserts
`TIMEOUT_OR_RESOURCE_INCONCLUSIVE` (NOT a rejection). Regression: 17/17 PASS
(`gate-w1a-classifier-regression.txt`, BUNTEST_EXIT=0). This is a qualification-defect
RED/GREEN, NOT a product compaction failure.

## W1b — Constructive M07 discriminator (P0)

The verified K05 theorem is conserved. A FINITE, non-inductive lemma was ADDED to the kernel
it does not weaken any theorem:

```
const M07Event: AuthorityEvent := RecordConsumption(7)
lemma M07_EventProjectionDiscriminator()
  ensures EventTrace([AuthorityEventEntry(M07Event)]) == [M07Event]
{}
```

Under the M07 event-omission mutation (`case AuthorityEventEntry(e) => rest`), `EventTrace`
of a one-event trace is `[]`, so the lemma fails IMMEDIATELY with a concrete postcondition
failure — never a timeout. Baseline verifies 49/0 and audit is clean (0 findings).

Runner result (corrected, full run): **overall PASS, RUNNER_EXIT=0, failures []**;
`cfp02-formal-verify-receipt.json` (model_sha256 e7173dcf…, runner_sha256 b068c675…,
dafny 4.11.0; baseline `--verification-time-limit:120`, mutants `:30`).

## Baseline and M01–M08 under corrected criteria

| id | verdict | expected declaration | semantic decls | ver/err/to | mixed |
| --- | --- | --- | --- | --- | --- |
| baseline | BASELINE_VERIFIED | — | — | 49 / 0 / 0 | — |
| M01 | PASS (positive harness + comparator control) | — | — | — | — |
| M02 | EXPECTED_PROPERTY_REJECTED | Theorem_K01_K02_Conservation | K01_K02, K03, CompactionDoesNotReactivate, K06, NonVacuityWitness | 43/5/1 | yes (timeout not credited) |
| M03 | EXPECTED_PROPERTY_REJECTED | Theorem_K01_K02_Conservation | same set | 44/5/1 | yes |
| M04 | EXPECTED_PROPERTY_REJECTED | Theorem_K01_K02_Conservation | same set (+dup primary) | 45/6/1 | yes |
| M05 | EXPECTED_PROPERTY_REJECTED | Lemma_StaleRefused | AdmissibleCommits, CommittedImpliesAdmissible, StaleRefused | 46/3/0 | no |
| M06 | EXPECTED_PROPERTY_REJECTED | Lemma_AdmissibleCommits | AdmissibleCommits, CommittedImpliesAdmissible | 47/6/0 | no |
| M07 | EXPECTED_PROPERTY_REJECTED | M07_EventProjectionDiscriminator | M07_EventProjectionDiscriminator (semantic) + K05 timeout collateral | 47/1/1 | yes (timeout NOT credited) |
| M08 | EXPECTED_PROPERTY_REJECTED | Lemma_StaleRefused | StaleRefused | 48/1/0 | no |

No mutant survived; no INVALID_INPUT; no timeout was credited. M02–M04's intended semantic
failures are credited alongside their (uncredited) collateral K05 timeout.

## W1c — Reproducible positive artifact

- Baseline `dafny verify --verification-time-limit:120` → EXIT 0, **49 verified, 0 errors**
  (`dafny-verify.txt`); `dafny audit` → 0 findings, EXIT 0 (`dafny-audit.txt`); no-bypass scan clean.
- Harness build/execute (`harness-witness.txt`): `dafny build --target:js` → **BUILD_EXIT=3**
  recorded (host has bun and no `node`; the JS backend emits the artifact then reports a node
  spawn diagnostic — an ENVIRONMENT limitation, NOT accepted as a green build);
  `ARTIFACT_SHA256=25380c7867d20829181c496469fc34dcd0ae4e664792ce885eb66c78787beab6`;
  execution via Bun → **RUN_EXIT=0** with rows
  `WITNESS|...|authority_count=2|authority_same=true|...|boundary_changed=true|carry_forward 1→1`,
  `STALE|...|state_unchanged=true`, `CANCELLED|...|state_unchanged=true`.
  The positive-artifact qualification is therefore PARTIAL on the clean-build route (node absent)
  and GREEN on the executed Dafny artifact. No VSIX packaging.

## Gates

- repository-hygiene: PASS (21025 tracked paths, 0 ephemeral root fixtures), EXIT 0.
- extension-typecheck: PASS, EXIT 0 (run with `~/.bun/bin` on PATH; without it the script's
  `bunx` is not found → EXIT 127 recorded in a first attempt).
- classifier regression: 17/17 PASS, BUNTEST_EXIT=0.
- connected witness C01–C04: 4/4 PASS, VITEST_EXIT=0.
- JSON validation: EXACT-FACT-DOMAIN, EXACT-FACT-WITNESSES, OBLIGATION-MATRIX,
  PRODUCTION-CORRESPONDENCE, cfp02-formal-verify-receipt — all VALID.

## Evidence classification

Real Dafny proof (`BASELINE_VERIFIED`, `EXPECTED_PROPERTY_REJECTED`) · executed Dafny artifact
via Bun (SYNTHETIC_REAL_PRODUCTION_SEAM) · connected local witness (SYNTHETIC_REAL_PRODUCTION_SEAM;
real LocalRuntimeHost + FileSessionService + projectSessionCompactionState; deterministic
summarizer double; NOT LIVE) · historical M07 text as negative control (FIXTURE, not live).
Parent CFP-02 evidence files are NOT modified; R02/R06 remain historical wrapper observations.
