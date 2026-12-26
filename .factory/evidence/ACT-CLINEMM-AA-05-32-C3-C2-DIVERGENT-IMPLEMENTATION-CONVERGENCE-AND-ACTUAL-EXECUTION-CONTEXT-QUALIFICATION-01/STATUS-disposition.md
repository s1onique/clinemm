# ACT-CLINEMM-AA-05-32-C3-C2 — disposition (terminal report of this session)

ACT: ACT-CLINEMM-AA-05-32-C3-C2-DIVERGENT-IMPLEMENTATION-CONVERGENCE-AND-ACTUAL-EXECUTION-CONTEXT-QUALIFICATION-01
Checkout: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm (s1onique/clinemm, main)
CONVERGENCE_BASE: 8ec9d953e76e4eeb7052a883f66132af753d66ac (untouched by commit; W2 edits are UNCOMMITTED)

## Disposition

**D2 AA05_32_C3_C2_PARTIAL_EXACT_REOPEN_REQUIRED** — no D1 claim.

Executed and evidenced:
- W0 convergence (attested): archive ref backup/aa0532-c3c1-alternative-6fe1e38a8 → 6fe1e38a8; guarded
  empty-selection rebase onto 8ec9d953e; clean tree; stashes/worktrees unchanged.
- W1 real-route discriminator (attested): panel P/N1/N2/N3/C + R02/R03/(F07)/R04/E1 measured on the
  base BEFORE any production edit. N1, N2, R04 = RED_REPRODUCED; P, N3, C, R02, E1 conserved; F07
  demonstrated (completion-time request). Raw rows in W1-rows-raw.txt.
- W2 bounded correction (attested): two one-site repairs at owning seams
  (vscode-run-commands-tool.ts + toolchain-readiness-diagnostic.ts: withhold an unestablished
  terminal launch context with reason EFFECTIVE_CONTEXT_UNESTABLISHED;
  toolchain-readiness-observation-provider.ts: effective binding is part of the supersession key).
  Same-case GREEN 9/9; isolated ablations reproduced the intended failures and restored GREEN;
  three obsolete declared-equivalence expectations replaced by explicit route-withholding controls.
- W3 measured (checkpointed, NOT attested): 8 named suites 146/146 GREEN on the corrected subject
  after re-expressing 16 obsolete ordinary-route positives as route-withholding controls; focused
  canonical lint (apps/vscode biome.jsonc scope) checked 8 files, exit 0. C1/C2/C3/C5/C7 measured;
  C4 and C6 PARTIAL.

Missing / blocked (exact reopen list):
1. W4 formal receipts: pinned Dafny 4.11.0 and z3 are NOT installed on this host (only
   fake-gradlew-for-dafny exists). No model, no verify/audit, no M01–M13 semantic mutants, no
   compiled oracle/comparator, no negative controls executed.
2. W3 residual direct families: C4 complete-vs-overlay/merge launch semantics; C6 external /
   protected write-destination refusal; a single frozen per-key C1–C7 schema artifact.
3. W5 not reached: no commit, no SHA256SUMS seal, no canonical repository-hygiene /
   extension-typecheck gates on a committed subject, no host-child verification.
4. Runtime mismatch unresolved: bun 1.4.4 observed vs 1.4.2 declared; node 22.22.3 only by
   absolute nix-store path (not on PATH). Operator provisioning or explicit exception required.

## Working-tree state (uncommitted)

Modified production files: apps/vscode/src/sdk/vscode-run-commands-tool.ts,
apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts,
apps/vscode/src/sdk/toolchain-readiness-observation-provider.ts.
Modified witnesses: aa0524c1, aa0524c2, aa0527c1, aa0531c1 (route-withholding controls).
New witness: apps/vscode/src/sdk/aa0532c3c2.real-route-discriminator.witness.test.ts.
New ACT-owned evidence under this directory: W0-convergence-custody.md, W1-real-route-discriminator.md,
W1-rows-raw.txt, W2-bounded-correction.md, W2-rows-raw.txt, W2-ablation1-rows.txt,
W3-named-suites-and-direct-families.md, STATUS-disposition.md.
No push, no VSIX packaging, no ledger hand-edit, no foreign checkout touched.
