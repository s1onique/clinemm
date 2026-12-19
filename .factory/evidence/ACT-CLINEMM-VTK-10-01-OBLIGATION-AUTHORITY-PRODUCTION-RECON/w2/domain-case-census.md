# W2 — SUPPORTED SEMANTIC DOMAIN AND CASE CENSUS

Decision relation (from `Transition.eligibilityRefusal`, Transition.elm:436):

    eligible(m, i)  ⟺  ¬m.suspended
                       ∧ isOpen(i.state)
                       ∧ ¬(i.state = Blocked ∧ i.blockers ≠ [])
                       ∧ unresolvedDependencies(m, i.dependencies) = []

    isOpen(s)                ⟺ s ∈ {Pending, InProgress, Blocked, AwaitingVerification}
    unresolved(m, d)         ⟺ findItem(m, d) = Nothing
                               ∨ ¬(hasTerminalDisposition(x.state) ∧ applicabilityApplies(x))
    hasTerminalDisposition(s)⟺ s ∈ {Verified, Attested, Withdrawn}
    applicabilityApplies(x)  ⟺ x.qualificationApplicability = Applicable

`Refusal = RefusedSuspended | RefusedClosedState | RefusedBlocked | RefusedDependency`

| Axis | Applicability | Claimed behaviour (source/contract rationale) | Evidence class | Directly exercisable |
| --- | --- | --- | --- | --- |
| Identity — canonical | YES | `itemId : String`; root literal `"root"` (Transition.elm rootItem) | REAL_PRODUCTION_SEAM (select by id) | YES (w3 V1/V2) |
| Identity — unknown id | YES | `selectItem` → `Err (UnknownItem id)` → label `unknown_item:<id>` (Transition.elm:1049; Codec 440) | REAL_PRODUCTION_SEAM | YES (w3 V3) |
| Identity — duplicate item id | YES (rejected upstream) | `validateSpecs` → `DuplicateItemId` at `initialize`/`breakdown` (Transition.elm:568) | source + Elm suite (NOT EXECUTED, elm-test absent) | NO (admission-time refusal, not eligibility) |
| Identity — revisions | YES (adjacent) | `requireRevision` → `StaleRevision expected actual`; eligibility itself is revision-independent | source | YES (adjacent) |
| Dependency — all/any | YES | ALL dependencies must be satisfied: `List.isEmpty (unresolvedDependencies …)` (Domain 1291-1302) | REAL_PRODUCTION_SEAM (w3 V2 refused, V1/V4 admitted) | YES |
| Dependency — direction | YES | edge `i.dependencies = [d]` means `i` requires `d` | REAL_PRODUCTION_SEAM | YES |
| Dependency — direct vs transitive | YES | ONLY DIRECT deps are tested; transitive satisfaction arises only because each dependency must itself be terminal. No transitive closure (Domain 1291) | source | YES (implied) |
| Dependency — missing reference | YES (in-domain) | `findItem d = Nothing` ⇒ UNRESOLVED (Domain 1291-1300 `True`); reachable only via a restored model — `validateSpecs`/`snapshotValid` reject unknown ids upstream | source; admission refuses (contracts.ts snapshotValid:692) | NO (upstream-refused) |
| Dependency — duplicate edges | YES | `List.filter` over `dependencies`; duplicates collapse in effect | source | NO |
| Dependency — self dependency | YES (rejected upstream) | `validateSpecs` → `SelfDependency`; if present, self is not terminal ⇒ unresolved | source | NO |
| Dependency — cycles | YES (rejected upstream) | `cycleViolation` via `reachableFrom` → `CyclicDependency` (Transition.elm:671-679); `reachableFrom` visit-list bounded, terminates on any graph | source; Elm suite (NOT EXECUTED) | NO (admission-time); contract must NOT assume a DAG at eligibility time, only that admitted graphs are acyclic |
| Status — open set | YES | `Pending · InProgress · Blocked · AwaitingVerification` (Transition 397) | REAL_PRODUCTION_SEAM | YES |
| Status — terminal set | YES | `Verified · Attested · Withdrawn` satisfy; **`Decomposed` does NOT** (Domain 1096) | REAL_PRODUCTION_SEAM (w3 V5; incumbent R2) | YES |
| Status — blocked w/ blockers | YES | `Blocked ∧ blockers ≠ []` → `RefusedBlocked` → `unresolved_blockers` (442, 1055) | REAL_PRODUCTION_SEAM (incumbent R4) | YES |
| Status — blocked w/o blockers | YES | `Blocked` with empty blockers is NOT blocked-refused (442 requires non-empty) | source | YES (adjacent) |
| Status — applicability stale | YES | `qualificationApplicability = NotApplicable reason` (235) ⇒ item does NOT satisfy dependents; restored by `consumeVerification` verified (~1798) | source (DEV-03 accepted) | NOT executed in w3 |
| Status — unavailable/unverified receipts | YES (adjacent) | `VerdictUnverified → InProgress`, `VerdictUnavailable → AwaitingVerification` | incumbent suite (R1-artifact absent) | YES (incumbent) |
| Graph — empty population | YES | kernel always seeds `root`; `items = [root]` minimum | source | YES (adjacent) |
| Graph — empty dependency set | YES | `unresolvedDependencies m [] = []` ⇒ clause passes | REAL_PRODUCTION_SEAM (root) | YES |
| State evolution — revocation | YES | `invalidateQualificationEvidence` → NotApplicable: a satisfying dependency stops satisfying (DEV-03) | source | NOT executed in w3 |
| State evolution — reopen | NO (absent) | settled item is not reopened; `mayRequestVerification` allows a NEW request for `Verified && ¬applicabilityApplies` | source | NO |
| State evolution — withdraw | YES | `Withdrawn` is terminal ⇒ satisfies as a dependency; no supersession protocol (R6 incumbent) | source + incumbent | YES (incumbent) |
| Independence — global suspension | YES | `m.suspended` ⇒ `RefusedSuspended` for every item (ledger-level fact) | REAL_PRODUCTION_SEAM (incumbent PAGL) | YES (incumbent) |
| Independence — active slot | YES (downstream) | NOT in `eligibilityRefusal`; only `selectItem` (`DuplicateActiveExecution`) | source | YES |
| Determinism | YES | `eligibilityRefusal` pure over (model, item); no ordering input | source | YES |
| Output vocabulary | YES | `Maybe EligibilityRefusal`, 4 constructors + `Nothing`; labels `unresolved_blockers:<id>`, `item_not_eligible:<id>`, `unknown_item:<id>` (Codec 434+) | REAL_PRODUCTION_SEAM (w3) | YES |
| Proxy divergence (control) | YES | `probeTwlEligibleWork` DISPOSED includes `decomposed`; kernel `hasTerminalDisposition` does NOT ⇒ proxy `eligible_work_exists` where kernel refuses | REAL_PRODUCTION_SEAM (w3 V5) | YES |
| Selection order / ranking | DOWNSTREAM | eligibility is per-item; ordering (`selectContinuationTarget`) is a separate decision | source | NOT_EXECUTED |

## Intended vs observed

No conflict found. Observed at the production seam (w3):
- `selectItem(dependent)` with `dep` Pending → refused `unresolved_blockers:dependent`.
- `selectItem("no-such-obligation")` → refused `unknown_item:no-such-obligation`.
- after `dep` verified via host observation → `selectItem(dependent)` committed, state `in_progress`.
- `decompose(container)` then `selectItem(dependent-on-container)` → refused
  `unresolved_blockers:dependent-on-container`, while `probeTwlEligibleWork`
  answered `eligible_work_exists` (proxy ≠ authority).

Classification: the proxy divergence is a **declared proxy limitation**, not a
production contract divergence: the advisory's limitation vocabulary names
`unrepresented_kernel_conditions_not_observable`. The kernel is the authority
and its answer is the refusal.
