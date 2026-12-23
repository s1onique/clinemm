# Deferred adoption backlog (no adoption authority, no implementation plan)

These are **outside the accepted delivered guarantees** of the closed DHP scope.
Nothing here is authorized by this ACT; each item is recorded with the reason it is
deferred and the prerequisite that would be required to reopen it.

| Candidate | Matrix row(s) / source | Why deferred | Prerequisite to reopen |
| --- | --- | --- | --- |
| Delegation-depth policy and enforcement boundary | `agent.subagent.depth` (DSH_STRONGER); DHP-03-06 `DEFER_UNESTABLISHED_RESTRICTION` | no persisted depth field, no owner, no numeric domain, no compatible metadata contract, no enforcement decision boundary | an approved policy defining all four; then a successor ACT may qualify R1–R6 / F1–F6 |
| Provider usage / cache economics | `provider.usage`, `provider.cache` (DIFFERENT_SEMANTICS) — crosswalk HAA-04 / HEP | overlaps existing HAA-04 context-economics attribution and the HEP shadow work; must not duplicate it | a scoped crosswalk that reuses HAA-04/HEP evidence; provider estimate calibration is unobserved |
| Named presets / agent preset registry | `dsh.agent.preset.registry` (DSH_FIRST_CANDIDATE, DIFFERENT_SEMANTICS); ClineMM presets/plan-mode seams | mechanism differs in kind (host-action vs model-instruction template); no adopted design | separate adoption authority + a bounded design ACT |
| MCP resources and server instructions | `agent.mcp.resources` (DSH_ONLY) | bounded negative on the ClineMM model-facing surface; not an adopted capability | adoption decision; read-only model-facing surface design |
| Configuration hot reload without restart | `dsh.extensibility.config.hmr` (DSH_FIRST_CANDIDATE, DIFFERENT_SEMANTICS) | the two mechanisms differ in kind, not only in defaults | adoption decision; reload-scope contract |
| Plugin composition / marketplace | `agent.plugin` (DIFFERENT_SEMANTICS), `dsh.plugin.market` (DSH-led, **UNQUALIFIED**), `dsh.computer.use` (DSH_ONLY) | DSH plugin-market slot is not source-reachable in shipped compositions; ClineMM plugin authority model differs | adoption decision; a reachable, source-backed slot |
| Other frozen-matrix candidates | remaining 109 rows, incl. 8 reviewed UNQUALIFIED (`tool.browser`, `obs.trace`, `ux.dictation`, `ux.review`, `cm.semantic.navigation`, `dsh.im.connector`, `dsh.remote.exec.host`, `dsh.plugin.market`) | one side is not source-reachable or the relation is not established; a bounded negative search is not universal absence | evidence-driven adoption; no parity-for-parity's-sake work |
| EPIC-MCPA | — | deferred unless separately authorized | explicit operator authorization |

Note: a closed epic does not mean every one of the 109 comparison rows is
equivalent, adopted, available or live-tested. A D2 candidate (`DHP-03-06`) coexists
with bounded D1 epic closure only because it is explicitly outside the accepted
delivered guarantees. No evidence promotion by aggregation.
