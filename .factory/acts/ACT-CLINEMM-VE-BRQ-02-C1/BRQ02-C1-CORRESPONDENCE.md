# ACT-CLINEMM-VE-BRQ-02-C1 — BRQ-03 handoff and BRQ-04 correspondence requirements

This is a development-only FORMAL model. It grants NO runtime credit. The opaque
identities (`ObservationId`, `SubjectId`, `DefinitionId`, `RunnerId`) are abstract
names; their authenticity and content correspondence are external premises that
BRQ-03/BRQ-04 must establish, not assume from this model.

## 1. Corrected authority/evidence contract (what the model now enforces)

Corrected model declarations (all verified, 127/0):
- R3 lifecycle: `BaselineState = NoBaseline | Admitted(epoch, baseline: BaselineContent,
  comparison: ComparisonBinding)`; `ComparisonBinding = NoComparisonAuth |
  ComparisonAuthorized(auth: ComparisonAuth)`.
  - `BaselineContent` binds `role`, `repoId`, `subjectId`, `defId`, `policyRev`,
    `obsId: ObservationId` (the immutable established observation identity),
    `required` (authoritative baseline inventory), `authorizedObservation`,
    `compatiblePolicy`. `BaselineWellFormed` requires a unique non-empty inventory.
  - `ComparisonAuth` binds `revision: nat` (monotonic), `scope: ScopeAuth`,
    `baselineObsId` (exact established baseline observation), `required`,
    `admitsNewCases` (authoritative expansion policy), `requiredAssurance`,
    `binding: ObligationBinding`.
  - `ComparisonAuthWellFormed(content, epoch, auth)` requires the auth to bind the
    current epoch, repo/def/policy, exact baseline `obsId`, the authoritative
    `required` inventory, and a distinct baseline/subject invocation. It does NOT
    require the candidate identity to equal the baseline identity (corrects C1-P0-A).
  - `Step`: `OpEstablish` / `OpReplace` (explicit authorized host/operator, well-formed
    content; replace mints a strictly greater epoch and clears the comparison),
    `OpAuthorizeComparison` (requires admitted epoch + well-formed auth binding the
    exact baseline; a conflicting auth under an existing binding is refused unless an
    explicit monotonic supersession with strictly greater `revision`), and candidate
    verdicts cannot advance state. Same-epoch supersession invalidates the old
    authorization (`C1_P02_SupersessionInvalidatesOldAuthorization`,
    `C1_P02_SupersededAuthorizationRefused`).
- R1 inventory/terminal: `InventoryConserved(b, s, required, admitsNewCases)` requires
  the authorized required universe to equal the COMPLETE validated baseline case
  inventory (every baseline case in `required`), every required case executed on both
  sides, `AllExecuted` on both sides, and — for closed inventory — every candidate
  case in `required`; an authorized additive extension admits additional candidate
  cases only (never removes a required one). `Comparable` requires both observations
  complete, terminal-consistent, compatible, stable, host-anchored, validated and
  unique-case-keyed. `MatchesScopeAuth` binds both observations' repo/def/runner/
  policy/oracle, baseline/candidate subject identities, epoch and distinct invocation.
- Terminal/result consistency (bounded Bun family, NOT a universal law):
  `TerminalConsistent(t, es)`: exit code `0` iff there is NO executed case failure,
  exit code `1` iff there IS at least one executed case failure; every other code and
  every non-exit terminal (timeout/cancelled/runner-error/unavailable/contradictory)
  fails closed (`false`). `HasExecutedFailure` is the structural relation.
- R2 relative credit: `AuthAuthority(ctx)` returns the ONE current stored comparison
  authorization; `AdmitRelative` consumes ONLY `AuthAuthority(ctx)` (the stored
  current binding), never a caller-visible flag. `EpochAndBaselineCurrent` +
  `MatchesScopeAuth` + `InventoryConserved` + derived R1 result PASS/BASELINE_PRESERVED
  + assurance are necessary and (with exact facts) sufficient
  (`C1_P06_AuthorizedFactsGiveCredit`); `C1_P06_CreditImpliesIndependentSpec` ties
  credit to the independent R1 semantic spec (`SpecPass`/`SpecBaselinePreserved`),
  not to the guard itself.
- Absolute non-interference: `BRQ_P05_*` and `C1_P06_AbsoluteNonInterference` /
  `C1_P06_NoRelativeEvidenceGrantsAbsolute` prove no relative-only fact yields
  absolute credit; absolute credit depends only on the abstract authorized receipt.


## 2. Facts BRQ-03 must establish (host authoritative; not assumed by this model)

For each qualification decision BRQ-03/BRQ-04 must supply and authenticate:
1. Canonical case association and completeness: a case-identity scheme that maps
   runner output entries to authoritative case identities; unique keys; no duplicate
   or ambiguous entries; complete (no skips/omissions) inventory. The parser/reporter
   authority is BRQ-03's own; this model claims none.
2. Bounded actual Bun reporter/terminal policy: BRQ-03 must verify, against the real
   locally-supported Bun runner/reporter contract, that a complete all-pass run exits
   0 and a complete at-least-one-executed-failure run exits 1 with no runner/setup/
   error state; any other code/semantics is unsupported and must fail closed. Do NOT
   generalize this rule to all runners.
3. Trusted evidence anchor and observation identity: a host-established,
   non-forgeable `obsId` (ObservationId) per baseline/candidate observation, bound to
   its source (`repoId`, `subjectId`, `defId`, `policyRev`, invocation) and content
   canonicalization. Source-revision equality alone does NOT identify an observation;
   the anchor establishes the opaque identity the model treats as a value.
4. Immutable scope/epoch and current authorized candidate evaluation binding: the host
   must establish the admitted baseline epoch, the immutable baseline content, the one
   current `ComparisonAuth` (revision, scope, baselineObsId, authoritative `required`
   inventory, `admitsNewCases`, required assurance, obligation binding) and the
   expected candidate source + evaluation invocation, distinct from the baseline.
5. Authenticated input derivation including inventory policy and authorized extensions:
   the host must derive `required` from the validated baseline inventory and record any
   host-authorized additive extension policy (`admitsNewCases=true`); adding a newly
   passing case is possible only under approved policy, never by unapproved additions,
   and never by removing a required case.
6. Independently validated completed failing observations without absolute credit: a
   candidate/paired observation may carry executed failures (regression/BASELINE_PRESERVED
   comparisons) and is comparable, but failures are never absolute pass; absolute
   credit for a failing observation requires its own independent authorized receipt.
7. Assurance and applicability: the host sets the required assurance level and
   obligation binding; insufficient assurance refuses relative credit.
8. Host-established premises (explicitly NOT established by this pure model): real
   event chronology/ordering (evaluation occurrence precedes admission), persistence,
   atomicity, cryptographic authenticity of opaque ids/trusted anchor, and
   implementation correspondence to these formal relations.

## 3. BRQ-04 correspondence requirements (do not over-claim)

- BRQ-04 must show REAL selected production-route correspondence: the deployed
  decision route must use these composed relations (current stored comparison authority,
  immutable baseline observation identity, authority-owned inventory/expansion policy,
  terminal/result consistency) — not a shadow implementation.
- BRQ-04 must show actual settlement conservation (every admitted case conserved and
  executed; extensions additive only) and current authority revalidation (stale epoch,
  superseded authorization, wrong observation/candidate identity refuse credit).
- BRQ-04 must revalidate authority at decision time; no runtime credit is granted by
  this model-only ACT. Production implementation and production correspondence remain
  NOT_ESTABLISHED.
