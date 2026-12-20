# ACT-CLINEMM-AA-02 — Incident observation and limitations

## What was observed (LIVE_UI_OBSERVATION, operator screenshot)

- Filename: `2026-12-20, 18:45:11` (timezone unasserted).
- Context: TDP-01-C1 dogfood.
- A shell command requesting passive inspection of ClineMM-generated
  executable-obligation-set / declaration / authorization / work-ledger-init JSON
  files remained **pending for manual approval**.
- Task UI displayed **Auto-approve: ALL — this task**; the header reported
  **waiting for tool approval**.
- A preceding shell command had completed.
- The observed command contains local reads and output separators, with absolute
  paths under the running extension's session-data directory. It does not visibly
  request mutation or networking.

## What the screenshot does NOT prove (limits)

- It is a UI observation only. It does **not** prove the underlying decision
  (`kind` / `source` / `reason`), the effective policy, the file contents, or
  whether dispatch was admitted.
- No raw session-file contents, credentials or authorization-bearing material
  were read to qualify this ACT.
- The incident's exact command string was not available as machine-readable input;
  the reproduction therefore models the described shape (absolute reads under the
  out-of-workspace session-data directory) with a disposable fixture.

## Authority relationships inferred and then tested

- The session-data directory
  (`~/.vscodium-clinemm4/cline-data/sessions/...`) is **outside** the workspace
  root (`.../clinemm-fourth`). Under task-ALL, the canonical command policy still
  runs the workspace realpath path-authority gate for R0 path-bearing safe rules
  (step 2 before "all" mode step 3). An out-of-workspace operand ⇒ ASK
  `host_workspace_realpath_authority`.
- "ALL" is the host command mode `all`; it does not override the workspace
  resource boundary, explicit deny, task identity, or operator revocation.

## Not-claimed

`LIVE_QUALIFICATION = NOT_EXECUTED`; no VSIX built/installed; no push; no
production session data touched; no authority expanded. Source qualification is
NOT live qualification.
