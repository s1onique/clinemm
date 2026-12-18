# ACT-CLINEMM-ALS-04 — Read-only semantic code intelligence MVP

Bounded product-capability implementation and source qualification for ONE
model-visible, typed, read-only tool (`code_intelligence`) over the editor's
existing language-provider infrastructure. No VSIX packaging, no operator GUI
dogfood, no external deployment, no push.

## 1. Identity (W0 admission)

| Field | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` (upstream `origin/main`) |
| Tracked status at entry | clean |
| Active Git operation | none |
| Protected stashes | none (`git stash list` empty at entry and at subject) |
| ENTRY_HEAD | `eee4798f64a89259807148d68f1ed5a1884c6788` |
| ENTRY_TREE | `f4635fb351026f0971b350aaedc9d178a40ae93d` |
| SUBJECT_HEAD | `ce1d08bd9431af359368147922bd6dc1110e761d` |
| SUBJECT_TREE | `d6b4173a7741eb3204a4dbc9406e20fac26a619e` |
| Receptor ledger | `.leamas/ledger` (LEDGER_AUTHORITATIVE), item `EPIC-CLINEMM-ALS-01/ALS-04` |
| Toolchain used | bun 1.4.4 (`~/.bun/bin/bun`), vitest 4.1.10 (darwin) |

## 2. Admission decision

`REUSE_DISPOSITION = IMPLEMENT_NARROW_SEAM`

No incumbent semantic capability exists: `executeDefinitionProvider`,
`executeReferenceProvider`, `executeHoverProvider` are referenced NOWHERE in
`apps/`, `sdk/` or `cmd/` at ENTRY_HEAD. The narrow seam authored is:

- ONE new read-only tool module (`code-intelligence-tool.ts`) that authors a
  strict Zod input contract (closed operation union), a closed status
  vocabulary, bounded normalization/dedup/cap, and deadline/lane/cancellation
  accounting.
- ONE VS Code host adapter (`code-intelligence-vscode-host.ts`) that lazily
  loads `vscode`, reuses incumbent `classifyEditTarget` (realpath containment),
  resolves the source document identity/version from the editor, and dispatches
  the FIXED provider command via `vscode.commands.executeCommand`.
- Registration through the incumbent agent tool ingress `createVscodeExtraTools`
  (`apps/vscode/src/sdk/vscode-runtime-builder.ts`), gated by a new dogfood
  feature `code-intelligence` (`DOGFOOD_DEFAULT_ON_QUALIFIED`, stable default OFF,
  override `CLINEMM_CODE_INTELLIGENCE`), with the tool added to the incumbent
  read-tool auto-approval class in `sdk-tool-policies.ts`.
- Trust threaded from `VscodeSessionHostOptions.resolveWorkspaceTrust` through
  `createVscodeExtraTools` to the adapter.

No parallel LSP daemon, index, language client, retrieval framework, new flag
system or telemetry subsystem was created. No existing authority, completion
path, provider endpoint, or unrelated dogfood semantics were changed.

## 3. Exposed contract (W1)

Tool name: `code_intelligence`.

Input (strict; unknown fields rejected by Zod `.strict()` and by the JSON schema
`additionalProperties: false`):

```
{ operation: "definition" | "references" | "hover",
  path: string,   // workspace-relative
  line: number,   // 1-based
  column: number } // 1-based UTF-16 code-unit column
```

Coordinate convention: input 1-based line / 1-based UTF-16 code-unit column; ONE
checked conversion to VS Code 0-based `Position(line-1, column-1)`; output
ranges normalized back to 1-based. Out-of-range coordinates are REJECTED (never
clamped). Dirty/unsaved documents are REFUSED (`dirty_document_unsupported`).

Fixed internal provider commands (never caller-supplied):
`vscode.executeDefinitionProvider`, `vscode.executeReferenceProvider`,
`vscode.executeHoverProvider`.

Closed status vocabulary: `ok`, `no_results_or_provider_unavailable`,
`unavailable`, `invalid_input`, `unauthorized`, `stale`, `cancelled`,
`deadline_or_occupied`, `provider_error`.

Authority before action: task-authorized workspace root (session `cwd`) +
editor workspace trust (must be literally `true`) + realpath containment
(`classifyEditTarget`) on the source path BEFORE any provider call; returned
definition/reference targets are filtered through the same containment policy
and emitted as workspace-relative paths only (no absolute/denied paths, no raw
URIs, no target content read). Hover is serialized as bounded inert plain text
only (no MarkdownString rendering, no command URIs, no link actions, no raw
HTML; output explicitly labelled `UNTRUSTED_PROVIDER_TEXT`).

## 4. Budgets (final constants)

| Constant | Value | Rationale |
| --- | --- | --- |
| `CODE_INTELLIGENCE_DEADLINE_MS` | 5000 | proposed upper bound; incumbent tools have stricter deadlines only where they own child processes |
| `CODE_INTELLIGENCE_MAX_LOCATIONS` | 50 | proposed upper bound |
| `CODE_INTELLIGENCE_MAX_OUTPUT_BYTES` | 8192 | proposed 8 KiB UTF-8 serialized cap |
| `CODE_INTELLIGENCE_MAX_HOVER_CHARS` | 2048 | hover text cap inside the byte budget |
| raw scan cap (internal) | 400 | bounds normalization work |

Lane: one in-flight request per tool instance (`LaneState`); a deadline that
wins the race does NOT free the lane — accounting is held until the underlying
provider promise settles, late results are discarded, and the next call is
refused with `deadline_or_occupied` / `lane_occupied`. No auto-retry, no
pagination, no polling, no scheduler.

## 5. Gate matrix (S01–S09)

Evidence labels used: `REAL_PRODUCTION_SEAM` (real production factory/registration
driven); `STRUCTURAL` (source-inspected); `SYNTHETIC_REAL` (deterministic provider
double through the real tool route); `LIVE` (real installed extension + provider) —
**LIVE is NOT claimed anywhere in this ACT**.

| Gate | Status | Witness / evidence label |
| --- | --- | --- |
| S01 Subject / reuse | PASS | ENTRY identity above; no incumbent semantic usage (grep); bounded seam + protected-file list in §2/§6 |
| S02 Ingress / exposure | PASS | `code-intelligence-registration.test.ts` (4 tests, REAL_PRODUCTION_SEAM): `code_intelligence` registered via `createVscodeExtraTools` ONLY when dogfood feature ON; stable OFF; explicit override both directions honoured; registered tool with no workspace root answers `unavailable`; `validateInput` rejects unknown operation/field/coordinates; read-tool approval class preserved |
| S03 Input authority | PASS | `code-intelligence-tool.test.ts` S03 (REAL `classifyEditTarget` on disposable temp fixtures; exact call counts): authorized in-root file invokes exactly the selected fixed command once; traversal / absolute path / symlink escape / untrusted workspace refuse BEFORE any provider call (`host.calls` length 0) |
| S04 Definition / references | PASS | S04 tests (SYNTHETIC_REAL provider payload): Location + LocationLink normalization (targetUri + targetSelectionRange), dedupe, 1-based ranges, outside-root/non-file-scheme filtering with `filteredOutLocationCount` and no leaked path, cap at 50 + `truncated`, empty → `no_results_or_provider_unavailable`, non-array → `provider_error` |
| S05 Hover | PASS (SYNTHETIC provider text) | S05 tests: string / MarkdownString / MarkedString text extraction; command URI + markdown link + HTML stripped; TypeScript generics preserved; no raw provider object emitted; 2048-char bound + `hoverTruncated`; empty → truthful `no_results_or_provider_unavailable`; output labelled `UNTRUSTED_PROVIDER_TEXT` |
| S06 Coordinate / freshness | PASS | S06 tests: single 1-based→0-based conversion incl. non-BMP surrogate pair (line length 14 UTF-16 code units, column 15→character 14; column 16 rejected); line out-of-range rejected without clamping; dirty document refused with no provider call; document-version change during dispatch → `stale`; authority change during dispatch → `unauthorized` |
| S07 Resource / failure | PASS | S07 tests: thrown dispatch → `provider_error` without leaking raw error text; pre-aborted signal → `cancelled` with no provider call; deadline (20 ms fixture) wins → `deadline_or_occupied`/`provider_deadline`, late result dropped, lane retained (`lane_occupied`) until provider settles, then frees with a fresh `ok`; oversized result fitted inside UTF-8 byte budget |
| S08 Real editor provider | PARTIAL (`SYNTHETIC_REAL`, NOT LIVE) | Deterministic provider double exercised through the REAL tool factory + registration route. The actual built-in TypeScript/JavaScript language provider through a real extension host was NOT run: no VSIX packaging, no marketplace/installation, no operator GUI dogfood is authorized, and no disposable extension-host harness is available in this environment. ACTUAL_EDITOR_PROVIDER_WITNESS=NOT_ESTABLISHED |
| S09 Conservation / canonical | PASS on SUBJECT | Focused vitest suites GREEN (26/26); `check-repository-hygiene.ts` PASS (exit 0); `bun x tsc --noEmit` in `apps/vscode` exit 0 (no output); `check-dogfood-feature-conservation.ts` OK (exit 0); diff and stash receipts in `raw/protected-delta.txt` and `raw/protected-stashes.txt`; existing read-approval class preserved |

## 6. Bounded protected-file delta at SUBJECT

Tracked delta (all under `apps/vscode/src/sdk/`; no other path touched):

- added `code-intelligence-tool.ts`, `code-intelligence-vscode-host.ts`,
  `code-intelligence-tool.test.ts`, `code-intelligence-registration.test.ts`
- modified `dogfood-feature-profile.ts` (+1 registry entry), `dogfood-feature-activation.ts`
  (+feature id, +activation state field + resolver), `vscode-runtime-builder.ts`
  (+imports, +`resolveWorkspaceTrust` option, +gated registration),
  `vscode-session-host.ts` (+trust pass-through), `sdk-tool-policies.ts`
  (+`code_intelligence` read-tool membership)

`raw/protected-delta.txt`: 9 files, 1424 insertions(+), 4 deletions(-) relative
to ENTRY_HEAD.

Protected stashes: none conserved, none created (`raw/protected-stashes.txt`,
0 lines).

## 7. Terminal disposition

`DISPOSITION = D2 SEMANTIC_CODE_INTELLIGENCE_MVP_PARTIAL`

Reason: bounded implementation and source qualification delivered, and every
mandatory gate S01–S07 + S09 is established with executable evidence; the
actual-editor-provider subgate of S08 remains unestablished because an actual
built-in TypeScript/JavaScript provider cannot be executed without
VSIX packaging / operator GUI dogfood, neither of which is authorized.

Reopen condition: operator-run extension-host / dogfood qualification of
`code_intelligence` against an actual built-in language provider (definition,
references, hover on a small trusted local TS/JS fixture) establishes S08 and
upgrades the disposition to D1. ALS-05 (live economics) remains an independent
operator decision; it was NOT marked ready.

No installed-VSIX, live-usage, or economic claim is made.

