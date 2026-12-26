# Terminal report — AA-05-30-C2-C1

ACT: `ACT-CLINEMM-AA-05-30-C2-C1-SESSION-EVIDENCE-AUTHORITY-COMPOSITION-AND-FORMAL-QUALIFICATION-CLOSURE-01`
Continuation of C2 D2 (`AA05_30_C2_PARTIAL_EXACT_REOPEN_REQUIRED`).

## 1. Custody and identities

| Item | Value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Origin / branch | `s1onique/clinemm` / `main` |
| ENTRY HEAD | `3458591c0a57783eb51efc4686b260147ac7d694` |
| ENTRY TREE | `e805e35a5cae23ec4619fea57bf440f5505647b9` |
| QUALIFYING / FINAL HEAD | `a18bbb5b44887dce5320a2ed46c7ae9df073707a` |
| FINAL TREE | `a942517cd54e6e12e454fb42a4ef0967a4cc7043` |

C2 repair content conserved byte-identically (no rollback of integrated work).

## 2. W1 candidate branches

| Candidate | Branch | Production change |
| --- | --- | --- |
| 1 — ordinary command authority reservation | `RED_REPRODUCED` | bounded repair in `sandbox-policy.ts` |
| 2 — canonical namespace identity unavailable | `HALT_RED_NOT_REPRODUCED` | NONE |

`GENUINE_RED_REQUIRED_BEFORE_ANY_FURTHER_PRODUCTION_REPAIR` respected.

## 3. PRODUCTION_DELTA

**PRODUCTION_DELTA = BOUNDED_REPAIR** in `apps/vscode/src/sdk/sandbox-policy.ts`
(final sha256 `037b20bdf8640c9b4113028337a7eae5ae02db6bc8e57d4ed07d9c74ed62e961`):
`reservedHostSessionEvidenceRoots(writableRoots)` wired as
`readonlyRoots: [...reservedHostSessionEvidenceRoots(input.workspaceRoots)]`,
reusing incumbent `resolveSessionDataDir()` + `resolveRealPath` and the existing
`readonlyRoots` deny composition (last-match-wins). Same-case GREEN 6/6; isolated
ablation RED twice; byte-exact restore GREEN.

## 4. Formal and executable qualification

- `dafny verify` (4.11.0): exit 0 — **31 verified, 0 errors**; `dafny audit`: **0 findings**.
- Semantic mutants **M01–M13: 13/13 KILLED** (real verification errors, exit 4);
  baseline digest restored and re-verified green
  (`ee7c20e7522eaa0c2cf11a72fd0b31f2193785be7e6b37c0f2e6967038da4ee6`).
- Compiled oracle: `dafny run --target:py` → 1 verified, 0 errors, exit 0, 24 rows.
- Strict keyed typed comparator: **11/11 DIRECT cases, 44/44 fields**, 13 MODEL_ONLY
  keys declared with reasons, **10/10 negative controls rejected**.

## 5. Gates on the qualifying subject

- repository-hygiene: PASS, exit 0 (`28037 tracked paths, 0 ephemeral root fixtures`).
- extension-typecheck (`tsc -p apps/vscode/tsconfig.json --noEmit`): exit 0, no diagnostics.
- Focused witnesses: 6/6 GREEN.

## 6. Terminal disposition

**D1** — `AA05_30_C2_C1_SESSION_EVIDENCE_AUTHORITY_COMPOSITION_SOURCE_QUALIFIED`
at bounded **SOURCE** level: composition, lifecycle, reference/settlement and
parked-publication premises established with no unexplained necessary premise; the
one genuine RED produced a minimal ablation-proven repair; C2 repair conserved;
mandatory H1–H6 verify/audit, semantic mutants, compiled oracle/strict typed
comparator and negative controls complete; gates green; evidence sealed.

Ledger: children `repository-hygiene` and `extension-typecheck` requested for host
verification on this committed subject; root attested with this D1 account.
Technical state and ledger state are reported separately.

## 7. Residuals (explicit, no overclaim)

- External OS enforcement premise: the emitted seatbelt profile is assumed enforced
  by the OS; **NATIVE_ENFORCEMENT = NOT_EXECUTED**, no native/live claim.
- Canonicalization / nearest-existing-ancestor premise is external; no TOCTOU claim.
- MODEL_ONLY keys (13) are declared model-side only and never substituted.
- `AA0529_PUBLICATION = OPEN/PARKED`; `MODEL_SELECTION = NOT_EXECUTED`;
  `LIVE = NOT_OBSERVED`; `ARTIFACT = UNBOUND`; `UX_IMPROVEMENT = UNMEASURED`.
- No historical storage purity, all-command admission, native enforcement, TOCTOU
  or measured UX claim. No automatic successor; no new state machine; no testbed.
