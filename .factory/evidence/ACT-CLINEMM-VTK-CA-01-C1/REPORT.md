# ACT-CLINEMM-VTK-CA-01-C1 — Accounting Authority Correspondence Closure

Terminal disposition: **D2 VTK_CA_ACCOUNTING_CORRESPONDENCE_PARTIAL** (bounded progress; residual identified below).

LIVE_QUALIFICATION = PENDING (operator-owned dogfood, NOT_EXECUTED by this ACT).

## 1. Custody

| Fact | Value |
| --- | --- |
| ENTRY_HEAD | `2d805e04c662d4061b46f6a00d1199f50ae94817` |
| ENTRY_TREE | `c8c85a2d142cb8acf39ab4dc2a2abd62683f6a3e` |
| Branch | `main` |
| Tracked baseline | clean (0 tracked changes at entry) |
| Active git operation | none |
| Stashes preserved | `stash@{0}` daf01-wip, `stash@{1}` WIP (untouched) |
| Parent evidence | `.factory/evidence/ACT-CLINEMM-VTK-CA-01/` (hashed, immutable — `receipts/parent_evidence.sha256`) |

Parent subject (`2d805e04c662d4061b46f6a00d1199f50ae94817`, tree `c8c85a2d142cb8acf39ab4dc2a2abd62683f6a3e`) is the current ENTRY_HEAD — parent ancestry is direct.

## 2. Inherited vs new

Inherited and CONSERVED (not reopened):
- Parent inclusive-total repair in `apps/vscode/src/shared/getApiMetrics.ts` (46,769 vs 6,965).
- Parent Dafny proof `tools/formal-verification/verification/vtk_ca.token-accounting.dfy`
  P01–P04 accepted arithmetic; 4/4 adverse proof mutants (parent).

New in C1:
- Numeric-domain correspondence repair (P05 / F1) in the legacy path.
- Dafny model extended with the explicit legacy missingness/domain contract + 8 new P05 lemmas.
- New production witness tests C02–C05; C1 proof mutants; production mutation control.

## 3. F1 — numeric-domain mismatch (P1, CONFIRMED RED, repaired)

Reproduced on the current production selector before any change:
- legacy fractional `tokensIn: 1.5` => `{ value: 1.5 }`
- legacy unsafe `tokensIn: 2^53` => `{ value: 9007199254740992 }`
- negative component cancelling: `tokensIn: -6965, cacheReads: 6965` => `{ value: 0 }`
- fractional / unsafe component values accepted into the sum
- overflow `MAX_SAFE_INTEGER + 1` via two buckets => `{ value: 9007199254740992 }`

Root cause: the runtime legacy guard was only `Number.isFinite(total) && total >= 0`,
while the formal model admits only `ValidTokenCount` (integral 0..MAX_SAFE_INTEGER) and,
after C1, validates each present component.

Repair (minimal, source-only): `getLastApiReqContextInputObservation` legacy path now
- validates the REQUIRED `tokensIn` against `isValidContextTokenCount`;
- validates optional `cacheReads`/`cacheWrites` when PRESENT (absent optional keeps the
  established legacy zero default; a malformed PRESENT bucket is refused, never coerced to 0);
- validates the SUM against the same exact safe-integer domain (explicit overflow refusal).

GREEN evidence: `receipts/getApiMetrics.test.txt` — 50 pass, 0 fail (35 parent + 15 C1 witnesses);
`receipts/production_mutant.txt` — reverting the guard to sum-only is rejected (7 fail, exit 1).

## 4. F2 — temporal authority (P06/P09)

Established by source inspection (not redesigned):
- Only production consumer is the display projection: `ChatView.tsx:149` →
  `lastApiReqContextInputTokens` → `ContextWindow.tsx::selectContextUsageAuthority`
  ("Provider-reported input for the last reported request" / "Prv") + TaskHeader tooltip.
- Compaction / HEP / budget / admission use independent authorities
  (`sdk-compaction-coordinator`, `hep-compaction-shadow`) and do NOT read this observation.
So the existing Prv projection is legitimately a previous-eligible-observation projection.
Positive witnesses added (C05a–C05e, `receipts/getApiMetrics.test.txt`): earlier valid when
latest is malformed/in-flight; no invented exact fact from in-flight; latest valid supersedes
(no monotonicity). No gratuitous production patch.

## 5. P07/P08 — receipt aggregation and CE-01 conservation

- P08 (partition / inclusive conservation) is bound to the existing CE-01 canonical accounting
  `sdk/packages/shared/src/llms/cache-economics-accounting.ts::normalizeCacheAccounting`
  and `apps/vscode/src/shared/cacheTelemetryProjection.ts` (unchanged). Regression suites pass:
  sdk/shared 40 pass, apps/vscode 25 pass (`receipts/ce01-*-regression.txt`).
- P07 (receipt conservation/idempotence) is bound to the existing receipt identity
  `aggregateSessionCacheAccounting` duplicate-receipt dedup (CE-01 tests "counts a duplicate
  receipt once" / A4 pass). RESIDUAL: this ACT did not add a durable physical-attempt identity
  beyond the existing minted observation id (`usage-${nextTs}`) — that identity boundary is
  inherited and disclosed as OBSERVATION-scoped, not provider-receipt-stable.

## 6. Proof subject + gates

| Gate | Result |
| --- | --- |
| `dafny verify tools/formal-verification/verification/vtk_ca.token-accounting.dfy` (4.11.0) | 19 verified, 0 errors, exit 0 (`receipts/dafny_baseline.txt`) |
| `bun test src/shared/__tests__/getApiMetrics.test.ts` (apps/vscode) | 50 pass, 0 fail |
| CE-01 shared regression | 40 pass, 0 fail |
| CE-01 vscode regression | 25 pass, 0 fail |
| `bun run verify:repository-hygiene` | PASS (20668 tracked, 0 ephemeral fixtures) |
| `bun run check-types` (apps/vscode, incl. webview) | exit 0 (`receipts/extension-typecheck.txt`) |

## 7. Mutations

Proof mutants (all rejected with non-zero exit = real verification errors):
- `c1_m1_sum_only` — sum-only validation (parent behaviour): 16 verified, 3 errors, exit 4
- `c1_m2_absent_invalid` — absent optional treated as invalid: 18 verified, 1 error, exit 4
- `c1_m3_overflow_exact` — overflow accepted as exact: 18 verified, 1 error, exit 4

Production mutation: temporary revert to sum-only guard => 7 failures, exit 1; source restored.

## 8. Unqualified boundary

- LIVE_QUALIFICATION = PENDING; no paid/live provider receipt captured.
- Test witnesses are SYNTHETIC_REAL fixtures traversing the real selector; they are not
  captured provider receipts and do not make the handwritten TS machine-proved.
- P07 physical-attempt / provider-receipt-stable identity remains inherited/disclosed, not
  newly machine-proved by this ACT.
