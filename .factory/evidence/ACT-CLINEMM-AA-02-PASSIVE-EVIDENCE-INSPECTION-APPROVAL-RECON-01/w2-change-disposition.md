# ACT-CLINEMM-AA-02 — W2 change disposition

## Disposition: **NO PRODUCTION SOURCE CHANGE** (W1 warrants no code repair)

W1 reproduced an **intentional workspace resource-boundary refusal**
(`ASK host_workspace_realpath_authority`) for a passive read of files under the
session-data directory, which is outside the configured workspace root. Under
task-ALL the displayed setting, effective host policy, authoritative decision,
dispatch state and displayed pending state all **correspond**:

- displayed `ALL — this task` ⇔ active session override `all` (accurate);
- effective host policy ⇔ `mode: "all"` composed over base (accurate);
- decision ⇔ `ASK host_workspace_realpath_authority` (intentional, attributable);
- dispatch ⇔ not admitted (ASK does not dispatch);
- displayed pending state ⇔ `awaiting_approval` ⇒ `"waiting for tool approval"`
  (accurate).

Because the refusal is correct and the display corresponds, no misleading
presentation was established and no defect on the decision/projection seam was
reproduced. Per the ACT's non-goals, `ALL` must not be changed to override the
workspace resource boundary, and no governed shell read was broadened.

## Why eliminating the prompt is a policy decision, not a bug fix

The files live under `~/.vscodium-clinemm4/cline-data/sessions/...`, which is
outside the workspace root `.../clinemm-fourth`. A passive read of them via
shell is refused by the workspace realpath path-authority boundary. Removing the
prompt would require one of:

1. an explicit **workspace/temporary-external-root grant** covering the
   session-data directory (a new delegated authority — out of scope); or
2. a **narrowly typed task-scoped passive-inspection interface** under existing
   trusted authority.

On (2): the only existing passive inspection facility is
`apps/vscode/src/sdk/historical-admission-audit.ts`, and its sole production
consumer is the **operator-facing** `ClineMM: Open Diagnostics` quick pick
(`apps/vscode/src/hosts/vscode/diagnostics-quick-pick.ts`, delivered by
HAA-02-P2). It is not agent-facing and not reachable from a model's
`run_commands`. The current contract does **not** authorize agent/task-scoped
read access to the session-data directory, so per the ACT's W3 instruction the
interface is **deferred** and documented as an operator decision.

## What is preserved

- Single-version tool-call authority; explicit approve / decline / stop /
  revocation semantics; protected-resource / workspace / task-identity /
  mandatory host-policy checks — all unchanged.
- No diagnostics were added; no runtime capability was introduced (so the
  dogfood feature registry is unchanged).
- Production delta = NONE; only a new test-scope witness was added.

## Operator next step (product-policy decision)

If passive inspection of the session-data JSON files should not prompt, the
operator must choose explicitly between (1) grant path authority for the
session-data root, or (2) authorize a narrowly typed task-scoped passive
inspection interface reusing the existing trusted authority. Neither is
implemented here.
