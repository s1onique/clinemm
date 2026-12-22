# ACT-CLINEMM-DHP-02 — Bidirectional semantic parity comparison (ClineMM <-> DSH)

Epic: EPIC-DHP — DeepSeek Harness Parity
Epistemic purpose: STATIC_SEMANTIC_COMPARISON
Mode: PINNED_SOURCE_ONLY / UPSTREAM_READ_ONLY / ADDITIVE_COMPARISON_AND_EVIDENCE

TERMINAL_DISPOSITION: **D2 DHP02_SEMANTIC_COMPARISON_PARTIAL**

## What this epoch establishes

A narrow, pin-bound semantic comparison layer over the frozen DHP-01 discovery
corpus. The comparison epoch is committed as canonical data
(`factory/inventories/harness-parity/dsh/semantic.dsh02.json`) and is validated
by a pure validator (`factory/scripts/harness-parity/validate-dsh02.ts`) with
RED/GREEN fixtures. The generated view is
`docs/upstream-parity/dhp-dsh-semantic.md` / `.csv` (deterministic; separate
from the DHP-01 discovery view, which is unchanged).

It proves **structural admissibility and source identity**. It does not prove
the truth of a source interpretation, and a schema-valid row is not a true
claim.

## Population and coverage

| Measure | Value |
|---|---|
| DHP-01 parent ids conserved | 109 (97 inherited CHP + 12 DSH-led) |
| DHP-02 additions | 0 |
| STATIC_REVIEWED | 3 |
| REVIEWED_UNRESOLVED | 1 |
| PENDING | 105 |

**Disposition is D2** because 105 of 109 inherited ids are unreviewed. The
reviewed subset is the smallest decision-useful set that establishes the
substrate end to end; the remainder is an exact, cohort-tagged queue, not a
labelled completion.

## Reviewed rows (source-anchored at both pins)

| ID | Cohort | Comparison | Scope | Why |
|---|---|---|---|---|
| `dsh.session.format.migration` | B | DSH_STRONGER | persisted session-artifact format versioning + adjacent migration chain | DSH compiles a codec/migration catalog (v0..v4) and refuses newer stored versions; ClineMM session artifacts are literal `version: 1` with only settings-level migrations at ENTRY |
| `dsh.agent.preset.registry` | E | DIFFERENT_SEMANTICS | what an agent preset is and what it may compose | DSH registers named YAML presets that mount scoped generations; ClineMM `ToolPresets` are fixed per-mode tool sets |
| `dsh.extensibility.profile.layers` | E | DIFFERENT_SEMANTICS | layered profile/configuration override composition | DSH composes ordered Cordis patch layers; ClineMM discovers/watches layered config+instruction files |
| `dsh.context.spill` | C | UNQUALIFIED (REVIEWED_UNRESOLVED) | bounding oversized tool results | DSH spill-policy contract established; ClineMM recoverable-address contract not established at ENTRY |

## Availability and evidence are recorded per side, independently

Every reviewed side carries its own availability, evidence strength, immutable
subject, and blob-identity-verified anchors. An unreviewed side is `UNKNOWN`
with `evidence: null` — never an absence and never a qualifying claim.

## What was NOT done (honest limits)

- No DSH code, CLI, service, test, plugin or installer was executed.
- No network operation, dependency install or upstream mutation.
- No LIVE / TEST_EXECUTED / REAL_PRODUCTION_SEAM / FORMAL_* evidence was awarded;
  the validator refuses those labels without a named inherited receipt.
- Adoption intent is `UNREVIEWED` on every row (validator `INTENT_GUARD`).
- DSH availability carried from DHP-01 is discovery accounting. Reviewed rows
  set `profile: null` and say so in `limitations`: no effective profile route
  was selected or evaluated.

## Pending queue (exact)

The 105 pending ids are enumerated with their cohort in the canonical sidecar
(`review.status = "PENDING"`). Cohort assignment used the actual contract, not
the DHP-01 discovery cohort. Counts by cohort:

| Cohort | Title |
|---|---|
| A | Completion, verification and execution accounting |
| B | Session lifecycle, durable admission/recovery, orchestration |
| C | Context and provider economics |
| D | Tools, editing, host authority and workspace |
| E | Trusted extensibility and configuration |
| F | Interfaces, workflow and observability |

Smallest reopen action for each pending row: read the selected DSH seam and the
ClineMM ENTRY counterpart, then add source-anchored evidence and a justification
to `semantic.dsh02.json` and re-run `dsh02-validate.ts` + `render-dsh02-matrix.ts`.

## Evidence files

- `subjects.json` — frozen subject identities and custody.
- `qualification.json` — executed commands, exit codes, results.
- `raw/dsh02-validator-receipt.json` — production validator output.
- `raw/harness-parity-tests.log` — full parity suite (115 pass, 0 fail).
- `raw/render-hashes-run1.txt`, `raw/render-hashes-run2.txt` — determinism.
- `raw/canonical-hashes.txt` — canonical + projection sha256.
- `raw/gate-repository-hygiene.log`, `raw/gate-extension-typecheck.log` — gates.
- `SHA256SUMS` — manifest of this evidence root.

NOT_LIVE / NO_DSH_RUNTIME_EXECUTION / NO_PRODUCT_DELTA / NO_PUSH_RELEASE_VSIX.
