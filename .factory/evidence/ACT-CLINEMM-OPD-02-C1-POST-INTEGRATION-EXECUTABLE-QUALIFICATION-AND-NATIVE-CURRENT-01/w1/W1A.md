# W1a — integrated real-seam conservation (observed)

Subject: ENTRY_HEAD `519eba85ca267b241c1710bc6ee3c54c4a3dd6fa` / ENTRY_TREE
`007a5c5b5ab9cd6ffdeed5e741113ca23e92ce69`, branch `main`, clean.

## 1. Incumbent OPD-02 route (frozen predecessor config, byte-exact)

`apps/vscode/vitest.config.opd02.ts` sha256
`9b5cffe6375a814b8959ade812e6e0b12064268929b0f08b1a7081dd449b3965` — untouched.

| run | command | observed |
| --- | --- | --- |
| pre-rebuild | `bun x vitest run --config vitest.config.opd02.ts` | 2 files / **24 passed (24)**, exit 0 (log `opd02-route.log`) |
| post-rebuild | same | 2 files / **24 passed (24)**, exit 0 (log `opd02-route-after-sdk-rebuild.log`) |

## 2. Rendered consumers (owning webview config)

`apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/opd02.w3.rendered-consumers.test.tsx`
under `webview-ui/vite.config.ts`: **1 file / 7 passed (7)**, exit 0
(log `opd02-rendered-after-sdk-rebuild.log`).

## 3. Affected incumbent pause/TWL regressions

`pause-occurrence-authority.opd01c1.test.ts`, `authoritative-pause-reason-projection.opd01.test.ts`,
`pause-terminal-application-authority.opd01c2.test.ts`,
`task-work-ledger.twl-tac01-c4.r03.connected-pause.c4.test.ts`
→ 4 files / **29 passed (29)**, exit 0 (logs `opd02-affected-incumbent.log`,
`opd02-affected-after-sdk-rebuild.log`).

## 4. CTX-01-C1 owning commands

| route | observed | log |
| --- | --- | --- |
| `apps/vscode` — c1-bridge, c1-conservation, report, task-footer.integration | 4 files / **58 passed** | `ctx-c1-vscode-sdk.log`, `ctx-c1-route-after-sdk-rebuild.log` |
| `sdk/packages/core` — `runtime-event-adapter.ctx01-c1-bridge.test.ts` | 1 file / **5 passed** | `ctx-c1-core-bridge-after-sdk-rebuild.log` |
| webview — `contextAccountingFooter.c1.test.tsx` | 1 file / **4 passed** | `ctx-c1-webview-after-sdk-rebuild.log` |

## 5. ACT-owned integrated witnesses (`vitest.config.opd02c1.ts`, sha256 `4dab8a3e…`)

2 files / **8 passed (8)**, exit 0.

`opd02c1.bcb-hold-reason-forwarding.integrated.witness.test.ts` (sha256 `2978bf3b…`) —
drives the REAL coordinator BCB-hold publication + REAL `TurnStateTracker.setWithWriter`
+ REAL compiled-Elm `resolvePauseCauseForWriter`:

- C1-BCB-1 coordinator publishes `resumable` via `session-event-bcb-hold-resumable`
  and FORWARDS `holdReason=held_obligation`; committed diagnosis carries it.
- C1-BCB-2 a different hold conjunct yields `owner_still_running` on the SAME route.
- C1-BCB-3 the two coordinator-produced hold reasons are DISTINCT
  (`held_obligation|owner_still_running`) — forwarding is causally load-bearing.
- C1-BCB-4 the compiled `pause-authority-elm` bridge is the loaded classifier.
- C1-ART-1 the ACTUALLY LOADED artifacts are compiled: vendor bundle sha256
  `1bbaef3968746c731a5a6c5c5cb71ea207949d705696b6c194e0e95adc2d0fd1` (equals the
  frozen anchor) and `@cline/core` exposes dist-only `ClineCore` /
  `_resetSdkAbortCauseRetention` — the source STUB was NOT substituted.

`opd02c1.ctx-c1-identified-discriminator.integrated.witness.test.ts` (sha256 `3e2cfefe…`):

- C1-CTX-1 `usage` delivery WITH `occurrenceId` → `logicalRequests=1`, coverage `available`.
- C1-CTX-2 the SAME delivery WITHOUT `occurrenceId` → coverage `unavailable`
  (occupancy/reportedInput still observed; no fabricated logical request).
- C1-CTX-3 the identified/unidentified pair is a real discriminator on the same
  coordinator bytes: `available|unavailable`.

## 6. Compiled SDK artifacts — freshness resolved by canonical build

Observed BEFORE: `sdk/packages/core/dist/index.js` sha256 `93daf09e…` and
`sdk/packages/agents/dist/index.js` sha256 `2a2ad8a6…`, whose grep counts for the
CTX occurrence tokens were `occurrenceId core=0 agents=0` — i.e. STALE relative to
the committed CTX-01-C1 source (log/`sdk-dist-before-full.txt`).

Canonical refresh: `bun run build:sdk` → exit 0, all workspace packages
(`sdk-canonical-build.log`).

Observed AFTER: core dist `e679ce2cc0a53377ba10d15ebc6344c8ebc86bc1d67dae79b7b1d4952e351dfc`,
agents dist `f2f8b4deb27579719ce6698d1f3dddb7565450ae471b8ebf6b1dff01e8007169`
(`sdk-dist-after-full.txt`); tokens now `occurrenceId core=1 agents=1`,
`effectiveCapacity core=1 agents=1`. Both dist files are gitignored
(`sdk/.gitignore: dist`) — no tracked byte changed.

All routes above were re-executed AFTER the refresh and remain GREEN.

## 7. Out-of-scope pre-existing failures (reported, not repaired)

`post-terminal-working-cancel-b2po01-s4-cancel-fence.test.ts` (2/2 fail) and
`post-terminal-working-cancel-repro01.ptwcr01.test.ts` (7/15 fail) — unrelated to
the OPD-02 holdReason-only coordinator delta; both live in frozen exclude lists.

## 8. Production delta

NONE. The only additions are ACT-owned qualification files (§5) and the
gitignored regenerated SDK dist artifacts (§6).
