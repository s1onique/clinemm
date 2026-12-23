# W1 — NINE-KEY SCOREBOARD (AA-05-24, context-bound toolchain readiness)

Denominator: **69** (frozen AA-05-23 corpus; no new occurrence, no expansion).
Nine existing keys. All values below were produced in THIS ACT.

Context identity is the non-sensitive host context the diagnostic binds evidence
to: `environment` (host execution mode/profile), `packageIdentity` (workspace
or dot-joined workspace-relative label; `external` outside the root) and
`configurationRevision` (`profile:<CLINEMM_RUNTIME_PROFILE>` else
`profile:default`). No path, environment dump or credential is disclosed.

Historical decision / approval / grant-epoch / publication / terminal identities
for these nine occurrences are **UNAVAILABLE_FROM_TRACE** in the frozen corpus
and stay **UNKNOWN** here (readiness never rewrites history; model lemma
R1_ReadinessNeverRewritesHistory).

| key | historical outcome (frozen) | current context identity (non-sensitive) | current readiness status / evidence | diagnostic result | execution authorization / result (SEPARATE) | remaining prerequisite |
| --- | --- | --- | --- | --- | --- | --- |
| N03 | focused test request; reported exit 127, bunx missing | environment=vscodeTerminal:default, package=workspace, config=profile:dogfood | `UNKNOWN` / reason `NO_TRUSTED_OBSERVATION` (no trusted host observation); with a fresh matching bunx observation -> `KNOWN_AVAILABLE` (probe p05-n03-n05-distinct) | `[toolchain-readiness]` per-tool lines for bun, bunx, node, npx; incumbent `[toolchain-diagnostic] outcome=EXITED reported=REPORTED_COMMAND_NOT_FOUND` preserved | authorization UNCHANGED (admission not touched); exit 127 preserved | operator must configure the toolchain / have the host record a trusted observation for this context |
| N04 | listing of the Bun binary directory | same bound context | `UNKNOWN`; a directory listing is `UNTRUSTED_OBSERVATION_REJECTED` (probe p03-filesystem-presence) | per-tool status replaces the raw inventory question; one next step, no repeat-discovery instruction | read consent unchanged | as above |
| N05 | retried core tests with a PATH assignment | same bound context | `UNKNOWN` without evidence; `KNOWN_AVAILABLE` only from a fresh matching trusted observation (probe p05-n03-n05-distinct) | N05 classified independently of N03 (distinct attempts) | authorization unchanged; PATH assignment grants nothing | as above |
| N06 | VSCode witness test attempt | environment=vscodeTerminal:<profileId>, package=<workspace-relative label> | `UNKNOWN` unless a trusted observation matches this exact package/workdir; wrong package -> `WRONG_PACKAGE` (probe p02-wrong-package) | readiness reported for the relevant package, execution requirement preserved | test execution authorization unchanged | as above; a ready tool never implies a test target exists |
| P03 | inventory of candidate Bun/Node executable locations | same bound context | `UNKNOWN`; a PATH string / found executable is `UNTRUSTED_OBSERVATION_REJECTED` (probes p03-filesystem-presence, R4 path string) | per-tool readiness replaces the filesystem inventory | read scope unchanged | as above |
| P04 | Nix-profile directory inventory | same bound context | `UNKNOWN` (separate occurrence, shared readiness family) | same diagnostic family; no directory scan performed | read scope unchanged (no extension into HOME/Nix) | as above |
| Q03 | focused SDT-01 witness test; no files found in AA-05-23 | environment/package as above, package=bunx ready scenario | `KNOWN_AVAILABLE` for bunx from a fresh trusted observation, yet the workload result is `no_test_files_not_success` (probe p05-q03-no-tests) | readiness and test-target availability and test completion are three distinct facts; exit 0 with "No test files found" is NOT a success diagnostic | execution authorization unchanged | a test target must exist (SDT-01 witness now present at ENTRY_HEAD) and an ordinarily authorized run must be performed by the operator |
| Q04 | tool lookup plus PATH display | same bound context | `UNKNOWN`; reported command-not-found with outcome EXITED does not establish readiness (probe p03-exit127) | actionable per-tool status + one reason + one next step instead of a PATH dump | no authority from the diagnostic | operator-owned: configure toolchain / trusted observation |
| Q05 | Bun and Nix home-profile directory inventory | same bound context | `UNKNOWN` (distinct occurrence); listing-without-evidence stays `UNKNOWN` | same readiness objective; repository read scope NOT expanded | read scope unchanged | as above |

## Conservation controls observed (R5/R6)

- Absent readiness hook => NO readiness lines and the SAME exit code 127 as with
the hook (probe p04-authority-independent): the diagnostic neither grants nor
withholds execution.
- No entry exposes a permission-bearing field; `DiagnosticGrants(v) == {}`.
- Path-shaped context labels are REDACTED (`p04-no-disclosure`): no `/Users/`,
`/Volumes/`, `.ssh` or personal directory is rendered.
- Q03: a READY bunx is not an invocation and not a test success.
