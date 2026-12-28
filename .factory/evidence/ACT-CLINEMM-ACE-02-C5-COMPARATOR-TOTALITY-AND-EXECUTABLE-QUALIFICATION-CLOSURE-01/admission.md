# ACE-02-C5 W0 — admission and execution ownership

ACT: `ACT-CLINEMM-ACE-02-C5-COMPARATOR-TOTALITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01`
Date: 2026-12-29. Authorization: GO — comparator-first, strictly qualification-only.
`PRODUCTION_DELTA=NONE`, `CORPUS_DELTA=NONE`, `EXISTING_FORMAL_MODEL_DELTA=NONE`, no dedicated testbed.

## Repository custody (observed)

- Authorized root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Branch: `main`
- **ENTRY_HEAD** = `1ade5a72c07c691980a359ed5e58d3074fb678eb`
- **ENTRY_TREE** = `ed97983f33ec2342009d161a447877689fc2c413`
- Tracked status: clean at admission (`git status --short` empty).
- Protected stash preserved: `stash@{0}: On main: SEP01-baseline-vscode`.
- Foreign prunable worktrees preserved (not touched): `acos-base-0f9`, `ci03-absence`, `ci03-red`,
  `wt-bjcc04c1`.
- No fetch / checkout / reset / clean / stash / pop / rebase / push was performed.

ENTRY equals the C4 last observed committed subject (`1ade5a72c…` / `ed97983f…`), consistent with
the ACT admission observation that C4 has no completed seal.

## Toolchain (observed, incumbent routes only)

- Bun: `~/.bun/bin/bun` → `1.4.4`
- Dafny: `/run/current-system/sw/bin/dafny` → `4.11.0`

## Frozen predecessor bytes (read-only in this ACT)

C4 committed artifacts re-hashed at admission and matching the ACT anchors:

| Path | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/ace02c4.manifest.json` | `6d2acc6d3b83036a34b853696da7d9f836be8b84b45211a0079d385fb2bfd938` |
| `tools/formal-verification/verification/ace02c4.strict-comparator.ts` | `1355344fe52a3309cee74488d876efdec7e27eab076c18b2c878f7509a7b6280` |
| `tools/formal-verification/verification/ace02c4.correspondence-harness.dfy` | `dd368c7975a8540db3e469c2952cf4f598afb9073c406a79eae18d7670faab7d` |
| `tools/formal-verification/verification/ace02c4.oracle-runner.ts` | `1ccf136087fd3bc8c685a9e41a37e63d147c485ad5abe4c1f1e2a75a0fc7c635` |
| `tools/formal-verification/verification/ace02c4.mutants.ts` | `131a82625ef105ed3b64627b69e5e7201ebbdfa740064f4fb1812b002de83881` |
| `sdk/packages/core/src/extensions/tools/ace02c4.panel-capture.witness.test.ts` | `b1bc2bbf37cb6b2426945ff12dc6043937da346e7e32f0cad342e8dc7e44d6ca` |
| `apps/vscode/src/sdk/__tests__/ace02c4.panel-receiving.witness.test.ts` | `5d6093a74a36028d65de2ae6dc6f28a698a7ff6fd32cc9db3e3b92ca23ae5381` |

Note: the ACT anchor names the receiving witness under `apps/vscode/src/sdk/tests/`; the committed
file lives at `apps/vscode/src/sdk/__tests__/ace02c4.panel-receiving.witness.test.ts` and its
SHA-256 matches the anchor exactly.

C4 evidence hashes (read-only, all preserved):

| Path (relative to the C4 evidence root) | SHA-256 |
| --- | --- |
| `w1/core-panel-capture.jsonl` | `1bcac44d2f056419bf200a3d64355deb89971993e3fa14fd161525eef88c5cc6` |
| `w1/receiving-panel-capture.jsonl` | `43cf29de1f10cbf3ba57d11f9a5dfefa42a2c2c51e20862fc056cf1da3687515` |
| `w3/ace02c4-oracle.jsonl` | `5e9ea3028cfa0c4960f8e8f5bfcbe504dbc0f2ff408cb42ff86d400fbed80f0e` |
| `w3/ace02c4-comparator-verdict.json` | `973dc5e24a7ca9cbc54ff3a019ae2408a4df163dc3f3a77df47473f498c99048` |
| `w3/ace02c4-oracle-receipt.json` | `99e3cc220e59a4ee41f0d2e988af513caec7288ce9d0a46e0743b9026ef60296` |

## Host gate observations on ENTRY

- `repository-hygiene`: host-verified on the committed ENTRY working copy —
  receipt `executable-evidence:cmd_my7x8u59zfwi3dt7`.
- `extension-typecheck`: host-verified on the committed ENTRY working copy —
  receipt `executable-evidence:cmd_my7x8xoodmuws9e8`.

These are ENTRY observations only; they are **not** claimed as receipts for the final qualifying
subject.

## Ledger ownership

- Native obligations declared under `root`:
  `c5-comparator-totality`, `c5-runtime-capture`, `c5-formal`, `c5-correspondence`,
  `c5-final-qualification`, plus `repository-hygiene` and `extension-typecheck`.
- `repository-hygiene` and `extension-typecheck` were settled by host verification at ENTRY.
- The five `c5-*` obligations were declared with `root` as an explicit prerequisite in this
  session, so the kernel does not admit them for selection while `root` is unresolved; all their
  execution is therefore carried under the active `root` item and reported through its
  checkpoints. This is an admission-accounting artifact of the declaration, not a technical
  dependency.

## Scope actually touched (additive only)

- `tools/formal-verification/verification/ace02c5.strict-comparator.ts` (new)
- `tools/formal-verification/verification/ace02c5.selfqual.child.ts` (new, selfqualification only)
- `tools/formal-verification/verification/ace02c5.selfqual.runner.ts` (new, selfqualification only)
- `.factory/evidence/ACT-CLINEMM-ACE-02-C5-…/` (new evidence root)
- No production, corpus, C2/C3/C4 formal model, C4 evidence or C4 artifact was modified.
