# ACT-CLINEMM-AA-05-30-C2-C2 — RESERVATION EXACTNESS AND DIRECT CORRESPONDENCE CLOSURE

Disposition: **D1 — AA05_30_C2_C2_RESERVATION_EXACTNESS_AND_DIRECT_CORRESPONDENCE_SOURCE_QUALIFIED**
(source qualification only; host ledger settlement is reported separately below)

## 0. Custody at ENTRY

- repository `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`, origin `s1onique/clinemm`, branch `main`
- ENTRY HEAD `57e518f463549c4fbbe511e328b8c4e9960413be`, tree `340bbea1853110c82e998c186824514b8ee262f7`
- clean worktree; 2 protected stashes and 15 prunable worktrees preserved (no fetch/push/switch/reset/stash mutation)
- predecessor C2-C1 manifest `SHA256SUMS` 12/12 OK on committed bytes; `sandbox-policy.ts` at ENTRY `037b20bd…` (C2-C1 final)
- pinned Dafny **4.11.0**; runner = `apps/vscode` vitest via `bunx`

## 1. R1 — component-aware reservation geometry (P1, production candidate)

| item | value |
| --- | --- |
| RED | `w1` genuine RED at the real seam: `aa0530c2c2.reservation-exactness.red-witness.test.ts` (R1-D1, R1-D2) |
| cause | `reservedHostSessionEvidenceRoots` used `relative(...).startsWith("..")` — a STRING-PREFIX test, not a FIRST-COMPONENT test. An ordinary component beginning with two dots (`..sessions`, `..proj`) was classified EXTERNAL |
| reachability | real host producer `attachTaskWorkLedgerForStartedSession` + `CLINE_SESSION_DATA_DIR` fixture; real selection `filterWorkspaceRootsForWritable` → `buildExperimentalReconCapability` |
| repair | `apps/vscode/src/sdk/sandbox-policy.ts` — single site; post-repair sha256 `700b229f1508ea7a7397f9b0a2dad512be88c17da5f084e5f60360e22a38bca6` |
| GREEN | same case 5/5 pass (R1-D1, R1-D2, R1-C1 controls) |
| ablation | isolated one-site ablation (git HEAD bytes restored) reproduced RED (4 failed / 1 passed); byte-exact restore verified by hash and GREEN |

## 2. R2 — complete effective write-grant composition (P1, production candidate)

| item | value |
| --- | --- |
| RED | genuine RED R2-D1: a DISJOINT configured workspace root does **not** establish a disjoint EFFECTIVE write policy |
| evidence | the ordinary route's `buildWriteRule` additionally emits capability `tempRoot`, `ALWAYS_WRITABLE_TEMP_SUBPATHS` (canonical `/tmp` → `/private/tmp`), canonical temp, Go build cache, approved toolchain cache / module-store roots, and create-only roots |
| repair | same single production site: the reservation is now an unconditional NAMESPACE property (`reservedHostSessionEvidenceRoots()` takes no argument; returns `[canonicalNamespace]` whenever `resolveRealPath(resolveSessionDataDir())` resolves). No new backend, no grant inventory, no authority change, no alternate access |
| precedence | the incumbent `readonlyRoots` deny is emitted LAST by `buildWriteRule` (last-match-wins) and is now authoritative over every applicable grant source |
| GREEN | R2-D1 + R2-C1 control pass; ordinary workspace grant conserved |

Corrected premise (recorded): **a disjoint workspace root does NOT establish a disjoint effective write policy.**
The predecessor's A4 assertion encoded the refuted premise; it was corrected (case preserved, assertion corrected with an
explicit `PREMISE CORRECTED` note) in `aa0530c2c1.command-route-reservation.composition.test.ts`.

## 3. Q1 / Q2 / Q3 — qualification corrections

- **Q1** (phase/authority provenance): the successor model separates `ScopeStage` / `ApprovalStage` / `DispatchStage`
  (`ComposeStage`) and models authority-blind reservation (`Reserved`, `Withheld`) so observation-location existence
  cannot stand for `HostMayWrite`. Admitted scope is NOT dispatch (`AdmittedScopeIsNotDispatch`); a late approval cannot
  override a prior deterministic refusal (`LateApprovalCannotOverrideReservedRefusal`).
- **Q2** (omitted lifecycle/reference/settlement/guidance/publication): all now modelled (X3/X5/X6) and classified with
  concrete MODEL_ONLY reasons where production is intentionally withheld (parked custody publisher).
- **Q3** (comparator exactness): additive successor comparator `aa0530c2c2.comparator.py` with strict per-line framing,
  exact oracle roster DIRECT ∪ MODEL_ONLY, exact observed roster DIRECT, unique keys, enum domains
  (`VReserved|VAdmitted|VOutside|VUnavailable|-`, `ScopeStage|ApprovalStage|DispatchStage|-`), no coercion, no
  MODEL_ONLY promotion. Parent RED control reproduced earlier (`w1/Q3-SYNTHETIC-*`): the parent comparator accepted
  11 matchable keys with `INVALID_VERDICT`/`INVALID_STAGE` set identically on both sides while 13 MODEL_ONLY keys were
  absent. The successor rejects the same shape (`Q07`, `Q08`).

## 4. W3 — formal qualification (Dafny 4.11.0)

- `aa0530c2c2.reservation-exactness-and-authority-composition.dfy`: `dafny verify` 54 verified / 0 errors;
  `dafny audit` 0 findings.
- `aa0530c2c2.correspondence-harness.dfy`: verifies; compiles via `dafny run --target:py`, emitting 34 rows
  (11 DIRECT + 23 MODEL_ONLY).
- X1–X6 obligations modelled (exact identity relation; complete grant composition; independent role/lifecycle;
  phase and effect provenance; guidance/reference/settlement; conservation and honest observation).
- **Semantic mutants**: `aa0530c2c2.mutants.py`, 19 one-site syntactically valid mutations mapped to X1–X6,
  **19/19 KILLED**, baseline digest restored (`a358d969…`), raw output in `w3/semantic-mutants-campaign.txt`.
  Map: M01a/M01b/M02a/M02b→X1; M03/M04→X2; M05/M06/M07/M10→X3 (X3 also M15); M08a/M08b/M09→X4;
  M11a/M11b/M12/M13→X5; M14→X6; M15→X2/X3.

## 5. W4 — executable correspondence

- Oracle rows: `w4/oracle-rows.txt` (34 keys, harness order).
- Observed rows: `w4/observed-rows.txt` (11 DIRECT keys from `aa0530c2c2.correspondence-observed-rows.test.ts`).
- Comparator (`w4/comparator-output.txt`): `DIRECT_CASES 11`, `MATCHED_CASES 11`, `MATCHED_FIELDS 44/44`,
  `MODEL_ONLY_DECLARED 23`, `BASELINE_MATCH True`, `NEGATIVE_CONTROLS 12 ALL_REJECTED True`.
- Controls rejected: Q01 missing direct key, Q02 extra observed key, Q03 duplicate key, Q04 malformed prefixed row,
  Q05 malformed prefix outside regex, Q06 wrong field count, Q07 invalid verdict enum identical on both sides,
  Q08 invalid stage enum identical on both sides, Q09 wrong bool type, Q10 stage field changed, Q11 MODEL_ONLY
  promotion, Q12 geometry flip.

## 6. W5 — gates (fresh at corrected subject)

| gate | result |
| --- | --- |
| focused suites (`red-witness`, `correspondence-observed-rows`, incumbent `c1 composition`) | **10 passed / 0 failed**, 3 files (`w5/focused-tests.txt`) |
| `bun run verify:repository-hygiene` | **PASS** (28052 tracked paths, 0 ephemeral root fixtures) |
| `apps/vscode` `tsc --noEmit` | 0 errors attributable to this ACT. 3 pre-existing TS2305 in the UNTOUCHED `src/sdk/vscode-run-commands-tool.ts` (`digestObservation`, `readObservationFactReporter`, `reportObservation` absent from `@cline/core`), present at ENTRY |

## 7. Scoped diff (production + qualification domain)

| path | role |
| --- | --- |
| `apps/vscode/src/sdk/sandbox-policy.ts` | **only production delta** — R1+R2 single site, RED-gated and ablated |
| `apps/vscode/tsconfig.json` | qualification domain only: incumbent deep-relative-witness exclusion entry for the ACT-owned R1/R2 witness (TS6059) |
| `apps/vscode/src/sdk/aa0530c2c1.command-route-reservation.composition.test.ts` | case preserved; A4 assertion corrected to the refuted-premise correction |
| `apps/vscode/src/sdk/aa0530c2c2.*.test.ts` | ACT-owned witnesses |
| `tools/formal-verification/verification/aa0530c2c2.*` | model, harness, comparator, mutants |
| `.factory/evidence/ACT-CLINEMM-AA-05-30-C2-C2-…/` | evidence (w0–w5) + `SHA256SUMS` |

No unrelated production change, no catalog/corpus/authority widening, no new state machine, no testbed.

## 8. Residual labels

```
AA0529_PUBLICATION=OPEN/PARKED
MODEL_SELECTION=NOT_EXECUTED
LIVE=NOT_OBSERVED
ARTIFACT=UNBOUND
NATIVE_ENFORCEMENT=NOT_EXECUTED
UX_IMPROVEMENT=UNMEASURED
```

No native filesystem effect, no kernel observation, no race/TOCTOU claim, no live model compliance, no friction claim.
All witness fixtures are disposable tmpdirs; no real operator session store was read, listed or written.

