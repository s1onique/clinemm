# ACT-CLINEMM-OPD-02-C4-EXECUTABLE-CORRESPONDENCE-AND-NATIVE-CURRENT-CLOSURE-01

**Disposition: D2 — OPD02_C4_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED.**
Root NOT attested. No production delta. No existing formal-model delta. No TWL
delta. No dedicated testbed. No VSIX / packaging / install / live / push.

## 0. Admission, custody and frozen subject (W0)

- Observed `ENTRY_HEAD` = `8e6c6c28aec35904a0fa6953a9d2b3785cb3c9bf`,
  `ENTRY_TREE` = `2949cdb248338afaa9d7f4e32105a01d20948cac`, branch `main`,
  origin `git@github.com:s1onique/clinemm.git`, working tree CLEAN, no active
  Git operation marker (`MERGE`/`REBASE`/`CHERRY`/`BISECT`).
- Protected stash `stash@{0} … SEP01-baseline-vscode` PRESERVED. Four foreign
  / prunable worktrees PRESERVED (`acos-base-0f9`, `ci03-absence`, `ci03-red`,
  `wt-bjcc04c1`). No cross-checkout modification.
- Intervening integration `5dc3a6637..ENTRY_HEAD` classified by actual touched
  paths: two commits (`cacb9d620`, `8e6c6c28a`) adding three
  `ACT-CLINEMM-PRIVATE-TMP-R0-…-C5` evidence documents and modifying
  `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts`
  — an UNRELATED ACT. No OPD-02 production or witness path was touched.
- All ELEVEN frozen participant SHA-256 anchors re-verified byte-exact on the
  actual committed bytes (see `SHA256SUMS`).
- Toolchain: `~/.bun/bin/bun` = **1.4.4**; repo pin `packageManager: bun@1.4.4`.
  Homebrew Bun 1.3.14 NOT used.

### Pinned formal toolchain (established, W2a-2 prerequisite)

```
XDG_CACHE_HOME="$PWD/.opd02c4-scratch/xdg-cache" \
XDG_CONFIG_HOME="$PWD/.opd02c4-scratch/xdg-config" \
nix develop path:./tools/formal-verification --command \
  bash -c 'dafny --version; z3 --version; node --version'
```

Observed exactly the approved pins:

| tool | observed |
| --- | --- |
| dafny | `4.11.0` (`/nix/store/n51w75…-Dafny-4.11.0/bin/dafny`) |
| z3 | `4.16.0` (`/nix/store/0zi7hw…-z3-4.16.0/bin/z3`) |
| node | `v22.22.3` (`/nix/store/k1yy2d…-nodejs-22.22.3/bin/node`) |

Host Node v26 is NOT used as a substitute. No dependency was installed; the
flake (pinned nixpkgs `8c91a71d13451abc40eb9dae8910f972f979852f`) was reused
as-is and not modified.

**Authority limits observed and reported (not worked around):** the default Nix
fetcher cache `~/.cache/nix/fetcher-cache-v4.sqlite` is READ-ONLY in this
sandbox (`attempt to write a readonly database`), and a `/tmp` scratch path was
REFUSED by the host (`authority_not_established`). The writable XDG cache
therefore lived at a unique workspace-local scratch path
`$PWD/.opd02c4-scratch/`, which is EPHEMERAL and NOT committed.

## 1. C3 repair conserved; Q1–Q4 closed

### Q4 — frozen C3 witness re-executed on committed bytes

```
cd apps/vscode && ~/.bun/bin/bun x vitest run --config vitest.config.opd02c3.ts
```

`Test Files 1 passed (1)` / `Tests 6 passed (6)`.
Raw: `w2a1/c3-frozen-witness-raw.txt`.

### Q2 + Q3 — actual production wrapper and NON-LEGACY selected publication

New versioned witness
`apps/vscode/src/sdk/__tests__/opd02c4.executable-correspondence.witness.test.ts`
under its OWN new route `apps/vscode/vitest.config.opd02c4.ts`; the base route
gained exactly ONE bounded exclude entry. `9 passed (9)`.
Raw: `w2a1/c4-witness-raw.txt`.

- **Q2**: drives the ACTUAL production ingestion wrapper
  `recordModelBehaviorTrace` (not a replay of its component calls) over the
  module-level SINGLETON recorder whose `setSdkAbortCauseRecordProvider` is
  installed at module load, so record → retention → compiled-Elm resolver →
  tracker commit share ONE module instance. All five applied rows produced
  exactly 3 records and the exact read-back survived; for **W4-26** the
  read-back is the exact 68-character
  `twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum`
  (asserted NOT to be the `[STRING:<len>]` placeholder) with the coarse cause,
  exact detail, exact occurrence and a real committed seq where
  `pauseReason.seq === state.seq`. Negatives: an over-long NON-member still
  elides → `integrity_fault:unrecognized_producer_token`; a disabled recorder
  → 0 records, no minted cause.
- **Q3**: the NON-LEGACY path is driven with a real publication `seq`. Matched
  seq selects the committed reason with exact cause/detail/occurrence and the
  real header/panel formatters agree. Foreign/stale seq (−1, +1, +99) yields
  the TYPED `publication_identity_mismatch` fault with cause, detail and
  occurrence ALL ABSENT and `seq` equal to the SELECTED publication seq. An
  adverse control where only the reason's own seq drifted is likewise refused.
  The legacy fallback is conserved but shown non-qualifying for identity.
  **W4-15 vs W4-16** share `execution_stagnation_exhausted` yet differ in
  retained stop reason AND in BOTH real label and detail (W4-16 carries the
  reconnaissance label). **W4-25/26/27** share ONE coarse label while keeping
  three DISTINCT exact selected `stopReasonCode` values.

### Q1 — the false-GREEN fallback is non-qualifying; the strict successor refuses

New versioned successor
`tools/formal-verification/verification/opd02c4.strict-correspondence.ts`
IMPORTS the frozen C2 comparator (its bytes untouched) and EXECUTES its
`observeDetail`, so the defect is demonstrated on incumbent code.

`~/.bun/bin/bun tools/formal-verification/verification/opd02c4.strict-correspondence.ts`
→ exit 0, `FAILURES=0`, `ALL_PASS=true`. Raw:
`w2a1/q1-false-green-discriminator-raw.txt`.

On the CURRENT C3-repaired bytes, with NO ablation, a 74-character near-miss
(admitted token + `:extra`) is genuinely elided by the repaired sanitizer, and
the incumbent returns
`source=CLASSIFIER_PROJECTION:READBACK_ELIDED:[STRING:74]` with undefined
`sourceOccurrence` — a substitution classified
`NON_QUALIFYING_SUBSTITUTED_CLASSIFIER_AFTER_LOST_READBACK`. The C4
`observeDetailStrict` on the same row returns `status=REFUSED`,
`refusal=REQUIRED_READBACK_ELIDED:[STRING:74]`, with NO tag and NO source. The
valid conserved row is genuine GREEN on both (`tag=twl_control_plane`,
`source=BOUNDED_READBACK`, exact occurrence) and is not an elision placeholder.
**E9** preserved: `stagnation_reconnaissance` and `stagnation_recovery` are
read as distinct subtypes from the real retention, so coarse equality cannot
erase the subtype and a wrong required detail reaches the detail field.
