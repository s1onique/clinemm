# ACT-CLINEMM-CHP-02-C4 — selected CHP-03 experiment leads

Only differences a static comparison CANNOT resolve are listed. No execution was performed in C4.

1. provider.warming (ClineMM ADOPT lead)
   - Decision: would a config-gated keep-alive warming loop preserve a provider prompt cache across an
     operator pause without unbounded cost?
   - Witness sketch: isolated fake provider that returns cache read/write counters; assert the ping
     interval equals 90% of the declared cache TTL (and 4 min without TTL), the loop stops after the
     duration window, stops on a read<write response, and does not ping while a request is in flight or
     for a child session.
2. provider.cache (both) — breakpoint placement vs protocol
   - Decision: do the auto placements actually land on the last tool definition, first+last system and
     conversation tail for a nested namespace tool list, and does the request-level TTL path differ
     from the inline-breakpoint path on the same route?
   - Witness sketch: serialize a fixed request per protocol family and diff the emitted cache markers.
3. provider.reasoning (both) — effort semantics across families
   - Decision: for an unsupported requested effort, does each harness clamp/preserve behaviour as its
     source claims (nearest-supported with tie to more capability vs variant unavailability)?
   - Witness sketch: matrix of requested effort x declared effort set, asserting emitted request shape.
4. provider.usage (both) — missing usage vs zero
   - Decision: does a provider response that omits usage produce an explicit absent value (never 0) and
     does the export distinguish CAPTURE_DISABLED from NO_EVENTS?
   - Witness sketch: scripted provider emitting partial/absent usage; inspect normalized usage and the
     availability classification in the export.
5. provider.discovery (both) — pagination and unknown-capability handling
   - Decision: does a gateway listing models with unset capability fields leave them unknown (not false)
     and does pagination stop at the page cap?
   - Witness sketch: scripted model-list endpoint with two pages and missing fields.

Not selected: provider.catalog runtime refresh (needs network), provider.auth refresh (needs credentials —
prohibited), provider.local (needs a running engine — out of scope for CHP-03 as admitted).
