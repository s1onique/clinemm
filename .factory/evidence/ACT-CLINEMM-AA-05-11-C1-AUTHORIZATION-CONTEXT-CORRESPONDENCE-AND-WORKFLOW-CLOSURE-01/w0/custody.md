# W0 custody (ACT-CLINEMM-AA-05-11-C1)

ENTRY_HEAD = d7b0b1aa4ff99c0d5a1fefef04dbe3558a821689
ENTRY_TREE = 4da838a4ead30c368e35a4654b285d3b6ba426fd
- Operator-selected custody checkout: `.../SPbNIX/clinemm-fourth`, branch main, clean tracked/untracked on entry.
- Parent AA-05-11 evidence at this commit: `.factory/evidence/ACT-CLINEMM-AA-05-11-INCIDENT-INSPECTION-WORKFLOW-QUALIFICATION-01/` (15 manifest entries).
- Read-only authoring observation of sibling canonical `clinemm`: HEAD 2f23cc22a31b7e014150f1603a24b5c268eb9622 / tree 3307ec27868d30a1dd21d6f5f2671fa43e02acf5; unrelated untracked `sdk/packages/core/src/runtime/host/local-runtime-host.compaction-continuity01.c1.persistence.test.ts` PRESERVED untouched (not edited, staged, moved or deleted).
- No autonomous Git integration, network, packaging or installation performed. No VSIX produced.
- This is a custody-only checkout: the work is independent evidence/formal qualification labelled as such; no integrated D1 claimed.

## Tooling actually used (observed this session)
- dafny 4.11.0 (/run/current-system/sw/bin/dafny)
- node v22.22.3 (/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node)
- bun 1.4.4 (/Volumes/UserData/Users/chistyakov/.bun/bin/bun)
- nix develop was NOT usable (read-only nix fetcher cache: 'attempt to write a readonly database'); system dafny/node + repo node_modules were used instead and are reported as what actually ran.

## Parent manifest verification
- `shasum -a 256 -c SHA256SUMS` in the parent evidence root: 15/15 OK, EXIT=0 (w0/parent-manifest-verification.log). Re-verified at exit after this ACT's writes (parent evidence byte-exact, untouched).
