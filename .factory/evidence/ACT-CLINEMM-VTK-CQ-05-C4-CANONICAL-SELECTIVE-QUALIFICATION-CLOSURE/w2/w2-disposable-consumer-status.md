# W2 — Disposable consumer execution (source repair committed; NOT exercised)

`vtk10.canonical-artifact.campaign.ts` no longer writes into the canonical
checkout. The predecessor wrote built bytes + sidecars + metadata to
`<canonical>/apps/vscode/elm/task-work-ledger/vendor/`. The repair:

- creates a disposable consumer checkout (`mkdtempSync`) extracted from the SAME
  committed execution tree (`git archive <commit> -- apps/vscode`), links the
  workspace `node_modules` read-only through a symlink, removes any committed
  vendor outputs from the disposable tree and copies ONLY the build-1 vendor
  outputs (artifact, `.sha256` sidecar, `.build.json`, source sidecars) into it;
- runs the L3 production-seam vitest suites with `cwd` = the disposable consumer
  `apps/vscode`;
- drives the REAL integrity-gated production loader
  (`loadTaskWorkLedgerKernel`) on the exact built bytes at the production path
  inside the disposable checkout and records `loader-correspondence.json`
  (production path, size, sha256, metadata digest, sidecar digest, admitted).

STATUS: implementation committed; **NOT executed** in this ACT. Therefore the
C3 scoped `CANONICAL_SELECTIVE_EXECUTION_HOLD` in `selective-requalify.ts` was
RETAINED unchanged (the canonical route still cannot be launched). No claim of
disposable-route containment is made beyond the committed source review; the
before/after canonical vendor byte conservation under execution was NOT measured
in this run.
