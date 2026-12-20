# C7 — CHP-03 selective experiment shortlist (decision-relevant only; design only, none executed)

1. Session continuation correspondence across clients (surface.cli/tui/ide/acp): create a session in one
   supported client, continue it in another, assert identical transcript/events and explicit exit statuses.
   Decision: whether multi-client continuation can be claimed as a workflow.
2. Inbox interaction semantics (ux.inbox): submit two prompts during an active run, edit/reorder one,
   witness queue state, delivery order and acknowledgement; simulate a failed send to compare durable
   outbox behaviour (OpenCode) vs session-local handling (ClineMM).
3. Review workflow state correspondence (ux.review): make an agent edit, open review in both, assert the
   displayed diff matches workspace bytes and that accept/reject has an explicit, observable effect.
4. Native notification delivery (ux.notifications): with window unfocused, trigger a background completion/
   approval; witness OS notification appearance, click routing to the right session and preference gating.
5. Workspace picker restoration (ux.workspace.picker): switch between two workspaces, restart, assert
   selected path and its sessions restore; compare with host-workspace/--cwd workflow friction.
