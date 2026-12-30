# ACT-CLINEMM-ALM-02-C5 — W5 local gates, host gates and seal

## Local gates (diagnosis support; not host verification)

Run on the committed subject HEAD `4a63f242863ccf998873d9e6dba9d4effb7c63de`
(tree `51b9dbf91867266fb18d6a2bece0754418905268`); qualifying tool bytes identical to
`50fe1f0f1` (only evidence commits after). Tracked status clean at gate time.

- Scoped Biome (root config) on the 5 ACT-owned qualification TS files:
  exit 0 — `Checked 5 files … No fixes applied` (`biome-tools.log`).
- Scoped Biome (apps/vscode config) on the witness test: exit 0 —
  `Checked 1 file … No fixes applied` (`biome-witness.log`).
- `bun test ./factory/scripts/repository-hygiene.test.ts` — 9 pass, 0 fail, exit 0
  (`repository-hygiene.log`).
- `bun run --cwd apps/vscode check-types` (protos regen + tsc + compat project + webview
  app/node projects) — exit 0; no tracked working-tree drift after the run
  (`extension-check-types.log`).

## Actual host `request_verification` (canonical executable children)

`host-gates.txt`. Ledger tokens (`task_work_ledger`):

| item | state | assurance | verdict | cause | receiptId |
| --- | --- | --- | --- | --- | --- |
| repository-hygiene | verified | executable_verification | verified | executed_check | `executable-evidence:cmd_myae8za6u2xz9lvn` |
| extension-typecheck | verified | executable_verification | verified | executed_check | `executable-evidence:cmd_myae94owdqm9jubh` |

Subject at request time: HEAD `4a63f242863ccf998873d9e6dba9d4effb7c63de`, tree
`51b9dbf91867266fb18d6a2bece0754418905268` (pre/post Git reading recorded in
`host-gates.txt`). Host returned only verdict/cause/receiptId; no field beyond those
observed is claimed (no host cryptographic head binding claim).

## Predecessor seal and conservation

- C4 predecessor `SHA256SUMS` re-verified on worktree bytes: all entries OK.
- `git diff --name-only d3d77c13..50fe1f0f1` (qualified code delta): only the five
  ACT-owned qualification TS files; the evidence commits after add only evidence + the
  reviewed `.gitleaksignore` exact inert row-key fingerprint lines. No production,
  `.dfy` or corpus byte changed.

## Seal

`../SHA256SUMS` — non-self-referential; every entry verified against the worktree and
against the committed Git blob at FINAL_HEAD after the evidence-only final commit.
