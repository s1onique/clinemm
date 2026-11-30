# ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01 — W5 conservation

Every control below runs against the CORRECTED tree.

| Control | Where | Result |
| --- | --- | --- |
| TWL disabled / no ledger: incumbent request unchanged, checkpoint still delivered | `LIVE-RD-03`, `LIVE-RD-08` | PASS |
| TWL enabled: active-objective instruction reaches the QUALIFIED boundary | `LIVE-RD-01`, `LIVE-RD-02` | PASS |
| Incumbent checkpoint injection remains functional | `LIVE-RD-03`, `LIVE-RD-08`, `before-model-operator-checkpoint.*` | PASS |
| Both injections coexist, no replacement, no duplication | `LIVE-RD-02`, `LIVE-RD-04`, `LIVE-RD-05` | PASS |
| Owner change updates instruction identity/content (across selection + quanta) | `task-work-ledger.active-objective-delivery.test.ts` W2 | PASS |
| Ownerless state produces no instruction bytes | `LIVE-RD-07` + `active-objective-delivery` W1 | PASS |
| Mutation token remains authoritative (`expectedRevision` present, no second token) | `LIVE-RD-01`, `active-objective-delivery` W1 | PASS |
| Request-local messages do not contaminate persisted conversation | composition returns a NEW message list; the ledger state is read-only in this path; `active-objective-delivery` W2 prefix identity | PASS |
| No cross-session instruction leakage (identity-keyed binding) | `LIVE-RD-06` | PASS |
| Compaction preserves subsequent instruction delivery | the instruction is re-rendered from committed state on EVERY request (not a one-shot flag), so a post-compaction request re-derives it; the live recurrence across the iteration-39/40 compaction boundary is consistent with this and is NOT claimed as re-observed here | CONSTRUCTIVE |
| PCK authority / cache-prefix contract | appends only, after the incumbent result and the user's own message; prefix byte-identical (`active-objective-delivery` W2) | PASS |
| No changes to scheduling / completion / assurance / Elm transitions | kernel suites below, unmodified | PASS |

## Suites executed

- `03-green-witness.txt` — witness + affected hook/config suites: **47 passed (47)**
- `04-conservation-kernel.txt` — 15 TWL kernel suites: **168 passed (168)**
- `05-connected-bridge-witnesses.txt` — REAL `LocalRuntimeHost` bridge witnesses
  (`twl-production-lifecycle.final-closure01`, `twl-connected-lifecycle.amendment01`):
  **5 passed (5)**
- `06-typecheck.txt` — `bunx tsc --noEmit` (apps/vscode): see `tsc-exit`
- lint: `biome lint` over the six touched files → clean

## Pre-existing, unrelated noise (unchanged by this ACT)

`src/sdk/cline-session-factory.test.ts` fails 46 tests BOTH before and after this
change, because the base vitest config aliases `@cline/core` to
`src/test/cline-core-vitest-stub.ts`, which does not re-export
`createHostExecutionProgressClassifier`. Baseline was measured with the source
edits stashed (46 failed | 62 passed for
`cline-session-factory.test.ts` + `sdk-session-config-builder.test.ts` +
`active-objective-delivery.test.ts`); after the correction the same three suites
are 46 failed | 62 passed, i.e. identical. The shared stub was deliberately NOT
widened: that would change the outcome of unrelated suites and is outside this
ACT's bounded correction.

`src/sdk/vscode-session-host.test.ts` is likewise 13-failed both before and
after (baseline re-measured with the edits stashed).
