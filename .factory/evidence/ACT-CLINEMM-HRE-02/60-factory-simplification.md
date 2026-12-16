# 60 - Factory simplification reconnaissance

**1,692 of 3,027 fork commits touch a Factory process path (55.9%). That is involvement,
not overhead, and it is not a measure of engineering time.**

## Mechanism inventory and protection status

| Mechanism | Protects | Executable enforcement | Simplification candidate |
|---|---|---|---|
| `check-repository-hygiene.ts` | clean committed subject | YES (`verify:repository-hygiene`) | no |
| `.leamas` ledger + `leamas ledger validate` | sole mutable engineering state authority | YES | no |
| dogfood feature conservation check | every runtime capability registered | YES | no |
| ACT documents under `.factory/acts` | claim/evidence binding | partial (documentary) | **yes - S07** |
| per-ACT evidence directories | reproducible provenance | partial | **yes - S06** |
| epic board projection | status overview | generated + drift check | no |

## Bounded proposals (max three)

1. **Stop restating the terminal verdict in three places.** The ledger close verdict, the
   ACT report section and the generated board row carry the same fact. Keep the ledger
   verdict and make the ACT report reference it.
2. **One evidence manifest per ACT.** Per-directory manifests plus an ACT manifest plus a
   preserved-archive digest triple-encode the same bytes.
3. **Prefer one executable witness to a second review cycle.** HRE-01's own arithmetic was
   reproducible; its 41%/13% figures were not - a single recomputation check would have
   caught that at authoring time.

No successor governance framework is proposed.
