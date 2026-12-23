# TERMINAL REPORT — ACT-CLINEMM-AA-05-15-C2-SOURCE-ADMISSION-AND-PROOF-AUDIT-01

```
ACT_ID=ACT-CLINEMM-AA-05-15-C2-SOURCE-ADMISSION-AND-PROOF-AUDIT-01
DATE=2026-12-23
TERMINAL_DISPOSITION=D1 AA05_15_C2_ADMISSION_AND_PROOF_AUDIT_QUALIFIED
LQA_TART_DEPENDENCY=NONE
ARTIFACT_IDENTITY=NOT_PRODUCED
LIVE_QUALIFICATION=NOT_PERFORMED
```

## MANDATORY TERMINAL FIELDS

```
ENTRY_HEAD=fa63383632cbbbf88862644018d1ab6bdbd7048d
ENTRY_TREE=294976b0763c80d86cf54fe9630d03892f5d29f5
QUALIFYING_SUBJECT_HEAD=fa63383632cbbbf88862644018d1ab6bdbd7048d
QUALIFYING_SUBJECT_TREE=294976b0763c80d86cf54fe9630d03892f5d29f5
PRODUCTION_DELTA=NONE
PARENT_CUSTODY=C1 evidence root preserved byte-identically and never modified; C1 FINAL_HEAD.txt
  declares SUBJECT_HEAD=83085e6c7ab59619e83bd3d2a9634eab5a6ee2e8 (commit object, NOT an ancestor of
  this HEAD; 9f7a23f72 IS an ancestor). Custody hints verified as objects only. The qualifying subject
  is bound by CONTENT: the aa0515c1 model/harness/comparator bytes are byte-identical to the C1
  subject (git diff 83085e6c..HEAD over the three aa0515c1 files = 0 lines).
SOURCE_ADMISSION_GATE=bun run vscode:prepublish (CANONICAL_SOURCE_DELIVERY_GATE, apps/vscode,
  scripts.vscode:prepublish) + mandatory VTK formal qualification stage
  (tools/formal-verification/qualify.sh --adversarial through the incumbent wrapper)
SOURCE_ADMISSION_INPUT_BINDING=receipt vtk-qualification-receipt.json: schema vtk-gate-receipt-v2,
  dafny=4.11.0, z3_path=z3, node=v22.23.2, bun=1.4.4, lemmascript=0.6.21,
  lockfile_sha256=2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e,
  production_source_sha256=d2afdc69899ca59d303e1c311b05d3bfe6bfc41a0ddca2baffeea67540f29aed
SOURCE_ADMISSION_VERDICT=PASS (prepublish EXIT 0; VTK QUALIFICATION_VERDICT=PASS, RESULT=PASS,
  scopes BASE_PROOF_QUALIFICATION / EXECUTABLE_QUALIFICATION / ADVERSARIAL_QUALIFICATION /
  FINAL_COMPOSED_QUALIFICATION all PASS)
SOURCE_ADMISSION_RECEIPT=w1/vtk-qualification-receipt.json, w1/gate-vtk-formal-qualification.log,
  w1/gate-source-delivery-prepublish.log
DAFNY_AUDIT_SCOPE=tools/formal-verification/verification/aa0515c1.corpus-delivery-accounting.dfy
  (515 lines, no includes -> self-contained closure), sha256
  22f2dc332a03fb2455d8de2ebb5f378ae8fe373f2780fe205d2d492c36247375; pin dafny 4.11.0
DAFNY_AUDIT_FINDINGS=0 (dafny audit exit 0, "Dafny auditor completed with 0 findings");
  static no-bypass scan findings=0 over assume/axiom/verify-false/expect/verify/bodyless/extern/nowarn
DAFNY_AUDIT_DISPOSITIONS=no findings to dispose; zero unjustified load-bearing assumptions;
  zero verification bypasses (45 lemmas, 0 methods, no `assume`/`axiom`/`{:verify false}`)
VERIFY_AND_CORRESPONDENCE_RECEIPTS=FRESH dafny verify 54 verified / 0 errors (w2/dafny-verify.log);
  FRESH dafny audit 0 findings (w2/dafny-audit.log); INHERITED (byte-bound, model unchanged)
  C1 8/8 mutants rejected + 13/13 correspondence rows (C1 w2/correspondence-receipt.json
  ce2ad61f47a5d71cb4e1e7f6d1f93badfd367b6c99f233038f549c827b6dfe28, w2/observed-rows.json
  30801ea43ac562de0dd9c7eea31306a440233ae93f2d05ce5849d634219f2879)
MANDATORY_HOST_GATE_RECEIPTS=repository-hygiene EXIT 0 (25405 tracked paths);
  extension-typecheck EXIT 0 (protos + tsc --noEmit + check-types:compat + check-types:webview)
FINAL_HEAD=<see w4/FINAL_HEAD.txt>
FINAL_TREE=<see w4/FINAL_HEAD.txt>
SHA256SUMS=./SHA256SUMS (verified)
LEDGER_SETTLEMENT=<recorded via leamas ledger / task work ledger>
PARENT_C1_STATUS=D2 AA05_15_C1_PARTIAL unchanged (49-workload ledger and 0/49 independently
  established material outcomes unchanged; no new legitimate material observation became available)
SOURCE_HANDOFF_STATUS=BOUNDED SOURCE HANDOFF QUALIFIED — operator may proceed with the normal
  dogfood build on this qualifying integrated subject, subject to all normal packaging gates
EXACT_REOPEN_CONDITION_OR_NONE=NONE (D1)
```

## W0 — SUBJECT IDENTITY

- Designated checkout `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`, branch `main`,
  ENTRY HEAD `fa63383632cbbbf88862644018d1ab6bdbd7048d`, tree `294976b0763c80d86cf54fe9630d03892f5d29f5`,
  tracked worktree clean, `git stash list` empty. `w0/entry-custody.txt`.
- C1 custody hints resolved as objects: `83085e6c7` (commit), `d4a71f398` (commit), `9f7a23f72`
  (commit, ancestor of HEAD). `83085e6c7` and `d4a71f398` are NOT ancestors of HEAD — chronology is
  not used as identity. The qualifying subject is bound by content: the three aa0515c1 files are
  byte-identical between `83085e6c7` and HEAD (diff = 0 lines).
- C1 evidence root SHA-256SUMS (22 entries) re-verified; nothing under C1 evidence was modified.
- **PRODUCTION_DELTA = NONE.** No production source, tool permission, approval semantics,
  protection, resource scope, parser classification, environment, packaging policy or
  source-admission criterion was changed. A refusal remains a refusal.

## W1 — MANDATORY SOURCE ADMISSION

Two incumbent gates compose the mandatory admission path in `scripts/build_dogfood_vsix_lib.py`
(the canonical dogfood VSIX builder):

1. `CANONICAL_SOURCE_DELIVERY_GATE = "bun run vscode:prepublish"` executed with
   `cwd=<checkout>/apps/vscode`. **EXIT 0.** Log `w1/gate-source-delivery-prepublish.log` — it ran
   `sync-parser-helper`, biome lint, `lint:proto`, `protos`, `tsc --noEmit`, `check-types:compat`,
   `check-types:webview`, `build:webview`, `esbuild --production`.
2. The mandatory VTK formal qualification stage: `bash tools/formal-verification/qualify.sh --adversarial`
   with `RECEIPT_OUT` (the incumbent wrapper; the packaging builder invokes it through
   `nix develop path:./tools/formal-verification`). In this sandbox the pinned Nix shell could not be
   built (the Nix fetcher cache sqlite is read-only here); the repository README explicitly sanctions
   the fallback — system `dafny`/`z3`/`node` are sufficient and `qualify.sh` reports what actually ran.
   Effective toolchain recorded in the receipt: `dafny 4.11.0` (the pin), `z3`, `node v22.23.2`,
   `bun 1.4.4`, `lemmascript 0.6.21`.

Attempt ledger (honest classification of three executions, all retained):

| attempt | log | outcome |
| --- | --- | --- |
| 0 | `w1/vtk-qualification-attempt0-env-fail.log` | `QUALIFICATION_VERDICT=FAIL` at `VERIFICATION_COVERAGE` — **environmental**: the gate's `mkdtemp` workdir lived in the sandbox-reaped `TMPDIR` (`clinemm-sandbox-temp-*`), so `gen-*/model.dfy` vanished mid-run. Not a source finding. |
| 1 | `w1/vtk-qualification-attempt1-typecheck-fail.log` | `QUALIFICATION_VERDICT=FAIL` at `TOCA_HANDOFF_EXTERNAL_GATE_EXECUTION`: child gate `vtk_toca.committed-handoff.correspondence.ts` failed `TYPECHECK` exit 2. Root cause: `sdk/packages/core/src/extensions/context/compaction.ts` referenced `@cline/shared` exports (`projectPredictiveContextPressure`, `CompactionShadowObservation.predictivePressureProjection`) present in `sdk/packages/shared/src` but missing from the committed built `dist` — a **stale SDK build artifact**, i.e. the W1 "applicable SDK freshness requirement". |
| 2 | `w1/gate-vtk-formal-qualification.log` | After `bun run build:sdk` (EXIT 0, `w1/build-sdk-freshness.log`): `QUALIFICATION_VERDICT=PASS`, `RESULT=PASS`, all four required scopes PASS. Receipt `w1/vtk-qualification-receipt.json`. |

The qualifying receipt's `production_source_sha256` binds the actual production sources the gate
qualified (renewal-policy, editor-auto-approval-policy, editor-path-authority,
local-working-copy-qualification). No expected digest was replaced, no gate disabled, no subject
excluded, no authorization fabricated.

## W2 — MANDATORY DAFNY AUDIT AND LOAD-BEARING PROOF ASSURANCE

- Toolchain: `dafny --version` = **4.11.0** (matches `tools/formal-verification/flake.nix` pin and
  `tools/formal-verification/gate/vtk-qualify.ts` `DAFNY_VERSION=4.11.0`).
- Subject: `tools/formal-verification/verification/aa0515c1.corpus-delivery-accounting.dfy`
  (515 lines; **no `include`** lines, so the closure is the file itself), sha256
  `22f2dc332a03fb2455d8de2ebb5f378ae8fe373f2780fe205d2d492c36247375`.
- `dafny verify` → **54 verified, 0 errors**, exit 0 (`w2/dafny-verify.log`).
- `dafny audit` → **"Dafny auditor completed with 0 findings"**, exit 0 (`w2/dafny-audit.log`).
  The audit report text itself was read; exit 0 alone was not treated as absence of findings.
- Repository no-bypass static scan (the incumbent `aa0505c1.formal-verify.ts` pattern set) →
  **0 findings** over `assume`, `{:axiom}`, `{:verify false}`, `expect`, `{:verify}`,
  bodyless lemma/function, `{:extern}`, `{:nowarn}`. 45 lemmas, 0 methods.
- Dispositions: no findings to dispose. Zero unjustified load-bearing assumptions, zero unintended
  verification bypasses, complete applicable closure covered. No warning was suppressed and no
  failed obligation was reclassified as a trusted premise.
- Proof domain (stated, not merely counted): a specification-relative accounting model over
  datatypes/functions/lemmas for F1–F12 — occurrence denominator conservation, complete-objective
  obligations, evidence identity/context/freshness reuse, refusal/guidance confers no authority,
  required consent and independent admission, identity distinctness, no promotion of non-success,
  material equivalence, improvement-claim preconditions, source/model ≠ native/live, and conserved
  frozen expectations. It proves nothing about OS enforcement and nothing about production
  correspondence; those are covered by executable correspondence evidence, not by the proof.
- Complementary (not substitutes) evidence, inherited and demonstrably applicable because the model,
  harness and comparator bytes are unchanged: C1 **8/8 semantic mutants rejected** and **13/13
  required correspondence rows** compared with **6/6 comparator sensitivity controls detected**
  (`CORRESPONDENCE_PASS`). No new campaign was invented.

## W3 — HOST EXECUTABLE OBLIGATIONS

- `bun factory/scripts/check-repository-hygiene.ts` → **EXIT 0**
  (`repository-root hygiene gate PASS: 25405 tracked paths, 0 ephemeral root fixtures,
  0 non-portable tracked paths`).
- `bun run protos && bunx tsc --noEmit && bun run check-types:compat && bun run check-types:webview`
  (apps/vscode) → **EXIT 0** (`w1/gate-extension-typecheck.log`).
- Gate byproducts were removed (the VTK gate's `harness_vtk05_correspondence-py/` output and the
  `sync-parser-helper` binary recopy the prepublish gate performed) so the committed subject is the
  qualified subject. No production file was kept modified.

## LIMITS AND NON-CLAIMS

- **Bounded source handoff, not packaging success.** No VSIX was built, installed or launched;
  `ARTIFACT_IDENTITY=NOT_PRODUCED`; `LIVE_QUALIFICATION=NOT_PERFORMED`.
- `LQA_TART_DEPENDENCY=NONE`. No native execution, no installed-runtime observation, no live UX
  measurement and no improvement claim.
- Parent C1 stays **D2**; the 49-occurrence ledger and the 0/49 independently established material
  results are unchanged. D1 here does not close the corpus and does not establish live enforcement.
- The `nix develop` pinned-shell route could not run in this sandbox; qualification ran through the
  incumbent wrapper with the same pinned Dafny 4.11.0 and a recorded effective toolchain identity
  (`z3_path=z3`, resolved from `PATH`).

```
D1 AA05_15_C2_ADMISSION_AND_PROOF_AUDIT_QUALIFIED: THIS DISPOSITION
D2 AA05_15_C2_RECEIPTS_PARTIAL: NOT THIS
D4 AA05_15_C2_ADMISSION_OR_PROOF_BLOCKED: NOT TRIGGERED
```
