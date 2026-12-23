# ACT-CLINEMM-DHP-02-C5 — cohort E (trusted extensibility and configuration) source review

Terminal disposition: **D1 DHP02_C5_COHORT_E_SOURCE_REVIEW_CLOSED**
DHP-02 overall: **D2 DHP02_SEMANTIC_COMPARISON_PARTIAL** (unchanged; 20 rows pending in cohort F)
Parent: `ACT-CLINEMM-DHP-02-C4-TOOLS-WORKSPACE-AND-HOST-AUTHORITY-COHORT-01`, D1.

## Epistemic purpose

Source comparison only. No implementation, no operational qualification, no adoption, no
runtime execution of either harness. Every claim is bound to a frozen committed tree.

## Comparison subjects (not advanceable)

| Side | Commit | Tree |
|---|---|---|
| DSH | `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` | `50ec9a28326696d59225d524c65c8470f795f14d` |
| ClineMM | `f53b976a1c92ebdb8b5c46627863230267dfefa2` | `106c808d43845e331a75b7d0e705dd6e63db909b` |

DSH remains PREVIEW_PINNED (manifest 0.3.0-rc.4; 258 commits past `dsh-v0.3.0-rc.4`);
HAR-01 pin identity matches the DSH pin. The ClineMM comparison subject is the frozen
comparison pin, not the ENTRY working tree or today's product.

## Custody (W0)

- ENTRY_HEAD `6a54936340591e777b6cb3b43724746d9ba1c695` / ENTRY_TREE `6716bd5a102f1cabdbe0353681e7722915109952`,
  branch `main`, worktree clean, no active Git mutation, protected stash preserved.
- Protected canonical inputs verified against actual bytes before and after the ACT
  (`raw/canonical-hashes.txt`): `semantic.dsh02c4.json` `35b508ef…`, `semantic.dsh02c3.json`
  `048eb82d…`, `semantic.dsh02c2.json` `bad46117…`, `semantic.dsh02c1.json` `3c8be741…`,
  `semantic.dsh02.json` `ad1b3a55…`, `capabilities.dsh.json` `cfcd10cb…`, accepted CHP
  catalogue `capabilities.json` `b09a0ee0…`.
- Parent custody verified: C4 evidence SHA256SUMS 13/13 OK, C3 12/12, C2 13/13, DHP-02 10/10,
  DHP-01 11/11 (`raw/parent-custody-sha256.txt`).
- Parent population verified from the actual parent sidecar: 109 unique ids in original order,
  75 STATIC_REVIEWED / 0 REVIEWED_UNRESOLVED / 34 PENDING, cohort E 16 ids total (14 pending +
  2 already reviewed: `dsh.extensibility.profile.layers`, `dsh.agent.preset.registry`), cohort F 20.

## Carried P2 clarification (append-only, nonblocking)

The historical C4 evidence README and root attestation wrongly give cohort-D
`DIFFERENT_SEMANTICS=13`. The actual C4 sidecar and qualification receipt give
`DIFFERENT_SEMANTICS=11`. Expected cohort-D counts: **DIFFERENT_SEMANTICS 11, PARTIAL_OVERLAP 4,
DSH_ONLY 5, EQUIVALENT 1, UNQUALIFIED 3, total 24.**

This correction is recorded append-only here; the C4 README, attestation, snapshot, projection and
SHA256SUMS are untouched. The three UNQUALIFIED C4 rows (`tool.browser`, `cm.semantic.navigation`,
`dsh.remote.exec.host`) have completed static scope reviews, not qualified semantic relations; they
are preserved and are never counted as qualified parity or absence. They are not pending cohort-E work.

## What the cohort-E review established

The 14 pending cohort-E rows are now STATIC_REVIEWED (all 16 E rows reviewed). Population after C5:
**109 rows, 89 STATIC_REVIEWED, 0 REVIEWED_UNRESOLVED, 20 PENDING** (cohort F only).

Comparison verdicts by ID are in `qualification.json` and `raw/non-e-conservation.txt`:
PARTIAL_OVERLAP 4, DIFFERENT_SEMANTICS 6, DSH_ONLY 2, CLINEMM_ONLY 1, UNQUALIFIED 1.

The 95 non-cohort-E records (75 previously reviewed including the 2 E records; 20 F pending) are
structurally and value-identical to the parent; only the 14 pending E records changed.

### Key differences found

- **Skills**: DSH splits a skills registry/provider with a durable catalog and mounts the model-facing
  `skill` tool; ClineMM scans fixed directories and exposes a model-facing `skills` tool with
  frontmatter state. (PARTIAL_OVERLAP)
- **Instructions**: DSH resolves an AGENTS chain against a 65,536-byte instruction budget; ClineMM
  has multi-family rules, external-rule loading, toggles, conditional rules, a watcher and
  instruction provenance. (DIFFERENT_SEMANTICS)
- **Commands**: DSH commands are plugin-owned host actions; ClineMM commands are user-authored
  workflow/skill templates. (DIFFERENT_SEMANTICS)
- **Plugins**: DSH plugin-manager is profile-gated and lifecycle-managed; ClineMM has a
  loader/registry/runtime/contributions/sandbox split. (DIFFERENT_SEMANTICS)
- **MCP local/remote/oauth**: DSH mounts mcp-manager/mcp-account only in the shipped web-app/sdk-app
  bundles with stdio and streamable-http; ClineMM supports stdio/SSE/streamable-http with OAuth.
  (PARTIAL_OVERLAP; DSH scope recorded explicitly)
- **MCP resources**: DSH surfaces MCP resources to the model; no model-facing MCP resource tool was
  located at the ClineMM pin — resources exist only as client/hub/UI plumbing. (DSH_ONLY, bounded
  ClineMM negative)
- **Configuration/management**: DSH uses a Cordis patch-layer precedence with a config-editor and
  profile-gated HMR (headless disables it); ClineMM uses file/directory layering with a watcher.
  (DIFFERENT_SEMANTICS)
- **Enterprise**: ClineMM ships OCA OIDC/org policy; no OIDC/enterprise policy surface was located
  in the shipped DSH compositions. (CLINEMM_ONLY, bounded DSH negative; inventory only, no adoption)
- **Typed gateway**: DSH has a typed Typert gateway with per-method remote-access policy; ClineMM has
  an untyped command/event hub with no typed per-method contract. (DSH_ONLY, bounded ClineMM negative)
- **Plugin marketplace**: ClineMM ships a marketplace catalogue; the DSH plugin-market index service
  is declared-only in the shipped compositions (behind the experimental bundle), so the row carries
  a reviewed but unsettled (UNQUALIFIED) comparison.

### Candidate crosswalk (investigation candidates only, no adoption)

- Instruction provenance and rule loading → existing instruction-provenance tracks.
- MCP client/manager and resource surfaces → existing MCP integration tracks.
- Configuration/preset composition and watcher → existing config/preset tracks.
- Operator-facing extensibility (skills, commands, plugins) → existing extensibility tracks.
- Enterprise/managed features and marketplace breadth are inventory only unless an independent
  operator need is demonstrated in another ACT (EPIC-MCPA remains deferred).

## Carried scope limitations (preserved from C3, unchanged)

- The bounded two-sided negatives for `policy.provider`, `provider.warming` and `tool.formatters`
  are not evidence of implemented parity.
- `context.compaction.objective`'s stronger verdict concerns a frozen specification, not
  demonstrated runtime enforcement or a formal proof.
- The `dsh.context.spill` row is resolved in source, not runtime-qualified.

## Evidence files

| File | Content |
|---|---|
| `subjects.json` | pins, parent, successor, cohort ids, population |
| `qualification.json` | executed receipts, C4 P2 clarification, per-ID verdicts |
| `raw/source-chain-map.md` | shared source-chain map (cohort E, product-contract scope) |
| `raw/canonical-hashes.txt` | canonical artefact hashes (before/after unchanged parents) |
| `raw/parent-custody-sha256.txt` | C4/C3/C2/DHP-02/DHP-01 evidence manifest verification |
| `raw/non-e-conservation.txt` | parent-order and 95-row carried conservation receipt |
| `raw/dsh02c5-validator-receipt.json` | validator receipt (ok=true, 0 failures) |
| `raw/render-hashes-run1.txt` / `run2.txt` | deterministic render receipts (identical) |
| `raw/harness-parity-tests.log` | 115 pass / 0 fail across 8 files |
| `raw/gate-repository-hygiene.log` | hygiene gate PASS |
| `raw/gate-extension-typecheck.log` | `tsc --noEmit` clean |
| `SHA256SUMS` | manifest over this evidence root |

## Limits of this evidence

Static source reading at two frozen commits. The validator proves structure and identity, not the
interpretation truth of a row. No DSH or ClineMM runtime, plugin, skill, MCP server, gateway,
installer, credential or cache was exercised; no network fetch, no dependency installation, no push,
no release, no VSIX packaging. Source inspection alone does not establish external MCP server
compatibility, credential correctness, interoperability, or effective authorization. DHP-02 overall
stays D2 until all 109 rows are accounted for.

## Next (not authorized by this ACT)

C6: cohort F, 20 pending. Consolidate DHP-02 only after all 109 IDs are accounted for at the accepted
epoch. Choose separately authorized, small executable product witnesses only for decision-critical
ambiguities, not a blanket DSH runtime exercise.
