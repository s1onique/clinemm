# W2b — single-site ablation of the CONFIRMED-PROPOSAL + GENERATION gate

Date: 2026-12-29

Site ablated: the Learn branch of
`SdkController.prototype.setSessionAutoApprovalOverride`
(`apps/vscode/src/sdk/SdkController.ts`), replaced by the pre-C2 (C1) body that
binds unconditionally:

```
const proposal = this.sessionAutoApproval.getLearnEnvelopeProposal(sessionId, learnProposalId)
if (proposal === undefined) { … refuse … }
const generationAtConfirm = proposal.generation
const envelope = await this.resolveLearnEffectiveEnvelope()
… sessionAfterAwait / getAuthorityGeneration / digest !== proposal.envelopeDigest … refuse …
if (!this.sessionAutoApproval.consumeLearnEnvelopeProposal(learnProposalId)) { … refuse … }
this.sessionAutoApproval.setOverride(sessionId, override)
this.sessionAutoApproval.bindLearnEnvelope(...)
```
→
```
const envelope = await this.resolveLearnEffectiveEnvelope()
this.sessionAutoApproval.setOverride(sessionId, override)
this.sessionAutoApproval.bindLearnEnvelope(sessionId, envelope.identity.digest, envelope.summary ?? "")
```

Nothing else was touched (store, RPC ingress, webview, proto unchanged).

## Mutant run: `Tests 6 failed | 2 passed (8)`

```
[alm01c2-w2-h1] {"override":"all-learn","bindingDigest":"da59f29cedf3","generation":1}   FAIL  consent minted with NO confirmed proposal
[alm01c2-w2-h2] {"override":"all-learn","bindingDigest":"da59f29cedf3","generation":1}   FAIL  ABA-bound stale binding minted
[alm01c2-w2-g1] {"proposalId":"7cd0bc04"}                                                PASS  preview still non-authorizing
[alm01c2-w2-g2] {"override":"all-learn","bindingDigest":"da59f29cedf3"}                 PASS  matched positive still binds
```

Failing arms (intended negatives): H1, H2, H3, G3 (foreign proposal), G4 (stale
generation), G5 (replay) — all mint a binding once the gate is bypassed.
The positive arm G2 and the non-authorizing preview G1 are unaffected.

This shows the confirmed-proposal + generation gate is INDEPENDENTLY NECESSARY
for the declared P0-B negatives.

## Restoration

The mutation was reverted from the pre-mutation backup and the file digest
verified identical:

```
before mutation : 848dc97d0e08c1bdb88bf21e24546e642a5364818cbcbf502c18c2bb75ebeb26
after  restore  : 848dc97d0e08c1bdb88bf21e24546e642a5364818cbcbf502c18c2bb75ebeb26
```

## Post-restore GREEN: `Tests 8 passed (8)`

```
[alm01c2-w2-h1] {"override":"none","bindingDigest":"NONE","generation":0}
[alm01c2-w2-h2] {"override":"all-learn","bindingDigest":"NONE","generation":1}
[alm01c2-w2-g1] {"proposalId":"ef360620"}
[alm01c2-w2-g2] {"override":"all-learn","bindingDigest":"da59f29cedf3"}
```
