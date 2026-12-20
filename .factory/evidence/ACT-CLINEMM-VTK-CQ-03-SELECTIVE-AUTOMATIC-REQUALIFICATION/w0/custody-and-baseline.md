# W0 — Custody, baseline and actual seam

## Custody (W0)

| Fact | Value |
| --- | --- |
| Canonical root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| origin | `git@github.com:s1onique/clinemm.git` (target repository `s1onique/clinemm`) |
| branch | `main` |
| ENTRY_HEAD / ENTRY_TREE | `76cf71f7de63080c9ece9582c6f653c5fb94ca15` / `8e81e4063fbaf698831bce2761e5c86872ac9791` |
| Working tree at entry | clean tracked tree (one known exempt foreign untracked directory under `tools/formal-verification/verification/`, unrelated to ACT inputs) |
| Active Git operations | none (no rebase/merge/cherry-pick in progress) |
| Protected custody | protected stash preserved; 2 prunable foreign worktrees preserved, untouched |
| Predecessor (CQ-02-C1) | `bd9ae23a39208d4109db972f58443f7d9b23cf83` / `c8ee0fefdb9c02d31d1c8450d2541eba7de9a65f` |

No fetch, clone switch, reset, clean or history rewrite was performed. No network
operation was required or attempted.

## Load-bearing subject present (verified, not assumed)

- CQ-02/C1 source: `tools/formal-verification/status/freshness-status.ts`,
  `registrations.ts`, `accepted-receipts.index.json`, `freshness-status.test.ts`.
- C1 evidence root:
  `.factory/evidence/ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE/`.
- C1 genuine receipt sha256 recomputed by `sha256sum` on the committed blob:
  `b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef` — equal to
  the recorded identity; the receipt was not modified.
- Accepted index contains exactly one entry: `ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001`
  → `vtk-kernel.editor-auto-approval` / `EDITOR_AUTO_APPROVAL_PROOF_RECEIPT`.

## Actual seam inspected (not inferred from evidence text)

- Status authority: `tools/formal-verification/status/freshness-status.ts`
  (`evaluateStatus`, `selectAcceptedReceipt`, `GitSnapshot`/`FixtureSnapshot`).
- Gate roster: `tools/formal-verification/gate/kernels.ts` (`KERNELS`, 7 kernels).
- Gate entrypoint: `tools/formal-verification/qualify.sh` (`GATE_QUALIFY_ENTRY`),
  invoked as `bash tools/formal-verification/qualify.sh --kernel <kernelId>`.
- Pinned environment: `tools/formal-verification/flake.nix` + `flake.lock`,
  entered offline as `nix develop --offline path:./tools/formal-verification`.

## Recomputed inventory

| Snapshot | subjects | CURRENT | STALE | UNKNOWN | NOT_QUALIFIED |
| --- | --- | --- | --- | --- | --- |
| ENTRY_HEAD `76cf71f7d` (pre-ACT) | 21 | 1 | 6 | 13 | 1 |
| Implementation `40095ce8e` | 21 | 1 | 6 | 13 | 1 |
| Committed subject `4ac1e19be` | 21 | 1 | 6 | 13 | 1 |

The historical post-C1 counts (21 / 1 / 6 / 13 / 1) were **recomputed** at entry and
again on the committed subject; they still hold. Command:
`bun tools/formal-verification/status/freshness-status.ts --ref HEAD`
(raw output: `w4/inventory-head.json`).

Posture of the 21 subjects on the committed subject:

| Class | Count | Observed reason codes |
| --- | --- | --- |
| CURRENT | 1 | `vtk-kernel.editor-auto-approval` (the C1 witness), reasons `[]` |
| STALE | 6 | all `vtk-target.*` — `INPUT_CHANGED`, `LEGACY_UNRECORDED_REQUIRED_INPUTS`, `TOOLCHAIN_IDENTITY_INCOMPLETE` |
| UNKNOWN (gate kernels) | 6 | `LEGACY_UNRECORDED_REQUIRED_INPUTS`, `TOOLCHAIN_IDENTITY_INCOMPLETE` (no changed input) |
| UNKNOWN (other) | 6 | `NO_FRESHNESS_BINDING` (5) and `ARTIFACT_INPUT_UNOBSERVABLE` (VTK-10 Elm compiled artifact) |
| NOT_QUALIFIED | 1 | `vtk05.background-delivery-authority` — `NO_FRESHNESS_BINDING` |

**No `GATE_KERNEL` subject is STALE.** Every STALE subject is `GATE_TARGET`.

## Preflight (observed, not assumed)

Host: `bun 1.3.14` (at `/opt/homebrew/bin`), `nix (Nix) 2.34.8+1`.
Pinned devShell entered offline with `XDG_CACHE_HOME=/tmp/cq03-nixcache`
(the host `~/.cache/nix` is read-only):

| Tool | Observed | Pin |
| --- | --- | --- |
| dafny | `4.11.0` | `GATE_PINNED_DAFNY_VERSION` |
| z3 | `4.16.0` | `GATE_PINNED_SOLVER_VERSION` |
| node | `v22.22.3` | `GATE_PINNED_NODE_MAJOR` (22) |
| bun | `1.3.14` | present |

Raw output: `w0/preflight-environment.txt`. The same preflight, executed through the
delivered seam `preflightPinnedEnvironment()`, reports `ok: true` on the committed
subject (`w2/seam-preflight-and-drift-observed.json`).

## Supported route roster (frozen — see `w2/` for the full contract)

Seven registered `GATE_KERNEL` routes, each mapped to the incumbent allowlisted
entrypoint `qualify.sh --kernel <kernelId>`:
`vtk-kernel.renewal-budget`, `vtk-kernel.renewal-classification`,
`vtk-kernel.renewal-decision`, `vtk-kernel.editor-auto-approval`,
`vtk-kernel.multi-target-aggregation`, `vtk-kernel.local-receipt-gate`,
`vtk-kernel.local-observed-subject`.
