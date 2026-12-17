# ACT-CLINEMM-EAC-TOCA-C5-C3 — Evidence Manifest

ACT_ID: ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01
Evidence root: `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01/`

## Source identity

- ENTRY_HEAD `985efeb0b28ba2ef7b17e9d6fe563038431f97db` / ENTRY_TREE `658e8a0858c56d4d79e0bb2e32f55e005b4fd8c4`
- LIVE_SOURCE_HEAD `b5aaed65878527a45645ffc21e5b3a4a1fa21f0a` (ancestor of entry)
- QUALIFICATION_SUBJECT_HEAD `960ec34f5da5956fba1c5c2213065d849e4f130b`
- QUALIFICATION_SUBJECT_TREE `61e7956b3c650eb5e27d262c0f85fc58012cfff9`
- Protected stashes: none present (`git stash list` empty)
- Evidence-only closure commit (no source/test/config delta vs 960ec34f): FINAL_HEAD/FINAL_TREE are this
  commit itself (self-reference not predicted).

## Changes in the qualification subject (960ec34f)

- `sdk/packages/shared/src/agents/types.ts` — declare `onToolResultCommitted` on `AgentConfig`.
- `sdk/packages/core/src/runtime/host/local-runtime-host.ts` — forward `onToolResultCommitted` into the
  `agentConfig` literal.
- `sdk/packages/core/src/runtime/config/agent-runtime-config-builder.ts` — forward `onToolResultCommitted`
  into `AgentRuntimeConfig`.
- `sdk/packages/core/src/runtime/host/deferred-terminal-settlement-commit-handoff.c5c3.probe.test.ts` — new
  RED/GREEN witness.

No config, gate, protocol or wire change. No temporary diagnostics.

## Files

- `recon.md` — W0 recon and seam map
- `incident-witness.json` — sanitized derived incident witness (raw archives not committed)
- `experiment-matrix.md` — RED/GREEN matrix and receipts
- `terminal-report.md` — terminal report and decision block
- `receipt-c5c3-red-vitest.log` — entry RED (3 failed / 1 passed)
- `receipt-c5c3-green-vitest.log` — post-repair GREEN (4/4)
- `receipt-c5c3-final-witness-vitest.log` — committed-subject witness + builder suite (20/20)
- `receipt-c5c3-final-typecheck.log` — `cd apps/vscode && bun run check-types` EXIT=0
- `receipt-c5c3-final-hygiene.log` — `bun run verify:repository-hygiene` exit 0
- `SHA-256SUMS` — hashes of the above files
