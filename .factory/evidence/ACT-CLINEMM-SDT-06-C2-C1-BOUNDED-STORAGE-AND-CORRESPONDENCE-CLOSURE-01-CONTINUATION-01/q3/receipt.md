# Q3 — accounting scope corrected (claim/evidence correction only)

This supersedes the predecessor C2-C1 report's inaccurate wording about a
"cumulative 20,000-entry **operation** budget". The frozen C2-C1 report is NOT
rewritten. No production change was made: the budget constants, the storage
observation code, the runtime policy and the temporal paths are byte-unchanged
(`apps/vscode/src/sdk/git-history-inspection.ts` blob
`435b1b58727a1b5f1b8327960cf348052cda5a1e`, identical at the historical C2-C1
subject and at this continuation).

## Corrected claim

```
PER_DISCOVERY_PASS_AGGREGATE_ENTRY_BUDGET = 20000
OPERATION_WIDE_20000_ENTRY_BUDGET = NOT_IMPLEMENTED_NOT_CLAIMED
```

The implemented accounting is a **per-discovery-pass aggregate** budget:
`GIT_STORAGE_AGGREGATE_ENTRY_BUDGET = 20000` is initialized FRESH inside each
`discoverGitStoragePerimeter` invocation and is shared (charged) across every
storage directory that one pass observes. It is not a cumulative allowance for
all re-observations in an operation. The `GIT_STORAGE_ENTRY_CAP = 1024` name cap
(with its one bounded lookahead) remains the per-directory inspection bound.

## Source binding (exact committed source)

See `q3.source-binding.txt` (verbatim excerpts from the committed source).

| Semantics | Location in `apps/vscode/src/sdk/git-history-inspection.ts` |
| --- | --- |
| per-directory cap `GIT_STORAGE_ENTRY_CAP = 1024` | line 641 |
| pass-wide budget `GIT_STORAGE_AGGREGATE_ENTRY_BUDGET = 20000` | line 649 |
| **initialization** — `const budget = { remaining: GIT_STORAGE_AGGREGATE_ENTRY_BUDGET, examined: 0 }` inside `discoverGitStoragePerimeter` | lines 868-871 |
| **charging** — every examined entry (including the one-entry lookahead) does `budget.remaining -= 1; budget.examined += 1` | lines 715-723 (`readStorageDirectory`) |
| **exhaustion** — `if (budget.remaining <= 0) return { kind: "overflow" }`; an over-budget or over-cap directory refuses the layout (`undefined` -> `out_of_scope`), never a partial admission | line 715, and the `kind !== "ok"` checks at lines 872-873, 882-883, 898-899, 920-921 |
| **cleanup** — the directory handle is closed deterministically in `finally` on every path | lines 727-735 |
| **reported accounting** — `observation: { examinedEntries, entryCap: 1024, aggregateBudget: 20000 }` | lines 939-943 |

## Prior results reused (exact inputs unchanged)

Predecessor C2-C1 `w3/focused-c2c1.log` reported **8/8 bounded-storage**
(`sdt06c2c1.bounded-storage.witness.test.ts`, unchanged in this continuation),
including "R4 ACCOUNTING: the discovery pass records examined entries and the
host-owned bounds" asserting `entryCap === 1024` and
`aggregateBudget === 20000`. The predecessor also reported 31/31 focused, 31/31
conserved, 139/139 inherited and a dogfood-feature conservation PASS (overlapping
sets, not summed). Those results are not re-run merely to accumulate counts.

## Minimal test-only observation establishing the SCOPE

Added in
`apps/vscode/src/sdk/sdt06c2c1.continuation-temporal.witness.test.ts`
(Q3 describe, 2 tests) — executed, **exit 0**, included in
`../q2/continuation-temporal.witness.log`:

1. On a loose repository with a 100-entry `objects/info` directory,
   three independent `discoverGitStoragePerimeter` passes each report
   `entryCap === 1024`, `aggregateBudget === 20000`, and `examinedEntries > 100`
   — i.e. the count is aggregate across the directories of ONE pass — and all
   three passes report the SAME `examinedEntries`, i.e. each pass starts from a
   fresh budget with nothing carried over from a previous pass. This is the
   observable evidence that no operation-wide cumulative pool exists.
2. An actual `runGitHistoryInspection` over that same storage completes with the
   expected pin, showing repeated re-observations are each independently bounded
   rather than charged to one cumulative pool.

## Repeated re-observations — accounting scope

Each `discoverGitStoragePerimeter` call (admission, and each
`gitStoragePerimeterIntact` re-consumption at pre-dispatch/post-await/final
publication boundaries) runs its **own** pass and re-arms its **own** 20,000
entry budget. The number of such passes within one operation is finite because
the operation's own ceilings bound the number of invocations
(`maxInvocations`) and each pass is run a fixed number of times per boundary
check. Consequently the supported statement is a **per-pass** bound of 20,000
entries, plus the existing per-directory 1,024 bound and the existing
operation ceilings/stop checks (`maxInvocations`, `maxExaminedRecords: 20000`,
`maxAggregateBytes`, `maxOutputChars`, `maxElapsedMs`, cancellation, authority
loss). An observed maximum is not a contract; no numeric all-operation entry
bound is claimed here.

## Limits

No hard wall-clock, OS-snapshot or race-freedom claim is made. The governing
frozen contract does not require an operation-wide 20,000-entry cap; the
correction above does not create such a requirement, and none was implemented.
If a real requirement for an operation-wide cap is later identified, it is a
separate production requirement requiring its own admission (D2-style), not a
change made in this continuation.

PASS: precise supported accounting scope and correction, with required bounded
behaviour preserved; no new architecture and no cumulative-budget
implementation.
