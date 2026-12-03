# ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — Amendment A: W0 Conservation

**Work item:** `W0-CONSERVATION`
**Terminal disposition of the amendment:** `NATIVE_EFFORT_QUALIFIED_ORIGINAL_INCIDENT_UNRESOLVED`
**Authorization:** `C1: GO` (Amendment A — evidence computation and claim scope correction)
**Production mutation:** FORBIDDEN
**Additional live provider requests:** ZERO

## 1. ENTRY_HEAD discovery

| Identity | Value |
|---|---|
| ENTRY_HEAD | `d69a756347f2589cbb4fc10fbd614c5c68fc1139` |
| Branch | `main` |
| Entry commit subject | `ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01: bind the exact subject identity to the evidence` |
| Entry commit date | `2026-12-03 12:51:58 +0300` |
| Worktree status at ENTRY_HEAD | clean (`git status --porcelain=v1` → empty) |
| Predecessor ACT ENTRY_HEAD (conserved) | `31c1b59a614464e8951fe3f48c8f05a29cb791a1` |
| Predecessor ACT SUBJECT_HEAD (conserved) | `2b416aa1dae48a342d5cd2215eb9405d9bcb1a10` |

ENTRY_HEAD is the commit on `main` at which this amendment began. It is a
descendant of every head recorded by the predecessor ACT, so the qualified
subject is conserved by ancestry:

```text
d69a75634 (ENTRY_HEAD, this amendment)
 └─ 1aca4ce32 FWL: regenerate the ledger board projection for MM-RG-01
     └─ 7420a8113 FWL: record MM-RG-01 MiniMax reasoning-governance qualification
         └─ 6a446d3c9 ACT-...: canonical ACT record + terminal evidence set
             └─ 2b416aa1d ACT-...: wire qualification + live evidence (no production change)
                 └─ 31c1b59a6 (predecessor ACT ENTRY_HEAD)
```

## 2. Repository authority

| Property | Value |
|---|---|
| Authority mode | `LEDGER_AUTHORITATIVE` (declared in `AGENTS.md`; the canonical ledger is the sole mutable engineering-state authority) |
| Ledger root | `.leamas/ledger` |
| Ledger CLI | `/usr/local/bin/leamas`, version `0.1.0+dev.2b8587fa8d6f.20261130T235101Z` (commit `2b8587fa8d6feee28bcbe6223ac9e70102d22acf`) |
| Ledger CLI SHA-256 | `9daee00f8a9af86de110a09d84104ca68d3c0f613fb3b456d6c7de1d86a79ec6` |
| Ledger state at ENTRY_HEAD | 23 epics, 110 work items, 348 ACT records, 466 evidence references, 101 unfinished obligations |
| `leamas ledger validate` at ENTRY_HEAD | **PASSED** |
| Legacy Markdown board | `.factory/epic-board.md` and `.factory/epics/*.md` are RETIRED from the working tree — cold historical archive in Git history. NOT reintroduced, NOT rewritten. |
| Generated projection | `.factory/generated/ledger-board.md` is a read-only projection; never hand-edited |
| Canonical ACT documents | `.factory/acts/` only. `factory/acts/` is forbidden and was not created. |

## 3. Scope freeze — what this amendment does NOT reopen

The following are explicitly NOT reopened by Amendment A:

- The MiniMax adapter / provider capability architecture.
- The Qwen PCK (precompaction-knowledge-checkpoint) behaviour.
- TWL (turn-level / telemetry) semantics.
- The native-effort wire qualification itself (it remains accepted — see W3).

No production source file is modified by this amendment. The production source
delta is **NONE**.

## 4. Frozen-evidence preservation (PRESERVED)

Every artifact of the predecessor ACT's evidence directory is **PRESERVED
byte-for-byte**. The predecessor's own `SHA256SUMS` manifest still verifies
(`shasum -a 256 -c SHA256SUMS` → 12 × `OK`, 0 × `FAILED`).

Pre-amendment SHA-256 of every frozen artifact (recorded before any write of
this amendment):

| Artifact | SHA-256 (pre-amendment) |
|---|---|
| `SHA256SUMS` | `60ceff7f28ffba8ed89b995b02a56446236947e26855406b5c1b5dd2948b1a65` |
| `comparison.json` | `f88f4499d7abd9e384a3c85f928ffe0ddc0bae154dea3cc3df1921ea0d029208` |
| `context-scale-live-results-summary.json` | `737115cead308cd7e5a65dd9d487dad0214b6d76b84a3afaf7f1651145deeef4` |
| `context-scale-live-results.jsonl` | `d7d2f2638b96b220ccac70357ecee40c396ac2e4755064e4426ac5ac86f263a0` |
| `exact-head-live-results-summary.json` | `d7376cf5aa19e6bf11efeff2434eb7b338417fcbadd4f2267f596680dd172459` |
| `exact-head-live-results.jsonl` | `9bcaf307a5c5a6f3e923e4ad0f68f77f9d360c675a0eac26edb09b8527292d11` |
| `exit-report.md` | `4f72ec0cb5fe53cb7c7e1b7d14acf9b85a33cfe70a6ca0984b3a81a901539805` |
| `live-results-summary.json` | `ae9f09dec2961ed81ee1cff4ced06e52f60d0d33992285a32229c9144e7be0a7` |
| `live-results.jsonl` | `75dae7ec2f2b8274031b5a90653ba2e7fdf8159e55889442508b0f61e1166730` |
| `pilot-live-results.jsonl` | `1761a536d6d6f54edc9307a2cec2f20fde3669a7140cbd801d15276772aee37f` |
| `recon.md` | `56d7f0deb98b7bcafb04c3bbde22cb1e0afaa1ea6c13064f2b52afd9982f05cd` |
| `subject-identity.md` | `78561d9466485c5bbabbd6b07661fd6121f125ece24a4baa17717a7a4c1ad174` |
| `verification.md` | `d3866616564b930017eea7ffbd3c22528f2468173566596dafa5e7c9c0ea7aa3` |

The raw receipts that this amendment uses as deterministic regression fixtures
(`live-results.jsonl`, `context-scale-live-results.jsonl`,
`exact-head-live-results.jsonl`, `pilot-live-results.jsonl`) are **read-only
fixtures**: they are read, never rewritten, and their digests above are
re-verified after the amendment completes.

**Corrected results are published ADDITIVELY.** Every corrected summary,
report and ledger record produced by this amendment lives under
`.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/`
or in the canonical ledger. No superseded quantitative artifact is silently
rewritten; the superseded quantitative claims are marked as superseded through
the canonical ledger mechanism (see W4).
