# ACT-CLINEMM-VTK03-NORMALIZATION-CAMPAIGN-BUN-MODULE-CACHE-REPAIR-01

**TERMINAL_DISPOSITION: D2 — VTK03_NORMALIZATION_CAMPAIGN_REPAIR_PARTIAL**

The bounded harness repair is qualified (RED reproduced, GREEN 3/3 with the
unchanged oracle/corpus, ablation RED, and `PASS [11b.normalization]` recorded
inside the real full adversarial gate). The affected obligation — the
production-adapter normalization campaign — is repaired and now succeeds in the
real gate. The COMPLETE adversarial verdict is nevertheless NOT PASS: the gate
terminates further downstream at an unrelated boundary
(`TOCA_EXTERNAL_GATE_EXECUTION`), and dogfood packaging is blocked by a second
unrelated boundary (a read-only `~/.elm` in this sandbox). Neither was weakened
or repaired here.

## Entry custody

| Field | Value |
| --- | --- |
| Checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Origin | `git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| ENTRY_HEAD | `960b32320a047018237bcbf9b7c27ab3d7a6ac68` |
| ENTRY_TREE | `194ceab1f92b5eccac6a007370be4da50db3e0a3` |
| Tracked dirt at entry | none (`git status --short` empty) |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved, untouched |
| Pre-existing worktrees | 4 prunable detached worktrees under `/private/tmp` — untouched |

## The defect and its cause

`tools/formal-verification/verification/vtk03.normalization-mutants.ts` created
ONE fresh temp directory, then for each mutant wrote its file and immediately
`import()`ed it. Bun (<= 1.4.2) caches a directory's ENTRIES on the first module
import from that directory when the path is reached through a SYMLINK — macOS
`/tmp` -> `/private/tmp`, and a nix-shell `TMPDIR` below it. A module written
into that directory AFTER the first import is never found, so `import()` throws
`Cannot find module '<dir>/N02-....ts'`. The campaign aborted on an
INFRASTRUCTURE exception before reporting the disposition of N02 and N03.

Upstream: https://github.com/oven-sh/bun/issues/44225 (fixed on main, first
release 1.4.3; the affected runtime here is Bun 1.3.14).

## W1 — RED and causal discriminator

Probe: `probe/bun-module-cache-probe.ts` (asserts module EXISTENCE and realpath
before each import; unique temp dir; normal cleanup).

| TMPDIR | mode | result |
| --- | --- | --- |
| `/tmp` (symlink -> `/private/tmp`) | sequential create->import | **RED** `resolved=1/3`, `Cannot find module '/private/tmp/vtk03-norm-probe-.../N02.ts' from ''` |
| `/tmp` (symlink) | materialize-all then import | **GREEN** `resolved=3/3` |
| `/private/tmp/nix-shell.probe` (real path) | sequential | GREEN 3/3 |
| `/private/tmp/nix-shell.probe` (real path) | materialize-all | GREEN 3/3 |

The real-path GREEN in sequential mode FALSIFIES the pathname-only hypothesis
and isolates the SYMLINKED-directory entry cache as the mechanism.

**ACTUAL unmodified campaign** under `TMPDIR=/tmp` + Bun 1.3.14
(`receipts/W1-actual-campaign-TMPDIR-tmp-RED.txt`):

```
  PASS  NORMALIZATION_MUTANT N01-COMMITTED-RENEWALS-ALWAYS-ZERO=REJECTED_BY_CORPUS (47/4056 ...)
error: Cannot find module '/private/tmp/vtk03-norm-iwVkZw/N02-EXHAUSTION-COMPARISON-REVERSED.ts' from ''
Bun v1.3.14 (macOS arm64)
campaign_exit=1
```

This reproduces the operator's historical failure verbatim (same mutant, same
error shape, same exit).

## W2 — Bounded repair, necessity and ablation

Repair (the ONLY production change): the single loop became two phases —
phase 1 validates every anchor and MATERIALIZES every valid mutant into the one
fresh `mkdtemp` directory; phase 2, only after all writes are complete, IMPORTS
and EVALUATES each mutant once, in the same order, over the same corpus, with
the same oracle and the same acceptance condition. No new dependency, resolver
subsystem, subprocess or policy change.

- GREEN (corrected, `TMPDIR=/tmp`, Bun 1.3.14):
  `NORMALIZATION_CAMPAIGN mutants=3 rejected=3 not_rejected=0`, exit 0, repeated
  3x — N01 47/4056, N02 308/4056, N03 8/4056 divergences.
- ABLATION (disposable copy of the original interleaved ordering, same runtime):
  identical `Cannot find module '.../N02-EXHAUSTION-COMPARISON-REVERSED.ts'`,
  exit 1. Copy deleted; no ablation residue in the subject.

## W3 — Qualification

Regression: `tools/formal-verification/verification/vtk03.normalization-materialization.test.ts`
— 3 pass / 0 fail / 13 expect, Bun 1.3.14. It asserts the positive control
unconditionally, records the historical RED shape without a deliberately failing
default test, and runs the ACTUAL campaign under a symlinked TMPDIR requiring
the exact 3 mandatory identities, all `REJECTED_BY_CORPUS`, `not_rejected=0`,
and the conserved 4,056-case corpus.

**Full adversarial gate** — the exact command the dogfood builder invokes:

```
nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial
```

executed on the committed subject with Bun 1.3.14 first on PATH:

```
  PASS  [11b.normalization] NORMALIZATION_CAMPAIGN mutants=3 rejected=3 not_rejected=0
  …
  FAIL  TOCA_EXTERNAL_GATE_EXECUTION: gate 'correspondence' exited 1; a child PASS string cannot override a failed exit:
        FAILURE=PROTOCOL: TOCA_C4_C03_RESULT block missing
        FAILURE=ROSTER: missing scenario block SCN_C01_GENERATION_FENCE
        FAILURE=ROSTER: missing scenario block SCN_C03_INTERVENTION_PUBLICATION
        FAILURE=ROSTER: missing scenario block SCN_C03_NEW_EPISODE_ADMITS
QUALIFICATION_VERDICT=FAIL
  boundary=TOCA_EXTERNAL_GATE_EXECUTION
```

67 PASS lines, zero normalization/DIFFERENTIAL/VERIFICATION failures. The
gate's own normalization obligation is satisfied; the gate fails further
downstream at a TOCA correspondence roster boundary that this ACT did not touch
and must not repair.

Two earlier gate attempts are preserved as evidence of ENVIRONMENT, not of
source defects:
- attempt 1 (`...attempt1-differential-color-env-FAIL.log`): `boundary=DIFFERENTIAL`,
  `PRODUCTION case population for '(flat)' is 512, expected 504`. The untouched
  driver `differential.ts` emits exactly 504 rows; this sandbox exports BOTH
  `FORCE_COLOR=1` and `NO_COLOR=0`, so Bun emits a multi-line stderr warning
  that the gate concatenates into the case stream (504 + 8 = 512).
- attempt 3 (`...attempt3-sandbox-tmpdir-TRANSLATION-FAIL.log`): the detached
  process inherited a per-command sandbox TMPDIR that was deleted when the
  launching shell exited, so the gate's own model file vanished.

### Dogfood packaging outcome

`python3 scripts/build-dogfood-vsix.py` on the clean committed subject exited 2
at the Elm kernel stage inside the disposable worktree:
`elm: /Volumes/UserData/Users/chistyakov/.elm/0.19.2/packages/lock: openFdAt:
permission denied (Operation not permitted)` — `~/.elm` is read-only in this
sandbox (`touch ~/.elm/0.19.2/packages-writetest` -> Operation not permitted).
`build_elm_kernel` (line 3091) runs BEFORE `run_vtk_formal_qualification`
(line 3109), so packaging never reached the VTK stage. No VSIX was produced.

## Conservation and diagnostics

- Production policy diff: NONE. The renewal decision, oracle, corpus, anchors,
  frozen contracts, generated models, Dafny proof obligations, gate conditions,
  work-ledger semantics, dogfood activation policy and HAA-04 are untouched.
- Mutant identities/anchors/corpus conserved: N01, N02, N03 with the identical
  `from`/`to` anchors and the identical 4,056-case enumeration
  (13 × 13 × 3 × 2 × 2 × 2).
- Source/declaration conservation, frozen contracts, deterministic regeneration,
  generated-image integrity, coverage, `dafny audit` (0 findings) and
  `dafny verify` (per-declaration coverage) all PASS in the gate run.
- Repository hygiene: PASS (exit 0; 23,965 tracked paths, 0 ephemeral fixtures,
  0 non-portable paths).
- Biome on the two changed files: only the 2 PRE-EXISTING baseline diagnostics
  on `vtk03.normalization-mutants.ts` (organizeImports line 11 + format),
  confirmed identical on a HEAD copy; ZERO ACT-owned diagnostics.

## Identity

| Field | Value |
| --- | --- |
| SUBJECT_HEAD | `a5218db48926462cb4ebd42b8543126083b0de8c` |
| SUBJECT_TREE | `8bab54b1df15caef1caa6b56da7c1a0b5824840d` |
| Subject delta | `vtk03.normalization-mutants.ts` (+29/-1), new regression test (189 lines) |
| VSIX_INSTALL | NOT_AUTHORIZED |
| LIVE_QUALIFICATION | NOT_EXECUTED |
| PUSH | NOT_PERFORMED |
| HAA04_SCOPE | UNCHANGED |

## Next single step

Re-run the canonical dogfood build on this subject in an environment whose
`~/.elm` is writable and whose gate environment does not set `NO_COLOR` together
with `FORCE_COLOR`; the remaining `TOCA_EXTERNAL_GATE_EXECUTION` correspondence
roster boundary (missing `SCN_C01_GENERATION_FENCE`,
`SCN_C03_INTERVENTION_PUBLICATION`, `SCN_C03_NEW_EPISODE_ADMITS`,
`TOCA_C4_C03_RESULT`) belongs to the TOCA correspondence gate and needs its own
authorized ACT.
