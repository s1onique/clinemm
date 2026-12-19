# ACT-CLINEMM-SDK-AFV-01 — Admission, custody and prior-evidence separation

## Entry (admission)
- Checkout origin: git@github.com:s1onique/clinemm.git
- ENTRY_HEAD: 3c74672e886056b3b51bc592bcaa2c4a0202d315
- ENTRY_TREE: 849d8576b2258cc0c20a0c4f5bab756134d3a5d6
- branch: main, upstream: origin/main
- tracked working tree: clean
- protected stashes: stash@{0} "On main: SEP01-baseline-vscode" (preserved, untouched)
- worktrees: canonical checkout + two prunable detached worktrees in /private/tmp (foreign, untouched)

## Qualification subject (implementation commit)
- HEAD: 876ccf9f8160904b2f4a35d7e3e29c1fb5db6418
- TREE: ba32b9aa56fe6f9312a7af715e170891118397b2
- commit message: ACT-CLINEMM-SDK-AFV-01: SDK artifact freshness prerequisite and canonical qualified-witness launcher
- changed paths (tracked):
  - factory/scripts/sdk-artifact-freshness.ts (new — Route A prerequisite helper)
  - factory/scripts/run-sdk-qualified-witness.ts (new — canonical qualified-witness launcher)
  - factory/scripts/sdk-artifact-freshness.test.ts (new — AFV-01..09 executable matrix)
  - factory/scripts/SDK-ARTIFACT-FRESHNESS.md (new — short diagnostics/usage doc)
  - package.json (3 new root scripts: verify:sdk-artifact-freshness, :test, verify:sdk-qualified-witness)
- production_delta: NONE — no SDK tool semantics, execution admission policy, runtime defaults,
  model, protocol, public API or normal application behaviour changed. Qualification-gate
  infrastructure only (AF5).

## Prior HAA-C2 custody (reported, NOT re-executed here)
- Reported HAA-C2 entry HEAD 86882704e7b9e89a4b2c98dcf99390b655d31598 / TREE
  27cb463092347be5cb1ac9301becfb95a8983346; C2 witness subject 0fcf622bb769fbcfd77609223c49d55b84a4a6e3;
  evidence successor 1dc5067659a17be89f10d85ec6f87e3e1eb941a3.
- HAA-C2 dossier (read, unchanged): .factory/evidence/ACT-CLINEMM-HAA-01-C2-COMPOSITE-DECLINE-STOP-AND-RESULT-CORRELATION/
  raw/00-prereq-stale-dist.txt records the historical stale-dist observation: @cline/agents
  resolved (unaliased) to sdk/packages/agents/dist/index.js; before rebuild the dist lacked the
  RP-06 admission guard (committed 599faab6a) and @cline/shared dist/llms/tools.d.ts lacked
  ToolApprovalResult.admissionRevalidation; rebuild of shared then agents made R10b pass.
- This ACT did NOT modify any HAA/VTK historical evidence and did NOT re-open HAA-01/RP-06/VTK-AA
  correctness work.

## Historical observation vs new executed evidence
- The stale-artifact incident is HISTORICAL evidence (HAA-C2 raw/00). It is used here only to
  justify the freshness prerequisite.
- Separation: this ACT's stale discriminators (AFV-02 etc.) are NEW controlled-fixture
  regressions executed in isolated temp workspaces; they are NOT a re-execution of the HAA
  incident and do not claim the HAA historical artifacts were reproduced. The HAA-C2 stale
  dist bytes were not retained verbatim, so the historical reproduction is NOT_REPRODUCED; the
  controlled fixture discriminator stands on its own executed evidence.
