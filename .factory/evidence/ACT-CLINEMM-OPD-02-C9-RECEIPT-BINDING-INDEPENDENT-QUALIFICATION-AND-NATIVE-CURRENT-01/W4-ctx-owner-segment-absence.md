# W4 — external CTX execution-owner segment evidence is ABSENT (typed refusal)

ACT: `ACT-CLINEMM-OPD-02-C9-RECEIPT-BINDING-INDEPENDENT-QUALIFICATION-AND-NATIVE-CURRENT-01`
Item: `c9-w4-ctx-consumption`

## 1. The owner contract as it actually is at this HEAD

Read from source, not inherited from the ACT text:

| Fact | Observed |
| --- | --- |
| owner ACT id | `ctx01c2.composed.campaign.ts:41` → `CTX01C2_EXECUTION_OWNER_ACT_ID = "ACT-CLINEMM-CTX-01-C7-SOURCE-BOUND-SEGMENT-AND-NATIVE-CURRENT-CLOSURE-01"` |
| evidence root | `ctx01c2.composed.campaign.ts:45-46` → `.factory/evidence/${CTX01C2_EXECUTION_OWNER_ACT_ID}` |
| consumer | `ctx01c6.segment-writer.ts:453` → `ctx01c6ConsumeModelSegments(repoRoot)` |
| expected layout | `ctx01c6.segment-writer.ts:469-478` → `<evidenceRoot>/segments/<segmentId>/<attempt>/manifest.json` |
| absent segment reason | `SEGMENT_ABSENT:${seg.segmentId}` |

So the owner has legitimately evolved from the ACT text's C6 owner to the **C7** owner
(`CTX-01-C7`), consistent with the ACT's own instruction to rediscover the current
registration/owner rather than assume the C6 label.

## 2. Executed read-only availability check

```
ls -d .factory/evidence/ACT-CLINEMM-CTX-01-C7-SOURCE-BOUND-SEGMENT-AND-NATIVE-CURRENT-CLOSURE-01
  -> No such file or directory
ls .factory/evidence/ACT-CLINEMM-CTX-01-C7-.../segments
  -> No such file or directory
ls -d .factory/evidence/*CTX-01-C6*   -> no matches
ls .factory/evidence | grep -c .      -> 1088 entries
ls .factory/evidence | grep -iE 'CTX-01'
  -> ACT-CLINEMM-CTX-01-C1-..., CTX-01-C2-..., CTX-01-C4-..., CTX-01-C5-...   (no C6, no C7)
```

The CTX execution-owner evidence root does not exist in the working tree at the actual entry
subject. Consequently no `segments/seg-01..seg-05/<attempt>/manifest.json` exists, and the
required M01–M14 aggregate cannot be derived from validated segments.

## 3. Typed missing prerequisite (blocks this branch ONLY)

`SEGMENT_ABSENT:seg-01 … SEGMENT_ABSENT:seg-05` and the corresponding
`AGGREGATE_MISSING:M01 … AGGREGATE_MISSING:M14` — the exact refusal C8 recorded historically,
still true at this subject. I did NOT, and will not: hand-write a segment manifest, launch a
campaign as another ACT's execution owner, copy a stale manifest, loosen the validator, or
fall back to a synchronous roster. No synthetic aggregate is produced here.

## 4. Second, independent blocker on the same branch

Any consuming campaign also needs a successful `dafny build --target:js`, which currently exits
3 (`Cannot find module 'bignumber.js'`) because the gitignored
`tools/formal-verification/node_modules` symlink points at a garbage-collected nix store path.
See `W1-drift-controls-and-environment-regression.md`. So even with owner evidence present, this
host could not run the consuming campaign in its current state.

## 5. Consequence

W4 is NOT settled and no CTX credit is claimed. W1 is blocked on the same pinned-environment
prerequisite; W2 and W3 inherit it. No accepted receipt ID, native scoped PASS, A02 admission
or strict CURRENT is claimed anywhere in this record.
