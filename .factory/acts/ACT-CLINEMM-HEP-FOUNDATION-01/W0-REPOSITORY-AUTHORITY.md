# W0 — Repository authority and continuity

**ACT:** `ACT-CLINEMM-HEP-FOUNDATION-01`
**Epic:** Harness Extension Policies (HEP)
**Status:** COMPLETE (W0 acceptance satisfied)
**Method:** read-only discovery only. No tracked file was modified, staged, reset, cleaned or rebased during W0.

## 1. Repository identity

```text
ENTRY_HEAD           = 74d8597e203f406c6088e23c85ad62a29924baee
ENTRY_TREE           = ce572af61a5d39025f375d7f86a8387e607d2079
BRANCH               = main
UPSTREAM             = origin/main, origin/HEAD (both at ENTRY_HEAD)
HEAD_COMMIT_DATE     = 2026-12-03 16:29:53 +0300
HEAD_COMMIT_SUBJECT  = ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01: W3 exact-head dogfood on the real MiniMax M3.1 Flash route
WORKTREE             = /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-third
```

Discovery commands (executed, non-mutating):

```bash
git rev-parse HEAD
git rev-parse HEAD^{tree}
git branch --show-current
git status --porcelain=v1
git stash list
git worktree list
```

## 2. Worktree conservation

```text
TRACKED_DIRT         = 0   (git status --porcelain=v1 -> empty)
STAGED_DIRT          = 0
UNTRACKED_DIRT       = 0
STASHES              = 0   (git stash list -> empty)
WORKTREES            = 1   (only this checkout; no detached dogfood worktree present)
```

**Unexpected tracked dirt: NOT PRESENT -> no HALT condition.** The working tree was
byte-clean at entry, so every difference observed later in this ACT is
attributable to this ACT's own writes.

Conservation rules honoured for the whole ACT:

- no `git clean`, no `git reset`, no `git rebase`, no stash pop/drop;
- no checkout of the detached dogfood worktree referenced by the historical
  `EPIC-CLINEMM-DISTRIBUTION-CI/DOGFOOD-SINGLE-WORKTREE-CLEANUP01` item;
- unrelated tracked files are left untouched.

## 3. Host identity (recorded for W5 benchmarking reproducibility)

```text
OS                   = macOS 14.7.4 (23H420)
CPU                  = Apple M3 Max
RAM                  = 68719476736 bytes (64 GiB)
NODE                 = v26.0.0 (/opt/homebrew/bin/node)
BUN                  = 1.4.4 ($HOME/.bun/bin/bun)
GO                   = go1.26.6 darwin/arm64
LEAMAS               = /usr/local/bin/leamas
```

## 4. Canonical Factory paths (pre-existing, authoritative)

| Role | Path | Note |
|---|---|---|
| Canonical ACT documents | `.factory/acts/` | ACTs live here; `factory/acts/` is forbidden by `leamas ledger validate` |
| Canonical execution evidence | `.factory/evidence/ACT-<ID>/` | 435 pre-existing evidence directories |
| Canonical ledger | `.leamas/ledger/` | `items/`, `epics/`, `evidence/`, `knowledge/`, `decisions/`, `acts/`, `meta.json`, `CANONICAL-MANIFEST.sha256` |
| Generated board (read-only projection) | `.factory/generated/ledger-board.md` | 327 lines; never hand-edited |
| Ledger CLI | `leamas ledger ...` | `prime|list|show|next|checkpoint|evidence add|decision add|knowledge add|close|validate` |

Ledger state relevant to this ACT:

```text
EPIC-CLINEMM-HARNESS-EXTENSION-POLICIES  = ABSENT (no HEP epic record exists yet)
grep -i 'HEP|Harness Extension' .factory/generated/ledger-board.md = 0 hits
```

So HEP is a **new epic** and this ACT is its first ledger item. The task tool
already holds the active objective for the whole ACT as item `root`; this ACT
decomposed it into W0..W8 through the task ledger rather than by introducing a
parallel bookkeeping structure (the ACT forbids parallel bookkeeping).

## 5. Predecessor evidence read (not re-litigated)

| Area | Document(s) actually read | Conclusion carried forward (NOT re-derived) |
|---|---|---|
| PCK compaction / evidence authority | `.factory/acts/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-CORRECTION02.md` | CLOSED / VERIFIED_EVIDENCE_SAFETY_COMPLETE. Tool **input** arguments are a structural secret channel; no regex can make them safe. Evidence authority forbids raw tool output and raw command arguments in carry-forward material. |
| PCK physical request cardinality | `.factory/acts/ACT-CLINEMM-PCK-PHYSICAL-REQUEST-CARDINALITY-REPAIR-01.md` | PCK has a NO-RETRY-LOOP contract enforced at the PCK-attempt level; physical retries live below it. Any policy hook must not add provider-request cardinality. |
| TEL-02 Flight Recorder consolidation | `.factory/acts/ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01.md` | IN PROGRESS. Flight Recorder is the existing durable incident-capture facility; it is the preferred receipt sink if it can be used safely, otherwise an ACT-local witness receipt is required (ACT W6 explicitly allows this). |
| TWL quantum enforcement reconnaissance | `.factory/acts/ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01/REPORT.md` and `.factory/acts/ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01.md` | Quantum expiry is a **productive scheduling boundary**, not abandonment. `initialQuantumLimit = 8`; `quantumAdvanced` accounting is exact; a round is never charged twice. Execution-continuity verdict `EXECUTION_CONTINUITY_CONSORTED`, production delta NONE. |
| Provider reasoning-control investigations | `.factory/acts/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01.md` (+ `-AMENDMENT-A.md`) | Verdict `NATIVE_EFFORT_ALREADY_CORRECT_LOW_EFFECTIVE`; production delta NONE. The reasoning-control chain is an already-owned multi-hop typed pipeline P0..P6. |
| Elm transition / invariant infrastructure | `apps/vscode/src/sdk/task-header-elm-authority.ts`, `completion-authority-elm-shadow-runtime.ts`, `deferred-completion-barrier-elm.ts`, `task-work-ledger/elm-bridge.ts`, `completion-authority-elm-replay.invariants.ts` + 20+ `apps/vscode/src/sdk/__tests__/*elm*` suites | ClineMM already owns a typed transition/invariant runtime for the Elm vocabulary, with shadow/replay modes and dedicated invariant suites. This is the existing precedent for "candidate decision observed, incumbent decision authoritative". |

Additional ACT records discovered and available for reuse (not re-opened):
`ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01`, `ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01(-CORRECTION-01)`,
`ACT-CLINEMM-PCK-CLOSED-PUBLICATION-IMPLEMENT-01(-CORRECTION01/02)`,
`ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01` (TEL-01),
`ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-*` family.

## 6. Existing test and packaging infrastructure (reuse targets)

| Concern | Existing facility | Notes for this ACT |
|---|---|---|
| Root task runner | `package.json` (bun workspaces: `sdk/packages/*`, `apps/*`) | `bun install`, `bun run <script>` only; **no npm/npx** |
| SDK unit tests | `sdk/packages/core` -> `bun run test:unit` (vitest, `vitest.config.ts`) | `@cline/core` resolves other `@cline/*` packages through compiled `dist/`; `bun run build:sdk` is required after any SDK source/dependency change |
| VS Code extension tests | `apps/vscode` -> `test:unit` (bun:test suites), `test:integration` (`@vscode/test-electron`), `test:e2e` (Playwright) | a file imports `bun:test` XOR `mocha` |
| Typecheck | `bun run types` (per-workspace `typecheck`), `apps/vscode` `check-types` | |
| Lint/format | `bunx --bun @biomejs/biome` (`bun run lint`, `bun run format`, `bun run fix`) | |
| Build / packaging | `apps/vscode` `bun esbuild.mjs`, `bun run package`; root `bun run build:sdk` | `dist/` must exist at repo root before `vsce package --out` |
| Repository hygiene gate | `bun run verify:repository-hygiene` | |
| Contract verification scripts | `scripts/verify-*.ts` (lifecycle-transition, completion-presentation, turn-phase, ...) | precedent for standalone executable contract verifiers |
| Ledger / Factory tooling | `leamas` CLI, `factory/scripts/fwl02/*`, `factory/scripts/check-repository-hygiene.ts` | no new parallel bookkeeping |

## 7. W0 acceptance

- Repository identity established (ENTRY_HEAD / ENTRY_TREE / branch / worktree recorded in section 1). OK
- Existing work conserved: working tree clean at entry, 0 stashes, 1 worktree, nothing reset/cleaned/rebased/stashed. OK
- Relevant architectural evidence located (section 5) and read, not re-litigated. OK
- Canonical Factory paths and the ledger CLI contract recorded (section 4). OK

**W0 HALT conditions:** none triggered.
