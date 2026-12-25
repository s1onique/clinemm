# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-15 — STRICT EXECUTABLE CORRESPONDENCE AND CANONICAL CQ CLOSURE

**Terminal disposition (this quantum): D2 — QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED.**

W0 admission, W1a (hardened comparator + corruption controls) and W1b (deferred-F3
theorem + 85/85 conservation + real-seam re-execution) are COMPLETE and committed.
W2 (full families), W3 (per-module verify+audit + mutants), W4 (canonical gate
integration + native receipt) and W5 (CQ renewal) are NOT completed in this
quantum and are recorded below with exact reopen scope. `PRODUCTION_DELTA=NONE`.

## 1. W0 — admission and conservation

| Fact | Observed value |
| --- | --- |
| Admitted subject HEAD | `5d3b793eef7a71bf0dbef57dcffa8d3cc3b76dce` |
| Admitted subject tree | `4476dceb1fc62ae8f48c2c0bc4e916ba58fb2042` |
| Predecessor custody | matches the last accepted C14 final HEAD/tree |
| Branch / origin | `main` / `git@github.com:s1onique/clinemm.git` |
| Porcelain at admission | clean |
| Preserved stash | `stash@{0}: On main: SEP01-baseline-vscode` |
| Foreign worktrees | 4 prunable detached worktrees untouched |
| C14 evidence manifest | 11/11 entries `shasum -c` OK |
| Frozen runtime participants | `SdkController.ts` `93eb2095…`, `sdk-session-event-coordinator.ts` `33b276c0…`, `sdk-task-start-coordinator.ts` `8b051b1d…` — byte-exact |
| Frozen model/harness | `c10.composed-owner-lifecycle.dfy` `090c498e…`, `c13.harness.dfy` `6a8ded55…` — byte-exact |

Toolchain (pinned `nix develop path:./tools/formal-verification`, `XDG_CACHE_HOME`
redirected to a writable ACT-owned path because the default nix fetcher cache is
read-only): Dafny **4.11.0**, Z3 **4.16.0**, Node **v22.22.3**, npm 10.9.8,
bun 1.4.4 (runner).

## 2. W1a — comparator defects reproduced and repaired

The committed C14 comparator (`opd01c9c1c14.strict-correspondence.ts`) was
reproduced against the frozen C14 raw inputs (`c14-model-raw-run2.txt`,
`c14-f3-observed-postfix.json`):

| Input | Correct | C14 result |
| --- | --- | --- |
| Unchanged evidence | 85/85 PASS | PASS (exit 0) |
| Duplicate model field (wrong `phase` immediately before correct) | FAIL | **PASS (exit 0) — DEFECT** |
| Duplicate observed JSON row id (wrong row immediately before correct) | FAIL | **PASS (exit 0) — DEFECT** |

Both defects are parser defects (plain-object overwrite of a duplicate field;
`JSON.parse` collapsing a duplicate top-level key), not production violations.

**C15 hardened comparator** (`opd01c9c1c15.strict-correspondence.ts`):
- real recursive-descent tokenizer that rejects DUPLICATE JSON keys at EVERY
  level BEFORE materialisation (no `JSON.parse`, no regex pseudo-parser);
- rejects duplicate model row ids / duplicate model fields BEFORE insertion;
- rejects missing/extra/malformed/out-of-order rows and fields, type-invalid
  values, zero rows, and stale/wrong source-oracle identity (exec-receipt anchor);
- validates the declared roster independently of actual output;
- never counts two absent values as passed; classifies `stamp` explicit
  diagnostic-only.

**Corruption controls** (`opd01c9c1c15.comparator-controls.ts`) — 16/16 `allOk`,
real raw-input path and real exit statuses:

```
00-valid-baseline                 exit 0  (85/85 GREEN)
01-wrong-expected-value           exit 1
02-wrong-observed-value           exit 1
03-duplicate-model-field          exit 1  "duplicate model field"
04-duplicate-expected-row         exit 1  "duplicate model row id"
05-duplicate-observed-row         exit 4  "duplicate-json-key"
06-duplicate-observed-field       exit 4  "duplicate-json-key"
07-missing-model-row              exit 1
08-extra-observed-row             exit 1
09-missing-model-field            exit 1  "lacks declared field phase"
10-extra-model-field              exit 1
11-malformed-raw-json             exit 3  "malformed-json"
12-wrong-type                     exit 1  "type-invalid"
13-zero-rows                      exit 1  "missing observed row"
14-out-of-order-model-rows        exit 1  "model row order mismatch"
15-stale-source-identity          exit 1  "stale/wrong source identity"
```

## 3. W1b — deferred-F3 theorem and 85/85 conservation

**Versioned C15 harness** (`opd01c9c1c15.harness.dfy`):
- conserves the ten C13 corrected rows and the five C14 F3 rows
  BYTE-IDENTICALLY;
- preserves `F3_GenuineAdmittedProgresses` as the SEPARATE immediate-settlement
  (`ITerminal5`) case;
- adds **`F3_GenuineAdmittedDefers`** — the directly corresponding verified
  theorem for the admitted DEFERRED branch actually emitted, over the SAME
  composed transition the executable row uses
  (`ComposedStep10 -> I7 -> I6 -> IDeposit5(F3GenuineDeferredObs())`): accepted
  occurrence `Admits(YesRun(1))`, marker bound+interrupted at generation 2 and
  occurrence `YesRun(1)`, effective count unchanged (0), truthful
  `TStreaming`/phase `Streaming`, cause `Unavailable` conserved, and
  owner/pending/generation/displaced/stamp/running/translator all conserved.
  The source branch/premise map is documented explicitly in the lemma header.

Evidence:
- `dafny verify` — **24 verified, 0 errors**;
- `dafny build --target:js` exit 0, `node` exit 0, 15 rows emitted;
- `diff` of the fresh C15 model raw vs the frozen C14 baseline raw — **EMPTY**
  (`c15-model-raw.txt` sha256 `e3eb4dda…`);
- ten C11 rows sha256 `c1b3ddb2d1a6f8788e87e30e9286d9e1c80b30e473694f59dba5a0918578d08c`
  (matches the frozen C13 expected-rows hash);
- C15 strict comparison on the fresh model raw + frozen observed —
  **5 rows / 85 compared / 85 passed / green, exit 0**;
- F3 real-seam re-execution on the C15 route (incumbent C11 witness
  `vitest.config.opd01c9c1c11.ts`) VITEST_EXIT=0 (1 passed, 65 skipped); fresh
  `OPD01C9C1C14_F3_OBSERVED` sha256
  `e9886b525d8dcbf56f0c3e82fa2331579e2be71889beafc44042cba8674974a9`,
  byte-identical to the frozen C14 observed; C15 strict comparison on the FRESH
  model raw + FRESH real-seam observed — **5/85/85 GREEN, exit 0**.

## 4. Not executed in this quantum (exact reopen scope)

* **W2** — remaining families F1/F4/F5/F6/P1 real executable correspondence and
  the frozen 19-marker semantic/metadata map; the actual field comparison of the
  ten historical C11 rows on the final route.
* **W3** — fresh per-module transitive `dafny verify` + `dafny audit` on the
  final candidate bytes, compiled oracle artifact receipt, affected semantic
  mutant roster and corruption controls through the final admitted comparator.
* **W4** — canonical OPD integration (`gate/kernels.ts::OPD_TARGET`, witness
  roster, source-admission, versioned manifest, AFV route) and the native scoped
  gate receipt (`OPD_QUALIFICATION_VERDICT=PASS`).
* **W5** — selective CQ renewal on the final clean candidate (affected bound
  subjects CURRENT, unchanged mandatory policy/cohort 11/11, native OPD UNBOUND
  reported separately).
* **W6** — targeted lint/format, `git diff --check`, repository-hygiene,
  extension-typecheck host gates on the final committed subject; evidence
  manifest and terminal settlement.

## 5. Production delta

`PRODUCTION_DELTA=NONE`. The committed delta touches ONLY qualification-only
files (the three new C15 files and this evidence directory). No runtime, Elm,
schema, feature, dependency or architecture change; no testbed; no VSIX.

`ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED`,
`LIVE_QUALIFICATION=PENDING_OPERATOR`.
