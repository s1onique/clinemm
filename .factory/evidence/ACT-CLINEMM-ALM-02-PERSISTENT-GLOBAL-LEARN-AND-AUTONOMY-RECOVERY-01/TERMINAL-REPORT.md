# ACT-CLINEMM-ALM-02 — TERMINAL REPORT

Short ID: ALM-02 · Date: 2026-12-30

Terminal decision: **D1 — ALM02_PERSISTENT_GLOBAL_LEARN_AND_MEASURED_AUTONOMY_RECOVERY_SOURCE_QUALIFIED**
(source-qualified; installed/live dogfood handoff remains a separate
operator-controlled step, so installed status is UNBOUND).

* ENTRY_HEAD: `a8e2032c7e1d8456515883d69c6ba7bf7d37b461`
* QUALIFYING source subject: `cbd4785427ab9b8a0bd3f8ade503253068ea9ecf`
  (tree `c562a6d7ed4b92962c26a3af8ab4bb257835b760`)
* FINAL HEAD: the evidence-only commit on top of the qualifying subject
  (this evidence root only; no bound source drift). Exact FINAL HEAD/tree is
  reported at delivery and recorded in the ledger attestation.

## Source/formal delta (bounded)

* Production: one persistent global boolean `clinemmApprovalLearningEnabled`
  (proto tags `Settings.197`, `UpdateSettingsRequest.55`, lower_snake_case),
  StateManager global state key, operator settings path only; SdkController
  global Learn resolution/binding; session-auto-approval global preference
  owner; webview ONE global Learn toggle in the approval menu (no per-task
  preview/confirm); AutoApproveBar truthful summary.
* Formal: successor model `alm02.global-learn-lifecycle.dfy` + harness
  (50/19 verified, 0 errors; 0 audit findings; **12/12 semantic mutants killed**
  — see w3a/FORMAL.md) and compiled correspondence oracle
  `alm02.correspondence-harness.dfy` + runner + frozen manifest (w3c/W3C.md).
* Tests: `alm02.w1.global-learn`, `w1.host-binding`, `w1.persistence`,
  `w2.panel` (30 tests on final subject); webview gate tests in existing suites.
* EXISTING_FORMAL_MODEL_DELTA = NONE (C1/C2/C3 models, harnesses, evidence and
  the 108-row / 103-row corpus bytes untouched; CORPUS_DELTA = NONE).
* PRODUCTION_DELTA = bounded global Learn implementation only.

## Preference storage, ownership, activation and revocation rule

* Storage: durable global StateManager setting (ClineFileStorage), default
  absent/false = ordinary behaviour; written ONLY through the operator
  settings RPC (`updateSettings`), acknowledged host state projected to the UI
  (no React shadow truth; a failed durable write never shows success).
* Activation: selected → per-task automatic derivation of the current
  independently authorized envelope (workspace roots, route/backend, network/
  SSH capability settings) at supported task admission; internal per-task
  owner/session/generation/exact-capability binding; no token transplant across
  tasks/owners/generations/restarts/ABA; no widening of the approved capability.
* Revocation: disabling the global preference revokes the Learn-generated
  binding and stale in-flight admissions (final receiving guard re-validates
  global consent + generation + exact per-entry capability); ordinary settings
  restored (no implicit ALL); already-started legitimate children follow the
  existing cancellation/lifecycle behaviour.

## Qualification summary (final subject `cbd478542`)

* Focused ALM-02 tests: 4 files, 30/30 passed (`cmd_my9apo9f7e5sfik9`).
* Incumbent ALM C1/C2/C3 regressions: 5 files, 73/73 passed (`cmd_my9aqebhb9p5lkms`).
* `check-types` wrapper (protos → tsc → compat → webview): exit 0 (`cmd_my9anwab8g10kc7o`).
* Repository hygiene: PASS (`cmd_my9apo9fz7k62a7p`).
* W3c correspondence: exact_match, 17 oracle keys, 13/13 controls rejected for
  intended cause, guard-necessity ablation demonstrated (`cmd_my9aoaap7vy5j37e`).
* Paired friction (W2 F01): ordinary ALL card 1 → global Learn card 0, strict
  delta ≥ 1 with same delivered fact and start conservation (w2/W2-PANEL.md).
* proto lint: exit 0, findings only on PRE-EXISTING baseline fields; the ACT's
  new fields comply (w4/W4-QUALIFICATION.md).
* biome apps/vscode: remaining diagnostics only in gitignored `tmp/` scratch
  (baseline, not owned); zero owned diagnostics.

## Honest scope limits

* Evidence class SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (real vitest seams,
  real ClineFileStorage bytes, real AgentRuntime/approval callback/registered
  run_commands/CommandJobManager with an inert fixture backend).
  LIVE / MODEL_ADOPTION / OS_STARTS = NOT_OBSERVED; WAIT_REDUCTION =
  NOT_MEASURED; LIVE_RESTART_NOT_OBSERVED (host recreation is SYNTHETIC_REAL).
* INSTALLED_ARTIFACT = UNBOUND: no packaging, VSIX, install or GUI by this ACT.
* Containment is the existing policy plus the measured receiving obligation,
  not an OS-enforcement proof.
* C3 known E5 aggregate discrepancy is preserved as historical status
  (104/105 retained); C4 and other parked tracks retain their dispositions.
* Host-gate verification on the final committed subject is requested through
  the ledger; local PASS is not host verification.
