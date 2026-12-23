# W0 entry identity and custody (ACT-CLINEMM-AA-05-11-C2)

ENTRY_HEAD = f51b2165b9699ba5e7174b69f9003d39f467829e
ENTRY_TREE = 575c3f16c8f4d89f0de35e8face42c35ea2ad2f8c6
- Operator-designated custody checkout: `.../SPbNIX/clinemm-fourth`, clean tracked
  and untracked on entry. This is the C1 evidence successor commit; the work is
  independent test/measurement evidence labelled as such.
- Sibling canonical `clinemm` observed read-only at
  HEAD 2f23cc22a31b7e014150f1603a24b5c268eb9622 / tree
  3307ec27868d30a1dd21d6f5f2671fa43e02acf5 with two unrelated untracked test
  files (`apps/vscode/src/sdk/ccc01c1.resume-sanitizer-continuity.witness.test.ts`,
  `sdk/packages/core/src/runtime/host/local-runtime-host.compaction-continuity01.c1.persistence.test.ts`)
  PRESERVED untouched. No integration, fetch, reset, merge, staging of foreign
  files, packaging or installation was performed. No VSIX produced.
- Parent AA-05-11 evidence manifest re-verified byte-exact
  (w0/parent-manifest-verification.log, EXIT=0).
- C1 evidence manifest re-verified byte-exact (same log, EXIT=0).
- Production scope for this ACT is NONE; only an ACT-owned test harness and
  evidence were written.

## Tooling actually used (observed this session)
- bun 1.4.4 (/Volumes/UserData/Users/chistyakov/.bun/bin/bun) — vitest runner via
  `bun x vitest run --config vitest.config.ts`
- node v22 (vitest worker runtime under bun)
- No dafny / formal tool was invoked in this session (see terminal report W3
  section: NOT executed here; inherited receipts only).
