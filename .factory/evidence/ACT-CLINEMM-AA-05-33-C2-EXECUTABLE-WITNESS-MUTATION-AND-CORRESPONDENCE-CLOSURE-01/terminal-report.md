# Terminal report — ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01

Date: 2026-12-27
Epic: AA-05 — avoidable approval friction / authority-conserving structured execution.

**Disposition: D1 — `AA05_33_C2_EXECUTABLE_WITNESS_MUTATION_AND_CORRESPONDENCE_CLOSED`**
with the explicit, honest limitations listed in §7. No production repair; no corpus change.

**Deltas:** `PRODUCTION_DELTA=NONE` · `CORPUS_DELTA=NONE` · `EXISTING_FORMAL_MODEL_DELTA=NONE`.
Dedicated testbed: none. Packaging/VSIX/install/launch/dogfood: none. Push: none.
Native AA-05-32-C4-C3 W02 A05 materialization: **OPEN / PARKED / OPERATOR_OWNED** (untouched).
AA-05-29 publication: **OPEN / PARKED** (untouched).

All files referenced below live under the ACT evidence directory
`.factory/evidence/ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01/`
unless a repo-relative path is given. Per-file digests are in `SHA256SUMS`.

## 1. R1–R10 status table

| Req | What | Status | Receipt |
| --- | --- | --- | --- |
| R1 | F1 real-seam witness family, P01–P05 | CLOSED — renewed | `w1-f1/observed-rows.unbound-invocation.json`; suite aa0533c2.f1 (5 tests) |
| R2 | F2 real-seam witness family, A01–A06 + sensitivity | CLOSED — renewed | `w1-f2/observed-rows.unbound-invocation.json`; suite aa0533c2.f2 (7 tests) |
| R3 | F3 real-seam witness family, T01–T05 | CLOSED — renewed | `w1-f3/observed-rows.unbound-invocation.json`; suite aa0533c2.f3 (5 tests) |
| R4 | F4 real-seam witness family, E01–E05 | CLOSED — renewed | `w1-f4/observed-rows.unbound-invocation.json`; suite aa0533c2.f4 (5 tests) |
| R5 | Semantic mutants M01–M09 | CLOSED — 9/9 killed, all Dafny verification failures | `w2-mutants/receipts.txt`, `w2-mutants/mutation-sites.json` |
| R6 | Executable correspondence, 21-key panel + controls | CLOSED — baseline PASS, 14/14 controls rejected | `w3-correspondence/receipts.txt`, `oracle-rows.txt`, `panel-manifest.json` |
| R7 | Dafny verify + audit (frozen 7 models, additive harnesses) | CLOSED — renewed (fresh exact-byte baseline + restore) | `w2-mutants/receipts.txt`, `w2-mutants/additive-harness-receipts.txt` |
| R8 | Targeted suite roster + frozen AA-05-33 tests + new C2 suites | CLOSED — renewed (C1 report was reported-only) | `w4-seal/r8-renewal-apps-vscode.txt` (27 files / 312 tests), `w4-seal/r8-renewal-core.txt` (5 files / 42 tests) |
| R9 | Scoped Biome, hygiene, typecheck | CLOSED (bounded) — see §6 and `w4-seal/r9-r10-decisions.md` | `w4-seal/gate-receipts.txt` |
| R10 | Containment diagnostic occurrence / ownership | CLOSED (bounded) — see §6 and `w4-seal/r9-r10-decisions.md` | `w4-seal/gate-receipts.txt` |

## 2. W1 — the 21-key panel (NOT corpus occurrences)

The 21 panel keys are a qualification panel declared for C2. They are **not** AA-05-33 corpus occurrences;
the corpus remains the frozen 103 unique occurrence keys (X01–X05 once each; 6 excluded supporting
observations) and was not rerun, rebuilt, or modified.

| Family | Keys | Evidence class | Direct modeled / observed fields |
| --- | --- | --- | --- |
| F1 | P01, P02, P03, P04, P05 | REAL_PRODUCTION_SEAM | mode, decision kind, decision source, refusal classes, card / guidance / consent result, no unauthorized dispatch; variant decisions observed independently |
| F2 | A01, A02, A03, A04, A05_BLOCKED_PREPARE, A06 (+ 1 sensitivity control) | SYNTHETIC_REAL | matched / pending / denied / consumed / duplicate state; measured `prepareAttempts` and `fixtureStarts` (separately), settlement identity, refusal response |
| F3 | T01, T02, T03, T04, T05 | SYNTHETIC_REAL | gate / attempt / start, producer VERIFIED_AVAILABLE, trusted receipt acceptance, consumer readiness + reason (`KNOWN_AVAILABLE` / `UNKNOWN`, `EFFECTIVE_CONTEXT_UNESTABLISHED`, `STALE_OBSERVATION`, `WRONG_EFFECTIVE_CONTEXT`) |
| F4 | E01, E02, E03, E04, E05 | REAL_PRODUCTION_SEAM | effective context / target / identity match, actual child-consumed cwd + argv, terminal state, producer exit, produced vs delivered length, truncation / completeness |

Frozen suite receipts (fresh, after formatter normalization): aa0533c2.f1 (5) + f2 (7) + f3 (5) + f4 (5)
= **22 tests passed, 0 skipped** (also included in the R8 roster run).

Honest limitations carried from the measured rows (never promoted):
- Every observed row carries `invocationId: "unbound-invocation"` — the env variable
  `AA0533C2_F*_INVOCATION_ID` was never set by the host, so rows are bound to the invocation only by
  suite + subject, not by a host-minted invocation token.
- F4 E02 measured reality: an escaped cwd **and** a substituted executable both fail closed with terminal
  state `containment_failed` (spawn ENOENT), `exitCode` undefined and an empty sentinel delta — not
  `spawn_failed`. Fields are named `escapedCwdLaunchAttempts` / `*ChildExecuted` because the counter
  measures `manager.start` **attempts**, not child executions.
- No `LIVE` claim is made anywhere. C1's historical outcome is not asserted as reconstructed.

## 3. W2 — semantic mutants and Dafny verification / audit

Tool: `dafny 4.11.0`, default `dafny verify <model>` in a **disposable copy directory**; frozen originals
were never edited (every mutated expression occurs exactly once in the frozen original —
`mutation-sites.json.everySiteUniqueInFrozenOriginal = true`).
Campaign receipts: `w2-mutants/receipts.txt`; additive-harness verify/audit: `w2-mutants/additive-harness-receipts.txt`.

| ID | Contract family | Verified model | Frozen site mutated | Intended failing lemma | Kill |
| --- | --- | --- | --- | --- | --- |
| M01 | F1 | aa02c3c4.residual-opaque-authority.dfy | `case NotSingleAndChain => !hasR0PathBearingLeaf` → `true` | B3_CwdCompositionIneligibleRefuses | KILLED (Dafny verification) |
| M02 | F3 | aa0524.context-bound-toolchain-readiness.dfy | `obs.source != CbTrustedHost` → `false` | R4_UntrustedSourceNeverEstablishesReadiness | KILLED (Dafny verification) |
| M03 | F3 | aa0532c3c2.actual-execution-context-composition.dfy | `obs.revision != ctx.revision` → `false` | F4_RevisionChangeRefuses | KILLED (Dafny verification) |
| M04 | F4 | aa0532c3c2.actual-execution-context-composition.dfy | `!obs.granted` → `false` | F4_RevokedGrantRefuses | KILLED (Dafny verification) |
| M05 | F2 | aa0532c4c3.w02-receiving-projection.dfy | `if MayDispatch(...)` → `if true` | R1_PendingHasNoAttempt | KILLED (Dafny verification) |
| M06 | F2 | aa0532c4c3.w02-receiving-projection.dfy | `if prepareSucceeds then Effect(1,1) else Effect(1,0)` → `else Effect(1,1)` | R2_MatchedApprovalBlockedPrepareAttemptsWithoutStart | KILLED (Dafny verification) |
| M07 | F4 | aa0532c3c2.actual-execution-context-composition.dfy | `SameMaterial(a,b) { a == b }` → `{ a.route == b.route }` | F2_CaptureWithoutObservableRouteIsWithheld | KILLED (Dafny verification) |
| M08 | F4 | aa0526c1.generic-execution-and-structured-results.dfy (site in aa0526.cq-dogfood-workload.dfy) | producer-success conjunction → `so.displayedExit == 0` | G2_WrapperDisplayedZeroIsNotProducerSuccess | KILLED (Dafny verification) |
| M09 | F4 | aa0526c1.generic-execution-and-structured-results.dfy | drop `fullyVisited &&` from the exactness condition | G3_PartialScanCannotClaimExact | KILLED (Dafny verification) |

Counts: **9 executed / 9 killed / 0 survived / 0 invalid / 0 unexecuted**.
Per-mutant classification: every kill is a genuine **Dafny VERIFICATION** failure at the intended lemma
(body + proof obligation), not a syntax/resolve error, timeout, unrelated failure or test deletion —
the campaign refused any mutant whose failure did not name the intended lemma, and none were
relabeled from an executable test. F1–F4 each have at least one independently killed Dafny mutant
(F1=M01; F2=M05,M06; F3=M02,M03; F4=M04,M07,M08,M09). Baseline verification and post-restore
verification were green (7 frozen models + 7 inherited harnesses), and the frozen bytes were re-checked
after the campaign.

### Dafny verification / audit receipts (R7, renewed)
- Seven frozen source models verified with zero errors; the inherited harnesses re-verified with zero
  errors; `dafny audit` run separately: **zero findings** for each of the seven models and for the
  inherited harnesses (receipts in `w2-mutants/receipts.txt`).
- Five **additive** oracle harnesses `tools/formal-verification/verification/aa0533c2.{f1,f2,f3a,f3b,f4}.oracle-harness.dfy`
  verified (proof counts 1/1/0/1/1, **0 errors**) and audited (**0 findings** each) at exact bytes —
  `w2-mutants/additive-harness-receipts.txt`.
- C1's seven verify/audit results were reported-only (no committed receipt), so they were renewed rather
  than inherited; C1's numbers are preserved as *reported history only*.

## 4. W3 — compiled-oracle correspondence (21 keys) and 11 sensitivity families

Oracle: the additive Dafny harnesses (each split per include closure, since one combined harness hit
duplicate top-level declarations) were translated/compiled and executed via the authorized runtime
(`dafny run --target:py`); generated `<harness>-py/` dirs were removed and never committed.
Oracle outputs: `w3-correspondence/oracle-rows.txt` (21 rows, generated from actual oracle semantics,
never transcribed from observed rows). Panel declaration: `w3-correspondence/panel-manifest.json`.
Comparator + control driver: `w3-correspondence/correspondence.py`; receipts: `w3-correspondence/receipts.txt`.

- **Baseline: PASS** — 21/21 keys, **37 fields compared, 37 matched, 0 failures**, with the declared
  per-family projections (F1 decision kind + source; F2 attempt/start projections incl. A03 foreign and
  A06 second-invocation projections; F3 per-key readiness fields T01–T05; F4 `processSucceeded` +
  `observationComplete` derived from terminal state / exit / truncation).
- `A04_SENSITIVITY_SETTLEMENT` is an explicitly excluded **out-of-panel** supporting observation — not
  promoted and never counted as a match.
- **11 sensitivity control families, 14/14 controls rejected at the intended key/field/reason**
  (family 8 has four subcontrols — one changed modeled field each for F1, F2, F3, F4):
  missing key; duplicate key; foreign/unknown key; foreign/mixed invocation; subject/source/model
  identity mismatch; absent required field; wrong field type/domain; changed modeled field (F1–F4);
  incorrect formal oracle row; evidence downgrade/substitution; fabricated extra/complete result.
- After the controls, the **restored baseline re-passed identically** (same 21 keys / 37 fields / 0 failures).
- Test-side expected equality was never used as a substitute for the independently executed compiled
  Dafny oracle.

## 5. R7 / R8 inheritance and renewal matrix

C1's delivered report claimed seven verify/audits and 381 tests, but C1 wrote **no committed evidence
directory and no raw receipt**. Recovery attempt: no recoverable source-bound receipt existed (the
C1 report is narrative, not a receipt; no authoritative raw receipt was reconstructible). Classification
of every C1 gate: **reported-only → renewed**.

| Gate | Classification | Renewal evidence |
| --- | --- | --- |
| Seven frozen models verify + audit | reported-only → RENEWED | `w2-mutants/receipts.txt` (0 errors, 0 audit findings each) |
| Inherited harnesses verify + audit | reported-only → RENEWED | `w2-mutants/receipts.txt` |
| Additive oracle harnesses verify + audit | NEW | `w2-mutants/additive-harness-receipts.txt` |
| Frozen AA-05-33 core witness (composed shape) | reported-only → RENEWED | `w4-seal/r8-renewal-core.txt` (part of 5 files / 42 tests) |
| Frozen AA-05-33 extension witness (cohort-x) | reported-only → RENEWED | `w4-seal/r8-renewal-apps-vscode.txt` (part of 27 files / 312 tests) |
| AA-05-15 / 19 / 21 / 24 / 26 / 31 / 32 family suites + C4 fixtures | reported-only → RENEWED | `w4-seal/r8-renewal-apps-vscode.txt` (27 files / 312 tests passed, exit 0) |
| Core approval/runtime integration + C4 core witnesses | reported-only → RENEWED | `w4-seal/r8-renewal-core.txt` (5 files / 42 tests passed, exit 0) |
| New C2 suites (F1–F4) | NEW | 22 tests passed (also inside the 27-file roster) |

**R8 totals (fresh):** apps/vscode 27 files / **312 tests passed**, core 5 files / **42 tests passed**;
**0 failed, 0 skipped, 0 empty selections**, exit 0 in both:
`w4-seal/r8-renewal-apps-vscode.txt`, `w4-seal/r8-renewal-core.txt`.
C1's 381-test figure is preserved as *reported history only* and is not claimed as renewed.

## 6. R9 / R10 classification (full detail in `w4-seal/r9-r10-decisions.md`)

**R9** — scope is derived from the captured root package.json (`check`/`lint` select `sdk/ …`), so the
frozen core witness is in canonical Biome scope and its finding is a real pre-existing residual:
- ACT-new witness files (apps/vscode config, `--config-path ./biome.jsonc`): **zero ACT-owned diagnostics**
  after normalizing the ACT-owned files only (`biome check --write` + removal of the unused `rmSync` import).
- Frozen core witness (root config): exactly **one `format` finding**, no `lint/*` finding →
  **pre-existing P2 format-only baseline residual** at frozen bytes; **not repaired**, gate config untouched.
- Hygiene: **PASS** (28869 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths).
- Typecheck: canonical wrapper `bun run check-types` **exits 127 at `bunx: command not found`** — the
  wrapper never reaches `tsc`; **wrapper PASS is NOT claimed**. Constituent
  `bun x tsc --noEmit` (apps/vscode) **exits 0**. Both raw receipts retained (`w4-seal/gate-receipts.txt`).
  `check-types:compat` / `check-types:webview` were not reachable through the wrapper (bunx absent).

**R10** — current mapping inspected: `containment_failed → CONTAINMENT_UNAVAILABLE`; diagnostics are
non-authoritative, readiness `UNKNOWN` absent context-matched evidence. Fresh W2/W3 receipts are
unambiguous lawful-route terminal successes and a scan of the whole C2 evidence directory finds **zero**
`[toolchain-diagnostic]` occurrences — no same-job containment question arises. Diagnostics emitted by
W4 gate commands belong to their own command occurrences and classify **ordinary command outcomes**
(`EXITED` / `OTHER_COMMAND_FAILURE`, wrapper `REPORTED_COMMAND_NOT_FOUND`, readiness `UNKNOWN`) — not
containment. **Historical correlation: UNAVAILABLE_FROM_TRACE. Historical native enforcement: UNKNOWN.**
No sandbox/env/policy change, no bypass, no native W02 activation.

## 7. Honest limitations (not promoted)

1. `invocationId: "unbound-invocation"` on every observed row — the host never set
   `AA0533C2_F*_INVOCATION_ID`; rows bind by suite + subject, not by a host-minted invocation token.
2. F4 E02 measured terminal class for escaped cwd / substituted executable is `containment_failed` (spawn
   ENOENT), `exitCode` undefined, sentinel delta empty — not `spawn_failed`. The attempt counter measures
   `manager.start` attempts, not child executions (field names say so).
3. R9 typecheck: the canonical wrapper fails at tool resolution; only the `tsc --noEmit` constituent was
   renewed. No wrapper PASS claim; no PATH mutation; no invented host verification.
4. R9 Biome: one pre-existing format-only residual on the frozen core witness (P2) remains un-repaired.
5. R10: historical correlation and historical native enforcement remain UNKNOWN/UNAVAILABLE_FROM_TRACE.
6. C1's reported green gates and 381 tests are preserved as reported history only; C2's R7/R8 numbers are
   its own fresh receipts.
7. No `LIVE` qualification claim and no friction-reduction claim is made. Evidence classes are
   REAL_PRODUCTION_SEAM (F1, F4) and SYNTHETIC_REAL (F2, F3).
8. Native AA-05-32-C4-C3 W02 A05 materialization remains OPEN/PARKED/OPERATOR_OWNED; AA-05-29
   publication remains OPEN/PARKED.

## 8. Identities, ledger status and manifest

- **Frozen predecessor digests: MATCH 4/4** at seal time (see `gate-receipts.txt` G7):
  workload-ledger.json `ab9b04c2…`, W4/terminal-report.md `0209689c…`,
  aa0533.cohort-x.composed-shape.witness.test.ts `abbaa926…`, aa0533.cohort-x.witness.test.ts `f9a481ef…`.
- **Corpus**: unchanged (103 unique occurrence keys; original 98-row digest 3a8973b7…); no append-builder
  rerun, no row edited, no occurrence added. `CORPUS_DELTA=NONE`.
- **PRODUCTION_DELTA=NONE** and **EXISTING_FORMAL_MODEL_DELTA=NONE**: no production source, frozen formal
  model, inherited test, ledger implementation or gate config was modified.
- **Pre-seal base identity**: `bf13945a37508b6b11e50ccad91f38a1a64cb94d`
  (tree `c829941c74e5eff66cdfd7ec34a2dce1c70e409b`), whose ancestry contains the W1–W3 evidence commits
  (`444979ec7`, `6ac155867`, `24367c277`, `c051c5119` → `bf13945a3`).
- The evidence seal (this report, `SHA256SUMS`, `w4-seal/*`) is added in the **seal commit** whose parent
  is that pre-seal base; the seal commit's own hash is recorded in the ledger attestation and the final
  message, never inside a self-hash claim. The fresh R8/R9 gate receipts above were produced against the
  formatted ACT-owned sources carried into that seal commit.
- **Ledger status** is reported separately from this disposition: see the task ledger attestation for
  the item-level result (the ACT evidence is durable before the last attestation).
- **Manifest**: `SHA256SUMS` lists every evidence file plus the ACT source dependencies (four C2 witness
  suites, five additive oracle harnesses) and the seven frozen source models, computed at seal time.

