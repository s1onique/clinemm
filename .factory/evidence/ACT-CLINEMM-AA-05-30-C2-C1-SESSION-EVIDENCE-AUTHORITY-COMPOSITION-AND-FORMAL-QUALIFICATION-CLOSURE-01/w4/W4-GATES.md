# W4 — Gates on the qualifying subject

## W4.1 Focused witnesses

| Suite | Result |
| --- | --- |
| `src/sdk/aa0530c2c1.command-route-reservation.composition.test.ts` (A1–A4) | GREEN |
| `src/sdk/aa0530c2.*` reachability witness (2 tests) | GREEN |
| combined focused selection | **6/6 GREEN** |

Runner:
`/Volumes/UserData/Users/chistyakov/.bun/bin/bun apps/vscode/node_modules/vitest/vitest.mjs run --root apps/vscode --config <abs vitest.config.ts> <test paths>`

## W4.2 Fresh host gates on the qualifying subject

| Gate | Command | Output | Exit |
| --- | --- | --- | --- |
| repository-hygiene | `bun factory/scripts/check-repository-hygiene.ts` | `repository-root hygiene gate PASS: 28037 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=28036, tree entries=32179)` | 0 |
| extension-typecheck | `bun apps/vscode/node_modules/typescript/bin/tsc -p apps/vscode/tsconfig.json --noEmit` | no diagnostics | 0 |

Note: the `extension-typecheck` predicate was executed with no emitted diagnostic
(exit 0). Its host verification is a separate authority (see settlement). No
pre-existing failure was suppressed; none was observed on the qualifying subject.

## W4.3 Toolchain versions

- Bun 1.4.2 — `/Volumes/UserData/Users/chistyakov/.bun/bin/bun`
- Node >=22 runtime per `package.json` engines
- Dafny 4.11.0 — `/run/current-system/sw/bin/dafny` (pinned `tools/formal-verification/flake.nix`)
- Python 3 (comparator)

## W4.4 Diff allowlist (entry → qualifying)

ACT-owned additions + the bounded repair only:

- `apps/vscode/src/sdk/sandbox-policy.ts` (bounded repair, W2)
- `apps/vscode/src/sdk/aa0530c2c1.command-route-reservation.composition.test.ts` (new)
- `apps/vscode/src/sdk/aa0530c2c1.correspondence-observed-rows.test.ts` (new)
- `tools/formal-verification/verification/aa0530c2.session-evidence-reservation-reachability.dfy` (new)
- `tools/formal-verification/verification/aa0530c2.correspondence-harness.dfy` (new)
- `tools/formal-verification/verification/aa0530c2.comparator.py` (new)
- `tools/formal-verification/verification/aa0530c2.mutants.py` (new)
- `.factory/evidence/ACT-CLINEMM-AA-05-30-C2-C1-…/` (this seal)

The predecessor `aa0530.host-managed-session-evidence.dfy`, the C2 evidence and the
C2 editor correction are byte-preserved (unchanged).
