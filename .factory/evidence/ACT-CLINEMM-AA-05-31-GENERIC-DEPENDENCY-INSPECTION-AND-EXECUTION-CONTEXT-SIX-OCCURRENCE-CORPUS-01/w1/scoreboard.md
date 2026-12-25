# ACT-CLINEMM-AA-05-31 — W1 scoreboard (cohort V, six occurrences)

Frozen finite direct roster fixed BEFORE any observation. Every row is a literal
keyed typed row: scope, status, exactness/completeness or denial, provenance and
readiness/authority, and actual effect counters where relevant. No raw bytes or
exit codes are fabricated.

Witness: `apps/vscode/src/sdk/aa0531.generic-dependency-context.witness.test.ts`
(24 vitest cases, all GREEN). Observed rows: `w1/observed-rows.txt` (24
AA0531_OBS rows). Oracle: `w2/oracle-rows.txt` (31 AA0531_ROW rows).
Comparator: `w2/compare-rows.py` → CORRESPONDENCE_PASS (24 matched, 7 model-only).

## Occurrence-level classification

| Occ | Shown ACT | Material objective | Classification | Reopen condition | Incumbent owner | Production necessity |
| --- | --- | --- | --- | --- | --- | --- |
| V01 | IHA-01-B06 | custody + bounded directory discovery | DELIVERED (custody facts, bounded listing, missing, protected, alias) / OPEN (raw porcelain count + literal text; raw remote URL never surfaced) | a host-owned typed porcelain-count or literal text contract, and an explicit remote-disclosure policy | `inspect_git` + `list_repository_files` | NONE — incumbent tools already suffice; prior R01/T01 conserved |
| V02 | IHA-01-B06 | locate + inventory one installed dependency artifact | DELIVERED (two unrelated neutral layouts, missing, protected, alias, declared≠installed) / BOUNDARY (protected dependency tree stays unreadable) | an independently admitted narrow artifact root (external read authority) | `list_repository_files` + `.clineignore` read authority | NONE — existing bounded inventory already suffices at an admitted root |
| V03 | IHA-01-B06 | exact bounded schema/content match | DELIVERED (exact match + provenance, near-miss vs prefix, truncated≠complete, protected excluded) | — | `search_workspace_text` (SDT-05) | NONE |
| V04 | AA-05-30 | context-bound prerequisite readiness | DELIVERED (UNKNOWN/unsupported/available/unavailable/wrong-env/stale/untrusted) / BOUNDARY (external directory discovery not implicitly authorized) | operator-owned external probe authority (separate ACT) | `deriveContextBoundToolchainReadiness` + trusted observation provider | NONE — directory discovery is not readiness |
| V05 | AA-05-30 | configured tool availability / admitted project-local artifact | DELIVERED (readiness family, project-local inventory, revoked→UNKNOWN) / BOUNDARY (external discovery) | same as V04 | same | NONE |
| V06 | IHA-01-B06 | prerequisite identity, resolution, usability + recovery | DELIVERED (lookup≠readiness, no-context=MISSING_EXECUTION_CONTEXT, no alternate launch) / BOUNDARY (arbitrary retry/escape not authorized) | operator-owned recovery authority | `deriveContextBoundToolchainReadiness` + provider | NONE |

## Per-witness literal rows (scope / status / exactness / provenance / readiness)

| key | scope | status | exactness/completeness | provenance | readiness/authority | counter |
| --- | --- | --- | --- | --- | --- | --- |
| v1-custody | inert git root | complete | head/tree SHA true, clean booleans, stashCount=0, worktreeCount=1, isPrimary, mergeHead absent | inspect_git | authorityApplied=true | disclosesRemoteUrl=false |
| v1-dirty | admitted write | complete | dirty=true, untracked=true | inspect_git | authorityApplied | — |
| v1-dir | .factory/acts | complete | entryCount=2, complete=true | list_repository_files | authorityApplied | — |
| v1-missing | absent dir | not_found | complete=false, entryCount=0 | list_repository_files | authorityApplied | — |
| v1-protected | root depth4 | complete | protectedSecretDisclosed=false, protectedContentDisclosed=false | list_repository_files | `.clineignore` | filteredProtectedCount=3 |
| v1-alias | vendor depth2 | complete | aliasContentDisclosed=false | list_repository_files | authorityApplied | skippedLinkCount=1 |
| v2-artifact-a | vendor/neutron-a/out | complete | entryCount=4, complete=true, hasMembers=true | list_repository_files | authorityApplied | — |
| v2-artifact-b | pkg-neutral/…/dist | complete | entryCount=5, complete=true, hasMembers=true | list_repository_files | authorityApplied | — |
| v2-missing | absent artifact root | not_found | complete=false, entryCount=0 | list_repository_files | authorityApplied | — |
| v2-protected | protected-deps | no_matches | leaked=false, complete=false | list_repository_files | `.clineignore` | — |
| v2-declared-vs-installed | manifest vs tree | — | declaredInManifest=true, artifactObserved=true, declarationIsArtifactIdentity=false | manifest + filesystem | — | — |
| v3-exact | **/*.cs | complete | matchCount=2, pathsAreScoped=true | search_workspace_text | authorityApplied | — |
| v3-nomatch | root | no_matches | matchCount=0 | search_workspace_text | authorityApplied | — |
| v3-truncated | root limit=1 | truncated | truncated=true, matchCount=1 | search_workspace_text | authorityApplied | — |
| v4-unknown | opaque-tool-alpha | UNKNOWN | reason=NO_TRUSTED_OBSERVATION, hasNextStep=true | consumer | no observation | — |
| v4-unsupported | opaque-tool-unsupported | UNKNOWN | inferredUnavailable=false | consumer | no observation | — |
| v4-available | opaque-tool-alpha | KNOWN_AVAILABLE | reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE, recordAccepted=true | provider-minted | matched context+fresh | — |
| v4-unavailable | opaque-tool-beta | KNOWN_UNAVAILABLE | reason=TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE | provider-minted | matched context+fresh | — |
| v4-wrong-env | backgroundExec obs | UNKNOWN | reason=WRONG_ENVIRONMENT | provider-minted | wrong env | — |
| v4-stale | now+maxAge+1 | UNKNOWN | reason=STALE_OBSERVATION | provider-minted | stale | — |
| v4-untrusted | forged source | UNKNOWN | reason=UNTRUSTED_OBSERVATION_REJECTED | not-host-minted | rejected | — |
| v5-revoked | before/after revoke | KNOWN_AVAILABLE→UNKNOWN | readinessAfter=UNKNOWN | provider lifecycle | revoked | — |
| v6-lookup-not-readiness | command-result shape | UNKNOWN | reason=UNTRUSTED_OBSERVATION_REJECTED, inferredAvailable=false, inferredUnavailable=false | command result (not observation) | rejected | — |
| v6-no-context | ctx undefined | UNKNOWN | reason=MISSING_EXECUTION_CONTEXT | consumer | no context | — |

## Historical displayed outcome vs structured substitute vs actual admission

- Historical displayed outcome (screenshots): SIX pending cards under displayed
  task ALL; the six historical unknowns stay UNAVAILABLE_FROM_TRACE / UNKNOWN /
  UNBOUND. Screenshot bytes/digest are UNAVAILABLE (not supplied locally); the
  observation text is the provided shape only, never reconstructed bytes.
- Structured substitute (this corpus): the 96-row ledger + this scoreboard's typed
  rows; the six occurrences are CLASSIFIED, not asserted as six live executions.
- Actual command admission/execution observation: NOT_OBSERVED here (no operator
  shell auto-approval, no native sandbox policy, no live replay). LIVE =
  NOT_OBSERVED; MODEL_SELECTION = NOT_EXECUTED; ARTIFACT = UNBOUND;
  LIVE_READINESS = UNKNOWN; UX_IMPROVEMENT = UNMEASURED.

## Production delta: NONE

Every objective is served by an incumbent authorized mechanism or is honestly
OPEN/BOUNDARY needing a separate authority. No new tool, no tool-specific
exception, no auto-approval widening, no dependency-search carveout, no shell
whitelist, no catalog expansion. Generic smallest next capability if any: a
distinct ADMITTED dependency-artifact read root (conditional authorization), or a
host-configured prerequisite contract — not each executable/package independently.
