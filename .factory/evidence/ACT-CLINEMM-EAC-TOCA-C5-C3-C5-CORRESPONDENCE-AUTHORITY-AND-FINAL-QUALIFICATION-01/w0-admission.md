# W0 — admission (ACT-CLINEMM-EAC-TOCA-C5-C3-C5)

## Repository state at entry (observed)

| Fact | Value |
| --- | --- |
| ENTRY_HEAD | `78fec24947d466c9faa6f0e4ebeaf18f201ccd9f` |
| ENTRY_TREE | `922ca45146c291e79801e71d385d7d0056581d97` |
| branch | `main` |
| upstream | `origin/main`, 0 ahead / 0 behind |
| worktree | clean (`git status --short --untracked-files=all` empty) |
| Git operation state | no `MERGE_HEAD`/`MERGE_MSG`/`REBASE_HEAD`/`CHERRY_PICK_HEAD`; a stale `.git/AUTO_MERGE` ref pointing at the HEAD tree exists but no operation is in progress |
| protected stashes | none (`git stash list` empty) |
| toolchain | bun 1.4.4 at `$HOME/.bun/bin` (not on PATH), node on PATH, nix + dafny on PATH, TypeScript 5.9.3 in `node_modules` |

## Ancestry / equivalence admission

The anchors named in the ACT brief are **not** ancestors of ENTRY_HEAD; integration advanced on a
rewritten lineage that shares merge-base `24efde2884528fbb769dc818a3806a1c369b759a` (= the named C4 entry,
which IS an ancestor):

| ACT anchor | Present as (equivalent commit) | Ancestor of HEAD? |
| --- | --- | --- |
| `960ec34f` accepted runtime repair | `1114fb1e9` | no (rewritten) |
| `81fc38c6` C5-C3 closure | `a30b5f634` | no (rewritten) |
| `0301e729` C4 first canonical | `a57052a7d` | no (rewritten) |
| `db652b36` / tree `074ac3c5` C4 subject | `cd574ce5e` | no (rewritten) |
| `9732513d` C4 closure | `78fec2494` (ENTRY_HEAD) | no (rewritten) |

`git diff --name-status db652b36 HEAD` touches ONLY: VTK-TOCA-01-C5 evidence, `vtk_toca.correspondence.ts`,
`gate/kernels.ts`, `gate/vtk-qualify.ts`, `gate/vtk-qualify.test.ts`, six C4 bridge tests, a new
`apps/vscode/tsconfig.toca-correspondence.c5.json`, and C4 closure evidence. The committed-handoff
producers (`vtk_toca.committed-handoff.{formal-verify,correspondence,mutants}.ts`) and the composed
witness bridge are byte-identical to the C4 qualification subject. No reset was performed.

## Accepted runtime repair conserved (verified present)

`onToolResultCommitted` forwarding is present and unchanged:

- `sdk/packages/core/src/runtime/host/local-runtime-host.ts:1917`
- `sdk/packages/core/src/runtime/config/agent-runtime-config-builder.ts:160`
- declaration `sdk/packages/shared/src/agents/types.ts:921`

No runtime production file was touched by this ACT's W1 delta (see `PRODUCTION_RUNTIME_DELTA` in the
terminal report): the W1 delta is confined to `tools/formal-verification/`.

## Frozen identities confirmed on the entry subject

| Identity | Value | Status |
| --- | --- | --- |
| V2 model SHA-256 | `36a1f97b3dcf75e57ba2a47492124fdc2902e8f145571f647db4c26ba03ad147` | matches ACT + registry |
| C4 witness SHA-256 | `d2b254a7c090b1f5351182d0f580852c054b069a8c7c978db2e5a6406449e4b6` | matches ACT + producer observation |
| C4 Vitest config SHA-256 | `61880f10f2c038015520ffdfa9459b496fd2b3dfb7747b33f223e0b507907400` | matches |
| C4 witness tsconfig SHA-256 | `d3989d45f1cd39aefbce34711bd2ccd4f1e44fc2b9f1b04b5eb432eb31fd10d4` | matches |

C4's 23 listed files and the C4 evidence root were left byte-for-byte untouched
(`.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C4-CANONICAL-CORRESPONDENCE-CLOSURE-01/` not modified).

## P0 static deduction (confirmed at source, before any repair)

`validateTocaHandoffGateReceipt` (`tools/formal-verification/gate/vtk-qualify.ts`) for
`gateId === "correspondence"` validated the marker set, forbidden keys, FAIL-value scan and the
MODEL/BRIDGE/BRIDGE_CONFIG digests — it **never inspected `ROWS_ESTABLISHED`**. The declared
correspondence roster (`carriesRows`) was 12 rows (L01, L03, L04, L07, L08, R01, R02, R03, R04, D02,
D06, Q03), narrower than the ACT contract (L01–L08, R01–R07, D01–D09, Q03/Q04–Q08 = 30 rows). The
producer's per-row verdicts were a static `ESTABLISHED` string map, not derived from executed results.

This was a static acceptance-authority defect — not a reported false PASS — and was reproduced
executably in W1.1 (see `w1-acceptance-authority.md`).
