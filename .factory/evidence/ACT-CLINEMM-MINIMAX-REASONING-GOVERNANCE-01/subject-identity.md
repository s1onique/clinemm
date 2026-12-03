# Subject Identity Binding — ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01

This artifact closes the subject-identity loop for the ACT. It is ADDITIVE: no
previously recorded evidence artifact was modified, so every digest already
bound in the canonical ledger remains valid.

## The production subject

- **ENTRY_HEAD**: `31c1b59a614464e8951fe3f48c8f05a29cb791a1`
- **SUBJECT_HEAD** (the exact subject the live qualification was executed
  against, and the commit that published the qualification artifacts and the
  first evidence set): `2b416aa1dae48a342d5cd2215eb9405d9bcb1a10`
- **FINAL HEAD** (the repository head after the canonical ACT record, the
  terminal evidence set and the canonical ledger records were committed):
  `1aca4ce32d6d66ef54518e7731da71952d281b1a`

## Why the three heads differ, and why that is not a gap

The ACT changed **no production source**. The three commits differ only in
artifacts:

| Commit | Adds |
|---|---|
| `2b416aa` | the two qualification TEST artifacts, the W0/W1 evidence, the W5 conservation evidence |
| `6a446d3` | the canonical ACT record (`.factory/acts/`) and the terminal evidence set (`exit-report.md`, `comparison.json`, `SHA256SUMS`, the exact-head live confirmation) |
| `1aca4ce` | the canonical ledger records (ACT record, five criterion-bound evidence records, the MM-RG-02 decision, the DOG-03 acceptance) and the regenerated board projection |

The executable proof that the production subject is unchanged across them:

```bash
git diff --stat 2b416aa1dae48a342d5cd2215eb9405d9bcb1a10 HEAD -- '*.ts' '*.tsx' '*.proto' '*.json'
# (empty)
```

The production source at the exact-head subject and at the final head is
**byte-identical**. Only `.factory/` evidence/ACT records and `.leamas/ledger/`
canonical records changed.

## Live qualification binding

The exact-head live confirmation (`exact-head-live-results.jsonl`) was executed
against the working tree that became `2b416aa`, and it re-proved on the final
wire:

- arm A (incumbent) → `output_config.effort: "low"`, fixture acceptance `true`
- arm E (explicit max) → `output_config.effort: "max"`, fixture acceptance `true`

Both with `wireOutputTokenLimit: 32768` (the common experimental ceiling) and
`wireThinkingMode: "adaptive"`.

## Ledger bindings

Each canonical ledger evidence record carries the exact identity of the subject
it was produced against:

| Evidence record | `source_head` | `publication_head` | Class |
|---|---|---|---|
| `MM-RG-01-LIVE-ARM-QUALIFICATION` | `31c1b59` | `6a446d3` | live_qualification |
| `MM-RG-01-NATIVE-SERIALIZATION` | `31c1b59` | `6a446d3` | structural |
| `MM-RG-01-PATH-CONSERVATION` | `31c1b59` | `6a446d3` | structural |
| `MM-RG-01-NONE-AND-OMISSION` | `31c1b59` | `6a446d3` | structural |
| `MM-RG-01-CONSERVATION` | `31c1b59` | `6a446d3` | structural |

`source_head` is the production source identity under test (ENTRY_HEAD, which
is also the production content of SUBJECT_HEAD). `publication_head` is the
commit that published the bound artifact.

## Gates executed against the final subject

| Gate | Result |
|---|---|
| `sdk/packages/llms` typecheck | exit 0, CLEAN |
| The six MiniMax reasoning/wire qualification witnesses | 6 files / 38 tests PASS |
| `leamas ledger validate` | PASSED |
| `factory/scripts/fwl/ledger-render-board.sh --check` | OK — the generated board matches the canonical ledger |
| `shasum -a 256 -c SHA256SUMS` (before this file) | 11/11 OK |
| `git status --porcelain=v1` | clean |
