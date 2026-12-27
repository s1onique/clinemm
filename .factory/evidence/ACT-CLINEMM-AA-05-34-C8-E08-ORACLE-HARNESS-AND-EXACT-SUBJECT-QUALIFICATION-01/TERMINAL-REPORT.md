# ACT-CLINEMM-AA-05-34-C8 — TERMINAL REPORT

ACT: `ACT-CLINEMM-AA-05-34-C8-E08-ORACLE-HARNESS-AND-EXACT-SUBJECT-QUALIFICATION-01`
Short ID: AA-05-34-C8 — Epic AA — Date 2026-12-28
Predecessor: AA-05-34-C7 (D2). Disposition claimed here: **D1-S** (bounded C8 source qualification only).

`PRODUCTION_DELTA=NONE` · `CORPUS_DELTA=NONE` · `FORMAL_MODEL_DELTA=NONE` · `HARNESS_DELTA=E08_ONLY`
Evidence class: SYNTHETIC_REAL. `LIVE=NOT_OBSERVED` · installed artifact UNBOUND · `WAIT_REDUCTION=NOT_MEASURED`.

## 1. Custody, subject, frozen anchors

| Fact | Value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| ENTRY HEAD / tree | `78f461992e039a68bc02e62a4b45a96db19e027c` / `4b19dcf3dbc0c0a816672fb2372489594eb51919` |
| QUALIFYING_HEAD / tree | `21d4e0497de87839e22951f365698cc67adc4543` / `1d10d59242c4078fceae2c9abcc276a4c016d13e` |
| Tracked dirt at admission | none (`git status --short` empty) |
| In-progress Git operations | none |
| Protected stashes preserved | `stash@{0}` daf01-wip, `stash@{1}` WIP on main b2bf0c6c1 |
| Foreign worktrees | preserved, untouched |

Frozen trust anchors re-verified by SHA-256 of exact file bytes:

| Artifact | SHA-256 | Verdict |
| --- | --- | --- |
| AA-05-34 108-row ledger (C2 `w0/frozen-AA05-34-workload-ledger-108.json`, 196249 B) | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` | MATCH |
| AA-05-33 103-row prefix ledger | `ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d` | MATCH |
| `aa0534c4.dafny-readiness-and-effective-projection.dfy` | `389272f60dbac155d871367f85db99deed1a258d97253893c0b4cd2944e56157` | MATCH (unchanged) |
| `aa0534c5.correspondence-adapter.dfy` | `12e67f978a2fb8813376172a9ef68cdef21d3c2d970185e3130075cbac619ac9` | MATCH (unchanged) |
| `aa0534c5.correspondence-harness.dfy` | `064ea0d7031d3894621efc6b14fcdf766f6d10c7678db176c23228957148e28d` | MATCH (unchanged) |
| `aa0534c6.strict-comparator.ts` | `e64ef0063d6ac2ec98b9101e9e91b497ed072a16cf15154cfb1c1917d501c3aa` | MATCH (unchanged) |
| C5 oracle rows = C7 fresh compiled output | `03cbeaddd80a88082018229237599700caa809400b39ef6852a13e256e123a22` | MATCH (unchanged) |
| C7 historical DNE_RUNTIME envelope | `1b2d81c34e3fe4f5fe3945e2a5f0556c85313f182d1bbad0043dc3d7e1d312f2` | MATCH (unchanged) |

Drift from the historical C7 subject `3473af86ac0ed9dc672cad43a889f380534a6a7f` to ENTRY was
`c1f3f30cb` (C7 TS2353 test typing repair) and `78f461992` (MPS-03 docs/skills). All six C7
subject production modules and the helper/discriminator carry the same bytes as the C7 manifest;
only the C7 capture-test path was newly superseded here by the explicit E08 fixture edit (below).

## 2. Changed / new executable subject (QUALIFYING_HEAD)

| Path | Change | SHA-256 |
| --- | --- | --- |
| `tools/formal-verification/verification/aa0534c8.correspondence-harness.dfy` | NEW — versioned harness, `HARNESS_DELTA=E08_ONLY` (not a new model) | `868c33f561d92b09f41479c261fe227bb5325e72e272feeeb504fde54d34780b` |
| `apps/vscode/src/sdk/aa0534c8.e08-native-receiving-exit.discriminator.test.ts` | NEW — test-only E08 native exit discriminator | `15a54e29997eec0be19934d869acbf828071a915424b6820265fcdd1208b63f5` |
| `apps/vscode/src/sdk/aa0534c5.runtime-panel-capture.test.ts` | E08 fixture exit made explicit (`createInertTerminalManager(1)`) | `5a921d84d9d57d0796e09ed57dd2f142e565dcc0483bfa5b46e61c88dc8d216c` |

Diff of `aa0534c8.correspondence-harness.dfy` against the frozen C5 harness contains ONLY the
version header comment and the E08 block: the hard-coded `readiness=ABSENT|reason=ABSENT`
emission is replaced by the existing model-derived emitter

```
EmitProjC5("E08", "dafny", HostLabel(), C5FromC4(DE_Unestablished),
  BoundRecord("dafny", true, "ee:7"), HostState(), 2000);
```

The include, adapter, functions, key roster/order, line grammar `AA0534C5_W3|` and the oracle
semantics of the other 46 cases are unchanged.

## 3. W1a — E08 native receiving outcome (real seam, SYNTHETIC_REAL)

New witness drives the ACTUAL receiving seam (`createVscodeExtraTools` → `run_commands` → the
native terminal receiving branch of `vscode-run-commands-tool.ts`), inert terminal, C7
call-through attempt observer, independently accepted host-positive `dafny` setup.

| Case | Observed |
| --- | --- |
| EXIT_1 (explicit exit code 1) | native failure (`success:false`, `error: Command exited with code 1`), exactly ONE dafny readiness diagnostic `readiness=UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED`, no positive leak, attempts Δ0, starts Δ0 |
| EXIT_0 (same fact setup) | success, NO additive readiness diagnostic, observed tokens `ABSENT` / `ABSENT`, attempts Δ0, starts Δ0 |

Witness file: `w1-e08/w1a-e08-exit-discriminator.json` · job `cmd_my6hli8gzr2ffym6` (2/2 pass).

## 4. W2a — fresh runtime capture bound to the committed subject

| Fact | Value |
| --- | --- |
| runId | `aa0534c8-dne-run-2026-12-28t01` |
| invocationId | `aa0534c8-inv-dne-2026-12-28t01` |
| panel / rows | `DNE_RUNTIME` / 47 |
| Capture job | `cmd_my6hs8b6cq8pjl3r` (exit 0) |
| Origination | transient exclusive-create (`wx`) at C7 `w1-observer/envelopes/DNE_RUNTIME/envelope-aa0534c8-dne-run-2026-12-28t01.json` |
| Destination | `w2-capture/envelope-aa0534c8-dne-run-2026-12-28t01.json` (moved byte-identically) |
| Envelope SHA-256 | `cddf05ea16e168262c5f48f73dbae71985a1e2ec28f174a33d53ef72bff295ab` |
| C7 inventory after move | restored — only the C7 envelope remains under that root |

Manifests written from pre-declared intent before the run: `w2-capture/capture-context-manifest.json`,
`w2-capture/manifest-c8-expected-comparator.json`, `w2-capture/receipt-c8-comparator.json`
(9-path subject map built from the committed Git blobs of QUALIFYING_HEAD, verified against the
working-tree files). Envelope E08 row: `readiness=UNKNOWN|reason=EFFECTIVE_CONTEXT_UNESTABLISHED|attempts=0|starts=0`.

## 5. W2b — fresh verify / audit / compiled oracle

| Observation | Result | Job |
| --- | --- | --- |
| `dafny verify aa0534c8.correspondence-harness.dfy` | exit 0 — `Dafny program verifier finished with 5 verified, 0 errors` | `cmd_my6htokakbmhrb1r` |
| `dafny audit aa0534c8.correspondence-harness.dfy` | exit 0 — `Dafny auditor completed with 0 findings` | `cmd_my6htokazuf7jwrd` |
| `dafny run --target:py aa0534c8.correspondence-harness.dfy` | exit 0 — 47 `AA0534C5_W3` rows (raw: `w3-oracle/c8-oracle-raw.txt`) | `cmd_my6hxgg4xzdqka61` |

The verify child emitted a wrapper `CONTAINMENT_UNAVAILABLE reported=OTHER_COMMAND_FAILURE
readiness=UNKNOWN` diagnostic. It is preserved as a *separate wrapper observation*; this evidence
does NOT claim established containment, and the child's measured exit/output is reported as observed.

Oracle rows: `w3-oracle/c8-oracle-rows.txt` SHA-256 `95680184273a5c14172d00a2a44b332cac85a13381cdd9d3bea536f63c93518c`.
Diff vs the frozen C5/C7 rows (`03cbeadd…`) is exactly one line:

```
< AA0534C5_W3|E08|readiness=ABSENT|reason=ABSENT|attempts=0|starts=0
> AA0534C5_W3|E08|readiness=UNKNOWN|reason=EFFECTIVE_CONTEXT_UNESTABLISHED|attempts=0|starts=0
```

46 rows byte-identical; attempts/starts conserved; field roster and grammar unchanged.

## 6. W2c — unchanged C6 comparator: OLD RED → NEW GREEN

Same envelope, manifest and receipt for both runs; comparator SHA-256 unchanged (`e64ef006…`);
all incumbent controls enabled (no `AA0534C6_CONTROLS=0`).

| Arm | Oracle | Exit | matchedKeys | fieldComparisons | perFamily D/N/E | reasons | controls |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OLD (RED) | `03cbeadd…` (C7/C5 rows) | 1 | 46 | 161 | 29 / 73 / 59 | `value_mismatch:E08:readiness:rt=UNKNOWN:or=ABSENT`, `value_mismatch:E08:reason:rt=EFFECTIVE_CONTEXT_UNESTABLISHED:or=ABSENT` | 35/35 reject, `allControlsOk=true` |
| NEW (GREEN) | `95680184…` (C8 rows) | 0 | 47 | 161 | 29 / 73 / 59 | none (`admissionErrors`/`bindingErrors`/`oracleParseErrors` all empty) | 35/35 reject, `allControlsOk=true` |

OLD job `cmd_my6hycquur2ii9ow` · NEW job `cmd_my6hygqhf4yfmsyv`. Receipts: `w3-oracle/comparator-old-receipt.json`,
`w3-oracle/comparator-new-receipt.json`. Red→green is attributable only to the executable harness's
E08 rendering correction. The independent W1a success control is excluded from the 47-key denominator.

## 7. W3 — gates, tests, lint, seal

Details in `w4-gates/W4-RECEIPTS.md`.

- Focused suites on QUALIFYING_HEAD: 7 files, **38 passed / 38**, job `cmd_my6i26u3ulo721zi`.
- Scoped lint (biome check, ACT-owned test paths): no findings, job `cmd_my6i237ib9ta3xh4`.
- repository-hygiene gate: PASS, job `cmd_my6hzwgipaa71oy3` (`29441 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths`).
- extension-typecheck gate (`bunx tsc --noEmit`, cwd `apps/vscode`): exit 0, job `cmd_my6i2zol24qw51m0`.
- Seal integrity: `SHA256SUMS` at this root, independently read back with `shasum -a 256 -c` against the
  working tree AND against the committed Git blob bytes of the evidence-only seal commit.

## 8. Axes and delta

| Axis | Value |
| --- | --- |
| Production | `PRODUCTION_DELTA=NONE` |
| Corpus | `CORPUS_DELTA=NONE` (denominator 108, frozen copy unchanged) |
| Formal model | `FORMAL_MODEL_DELTA=NONE` (model, adapter, C5 harness, comparator bytes unchanged) |
| Harness | `HARNESS_DELTA=E08_ONLY` (versioned executable harness `aa0534c8`) |
| Source qualification | C8 source-only qualification claimed closed (D1-S) |
| Effectiveness | `EFFECTIVENESS=INCONCLUSIVE` — carried forward unchanged from C7; no strict headline reduction; pending approvals NOT_OBSERVABLE |
| Live | `LIVE=NOT_OBSERVED`; installed artifact UNBOUND; live model adoption NOT_OBSERVED; `WAIT_REDUCTION=NOT_MEASURED` |

## 9. Exclusions

No VSIX, packaging, installation, GUI, live/dogfood run, dedicated testbed or push. No production,
admission, authority, approval, launch, PATH, environment, tool-identity, readiness-policy, native
diagnostic or receiving-semantics change. No new formal model, no new semantic mutant campaign, no
reopening of F01–F07 / C1–C7 / eleven C4 mutants / two C5 proof mutations. No edit to frozen
C5/C6/C7 historical evidence. No successor started. This report carries no self-referential digest.

## 10. Residual

None claimed for C8 source qualification. AA-05-32 native W02/A05 and AA-05-29 publication remain
OPEN/PARKED and are not touched here. The operator retains the artifact/dogfood decision.
