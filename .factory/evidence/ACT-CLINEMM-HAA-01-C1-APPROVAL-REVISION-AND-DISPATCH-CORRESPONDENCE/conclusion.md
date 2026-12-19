# ACT-CLINEMM-HAA-01-C1 — Conclusion

## Engineering disposition

**C1-D1 APPROVAL_REVISION_DISPATCH_CORRESPONDENCE_SOURCE_QUALIFIED**

The applicable parent rows (R04 residual, R05a/b/c, R06/I3, R07a/b, R08) were
executed on the integrated production route at ENTRY_HEAD and are GREEN; R07c is
composed from the incumbent exact-current VTK-AA manager witness executed at the
same subject; R02 stays a documented guarded exclusion. No invariant breach was
reproduced. `PRODUCTION_DELTA=NONE_REQUIRED` (test-only commit).

## What this witness adds over the parent

- Parent HAA-01 (D3) proved a bounded real shell-tool + real evaluator composition
  but BYPASSED the interaction coordinator and used a direct evaluator callback.
- Incumbent VTK-AA response-ownership used the real coordinator/ingress but a
  permissive STUB `run_commands` tool (no canonicalizer/validator).
- This C1 witness composes REAL `createShellTool` (real normalize + strict zod
  validate) with the REAL `SdkInteractionCoordinator` occurrence-bound approval
  authority and the REAL webview response ingress, through the REAL `AgentRuntime`
  to a counted terminal sink.

## Per-row result (assertions and effect counts in witness-matrix.json)

- **R05a** PASS: genuine pending ASK → 0 admissions until own YES via the real
  ingress → exactly 1 admission / 1 result (same toolCallId, canonical command);
  genuine NO → 0 admissions, honest `isError=true` result.
- **R05b** PASS: stale/mismatched occurrence responses delivered while a fresh
  occurrence B is pending are rejected by the coordinator's identity match
  (B owner/messageTs unchanged, 0 B admissions, decisions unchanged); a foreign
  owner/session identity is inert; fresh own B YES admits exactly once.
- **R05c** PASS: replayed old YES after terminal settlement (no pending) is a
  pre-coordinator guarded no-op (no queued follow-up, no re-settle); replay while
  the next occurrence is pending is inert; duplicate B YES adds nothing.
- **R07a** PASS: canonical E under bound ALL → allow + hardened execution plan →
  the exact hardened argv and typed plan constraints (profileSource / matchedRuleSource,
  no executionCapability, no Seatbelt obligation) reach the real selected consumer;
  one effect; identity conserved.
- **R07b** PASS: revoking the bound ALL authority through the real ingress after
  the synchronous snapshot but across the real authority-evaluation await makes
  the stale decision fall to a genuine manual ASK with 0 admissions; unchanged
  positive (same command under ALL) admits once. (Reachable authority-change
  residual; hook argument-rewrite R02 remains excluded.)
- **R07c** INHERITED_COMPOSED: mandatory execution-constraint (Seatbelt obligation
  + typed capability) reaches the real manager with guarded refusal when the
  backend is unavailable (0 supervisors, no host-shell fallback), via the
  incumbent VTK-AA C3-C3-C5-C2 W2 S01–S04 witness (51/51 PASS at subject). No
  native Seatbelt claim.
- **R08** PASS: a model-supplied `requires_approval` hint on the real shell route
  is rejected by the strict schema BEFORE policy (0 decisions, 0 admissions,
  honest error); a genuine hard DENY under broad ALL with a model hint yields
  `deny` + zero effects; ASK YES/NO (R05a) and distinct-occurrence isolation
  (R05b/R05c) reused.
- **R06/I3** PASS (integrated) / **I3 PARTIAL**: raw FLINT M reaches the real
  decision as canonical B (decision digest == SHA256(JSON(B)) ≠ SHA256(JSON(M)));
  one admission of B, one occurrence-bound result; raw M preserved in model-facing
  history; published ask card text and v2 audit `commandDigest` both identify B;
  `approval.terminal.v2` and `hostDecision.compose.v2` present. **Persisted
  transcript disk readback is NOT observed** — the fixture mocks
  `saveClineMessages`. No production misrepresentation of an executed revision was
  found; a prior-approval/revalidation control does not exist on this route (fresh
  approval is the incumbent behaviour).

## First divergent transition / RED

None demonstrated. The only non-green moment during authoring was a witness
literal defect in R07a: the hardened argv interpolates the hardening flags between
`diff` and `--stat`, so the literal `"diff --stat"` did not match. Corrected once
(one bounded P1 witness correction) to assert the tokens separately, matching the
incumbent X04-2; the produced behavior was already the correct hardened argv.

## Causal scope and limits

- REAL_PRODUCTION_SEAM, NOT_LIVE. No OS spawn, no user-file mutation, no live
  provider workload, no VSIX build/install, no push.
- Controlled substitutions: scripted model; counted terminal executor; fixture
  host seam; canonical wire responses through the real ingress; mocked
  `saveClineMessages`.
- R07c is inherited from a separate seam fixture (same production closures, real
  `CommandJobManager` start with controlled backend/supervisor DI). It is not a
  re-derivation on the C1 seam.
- I3 partial: no persisted-transcript disk readback observation.

## Reopen condition / next

Proceed to HAA-01-C2 (composite decline / explicit stop / reverse-order result
correlation). HAA-02 retains durable input/execution ownership and missing-result
recovery. Do not infer universal correctness from this bounded passing slice.
