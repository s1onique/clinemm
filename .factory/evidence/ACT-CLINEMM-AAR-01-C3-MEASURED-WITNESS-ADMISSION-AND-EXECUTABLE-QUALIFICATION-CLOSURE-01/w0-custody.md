# AAR-01-C3 W0 — custody and admitted pre-existing artifact

Date: 2026-12-28
ACT: ACT-CLINEMM-AAR-01-C3-MEASURED-WITNESS-ADMISSION-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01

## Observed checkout

- Repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- HEAD: `4bf409c39c054c015e333ac281d61f63213d1679`
- HEAD tree: `5f505f1ecba6df08008219db27e4b8326301381e`
- `git status --short` at admission: exactly one entry —
  `?? apps/vscode/src/sdk/aar01c2.measured-receiving.witness.test.ts`
  (the explicitly authorized C2-owned untracked continuation artifact).

## Admitted artifact (before C3 edits)

- Path: `apps/vscode/src/sdk/aar01c2.measured-receiving.witness.test.ts`
- Observed SHA-256: `b38eade5a9e67e00872ee678ec1766051d66721331d97f261f5257623bb55116`
- Lines: 785
- Matches the authorized digest exactly; no foreign untracked artifact was touched.

## C1 frozen subject verification (all nine blobs hash-match the C1 manifest)

| Frozen file | Observed SHA-256 |
| --- | --- |
| sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts | 58e803eac24785f5cbf5a2c1ddb5fc8733a92c225bee12aa2dd5f1cd35ec390f |
| sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts | f90f8523cc5ec45a29227912e57c66b9a121dd19d45fe2b3b983c7af1b66c659 |
| sdk/packages/core/src/runtime/command-policy/command-risk-internal.ts | d7697f310f34b9c8dda5bf64e4ed079d0565dd9a1dbe66b8092c29e925569ab0 |
| apps/vscode/src/sdk/SdkController.ts | 0899179355e4eeaff6ca12697ec6582ca6c0978f1e92c8443468c96ec5cc7310 |
| apps/vscode/src/sdk/aar01c1.exact-parsed-operand-authority.witness.test.ts | f9d90acd377883f10e6fbf4ecd3b142be1ae559822cbe40cf2be33a6cdf87a08 |
| apps/vscode/src/sdk/aar01c1.paired-reformulation-panel.test.ts | af48e3636526e3b178a9540070e60196aa16eea9aebc79d92ef7e029de3ae604 |
| tools/formal-verification/verification/aar01c1.exact-parsed-operand-authority.dfy | e8c9098271fb92f13048bfb230544a0c9480f9593ff6bf49ec5b05f461c71046 |
| tools/formal-verification/verification/aar01c1.correspondence-harness.dfy | 0ac2a06141275fbd060a804088417c1e617cd195ae5f1300a6c0728613e1bba4 |
| tools/formal-verification/verification/aar01c1.correspondence-check.ts | a0875cd08441ab672e98a7a6f11c1696a15f9c48aa9ba3a9ec4b222d2ddd4561 |

C1 qualifying commit present in history: `a1fa1764c99bbf06b1cd4dfdd6c871c7a2833126`.

## Toolchain route (discovered once)

- Package runner: `~/.bun/bin/bun` (used with `--cwd apps/vscode` instead of a composed `cd &&`)
- Dafny: `/run/current-system/sw/bin/dafny` (4.11.0, per the frozen C1 verify receipt)
