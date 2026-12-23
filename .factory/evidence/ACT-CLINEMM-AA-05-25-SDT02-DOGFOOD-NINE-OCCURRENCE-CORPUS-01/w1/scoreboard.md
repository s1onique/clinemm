# AA-05-25 W1 — nine-key scoreboard (R01–R09)

Corpus denominator: **78** (frozen 69 + appended cohort R = 9).
Source: `w0/workload-ledger.json` (successor); predecessor AA-05-23 ledger
sha256 `19b6ede6…` carried byte-for-byte (69 rows unchanged).

Legend — **DELIVERED**: an existing registered production seam materially
demonstrated the sub-objective through the real composition (witness 27/27).
**BOUNDARY**: demonstrated that the incumbent refuses / does not grant the
requested surface. **OPEN**: a required sub-objective is NOT satisfied by any
existing surface and is reported, never simulated.

All historical fields (request bytes, governing decision, owner, grant epoch,
publication identity, terminal identity, artifact digest, measured wait) are
`UNAVAILABLE_FROM_TRACE` / `UNKNOWN` / `UNBOUND`: no operator trace is attached
to this ACT and nothing was reconstructed from a screenshot.

| key | label | sub-objective | capability | status |
| --- | --- | --- | --- | --- |
| R01 | 00:09 | worktree count / primary / four operation markers / HEAD-tree identity | `inspect_git` | **DELIVERED** (status=complete, worktreeCount=1, isPrimaryWorktree=true, stashCount=0, markers all absent) |
| R01 | 00:09 | the LAST FIVE COMMITS | none | **OPEN** — not expressible: the result carries 15 fixed keys with no history field; `count`/`history`/`gitArgs`/`path` inputs are `refused`/`request_invalid`; no generic Git tool is registered. Owning track: the structured Git capability, NOT shell admission |
| R01 | 00:09 | toolchain lookup + PATH display | execution-context fact, not a read | **BOUNDARY** — not a repository read; no discovery-to-readiness inference |
| R01 | 00:09 | bounded evidence directory inventory | `list_repository_files` | **DELIVERED** |
| R02 | 00:16 | filtered AA-05-24 / SDT-01 / SDT-02 evidence roster | `list_repository_files` (`namePattern`, type=directory) | **DELIVERED** (exact two + two) |
| R02 | 00:16 | bounded matching evidence-doc names | `glob_workspace_files` | **DELIVERED** (2 docs, name-set only, no content) |
| R02 | 00:16 | Bun / Nix profile directory location | external resource | **BOUNDARY** — `refused`/`out_of_scope`, 0 entries |
| R03 | 00:24 | first 80 lines of the AA-05-24 report | `read_files` bounded | **DELIVERED** (exactly 80 of 96 lines) |
| R03 | 00:24 | SDT-02 evidence roster | `list_repository_files` | **DELIVERED** (`disposition.md`, `gates.md`) |
| R03 | 00:24 | PATH assignment | environment change | **BOUNDARY** — not a read; no execution granted |
| R03 | 00:24 | Bun / Dafny version commands | execution | **BOUNDARY** — version-looking text yields readiness `UNKNOWN` |
| R03 | 00:24 | Nix/profile + candidate Node executable inventory | external | **BOUNDARY** — `refused`/`out_of_scope` |
| R04 | 00:33 | Homebrew node metadata | external | **BOUNDARY** — metadata text yields `UNKNOWN` |
| R04 | 00:33 | SDT-02 disposition and gates artifacts | `read_files` | **DELIVERED** |
| R04 | 00:33 | filtered SDK source inventory (editor / mutation / diff / revision) | `list_repository_files` (`nameContains`) | **DELIVERED** (2/2/1/2, unrelated excluded; `*mutation*` gives `unsupported_input`; case-sensitive default with explicit fold; `nameContains`+`namePattern` gives `unsupported_input`) |
| R05 | 00:42 | manifest script-key preview | `read_files` bounded | **DELIVERED** (7 of 9 lines, 3 script keys) |
| R05 | 00:42 | formal-verification + Factory script inventories | `list_repository_files` | **DELIVERED** (2 + 2) |
| R05 | 00:42 | bounded `*.dfy` discovery with dependency exclusion | `glob_workspace_files` + read boundary | **DELIVERED** (5 matches; protected `node_modules` copy excluded and counted; limit 2 yields `truncated`/`limit`) |
| R05/R06 | 00:42 / 00:56 | AA-05-22 / mutant / dependency EXCLUSION by name | no negation grammar | **BOUNDARY** — exclusion needs its own pattern or directory scope; `!` is literal (`no_matches`) |
| R06 | 00:56 | formal-verification inventory | `list_repository_files` | **DELIVERED** (`README.md`, `scripts`, `verification`; 5 entries) |
| R06 | 00:56 | EXACT EXHAUSTIVE content search for the two identifiers | incumbent `search_codebase` only | **OPEN** — content search is a bounded approximation, never exact/exhaustive; the fixture demonstrates the literal identifiers through a bounded read, and discovery proves entries carry no content |
| R07 | 01:34 | hostbridge + subgroup directory groups | `list_repository_files` (grouped calls) | **DELIVERED** (client/diff/env/workspace; diff=2, workspace=1) |
| R07 | 01:34 | missing group explicit | `list_repository_files` | **DELIVERED** — `not_found` distinct from `no_matches` |
| R08 | 01:53 | identify the RUNNING editor/host | hostbridge `getHostVersion` | **DELIVERED** (runtime-owned: appName/platform, host version, clineType, clineVersion, remoteName only) |
| R08 | 01:53 | installed application / profile directory search | external | **BOUNDARY** — `refused`/`out_of_scope`; an installed directory or wildcard match cannot certify the running editor; the visible no-match error establishes NO absence |
| R09 | 02:10 | running host identity incl. version | hostbridge `getHostVersion` | **DELIVERED** |
| R09 | 02:10 | exact bundle commit / date / artifact digest / other installation | separate operator-authorized evidence | **OPEN** — not established by the existing API; reported `unsupported`, never fabricated |

## Independent comparison

* Oracle rows (compiled model, `dafny run --target:py`): **27**.
* Observed rows (real seams, witness `AA0525_OUT`): **27**.
* Comparator verdict: **CORRESPONDENCE_PASS**, 27/27 matched, 0 problems
  (`w2/correspondence-receipt.json`).
* Sensitivity controls: 9/9 mutation classes rejected
  (`SELFTEST_ALL_REJECTED=True`): missing row, extra row, duplicate row,
  malformed row, mismatched value, false completion, authority loss, false
  readiness, false identity.

## Authority conservation (unchanged by this ACT)

Dogfood profile alone registers the three bounded tools (no opt-in variable);
the stable profile stays OFF; an explicit operator disable wins; registration
confers no authority (out-of-scope, parent escape, revoked authority and the
protected path all refuse). No general shell approval and no arbitrary read
grant was added; no competing glob engine, readiness provider or host-identity
subsystem was introduced.
