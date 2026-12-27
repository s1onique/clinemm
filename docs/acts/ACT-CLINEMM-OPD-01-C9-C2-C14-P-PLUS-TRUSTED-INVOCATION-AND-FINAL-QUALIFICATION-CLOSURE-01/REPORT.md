# ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-QUALIFICATION-CLOSURE-01

**Disposition: D2_C9C2_C14_PARTIAL_EXACT_REOPEN_REQUIRED. Root NOT attested.**

P+ source qualification only. `PRODUCTION_DELTA=NONE`, `FORMAL_MODEL_DELTA=NONE`,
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

## NOT delivered (exact remaining predicates)

The `run-c14.py` controlled-invocation driver (single execution: stage → build →
execute → Vitest → capture → admit → dispatch comparator once → persist) was **not**
authored or executed, so none of the following were performed:

1. W1b actual witness/dispatch binding (P1-R3): the incumbent qualification-only
   module-observation seam `AFV_C2_MODULE_OBSERVATION_FILE` /
   `AFV_C2_MODULE_OBSERVATION_TARGETS` in `apps/vscode/vitest.config.ts` was
   identified as the intended in-process loader observation, but no observation
   was captured and no executable identity was bound to a live Vitest run.
2. W1c controls A01–A12 on a fresh C14 baseline (incl. A03b real staged-file
   mutation, A06b distinct replay, A08/A08b, A09b, A10/A10b, A12 seal refusal).
3. W2.1 fresh per-file `dafny verify` + `dafny audit` on the 17 deduplicated
   C11/C12/C9 modules.
4. W2.2 fresh C12/C11 harness builds + Node oracle runs + real C11 witness
   (9 required = 9 executed = 9 passed rows, 216/216 fields).
5. W2.3 M1–M7 meaningful mutants + M8 compiled harness rejection.
6. W2.4 K01–K14 comparator controls (incl. K09 zero consumption).
7. W2.5 independent replay, C9 conservation (8/8, 134/134), C8 (2/2), C4 (1/1).
8. W3 seal (A12 seal refusal, manifest exact coverage) and the two host gates
   `repository-hygiene` / `extension-typecheck`.

No formal model, harness, production source, comparator, witness or SDK artefact
was modified; no Dafny compiler, Node oracle or Vitest process was executed
against the C14 path.

## EXACT_REOPEN_CONDITION

Authorise a successor ACT that (a) adds `run-c14.py` implementing the single
controlled invocation described above, (b) captures the incumbent Vitest
module-observation seam to bind the actual loaded `@cline/core` executable, then
executes W1b/W1c/W2/W3 in order and runs both host gates last on the sealed
committed worktree.
