# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-12 — REMAINING CORRESPONDENCE AND CANONICAL QUALIFICATION CLOSURE

**Date:** 2026-12-25
**Terminal disposition:** D2 — `OPD01_C9_C1_CONTINUATION12_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`
**PRODUCTION_DELTA=NONE**

This is a **truthful partial**. The remaining qualification work enumerated in the ACT
(F1/F3/F4/F5 real-seam rows, P1 classifier hardening, the ten C11 corrected-row comparisons,
F6 genuine supersession / correlated-error / distinct-completion-barrier source mapping,
W3c M1–M6 semantic mutants + corruption controls + restore, W4 canonical scoped OPD gate
registration + affected CQ renewal, and the two host gates as child settlement) was **NOT
executed**. Root attestation is deliberately **NOT** issued (see §Ledger).

What WAS executed and is honestly evidenced below: W0 custody re-verified, and a **fresh**
W2 pinned-shell Dafny verify + audit + compiled-JS + node run of the incumbent final model
(C10) and harness (C11) **on the committed bytes**, plus a committed-bytes re-execution of
the C11 vitest route.

---

## 1. W0 — custody (EXECUTED)

Observed on `2026-12-25` (log `evidence/c12-w0-custody.log`):

| Item | Observed |
| --- | --- |
| root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| ENTRY_HEAD | `bb7132e514aa905996e6892e11a2381587902653` |
| TREE | `39045ccdc771598fd3b445215339598b8e9e6644` |
| porcelain | clean (empty) |
| stash | `stash@{0}: On main: SEP01-baseline-vscode` preserved |
| worktrees | principal + foreign prunable worktrees preserved untouched; no git locks |

**Frozen baseline SHA-256 (EXECUTED — 12/12 match the ACT declaration):** all twelve
participants verify byte-identical. The ACT declaration names three test files under
`apps/vscode/src/sdk/tests/`; the actual committed path is `__tests__/` and the bytes there
match the declared digests exactly (same path-notation correction the C11 report recorded).

**C11 evidence manifest:** `shasum -a 256 -c` over
`docs/acts/ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11-.../SHA256SUMS` → **81/81 OK**.

**Production delta:** the three runtime participants (`SdkController.ts`,
`sdk-session-event-coordinator.ts`, `sdk-task-start-coordinator.ts`) are **unchanged** since
the accepted C11 subject `5fe6ed5d` (empty diff). The drift between the historical C11
subject and this checkout is confined to unrelated CQ-integration files and is not reverted.

---

## 2. W2 — FRESH pinned verify + audit + compiled JS + node on COMMITTED bytes (EXECUTED)

Toolchain actually observed (pinned shell `XDG_CACHE_HOME=/tmp/c12-xdg-cache nix develop
path:./tools/formal-verification`):

- Dafny **4.11.0**, Z3 **4.16.0**, Node **v22.22.3**.
- `bun` is **not** in the pinned shell; it is on the host PATH (`~/.bun/bin/bun`). Used for
  the vitest route only; not required by Dafny.

Fresh results on `HEAD = bb7132e51` (log `evidence/c12-w2-fresh-verify-audit.log`):

| Command | Result |
| --- | --- |
| `dafny verify opd01c9c1c10.composed-owner-lifecycle.dfy` | **22 verified, 0 errors** |
| `dafny verify opd01c9c1c11.harness.dfy` | **9 verified, 0 errors** |
| `dafny audit opd01c9c1c10.composed-owner-lifecycle.dfy` | **0 findings** |
| `dafny audit opd01c9c1c11.harness.dfy` | **0 findings** |
| `dafny build --target:js opd01c9c1c11.harness.dfy` | exit 0 → `/tmp/c12-scratch/opd01c9c1c11.js` (sha256 `237391d868f93d9dd29a1862235702ae261e6292a7d7cecce4d8934113454292`) |
| `node .../opd01c9c1c11.js` (NODE_PATH=`tools/formal-verification/node_modules`, no install) | exit 0, **10 corrected rows** emitted, byte-identical to the frozen C11 fixture rows |

**Honest limitation:** this is the *incumbent* C10/C11 closure, not a new C12 successor
model/harness; the compiled artifact was built under a qualification scratch path
(`/tmp/c12-scratch`) and its digest matches the historical C11 compiled identity
(`237391d8…`), confirming the committed model/harness bytes still reproduce it. Gate-owned
receipt binding, transitive-include register and strict roster are **not** yet produced.

---

## 3. C11 route re-executed on committed bytes (EXECUTED)

`cd apps/vscode && bun x vitest --config vitest.config.opd01c9c1c11.ts run`
→ exit 0, **7 files / 55 tests passed** (log `evidence/c12-c11-route-committed.log`).
The C11 comparator corruption controls (field mismatch, malformed, missing, unknown-field,
duplicate case-id, partial row) all reported their discriminating output on this run. This is
a committed-bytes re-execution of inherited C11 evidence, not new correspondence.

---

## 4. NOT EXECUTED (mandatory, binding, unmet)

- **W3b A — F1/F3/F4/F5** real-seam rows compared field-for-field against a freshly compiled
  executable model: **NOT EXECUTED**. No new F1/F3 comparison row was produced.
- **W3b B — F6**:
  - ten C11 corrected expected rows → six compared in C11; the four un-compared
    (`C11_F6_8B`, `C11_F6_8C`, `C11_F6_3`, `C11_F6_10`) **NOT** independently compared here;
  - genuine supersession/scope/generation discard through a registered producer: **NOT**
    freshly observed here;
  - **correlated error** route (real run-failed + matching done as one occurrence): **NOT**
    produced; C11's mixed/stagnation error remains historical;
  - **distinct completion barrier** requested/applied/control roster reconciliation: **NOT**
    re-run here.
- **P1** — committed-writer-context occurrence classifier hardening: **NOT** executed.
- **W3c** — M1–M6 remaining/conditional semantic mutants, corruption controls, exact-byte
  restore: **NOT** executed here (C11's 24 self-authored kills + 25 inherited canonical
  rejects remain historical).
- **W4** — canonical scoped OPD target registration (`OPD_TARGET` currently registers only
  c3c3/c8/c5c5), native scoped VTK PASS, affected bound CQ renewal: **NOT** executed.
- **Host gates** (`bun factory/scripts/check-repository-hygiene.ts`,
  `cd apps/vscode && bunx tsc --noEmit`) as child settlement on the final committed subject:
  **NOT** executed; children remain unsettled.

The pinned toolchain **is** reachable with a writable cache override
(`XDG_CACHE_HOME=/tmp/c12-xdg-cache nix develop path:./tools/formal-verification`), and the
C11 vitest route **does** run green on committed bytes in this sandbox, so the unmet work is
engineering work, not an environmental denial.

---

## 5. Ledger

Root item left **NOT attested**. Per the ACT: *"Root attestation only if D1 is substantively
established ... D2 leaves root not attested with actual blocked technical/host prerequisites
(no claim completion even if generic child qualification flag satisfied or host asks)."* The
host requested `attest_completion`; that request is not D1 authority and was **declined**.
Children (`repository-hygiene`, `extension-typecheck`) remain unsettled and are host-verified
executable checks; they were not self-settled.

## 6. Exact reopen condition

Execute, in order, from `HEAD` clean main with `PRODUCTION_DELTA=NONE`:

1. **W3b A** — add the missing F1/F3/F4/F5 real-seam correspondence rows, compared against a
   freshly compiled executable C12 model/harness (no hardcoded historical `/tmp` artifacts).
2. **W3b B** — compare the four un-compared C11 corrected rows; produce genuine
   supersession/scope/generation discard through a registered producer; a real correlated
   error route; and reconcile the distinct completion-barrier requested/applied/control
   observations.
3. **P1** — one authoritative committed-publication classifier capture.
4. **W3c** — remaining M1–M6 mutants + comparator corruption controls + exact-byte restore.
5. **W4** — register the C12 closure in `OPD_TARGET`, run the canonical scoped gate
   (`nix develop path:./tools/formal-verification --command bash
   tools/formal-verification/qualify.sh --adversarial --target opd01-canonical-adversarial-gate`),
   renew affected bound CQ (OPD stays intentionally unbound/report-only if unchanged).
6. Run targeted biome lint + `git diff --check`, commit, and execute the two host gates on the
   final committed subject; then, and only then, root attestation if D1 holds.

Until then: **D2, no root attestation, no qualified handoff.**
