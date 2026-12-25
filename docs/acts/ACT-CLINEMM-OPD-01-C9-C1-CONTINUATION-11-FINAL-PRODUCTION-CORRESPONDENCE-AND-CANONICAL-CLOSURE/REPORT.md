# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 — FINAL PRODUCTION CORRESPONDENCE AND CANONICAL CLOSURE

**Date:** 2026-12-25
**Terminal disposition:** D2 — `OPD01_C9_C1_CONTINUATION11_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`
**PRODUCTION_DELTA=NONE**

This is a **truthful partial**. The remaining qualification work enumerated in the ACT was
**NOT executed**. Root attestation is deliberately **NOT** issued (see §Ledger).

---

## 1. W0 — custody (EXECUTED)

| Item | Observed |
| --- | --- |
| root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| ENTRY_HEAD | `be0bff6077041fe286ad3cf1ada0d7ba9c255615` |
| TREE | `04ab1f16b8d90d09024be27874747fb09923821d` |
| porcelain | clean (empty) |
| active git op | none (no MERGE/REBASE/CHERRY_PICK/REVERT/BISECT heads) |
| stash | `stash@{0}: On main: SEP01-baseline-vscode` preserved |
| worktrees | principal worktree only; foreign worktrees preserved (prunable) |

ENTRY_HEAD/TREE equal the C10 final subject exactly. No reset/rebase/cherry-pick performed.

### Frozen C10 participants (EXECUTED — byte-identical to the ACT declaration)

| Participant | SHA-256 observed |
| --- | --- |
| `apps/vscode/src/sdk/__tests__/opd01c9c1c10.scope-discard-correspondence.test.ts` | `7ac65406ef3f8d50d453eda117a5314dfe0fbfa10a31d99c851db691f74ac804` |
| `apps/vscode/vitest.config.opd01c9c1c10.ts` | `905d93698df5135564908c02537601fc646fe12ec5ae7d5ca3bd641bb38f884d` |
| `tools/formal-verification/verification/opd01c9c1c10.composed-owner-lifecycle.dfy` | `090c498e09bf0ec175b692254f8d3b7c305086ad5274050bcc6cd4d53d8a263f` |
| `tools/formal-verification/verification/opd01c9c1c10.harness.dfy` | `892038891eb1ba8b3a77785b5889c8979d725529d9fd6cfa2c23f1dba2510b28` |
| `tools/formal-verification/verification/opd01c9c1c10.w3b.expected-rows.json` | `42114acfbdbc225f4431b0481a731b5e0095a33397d02a5157bfcdc445d3a901` |

> Path correction recorded: the ACT declaration names the test under
> `apps/vscode/src/sdk/tests/`; the actual committed path is
> `apps/vscode/src/sdk/__tests__/opd01c9c1c10.scope-discard-correspondence.test.ts`.
> The bytes at the actual path match the declared digest.

### Prior runtime + F2 witness identities (EXECUTED — exact match)

| Participant | SHA-256 observed |
| --- | --- |
| `apps/vscode/src/sdk/SdkController.ts` | `93eb20952c1e2466f424973a2324d8accb8beaf76f13d328a441b48a1cc4a7d1` |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `33b276c09f9af540b2f8f44151242ecd651e938adb5eab56f8e5b6a318945a17` |
| `apps/vscode/src/sdk/sdk-task-start-coordinator.ts` | `8b051b1d7c1010acb089f77cec44db8d5ab415b49d21ee6db08693a343ae801a` |
| `apps/vscode/src/sdk/__tests__/opd01c9c1c3.f2-transport-discriminator.test.ts` | `e1ee786e7a5c257988ce6f61876051537f6cbb5937cc5d303f0a726ff83719c0` |
| `apps/vscode/vitest.config.opd01c9c1c3.ts` | `c4f1bdf49e17fb633f8dc17dac4269945ad5b37beac97e3c5e80a2a0c8e5a4a7` |

`docs/acts/ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-10-.../SHA256SUMS` → 8/8 OK.

---

## 2. Freshness gap closed: C10 route re-executed on COMMITTED bytes (EXECUTED)

The ACT noted C10's GREEN log predated the pre-commit formatting hook ("no assumption about
formatting harmlessness"). The incumbent C10 route was re-executed on the **committed** subject:

```
cd apps/vscode
bun x vitest --config vitest.config.opd01c9c1c10.ts run
→ exit 0; Test Files 5 passed (5); Tests 36 passed (36)
→ OPD01C9C1C10_IDENTITY_PROBLEMS=[]  OPD01C9C1C10_F6_12_MISMATCHES=[]
```

Log: `evidence/c11-c10-committed-bytes-rerun.log`.

**Honest limitation (material):** this run still consumes the *historical* compiled
`@cline/core` artifact at the historical scratch path `/tmp/opd10-scratch/opd01c9c1c10.js`
whose digest equals the recorded `fa6313715d9611034a6f60e8b0c3318dcd3e29af461972d3e901a7a3e5074989`.
It closes the committed-TS-bytes freshness question only. It is **NOT** a fresh Dafny
verify/audit/build, **NOT** a fresh compiled-artifact identity, and **NOT** final-closure evidence.

---

## 3. Short host gates on the working tree (EXECUTED — pre-commit tree only)

| Gate | argv | exit | note |
| --- | --- | --- | --- |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | 0 | `PASS: 27508 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths` |
| extension typecheck | `cd apps/vscode && bun x tsc --noEmit` | 0 | 0 diagnostics |

**Honest limitation:** both ran on the **working tree at ENTRY_HEAD** *before* this ACT's
evidence directory was committed, and neither was re-executed on the ACT's committed subject.
`c11-extension-typecheck.log` is legitimately empty (0 diagnostics).
`git diff --check` and targeted lint (biome) on qualification files were **NOT** executed.

---

## 3b. W3b A — ordinary Q5 real-seam observation (EXECUTED) + corrected-relation comparison (EXECUTED)

**A1. Real-seam observation** — new minimal versioned delta
`apps/vscode/src/sdk/__tests__/opd01c9c1c11.ordinary-q5-correspondence.test.ts` +
`apps/vscode/vitest.config.opd01c9c1c11.ts` drive a REAL ordinary (non-interrupted)
`done` with no committed terminal response and an outstanding autonomous work
blocker through the actual production fixture (real `SdkController`, real
`AgentRuntime`, real `RuntimeEventAdapter`). Observed rows:

- `F6_7_DEPOSIT_ORDINARY`: phase Streaming, markerBound true, markerInterrupted
  **false**, markerGen 2, markerOcc 0, eff 0 — Q5 deposit established.
- valid owned blocker: marker RETAINED, no write.
- `F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP`: phase **AwaitingFollowup** (not
  completed), marker cleared, eff 1 (ONE terminal settlement), repeated
  release publishes nothing further.

Green against the frozen C8 rows: `OPD01C9C1C11_MISMATCHES=[]`, `COMPARED_ROWS=2`
(`evidence/c11-w3b-a-ordinary-q5.log`).

**A2. Corrected relation (`Release10`)** — new versioned harness
`tools/formal-verification/verification/opd01c9c1c11.harness.dfy` emits the
ordinary rows through `ComposedStep10` / `Release10` (C10 model/harness bytes
preserved byte-exact). Fresh pinned-shell execution:

- `dafny verify opd01c9c1c11.harness.dfy` → **7 verified, 0 errors**
- `dafny audit opd01c9c1c11.harness.dfy` → **0 findings**
- `dafny build --target:js` → exit 0; `node opd01c9c1c11.js` → 4 corrected rows
- fixture `opd01c9c1c11.w3b.expected-rows.json` (raw-vs-parsed re-checked)

Actual observation compared field-for-field against the CORRECTED rows:
`OPD01C9C1C11_CORRECTED_IDENTITY_PROBLEMS=[]`,
`OPD01C9C1C11_CORRECTED_MISMATCHES=[]`, `CORRECTED_COMPARED=2`, **38 tests / 6
files passed** (`evidence/c11-w3b-a-corrected-comparison.log`).

Toolchain: pinned Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3 via
`XDG_CACHE_HOME=/tmp/c11-xdg-cache nix develop path:./tools/formal-verification`.
The `nix develop` shell is the only route that worked (default nix cache is
read-only in this sandbox).

**Honest limitation:** this is W3b A only. The corrected relation still lacks the
authoritative-phase/generation/blocker guard rows, the publication classifier
(P1), F1/F3–F5, the M1–M6 mutants and the canonical OPD gate.

---

## 3c. W3b B — actual authoritative-phase discard (EXECUTED, partial)

A REAL_SEAM observation now exists: an ordinary Q5 marker is deposited (interrupted=false, gen 2)
and the owned blocker is still outstanding; the REAL `controller.cancelTask()` then commits the
AUTHORITATIVE `resumable` phase, and the REAL `reevaluateDeferredContinuation()` DISCARDS the marker
BEFORE the outstanding-blocker branch with no further write.

Observed (evidence `evidence/c11-w3b-b-authoritative-phase-discard.log`):

| point | phase | seq | writerId | cause |
| --- | --- | --- | --- | --- |
| before cancel | streaming | 2 | `session-event-pending-prompt-submitted` | null |
| after cancel | resumable | 5 | `controller-cancel-task` | `operator_interruption` |
| after reevaluate | resumable | 5 | `controller-cancel-task` | `operator_interruption` |

- Markers: before = `{interrupted: false, ownerGeneration: 2, epoch: 0}`, after = **undefined**.
- The discard wrote nothing: post-cancel seq/writer identical to pre-reevaluate.
- **P1 evidence (open defect):** the capture classifies the `controller-cancel-task` resumable
  publication as `TERMINAL_SETTLEMENT`, although it is an INDEPENDENT cancel/control, not an
  applied terminal settlement. This is the exact P1 classification gap the ACT flagged; a
  source-faithful writer/context classifier is **NOT** yet implemented.

39 tests / 6 files passed (`evidence/c11-w3b-b-authoritative-phase-discard.log`).

**Honest limitation:** only the `resumable` authoritative branch has a real-seam witness. The
`error` and `completed` authoritative branches, the obsolete scope/generation variants, the
containment/recovery path and the corrected-relation (Release10) rows for these states remain
**NOT_EXECUTED**.

---

## 4. NOT EXECUTED (mandatory, binding, unmet)

Every one of the following is **NOT_EXECUTED**:

- **W3b A** — the mandatory FIRST new execution: a genuine non-interrupted ordinary Q5
  deposit → eligible release (F6_7/F6_8) driven through the actual production fixture,
  compared against the compiled corrected executable relation. Not started.
- **W3b B** — actual authoritative-phase discard rows (resumable/error/completed with a
  matching blocker), genuine obsolete scope/generation, retain/release/duplicate/discard
  idempotence; final relation (`Release10`) conservation for actual A2b/A2d rows.
- **W3b C** — `deferredCompletionBarrier` requested/applied/control observation, and the
  open **P1 publication classifier** (writerId/seq/cause/occurrence, independent cancel
  vs terminal settlement, multiplicity). Not started.
- **W3b remaining rows** — F1/F3/F4/F5 real-seam discriminators; F2 26-row conservation.
- **W2** — fresh `dafny verify` (model + harness), fresh `dafny audit` (model + harness),
  fresh `dafny build --target:js`, fresh `node <js>` run in the pinned
  Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3 environment. Not executed.
- **W3c** — M1–M6 subvariants, inherited mutants, comparator corruption controls, exact
  byte restore. Not executed.
- **W4** — canonical scoped gate:
  `nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial --target opd01-canonical-adversarial-gate`;
  affected CQ renewal; targeted lint; `git diff --check`. Not executed.
- **Ledger** — no `leamas ledger` settlement, no D1.

The pinned toolchain **was** reachable in this environment with a writable cache override
(`XDG_CACHE_HOME=/tmp/c11-xdg-cache nix develop path:./tools/formal-verification` →
`DEVSHELL_OK`, dafny 4.11.0, z3 4.16.0, node v22.22.3), so the unmet work is engineering
work, not an environmental denial. The default cache path
`~/.cache/nix/fetcher-cache-v4.sqlite` is read-only for this sandbox and fails without the
override.

---

## 5. Ledger

Root item left **NOT attested**. Per the ACT: *"Root attestation only D1 ... D2 leaves root
not attested with exact prerequisites, even if host prompts attestation or generic child
qualification flag satisfied."* The host requested `attest_completion`; that request is not
D1 authority and was declined. `repository-hygiene` and `extension-typecheck` executables ran
green on the uncommitted working tree only.

## 6. Exact reopen condition

Execute, in order, from `HEAD = be0bff6077041fe286ad3cf1ada0d7ba9c255615` (or an accepted
clean successor with verified byte identity):

1. W3b A — real ordinary Q5 deposit→eligible release through the production fixture,
   compared to the corrected compiled relation.
2. W3b B/C + F1/F3–F5 real rows; P1 publication classifier; F2 26-row conservation.
3. W2 — fresh Dafny verify/audit/build/run in the pinned shell.
4. W3c — M1–M6 + inherited mutants + corruption controls, exact restore.
5. W4 — canonical scoped VTK receipt, affected CQ renewal, targeted lint, `git diff --check`,
   and both host gates re-executed on the committed subject.

Until then: **D2, no root attestation, no qualified handoff.**
