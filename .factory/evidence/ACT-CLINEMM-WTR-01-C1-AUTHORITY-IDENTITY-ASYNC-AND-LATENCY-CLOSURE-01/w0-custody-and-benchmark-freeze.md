# ACT-CLINEMM-WTR-01-C1 — W0 custody and frozen benchmark protocol

Frozen BEFORE any W3 measurement. Any later protocol change is an explicit
amendment section appended at the end (never a silent edit of the frozen body).

## W0.1 Custody (observed at admission)

| Fact | Value |
| --- | --- |
| Repository | `clinemm-review` (`/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`) |
| ENTRY_HEAD | `b98b06a2ce0ffe2a3f99d3aebde579028739fa73` |
| ENTRY_TREE | `b74425712f32e90173ff32f6908addef3d63cb1b` |
| Branch | `main` (tracked status clean, `## main...origin/main`) |
| Worktrees | 1 (`clinemm-review b98b06a2c [main]`) |
| Stashes | 0 |
| Historical WTR-01 entry | `044a9b63896f5b979db887240dfb80b738ed0dfc` |
| Historical WTR-01 delivered subject | `36ee8e7b53b353246c93cf7e720432c176867674` |
| WTR-01 delivered subject ancestry | NOT an ancestor of ENTRY_HEAD (integrated under a different commit identity) |
| WTR-01 introduction in this history | `b98b06a2c` = ENTRY_HEAD — `ACT-CLINEMM-WTR-01: deterministic workspace-scoped toolchain resolution` (observed via `git log -- apps/vscode/src/sdk/workspace-toolchain-resolution.ts`) |

WTR-01 source is PRESENT in the working tree and is the subject of this ACT:

- `apps/vscode/src/sdk/workspace-toolchain-resolution.ts`
- `apps/vscode/src/sdk/command-job-manager.ts` — `applyWorkspaceToolchainToSpawnEnv`
  and the receiving call immediately before `spawnFactory`
- `apps/vscode/src/sdk/wtr01.workspace-toolchain-resolution.families.test.ts`
- `apps/vscode/src/sdk/wtr01.workspace-toolchain-resolution.witness.test.ts`
- `.factory/evidence/ACT-CLINEMM-WTR-01-DETERMINISTIC-WORKSPACE-TOOLCHAIN-RESOLUTION-01/measure.ts`

No revert, no reset, no rebase, no pull. Historical WTR-01 receipts (33/33,
TDI-01 conservation, real host receipts) remain historical evidence only and are
not re-attested on any other HEAD.

Repository toolchain declarations (authoritative pins, no installation):

- `package.json` → `engines.bun = "1.4.4"`, `engines.node = ">=22"`,
  `packageManager = "bun@1.4.4"`
- `.nvmrc` → `22`
- `.tool-versions` → `bun 1.4.4`, `node 22`

## W0.2 Frozen benchmark subjects

| Subject | Definition | Purpose |
| --- | --- | --- |
| **A** | Historical pre-WTR source | Preserve the original lookup failure as a CONTROL only: compare success / cardinality / outcome, never a faster failed exit against a successful launch. Not re-run as a RED ritual to duplicate existing evidence. |
| **B** | Exact C1 entry = `b98b06a2ce0ffe2a3f99d3aebde579028739fa73` (the WTR-01 source as integrated) | Baseline. Exercised ONLY in an isolated disposable fixture/context with authorized inert probes. The defective selection is NEVER activated in the operator's active/dogfood environment. |
| **C** | Exact corrected qualifying source (final committed C1 subject) | Corrected subject. |

Isolation rule: B and C measurements run against temporary detached worktrees
(or equivalent isolated source fixtures) with existing dependencies. No
dependency installation or upgrade, no operator checkout/stash identity change.

## W0.3 Frozen metrics (per ACT §4)

Measured at the **real command manager / actual receiving launch**, never
interactive-shell or resolver-only timing.

| Metric | B | C |
| --- | --- | --- |
| Cold resolution wall time + complete cold first useful result | required | required |
| Warm actual managed launch/result elapsed time | required | required |
| Resolver/probe cardinality per context and repeated job | required | required |
| Host event-loop progress/delay under the same bounded delayed probe | required | required |
| Command attempts, outcomes, retry/failure/timeout counts | required | required |
| Actual representative verification elapsed time | measure or explicitly unavailable + reason | measure or explicitly unavailable + reason |

## W0.4 Frozen sampling protocol

- Timer: monotonic (`performance.now()`).
- Cold: **at least 5** independent cold contexts per relevant subject.
- Warm: **at least 20** warm launches per relevant subject.
- Statistic: median, range (min/max), and **empirical nearest-rank p95** over
  warm samples. Raw samples retained verbatim (JSON/CSV).
- Summary carries: subject identity (HEAD/TREE), effective context, timing
  boundaries, and an explicit label for any unavailable observation.
- A controlled delay fixture demonstrates asynchronous responsiveness only. It
  is NOT a tool speed benchmark. Installed-tool runs are reported separately
  from synthetic fixture timing.
- Resolver-only / compose microbenchmarks (`measure.ts`) are a subordinate
  microbenchmark only and are reported separately from real launch overhead.
  They cannot alone satisfy this ACT.
- No percentage is reported where the baseline is zero, unavailable, failed or
  mismatched.

## W0.5 Frozen acceptance predicates

- Stable warm launches add **zero** discovery/version probes.
- Cold path remains responsive and single-flight.
- No material warm-path regression attributable to C1 (interpreted against
  sample variability).
- Cold wall time and amortized cost reported separately.
- No fictitious improvement percentage; no claim of total agent/ACT speedup.

## W0.6 Required custody preservation for W5

Protected stashes (0 at entry) and frozen historical evidence under
`.factory/evidence/` stay untouched. No push, VSIX, installation or GUI launch.
Local commits only.
