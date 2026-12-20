# W0 — Admission and parent custody

## Admission

| Fact | Value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch / origin | `main` / `git@github.com:s1onique/clinemm.git` (sanitized) |
| ENTRY_HEAD | `041fe86065f612fb22ab9065831e9894cf4cd7c2` |
| ENTRY_TREE | `95c2ff5ab6897fa5810019df06539cbcaac1fa0d` |
| Tracked/staged state at admission | clean (`git status --short` empty) |
| Stashes / foreign worktrees | none (`git stash list` empty; `git worktree list` = 1 canonical checkout) |
| Protected resources | unchanged; no restart/clear/terminate of any host or helper |

Allocation: the work-ledger item `root` of this ACT (children `repository-hygiene`,
`extension-typecheck`). No successor work was created.

## Predecessor custody (honest finding)

| Dossier | Present in this checkout? | Observed content |
| --- | --- | --- |
| LQA-01 evidence root `.factory/evidence/ACT-CLINEMM-LQA-01-LOCAL-QUALIFICATION-AUTHORITY-PRODUCTION-RECON-AND-FIRST-REAL-WITNESS/` | **NO** — absent from the working tree | No `.factory/evidence/ACT-CLINEMM-LQA-01*`, no `.factory/acts` LQA entry, no `LQA-01` string in `.leamas/ledger/`, no `git log --grep=LQA-01` |
| LQA-01 historical anchors supplied by the ACT text (subject `8864713f…`, subject tree `a7a40dfd…`, evidence `16705d08…`, evidence tree `9b66deae…`) | not verifiable here | accepted as supplied by the ACT; no ancestry floor imposed |
| HAA-03-05 evidence root `.factory/evidence/ACT-CLINEMM-HAA-03-05-REVISION-BOUND-SEMANTIC-EDITING/` | YES | `witness-matrix.json`: disposition D4, SB01 `NOT_EXECUTED` / `ENVIRONMENT_BLOCKED` (Electron `SIGSEGV`); SB02–SB07 `NOT_EXECUTED`; SB08 `PARTIAL` (incumbent host-double tests) |
| ALS-05 evidence root `.factory/evidence/ACT-CLINEMM-ALS-05/` | YES | `s08-not-executed.md`: S08 **NOT_EXECUTED** (no isolated Extension Development Host available to the agent); `operator-handoff.md` = operator workflow |

LQA-01's dossier could therefore not be re-read in this checkout. This ACT does not
reconstruct it and does not claim its digest. The relevant production seam was
reconciled directly against current source/blob identity (`source-seam-map.md`).

## Historical readiness blocker conserved

- Agent execution environment cannot launch the Electron/extension host (historical
  class: `SIGSEGV` on Electron launch; the ACT forbids re-probing it). **No launch was
  attempted in this session.**
- Additionally observed in this session: `node` is not on `PATH` in the agent shell
  (`node --version` → `command not found`), so `apps/vscode/scripts/build-tests.js`
  (`#!/usr/bin/env node` + `execSync("tsc …")`) cannot execute locally. The mocha test
  compile is therefore an operator-run preparation step.

## Authorized environment for the real witness

None was provisioned to this agent session. The witness requires an
operator-authorized, isolated Extension Development Host (the repository's
`@vscode/test-cli` + `@vscode/test-electron` route). Preparation only was performed;
operator execution and handoff are in `operator-run-sheet.md`.
