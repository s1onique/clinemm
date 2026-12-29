# W2a — P0-B RED witness at the REAL host consent boundary

Date: 2026-12-29
ACT: ALM-01-C2 (P0-B: informed consent of the displayed actual envelope)

## Chain driven (all REAL production code)

```
webview RPC payload
  → core/controller/state/setSessionAutoApprovalOverride (RPC ingress)
  → Controller.prototype.setSessionAutoApprovalOverride (host)
  → SessionAutoApprovalStore (consent + Learn envelope binding)
```

Witness: `apps/vscode/src/sdk/__tests__/alm01c2.w2.consent.red.test.ts`
(command: `node node_modules/vitest/vitest.mjs run --config vitest.config.ts
src/sdk/__tests__/alm01c2.w2.consent.red.test.ts` from `apps/vscode`).

## Result on unchanged bytes: `2 failed | 1 passed`

```
[alm01c2-w2-h1] {"override":"all-learn","bindingDigest":"da59f29cedf3","generation":1}
[alm01c2-w2-h2] {"override":"all-learn","bindingDigest":"da59f29cedf3","generation":3}
```

| Arm | What it declares | Observed on unchanged bytes |
| --- | --- | --- |
| H1 | a direct `"all-learn"` with NO confirmed host proposal must NOT mint a Learn binding (no consent before confirmation) | **FAIL** — override becomes `all-learn` and a Learn envelope binding is minted (digest `da59f29cedf3…`) from the asynchronously resolved envelope the operator never saw |
| H2 | ABA (off→re-enable) *during* the async envelope resolution must NOT bind the stale selection | **FAIL** — a binding is minted at generation 3 for a selection made obsolete/re-made during the await |
| H3 | owner/task replacement *during* the async resolution | **PASS (CONSERVED)** — already fail-closed at C1 (`clearActiveOverride()`/session change invalidates `bindLearnEnvelope`) |

## Source defect established (P0-B)

- Webview `SessionAutoApprovalToggle` Learn control (`data-testid="session-approval-learn-toggle"`,
  `handleLearnClick`) posts `setSessionAutoApprovalOverride({ override: "all-learn" })`
  immediately on one click — no host preview is requested, no effective-envelope
  scope/identity is displayed, and there is no separate explicit confirmation.
- Host `Controller.setSessionAutoApprovalOverride` (SdkController.ts:7159) sets the
  override, then **awaits** `resolveLearnEffectiveEnvelope()` and binds whatever
  envelope it resolves (`bindLearnEnvelope(sessionId, digest, summary)`), with no
  operator-visible disclosure, no host-issued proposal identity, and no check that
  the generation/owner the operator selected under is still current after the await.
- Therefore an operator can "Learn" an envelope they were never shown, and the
  binding is taken from an asynchronously resolved value.

## Next (W2b)

Implement the narrow host-issued proposal + explicit-confirmation path:

- host preview RPC (non-authorizing) returns the concrete effective capability
  identity/scope and a host-issued proposal identity bound to the live
  owner/epoch/generation;
- the webview displays the scope (broad-read limitation, writable/create-only,
  deny/read-only, network, SSH, env policy) and requires a SEPARATE explicit
  confirmation returning the displayed proposal identity;
- host validates live owner/epoch/generation + exact proposed envelope vs the
  newly-observed actual capability AFTER its awaits, binds nothing before the
  confirmation, and refuses stale/unknown/changed/foreign/replayed/cancelled
  proposals (fail closed);
- legacy direct `"all-learn"` without a valid confirmed proposal mints no binding.

Re-run this witness to GREEN, then continue with the UI→RPC arm.
