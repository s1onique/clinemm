# Custody note — pending predecessor ACT evidence preserved at ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1 entry

This directory existed as untracked predecessor evidence (18 files) at the entry to
successor ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1. It is preserved **byte-for-byte**
(no JSON newline normalization, no re-serialization). Successor evidence lives in
`.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1/`.

Preserved by the successor ACT only; no predecessor artifact was regenerated or
overwritten.

## Actual source subjects (two distinct subjects)

- **RP-10 (PM-M10 / PM-M18) production-mutant run** — main commit
  `8c8e960ab5ec22c8c7c883564bceeef2ebf41b1c`, tree
  `21fd52693f77b24e78e25d067125c265ff24c0c1` (as recorded in the receipt/detail).
  Run id `c4rp10run1`, executed in the owned detached worktree
  `.worktrees/aa01c3c4-pm-c4rp10run1`.
- **Real-parser observer commit** — main commit
  `27812282e1bfb60527ade84afa0dc93318a32a0d`, tree
  `c67182cd16efeda01c677178da25ecf89c082dfa` (X14-3d-real / X14-3p witnesses).
  The parser probe is a separate direct helper invocation recorded outside the
  test run; it is not claimed to be the exact wrapper stdout consumed by
  X14-3d-real.

## Locally established in this custody set

- `pm-rp10-run1/production-mutants-receipt.txt`
  (`db7c833277122e97a3aa26c8b41cd904c35c10b46f64f50931d522c36309061c`):
  gate `tools/formal-verification/verification/aa01c3c4.production-mutants.ts`
  (`9dcadb2e…`), roster `cdf828a3…`, model
  `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`,
  ids PM-M10, PM-M18, 2/2 KILLED, mutation layer PASS.
- `pm-rp10-run1/production-mutants-detail.txt` (`8c04dd74…`): baseline 47/47 PASS
  (exit 0, failed 0, skipped 0), PM-M10 designated X14-4a AssertionError
  `X14_4A_OPERAND_SUBSTITUTION_MUST_NOT_GRANT` exit 1, PM-M18 designated X14-4b
  AssertionError `X14_4B_ROOT_SUBSTITUTION_MUST_NOT_GRANT` exit 1, restore 47/47
  PASS; core `role=source` load traces positive for
  `sdk/packages/core/src/runtime/command-policy/command-policy.ts`
  original `808e64fa…`, PM-M10 mutant `9d64496d…`, PM-M18 mutant `92aa8017…`,
  restore original; all raw report/log/trace artifact hashes recorded in the
  detail match the on-disk bytes (verified at custody time).
- `parser-probe/request.json` (`80f46bea…`, 45 bytes, no trailing newline) —
  `{"dialect":"bash","source":"git diff --stat"}`;
  `parser-probe/response.json` (`407def37…`, 379 bytes, no trailing newline) —
  `protocolVersion=4`, `parseStatus=complete`, `sourceSha256=bcf996cc…`;
  `parser-probe/response.err` (0 bytes, `e3b0c442…`). All three hashes verified
  against the supplied digest bytes.
- `replay-scoped-subset.ts` (`fcb41dfd…`): replay helper used by the successor
  ACT's combined scoped replay.

## Not established here / carried forward

- RP-10 / parser evidence is local `KILLED_CONCRETE_MUTANT` / local witness only;
  full AA qualification is incomplete.
- RP-19 production mutant, scope-local parser receipt, combined variant replay and
  this evidence commit were outstanding at entry and are completed (if at all) in
  the successor evidence root.
- No live/native execution, no VSIX build/install, no analyzed-OS command
  execution is claimed by any artifact here.
- Trusted-consumer test classification of X14-4a/4b is preserved as recorded by
  the predecessor; it is not re-adjudicated here.
