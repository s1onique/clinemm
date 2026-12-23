# W1 — Classification inconsistency: contract discriminator

## Exact subject
`apps/vscode/src/sdk/sdk-tool-policies.ts` (the incumbent tool-classification/decision seam).

## The two incumbent read-class sets DISAGREE for `inspect_json`
- `buildToolPolicies()` (lines 68–82) registers `inspect_json` in the FIRST `set([...])` group
  with `{ autoApprove: false }`, under the comment (lines 78–81) "Read-class because it opens
  no resource and mutates nothing". This registration forces the SDK to route the tool
  through `requestToolApproval` (otherwise the SDK defaults unlisted tools to auto-approved).
- `isReadTool()` (lines 99–116) enumerates the read-class predicate that governs readFiles
  auto-approval. It lists read_files / read_file / list_files / list_code_definition_names /
  search_codebase / search_files / code_intelligence / scoped_integrity_verify — and OMITS
  `inspect_json`.
- Consequence: `isToolAutoApproved("inspect_json", settings)` falls through `isReadTool` false →
  `isEditTool` false → `isCommandTool` false → `isBrowserTool` false → not MCP → `return false`
  (line 1218). So `inspect_json` is NEVER auto-approved, even under `actions.readFiles = true`.

## Reviewed existing contract (AA-05-10)
`.factory/evidence/ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01/w1/seam-map.md`
line 12 states verbatim:
> `apps/vscode/src/sdk/sdk-tool-policies.ts` — `inspect_json` added to the read-class list
> (`buildToolPolicies` + `isReadTool`), i.e. governed by the incumbent readFiles auto-approval
> authority; no new approval default.

The committed source added it to `buildToolPolicies` only. The reviewed contract and the
shipped implementation therefore CONTRADICT each other for `isReadTool`.

## Executed RED at the real seam (unchanged legitimate authorization)
Focused witness `apps/vscode/src/sdk/aa0511c3.classification-consistency.witness.test.ts`
(4/4 PASS; `w1/red-witness.tests.log`, rows `w1/red-witness-rows.json`):
- RED-1 `buildToolPolicies.inspect_json = { autoApprove: false }`; `isReadTool("inspect_json") = false`;
  control `isReadTool("read_files") = true`.
- RED-2 under `DEFAULT_AUTO_APPROVAL_SETTINGS` (`actions.readFiles = true`):
  `isToolAutoApproved("inspect_json") = false`; control `isToolAutoApproved("read_files") = true`.
- RED-3 real `SdkInteractionCoordinator.handleRequestToolApproval`: `publications = 1`,
  `rawAwaitingApprovalPhaseWrites = 2`, `distinctCommittedWaits = UNKNOWN`, `approved = true`.
The C2 harness `aa0511c2.composed-workflow.test.ts` was re-run (14/14 PASS; `w1/c2-harness-rerun.log`)
and reproduces the same negative delta (`afterPublications = 1`, `strictDecrease = false`).

## Is the prompt redundant, or required by an independent restriction/consent?
DISCRIMINATOR witness (executed, same file):
- `isEditTool("inspect_json") = false`, `isCommandTool("inspect_json") = false` → no shell/edit
  authority is involved, so no command-policy or edit-authority ASK applies.
- `runStructuredDataInspectionToolRequest({ ..., path: "/etc/passwd" })` → `status = refused`,
  `reason = request_invalid`, `emittedChars = 0`, `dataScope = caller_supplied_content_only`.
  The strict zod schema has no path/uri/ref/root/grant field, so a request cannot name a resource.
- The kernel `structured-data-inspection.ts` imports types only: no fs, no child_process, no
  net, no eval/Function, no regex. `inspect_json` opens no path, resolves no reference, spawns
  no subprocess, mutates nothing, confers NO authority (dataScope always
  `caller_supplied_content_only`).
Therefore there is NO independent restriction or protection that requires the prompt. The
prompt is the classifier's fail-closed default for an UNCLASSIFIED tool, and the SOLE cause is
the `isReadTool` omission — NOT an independent protection. This is established by the
discriminator above, not merely by the presence of the mismatch.

## No independent protection is being conserved by the current prompt
- No filesystem/root boundary is involved (no resource access).
- No native-read protection authority (AA-05-02-C2) is involved.
- No command authorization (shell policy) is involved.
The incumbent readFiles authority already governs read_files / search_files /
scoped_integrity_verify on the same footing.
