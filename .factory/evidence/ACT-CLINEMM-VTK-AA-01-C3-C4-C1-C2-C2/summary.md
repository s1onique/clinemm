# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2 — partial (W0 + first RP-09 witness) — D6

## W0 (accepted, verified against the actual repository)
- ENTRY actual HEAD/TREE: d0f3811fbe2ba6b8cc20b7420533507d157f8876 / 223a9471ba23f720adc1846f068b7aacea78379e (evidence-only C2-C1 commit), tracked tree clean, no in-progress Git operation.
- SEP01-baseline-vscode protected stash present, untouched. Two pre-existing PRUNABLE worktrees (not owned by this ACT): /private/tmp/acos-base-0f9, /private/tmp/wt-bjcc04c1 — not removed.
- Predecessor source 400377a2dcc799eb4ac7ca4c5a09e0d94b3756bb / tree 6d8b9b6098355ec397daa57c641ace8b9d3e9275 confirmed.
- .factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C1/SHA-256SUMS: 23/23 OK.
- Frozen model tools/formal-verification/verification/aa01.auto-approval-authority.dfy SHA-256 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3 (unchanged).

## W1 cohort 2a (RP-09) — witness established, MUTANT NOT EXECUTED
- Inspected actual assembly: AgentRuntime stream keying in sdk/packages/agents/src/agent-runtime.ts (~line 9603): `const key = event.toolCallId ?? \`tool_${event.index ?? nextToolIndex}\``. Occurrence identity IS the toolCallId, not the input text.
- A09-7 in the P09 suite uses two SEPARATE `toolCallStep` steps => two distinct model requests, NOT one tool-call batch. Confirmed by reading the seam (`ScriptedModel.stream()` shifts one step per request, `toolCallStep` emits finish{tool-calls}).
- Added A09-9 to apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts: ONE genuine model response (single ScriptedModel step) emitting TWO complete tool-call-delta events with DISTINCT toolCallIds and IDENTICAL command text, then finish{tool-calls}. Bound scoped ALL (driveSessionAutoApprovalOverride("all")) avoids a missing-pending wait masking a collapse. Assertions: ONE genuine model response; exactly TWO counted invocations; distinct identity set {A,B}; each admitted exactly once; identical command bytes; no own pending; one authority evaluation per distinct occurrence; both approved by the actual selected authority.
- Executed baseline (authoritative checkout, bun x vitest, base config): P09 suite 9/9 PASS before the edit (w1-a09-9/p09-baseline-with-a09-9-report.json holds the post-edit 10/10 PASS run).
- A09-9 executed GREEN: P09 suite 10/10 PASS, 0 fail.

## Why the RP-09 mutant was NOT executed (precise prerequisite)
- `@cline/agents` is NOT vitest-aliased: apps/vscode/node_modules/@cline/agents -> ../../../../sdk/packages/agents and package.json `exports.import` = ./dist/index.js. The producer mirrors apps/vscode/node_modules as a SYMLINK to the authoritative checkout, so in the isolated worktree `@cline/agents` resolves to the AUTHORITATIVE PREBUILT dist, not to the worktree's sdk/packages/agents/src/agent-runtime.ts. Mutating the isolated SDK source would be unobserved (and would violate the producer's own containment intent).
- Required minimal local import binding (alias @cline/agents -> <worktree>/sdk/packages/agents/src/index.ts, verified inside the worktree, applied identically to baseline/variant/restore) + a roster variant (RP-09 input-text coalescing of the actual keying predicate) are NOT implemented/executed in this run.

## Honest disposition
LOCAL TERMINAL DISPOSITION: C2-D6 (partial), NOT D1 and NOT a closed batch.
NOT ESTABLISHED: RP-09 mutant kill; RP-11 separate later-revival; RP-12; RP-14; RP-06 residual + SP-AUTO-IDENTITY-ORDER; isolated campaign for this ACT; independent scoped replay for this ACT; SHA-256SUMS manifest of a completed deliverable set.
No VSIX build/install, no UI launch, no push, no reset, no stash pop performed.
