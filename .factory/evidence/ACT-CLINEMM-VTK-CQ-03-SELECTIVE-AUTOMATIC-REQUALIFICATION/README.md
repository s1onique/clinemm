# ACT-CLINEMM-VTK-CQ-03 — Selective Automatic Requalification (evidence index)

DEVELOPMENT-ONLY, bounded. Turns the read-only qualification freshness authority
into an explicit, deterministic selective requalification workflow and closes the
C1 publication-boundary P0 (registration-required scope-set conservation and
execution-subject provenance). No push, no VSIX, no CI integration, no scheduling,
no default gate change, no production/runtime change.

**Terminal disposition: D2 `CQ03_SELECTIVE_REQUALIFICATION_PARTIAL`.**

The bounded workflow, the W1 integrity repair and all twelve executable controls
(C01–C12) are delivered and green. The required genuine **supported STALE →
CURRENT** witness does NOT exist on the committed subject: all six STALE subjects
are `GATE_TARGET` receipts, which are unsupported by this ACT's frozen route
roster — such receipts never record the toolchain identity the status authority
requires, so a `GATE_TARGET` subject can never reach CURRENT. No `GATE_KERNEL`
subject is STALE (1 CURRENT, 6 UNKNOWN). See
`w2/supported-route-and-selection-contract.md` and `w4/witness-binding.md`.

| Identity | Value |
| --- | --- |
| ENTRY_HEAD / ENTRY_TREE | `76cf71f7de63080c9ece9582c6f653c5fb94ca15` / `8e81e4063fbaf698831bce2761e5c86872ac9791` |
| Predecessor (CQ-02-C1) final | `bd9ae23a39208d4109db972f58443f7d9b23cf83` / `c8ee0fefdb9c02d31d1c8450d2541eba7de9a65f` |
| W1+W2+W3 implementation commit | `40095ce8e76a57fbe5480135c9ad1c054f09e43e` / `abfa5950a2a4e8271b8ab8191fd234a95c74e1aa` |
| W2 real-seams commit (SUBJECT_HEAD/TREE) | `4ac1e19be7dc21bf18860984ab1ec78e3dedc0ff` / `418ee478be861b8e0eb632bc1f030fcd9c97ff81` |
| Evidence commit (FINAL) | this commit — discovered at execution time, never self-embedded |

## Contents

- `w0/custody-and-baseline.md` — custody, baseline inventory, preflight environment.
- `w0/preflight-environment.txt` — raw pinned-devShell toolchain identities.
- `w1/integrity-red-green.md` — W1 P0 reproduction (RED) and repair (GREEN).
- `w1/integrity-red-before-repair.txt` — raw RED transcript (0 pass / 3 fail).
- `w1/controls-status-observed.txt` — raw incumbent status suite (40 pass / 0 fail).
- `w2/supported-route-and-selection-contract.md` — frozen route roster, decision contract, unsupported reasons.
- `w2/controls-census.md` — frozen C01–C12 expected outcomes.
- `w2/controls-selective-observed.txt` — raw selective suite (9 pass / 0 fail).
- `w2/plan-head.json` / `w2/plan-head-human.txt` — read-only default plan on the committed subject.
- `w2/seam-preflight-and-drift-observed.json` — real preflight + drift probe on the committed subject.
- `w4/inventory-head.json` — full 21-subject inventory on the committed subject.
- `w4/witness-binding.md` — why no genuine STALE witness exists + exact reopen condition.
- `w4/limitations-and-final-report.md` — limitations + mandatory terminal report.
- `w4/gate-repository-hygiene.txt`, `w4/gate-extension-typecheck.txt` — authoritative gates.

## Conservation

No historical receipt, index entry, evidence file, protected stash or foreign
worktree was modified. The genuine C1 receipt
(`.factory/evidence/ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE/w3/qualify-receipt.json`,
sha256 `b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef`) and its
accepted-index entry `ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001` are untouched and still
report `CURRENT`.
