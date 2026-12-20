# ACT-CLINEMM-CHP-02-C4 — Providers, models and inference controls

Terminal disposition: D1 CHP02_C4_PROVIDER_MODEL_COHORT_SOURCE_CLOSED
(bounded to this cohort; never comprehensive parity and never live inference efficacy)

## W0 — custody, pins, bounded C3 cleanup

Custody: checkout /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review, branch main,
origin git@github.com:s1onique/clinemm.git, ENTRY_HEAD b06e2f048c5b456cfcf11a9bebedcbfe38fcc9c1 /
ENTRY_TREE c8f12bacb3e6e192e355ff8fb57b3da6a9e26ed0, tracked+staged clean, no active git operation
(only the inert .git/AUTO_MERGE file), no stash (refs/stash absent).

Predecessor: C3 evidence manifest verified 13/13 OK; C3 reported SHAs (f38b9fbde / 0d7fc43d4)
are present in history, and no ancestry floor was enforced; C1 manifest references to mutable
canonical projections were treated as legitimate successors, not corruption. No historical manifest
was rewritten. Comparison pins unchanged (clinemm-current 20a7e051, clinemm b789838, opencode v2.6.6
bd15a6c2 — bare snapshot /private/tmp/chp-opencode-stable tag v2.6.6 verified; OpenCode dev 285ae0a4
observed only and absent from local custody).

Bounded C3 carry-forward:
- P1 (negative-search exit status): replayed all six relevant commands. No-match commands exit 1,
  not 0: R1 (depth|nesting|max_?depth|recursion on session/team + tools/team + apps/cli/src/runtime)
exit 1 empty; R2 (broad subagent_depth/maxDepth) exit 0 with only unrelated matches; R3 spawn_agent
  exit 0; R4 (\belm\b in packages) exit 1; R5 (.elm|Platform.worker in packages apps) exit 1; R6
  background-notify exit 0 with the same non-kernel matches. Scope wording aligned to actual roots
  (R5 searched `packages apps`, not the "whole pinned tree"). Substantive ONLY claims not contradicted;
  the two C3 rows were not reworked. Predecessor receipt preserved; correction receipt added.
- P2 (agent.subagent awaited vs background): confirmed from pinned source. ClineMM spawn-agent-tool.ts
  execute() awaits subAgent.run(input.task) (description: waits for the sub-agent to finish; timeoutMs
  300000; no job handle). OpenCode tool/plugin/subagent.ts returns backgroundResult(child.id, wait, join)
  with status "running" right after subagents.start(recovery), delivering the report later through the
  inbox/background-result path. No claim of equivalence; source-bound adoption lead recorded.
- P3: C3 reopens (automation dispatch, inbound remote session access, VS Code subagent capability gate)
  carried unchanged for later cohorts.

## W1 — provider / inference production surface map

See provider-surface-map.md (all anchors are pinned blobs resolved with git rev-parse at the pins).
Shared shape: operator config -> registry -> model resolution -> request builder -> transport ->
usage/response normalization -> operator surface. Protocol families: OpenCode in packages/ai-rs
protocols/* and packages/ai/src/providers/*; ClineMM ProviderProtocol anthropic | gemini |
openai-chat | openai-responses | openai-r1 | ai-sdk with ProviderClient families. Hosted accounts,
quotas and reachable endpoints are not established by code.

## W2 — nine admitted rows + one new in-domain id

See cohort-mapping.md and the canonical catalogue. Results: eight PARTIAL_OVERLAP/KEEP
(catalog, custom, local, auth, switch, reasoning, cache, usage) and one OPENCODE_ONLY/ADOPT
(provider.warming). New id: provider.discovery (PARTIAL_OVERLAP/KEEP, endpoint model-list discovery).
All nine rows and the new row carry STATIC_PRODUCTION_PATH on both sides, bilateral implementation
anchors, an explicit contract (actor / precondition / action / observableResult / failureAuthority)
with common and differing dimensions, and a named missing dimension where one exists.

## W3 — evidence standard

Only existing substrate used: factory/inventories/harness-parity/{capabilities,coverage}.json,
validator/tests and renderer in factory/scripts/harness-parity/, generated projections in
docs/upstream-parity/. No parallel evidence DB or spreadsheet. Negative searches carry exact
commands, actual exit statuses and inspected exclusions (negative-searches.txt).

## W4 — gates and determinism (actual)

- bun test factory/scripts/harness-parity/ -> 36 pass, 0 fail, 47 expect() calls, 3 files.
- bun factory/scripts/harness-parity/validate.ts -> PASS, capabilities 97, coverageRows 22, failureCount 0.
- render-matrix.ts rendered twice: identical SHA-256 for all four projections (render-hashes-run1/2.txt).
- Host gates on committed subject 6346b551ab6a77bc7bcda1b57bec7b6e71b9ca28 (tree 3a9205b952ced7ce5cc3198d533d7009926ebc93):
  repository-hygiene exit 0 (22517 tracked paths, 0 ephemeral root fixtures); extension-typecheck exit 0
  (bun run protos && bunx tsc --noEmit && check-types:compat && check-types:webview).

## Counts

Baseline (C3): 96 ids = 67 UNQUALIFIED + 24 PARTIAL_OVERLAP + 4 CLINEMM_ONLY + 1 OPENCODE_ONLY;
intent 66 UNREVIEWED + 29 KEEP + 1 ADOPT.
After C4: 97 ids = 58 UNQUALIFIED + 33 PARTIAL_OVERLAP + 4 CLINEMM_ONLY + 2 OPENCODE_ONLY;
intent 57 UNREVIEWED + 38 KEEP + 2 ADOPT.

## Limitations

Static comparison only. No provider request, login, credential read, paid trial, local-model launch,
dependency install, upstream execution, push, release, packaging or VSIX. Configured cache policy is
not a cache hit; an estimate is not an invoiced cost; compatible HTTP shape is not full behavioural
compatibility. Unresolved dimensions and exact reopens are listed in counts-and-unknowns.md.
Chosen CHP-03 leads are in chp03-shortlist.md (no execution).
