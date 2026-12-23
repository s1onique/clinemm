# RED causal witness — ACT-CLINEMM-HAA-05-04-01-C1

EVIDENCE CLASS: SYNTHETIC_REAL (real capture writer + real observation module,
benign local fixtures, no network/model/backend).

RED was frozen at the REAL capture consumer
(`recordProviderRequestCapture` → `observeRecallProvenanceAtFinalRequest`) by
adding RR11/RR12 to
`sdk/packages/llms/src/providers/provider-request-capture.recall-provenance.test.ts`
on the admitted pre-fix source and running:

    cd sdk/packages/llms && bun x vitest run src/providers/provider-request-capture.recall-provenance.test.ts

Observed on pre-fix source (2 failed | 10 passed):

- RR11 (INCOMPLETE / truncated representation, contribution beyond the
  bounded leaf count):
  `AssertionError: expected 'absent' not to be 'absent'`
  i.e. the pre-fix observer reported a DEFINITIVE ABSENCE from an incomplete
  inspection. What it returned: `presence: "absent"`.
- RR12 (UNSUPPORTED representation: wire `{body: JSON.stringify({prompt: ...})}`
  and an unrelated message field carrying the packet text):
  `AssertionError: expected 'observed' to be 'unknown'`
  i.e. the pre-fix observer treated unrelated arbitrary textual material as
  proof of host-contribution identity and reported `presence: "observed"` with
  verified revision.

Positive exact-match (RR1, RR8) and no-recall (RR2, RR7) controls passed both
before and after, so the failure is specific to observation completeness /
representation fidelity, not to recall matching itself.

Post-fix (committed subject bac4dcf19f139786977755a7b05a2441fd68488d):

    Tests  12 passed (12)

Causal direction: the inspection completeness/representation validity fact is
now an independently computed input to the presence/availability
classification; an `incomplete` or `unsupported` inspection maps to
`presence: "unknown"`, `revisionVerified: false`, `availability: "unavailable"`.
