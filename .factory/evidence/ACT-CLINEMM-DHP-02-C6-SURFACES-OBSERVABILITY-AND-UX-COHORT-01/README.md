# ACT-CLINEMM-DHP-02-C6 — cohort F (interfaces, workflow and observability) source review

Terminal disposition: **D1 DHP02_C6_COHORT_F_SOURCE_REVIEW_CLOSED**
Parent: `ACT-CLINEMM-DHP-02-C5-EXTENSIBILITY-AND-CONFIGURATION-COHORT-01`, D1.

## Comparison subjects (frozen, not advanceable)

| Side | Commit | Tree |
|---|---|---|
| DSH | `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` | `50ec9a28326696d59225d524c65c8470f795f14d` |
| ClineMM | `f53b976a1c92ebdb8b5c46627863230267dfefa2` | `106c808d43845e331a75b7d0e705dd6e63db909b` |

DSH remains PREVIEW_PINNED (manifest 0.3.0-rc.4); HAR-01 pin identity matches. The ClineMM
comparison subject is the frozen comparison pin, not today's worktree. No pin advance.

## Custody (W0)

- ENTRY_HEAD `a988914df773aac2c2b1a5461ecebf9855b9cf0a` / ENTRY_TREE `e143b9a04dc4055bdaabe134e2c345fe0c132c5f`,
  branch `main`, index clean (no tracked/staged dirt), no active Git mutation, protected stash
  `stash@{0}` (SEP01-baseline-vscode) preserved; four prunable foreign tmp worktrees untouched.
- Protected canonical inputs verified before and after the ACT against actual bytes
  (`raw/canonical-hashes-after.txt`): `semantic.dsh02c5.json` `ab3aa682…`, `c4` `35b508ef…`,
  `c3` `048eb82d…`, `c2` `bad46117…`, `c1` `3c8be741…`, `dsh02` `ad1b3a55…`,
  `capabilities.dsh.json` `cfcd10cb…`, accepted CHP catalogue `capabilities.json` `b09a0ee0…`.
- Predecessor custody verified (`raw/parent-custody-sha256.txt`): C5 13/13, C4 13/13, C3 12/12,
  C2 13/13, DHP-02 10/10, DHP-01 11/11, C1 12/12 — all OK, 0 FAIL.
- Parent population verified from the actual C5 sidecar: 109 unique ids in original order,
  89 STATIC_REVIEWED / 0 REVIEWED_UNRESOLVED / 20 PENDING (cohort F only).

## What the cohort-F review established

The 20 pending cohort-F rows are now STATIC_REVIEWED. Population after C6:
**109 rows, 109 STATIC_REVIEWED, 0 REVIEWED_UNRESOLVED, 0 PENDING**.

Cohort sizes: A=9, B=18, C=22, D=24, E=16, F=20 (sum 109, no duplicate ids).

Full-population relation histogram (computed from the sidecar, `raw/coverage-aggregation.txt`),
sum 109: DIFFERENT_SEMANTICS 59, PARTIAL_OVERLAP 22, UNQUALIFIED 8, CLINEMM_ONLY 7, DSH_ONLY 7,
EQUIVALENT 3, DSH_STRONGER 2, CLINEMM_STRONGER 1.

Cohort-F verdicts (20): PARTIAL_OVERLAP 9, DIFFERENT_SEMANTICS 5, UNQUALIFIED 4, CLINEMM_ONLY 2.

### Cohort-F rows

| ID | Verdict | DSH availability (profile) | ClineMM availability |
|---|---|---|---|
| surface.cli | DIFFERENT_SEMANTICS | REACHABLE_GATED (profile null) | REACHABLE_GATED |
| surface.tui | CLINEMM_ONLY | ABSENT_WITHIN_DECLARED_SCOPE | REACHABLE_GATED |
| surface.desktop | PARTIAL_OVERLAP | REACHABLE_GATED (profile null) | REACHABLE_GATED |
| surface.web | PARTIAL_OVERLAP | REACHABLE_GATED (web-app) | REACHABLE_GATED |
| surface.sdk | PARTIAL_OVERLAP | REACHABLE_GATED (sdk-app) | REACHABLE_GATED |
| surface.api | PARTIAL_OVERLAP | REACHABLE_GATED (web-app) | REACHABLE_GATED |
| surface.acp | PARTIAL_OVERLAP | REACHABLE_GATED (acp-app) | REACHABLE_GATED |
| surface.ide | CLINEMM_ONLY | ABSENT_WITHIN_DECLARED_SCOPE | REACHABLE_GATED |
| obs.logs | DIFFERENT_SEMANTICS | REACHABLE_GATED (headless) | REACHABLE_GATED |
| obs.trace | UNQUALIFIED | DECLARED_ONLY | REACHABLE_GATED |
| cm.capture.incident | DIFFERENT_SEMANTICS | REACHABLE_GATED (profile null) | REACHABLE_GATED |
| ux.themes | PARTIAL_OVERLAP | REACHABLE_GATED (web-app) | REACHABLE_GATED |
| ux.notifications | DIFFERENT_SEMANTICS | REACHABLE_GATED (web-app) | REACHABLE_GATED |
| ux.dictation | UNQUALIFIED | DECLARED_ONLY | REACHABLE_GATED |
| ux.review | UNQUALIFIED | DECLARED_ONLY | REACHABLE_GATED |
| ux.terminal | PARTIAL_OVERLAP | REACHABLE_GATED (web-app) | REACHABLE_GATED |
| ux.inbox | PARTIAL_OVERLAP | REACHABLE_GATED (web-app) | REACHABLE_GATED |
| ux.workspace.picker | PARTIAL_OVERLAP | REACHABLE_GATED (web-app) | REACHABLE_GATED |
| ux.updates | DIFFERENT_SEMANTICS | REACHABLE_GATED (profile null) | REACHABLE_GATED |
| dsh.im.connector | UNQUALIFIED | DECLARED_ONLY | REACHABLE_GATED |

### Key differences found

- **CLI**: DSH's `dsh` is a profile launcher (web, headless, acp, sdk, sdk-preset, sdk-minimal,
  cua-mcp); ClineMM's `cline` is an interactive terminal application (opentui TUI) plus a
  subcommand set. (DIFFERENT_SEMANTICS)
- **TUI**: ClineMM ships an interactive terminal UI; no tui package/profile exists at the DSH pin
  (bounded negative). (CLINEMM_ONLY)
- **Desktop**: DSH = Electron shell + private Node host + publisher; ClineMM = Tauri example app
  with a bun sidecar. (PARTIAL_OVERLAP)
- **Web**: DSH's product web client (apps/web + web-app bundle + Host webserver); ClineMM's
  cline-hub is a local-hub dashboard. (PARTIAL_OVERLAP)
- **SDK / API / ACP**: DSH ships each as profile/bundle compositions over one runtime; ClineMM
  ships an SDK package set, an HTTP/hub server and an ACP module inside the CLI. The typed
  gateway with per-method remote-access policy stays the cohort-E row `dsh.api.typert.gateway`
  (not reopened). (PARTIAL_OVERLAP)
- **IDE**: ClineMM ships a VS Code extension; no editor extension at the DSH pin (bounded
  negative). (CLINEMM_ONLY)
- **Logs**: DSH's base bundle mounts `@deepseek-ai/dsh-otel` with consumer-owned OTLP channels for
  ordinary events and Session logs; ClineMM writes pino logs to a resolved local path.
  (DIFFERENT_SEMANTICS)
- **Tracing/profiling**: DSH telemetry carries no span instrumentation; only the experimental
  inspector bundle exists. ClineMM has an incident profiler action and flight recorder.
  (UNQUALIFIED — DSH slot declared-only)
- **Incident capture**: ClineMM's automatic/manual incident bundle subsystem is much broader than
  DSH's fatal-failure crash-report file. (DIFFERENT_SEMANTICS)
- **Themes / terminal / inbox / workspace picker**: both exist; DSH mounts them through the
  web-app client roster, ClineMM through the CLI TUI and the VS Code host. (PARTIAL_OVERLAP)
- **Notifications**: DSH account-scoped notifications vs ClineMM background-completion notify
  authority. (DIFFERENT_SEMANTICS)
- **Dictation / review-annotations**: DSH slots are experimental-only (declared-only); ClineMM
  has a desktop voice-input view and an inline chat diff row with no annotation model located.
  (UNQUALIFIED)
- **Updates**: DSH's Electron shell owns a signed shell+runtime update unit; ClineMM's CLI
  auto-updates its package and the extension updates through the marketplace.
  (DIFFERENT_SEMANTICS)
- **IM connector**: DSH's official connector bundles install on request and are mounted by no
  shipped profile; ClineMM ships a CLI connectors runtime with six adapters. (UNQUALIFIED —
  declared-only DSH slot; functional inventory only)

### Candidate crosswalk (investigation candidates only, no adoption)

Priorities are provisional; no adoption authorization and no enterprise/marketplace priority
(EPIC-MCPA remains deferred).

- DSH consumer-owned OTLP channel split and Session-log adapters → existing telemetry/
  observability and incident-profiler tracks (ClineMM already has an incident bundle).
- DSH Host webserver + typed gateway composition (cohort E) → existing API/hub transport tracks.
- DSH profile-launcher and bundle-layer composition → existing configuration/preset tracks.
- ClineMM background-notify authority and incident profiler → existing operator-UX and
  observability tracks (already owned by ClineMM).
- IM connector adapters: functional inventory only; no communication automation is authorized.

### Carried scope limitations (preserved from C3/C4/C5)

- The bounded two-sided negatives for `policy.provider`, `provider.warming` and `tool.formatters`
  are not evidence of implemented parity.
- `context.compaction.objective`'s stronger verdict concerns a frozen specification, not
  runtime enforcement or a formal proof.
- The `dsh.context.spill` row is resolved in source, not runtime-qualified.
- The four C5-carried UNQUALIFIED rows (`tool.browser`, `cm.semantic.navigation`,
  `dsh.remote.exec.host`, `dsh.plugin.market`) are preserved unchanged; they are completed static
  scope reviews, not qualified semantic relations or proof of absence.
- The C4 aggregate subtotal correction (11 DIFFERENT_SEMANTICS, not 13) is carried via C5; no
  protected parent bytes were modified.
- Cohort-F bounded negatives (surface.tui, surface.ide) and declared-only rows are scoped to the
  pinned tree and shipped profile templates; UNKNOWN is not absence and no runtime coverage is
  claimed.

## Evidence files

| File | Content |
|---|---|
| `subjects.json` | pins, parent, successor, cohort ids, population |
| `qualification.json` | executed receipts, cohort-F verdicts, coverage aggregation |
| `raw/source-chain-map.md` | shared source-chain map (cohort F, product-contract scope) |
| `raw/canonical-hashes-after.txt` | protected canonical hashes re-verified after the ACT |
| `raw/parent-custody-sha256.txt` | C5/C4/C3/C2/DHP-02/DHP-01/C1 evidence manifest verification |
| `raw/non-f-conservation.txt` | parent-order and 89-row carried conservation receipt |
| `raw/coverage-aggregation.txt` | full-population coverage/relation aggregation from the C6 sidecar |
| `raw/dsh02c6-validator-receipt.json` | validator receipt (ok=true, 0 failures) |
| `raw/render-hashes-run1.txt` / `run2.txt` | deterministic render receipts (identical) |
| `raw/render-run1.json` / `render-run2.json` | renderer JSON output (109 rows) |
| `raw/harness-parity-tests.log` | 115 pass / 0 fail across 8 files |
| `raw/gate-repository-hygiene.log` | hygiene gate PASS |
| `raw/gate-extension-typecheck.log` | `tsc --noEmit` clean |
| `SHA256SUMS` | manifest over this evidence root |

## Limits of this evidence

Static source reading at two frozen commits. The validator proves structure and identity, not the
interpretation truth of a row. No DSH or ClineMM runtime, plugin, skill, MCP server, gateway,
installer, messaging account, credential or cache was exercised; no network fetch, no dependency
installation, no push, no release, no VSIX packaging. Source inspection alone does not establish
runtime behavior, external service compatibility, credential correctness, interoperability or
effective authorization. A completed static scope review can coexist with an UNQUALIFIED relation;
overall coverage completion is not behavioral equivalence, adoption or proof.

## Next (not authorized by this ACT)

DHP-03: choose only decision-critical behavioral product witnesses from the accepted queue in an
isolated authorized testbed with separate explicit authority. DHP-04: any later comparison epoch
advance is separately authorized. Do not run DSH or adopt features because all source rows are
reviewed.
