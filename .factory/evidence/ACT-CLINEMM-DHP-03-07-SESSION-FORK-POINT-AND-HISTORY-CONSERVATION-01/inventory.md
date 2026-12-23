# Scope / production seam inventory + refinement mapping

## Production seam (incumbent, unchanged)

| Concern | Symbol | Location |
| --- | --- | --- |
| Exclusive cut (before run N) | `trimMessagesBeforeUserRun` | `sdk/packages/core/src/session/checkpoint-restore.ts` |
| Inclusive cut (through run N) | `trimMessagesToCheckpoint` | `sdk/packages/core/src/session/checkpoint-restore.ts` |
| User-run span | `getUserRunSpan` | `sdk/packages/core/src/session/user-run-messages.ts` |
| Fork lineage metadata | `createForkSessionMetadata` | `sdk/packages/core/src/session/fork-metadata.ts` |
| Run→message resolution | `findUserRunMessage` (internal) | `sdk/packages/core/src/session/checkpoint-restore.ts` |

Projection class: **READ_ONLY_PROJECTION**. No non-actuating artifact
publication boundary is exposed by this cut seam (publication/reentry OUTSIDE
SCOPE).

## Point identity and cut convention (actual, evidence-backed)

- **Point identity**: 1-based **user-run ordinal** = the Nth message whose
  `getUserRunSpan(message) >= 1`. It is a stable occurrence ordinal, not a
  display index or message id.
- **Cut granularity**: one user-run (a message with span 1).
- **Exclusive cut**: `slice(0, index)` — records strictly before the run-N
  message.
- **Inclusive cut**: `slice(0, index + 1)` — records through the run-N message.
- **Folded / ambiguous**: a compaction message with `span > 1` whose run range
  covers N, or `runCount <= 0`, throws (`folded`). `trimMessagesToCheckpoint`
  on a folded mid-run also throws. **Never silently remapped.**
- **Missing / out-of-range**: throws `Could not find user message for run N`
  (`not-found`). **Never substitutes latest history.**

## Model refinement mapping (Dafny <-> production)

| Model value | Production concrete |
| --- | --- |
| `Message(id, role, runSpan, contentTag, correlationId)` | `MessageWithMetadata` `{id, role, content, metadata?.correlationId}` whose `getUserRunSpan` = `runSpan`; span 1 = user, span 0 = assistant/tool, span k>1 = compaction message `{kind:"compaction", userRunSpan:k}` |
| `BeforeRun(N)` | `forkBeforeRunCount = N` (exclusive before cut) |
| `NoPoint` | plain full-history fork (no before cut) |
| reason `"folded"` | throw message naming a folded/compacted run or runCount<=0 |
| reason `"not-found"` | throw message naming a missing user message |
| `lineage` | `createForkSessionMetadata(...).fork.forkedFromSessionId` for accepted before-cut forks; `-` for refused/TrimTo rows |

## Declared normalization

- `idsField` renders the ordered id list `m1,m2,...` (`-` for empty) for both
  the compiled oracle row and the production observation; the comparison is a
  full ordered id list, not a boolean or digest.
- `reasonFromError` maps the concrete production throw text to the model reason
  vocabulary (`folded` / `not-found`).

## Test / formal / runner inventory (ACT-owned)

- Model: `tools/formal-verification/verification/dhp0307.session-fork-cut.model.dfy`
- Harness: `tools/formal-verification/verification/dhp0307.correspondence-harness.dfy`
- Runner: `tools/formal-verification/verification/dhp0307.formal-correspondence.ts`
- Correspondence test: `sdk/packages/core/src/session/dhp0307.formal-correspondence.test.ts`
- R1–R8 witness test: `sdk/packages/core/src/session/dhp0307.history-cut.witness.test.ts`

## Raw evidence index (`raw/`)

- `01-dafny-verify.log` — `dafny verify` model+harness (80 verified, 0 errors, exit 0)
- `02-harness-translate-run.log` — `dafny translate js` + bun execution (12 rows)
- `03-correspondence-vitest.log` / `.json` — correspondence test (7/7, 0 skipped)
- `witness-r1-r8-vitest.json` — R1–R8 witness test (19/19)
- `incumbent-regression-vitest.json` — incumbent session tests (33 total, 31 pass, 2 pre-existing failures)
- `gate-repository-hygiene.log` — `verify:repository-hygiene` PASS
- `gate-extension-typecheck.log` — extension `check-types` stages exit 0
