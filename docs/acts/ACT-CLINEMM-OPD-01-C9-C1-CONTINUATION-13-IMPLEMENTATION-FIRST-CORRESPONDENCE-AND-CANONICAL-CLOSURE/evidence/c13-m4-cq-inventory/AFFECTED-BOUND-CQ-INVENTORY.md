# C13-M4 — affected bound-CQ exact-source inventory (incumbent read-only status route)

Authority: `tools/formal-verification/status/freshness-status.ts` (CQ-02-C1 status
policy `cq02c1-status-policy-v1`), read-only, deterministic, no new framework.

## Commands actually executed (exit 0)

| Invocation | Output captured |
| --- | --- |
| `bun tools/formal-verification/status/freshness-status.ts --out /tmp/c13-m4/cq-before.json` | `freshness-status-current-subject.json` (evaluatedCommit `10f47005612963d257437afb0808e8495eec539f`) |
| `bun tools/formal-verification/status/freshness-status.ts --ref b9a689feb657c878d8055980d0b91cbf23d11eb6 --out /tmp/c13-m4/cq-entry.json` | `freshness-status-entry-ref.json` (entry subject) |

25 registered subjects. `--ref <entry>` reports `UNKNOWN` (historical baseline
unavailable) for the twelve subjects that the current-subject evaluation reports
`STALE`, so the entry-ref projection is NOT a clean before-state and is retained
only as an observed artefact, not used to claim a before/after transition.

## Affected bound subjects (CURRENT-subject evaluation)

Thirteen of 25 subjects cite the C13-modified `tools/formal-verification/gate/kernels.ts`
in their non-CURRENT reasons:

- Pure `INPUT_CHANGED kernels.ts` (six): `vtk-kernel.renewal-budget`,
  `vtk-kernel.renewal-classification`, `vtk-kernel.renewal-decision`,
  `vtk-kernel.editor-auto-approval`, `vtk-kernel.local-receipt-gate`,
  `vtk-kernel.local-observed-subject` — all `STALE`.
- `vtk-kernel.multi-target-aggregation` (`UNKNOWN`, pre-existing reasons plus
  `INPUT_CHANGED kernels.ts`).
- `vtk-target.vtk-rid-recovery-attribution`, `vtk-target.vtk-toca-terminal-authority`,
  `vtk-target.toca.committed-handoff-settlement`, `vtk-target.vtk-08-completion-admission`,
  `vtk-target.vtk-09-publication-fencing`, `vtk-target.vtk-aa-01-auto-approval-authority`
  (`STALE`; `INPUT_CHANGED kernels.ts` plus pre-existing
  `LEGACY_UNRECORDED_REQUIRED_INPUTS`, `TOOLCHAIN_IDENTITY_INCOMPLETE`).

Six of these thirteen are members of the frozen 11-subject mandatory cohort
(`CI_MANDATORY_COHORT_POLICY`, `cq06-eleven-subject-mandatory-cohort-v1`):
`vtk-kernel.renewal-classification`, `vtk-kernel.renewal-decision`,
`vtk-kernel.editor-auto-approval`, `vtk-kernel.local-receipt-gate`,
`vtk-kernel.local-observed-subject`, `vtk-kernel.multi-target-aggregation`.

## OPD native scope is deliberately UNBOUND

`vtk-target.opd01-canonical-adversarial-gate` reports historical `NOT_QUALIFIED`
with reason `NO_FRESHNESS_BINDING`. `tools/formal-verification/status/registrations.ts`
(`buildOpdTargetRegistrations`) sets `binding: { kind: "none" }` with a doc comment
stating the incumbent `GateTargetBinding` is single-model and that forcing the
multi-model native OPD receipt into it would misrepresent the evidence. OPD never
yields CURRENT, and the genuinely successful native scoped OPD qualification
(`OPD_QUALIFICATION_VERDICT=PASS`, this ACT) does not change that report row.
Reported **UNBOUND**, honestly; the ACT's premise is confirmed by the incumbent
registry, and no `CURRENT` status was invented for OPD.

## Selective renewal route attempted and refused (honest blocker)

Incumbent selective route: `bun tools/formal-verification/status/ci-qualification.ts --subject <id>`.

| Subject | Result | Exit | Reasons |
| --- | --- | --- | --- |
| `vtk-kernel.renewal-budget` (not in cohort) | `TYPED_NON_SUCCESS` | 3 | `CI_ENROLLED_SCOPE_NOT_ENROLLED`, `SELECTION_STALE_CANDIDATE`, `PINNED_ENVIRONMENT_NOT_RESOLVED` |
| `vtk-kernel.renewal-classification` (cohort member) | `TYPED_NON_SUCCESS` | 3 | `CI_ENROLLED_SCOPE_NOT_ENROLLED`, `SELECTION_STALE_CANDIDATE`, `PINNED_ENVIRONMENT_NOT_RESOLVED` |

Raw outcomes: `selective-renewal-attempt-vtk-kernel.renewal-budget.json`,
`selective-renewal-attempt-vtk-kernel.renewal-classification.json`.

Consequence: **no renewal receipt was produced and no affected bound subject can be
reported CURRENT from this route.** The enrolled route refuses both a non-cohort and
a cohort affected subject; renewal requires an enrolled scope for the affected
subject and a resolvable pinned environment, neither of which the incumbent
mechanism admits here. Policy was not weakened and scope was not broadened; the
mandatory 11-subject cohort policy and unrelated drift are preserved untouched.

## What remains for a successor (exact reopen condition)

Affected bound-CQ exact-source renewal for the thirteen subjects above (at minimum
the six frozen-cohort members) through a route that admits them, on the final
committed subject, with before/after and actual CURRENT per affected bound subject.
