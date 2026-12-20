# ACT-CLINEMM-CHP-02-C5 — Tools, editing and context management

Terminal disposition: D1 CHP02_C5_TOOL_CONTEXT_COHORT_SOURCE_CLOSED
(bounded to this cohort; never comprehensive feature parity and never runtime effectiveness)

## W0 — custody, pins, W0 C4 correction

Custody verified: canonical checkout, branch main, origin git@github.com:s1onique/clinemm.git,
ENTRY_HEAD eac40b8206f4328baa06b8cdcda55d2f2c7cbbf8 / ENTRY_TREE 1fea1b0cfcbd196aa6a58f717734fabd6cf25bde,
tracked+staged clean, no active git operation (only inert .git/AUTO_MERGE), no stash. See
custody-and-pins.txt.

Predecessor manifests verified: CHP-01 (12) OK, CHP-02 (6) OK, C1 (16) OK except the three
intentionally superseded canonical substrate references (capabilities.json, coverage.json, pins.json —
documented C1 supersession), C2 (11) OK, C3 (13) OK, C4 (14) OK. C4's reported SUBJECT_HEAD/FINAL_HEAD
are obsolete after history replay; custody binds evidence bytes and the C5 identities, not the old SHA.

Comparison pins unchanged: clinemm-current 20a7e051 / tree 05bc7738, clinemm historical b789838 / tree
a6d30518, opencode v2.6.6 bd15a6c2 / tree 2ecf21f6 (bare snapshot at /private/tmp/chp-opencode-stable
verified: refs/tags/v2.6.6 -> bd15a6c2, tree match). OpenCode dev 285ae0a4 observed only. No pin advance.

W0 C4 corrections (successor correction receipts — C4 evidence preserved untouched):
- P0-C4 `provider.discovery`: corrected. Neither harness preserves unreported capability as UNKNOWN at
  the point of use (OpenCode `discovery.ts` tools default `true`, modalities default `["text"]`, plus
  models.dev known-row seeding; ClineMM `provider-defaults.ts` unconditional streaming+tools and
  `shape-adapter.ts` `openAiModelInfoSafeDefaults`). Three layers separated: raw endpoint payload /
  catalogue+default layer / effective request behaviour. Disposition
  `CHP02C5_CORRECTED_DISCOVERY_DEFAULTS_NOT_PRESERVED_UNKNOWN`.
- P1-C4 `provider.local`: corrected. OpenCode ships native local-provider modules
  (`provider/{local,ollama,lmstudio,vllm}.ts` registered via `provider.ts` → `internal.ts`); ClineMM has
  ollama/lmstudio `modelsSourceUrl` builtins and `local-provider-service.ts` requires manual model or
  modelsSourceUrl. Neither provisions/supervises the engine. Disposition
  `CHP02C5_CORRECTED_NATIVE_LOCAL_PROVIDER_MODULES_REGISTERED_IN_OPENCODE`.
- `provider.warming` wording narrowed to a config-gated retention attempt; no economic result measured.

Full receipt: w0-c4-fixforward.md.

## W1 — registration-to-consumer map

See tool-context-surface-map.md. OpenCode: single registration surface `packages/core/src/plugin/internal.ts`
importing each `tool/plugin/*` plugin (read/write/edit/patch/glob/grep/shell/webfetch/websearch/question/
session-search/codemode-agents), plus separate plugin packages (plugin-browser, formatter registry,
configured provider plugins). ClineMM: SDK default tool set in
`sdk/packages/core/src/extensions/tools/{definitions,runtime}.ts` plus host tool registration
(`vscode-runtime-builder.ts` → `code-intelligence-tool.ts`). Host and configuration boundaries are
recorded; model-facing registered capability is kept distinct from a generic MCP capability or a
provider-native tool.

## W2 — 21 admitted rows (13 Tools + 8 Context)

See cohort-mapping.md and the canonical catalogue. Results:
- C5-A (7): tool.read PARTIAL_OVERLAP/KEEP; tool.glob OPENCODE_ONLY/ADOPT; tool.grep PARTIAL_OVERLAP/KEEP;
  tool.write PARTIAL_OVERLAP/KEEP; tool.patch PARTIAL_OVERLAP/KEEP; tool.formatters OPENCODE_ONLY/ADAPT;
  cm.semantic.navigation CLINEMM_ONLY/KEEP.
- C5-B (6): tool.shell, tool.webfetch, tool.websearch, tool.question PARTIAL_OVERLAP/KEEP;
  tool.browser OPENCODE_ONLY/ADAPT; tool.codemode OPENCODE_ONLY/ADAPT.
- C5-C (8): agent.instructions, context.attachments, context.references, context.compaction,
  context.media, context.search PARTIAL_OVERLAP/KEEP; context.compaction.background OPENCODE_ONLY/ADAPT;
  cm.policy.shadow CLINEMM_ONLY/KEEP.

No new IDs minted (97 stays 97). Cross-links preserved: tool.edit (C2), context.compaction.objective
(CFP), C4 media compatibility, C3 workspace history, C6 instructions/skills.

## W3 — evidence standard

Only existing substrate used: factory/inventories/harness-parity/{capabilities,coverage}.json, validator/
tests/renderer in factory/scripts/harness-parity/, generated projections in docs/upstream-parity/. No
parallel catalogue. Negative searches carry exact roots, regexes, raw exits and exclusions
(negative-searches.txt). Evidence class STATIC_PRODUCTION_PATH throughout.

## W4 — validation, determinism, gates (actual)

- `bun test factory/scripts/harness-parity/` -> 36 pass, 0 fail, 47 expect() calls, 3 files (predecessor
  36 conserved).
- `bun factory/scripts/harness-parity/validate.ts` -> PASS, capabilities 97, coverageRows 22,
  failureCount 0, failures [].
- `render-matrix.ts` rendered twice (stdout identical; SHA-256 identical for all four projections —
  render-hashes-run1/2.txt; byte comparison exit 0).
- Host gates executed against committed subject (see gate-subject.txt / gates.txt):
  repository-hygiene exit 0; extension-typecheck exit 0 (bun run protos && bunx tsc --noEmit &&
  check-types:compat && check-types:webview).

## Counts

Before (C4 final): 97 IDs = 58 UNQUALIFIED + 33 PARTIAL_OVERLAP + 4 CLINEMM_ONLY + 2 OPENCODE_ONLY;
intent 57 UNREVIEWED + 38 KEEP + 2 ADOPT.
After C5: 97 IDs = 37 UNQUALIFIED + 47 PARTIAL_OVERLAP + 6 CLINEMM_ONLY + 7 OPENCODE_ONLY;
intent 36 UNREVIEWED + 54 KEEP + 3 ADOPT + 4 ADAPT.
Row count unchanged (97). Details and reopen list: counts-and-unknowns.md.

## Subject binding

- SUBJECT_HEAD (substrate commit) = 48fae4204857d909a608d79ce0b0305587035854 / tree 1f2ffd8e7c30d6188cb2cf810ce1fb786d6aa00f
- FINAL_HEAD = the commit that carries this evidence tree (recorded in the terminal report).

## Limitations

Static source comparison only. No tool execution, no provider request, no credential read, no local-model
launch, no dependency install, no upstream execution, no push, no release, no packaging, no VSIX, no live
qualification and no economic or benchmark claim. Attachment acceptance is not provider consumption;
configured capability is not measured behaviour; negative search bounds only the roots searched and
UNKNOWN never means ABSENT. Unresolved dimensions and exact reopens are in counts-and-unknowns.md; the
CHP-03 experiment shortlist (no execution) is in chp03-shortlist.md. Next: CHP-02-C6 (agents, skills,
plugins, MCP, extensibility) — preserve C5 context-instruction ownership and avoid double counting.
