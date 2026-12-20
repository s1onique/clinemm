# ACT-CLINEMM-CHP-01 — Source inventory and coverage baseline

| Field | Value |
|---|---|
| ACT_ID | ACT-CLINEMM-CHP-01 |
| CLASSIFICATION | NEW_ENGINEERING_SUBSTRATE |
| PRIMARY_EPISTEMIC_PURPOSE | RECON_AND_SOURCE_INVENTORY |
| PARENT | HAR-03 |
| DOWNSTREAM | CHP-02 semantic cross-map; CHP-03 comparative witnesses; CHP-04 incremental refresh |
| PRIORITY | P1 |
| SCOPE | STATIC_READ_ONLY_COMPARATIVE_RECON |
| AUTHORIZATION | NO_RELEASE_NO_PUSH_NO_VSIX_INSTALL |
| TERMINAL_DISPOSITION | D1 CHP01_SOURCE_INVENTORY_BASELINE_COMPLETE (bounds in §Limitations) |

## What this ACT delivers

A durable, source-bound capability catalogue that can support a precise, bidirectional
answer about why ClineMM is preferred over OpenCode. It discovers and ACCOUNTS FOR
source surfaces. It does not award parity, uniqueness, live correctness or absence.

### Artifacts

| Artifact | Role |
|---|---|
| `factory/inventories/harness-parity/pins.json` | Declared custody pins (commit + tree) |
| `factory/inventories/harness-parity/source-inventory.json` | Pinned identities, leaf accounting, classification counts |
| `factory/inventories/harness-parity/leaves/*.leaves.tsv` | Every tracked leaf: path, mode, type, object id, size, classification, rule, reason |
| `factory/inventories/harness-parity/leaves/*.dirs.tsv` | Directory objects — tree-shaped anchors resolve here |
| `factory/inventories/harness-parity/leaves/*.pending.tsv` | The explicit PENDING discovery queue |
| `factory/inventories/harness-parity/capabilities.json` | Normalized catalogue (94 candidates) |
| `factory/inventories/harness-parity/coverage.json` | 22 coverage rows (11 domains × 2 repositories) |
| `factory/inventories/harness-parity/seed-drift.json` | Seed-anchor reconciliation drift |
| `docs/upstream-parity/chp-capability-matrix.md` / `.csv` | GENERATED projection, never hand-edited |
| `factory/scripts/harness-parity/*.ts` | Collector, reconciliation, validator, renderer, fixtures |
| `factory/schemas/harness-parity.*.schema.json` | Two document schemas |
| `.factory/evidence/ACT-CLINEMM-CHP-01/` | Seed custody, validation output, determinism proof, SHA256SUMS |

### Why the layout differs from the seed's suggestion

The seed proposed `factory/schemas/harness-parity.schema.json` (singular). The incumbent
`factory/schemas/` convention is one `<document>.schema.json` per inventory document
(`repository`, `environment`, `verification`, `evidence`). A single file would have to be
polymorphic across two unrelated documents, so this ACT adds two:
`harness-parity.source-inventory.schema.json` and
`harness-parity.capabilities.schema.json`. All other paths follow the seed unchanged.

## W0 — custody

* **ClineMM**: `s1onique/clinemm`, branch `main`, `ENTRY_HEAD`
  `b78983823caa3f4e56b88c8546b12292c261c82c`, tree
  `a6d30518e78cae3373389773d48508249c3bcab6`, porcelain-clean, no active Git
  operation (no `MERGE_HEAD`/`REBASE_HEAD`/`CHERRY_PICK_HEAD`/`BISECT_LOG`; a dormant
  `.git/AUTO_MERGE` from a past `pull --rebase` is inert). Two stashes and 13 prunable
  `/private/tmp` worktrees left untouched.
* **OpenCode stable**: `anomalyco/opencode` tag `v2.6.6` resolves to
  `bd15a6c20e7fc1af357e209f5627f184e644c40c`, tree
  `2ecf21f6f88ff20ee383e342f582af77cd90c9a2` — **identical to the seed pin**. The local
  checkout did not hold this object, so it was obtained as a depth-1 bare snapshot and
  never checked out; no upstream script, hook, install or plugin was executed.
* **OpenCode dev (observed, not pinned)**: local `dev` at
  `285ae0a4e7d11efa8591fed211fa4183957a5802`, tree
  `1e736a218845be0a2055469d2a782be3919485fb`. `origin/dev` is now
  `e3f917c46e1129a133e24b9556c04663b25a4590` (not fetched). The seed dev observation
  `b31fddf9` is absent from local custody. Stable and dev are never mixed.
* **Seed**: bytes preserved under `.factory/evidence/ACT-CLINEMM-CHP-01/seed/`;
  `shasum -a 256 -c SHA256SUMS` → 8/8 `OK`; ZIP digest
  `a809d7b69fe302ecffccb7e24ed0898ee104cc2a7a1b246e2c5369d1741dbc36`.

## W1 — complete source accounting

Enumeration is `git -c core.quotepath=false ls-tree -r -l <pinned commit>` (committed
tree only; no working tree, no untracked files, no installed distribution; symlinks
recorded as typed blob leaves and NOT dereferenced; the submodule `evals/cline-bench`
recorded as a typed gitlink and its contents NOT attributed).

| Snapshot | Commit | Tree | Leaves | Dirs | PENDING | Content-reviewed |
|---|---|---|---|---|---|---|
| `clinemm` | `b78983823` | `a6d30518e` | 22,220 | 3,228 | 0 | 11 |
| `opencode-v2.6.6` | `bd15a6c20` | `2ecf21f6f` | 17,965 | 2,356 | 0 | 0 |
| `opencode-dev` | `285ae0a4e` | `1e736a218` | 17,789 | 2,312 | 0 | 0 |

Classification totals (clinemm / opencode-v2.6.6):

| Class | clinemm | opencode |
|---|---|---|
| EXAMINED_CANDIDATE_BEARING | 3,804 | 9,262 |
| TEST_OR_EVIDENCE | 16,253 | 2,736 |
| DOCUMENTATION | 429 | 4,134 |
| ASSET | 154 | 1,280 |
| BUILD_OR_DISTRIBUTION | 220 | 369 |
| GENERATED_NO_INDEPENDENT_SEMANTIC_AUTHORITY | 34 | 24 |
| VENDOR | 0 | 136 |
| LEGACY | 0 | 11 |
| OUT_OF_SCOPE | 1,326 | 13 |
| PENDING | 0 | 0 |

`EXAMINED_CANDIDATE_BEARING` claims only that the leaf is ACCOUNTED FOR as a discovery
source by an explicit rule. Content examination is recorded separately as
`contentReviewedCount` and is never implied. ClineMM's 1,326 OUT_OF_SCOPE leaves are
`.leamas/` Factory Work Ledger state; its 16,253 TEST_OR_EVIDENCE leaves are dominated
by `.factory/evidence` (11,768) and `.factory/acts` / `docs/acts` process records.

## W2 — normalized catalogue

94 candidates preserved with their seed ids (78 OpenCode-first, 16 ClineMM-first);
232 seed anchor observations re-resolved at the CHP-01 pins: **217 identity-unchanged,
5 object-id-changed, 0 path-absent**. Every capability carries domain, origin,
availability (both sides), evidence strength (both sides), anchors, comparison, intent,
aliases, predecessor/successor and disposition.

* **comparison**: all 94 `UNQUALIFIED` — no qualified evidence exists in scope.
* **availability**: all 94 `UNKNOWN` on both sides — nothing is claimed absent.
* **intent**: all 94 `UNREVIEWED`.
* **evidence**: `STRUCTURAL` where structural anchors exist, `DOC_REPORTED` where only
  documentation anchors exist, `null` where a side has no anchor at all.

## W3 — generated projection and invariants

`validate.ts` enforces 14 invariant codes over pure in-memory documents: identity, leaf
accounting, leaf completeness, leaf class, capability id, alias graph, state enums,
anchor existence and blob match, anchor line range, promotion guard, absence scope,
doc-not-availability, gate default, coverage rows. No network or dependency side effect.

Fixtures (`validate.test.ts`, 12 tests): one GREEN baseline and eleven RED witnesses —
invalid anchor, stale blob id, duplicate id, feature-flag default flip, deleted feature,
renamed path, new unclassified file, doc-only availability claim, unknown vs absent,
stronger claim without contract, alias/canonical collision.

## Limitations (explicit, non-blocking)

* Leaf accounting is complete; CONTENT review is bounded to the 11 ClineMM leaves named
  in `CONTENT_REVIEWED_PATHS` and 0 OpenCode leaves. CHP-02 owns contract normalization.
* Every coverage row except the two non-product rows is `PARTIAL`: the domain's leaves
  are accounted and candidate anchors recorded, but rendered-action enumeration,
  registry/command-parser extraction and semantic tracing are deferred.
* No feature-flag default was extracted. `feature-gate-observations.json` is deliberately
  absent, so the gate-default invariant is exercised only by its fixture.
* No live behaviour, hosted/closed service, or installed/live default is qualified here.

## Next ACT admission

`CHP-02` (bidirectional semantic comparison) — begin from the 94 `UNQUALIFIED`
candidates, starting with the `seed-drift.json` object-id-changed rows.

