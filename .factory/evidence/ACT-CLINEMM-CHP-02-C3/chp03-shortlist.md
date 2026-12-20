# ACT-CLINEMM-CHP-02-C3 — selective CHP-03 experiment shortlist

Only for claims where executable discrimination would be valuable. These are LEADS, not authorized experiments;
C3 does not authorize live comparative experiments.

| # | Capability | Discriminating question | Why executable evidence matters |
| --- | --- | --- | --- |
| 1 | agent.subagent.depth | Does a spawn at the configured generation get refused, and does the refusal name the setting? | The ADOPT candidate rests on a refusal boundary; a field being present is not enforcement. |
| 2 | session.background.result | Does a duplicate terminal notification produce exactly one result, and does a settled-but-undelivered result stay owed across restart? | Exactly-once cannot be inferred from a dedupe field. |
| 3 | workspace.snapshot | Does a restore refuse when the branch has moved ahead, and does it leave unrelated commits untouched? | Destructive rollback safety is the load-bearing property. |
| 4 | session.admission | Are queue/steer ordering and the illegal-promotion conflict enforced as declared? | Admission ordering is only observable by execution. |
| 5 | session.recovery | After a mid-turn restart, is the interrupted turn identifiable as never-completed, and is an uncertain external effect not reported as success? | Durable intent is not durable completion. |
| 6 | cm.background.elm | Does an undecodable/offline kernel leave the notification decision unarmed (fail-closed)? | Fail-closed claims need an executable witness. |

Deliberately NOT shortlisted: throughput/concurrency-benchmark claims, cost/token economics (reserved for a later cohort),
and any hosted-service behaviour (not qualifiable from source).
