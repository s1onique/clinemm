# ACT-CLINEMM-VE-BRQ-01 — W3 frozen minimal comparison contract

Grounding: W1 route map + W2 real-seam probe (`probe/brq01.w2-probe-results.json`).
This is a contract sketch only; no production field/schema is added at this ACT.

## 1. Chosen first check family and authority boundary

- Family: incumbent committed-subject structured test family
  `CSQ_CHECK_FAMILY_ID = "clinemm.commit-subject.bun-test.v1"` (bun test + JUnit XML),
  produced by `runCommittedSubjectQualification`, evidence class `ISOLATED_COMMITTED_SUBJECT`
  (honest limits: endpoint integrity only, no continuous isolation).
- Producer-to-consumer boundary: a NEW host-side comparison decision consuming two validated
  `CommittedSubjectEvidenceManifest` documents (BASELINE role + SUBJECT role), each independently
  anchored by a host-recorded `manifestSha256`, plus a host-owned comparison authorization record.
- The absolute route (`exit_status_zero` / receipt `outcome === "pass"`) is preserved UNCHANGED.
- Reuse decision: BRQ does NOT reuse the closed `successCriterion: "exit_status_zero"` literal.
  It needs a distinct explicit predicate mode / obligation kind (definition digest includes the
  criterion, so a new mode needs its own identity). Exact representation deferred to BRQ-03.

## 2. Typed data sketch (conceptual; not a shipped schema)

```
CaseId            = { file, suite, name, parameter|null } -- canonical runner-derived; duplicates INVALID
CaseOutcome       = PASS | FAIL { signature: FailureSignature } | SKIP | ERROR
FailureSignature  = bounded, independently matched; UNKNOWN is explicit (never == unequal)
Observation       = {
  role: BASELINE | SUBJECT,
  subjectIdentity: { commitOid, treeOid, contentDigest },
  checkIdentity:   { familyId, checkId, definitionDigest },
  runner:          { executableDigest, runtimeVersion },
  scope:           { selection: CaseId[] },        -- host-defined, nonempty
  cases:           Map<CaseId, CaseOutcome>,       -- validated unique keys
  completeness:    COMPLETE | INCOMPLETE(reason),
  terminal:        { state, exitCode, timeout, cancelled },
  artifactDigest, manifestSha256, invocationId, taskId, sessionId, obligationId,
  requestRevision, baselineEpoch
}
ComparisonResult = PASS | BASELINE_PRESERVED | REGRESSION | INDETERMINATE
CreditAdmission  = ABSOLUTE_PASS | NON_REGRESSION_CREDIT | REFUSED(reason)
```

## 3. Outcome truth table (all premises must hold; else INDETERMINATE)

| Premise | PASS | BASELINE_PRESERVED | REGRESSION | INDETERMINATE |
| --- | --- | --- | --- | --- |
| Both COMPLETE + comparable (same repo/family/def/runner/scope) | ✓ | ✓ | ✓ | — |
| Required scope nonempty; every baseline case executed in subject | ✓ | ✓ | ✓ | — |
| Subject failure set empty | ✓ | — | — | — |
| Subject failures nonempty and ⊆ baseline failures (bounded eq.) | — | ✓ | — | — |
| ≥1 subject failure not equivalent to any baseline failure | — | — | ✓ | — |
| Missing/dup/skipped/unexecuted required case, unknown eq., uncomparable, stale/anchor missing | — | — | — | ✓ |

Probe-confirmed collapse cases that BRQ must NOT inherit:
- `removed-failing` and `skipped-failing` are absolute `pass` at the incumbent seam (probe: both
  `producerOutcome: "pass"`). BRQ must treat missing/skipped required case as INDETERMINATE.
- `replaced-failure` has the same failure count (1) but different case identity → REGRESSION.
- `changed-failure-signature` same case identity, different message → equivalence is an explicit
  bounded relation; unknown ⇒ INDETERMINATE.
- Nonzero exit attributable to test failures can be BRQ evidence but is NOT absolute pass.

## 4. Credit relation (separate, total)

- Absolute obligation: credit only via incumbent absolute contract and receipt; BRQ PASS gives NONE.
- Non-regression obligation: credit only when explicit committed relative authorization exists, both
  paired observations are trusted/current (anchored manifest, role-bound, epoch current), scope/binding
  exact, required assurance satisfied, and ComparisonResult ∈ {PASS, BASELINE_PRESERVED}.
- REGRESSION / INDETERMINATE ⇒ no positive credit. Baseline is host/operator-set, immutable per epoch;
  a candidate verdict cannot advance the baseline.

## 5. Explicit refusal causes

`evidence_missing`, `manifest_not_host_bound`, `role_mismatch`, `scope_empty`, `duplicate_case_key`,
`case_missing_or_skipped_in_subject`, `ambiguous_case_normalization`, `runner_identity_mismatch`,
`definition_mismatch`, `repository_or_subject_uncomparable`, `failure_equivalence_unknown`,
`stale_epoch`, `assurance_mismatch`, `terminal_contradiction`, `malformed_report`.

## 6. Proven by host observation vs assumption

- PROVEN (host-observed in W2): case ids + failure signatures present in raw JUnit; producer declines
  nonzero exit as non-pass; validator refuses non-pass unless anchored; removal/skip collapse to
  absolute pass; terminal state and counts are host-recorded.
- ASSUMPTION (to be enforced by BRQ-03/04, not proven here): host anchor records manifestSha256
  outside workload reach; bounded failure-equivalence relation is fixed and host-owned; epoch
  identity is host-minted.

## 7. BRQ-02 proof target and production-correspondence strategy

- Proof toolchain (discovered locally): `tools/formal-verification/` pinned Nix + Dafny 4.11.0
  (+ Boogie/Z3), gate `tools/formal-verification/gate/vtk-qualify.ts` via `qualify.sh`; existing
  VTK proof-receipt / overlay / harness pattern. No second formal stack; no runtime Dafny.
- Pure semantic core to prove (BRQ-P01..P08): classification relation
  (PASS/BASELINE_PRESERVED/REGRESSION/INDETERMINATE) over explicit maps with duplicate validation,
  and the separate credit-admission relation; conserve the absolute relation as its own branch.
- Production representation owner: incumbent TS decision module (pure function) with a Dafny model +
  annotated-source overlay + differential oracle — same convention as VTK-03/06; decision owned by
  TS, not migrated to another language.
- BRQ-04 must show real producer/consumer correspondence: raw JUnit extraction → pure TS classifier
  == Dafny oracle; production negative controls at the actual seam; absolute-pass conservation.
