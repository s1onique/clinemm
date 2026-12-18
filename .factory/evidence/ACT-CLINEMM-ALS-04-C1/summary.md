# ACT-CLINEMM-ALS-04-C1 — Read Authority, Publication Continuity and Resource-Boundary Qualification

Bounded causal qualification and correction of the ALS-04 `code_intelligence`
tool. No VSIX, no operator GUI dogfood, no live enablement, no ALS-05.

## 1. Identity (W0)

| Field | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` (origin `git@github.com:s1onique/clinemm.git`, sanitized) |
| Tracked status at entry | clean (`git status --short` empty) |
| Active Git operation | none (no `MERGE_HEAD`, no rebase dirs, no `.lock`) |
| Protected stashes | NONE — `refs/stash` absent |
| ACTUAL ENTRY_HEAD | `0a01b9abe8ddcd51d7ddb019ba2851c76529b83b` |
| ACTUAL ENTRY_TREE | `88b1a71946901cabe22d8f28110bbeb0fce88e26` |
| Reported parent anchors | `eee4798f` / `ce1d08bd` / `63d2907d` — all PRESENT in history |

### Parent subject reconciliation (HEAD was rebased with interleaved VTK-AA-01-C3 commits)

The reported parent subject commits exist but are no longer the current HEAD; the
current linear history carries the same content under new SHAs
(`80f09a6a3` code, `1bd6959ee` evidence, `0a01b9abe` ledger). Blob identity was
verified directly:

- `code-intelligence-tool.ts` `39e90a173aa382184f67b4c6eb6225f5b978a7e6` — IDENTICAL in `ce1d08bd` and `80f09a6a3`
- `code-intelligence-vscode-host.ts` `b21b36bec8b9e00cb62e4efecc91c7702c1f971d` — IDENTICAL
- `code-intelligence-tool.test.ts` `2138946641f97b93f4e9602451b5cc2a2ea5d393` — IDENTICAL
- `code-intelligence-registration.test.ts` `add0589d31fe82b1488bd599453042eebdc4c2e4` — IDENTICAL
- `dogfood-feature-profile.ts` `83cfc6f1c6be275b4c5e350681e534246e8e4abc` — IDENTICAL
- `vscode-runtime-builder.ts` `4c3e2d007b62bc872c9e1e39bb7ef100b5f27568` — IDENTICAL
- `vscode-session-host.ts` `0282b51ed923ac0ce9df3ccd852d8f2230d22d5f` — IDENTICAL
- Parent evidence blobs (`summary.md`, `SHA-256SUMS`, `gate-receipts.md`) — IDENTICAL between `63d2907d` and HEAD
- `shasum -a 256 -c .factory/evidence/ACT-CLINEMM-ALS-04/SHA-256SUMS` → all OK in place (frozen bytes preserved)
- Scoped diff `ce1d08bd..80f09a6a3` over `apps/vscode/src/sdk/` + ALS-04 evidence adds ONLY the two
  VTK-AA-01-C3 witness suites — no ALS-04 change
- `leamas ledger validate` at entry → `ledger validation PASSED`

## 2. Frozen allowlist (W0)

- `apps/vscode/src/sdk/code-intelligence-tool.ts`, `code-intelligence-vscode-host.ts`
- `apps/vscode/src/sdk/code-intelligence-tool.test.ts`, `code-intelligence-registration.test.ts`
- NEW `apps/vscode/src/sdk/code-intelligence-boundary-c1.test.ts` (W1 witnesses)
- `apps/vscode/src/sdk/dogfood-feature-profile.ts` (registry entry only)
- `apps/vscode/src/sdk/vscode-runtime-builder.ts` (`createVscodeExtraTools` wiring only)
- `.factory/evidence/ACT-CLINEMM-ALS-04-C1/`, ledger metadata

No existing authority, command, completion, resource-allocation or tool policy was modified.

## 3. W0 immediate precaution — both profiles default OFF

`DOGFOOD_DEFAULT_ON_QUALIFIED` → `EXPLICIT_OPT_IN` for `code-intelligence`
(`dogfood-feature-profile.ts`), `dogfoodDefault: false`, `authorityImpact:
SECURITY_OR_AUTHORITY`, with an explicit justification. `stableDefault` stays
`false`. An explicit operator override (`CLINEMM_CODE_INTELLIGENCE`) remains the
only activation channel and is intended for a controlled qualification fixture.
`resolveCodeIntelligenceEnabled()` is therefore `false` in BOTH profiles by
default. `check-dogfood-feature-conservation.ts` → OK (exit 0).

## 4. Finding → RED → causal discriminator → repair → GREEN

| ID | Finding | RED receipt (mutation) | Repair | GREEN |
| --- | --- | --- | --- | --- |
| F01 | Containment treated as read authority | `M-C1-AUTHORITY-CONTAINMENT-ONLY` → **5 F01 witnesses fail** | New required `CodeIntelligenceHost.authorizeReadPath` composing `classifyEditTarget` WITH the incumbent read policy; adapter consults the injected incumbent predicate, fails closed to `unavailable`; source checked before any open/dispatch and again before dispatch; every disclosed target passes the same authority; all-filtered → truthful `unavailable/all_results_filtered_out` | 7 F01 witnesses GREEN |
| F02 | Async windows between authority checks and publication | `M-C1-NO-CONTINUITY` + removed final sync gate + version-only identity → **3 F02 witnesses fail** | `runAdmittedRequest` re-establishes cancellation + workspace authority + source identity at 4 boundaries and SYNCHRONOUSLY immediately before returning; `documentId` lifecycle identity (version equality is not identity); lane held until the admitted work actually settles | 5 F02 witnesses GREEN |
| F03 | Hover scan/join/transform before bounding | 20 000-entry hover: accessor-read cardinality witness fails without the caps | `extractHoverText` caps raw hover entries (400), nested items (32), per-item and total characters (2048) BEFORE join/regex/sanitize; truthful `hoverTruncated` | 2 F03 witnesses GREEN (valueReads < 100 of 20 000) |
| F04 | Per-tool-instance lane only | Per-instance lane → second session dispatches | Host-scoped `CODE_INTELLIGENCE_HOST_LANE` supplied through the adapter (`host.lane`); one bounded slot, no queue, released only on settlement | 1 F04 witness GREEN |
| F05 | Missing-scheme URI, null/invalid/reversed ranges, all-filtered | Missing-scheme/NaN/reversed accepted without strict validation | Explicit `scheme === "file"` + empty authority required; finite safe non-negative integer ordered coordinates; accessor/transport failures rejected without escaping; deterministic dedup/cap; all-filtered truthful | 1 F05 witness GREEN |
| F06 | Registration and provider dispatch tested separately | n/a — composition absent | Composed witness drives activation → `createVscodeExtraTools` → real tool → real adapter → real read policy; ONLY the editor transport is doubled (`codeIntelligenceEditorModule`) | 3 composed operations + deny controls GREEN |
| F07 | Whitespace/prose residue | not reproduced as a defect | not broadened | nonblocking (P2) |

Additional witnesses: symlink alias escape refused before dispatch; untrusted
workspace refused; hover on a denied source refused (opaque provider prose is
not an access-control proof); fail-closed when the host supplies no read policy.

## 5. Executed commands and exit codes

| Command | Result |
| --- | --- |
| `cd apps/vscode && bun x vitest run src/sdk/code-intelligence-tool.test.ts src/sdk/code-intelligence-registration.test.ts src/sdk/code-intelligence-boundary-c1.test.ts` | **45 passed / 45** (22 baseline + 6 registration + 17 C1 witnesses) — `raw/vitest-c1.log` |
| `cd apps/vscode && bun x tsc --noEmit` | exit 0 — `raw/extension-typecheck.log` |
| `bun factory/scripts/check-repository-hygiene.ts` | exit 0, 19303 tracked paths — `raw/repository-hygiene.log` |
| `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | exit 0, 9 switches inventoried — `raw/dogfood-feature-conservation.log` |
| `cd apps/vscode && bun x biome check <7 touched files>` | remaining items PRE-EXISTING at HEAD (plugin `vscode.commands.executeCommand`, unused suppression, `CODE_INTELLIGENCE_INPUT_JSON_SCHEMA`, `noControlCharactersInRegex`, `dogfood-feature-profile.ts:1135`); introduced-delta clean |

`bun` is `~/.bun/bin/bun` (not on PATH); `npx`/`node` are unavailable here.

## 6. Scope limitations (honest classification)

- Evidence class: **REAL_PRODUCTION_SEAM** for registration, tool, adapter,
  incumbent read policy (`.clineignore` via `ClineIgnoreController`) and path
  containment; **SYNTHETIC_REAL** for provider payload and editor transport.
- **S08 (actual built-in TS/JS language provider) remains NOT_ESTABLISHED.**
- RED receipts are MUTATION-based (bounded temporary mutations of the corrected
  code, restored afterwards; `grep -c 'M-C1-'` = 0 after restore). They were NOT
  captured against the pre-correction production file: correction and witnesses
  landed together in this session. No RED was fabricated by substituting the
  real authority with a broken mock.
- Hover content is opaque provider prose: admitted only when the SOURCE is
  admitted, bounded and labelled `UNTRUSTED_PROVIDER_TEXT`; a string sanitizer is
  NOT claimed to be an access-control proof.
- Cancellation stops ClineMM publication, NOT the editor language provider: the
  supported API offers no provider abort. Late values/errors are dropped and the
  lane stays occupied until settlement.
- `resolveReadAuthority` is not wired from a live session: no incumbent read
  policy object exists in the VS Code SDK session path, so production defaults
  to fail-closed (`read_authority_unavailable`) until the host supplies the
  incumbent controller. This is the precise missing dependency.
- `documentId` is a within-process lifecycle token (the editor exposes no open
  instance id); a same-version replacement of the SAME object cannot be
  distinguished beyond the observed document object.

## 7. Not authorized / not done

No VSIX packaging, no operator GUI dogfood, no live enablement, no push, no
ALS-05 work, no automatic normal-profile promotion, no parent D2 rewrite.

