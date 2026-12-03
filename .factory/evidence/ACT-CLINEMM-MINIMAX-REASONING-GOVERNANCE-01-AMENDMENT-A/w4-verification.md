# W4 — Verification gates

**Work item:** `W4-EVIDENCE-RECONCILIATION`
**Additional live provider requests:** **ZERO**
**Production source delta:** **NONE**

## 1. Offline test gates

| Gate | Command | Result |
|---|---|---|
| The amendment's two deterministic suites | `cd sdk/packages/llms && bun x vitest run src/tests/minimax-reasoning-arms-aggregation.test.ts src/tests/minimax-live-harness-boundaries.test.ts` | **33 passed / 33** (17 + 16), 0 failed |
| The live harness suite | `bun x vitest run src/tests/provider-live-minimax-reasoning-arms.test.ts` | **skipped** — the live case is `it.skip` unless `LLMS_LIVE_MINIMAX_REASONING_ARMS=1`; it is semantically inert when disabled and performs **no** provider request |
| The whole `sdk/packages/llms` suite | `cd sdk/packages/llms && bun x vitest run` | **95 files: 87 passed, 5 skipped, 3 failed; 1364 tests: 1353 passed, 5 skipped, 6 failed** |

### The 3 failing files are PRE-EXISTING, not ACT-owned

Every failing file is **unmodified** relative to ENTRY_HEAD
(`git diff --stat HEAD -- <file>` is empty for each), and the count and the
file set match the predecessor ACT's documented baseline exactly:

| Failing file | Predecessor baseline | Modified by this ACT |
|---|---|---|
| `src/providers/ai-sdk.test.ts` (4) | pre-existing (the provider-reasoning-token mapping witnesses) | **no** |
| `src/providers/vendors/community.process-hygiene.test.ts` (1) | pre-existing (SAP provider process hygiene) | **no** |
| `src/providers/vendors/community.process-hygiene-failure.test.ts` (1) | pre-existing (SAP provider process hygiene on a failed construction) | **no** |

**ACT-owned diagnostic failures: ZERO.** The amendment adds 2 test files and
33 passing tests and breaks nothing.

## 2. Typecheck

| Gate | Command | Result |
|---|---|---|
| `sdk/packages/llms` typecheck | `cd sdk/packages/llms && bun x tsc -p tsconfig.dev.json --noEmit` | **exit 0, CLEAN** |
| Biome (the amendment's own artifacts) | `bun x @biomejs/biome check --diagnostic-level=error <the 5 llms test artifacts>` | **0 errors** — clean after the batched formatting |

## 3. Ledger gates

| Gate | Command | Result |
|---|---|---|
| Canonical ledger validation | `leamas ledger validate --root .leamas/ledger` | **PASSED** |
| Generated projection drift | `bash factory/scripts/fwl/ledger-render-board.sh --check` | **OK: generated board matches the canonical ledger** |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | **PASS: 15508 tracked paths, 0 ephemeral root fixtures** |

## 4. Evidence checksum verification

| Manifest | Command | Result |
|---|---|---|
| The predecessor's frozen evidence | `cd .factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 && shasum -a 256 -c SHA256SUMS` | **12/12 `OK`**, 0 `FAILED` — every original receipt, pilot observation, exact-head observation and report is **PRESERVED byte-for-byte** |
| The amendment's own evidence | `cd .factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A && shasum -a 256 -c SHA256SUMS` | **all `OK`** |

The digest-bound predecessor artifact
`sdk/packages/llms/src/providers/routing/minimax-m31-reasoning-matrix-wire01.test.ts`
still hashes to the digest recorded in the canonical ledger evidence records
(`691767b2c322d411b416525966103bddd97b63c55a087ad5e886e1fb7ab3e08e`).

## 5. Whitespace gate

| Gate | Command | Result |
|---|---|---|
| Whitespace diagnostics over the amendment's working tree | `git diff --check` | **clean (exit 0)** |
| Whitespace diagnostics introduced by the predecessor ACT | `git diff --check 31c1b59a… d69a7563…` | exactly **4**, all "new blank line at EOF" — **1 batched** (the live-harness test artifact), **3 preserved** because their bytes are frozen (published digests / the predecessor's canonical ACT record). See `w4-ledger-records.md` §2. |

## 6. Terminal properties

| Property | Value |
|---|---|
| Production source delta | **NONE** |
| Additional provider requests | **ZERO** |
| Original raw receipts | **PRESERVED** (12/12 `OK`) |
| Corrected aggregates | **VERIFIED** (33/33 deterministic tests) |
| Unsupported causal claims | **RETRACTED** (R1–R9) |
| MM-RG-02 | **NOT_AUTHORIZED** |
| Original-incident evidence continuation | **GO** |
