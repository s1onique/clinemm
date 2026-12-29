# W1b — single-site ablation of the FINAL receiving guard

Date: 2026-12-29

Site ablated: the post-prepare FINAL SYNCHRONOUS START BOUNDARY in
`apps/vscode/src/sdk/command-job-manager.ts` — the ONLY change applied was
`if (context?.learnReceivingBinding !== undefined) {` →
`if (false && context?.learnReceivingBinding !== undefined) {`.

Nothing else was touched: the pre-prepare guard (capability conservation + live
consent) and every other arm remained as repaired.

## Mutant run (`Tests 3 failed | 2 passed (5)`)

```
[alm01c2-w1-r1]  {"approved":true,"mandatory":true,"prepareCalls":1,"fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}        PASS
[alm01c2-w1-r2]  {"authorizedNetwork":"deny","receivingNetwork":"NOT_PREPARED",
                  "prepareCalls":0,"fixtureStarts":0,"events":[]}            PASS
[alm01c2-w1-r3]  {"prepareCalls":1,"fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}         FAIL  expected 1 to be 0
[alm01c2-w1-r3b] {"prepareCalls":1,"fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}         FAIL  expected 1 to be 0
[alm01c2-w1-r4]  {"authorizedNetwork":"deny","receivingNetwork":"deny","fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}         FAIL  expected 1 to be 0
```

The ablation shows the final guard is INDEPENDENTLY NECESSARY: with it disabled
the pre-prepare guard still refuses R2, but a consent revocation (R3), a
loss→re-enable ABA (R3b) and an authority change (R4) that win the ordering
*during* the prepare await all reach a start.

## Restoration

The one-line mutation was reverted and the file digest verified identical:

```
before mutation : 92838efd361c712c06dbd030934d47b0fdadb59963c79e0a5ddcfe3450a9e591
after  restore  : 92838efd361c712c06dbd030934d47b0fdadb59963c79e0a5ddcfe3450a9e591
```

## Post-restore GREEN (`Tests 5 passed (5)`)

```
[alm01c2-w1-r1]  {"approved":true,"mandatory":true,"prepareCalls":1,"fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}
[alm01c2-w1-r2]  {"authorizedNetwork":"deny","receivingNetwork":"NOT_PREPARED",
                  "prepareCalls":0,"fixtureStarts":0,"events":[]}
[alm01c2-w1-r3]  {"prepareCalls":1,"fixtureStarts":0,
                  "events":["prepare:enter","prepare:exit"]}
[alm01c2-w1-r3b] {"prepareCalls":1,"fixtureStarts":0,
                  "events":["prepare:enter","prepare:exit"]}
[alm01c2-w1-r4]  {"authorizedNetwork":"deny","receivingNetwork":"deny","fixtureStarts":0,
                  "events":["prepare:enter","prepare:exit"]}
```
