# W0 — C1-RED custody, preimage reproduction and RED anchors

Date: 2026-12-31
ACT: ACT-CLINEMM-CTX-01-C1-PRODUCTION-ACCOUNTING-AND-NATIVE-EXECUTABLE-CLOSURE-01

## 1. Custody (observed on ENTRY)

- Checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- Origin branch: `main`
- ENTRY head: `908a20567c1b80fa37fc1b66218f8d30852d9239`
- ENTRY tree: `cfe37fb154e701357740ccfd2b891eed2f38dcba`
- ENTRY head message: `ACT-CLINEMM-IEBC-01-C9 W0: custody HALT evidence — entry-subject divergence, mandated canonical inputs absent`
- CTX-01 subject in THIS checkout: `e0b8f28e86913192887271b5f11fbb59a66ee228`
  (`ACT-CLINEMM-CTX-01: request-bound context accounting + deterministic completion footer`),
  tree `734f874f4afb32637d310411138b3d3eb3594f2c`, 5 files, 1122 insertions.
  This is the local equivalent of the reviewed `49422bd2dbc24f9935603d54c624383498662cda`
  in `clinemm-fourth` (a different checkout object store); the reviewed commit object is
  not present in this repository, the CTX-01 source delta is.
- Working tree at ENTRY: MODIFIED tracked files exist and are the in-progress C1 delta of
  THIS ACT (CTX accumulator/coordinator/shared/ExtensionMessage/webview/SDK adapter). They
  are the authorized working state of this obligation, not foreign dirt. Untracked C1 test
  and formal artifacts are also present. No reset/rebase/checkout was performed.
- Toolchain actually used: `~/.bun/bin/bun` 1.4.4 (runtime for probes), `/opt/homebrew/bin/node` v26.0.0.

## 2. Preserved preimage

`preimage-context-accounting-report.ts` is `git show e0b8f28e8:apps/vscode/src/sdk/context-accounting-report.ts`
(536 lines), byte-exact extraction. `preimage-probe.ts` drives it through the production
exports (`recordContextAccountingObservation`, `resolveContextAccountingReportForSession`,
`cutHostContextAccountingReportForSession`, `renderContextAccountingSection`).
Raw output: `preimage-probe-output.txt`.

## 3. Reviewer traces R01–R06 — REPRODUCED (executed, synthetic inputs)

| ID | Requirement | Observed preimage result | Status |
| --- | --- | --- | --- |
| R01 | known-then-absent final request must yield partial coverage + unknown final occupancy | `coverage=complete, logicalRequests=2, occupancyCoverage=available, lastValue=90, unknownObservations=0` | RED REPRODUCED |
| R02 | closed incarnation must not reopen on late add | first `inclusiveTotal=100`, second `inclusiveTotal=999` (scope reopened) | RED REPRODUCED |
| R03 | preterminal resolve must be pure | `resolve` then `add(999)` then cut: `inclusiveTotal=100` (peek froze the reducer) | RED REPRODUCED |
| R04 | lawful same-occurrence stage enrichment admitted once | `logicalRequests=1` but `occupancyCoverage=unavailable` (enrichment dropped) | RED REPRODUCED |
| R05 | unobserved scope must be unavailable, not measured zero | rendered `- logical requests: 0` and `- committed compactions: 0` | RED REPRODUCED |
| R06 | overflow must invalidate completeness | `overflow=1` but `coverage=complete`, `occupancyCoverage=available`, `knownObservations=4096` | RED REPRODUCED |

## 4. Source-established RED anchors R07–R11 (ENTRY preimage `e0b8f28e8`)

- **R07** — `git show e0b8f28e8:apps/vscode/webview-ui/src/components/chat/ChatRow.tsx | grep -n 'contextAccounting'`
  → no matches; same for `CompletionOutputRow.tsx`. `contextAccountingReport` is carried on
  `ClineMessage` but has NO webview consumer (footer never rendered).
- **R08** — `e0b8f28e8:sdk/packages/shared/src/agents/types.ts:241` `AgentUsageEvent` is flat
  (`inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheWriteTokens`, `cost`); no
  CMP09 occupancy, effective capacity or model association. `runtime-event-adapter.ts:450`
  `translateUsage(next: AgentUsage)` carries only aggregate/delta usage.
- **R09** — `e0b8f28e8:apps/vscode/src/sdk/sdk-session-event-coordinator.ts:1677`
  `private nextContextAccountingOccurrence = 0`; `:2864` `observeContextAccounting`;
  `:2877-2879` `this.nextContextAccountingOccurrence += 1` and
  ``occurrenceKey: `${eventSessionId}#usage#${this.nextContextAccountingOccurrence}` `` —
  delivery ordinal, not request identity.
- **R10** — `e0b8f28e8:context-accounting-report.ts:309/480/508/529`: intake keys only by
  session; terminal cut reads active session; `registry.delete(scope)` on cut; eviction of
  oldest scope leaves no irreversibility; `git grep releaseContextAccountingScope` shows
  callers ONLY in the two test files — no production caller.
- **R11** — `e0b8f28e8:context-accounting-report.ts:327` `recordContextAccountingCompaction(sessionId)`
  accepts no identity and increments per notice.

## 5. Bounded route/identity roster (frozen at W0)

- Occurrence identity: subject (session + accepted task incarnation) + real source occurrence key.
- Occupancy authority: incumbent CMP09 `PhysicalRequestOccupancy` read three-valued
  (absent / explicit `unknown` denial / validated `single`|`known`); aggregate expenditure is
  never substituted for occupancy.
- Supported user-visible route: ordinary SDK completion publication → host snapshot →
  `contextAccountingReport` metadata → webview completion footer.
- Explicitly unavailable in this ACT: composition category attribution (no occurrence-bound
  authorized numeric summary), committed compaction count unless a real unique committed
  lifecycle identity exists, per-physical-attempt peak across unobserved attempts.
