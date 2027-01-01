# ACT-CLINEMM-OPD-03-C7 — RESIDUAL REPORT (truthful D2)

ACT ID: ACT-CLINEMM-OPD-03-C7-FULL-NATIVE-CLOSURE-AND-INDEPENDENT-EXECUTABLE-ACCEPTANCE-01
Date: 2027-01-01
Disposition: OPD03_C7_DISPOSITION=OPD03_C7_FULL_NATIVE_OR_EXECUTABLE_QUALIFICATION_RESIDUAL

This is a **D2 residual seal**, not a D1 qualification. No C7 qualification is claimed.
No production, Elm policy/model semantics, runtime, proto/wire, UI, TWL, global gate/policy or
unrelated family artifact was changed. The repository was entered and left clean.

## Custody

- ENTRY_HEAD=24a99dca5ec056611013cf811adef306d0a0d7a3
- ENTRY_TREE=0302e461ec00657acb611eb2b1c88f81f63c8a59
- Branch main, origin git@github.com:s1onique/clinemm.git
- Tracked tree clean at entry and at exit; 0 stashes; 1 worktree; no in-progress git markers
- PRODUCTION_DELTA=NONE; TWL_POLICY_DELTA=NONE; PUSH=NONE; DEDICATED_TESTBED=NONE

## Inherited C6 seal (conserved byte-exact, not modified)

Directory: `.factory/evidence/ACT-CLINEMM-OPD-03-C6-AMENDED-E21-INDEPENDENT-REPAIR-AND-DURABLE-ELM-NATIVE-CURRENT-CLOSURE-01/`

- `shasum -a 256 -c SHA256SUMS` -> 4/4 OK
- `SHA256SUMS` SHA-256 = 7b3e22fc194a17b2d0fe20b7396ea82d792f7a86a2d38e6ca856d2b4e4104bed
- Sealed members: terminal-report.md, native/MANIFEST.txt, native/terminal-report.md, native/verification.log
- Observation: the sealed set is 4 files and is a summarized native closure. It is **not** the
  28-file E01-E26 evidence set described in the C6 report. Recorded as a P0-Q3-relevant
  observation about historical evidence strength, not as a C7 finding about C6 correctness.

## P0-Q1 — closure defect demonstrated executably

- The C6 subject `opd03c6.native-formal-executable-subject` is registered in
  `tools/formal-verification/status/registrations.ts` as `kind: ACT_LOCAL_QUALIFICATION` with
  `binding.kind: "sha256-manifest"` whose closure is exactly the 15 entries of
  `native/MANIFEST.txt`. `message-translator.ts` is therefore excluded **by construction**.
- Each of the 15 manifest entries was re-hashed straight from git objects at the entry HEAD
  (`git show HEAD:<path> | shasum -a 256`): **15/15 UNCHANGED** against the sealed digests.
- `git diff --name-status f83613ad43092680c78dcdf9fa49b1cecd061abd 24a99dca5ec056611013cf811adef306d0a0d7a3`
  reports `M apps/vscode/src/sdk/message-translator.ts` — `1 file changed, 45 insertions(+)`.
  A load-bearing production input omitted from the closure really did change.
- Causal discriminator (incumbent read-only authority, executed):
  - `--strict --require opd03c6.native-formal-executable-subject` -> **exit 0**
  - `--strict --require vtk-kernel.renewal-budget` -> **exit 1**
  The exit code discriminates, so the exit 0 for the narrow 15-entry subject is a real pass,
  not a vacuous one. The narrow closure still reads satisfied while an omitted required input
  has changed — the material closure defect named in P0-Q1.
- `grep opd03c6 tools/formal-verification/status/accepted-receipts.index.json` -> **0 matches**,
  corroborating P0-Q2: no accepted full-scope receipt/index entry exists for the C6 subject.

## P0-Q1 correction confirmed — tracked Elm artifact

The `check:elm-policy-kernels` gate reports
`elm_policy_kernel=pause-authority artifact_sha256=ee174424871667b31d777bb4a49182353945ead5156c176a0e69a91a1d045921`,
exactly matching the ACT-declared loaded/committed/regenerated digest for
`apps/vscode/elm/pause-authority/vendor/pause-authority.js`. All 8 kernels were hash-verified
(`ELM_POLICY_KERNEL_PROVENANCE=PUBLISHED kernels=8`).

## Gates actually executed on the unchanged entry snapshot (not a qualifying subject)

| Gate | Command | Result |
| --- | --- | --- |
| phase | `bun run verify:turn-phase-contract` | PASS, exit 0 — eligible 14, executable PASS 14, failed 0, gaps 0 |
| transition | `bun run verify:lifecycle-transition-contract` | PASS — 4 transitions Mermaid synchronized |
| completion presentation | `bun run verify:completion-presentation-contract` | PASS, exit 0 — 7 eligible, 7 PASS, 0 failed, 0 gaps |
| Elm policy kernels | `cd apps/vscode && bun run check:elm-policy-kernels` | OK — 8 kernels present and hash-verified |
| dogfood feature conservation | `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` (from REPO ROOT) | OK — 11 runtime capability switches inventoried |
| lint (root, canonical) | `bun run lint` | **FAILED exit 127 — toolchain resolution, not a lint finding** |

Findings:

- The ACT's stated cwd for the dogfood gate (`cd apps/vscode`) is wrong: from `apps/vscode` the
  script resolves `apps/vscode/apps/vscode/src/sdk/dogfood-feature-profile.ts` and fails ENOENT.
  It must be run from the repository root.
- `bun run lint` chains `bun biome lint ...` into
  `bunx --bun @biomejs/biome lint sdk/ apps/cli/ apps/cline-hub/ apps/examples/`, and
  `node_modules/.bin/bunx` is a shim pointing at `node_modules/.bin/bun`, which does not exist.
  Exit 127, `"node_modules/.bin/bun: No such file or directory"`. External environment
  prerequisite; substituting another toolchain is not authorized.
- Direct-Biome observation (recorded as a DEVIATION from the canonical gate, same installed
  binary `Biome 2.4.5`, requiring `PATH=/opt/homebrew/bin:$PATH` for `node`):
  `Checked 3183 files in 4s. No fixes applied. Found 5 errors. Found 203 warnings. Found 1131 infos.`
  Because the working tree is byte-identical to the entry HEAD and zero changes were made, those
  5 errors are **pre-existing baseline residual** at this snapshot, preserved rather than hidden.

Not executed: `cd apps/vscode && bun run lint`.

## Toolchain identity (probed, not qualified)

- `~/.bun/bin/bun` 1.4.4
- `/opt/homebrew/bin/node` v26.0.0
- `/opt/homebrew/bin/elm` 0.19.2
- `/run/current-system/sw/bin/dafny` 4.11.0
- Biome 2.4.5 (via `node_modules/.bin/biome`)
- Z3 binary not probed; no Dafny verify/audit was executed.

## What was NOT done (the D2 residual)

Every C7-required qualification artifact is absent. None of the following was produced:

- **W1 (REGISTER)** — no versioned full-scope required-input closure declaration, no
  development-only qualification route, no independent validator, no Q01-Q09 controls, no
  committed qualifying source candidate.
- **W2 (EXECUTABLE)** — none of E01-E26 freshly executed or independently accepted; no
  row-level raw binding; no E21 real-producer arm run; no per-subkey dispositions.
  E01_E26_TOTAL=26; EXECUTED=0; REUSED_PROVEN_UNCHANGED=0; UNRESOLVED=26.
- **W3 (FORMAL)** — no Dafny verify, no audit, no oracle compilation, no correspondence run,
  no M01-M24 mutant execution or validated reuse. DAFNY_VERIFY/AUDIT=NOT_EXECUTED;
  M01_M24_EXECUTED_N=0; REUSED_J=0; N+J=0 of 24. No survivor claim is made either way —
  the arms were simply not adjudicated.
- **W4 (GATES)** — no gate receipt on a qualifying subject; both host-owned gates
  (`verify:repository-hygiene`, `apps/vscode check-types`) unrun and not self-settleable.
- **W5 (NATIVE)** — no selected campaign, no invocation, no accepted receipt, no strict CURRENT
  for any C7 subject. NATIVE_SELECTED_SUBJECT=NONE; INVOCATION=0.
- **W6** — only this residual seal.

## Disposition predicates

- D1 requires: conserved C6 invariants **and** complete full independent native input closure
  **and** accepted E01-E26 evidence **and** validated Dafny/Z3 proof+audit **and** 24 rejected
  mutants **and** complete correspondence **and** all gates **and** an independently accepted
  selected campaign **and** literal strict CURRENT. **None of the C7 predicates are satisfied.**
- Therefore: `OPD03_C7_DISPOSITION=OPD03_C7_FULL_NATIVE_OR_EXECUTABLE_QUALIFICATION_RESIDUAL`.

VSIX_ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
SOURCE_QUALIFICATION=NOT_ACHIEVED (no qualification, live or source, is claimed)

## Exact smallest reopen conditions

1. **W1 first.** Author the versioned full-scope required-input closure declaration (path +
   input class + role + mandatory whole-file digest, with the omitted roles now required:
   `sdk/packages/agents/src/agent-runtime.ts`,
   `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts`,
   `apps/vscode/src/sdk/message-translator.ts`, `SdkController.ts`, the real E-suite files, the
   Dafny includes/harness/oracle/comparator/mutant runners, gate scripts and the locked
   environment pins) plus a real development-only qualification route registered additively
   through the existing CQ selector/validator/index, with an independent validator that rejects
   omitted/extra/duplicate/rehashed/forged roster entries and the Q01-Q09 negative controls.
   Commit it as the qualifying source candidate before any campaign.
2. **Reproduce the Q02 control.** With the OLD 15 entries unchanged and `message-translator.ts`
   altered in an isolated committed snapshot, the new full-scope subject must refuse; the C6
   narrow subject demonstrably does not (exit 0 above).
3. **Then W2/W3/W4** against that one frozen declaration, and only then **W5**: one fresh
   selected campaign whose receipt is independently reconstructed from raw child evidence, then
   `freshness-status.ts --strict --require <C7 subject>` returning exit 0 with literal CURRENT
   and complete whole-file committed input closure.
4. **Environment prerequisite (external):** `node_modules/.bin/bunx` must resolve to a real
   `bun` binary so the canonical `bun run lint` gate can execute; or the host must supply its
   own lint receipt. `cd apps/vscode && bun run lint` must also be run.
5. **Host prerequisites (not model-settleable):** host-verified receipts for
   `verify:repository-hygiene` and `apps/vscode check-types` on the final committed subject.

## Evidence classes

- REAL_PRODUCTION_SEAM / EXECUTABLE: the six gate runs and both strict-status invocations, all
  executed against the unchanged committed HEAD.
- STRUCTURAL: the registration reading that establishes `message-translator.ts` is excluded
  from the C6 closure by construction.
- NOT_EXECUTED: everything in W1, W2, W3, W5.
