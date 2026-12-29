# W2b — P0-B GREEN witness (host consent + webview UI→RPC)

Date: 2026-12-29
ACT: ALM-01-C2 (P0-B: explicit operator confirmation of the displayed actual envelope)

## Arms

### Host consent boundary — `apps/vscode/src/sdk/__tests__/alm01c2.w2.consent.red.test.ts` → `Tests 8 passed (8)`

Real chain: webview RPC payload → `core/controller/state/setSessionAutoApprovalOverride`
(RPC ingress) → `SdkController.prototype.setSessionAutoApprovalOverride` (host) →
`SessionAutoApprovalStore` (consent + Learn envelope binding).

```
[alm01c2-w2-h1] {"override":"none","bindingDigest":"NONE","generation":0}      PASS  direct all-learn, no confirmed proposal → nothing minted
[alm01c2-w2-h2] {"override":"all-learn","bindingDigest":"NONE","generation":1} PASS  ABA during the async resolution → no stale binding
[alm01c2-w2-g1] {"proposalId":"ef360620"}                                       PASS  preview is NON-AUTHORIZING (no override, no binding)
[alm01c2-w2-g2] {"override":"all-learn","bindingDigest":"da59f29cedf3"}        PASS  preview → exact confirmed proposal binds ONE envelope
```

| Arm | Declared obligation | Observed |
| --- | --- | --- |
| H1 | direct `all-learn` with NO confirmed host proposal mints nothing | PASS — override stays `none`, no binding |
| H2 | ABA (off→re-enable) DURING the async envelope resolution binds nothing | PASS — override `all-learn` but binding `NONE` |
| H3 | owner/task replacement DURING the async resolution | PASS (CONSERVED, already fail-closed at C1) |
| G1 | preview authorises NOTHING | PASS — proposal id issued, no override, no binding |
| G2 | preview → exact confirmed proposal binds ONE authorised Learn envelope | PASS — digest `da59f29cedf3…` |
| G3 | FOREIGN/unknown proposal id | PASS — mints nothing |
| G4 | STALE proposal (generation advanced after preview) | PASS — mints nothing |
| G5 | REPLAYED proposal id | PASS — nothing on the second use |

### Webview UI→RPC — `apps/vscode/webview-ui/src/components/chat/auto-approve-menu/alm01c2.w2.consent.webview.test.tsx` → `Tests 5 passed (5)`

Drives the REAL `SessionAutoApprovalToggle` (transport mocked only at the
`StateServiceClient` boundary):

| Arm | Observed |
| --- | --- |
| U1 | clicking Learn calls `previewSessionLearnEnvelope` ONCE and does NOT call `setSessionAutoApprovalOverride` (no admission before confirmation) |
| U2 | the disclosure renders the concrete scope summary + broad-read notice + containment notice BEFORE confirmation |
| U3 | the separate explicit confirm calls `setSessionAutoApprovalOverride({ override: "all-learn", learnProposalId: "proposal-alm01c2-1" })` — the exact displayed proposal id |
| U4 | cancel admits nothing (no RPC mutation) |
| U6 | reverting an active Learn selection posts `{ override: "all" }` only (no preview) |
| (task-change invalidation) | the `useEffect` clears a pending preview when the active task changes — no auto-confirm |

## Conservation (post-change)

- `src/core/controller/state/setSessionAutoApprovalOverride.test.ts` (5) +
  `src/sdk/alm01.learn-consent-lifecycle.test.ts` (22) +
  `src/sdk/__tests__/session-auto-approval-active-session-rebuild.test.ts` (10) → **37 passed**
- W1 witness (5) + W2 host (8) + C1 `alm01c1.w2.receiving` (3) +
  `alm01c1.w2.learn-admission` (22) + `alm01c1.w4.paired-panel` (19) → **57 passed**

## Files changed for W2b

- `apps/vscode/src/sdk/session-auto-approval.ts` — `LearnEnvelopeProposal`,
  `proposeLearnEnvelope`, `getLearnEnvelopeProposal`, `consumeLearnEnvelopeProposal`,
  `clearLearnEnvelopeProposal`
- `apps/vscode/src/sdk/SdkController.ts` — `previewSessionLearnEnvelope()`;
  `setSessionAutoApprovalOverride(override, learnProposalId?)` Learn gate
- `apps/vscode/proto/cline/state.proto` — `previewSessionLearnEnvelope` RPC +
  `SetSessionAutoApprovalOverrideRequest.learn_proposal_id`; regenerated via `bun run protos`
- `apps/vscode/src/core/controller/state/setSessionAutoApprovalOverride.ts` (forward
  the id only when non-empty) + new `previewSessionLearnEnvelope.ts` handler
- `apps/vscode/webview-ui/.../SessionAutoApprovalToggle.tsx` — preview → disclosure →
  explicit confirm; cancel; task-change invalidation
