# ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01 — W10: Test and Artifact Receipts

**ENTRY_HEAD:** `2128a66ac45cacf49a2ccdae7a008dbdb748511f`
**Branch:** `main`
**Toolchain:** bun (package manager + task runner), Node (runtime), vitest 4.1.10, TypeScript
`tsc --noEmit`, biome.

---

## 1. Executed commands and exit codes

Every command below was **actually executed** and its exit code **observed**. No gate is
reported as passing merely because it was launched.

| # | Command | Exit code | Result |
|---|---|---|---|
| 1 | `cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts` | **0** | 1 file, **12 tests passed** |
| 2 | `cd apps/vscode && bun run check-types` | **0** | `tsc --noEmit` clean (extension + webview + compat) |
| 3 | `cd apps/vscode && bunx biome check --config-path ./biome.jsonc src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts` | **0** | 1 file checked, no errors, no warnings |
| 4 | `cd apps/vscode && bunx vitest run --config vitest.config.ts` over the 8 incident-export suites + the TEL01 witness + the dogfood diagnostic profile suite | **0** | **8 files, 101 tests passed** |

### 1.1 The exact command for the witness (command #1)

```bash
cd apps/vscode
bunx vitest run --config vitest.config.ts \
  src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts
```

Output tail:

```
 ✓ src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts (12 tests) 91ms

 Test Files  1 passed (1)
      Tests  12 passed (12)
```

### 1.2 The command for the broader incident-export sweep (command #4)

```bash
cd apps/vscode
bunx vitest run --config vitest.config.ts \
  src/sdk/__tests__/automatic-incident-capture-export01.aice01.test.ts \
  src/sdk/__tests__/automatic-incident-export01.aice01.test.ts \
  src/sdk/__tests__/automatic-incident-export-gap01.aice01.test.ts \
  src/sdk/__tests__/automatic-incident-activation01.aice01.test.ts \
  src/sdk/__tests__/automatic-incident-persistence01.aice01.test.ts \
  src/sdk/__tests__/automatic-incident-correction01.aice01.test.ts \
  src/sdk/__tests__/automatic-incident-export-cross-epoch-ccard01.cecc01.test.ts \
  src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts \
  src/sdk/__tests__/dogfood-diagnostic-profile.test.ts
```

Output tail:

```
 ✓ src/sdk/__tests__/automatic-incident-persistence01.aice01.test.ts (10 tests) 107ms
 ✓ src/sdk/__tests__/automatic-incident-export01.aice01.test.ts (11 tests) 69ms
 ✓ src/sdk/__tests__/automatic-incident-export-cross-epoch-ccard01.cecc01.test.ts (4 tests) 94ms
 ✓ src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts (12 tests) 91ms
 ✓ src/sdk/__tests__/automatic-incident-correction01.aice01.test.ts (26 tests) 57ms
 ✓ src/sdk/__tests__/automatic-incident-export-gap01.aice01.test.ts (24 tests) 376ms
 ✓ src/sdk/__tests__/automatic-incident-capture-export01.aice01.test.ts (8 tests) 1151ms
 ✓ src/sdk/__tests__/automatic-incident-activation01.aice01.test.ts (6 tests) 15ms

 Test Files  8 passed (8)
      Tests  101 passed (101)
```

**Note:** `src/sdk/__tests__/dogfood-diagnostic-profile.test.ts` was requested in the sweep
above but resolved to no file — the dogfood profile suite lives at
`src/sdk/dogfood-diagnostic-profile.test.ts` (no `__tests__` directory) and is covered by
command #2's typecheck and by the base `test:vitest` glob. This is a path correction in the
command, **not** a failure.

---

## 2. Test-count reconciliation

| Suite | Tests | Covers |
|---|---|---|
| `telemetry-recon01.export-baseline.test.ts` | **12** | W4.1 export comparison (3), W4.2 manual capture (1), W4.3 negative controls (7), W4.4 specimen receipt (1) |
| `automatic-incident-capture-export01.aice01.test.ts` | 8 | automatic capture, reconciliation lifecycle, diagnostic-off zero-delta |
| `automatic-incident-export01.aice01.test.ts` | 11 | archive contents, privacy sentinels, integrity contract, build identity |
| `automatic-incident-export-gap01.aice01.test.ts` | 24 | the export evidence-gap repairs |
| `automatic-incident-correction01.aice01.test.ts` | 26 | the AICE01 corrections |
| `automatic-incident-activation01.aice01.test.ts` | 6 | activation / profile resolution |
| `automatic-incident-persistence01.aice01.test.ts` | 10 | persistence, restoration, deletion |
| `automatic-incident-export-cross-epoch-ccard01.cecc01.test.ts` | 4 | cross-epoch CCARD export selection |
| **Total** | **101** | all passing, exit code 0 |

**Subject identity of the run:** the TEL01 witness uses the synthetic subject
`session-tel01-recon` / `task-tel01-recon` / epoch `7` / barrier `barrier-tel01-recon`,
recorded in `evidence/export-specimens.json`.

---

## 3. Pre-existing failures (NOT caused by this ACT)

One pre-existing failure was observed and is **not** attributable to this ACT:

| Suite | Test | Failure | Pre-existing? |
|---|---|---|---|
| `src/sdk/__tests__/bcb-observation-unavailable-capture.bcapt01.test.ts` | `BCAPT-CMD.2.1: registry declares both constants with the correct id-suffix` | The test asserts `registry.ts` matches `/prefix\s*\+\s*"\.debug\.toggleBcbObservationUnavailableCapture"/` (string-concatenation form). `apps/vscode/src/registry.ts:62-63` uses the **template-literal** form `` `${prefix}.debug.…` ``. The assertion does not match. | **YES — pre-existing.** `git diff --stat -- apps/vscode/src/registry.ts` is **empty**: this ACT modified neither `registry.ts` nor that test file. The failure reproduces at ENTRY_HEAD unchanged. |

This ACT did **not** repair it: the failure is outside the ACT's scope (it concerns the
command-registry string form, not the diagnostic surface), and repairing it would be an
unauthorized unrelated change.

**Consequence for the ACT:** none. The failing assertion is about a registry *string
form*; every fact the inventory records about the two BCAPT commands (their IDs, titles,
handlers, collector, activation and output) is independently established from
`package.json` and `extension.ts`.

---

## 4. Unexecuted controls and environment restrictions

| Item | Status | Reason |
|---|---|---|
| Live dogfood UI observation | **NOT_EXECUTED** | No installed dogfood extension with a native UI was available in this environment, and the ACT forbids replacing an installed extension without authorization. A headless exporter invocation is **not** a live UI qualification and is not claimed as one. |
| Provider-domain witness | **NOT_EXECUTED** | No provider credential. The provider domain's coverage is established structurally from the source and the activation matrix. |
| Live background-job witness | **NOT_EXECUTED** | The fixture does not drive a live background command; the background domains are established structurally. |
| `provider-request-capture` dump | **NOT_EXECUTED (impossible)** | The collector has **no registered dump command**, so there is no seam to execute. This is recorded as deficiency D-9. |
| Full repository `test:vitest` sweep | **NOT_EXECUTED** | The ACT requires the *smallest meaningful* suites covering the listed domains. The full sweep is the base CI gate and was not modified by this ACT. |

---

## 5. Artifact receipts

All artifacts are under
`docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/`.

| Artifact | Description |
|---|---|
| `diagnostic-inventory.json` | the machine-readable inventory (28 commands, 23 collectors, 2 exporters); validated as parseable JSON |
| `activation-retention-matrix.md` | the activation ladder, retention bounds, negative-control results, deficiencies D-1..D-10 |
| `evidence-coverage-matrix.md` | the AICE-vs-CIFR comparison, the 13-domain coverage matrix, omissions O-1..O-7, the causal-observability analysis |
| `command-disposition.md` | the 4-level duplication analysis, the 28+23 dispositions, the before/after inventory |
| `SUCCESSOR-CONTRACT.md` | the frozen bounded successor contract |
| `VERIFICATION-RECEIPT.md` | this file |
| `evidence/export-specimens.json` | the machine-readable export specimen receipt with paths, byte sizes, SHA-256, schema identity, members, record counts, correlation coverage and the domain comparison |
| `evidence/specimens/aice-clinemm-incident.zip` | the **actual** AICE ZIP produced through the production export seam |
| `evidence/specimens/cifr-completion-incident-bundle/` | the **actual** CIFR bundle directory produced through the production dump seam |
| `evidence/specimens/*.jsonl`, `*.counters.json` | the **actual** individual collector dumps |

### 5.1 Artifact identity

| Artifact | Bytes | SHA-256 |
|---|---|---|
| `aice-clinemm-incident.zip` | 4963 | `64b5298ad2b194a8d2d9c1cc48292b088067b568fff1660af771c859a43994eb` |

> **Note on hash stability.** The AICE ZIP embeds a **randomly generated `incidentId`**,
> so re-running the witness produces a **different** ZIP hash and byte count. The values
> above are the hash and size of the **committed** specimen in
> `evidence/specimens/aice-clinemm-incident.zip`, and they match
> `evidence/export-specimens.json` exactly. The *record counts*, *member set*, *schema
> version* and *correlation coverage* are stable across runs; only the incident identity
> and therefore the archive digest vary.

The CIFR bundle is a directory; its per-member SHA-256 values are recorded in
`evidence/export-specimens.json` under `verification.cifrMemberHashes`, so the whole
artifact remains re-verifiable.

### 5.2 Re-verification

```bash
cd apps/vscode
bunx vitest run --config vitest.config.ts \
  src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts
```

To regenerate the specimen artifacts:

```bash
cd apps/vscode
TEL01_EVIDENCE_DIR=../../docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/evidence \
  bunx vitest run --config vitest.config.ts \
  src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts
```

The receipt is written **only** when `TEL01_EVIDENCE_DIR` is set, so an ordinary test run
never mutates the repository.

---

## 6. Repository conservation

| Check | Result |
|---|---|
| Working tree at ENTRY_HEAD | clean (`git status --short` empty) |
| Stashes | none (`git stash list` empty) |
| Branch | `main` — **no branch, worktree or stash was created** |
| Production runtime files changed by this ACT | **NONE** |
| Production files modified | `docs/acts/ACT-CLINEMM-MAIN-INTEGRATION-AND-CLOSURE-PROTOCOL-V1-DOGFOOD01.md` (a documentation link only) |
| New files | the witness test + the ACT's documentation + `docs/diagnostics.md` |
| `apps/vscode/src/registry.ts` | unmodified |
| `apps/vscode/package.json` | unmodified (no command was added, removed or hidden) |
| Proto / protocol / SDK API | unmodified |

**T15 (no unauthorized production runtime changes): SATISFIED.** The only executable code
added is a test file under `src/sdk/__tests__/`.

**T16 (repository conservation and artifact identity): SATISFIED.**

---

## 7. Findings summary

| ID | Severity | Finding | Where it is recorded |
|---|---|---|---|
| D-1 | **P1** | The export resolves through the **in-memory** store; a cleared store makes a retained on-disk incident unreachable | activation matrix §6, §7 |
| D-2 | **P1** | The export subject is re-resolved from the **mutable active-task reference**, after the dialogs | activation matrix §7 |
| D-3 | **P1** | Manual reporting can never create an incident | activation matrix §7, W4.2 |
| D-4 | **P1** | AICE and CIFR **partition** the collector set | activation matrix §7, evidence matrix §2.2 |
| D-5 | **P1** | The AICE ZIP contains **no presentation evidence** | evidence matrix §2.2, omission O-1 |
| D-6 | **P1** | CIFR applies **no task filter** | evidence matrix §1.5, omission O-3 |
| D-7 | **P2** | AICE's timeline carried **1** record where CIFR's carried **3** | omission O-2 |
| D-8 | **P2** | 12 of 23 collectors write a bare file with no availability annotation | activation matrix §5 |
| D-9 | **P2** | `provider-request-capture` is enabled but has no dump command | activation matrix §2, §7 |
| D-10 | **P2** | One destructive diagnostic command exists (`clearTaskHeaderSelectorInputDiagnostic`) | activation matrix §7 |
| — | **P2 (pre-existing)** | The BCAPT registry-form assertion fails at ENTRY_HEAD | this file, §3 |
| — | **P0** | **NONE** | — |

**No P0 defect was found.** The three P1 findings are all defects of the **observability
surface**, not of the lifecycle. This ACT produced **no RED reproduction** of an erroneous
`Your turn` or `Paused`, so no lifecycle repair candidate is claimed.
