# ACE-02-C3 W1 — production-premise map (E2-PREMISE-MAP) and panel status (E1-PANEL)

ACT: ACT-CLINEMM-ACE-02-C3-PRODUCTION-PREMISE-AND-EXACT-SUBJECT-CORRESPONDENCE-CLOSURE-01
Subject (qualifying): 09bbabb399e95dcb95af3b4c9caaac229a50a7ac, then
ac957ebc4291cbc5279d9ae7382e9f2b8092d245 (comparator control-mutation fix).
Evidence class: SYNTHETIC_REAL (real policy/parser/evidence-builder seams).
OS_STARTS = NOT_OBSERVED. Production delta: NONE.

## E2-PREMISE-MAP — predicate relation, observed

### P1 `parserSubjectFaithful` vs shell word identity

| Model predicate (ace02c2.argv-authorization.dfy) | Production predicate | Observed relation |
| --- | --- | --- |
| `ParserEvidence.parserSubjectFaithful` consumed by `PromoteV2` as "the parsed subject IS the actual typed subject" (`FQ02_PromotionRequiresTokensAndDigest`) | `command-risk.ts:698` `normalized.every(isArgvFaithfulProjection)`; `command-model-hints.ts:156` | NARROWER THAN THE MODEL CLAIMS: whitespace/token-boundary roundtrip only |

Measured on the real seams
(`sdk/packages/core/src/extensions/tools/ace02c3.production-premise.witness.test.ts`, 2/2 passed):

- `typed = { command: "cat", args: ["'a'"] }` — the argv token the process
  receives verbatim on the direct-argv route.
- `isArgvFaithfulProjection(typed) === true` (non-empty, whitespace-free).
- `renderNormalizedCommand(typed) === "cat 'a'"`.
- Real vendored parser-helper: `parseStatus === "complete"`,
  `sourceSha256 === sha256("cat 'a'")` (digest over the FLATTENED rendering),
  and the arg vector it reports is `["a"]` — shell QUOTE REMOVAL decoded the
  word, so the parsed word is NOT the argv token `'a'`.
- Real `buildPathAuthorityEvidence` over the same typed command reports operand
  `"'a'"` (typed tokens): the production evidence producer and the parser
  disagree about operand identity.

Consequence: `parserSubjectFaithful === true` does not establish parsed-word
identity. The C2 model's `SubjectDigest` (executable + argv texts + per-token
faithfulness) and `BoundAll` are not computed by production; they are a stronger
abstraction than the implemented guard.

### P2 is the mismatch an authority increase? (observed, no speculative repair)

`safe-only` + real parser, same typed command:

| Host evidence bound to | decision | source | disposition |
| --- | --- | --- | --- |
| the DECODED word `a` (contained) | ask | host_mode_safe_only_fallthrough | ask |
| the TYPED token `'a'` (contained) | ask | host_mode_safe_only_fallthrough | ask |

No promotion occurred on either side, so no erroneous promotion or binding was
reproduced. The production guard is CONSERVATIVE for this class: the
parser-derived operand (`a`) does not match the typed-operand evidence (`'a'`),
so `pathBearingOperandsBound` cannot be satisfied by evidence for a different
word. Per the ACT this is retained production plus a recorded model-premise
overstatement, not a production P0 repair.

### P3 `BoundAll` vs actual effect/operand extraction

`BoundAll` requires a positional evidence entry for EVERY argv token. Production
`extractR0PathOperands` / `pathBearingOperandsBound` bind only the
effect-specific OPERANDS (option tokens are skipped, `--` is skipped, `find`
binds search roots only). `BoundAll` is therefore a strictly stronger premise
than the implemented gate: a MODEL ABSTRACTION in the conservation direction.
The sealed C2 harness never exercised the gap because its only evidence vectors
were single-token operands matching the argv exactly.

### P4 `PromoteV2` dispatch premise vs actual approved-ASK settlement

The model's `Dispatches` predicates effective receiving authorization AFTER
lawful settlement (same occurrence, prepare ok, not duplicate). Production Q3
(`SdkInteractionCoordinator` / `CommandJobManager`) was qualified by C2; C3 did
not re-capture that chain, so approved-ASK effective-verdict correspondence is
INHERITED-UNVERIFIED in C3 terms.

### P5 V1 fallback (`evaluateOne` mode ALL)

`evaluateOne` requires `ArgvFaithful(s) && BoundAll(s, ev)` on the ALL path.
Observed production behaviour (C1/C2 witnesses, unchanged): a
non-token-faithful typed subject is refused
(`host_mode_all_argv_projection_indeterminate`), a token-faithful bounded subject
is allowed (`host_mode_all`), hard deny is prior. Again `BoundAll` is stronger
than production's operand-specific binding — conservation direction.

## E1-PANEL — the required eighteen-family roster is NOT captured

The sealed C2 manifest declares 5 keys / 14 fields (P01, N04Q1, Q3, F01, P04).
The ACT's required roster is 18 families (P01-P04, N01-N10, F01-F04) plus named
Q1/Q2/Q3 discriminators. C3 did NOT predeclare or capture that roster.

- The C3 strict comparator was qualified over the bounded five-key roster only
  (`w3/matcher-verdict.json`: admitted 14 fields, matched 14 fields).
- The Q2 `V2Row` discriminator in the sealed compiled harness `Main` remains
  UNCALLED (inspection of `ace02c2.correspondence-harness.dfy` `Main`). The
  review's E1 finding is therefore reproduced by inspection and NOT closed: no
  compiled harness row compares Q2 `PromoteV2`, exact argv/operand vectors or
  receiving-occurrence identity.
- No new 18-family manifest, no fresh production capture of the missing
  families, and no fresh compiled Dafny oracle run were produced.

Concrete missing observations (unchanged from the review): P02 empty-argument
vector, P03 legacy/compat/notify control, P04 per-member batch offsets, N01
validator/forged-scope, N02 equal-display distinct-argv compiled Q2
discriminator, N03 foreign/unbound resource scope, N05 host-route/native
registration, N06 context/plan/grant revocation, N07 prepare/backend
unavailability, N08 pending-approval settlement/decline/duplicate, N09 nonzero
exit/missing fact, N10 AAR literal-operand conservation, F02/F03/F04 paired arms
and counters.

Reopen condition: predeclare the expanded C3 roster with field provenance,
capture it through the real production seams, add the compiled Q2 `PromoteV2`
row (and the remaining families) to a C3 harness, and re-run the strict
comparator over that roster.
