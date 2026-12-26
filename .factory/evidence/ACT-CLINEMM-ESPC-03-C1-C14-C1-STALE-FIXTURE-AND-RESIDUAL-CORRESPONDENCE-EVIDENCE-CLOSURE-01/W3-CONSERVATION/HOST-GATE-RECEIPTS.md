# W3 — host gate receipts on the committed C1 subject

ACT: ACT-CLINEMM-ESPC-03-C1-C14-C1-STALE-FIXTURE-AND-RESIDUAL-CORRESPONDENCE-EVIDENCE-CLOSURE-01

Gates were run FRESH in C1 on the committed C1 subject — no C14 or ENTRY gate
receipt was transferred or reused. The subject for both gates was the C1 W2
commit `abaf7aa19d0972bb97720c37a7a0398d32775fd3` (tree
`2475bcc600a0dbe4677674b242051c3ca9387db7`, worktree clean).

## Gate 1 — repository-hygiene (host-verified)

- Command (literal, repo root): `bun factory/scripts/check-repository-hygiene.ts`
  (the repository's `verify:repository-hygiene` script), executed with Bun 1.4.4.
- Exit code: 0. Observed output:
  `repository-root hygiene gate PASS: 28511 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=28510, tree entries=32793)`
- Host verification: **verdict=verified, cause=executed_check,
  receiptId=`executable-evidence:cmd_my4psdu83giwzwa1`**.

## Gate 2 — extension-typecheck (host-verified)

- Command (literal, repo root): `bun x tsc --noEmit -p apps/vscode/tsconfig.json`
  (the extension project's read-only typecheck; `--noEmit`, no build, no VSIX,
  no protos regeneration).
- Exit code: 0, elapsed 43.9 s, stdout empty, stderr empty.
- Host verification: **verdict=verified, cause=executed_check,
  receiptId=`executable-evidence:cmd_my4ptwp68g1zvlh6`**.

## Scope limits for these gates

- No VSIX build, no install, no live dogfood, no dependency or lockfile change.
- These receipts verify the committed C1 subject only; they do not attest the
  accepted C14 formal qualification, which is conserved from C14's own seal.
