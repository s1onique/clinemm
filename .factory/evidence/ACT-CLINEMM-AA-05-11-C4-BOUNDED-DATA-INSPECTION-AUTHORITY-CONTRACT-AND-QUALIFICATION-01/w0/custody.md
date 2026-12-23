# W0 — custody and operator contract decision

## Qualifying checkout (authoring-time verified, clean)
- clinemm-fourth HEAD = 951a327f844dea4df2c592a51c99e85483b3a6a2
- tree = c6706895c90531a67e51cf47c15dacf74dda40c8
- `git status --short` at start: EMPTY (clean) — this is C3 witness/evidence successor.
- C3 witness commit 7b60403e4; evidence successor 951a327f8 / tree c6706895c (matches).
- No autonomous fetch, merge, checkout integration, reset, push, stash, packaging, install or deploy was performed.

## Focused fresh run on the exact subject before any edit
- `bunx vitest run src/sdk/aa0511c3.classification-consistency.witness.test.ts` → 4/4 PASS.
- `bunx vitest run src/sdk/aa0511c2.composed-workflow.test.ts` → 14/14 PASS
  (P3 scoreboard at that moment: before 1 publication / after 1 publication, strictDecrease=false).

## OPERATOR CONTRACT DECISION (explicit operator answer, recorded this session)
Question put to the operator (W0 gate): which eligibility/consent boundary is authorized?

Operator answer: **Option A** —

> Authorize the bounded consistency correction: add `inspect_json` to `isReadTool` so it is
> governed by incumbent `settings.actions.readFiles` (auto-approve only when readFiles
> enabled; fail-closed otherwise), then execute full C4 qualification.

### Operation in scope
`inspect_json` — the existing pure, bounded structured-data inspection over JSON text the
caller ALREADY supplies. Closed strict schema (`operationId`, `content`, `mode`, optional
`location`/`fields`/`match`). No path, URL, file reference, resource acquisition,
shell/interpreter, executable content, network, mutation, command wrapper, authority
promotion or containment change.

### Permitted input domain
JSON bytes already supplied to the operation. How those bytes were acquired is NOT proven
or claimed by this ACT; external resource access stays independently governed.

### Applicable existing setting / consent gate
`AutoApprovalSettings.actions.readFiles` via `isReadTool()` → `isToolAutoApproved()`.
Fail-closed (ASK / approval card) whenever that authority is absent, disabled, revoked,
stale, overridden, or otherwise not established.

### Effect on user-visible consequence
With default settings (`actions.readFiles === true`) the approval card for a lawful
`inspect_json` call is no longer shown. Every other consent and protection requirement is
unchanged. No unconditional approval; no alteration to permission defaults.

### Authorization boundary (explicitly NOT authorized)
No general approval policy, no shell-eligibility broadening, no credential/filesystem-root
expansion, no silent authorization of previously disallowed resource access, no authority
promotion, no bypass or alternate authorizer, no permission-bearing data fields.

## Custody of predecessors
- AA-05-11-C1 evidence + formal model preserved (not modified): 46 verified model, 8 witnesses,
  40-row correspondence, 8 semantic mutants, 10 comparator controls; re-executed below.
- AA-05-11-C2 harness preserved; only the two assertions that encoded the pre-correction RED
  behaviour (N2, N8) were updated to the corrected contract with explicit supersession notes.
- AA-05-11-C3 witness preserved as historical RED characterization; RED-1..RED-3 updated to the
  corrected contract with an explicit C4 supersession header.
- Historical 25/25 CONTEXT_UNAVAILABLE is unchanged; parent 24 ASK / 1 ALLOW remains a
  SAFE_ONLY counterfactual, never a reconstruction of actual historical approval decisions.
