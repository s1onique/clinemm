# ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01

> Status: CLOSED (RECON_COMPLETE_LIVE_UI_PENDING)
> Owner: EPIC-CLINEMM-TELEMETRY-CONSOLIDATION-AND-LIFECYCLE-RELIABILITY
> Item: TEL-01
> Entry head: `2128a66ac45cacf49a2ccdae7a008dbdb748511f` (branch `main`)

## Mission

Reconnaissance and executable evidence acquisition over ClineMM's diagnostic surface,
before the unified local-first **Flight Recorder** is implemented.

The deliverable is **executable evidence of what ClineMM can capture today** — not a
documentation inventory. The question is not "what collectors exist" but "what can the
operator actually establish from the artifact the task-header bug button produces when a
task wrongly shows `Your turn` or `Paused`".

## What was established

| Finding | Evidence |
|---|---|
| The diagnostic surface is **28 Command Palette commands** (19 dump, 6 toggle, 1 clear, 2 incident-operator), backed by **23 distinct collectors** and **2 aggregate exporters**. | `docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/diagnostic-inventory.json` |
| The **bug button does not capture**. It exports an incident the automatic capture already retained; with no retained incident it reports `no_incident` and writes nothing. | Executable control W4.2 |
| The export subject is the **mutable active task**, re-resolved **after** the dialogs. | Source: `apps/vscode/src/core/controller/ui/reportTaskProblem.ts:66` |
| The export resolves through the **in-memory** store, so a lifecycle clear makes a retained on-disk incident unreachable. | Executable control W4.3 |
| **AICE and CIFR partition the collector set.** The AICE ZIP carries no presentation evidence; the CIFR bundle carries no build-identity or privacy-exclusion contract and applies **no task filter**. | `evidence-coverage-matrix.md` §1.2–§1.5 |
| From **one** incident bundle the operator can establish the SDK-execution, completion-barrier, state-authority and state-commitment domains — and **nothing** about the provider, task lifecycle, background execution, continuation delivery, host ownership or performance. | `evidence-coverage-matrix.md` §2.2 |
| **Twelve** of the 23 collectors write a bare file with no availability annotation, so an empty dump is not attributable. | `activation-retention-matrix.md` §5 |
| Exactly **four** commands are demonstrably redundant (their records the CIFR bundle re-serializes from the same recorder read API). **No collector** is redundant. | `command-disposition.md` §1.1, §3 |

## Executable evidence

`apps/vscode/src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts` — 12 tests,
all passing. It drives the **real** production capture and export seams and produces the
**actual** artifacts compared in the receipt.

| Gate | Exit code |
|---|---|
| `bunx vitest run --config vitest.config.ts src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts` | **0** (12 tests) |
| `bun run check-types` | **0** |
| `bunx biome check --config-path ./biome.jsonc <witness>` | **0** |
| 8-suite incident-export sweep (AICE01 capture/export/gap/activation/persistence/correction + cross-epoch CCARD + the TEL01 witness) | **0** (101 tests) |

One **pre-existing** failure (`bcapt01.test.ts` BCAPT-CMD.2.1) reproduces at ENTRY_HEAD
unchanged: the test asserts a string-concatenation form in `apps/vscode/src/registry.ts`
while the registry uses a template literal. Neither file was touched by this ACT.

## Evidence classification

`SYNTHETIC_REAL` — the stimuli are synthetic (records injected directly into the
production capture APIs) while the capture, selection, serialization and persistence
boundaries under test are the real production ones.

**Live dogfood UI observation: `NOT_EXECUTED`.** No installed dogfood extension with a
native UI was available, and replacing an installed extension was not authorized. A
headless exporter invocation is **not** a live UI qualification and is not claimed as one.

## Deliverables

| Deliverable | Path |
|---|---|
| Machine-readable diagnostic inventory | `docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/diagnostic-inventory.json` |
| Activation and retention matrix | `docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/activation-retention-matrix.md` |
| AICE/CIFR comparison, export specimens, coverage matrix | `docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/evidence-coverage-matrix.md` |
| Diagnostic command disposition table | `docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/command-disposition.md` |
| Canonical operator documentation | `docs/diagnostics.md` |
| Bounded successor contract | `docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/SUCCESSOR-CONTRACT.md` |
| Test and artifact receipts | `docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/VERIFICATION-RECEIPT.md` |
| Executable witnesses | `apps/vscode/src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts` |

## Successor

**ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01**, bounded by the six deltas in
`SUCCESSOR-CONTRACT.md`. The smallest necessary production delta is: capture at the
command boundary before any dialog with a frozen subject; resolve through the persisted
store; union the CIFR membership into the existing AICE bundle; scope selection to the
subject and report exclusions; two Command Palette entries with all 28 existing IDs hidden
but callable; and per-collector availability annotations.

**No RED reproduction of an erroneous `Your turn` or `Paused` was produced.** The three P1
findings are defects of the *observability surface*, not of the lifecycle. Nothing in this
ACT may be read as claiming the lifecycle is or is not defective.
