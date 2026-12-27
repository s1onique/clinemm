# ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-QUALIFICATION-CLOSURE-01

**Disposition: D1_C9C2_C14_P_PLUS_TRUSTED_INVOCATION_AND_SOURCE_QUALIFICATION_CLOSED.**
P+ source scope only — not whole C9-C2 / P / OPD.

`PRODUCTION_DELTA=NONE`, `FORMAL_MODEL_DELTA=NONE`,
`OVERALL_P_C9C2_OPD_DISPOSITION=NOT_PROMOTED`, `P_MINUS=DEFERRED`,
`CANONICAL_VTK_CQ=NOT_IN_SCOPE`, `ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED`,
`LIVE_QUALIFICATION=PENDING_OPERATOR`, `OPERATOR_HANDOFF=NO_OVERALL_OPD_QUALIFIED_HANDOFF`.

## W0 — custody (established)

| Fact | Value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` (operator-selected; `clinemm-fourth` not used) |
| Origin | `s1onique/clinemm` |
| Branch | `main` |
| HEAD / tree | `992aae84e08e6242a0f1af873371049ffcd6eb5a` / `79b99bb6a4b3d903fb1d113d2991414d0c6fc6a6` |
| Active git operation | none (`AUTO_MERGE`/`ORIG_HEAD` files are stale leftovers; no MERGE_HEAD/REBASE) |
| Tracked worktree | clean at entry (only the new C14 evidence directory untracked) |
| Stashes / worktrees | 2 foreign stashes, 15 prunable foreign `/private/tmp` worktrees — untouched |

Frozen C13 anchors re-verified byte-exact against the working tree:

| Path (C13 evidence) | SHA-256 |
| --- | --- |
| `admit-c13.py` | `a529e032746c02ad18c13bab9433c8d308abcb81d51cbd83ad212173b59ec9c8` |
| `c13_admission.py` | `b93a5337fb38fa86415a4e0865f8c5e9c22f9b3993bb731d4f723e01235f6ecc` |
| `run-c13.py` | `a47e4690bd5fc35bf151249a6ab6d37775a3cc6cf6d3292085f6802679d33967` |
| `controls-c13.py` | `d84a01c9818930733c58421dc8c010e827429db1b09f84a115e17bc04e14c963` |
| `w1-baseline/receipt.json` | `26062579b612afec1d8afdde3ae0b5911e06c9e971ccbb13775e6725d6e89ab2` |
| `w1-baseline/invocation-context.json` | `5e4493244ed19576377d01e823067c56bc469fae724d6d87af2e1af1f6e2bb0b` |
| `w1-baseline/expected.raw` | `e6f8dc71e852894d35618983cf05d57b5b6b7ae804961a0d7bad542b049116dc` |
| `w1-baseline/observed.log` | `0b1751db70b540b34281b61109bb426037bab24c188b5bf8cb1d215f0809d9ab` |

Historical W1 subject is `80ce577208a55e11f5b90ef6848e2dfc1c357f75`, not the current
HEAD; it is preserved as **historical W1** and is never labelled post-refresh
qualification. Its observed SDK executable identity is the pre-refresh
`9ce2d1b3…` (1664707 bytes); current `sdk/packages/core/dist/index.js` is 1664488
bytes (no MPS repair performed here).

## W1a — the two reproduced C13 false acceptances (RED, then closed)

`evidence/red/c13-r1-r2-red.json` — frozen `admit-c13.py` run on a **clean detached
worktree at HEAD** (`/tmp/c14-w0`), because the frozen checker refuses a dirty
worktree (the main worktree was dirty only because this ACT had just created its
own evidence directory).

| Case | Transformation | Frozen C13 exit | False acceptance |
| --- | --- | --- | --- |
| R1 — coherent relabelling | both JSON docs moved to actual HEAD/tree + new invocation id `c13-review-no-generation-0000000000`, `scratchRoot` pointed at a nonexistent dir, receipt digest recomputed; raw bytes conserved | `0` (`ADMISSION_ACCEPTED`) | **true** |
| R2 — nonexistent executable | R1 plus both documents' `executableName=missing-oracle.js`, `executableSha256="a"*64`, `executableSizeBytes=42` | `0` (`ADMISSION_ACCEPTED`) | **true** |

## W1a — C14 trusted-invocation admission (implemented; R1/R2 now refused)

`evidence/c14_admission.py` — minimal, qualification-only successor:

* **R1 closed:** qualification requires a LIVE `TrustedInvocation` minted in-process
  by `mint_invocation`; `_seal` is a module-private sentinel object, so a
  dict/JSON-derived object can never pass. `offline_verify` only reads serialized
  provenance and is labelled `HISTORICAL_INTEGRITY_ONLY`, `qualifying=false`,
  `comparatorDispatches=0`; it never dispatches the comparator. Scratch ownership
  is proven by a token file, existence, non-symlink and outside-repository realpath.
* **R2 closed:** each artefact carries the ACTUAL on-disk `executablePath`. At
  admission and again immediately before/after comparator dispatch the file must
  exist, be a regular non-symlink file, resolve inside the runner-owned scratch
  (`expected`) or the admitted compiled SDK output directory (`observed`), have
  positive size and the recorded SHA-256, size and name.
* Subject (git HEAD/tree + clean worktree), staged closure bytes vs committed
  blobs, exact ordered step roster with per-step argv/cwd/exit, and the frozen
  comparator path are all re-derived independently.

`evidence/controls/c14-r1-r2-refusal.json` — 2/2 PASS, `comparatorDispatches=0`:

* R1: offline classification `HISTORICAL_INTEGRITY_ONLY`, `qualifying=false`,
  documents still agreed (`receiptSha256MatchesContext=true`,
  `invocationIdsAgree=true`) yet admission refused with
  `NO LIVE TRUSTED INVOCATION: serialized/offline provenance … can never qualify`.
* R2: live minted invocation with an ABSENT executable refused with
  `expected executable is ABSENT on disk: …/missing-oracle.js`.

## W1b — single controlled invocation (`run-c14.py`)

`evidence/run-c14.py` is the only qualifying path: clean committed subject →
runner-owned fresh scratch/context → stage derived closure → real `dafny build`
→ pinned-Node oracle → real Vitest witness → capture → **admit in the same
invocation** → dispatch the frozen comparator ONCE → recheck → persist.
`offline-verify` is `HISTORICAL_INTEGRITY_ONLY` (exit 2, zero dispatches).

A first run under the base config was refused because the base config aliases
`@cline/core` to a **stub** (that is exactly P1-R3). `apps/vscode/vitest.config.opd01c9c2c14.ts`
is a QUALIFICATION-ONLY route config that preserves the frozen witness/assertions
byte-exact and only points `@cline/core` at the COMPILED current dist.
The incumbent `AFV_C2_MODULE_OBSERVATION_FILE` seam then recorded 2 module-runner
LOADED/TRANSFORMED events for the compiled core in the witness process.

Baseline (`evidence/w1b-baseline/`): admission accepted the live invocation;
actual executables bound — `c12p.js` 235487 B `866e7904…`, compiled core
`dist/index.js` 1664488 B `c96252b3…`; ONE comparator dispatch, exit 0,
requiredRows 9 = executedRows 9, requiredFields 216 = comparedFields 216 =
passedFields 216, mismatches 0, **GREEN**.

## W1c — A01–A12 controls

`evidence/controls/c14-admission-controls.json`: **23/23 PASS, 0 dispatches** —
A00 positive admitted; A01/A02/A02b/A03/A03b (real staged-file byte mutation),
A04/A04b/A04c (dirty worktree), A06/A06b (distinct-run cross-pair), A07/A07b,
A08/A08b, A09/A09b, A10/A10b/A10c/A10d, A11, A12 (seal refuses a GREEN verdict
not bound to this exact raw pair, no manifest created). Two admission checks were
added because the controls exposed them: exact derived staged-closure roster and
a real compiled `.js` executable suffix.

## W2 — formal, mutants, comparator controls, replay, conservation

* **W2.1** `evidence/w2-formal/w2-formal-report.json`: fresh per-file `dafny
  verify` **17/17 OK** (0 errors) and `dafny audit` **17/17 OK** (0 findings) on
  the derived 17-module closure; assumption scan 0 real findings (9 comment-only).
* **W2.2** fresh C12/C11/C9 harness builds (exit 0), Node oracles
  (`expected.raw` `e6f8dc71…`), real C11 witness 9/9 · 216/216 GREEN.
* **W2.3** `w2-mutants-report.json`: M1, M5, M2, M4, M6, M7 all PROOF_KILL.
  `w2-m8-report.json`: M8 compiled harness rejected by the frozen comparator
  (exit 1, C11_POS_08 settlement/normWrites below floor).
* **W2.4** `w2-k-report.json`: K01–K14 all REFUSED; K09 rowsConsumed = 0.
* **W2.5** `w2-replay/` independent replay 9/9 · 216/216 GREEN, one dispatch;
  `w2-c9-conservation/` C9 8/8 · 134/134 GREEN; C8 2/2, C4 1/1.

## W3 — seal and host gates

`evidence/seal-report.json` + `SEAL_MANIFEST.txt` (118 files): the three admitted
runs pair receipt↔context↔raw↔verdict exactly, A12 tampered GREEN pair refused
with no manifest, every gate OK. The seal initially exposed two real validator
defects (verdict loaded from the wrong file; raw bound via ephemeral `/tmp` paths
instead of the committed evidence copies) which were fixed and re-observed.

`PRODUCTION_DELTA=NONE`: no production source, formal model, harness, comparator,
witness or SDK artefact modified by C14; the only non-evidence addition is the
qualification-only route config. C12 manifest 92/92 verified; C13 frozen anchors
re-verified byte-exact.

Residual (non-blocking): C13 `observed.log` trailing blank line (P2, raw bytes
preserved); 12/17 proof logs came from the pre-abort job at the same HEAD.
