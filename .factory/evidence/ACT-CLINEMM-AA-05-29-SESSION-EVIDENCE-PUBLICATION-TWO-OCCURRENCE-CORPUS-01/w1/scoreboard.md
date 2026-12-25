# ACT-CLINEMM-AA-05-29 — W1 sub-objective scoreboard

Cohort U — screenshot-derived observations (NOT replay commands; displayed under
task ACT-QWEN-IQ3S-KEYCLOAK-ROUND-C-01; both pending approval cards shown under
displayed task-scoped ALL). Two screenshots = two new pending cards, NOT two
proven approvals and NOT two measured waits.

## U01 — repository identity/cleanliness snapshot + task-bound evidence publication to E

| Sub-objective | Classification | Witness row | Incumbent mechanism | Exact reopen condition |
| --- | --- | --- | --- | --- |
| custody facts (HEAD/tree/branch, clean/dirty booleans) | DELIVERED | `u2-clean`, `u2-dirty`, `u2-detached` | `inspect_git` (runInspectGit) | n/a — observed |
| exact porcelain line count + literal text | OPEN | `u2-clean` (hasPorcelainLineCount=false, hasRawPorcelainText=false) | inspect_git emits booleans + stash/worktree COUNTS only | a declared product capability to emit a count/text; not built here |
| durable publication to E (E/repo-identity.txt) | OPEN | `u5-nopublisher` (readViewRejectsPath/Write=true) | none — evidenceLocations are OBSERVATION roots; inspect_task_evidence is read-only | a host-owned bounded publisher (see successor proposal) |
| authority (observation vs mutation) | BOUNDARY | `u3-observation`, `u4-grant` | evidence-location + notice | observation never implies mutation; mutation needs its own live authority |
| artifact / terminal / governing-decision identity | UNAVAILABLE_FROM_TRACE | n/a | none | historical original shell admission is not reconstructed |

## U02 — workspace write probe (does A accept a repository-identity artifact)

| Sub-objective | Classification | Witness row | Incumbent mechanism | Exact reopen condition |
| --- | --- | --- | --- | --- |
| prior clean observation vs current clean state | BOUNDARY | `u2-clean` + model-only `m-prior-clean-not-current` | inspect_git (a prior clean is historical, not current after a mutation) | n/a |
| workspace write feasibility (A/.repo-identity-probe.txt) | OPEN | `u5-nopublisher` (read view rejects write/path) | no generic authorized writer to a task-bound artifact | explicit mutation authority + bounded producer |
| actual publication / cleanliness-after-write | OPEN / UNAVAILABLE_FROM_TRACE | `u2-dirty` (admitted write makes dirty), `u6-readonly` | fixture write (admitted) dirties; refusal not authorization | historical write outcome is not reconstructed |
| authority (refusal is not authorization for alternate routing) | BOUNDARY | `u6-readonly`, model-only `m-refusal-not-new-destination` | read-only custody alternative | a prior refusal never admits an alternate destination |

PRODUCTION_DELTA = NONE. No incumbent authorized publisher exists; `PRODUCTION_DELTA`
stays NONE and the publication objective is classified OPEN (no new authority, no
parallel publisher, no shell auto-approval change, no editor bypass, no
data-directory carveout, no new grant, no global HOME//tmp permission, no feature
switch, no activation change).

Safe model-facing workflow: use `inspect_git` to obtain truthful typed custody
facts (clean/dirty booleans, HEAD/tree/branch) without creating a file; report
those typed facts; use an ordinary authorized evidence mechanism if one exists;
otherwise STOP and do not write. The exact historical shell command admission is
not the target.

Boundary note: a host-verified receipt is not minted by a semantic attestation,
by mere file existence, by a digest, or by a source-fixture success. No claim is
made that similar requests never appeared earlier; U01/U02 add a separate
evidence-production family to the existing Git inspection family.

MODEL_SELECTION=NOT_EXECUTED; LIVE=NOT_OBSERVED; ARTIFACT=UNBOUND; UX_IMPROVEMENT=UNMEASURED.
