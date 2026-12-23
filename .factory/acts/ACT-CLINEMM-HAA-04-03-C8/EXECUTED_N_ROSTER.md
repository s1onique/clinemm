# ACT-CLINEMM-HAA-04-03-C8 — EXECUTED N01..N07 DISCRIMINATOR ROSTER

Witness: `apps/vscode/src/sdk/__tests__/haa0403c8-necessity-and-subsumption.witness.test.ts`
Evidence class: **SYNTHETIC_REAL** (actual producer ingress + actual archive ZIP readback; no
mock, no network, no credential, no paid inference).
Execution: `c8-witness-n01-n07.log` — **7 passed / 7** (exit 0).

| Row | Discriminator | Observed result (actual) |
|---|---|---|
| N01 | One actual eligible submission, genuinely no prior history | `predecessor="none"`, `classification="first-observation"`, `finalRepresentationRelation="unknown"`; E2 `stageExact=true`, `stageNet=2` (10→8); archive `dispatch.status="joined"`, 1 attempt `usageStatus="known"` 120/30; `classifications={"first-observation":1}` |
| N02 | Two same-scope submissions, EQUAL whole fingerprints | `finalRepresentationRelation="equal"`, `surface="equal"`, `scope="unknown"`, `classification="unknown"`; `classifications={"first-observation":1,"unknown":1}`; both joined (2 attempts). Equality ≠ retry, ≠ cache reuse |
| N03 | Differing whole fingerprint (append/replacement analogue) | `finalRepresentationRelation="differs"`, `surface="unknown"`, `classification="unknown"`; archive discloses `differs`/`unknown` — never append/replaced from a whole digest alone |
| N04 | Known model scope change; absent-both dimensions | known change ⇒ `scope="changed"`, `classification="scope-changed"`; fresh-scope absent-both ⇒ `scope="unknown"`, `classification="unknown"` (never compatible) |
| N05 | Non-submitted (stopped) preparation + later actual submission; retries/replay | stopped row `submitted=false`, `classification="unknown"`, archive `dispatch.status="unjoined"`; first actual submission `predecessor="none"`, `classification="first-observation"`; distinct retry + duplicate replay conserve ONE E2 row and BOTH certified attempts (2) |
| N06 | Bounded scope-history eviction (33 scopes > capacity 32); epoch absence | evicted scope ⇒ `predecessor="unknown"`, `classification="unknown"` (no fabricated first-observation); retained record exposes no `contextEpoch`/`observationEpoch` field |
| N07 | Known-zero / unknown / known usage + E2 measurement | E3 class is `first-observation`; E2 `stageExact=true`, `stageNet=2`; archive: 3 attempts — ATT_A known-zero (0/0), ATT_B known (120/30), ATT_C unknown (tokens undefined); `certifiedAttempts=3`, `attemptsWithKnownUsage=2`, `attemptsWithUnknownUsage=1` |

## Economic-consumer discriminator (necessity)

The ACT asks whether a real consumer requires a richer E3 class. Evidence:

- **Report-only count is the only real consumer of `record.classification`**
  (`cache-economics-export.ts:628–631`). No UI / policy / compaction / routing
  consumer reads the E3 class (grep excluding tests/dist).
- **No two distinguishable actual scenarios were found that are currently
  indistinguishable yet require materially different diagnostic interpretation.**
  The scenarios N02/N03/N04/N07 differ in observable facts
  (`finalRepresentationRelation`, `scope`, per-attempt `usageStatus`) that the
  archive already discloses; the residual `unknown` in N02 is a *truthful*
  consequence of six unobservable scope dimensions, not a defect.
- Therefore the existing usage, counts, final-representation equality and
  current scope facts SUFFICE for the bounded economics question.

**NECESSITY_NOT_ESTABLISHED** for a richer E3 positive lineage class.
