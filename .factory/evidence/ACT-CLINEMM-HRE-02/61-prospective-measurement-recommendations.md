# 61 - Minimal prospective measurement recommendations

Three measurements, all reusing existing contracts. No new service, no new telemetry pipeline.

1. **ACT opening and closure timestamps on the canonical ledger record.** The ledger already
   owns the verdict; it only lacks `opened_at`/`closed_at`. One schema addition, written by
   `leamas ledger close`, unlocks ACT latency and qualification throughput forever.
2. **A distinct qualified-outcome identity per closure** (already conceptually present as the
   ACT id). Record it in the same transition so `V_QUALIFIED` becomes time-placeable instead of
   `NOT_PLACEABLE`.
3. **Source-vs-live qualification as a two-valued field on the verdict**, not a prose sentence.
   HRE-02 had to read prose to separate the two; a field would have made it a query.

HRE-02's own runtime accounting (96 charged rounds, 2 obligations, 11 quantum renewals) is a
**runtime accounting observation**, not a measure of useful work, model compliance or
productivity. It is cited here only to show that obligation identities already exist and could
carry prospective attribution without any runtime change.
