# C5-C3-C2 — evidence manifest

Compact, content-addressed evidence for the W1 first meaningful commit of
ACT-CLINEMM-EAC-TOCA-C5-C3-C2-FORMAL-AND-CORRESPONDENCE-CLOSURE-01.

## Files

- `model-and-assumptions.md` — model / theorem / assumption map for L01–L08.
- `terminal-report.md` — D2 terminal report and terminal decision block.
- `raw/dafny-verify-full.log` — `dafny verify` output incl. `DAFNY_VERIFY_EXIT=0`.
- `raw/dafny-audit.log` — `dafny audit` output incl. `DAFNY_AUDIT_EXIT=0`.
- `SHA-256SUMS` — checksums over all evidence files listed here.

## Subject identity (this commit)

- Model: `tools/formal-verification/verification/vtk_toca.committed-handoff-settlement.dfy`
  sha256 `6b390851b24a7e6a6d9090da3e0989c327039881674b40e8d3fd3320710ae983`.

## Verification

`SHA-256SUMS` covers every file above; verify with
`shasum -a 256 -c SHA-256SUMS` from this directory. Predecessor evidence roots
(C5-C3 and C5-C3-C1) are preserved byte-for-byte and are not copied here.
