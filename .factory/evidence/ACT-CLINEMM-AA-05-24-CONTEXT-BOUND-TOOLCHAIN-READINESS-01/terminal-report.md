# ACT-CLINEMM-AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01

Status: **D1 AA05_24_CONTEXT_BOUND_TOOLCHAIN_READINESS_SOURCE_QUALIFIED** (bounded
source qualification only; operator toolchain readiness remains UNKNOWN).

## Denominator

69 frozen occurrences (AA-05-23 ledger, unmodified). Nine existing keys:
N03, N04, N05, N06, P03, P04, Q03, Q04, Q05. No new occurrence and no
denominator expansion. SDT-01 / SDT-01-C1 / SDT-01-C2 ARE merged at ENTRY_HEAD
(`765c235a7`), so the SDT-01 witness file now EXISTS — the AA-05-23 Q03 assertion
`sdt01WitnessPresent=false` is a stale predecessor assertion and is reported as
such, not repaired and not used.

## RED (before) — the reproduced gap

`apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts` exposed a single
context-free `readiness` scalar; its only production call site
(`vscode-run-commands-tool.ts` exit-code branch) supplied nothing, so readiness
was `UNKNOWN` forever with static prose: no per-tool status, no reason token, no
operator next step. A bare `readiness: "KNOWN_AVAILABLE"` honoured blindly, with
no tool identity, execution context, configuration revision or freshness.

## GREEN (after) — production delta

1. `toolchain-readiness-diagnostic.ts`: additive context-bound readiness contract
   (`ToolchainExecutionContext`, `TrustedToolchainObservation`,
   `ToolchainReadinessReason`, `deriveContextBoundToolchainReadiness`,
   `formatToolchainReadinessStatusLines`, `sanitizeContextToken`,
   `TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS`). Per-tool status in the INCUMBENT
   vocabulary (KNOWN_AVAILABLE / KNOWN_UNAVAILABLE / UNKNOWN) + one reason + one
   operator next step; only a fresh, context-matched, tool-matched observation
   from a trusted host source establishes readiness; wrong tool / environment /
   package / obsolete configuration / stale evidence are rejected; untrusted
   shapes rejected; path-shaped context labels REDACTED.
2. `vscode-run-commands-tool.ts`: new trusted-hook option
   `getToolchainReadinessObservations` (the ONLY accepted evidence source),
   `buildToolchainReadinessRequest`, `resolveToolchainReadinessLines`,
   `resolveToolchainConfigurationRevision`, trailing `getToolchainReadiness`
   parameter on `executeForeground`, and readiness lines appended after the
   incumbent diagnostic line on a non-zero exit.

No probe, no subprocess, no PATH change, no discovery, no admission/consent/
containment/editor-authority change, no package installation.

## Necessity

With the delta removed, `executeForeground` emits no `[toolchain-readiness]`
lines and no per-tool status/reason/next step exists (RED probes recorded in the
W0 checkpoint: `readiness=UNKNOWN` with static prose only). Restored, the
witness observes the per-tool contract. Incumbent
`toolchain-readiness-diagnostic.test.ts` 13/13 unchanged.

## W1 witness

`apps/vscode/src/sdk/aa0524.context-bound-toolchain-readiness.witness.test.ts`
20/20 passed (vitest 4.1.10) driving the REAL `executeForeground` seam.

## W2 formal qualification (fresh, pinned)

- Dafny 4.11.0 verify `aa0524.context-bound-toolchain-readiness.dfy`: **41 verified, 0 errors** (w2/dafny-verify.log).
- Mutants: **7/7 rejected at the intended property** R1-R7 (w2/mutants.log).
- Oracle `aa0524.correspondence-harness.dfy` compiled+executed (`dafny run --target:py`, exit 0): 18 AA0524_ROW + 7 AA0524_MODEL_ONLY rows.
- Comparator `w2/compare-rows.py`: **CORRESPONDENCE_PASS**, 18/18 matched, 0 problems, SELFTEST_ALL_REJECTED=True (9 sensitivity mutations).

## W3 gates (local receipts; host settlement is separate)

- repository-hygiene: PASS, exit 0 (w3/repository-hygiene.log).
- extension-typecheck (`bun -F @cline/vscode typecheck`): exit 0 (w3/extension-typecheck.log).
- Witness regression: 85 passed / 1 failed; the single failure is the STALE
  AA-05-23 Q03 assertion `sdt01WitnessPresent=false` (SDT-01 merged at
  ENTRY_HEAD). Not caused by this delta and not modified (frozen predecessor
  witness preserved).

## Outstanding operator-owned prerequisites

1. Configure the toolchain (or have the host record a trusted observation) in
   the environment commands actually run in; actual readiness is `UNKNOWN`
   until then.
2. Establish the installed artifact identity and re-verify the status against
   trusted toolchain evidence.
3. Use an ordinarily authorized local test to confirm the workload result
   separately (readiness is not a test result).
4. Operator-owned and NOT run: dogfood-feature conservation, vscode:prepublish,
   adversarial qualification, LQA, Tart, VSIX, packaging/install, live replay.
