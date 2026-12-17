# Core typecheck baseline comparison

Baseline (pre-change, recorded W0): exit 2, 56 diagnostics across 20 files (per-file counts captured).
After correction: exit 2, same 20 files and same 56 diagnostics. No file added; no ACT-owned diagnostic.
During W3 a transient ACT-introduced diagnostic (message-builder.ts TS2559) was observed and immediately fixed by widening runtimeOwnedAttributionMetadata's parameter to unknown; it is absent from the final log.
zero ACT-owned diagnostics in: agent-message-codec.ts, message-builder.ts, recovery-delivery-authority.rid02.c1*.test.ts.
vscode check-types: exit 0.
