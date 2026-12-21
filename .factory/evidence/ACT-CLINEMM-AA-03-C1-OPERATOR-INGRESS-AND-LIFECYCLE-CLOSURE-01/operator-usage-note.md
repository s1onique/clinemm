# ACT-CLINEMM-AA-03-C1 — Operator usage note (source-qualified, NOT live-certified)

This note is SOURCE-QUALIFIED only. Nothing here was exercised in a live VS Code
or VSCodium extension host by this ACT; the live qualification below is
deliberately left to the operator as a separate decision.

## 1. Availability (activation)

- Capability: the task-scoped read-only evidence view (`inspect_task_evidence`).
- Registry entry: `task-evidence-view` in
  `apps/vscode/src/sdk/dogfood-feature-profile.ts`, classification
  `SECURITY_OR_AUTHORITY` / `EXPLICIT_OPT_IN`, with
  `stableDefault: false` and `dogfoodDefault: false`.
- Effective activation: `applyDogfoodFeatureActivationProfile` (called from
  `apps/vscode/src/extension.ts`) — the explicit operator override wins in
  either direction; the profile only fills the absent case.
- Override variable: `CLINEMM_TASK_EVIDENCE_VIEW=1` (operator-set; `0` forces OFF).
- **Enabling the capability is availability, NOT authority.** With the
  capability enabled and no recorded grant, the model receives a bounded
  `grant_absent` refusal and no data.

## 2. Authorizing one current-task view (the operator control)

1. Open the task whose evidence view you want to authorize (the control resolves
   the ACTIVE task through the host — you cannot type a task id into it).
2. Run the command **`ClineMM: Authorize Task Evidence View (read-only, this
   task)`** from the Command Palette (command id `cline.authorizeTaskEvidenceView`).
3. Pick ONE view from the closed vocabulary:
   - `ledger_state` — committed revision, lifecycle status, completion policy,
     round accounting and bounded obligation counts;
   - `obligation_summaries` — bounded per-obligation summaries (identity, state,
     assurance requirement, whether a condition exists, receipt/attestation counts);
   - `qualification_status` — qualification requirement, coverage flag, current
     authority outcome and bounded counts.
4. Confirm the modal dialog, which names the exact task and the exact view and
   states the effect: model **read-only** inspection of that one view while the
   capability is enabled and the grant stands. Cancelling or dismissing the
   dialog authorizes nothing.
5. The status message reports the ACTUAL registry outcome (recorded / already
   standing / refused with the reason) and whether the capability is currently
   enabled or disabled.

Repeated model reads inside that valid standing grant are not repeated approval
requests and do not re-prompt. The grant is scoped to one task identity and one
view: a different view is refused with `view_not_granted`, and a different task
is refused with `grant_task_mismatch`.

## 3. Seeing the standing grant and revoking it

- Run **`ClineMM: Revoke Task Evidence View Grant (this task)`**
  (`cline.revokeTaskEvidenceView`). It reads the grant registry itself (there is
  no UI-only grant state), names the exact task and view in its modal, and
  revokes only after you confirm. A declined dialog changes nothing.
- After revocation the model-facing read returns `grant_revoked` and no data.
- Disposing/replacing the task's ledger binding also releases the grant; a stale
  binding discloses nothing (`stale_binding`).

## 4. What the grant never authorizes

No filesystem or path access, no arbitrary resource locator, no raw evidence
records or free-form record bodies, no other task, no write, no approval, no
execution, no renewal and no settlement authority. There is no grant extension
or scope widening: authorizing a different view requires revoking the standing
grant first (`existing_grant_conflict`).

## 5. Limitations of this source qualification

- The control handlers, the operator port, the grant ingress, the registry and
  the model-facing tool were exercised through the REAL production functions with
  a scripted operator port and fabricated task identities
  (EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL). The VS Code modal
  binding itself (`createTaskEvidenceViewOperatorPort`) is source-witnessed only.
- The reported response size is the UTF-16 code-unit length of the exact
  model-facing tool payload (`JSON.stringify(...).length`), bounded at 4096. Any
  provider/transport envelope added outside the tool is NOT covered.
- Live qualification (an actual extension host, an actual operator dialog, an
  actual model read) remains a separate operator-owned step; this ACT did not
  enable the feature on the operator's machine, did not pre-grant any task and
  did not install or publish anything.
