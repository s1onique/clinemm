# ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1 — Fresh Paired UI, Regression Preservation and Source Gates

All receipts below were executed FRESH on the committed qualification subject `e4d92d0d51a072cf22fb4d826a93c81fbc4c8802` / tree `f29a043e24fae2c7c51061d40810840ffb3b90bd` (tracked clean). Raw logs are in this directory.

## 1. W3 — fresh paired committed projection + emitter positives and negatives

Command: `bun apps/vscode/scripts/run-aa01-c3c3c2-committed-projection-pair.ts` (repo root, exit 0)
Log: `w3-paired-projection-emitter-runner.log`

- source head=`e4d92d0d51a072cf22fb4d826a93c81fbc4c8802` tree=`f29a043e24fae2c7c51061d40810840ffb3b90bd` trackedClean=true
- projection: producer status=0 passed=1; artifact validated against frozen source + run id: true; consumer status=0 **passed=4 skipped=0**; negatives (missing, wrong-subject-tree, wrong-subject-head, altered-bytes, wrong-run-id) all rejected (status=1, passed=0) → QUALIFIED, negativesRejected=5
- emitter: producer status=0 passed=1; artifact validated true; consumer status=0 **passed=10 skipped=0**; negatives (missing, wrong-subject-head, wrong-subject-tree, altered-bytes, wrong-run-id) all rejected → EMITTER QUALIFIED, negativesRejected=5

## 2. Scope of the P15/P16 committed-projection conservation for THIS ACT

The incumbent paired artifact roster was re-run fresh and remains at the expected 1/4 (projection) and 1/10 (emitter) with zero skipped and all five negatives rejected on each side. **No new authentic-host queue frame was added to the paired artifact roster in this ACT**: the new Q12/Q13 queue evidence is host-side (real `LocalRuntimeHost` + `PendingPromptsController` + mail-order approval/executor identities) and is bound to the committed subject by the witness source itself; the webview committed-projection UI boundary for the NEW authentic-queue host frames is **NOT newly observed** here. Therefore composed P15 closure is NOT claimed by this ACT; the incumbent P15/P16 conservation (roster 1/4 and 1/10, five negatives each) is preserved un-erased.

## 3. Predecessor witness / regression preservation

- C3-C3-C4 background witness (11 rows) re-run fresh: `w4-c4-witness-preserved.log` — 1 file, **11 passed / 11** (exit 0). The C3-C3-C4 claims are conserved at their demonstrated scope; scope corrections are in 05 (no predecessor files edited).
- New Q12/Q13 witness: `w1-w4-q12-q13-witness.log` — 1 file, **8 passed / 8** (exit 0).

## 4. Source gates (from repo root and apps/vscode, canonical scripts)

| Gate | Command | CWD | Result | Log |
| --- | --- | --- | --- | --- |
| Repository hygiene | `bun run verify:repository-hygiene` | repo root | exit 0 — PASS: 19767 tracked paths, 0 ephemeral root fixtures | `gates-repository-hygiene.log` |
| Extension lint (includes proto lint) | `bun run lint` | apps/vscode | exit 0 — biome 4286 files + `scripts/proto-lint.sh` | `gates-lint.log` |
| Extension tsc | `bun x tsc --noEmit` | apps/vscode | exit 0 (empty log) | `gates-tsc.log` |
| check-types | `bun run check-types` | apps/vscode | exit 0 — protos + tsc + vscode-compat + webview tsc | `gates-check-types.log` |

No SDK core/agents production source changed in this ACT; the witness imports the real `LocalRuntimeHost`/`PendingPromptsController` through the bridge aliases, and the host-side runtime paths are exercised by the new witnesses. No Dafny re-run (frozen model unchanged; no formal change). No package install, no VSIX.

## 5. Frozen model and protected custody at the gates

- `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` SHA-256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (unchanged).
- Protected stashes `stash@{0}` `daf01-wip` and `stash@{1}` `WIP on main: b2bf0c6c1 …` preserved (never popped/reset).
- ACT-owned temporary directories: the witness creates per-run temp dirs under the OS tmp (isolated HOME per file) and under `.factory/tmp/aa01c3c3c2-*` (fixture), removed by `cleanup()`; the paired runner's tmp dirs (`tmp/aa01c3c3c2-pair-*`, `tmp/aa01c3c3c2-emitter-*`) are gitignored. No historical external tmp clone was cleaned.
