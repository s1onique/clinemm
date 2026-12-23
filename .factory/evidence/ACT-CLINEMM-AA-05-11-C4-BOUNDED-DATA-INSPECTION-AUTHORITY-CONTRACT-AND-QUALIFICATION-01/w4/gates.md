# W4 — exact-subject gates executed this cycle

| Gate | Result | Log |
|---|---|---|
| repository hygiene (`bun run verify:repository-hygiene`) | PASS — 24889 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths, EXIT=0 | `w4/gate-repository-hygiene.log` |
| extension typecheck (`bun run check-types` in apps/vscode) | PASS, EXIT=0 | `w4/gate-extension-typecheck.log` |
| AA-05-11-C4 contract witness (new) | 10/10 PASS | `w1/w1-w2-focused-tests.log` |
| AA-05-11-C3 witness (superseded characterization) | 4/4 PASS | `w1/w1-w2-focused-tests.log` |
| AA-05-11-C2 composed harness | 14/14 PASS | `w1/w1-w2-focused-tests.log`, `w2/w2-composed-scoreboard.log` |
| AA-05-11-C4 Dafny successor model | 36 verified, 0 errors | `w3/formal-verify.log` |
| Proof audit / static no-bypass | NO_BYPASS_MATCHES | `w3/no-bypass-audit.log` |
| Semantic mutation campaign | 9/9 REJECTED, restore clean | `w3/mutants.log` |
| Frozen AA-05-11-C1 correspondence + controls | 40/40 rows, 10/10 perturbations DETECTED, PASS | `w3/correspondence-run.log`, `w3/correspondence-receipt.json` |

## NOT_CONCLUDED / not re-executed this cycle (honest open residue)
- AA-05-01 frozen 30-row composed roster (22 ALLOW / 8 ASK) — not re-executed in this cycle.
- AA-05-05 107-row parser corpus enumeration — not re-executed in this cycle.
- AA-05-06/07/08/09 formal correspondence campaigns — not re-executed in this cycle.
- AA-02/AA-03 + AA-05-02-C2 regression batch — not re-executed in this cycle.
- SDK artifact freshness (`verify:sdk-artifact-freshness`) — not executed this cycle; no generated
  SDK dist was touched.
- C4-specific executed correspondence campaign over the new contract seam (W1 eligibility rows and
  W2 paired workflow rows) — not built this cycle; the frozen C1 campaign was re-executed instead.
- Unrelated pre-existing suite failures observed (NOT introduced here, preserved, not suppressed):
  `src/core/storage/StateManager.test.ts`, `src/sdk/__tests__/task-work-ledger.baseline-relative-observation01.brq03.test.ts`,
  `src/sdk/__tests__/task-work-ledger.brq04c3.relative-settlement.test.ts`,
  `src/services/mcp/__tests__/McpHub.callTool.test.ts`.
