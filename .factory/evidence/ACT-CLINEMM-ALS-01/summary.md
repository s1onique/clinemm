# ACT-CLINEMM-ALS-01 — Decision record (summary)

Reconnaissance + bounded executable baseline. **No production delta.**

## 1. Identity (G01)

| Field | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| Upstream/remote (sanitized) | `origin git@github.com:s1onique/clinemm.git` |
| ENTRY_HEAD | `82e76a772ee253fdb5ba21c2f52425d10bd19eee` |
| ENTRY_TREE | `edd1fb57648f5eef3d59e03afd3d057321c377a2` |
| Tracked status | clean (`git status --porcelain=v1` empty) |
| Active Git operation | none (no merge/rebase/cherry-pick state) |
| Protected stashes | none present (`git stash list` empty) |
| Toolchain | bun 1.3.14 (explicit `/opt/homebrew/bin`, not on default PATH), node v26.0.0 |
| Ledger authority | `LEDGER_AUTHORITATIVE`; `.leamas/ledger` = canonical; `.factory/epic-board.md` and `.factory/epics/` retired to Git history |

`SUBJECT_HEAD == ENTRY_HEAD`: no source/test change was made; the executed witnesses ran
on the untouched production baseline.

## 2. Board / ledger reconciliation

Canonical board = the Leamas ledger (`.leamas/ledger`); generated projection =
`.factory/generated/ledger-board.md`. The legacy Markdown board is NOT current and was
not created or edited.

| Area | Ledger record (verified via `leamas ledger show/list`) | Status | Disposition for ALS |
| --- | --- | --- | --- |
| Authority-domain migration | `EPIC-CLINEMM-ARCHITECTURE/ELMIZATION02` | blocked, depends on `E9` (deferred) | DEPENDENCY — ALS must not reopen or duplicate authority-domain migration |
| Legacy writer retirement | `EPIC-CLINEMM-ARCHITECTURE/E8` | open, deferred | DISTINCT — writer retirement != Elm diagnostic retirement |
| Diagnostics lifecycle | `EPIC-CLINEMM-TELEMETRY-CONSOLIDATION-AND-LIFECYCLE-RELIABILITY/TEL-01..TEL-05` | TEL-02 in_progress/deferred; others open | DEPENDENCY — ALS-03 must reconcile with TEL, not duplicate it |
| Upstream fork distance | `EPIC-CLINEMM-FACTORY-INFRASTRUCTURE/UPSTREAM-CATCHUP-RECON01` | open, deferred, P1 | ALIAS — ALS-07 roadmap row aliases this existing record |
| Temp diagnostic inventory | `EPIC-CLINEMM-SAFE-YOLO-SEATBELT/TEMP-INTERNAL-CONTROL-CLEANUP` | open, deferred | DISTINCT (inventory) — candidate retirement is a concrete seam |
| Historical Elm legacy TS authority removal | ACT `ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY` (archived; original verdict `IMPLEMENTATION_PASS_LEGACY_TS_AUTHORITY_REMOVED`; commit `0b7da0cee`) | closed | REUSE — its removal is what makes the shadow pair a superseded diagnostic |

`DUPLICATE_ACTS_AVOIDED`: no existing ACT/epic owned retirement of the Elm
completion-authority shadow observer pair. New epic row `EPIC-CLINEMM-ALS-01`;
roadmap rows are aliases/dependencies where overlap already exists.

## 3. Seam inventory (W1, concise)

### Authority kernels — six Elm kernel domains (the review's «five» is not a source fact)

| Domain | Elm source/bundle | Production consumer | Activation |
| --- | --- | --- | --- |
| completion-authority | `apps/vscode/elm/completion-authority/` -> `vendor/completion-authority.js` | `completion-authority-elm-authority-runtime.ts` <- `SdkController.ts:4144-4147`, `continuation-cardinality-authority.ts:78,407` | `initializeElmAuthorityRuntime` (`dogfood-diagnostic-profile.ts`) from `extension.ts`; UNCONDITIONAL, fail-closed when kernel path null |
| completion-continuation-control | `apps/vscode/elm/completion-continuation-control/` | `completion-continuation-control-elm.ts` | production wiring |
| deferred-completion-barrier | `apps/vscode/elm/deferred-completion-barrier/` | `deferred-completion-barrier-elm.ts` | production wiring |
| background-notify-authority | `apps/vscode/elm/background-notify-authority/` | `background-notify-authority-elm.ts` <- `background-notify-coordinator.ts` | production wiring |
| task-header-orchestration | `apps/vscode/elm/task-header-orchestration/` | `task-header-elm-authority.ts` + loader in `task-header-elm-shadow.ts` (`setTaskHeaderElmProductionKernelPath`, `extension.ts:146`) | production wiring |
| task-work-ledger | `apps/vscode/elm/task-work-ledger/` | `task-work-ledger/elm-bridge.ts` + `kernel-path.ts`, `kernel-integrity.ts` | production wiring |

Shared machinery: `completion-authority-elm-replay.ts` (`adaptRecord`),
`completion-authority-elm-replay.kernel.ts` (`loadKernel`, fail-closed on missing path),
`completion-authority-elm-replay.invariants.ts`.
Explicit refusal path: `getElmAuthorityCompletionDecision` returns a `failure` decision
(commit suppressed) when the kernel is not armed/loaded; no silent default-Authorize exists.

### Diagnostics

`apps/vscode/src/sdk/dogfood-feature-profile.ts` (1227 lines, `DOGFOOD_FEATURE_REGISTRY`,
25 registered features) is the typed activation registry; `dogfood-feature-activation.ts`
(`applyDogfoodFeatureActivationProfile`, called from `extension.ts`) is the production
activation seam; `dogfood-diagnostic-profile.ts` holds per-capability logic
(`initializeElmAuthorityRuntime`, unconditional). Counter-dump adapters:
`completion-authority-elm-authority-runtime-host.ts` (authority, LIVE) and
`completion-authority-elm-shadow-runtime.ts` (shadow, retired).

### Upstream boundary

Remote `s1onique/clinemm`; real upstream-sync history exists (e.g. merge commit
`167f5ca8d Merge upstream 'a6507a62' into integration/upstream-20261102`). Concrete friction:
that merge also touched the Elm completion-authority shadow pair
(`git log -- completion-authority-elm-shadow*.ts` lists `167f5ca8d` above the local
DEFAULT01 work), i.e. a retired local module remains an upstream-merge conflict surface.
No package extraction attempted.

### Capabilities (classification only, no implementation)

| Capability | Classification | Evidence |
| --- | --- | --- |
| CLI / headless entry | present | `apps/cli/src/{main.ts,commands,acp,runtime,tui}` |
| ACP adapter | present | `apps/cli/src/acp/{acpAgent.ts,index.ts,auth.ts,reasoning.ts}` |
| Editor providers / host services | partial (inspected scope) | `apps/vscode/src/services/*` (search, mcp, browser, glob) — no language-provider census performed |
| Host containment / worktrees / workers | unknown within inspected scope | not needed for the chosen candidate; not investigated under the 3-candidate budget |

## 4. Candidate shortlist (three inspected; one qualified)

### C1 — QUALIFIED — Elm completion-authority SHADOW observer pair — `SUPERSEDED_DIAGNOSTIC`

- Paths/symbols: `apps/vscode/src/sdk/completion-authority-elm-shadow.ts` (484 lines;
  `setElmShadowEnabled`, `observeElmShadowFireAndForget`, `getElmShadowRing`,
  `getElmShadowCounters`) and `apps/vscode/src/sdk/completion-authority-elm-shadow-runtime.ts`
  (73 lines; `dumpExtensionSideElmShadowDiagnostic`).
- Superseded responsibility: fire-and-forget Elm observer of the CCARD stream. Its
  production wiring was removed by
  `ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY` (`0b7da0cee`):
  the `DumpCompletionAuthorityElmShadow` Command Palette registration,
  `applyElmShadowDiagnosticProfile`, the `registry.ts` id and the `package.json`
  contribution were deleted. Both module docstrings now declare **TEST-FIXTURE ONLY**.
- Successor: `apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts`
  (`getElmAuthorityCompletionDecision`), the MANDATORY production authority with its own
  per-session Elm instances and `AUTHORITY_STAGES` chronology filter. It shares
  `adaptRecord` and `loadKernel` with the shadow, so the kernel machinery stays.
- Consumers: the ONLY importer of the shadow module is the test fixture
  `__tests__/completion-authority-elm-shadow02.test.ts` (27 tests). Remaining mentions are
  comments only: `dogfood-diagnostic-profile.ts:1188-1189`,
  `continuation-cardinality-authority.ts:73-76,385-386`,
  `completion-authority-elm-authority-runtime.ts:14`,
  `completion-authority-elm-authority-runtime-host.ts:6`.
  `completion-authority-elm-shadow-runtime.ts` has NO importer at all (only an
  `fs.existsSync` assertion at `completion-authority-elm-shadow02.test.ts:692`).
  Verified by repo-wide grep over `apps`, `sdk`, `scripts`, `evals`, `*.json`, `*.mjs`
  (excluding `node_modules`, `.git`).
- Reason to retain / retirement obligation: the fixture is the pure-Elm-kernel
  correspondence harness for the shared kernel machinery and carries the
  `ELS02-16-DEFAULT01.A-F` production-wiring-absence assertions. Retirement must conserve
  those assertions before the pair is deleted.
- Existing evidence: `completion-authority-elm-shadow02.test.ts` (27/27 PASS);
  `completion-authority-elm-real-provider01.test.ts` (5/5 PASS) on the successor.
  Smallest discriminating test: `ELS02-16-DEFAULT01.A-D` negative controls (production
  sources must NOT reference the shadow) plus `ELS02-16-DEFAULT01.F` (authority activation
  is UNCONDITIONAL); they discriminate successor selection from predecessor retention
  without touching production source.
- Expected benefit: removes a 557-line dead-from-production diagnostic pair and a
  retained merge-conflict surface.

### C2 — NOT a candidate — `task-state-shadow*` differential family — `ACTIVE_OBSERVABILITY`

`task-state-shadow.ts`, `-coordinator.ts`, `-host-wiring.ts`, `-host-msgs.ts`,
`-recorder.ts`, `-arbiter-mapper.ts` remain production-wired (`SdkController.ts:267,274`,
`extension.ts` host wiring) and registered as dogfood feature `task-state-shadow-differential`
(`dogfood-feature-profile.ts:438`). Retained.

### C3 — NOT a candidate — `task-header-elm-shadow.ts` — `ACTIVE_COMPATIBILITY` (misleading name)

It IS the production kernel loader for the task-header Elm authority: `extension.ts:146`
imports `setTaskHeaderElmProductionKernelPath`; it exports `invokeElmKernel`, consumed by
`task-header-elm-authority.ts:49`. Retained.

## 5. Gate results (G01-G06)

| Gate | Result | Witness |
| --- | --- | --- |
| G01 Identity | PASS | `raw/g01-identity.txt` — ENTRY_HEAD/TREE, clean tracked tree, empty stash list |
| G02 Composition | PASS | `raw/g02-real-provider01-vitest.log` (successor authority decides HOLD/AUTHORIZE/FAILURE through the real compiled Elm kernel; 5/5) and `raw/g02-g05-shadow02-vitest.log` (production-selection assertions ELS02-16-DEFAULT01.A-F; 27/27) |
| G03 Discrimination | PASS | ELS02-16-DEFAULT01.A-D negative controls on production sources (`extension.ts`/`registry.ts`/`package.json` must NOT reference the shadow); ELS02-16-DEFAULT01.F discriminates armed vs unarmed authority (`init(null)` -> fail-closed OFF vs `init(KERNEL_PATH)` -> enabled). Real-provider01 discriminators A/B/C separate HOLD/AUTHORIZE/FAILURE |
| G04 Retirement boundary | PASS with one bounded obligation | every relevant consumer enumerated (section 4, C1); sole remaining consumer is the test fixture; no public SDK/CLI/export surface exposes the shadow; STRUCTURAL grep plus `ELS02-16-DEFAULT01.E` runtime check. Retirement MUST conserve the fixture assertions |
| G05 Conservation baseline | PASS | `completion-authority-elm-real-provider01.test.ts` 5/5 on SUBJECT_HEAD; `completion-authority-elm-shadow02.test.ts` 27/27 |
| G06 No production delta | PASS | `git status --porcelain=v1` shows only the new evidence directory; production files unchanged; repository-hygiene PASS; extension typecheck EXIT=0; the pre-existing `completion-authority-elm-authority-counter-dump01.test.ts` failure is independently pre-existing (stale regex expecting `prefix +` while `registry.ts:220` uses a template literal) and NOT caused by this ACT |

Evidence labels: G01 REAL_PRODUCTION_SEAM (git identity); G02/G03/G05 REAL_PRODUCTION_SEAM
(real compiled Elm kernel through the incumbent vitest harness); G04 STRUCTURAL plus one
SYNTHETIC_REAL proxy assertion (`fs.existsSync`); G06 REAL_PRODUCTION_SEAM.
No LIVE claim; no VSIX; no live IDE qualification.

## 6. Next ACT (one only)

Recommendation: **`ACT-CLINEMM-ALS-03`** — bounded retirement of the superseded Elm
completion-authority shadow observer pair.

- Removal surface: `apps/vscode/src/sdk/completion-authority-elm-shadow.ts` and
  `apps/vscode/src/sdk/completion-authority-elm-shadow-runtime.ts`, plus the single
  fixture coupling in `__tests__/completion-authority-elm-shadow02.test.ts`.
- Qualified successor to preserve: `completion-authority-elm-authority-runtime.ts`
  (`getElmAuthorityCompletionDecision`), `completion-authority-elm-replay.ts` (`adaptRecord`),
  `completion-authority-elm-replay.kernel.ts` (`loadKernel`), and the
  `initializeElmAuthorityRuntime` unconditional activation + fail-closed semantics.
- Allowed file scope: the two shadow modules + `completion-authority-elm-shadow02.test.ts`
  + the comment-only mentions in `dogfood-diagnostic-profile.ts`,
  `continuation-cardinality-authority.ts`, `completion-authority-elm-authority-runtime.ts`,
  `completion-authority-elm-authority-runtime-host.ts`.
- Explicitly protected: `completion-authority-elm-authority-runtime*.ts`,
  `completion-authority-elm-replay*.ts`, `registry.ts:220` + `extension.ts:2183`
  (authority dump command), `task-header-elm-shadow.ts`, and every `task-state-shadow*` module.
- Before/after conservation: re-run `completion-authority-elm-real-provider01.test.ts`
  (must stay 5/5); keep the `ELS02-16-DEFAULT01.A-F` assertions (they assert production
  absence and do not need the shadow module itself); preserve
  `completion-authority-elm-authority-counter-dump01.test.ts` (fix only its stale regex if
  the ACT explicitly owns it — otherwise leave as pre-existing P2).
- Formal correspondence obligations: NONE tied to the shadow pair — no VTK/Dafny
  qualification was found bound to `completion-authority-elm-shadow*.ts`; the qualified
  artifacts bound to the completion-authority authority live on
  `completion-authority-elm-authority-runtime.ts` and must be conserved unchanged.
- Rollback / retirement preconditions: the shadow has no production wiring; deletion is
  reversible from Git. No live qualification required beyond existing source gates.
- Concrete evidence gap: none blocking; operator-only live qualification NOT required for
  this diagnostic retirement (no live consumer).
- Recommendation: ALS-03 (existing episode) — NOT authorized by this ACT.

## 7. Terminal disposition

**D1 ARCHITECTURAL_LEVERAGE_BASELINE_ESTABLISHED** (source-qualified only).

Board/ledger integration complete; identity and G01-G06 green for one bounded retirement
candidate; next owner/ACT identified (`ACT-CLINEMM-ALS-03`). No production removal and no
live qualification claimed. Candidate retirement is NOT authorized by this ACT.
