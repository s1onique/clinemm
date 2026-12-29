# W1b — independent ablation of the CAPABILITY COMPARISON site

Date: 2026-12-29

Separate from the temporal guard ablation (`ablation-final-guard.md`). Here the
temporal guard stays **fully active** (both `revalidate()` calls intact); only
the two capability-conservation comparisons are disabled:

| Site | Line | Mutation |
| --- | --- | --- |
| pre-prepare capability conservation | 2437 | `if (!learnReceivingCapabilityConserved(...))` → `if (false && !learnReceivingCapabilityConserved(...))` |
| final prepared/current capability conservation | 2540 | `const stillConserved = preparedStillConserved && currentConserved` → `const stillConserved = true` |

Nothing else was touched; `if (!learnReceivingBinding.revalidate())` and
`const stillLive = finalBinding.revalidate()` remained unchanged.

## Mutant run (`Tests 2 failed | 3 passed (5)`)

```
[alm01c2-w1-r1]  {"approved":true,"mandatory":true,"prepareCalls":1,"fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}   PASS
[alm01c2-w1-r2]  {"authorizedNetwork":"deny","receivingNetwork":"allow",
                  "prepareCalls":1,"fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}   FAIL  expected 'allow' to be 'deny'
[alm01c2-w1-r3]  {"prepareCalls":1,"fixtureStarts":0,
                  "events":["prepare:enter","prepare:exit"]}          PASS (temporal guard active)
[alm01c2-w1-r3b] {"prepareCalls":1,"fixtureStarts":0,
                  "events":["prepare:enter","prepare:exit"]}          PASS (temporal guard active)
[alm01c2-w1-r4]  {"authorizedNetwork":"deny","receivingNetwork":"deny",
                  "fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}   FAIL  expected 1 to be 0
```

The ablation shows the capability comparison is INDEPENDENTLY NECESSARY: with
the temporal guard still live, an authority change that wins the ordering
(R2: expanded capability handed to prepare; R4: authority changed during
prepare) reaches a start when capability conservation is dropped, while R3/R3b
remain refusals because live consent still holds.

## Restoration

Both mutations reverted; file digest identical before and after:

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
[alm01c2-w1-r4]  {"authorizedNetwork":"deny","receivingNetwork":"deny",
                  "fixtureStarts":0,
                  "events":["prepare:enter","prepare:exit"]}
```
